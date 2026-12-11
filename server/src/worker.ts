import { logger } from './config/logger.js';
import { connectMongo, disconnectMongo } from './database/mongo.js';
import { connectPostgres, disconnectPostgres } from './database/postgres.js';
import { connectRedis, disconnectRedis } from './database/redis.js';
import { startOutboxDispatcher, stopOutboxDispatcher } from './events/outbox.service.js';
import { startWorkers, stopWorkers } from './jobs/workers.js';

let isShuttingDown = false;

async function bootstrapWorker() {
  await Promise.all([connectMongo(), connectPostgres(), connectRedis()]);
  startOutboxDispatcher();
  startWorkers();
  logger.info('CommerceFlow standalone Worker process running');
}

async function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Worker shutting down gracefully...');
  const forceTimer = setTimeout(() => process.exit(1), 10_000).unref();

  try {
    stopOutboxDispatcher();
    await stopWorkers();
    await Promise.allSettled([disconnectMongo(), disconnectPostgres(), disconnectRedis()]);
    clearTimeout(forceTimer);
    logger.info('Worker shutdown complete.');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Error during worker shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

bootstrapWorker().catch((err) => {
  logger.error({ err }, 'Failed to start worker process');
  process.exit(1);
});
