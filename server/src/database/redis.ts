import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: null,
});

redis.on('error', (err) => {
  logger.error({ err }, 'Redis client error');
});

export async function connectRedis() {
  await redis.connect();
  await redis.ping();
  logger.info('Connected to Redis');
}

export async function disconnectRedis() {
  if (redis.status !== 'end') {
    await redis.quit();
    logger.info('Redis disconnected');
  }
}

export async function checkRedisHealth(): Promise<boolean> {
  const pong = await redis.ping();
  return pong === 'PONG';
}
