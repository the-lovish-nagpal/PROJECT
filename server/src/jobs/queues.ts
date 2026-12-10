import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export function getBullMqConnection() {
  const url = new URL(env.REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    maxRetriesPerRequest: null as null,
  };
}

const connection = getBullMqConnection();

export const orderTimeoutQueue = new Queue<{ orderId: string }>('order-timeout', {
  connection,
});

export const notificationQueue = new Queue<{
  eventType: string;
  payload: Record<string, unknown>;
}>('notifications', {
  connection,
});

export async function scheduleOrderTimeout(orderId: string, delayMs = env.ORDER_PAYMENT_TIMEOUT_MS) {
  await orderTimeoutQueue.add(
    'expire-unpaid-order',
    { orderId },
    {
      jobId: `order-timeout-${orderId}`,
      delay: delayMs,
      removeOnComplete: true,
      removeOnFail: 25,
    }
  );
  logger.info({ orderId, delayMs }, 'Scheduled unpaid order timeout job');
}

export async function cancelOrderTimeout(orderId: string) {
  try {
    const job = await orderTimeoutQueue.getJob(`order-timeout-${orderId}`);
    if (job) {
      await job.remove();
      logger.info({ orderId }, 'Cancelled unpaid order timeout job');
    }
  } catch (err) {
    logger.warn({ err, orderId }, 'Could not remove order timeout job');
  }
}

export async function enqueueNotification(eventType: string, payload: Record<string, unknown>) {
  await notificationQueue.add(
    eventType,
    { eventType, payload },
    {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
      removeOnFail: 50,
    }
  );
}

export async function closeQueues() {
  await Promise.allSettled([orderTimeoutQueue.close(), notificationQueue.close()]);
}
