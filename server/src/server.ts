import http, { Server } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeSocketServer, initSocketServer } from './config/socket.js';
import { connectMongo, disconnectMongo } from './database/mongo.js';
import { connectPostgres, disconnectPostgres } from './database/postgres.js';
import { connectRedis, disconnectRedis } from './database/redis.js';
import { startOutboxDispatcher, stopOutboxDispatcher } from './events/outbox.service.js';
import { startWorkers, stopWorkers } from './jobs/workers.js';

let server: Server | undefined;
let isShuttingDown = false;

async function bootstrap() {
  await Promise.all([connectMongo(), connectPostgres(), connectRedis()]);

  const app = createApp();
  server = http.createServer(app);

  await initSocketServer(server);
  if (env.RUN_EMBEDDED_WORKERS) {
    startOutboxDispatcher();
    startWorkers();
  } else {
    logger.info('Embedded workers disabled (running in split API-only mode)');
  }

  server.listen(env.PORT, () => {
    logger.info(`CommerceFlow API listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
  });
}

async function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Shutting down gracefully...');

  const forceTimer = setTimeout(() => {
    logger.error('Forced shutdown after 10s timeout.');
    process.exit(1);
  }, 10_000).unref();

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info('HTTP server closed.');
    }

    stopOutboxDispatcher();
    await Promise.allSettled([stopWorkers(), closeSocketServer()]);
    await Promise.allSettled([disconnectMongo(), disconnectPostgres(), disconnectRedis()]);
    clearTimeout(forceTimer);
    logger.info('Shutdown complete.');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled Promise Rejection');
  void shutdown('unhandledRejection');
});

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
