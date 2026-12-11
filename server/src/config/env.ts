

import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  API_PREFIX: z.string().startsWith('/').default('/api/v1'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  MONGO_URI: z
    .string()
    .min(1)
    .default('mongodb://localhost:27017/commerceflow?replicaSet=rs0'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://commerceflow:commerceflow_dev_password@localhost:5432/commerceflow'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev_access_secret_must_be_at_least_32_characters_long'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev_refresh_secret_must_be_at_least_32_characters_long'),
  JWT_ACCESS_EXPIRES_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_EXPIRES_SECONDS: z.coerce.number().int().positive().default(604800),
  PAYMENT_SIGNING_SECRET: z
    .string()
    .min(16)
    .default('dev_payment_hmac_secret_change_in_production'),
  ORDER_PAYMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  RUN_EMBEDDED_WORKERS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze(parsed.data);
export type Env = typeof env;
