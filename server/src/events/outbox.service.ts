import { EventEmitter } from 'node:events';
import type { PoolClient } from 'pg';
import { logger } from '../config/logger.js';
import { pgPool } from '../database/postgres.js';

export const eventBus = new EventEmitter();

export interface OutboxInput {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  attempts: number;
}

const MAX_ATTEMPTS = 5;
let pollTimer: NodeJS.Timeout | undefined;
let isDispatching = false;

export async function enqueueOutboxEvent(client: PoolClient, event: OutboxInput) {
  await client.query(
    `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [event.aggregateType, event.aggregateId, event.eventType, JSON.stringify(event.payload)]
  );
}

/**
 * Claims pending outbox rows with FOR UPDATE SKIP LOCKED so multiple API instances
 * can safely run dispatchers concurrently without double-publishing the same event.
 */
export async function dispatchPendingOutboxBatch(limit = 20): Promise<number> {
  if (isDispatching) return 0;
  isDispatching = true;

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query<OutboxRow>(
      `SELECT id, aggregate_type, aggregate_id, event_type, payload, attempts
       FROM outbox_events
       WHERE status = 'pending'
       ORDER BY created_at ASC
       FOR UPDATE SKIP LOCKED
       LIMIT $1`,
      [limit]
    );

    for (const row of rows) {
      try {
        eventBus.emit(row.event_type, {
          outboxId: row.id,
          aggregateType: row.aggregate_type,
          aggregateId: row.aggregate_id,
          payload: row.payload,
        });

        await client.query(
          `UPDATE outbox_events
           SET status = 'published', attempts = attempts + 1, published_at = NOW()
           WHERE id = $1`,
          [row.id]
        );

        logger.info(
          { outboxId: row.id, eventType: row.event_type, aggregateId: row.aggregate_id },
          'Outbox event published'
        );
      } catch (err) {
        const nextAttempts = row.attempts + 1;
        const nextStatus = nextAttempts >= MAX_ATTEMPTS ? 'dead_letter' : 'pending';
        const message = err instanceof Error ? err.message : 'Unknown dispatch error';

        await client.query(
          `UPDATE outbox_events
           SET status = $1, attempts = $2, last_error = $3
           WHERE id = $4`,
          [nextStatus, nextAttempts, message, row.id]
        );
      }
    }

    await client.query('COMMIT');
    return rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err }, 'Outbox batch dispatch failed');
    return 0;
  } finally {
    client.release();
    isDispatching = false;
  }
}

export function startOutboxDispatcher(intervalMs = 3000) {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    void dispatchPendingOutboxBatch();
  }, intervalMs);
  pollTimer.unref();
  logger.info({ intervalMs }, 'Outbox dispatcher started');
}

export function stopOutboxDispatcher() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
    logger.info('Outbox dispatcher stopped');
  }
}
