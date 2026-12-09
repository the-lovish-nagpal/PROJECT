import { logger } from '../config/logger.js';
import { migration001PaymentsLedger } from './migrations/001_payments_ledger.js';
import { migration002WebhooksOutbox } from './migrations/002_webhooks_outbox.js';
import { pgPool } from './postgres.js';

const migrations = [migration001PaymentsLedger, migration002WebhooksOutbox];

export async function runPostgresMigrations() {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  for (const migration of migrations) {
    const existing = await pgPool.query('SELECT 1 FROM schema_migrations WHERE id = $1', [
      migration.id,
    ]);
    if (existing.rowCount && existing.rowCount > 0) {
      continue;
    }

    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      await client.query(migration.up);
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      await client.query('COMMIT');
      logger.info({ migration: migration.id }, 'Applied PostgreSQL migration');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
