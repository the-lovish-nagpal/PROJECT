import { Worker } from 'bullmq';
import { logger } from '../config/logger.js';
import { eventBus } from '../events/outbox.service.js';
import { orderService } from '../modules/order/order.service.js';
import { closeQueues, enqueueNotification, getBullMqConnection } from './queues.js';

let orderTimeoutWorker: Worker<{ orderId: string }> | undefined;
let notificationWorker:
  | Worker<{ eventType: string; payload: Record<string, unknown> }>
  | undefined;
let outboxListenersRegistered = false;

function registerOutboxListeners() {
  if (outboxListenersRegistered) return;
  outboxListenersRegistered = true;

  for (const eventType of ['payment.captured', 'payment.failed', 'payment.refunded']) {
    eventBus.on(eventType, (event: { payload: Record<string, unknown> }) => {
      void enqueueNotification(eventType, event.payload).catch((err) => {
        logger.error({ err, eventType }, 'Failed to enqueue notification job');
      });
    });
  }
}

export function startWorkers() {
  const connection = getBullMqConnection();
  registerOutboxListeners();

  orderTimeoutWorker = new Worker<{ orderId: string }>(
    'order-timeout',
    async (job) => {
      const { orderId } = job.data;
      const result = await orderService.expireUnpaidOrder(orderId);
      logger.info({ orderId, expired: result.expired }, 'Processed order timeout job');
    },
    { connection }
  );

  orderTimeoutWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Order timeout worker failed');
  });

  notificationWorker = new Worker<{ eventType: string; payload: Record<string, unknown> }>(
    'notifications',
    async (job) => {
      const { eventType, payload } = job.data;
      // Production: call Resend/SES/SendGrid or merchant webhook dispatcher here
      logger.info(
        { jobId: job.id, eventType, orderId: payload.orderId },
        'Simulated transactional notification sent'
      );
    },
    { connection }
  );

  notificationWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Notification worker failed');
  });

  logger.info('BullMQ workers started (order-timeout, notifications)');
}

export async function stopWorkers() {
  await Promise.allSettled([
    orderTimeoutWorker?.close(),
    notificationWorker?.close(),
    closeQueues(),
  ]);
  orderTimeoutWorker = undefined;
  notificationWorker = undefined;
}
