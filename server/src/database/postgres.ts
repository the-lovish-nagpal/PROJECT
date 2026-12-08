import { Pool } from 'pg';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { runPostgresMigrations } from './postgres-migrate.js';

export const pgPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pgPool.on('error', (err) => {
  logger.error({ err }, 'Unexpected PostgreSQL pool error');
});

export async function connectPostgres() {
  await pgPool.query('SELECT 1');
  logger.info('Connected to PostgreSQL');
  await runPostgresMigrations();
}

export async function disconnectPostgres() {
  await pgPool.end();
  logger.info('PostgreSQL pool closed');
}

export async function checkPostgresHealth(): Promise<boolean> {
  await pgPool.query('SELECT 1');
  return true;
}
