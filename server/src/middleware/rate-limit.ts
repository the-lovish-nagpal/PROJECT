import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { redis } from '../database/redis.js';
import { AppError } from '../utils/api-error.js';

interface RateLimitOptions {
  scope: string;
  windowMs: number;
  max: number;
  bypassInTest?: boolean;
}

/**
 * Atomic Redis Sliding-Window Log (Sorted Set):
 * 1. Prunes entries older than (now - windowMs)
 * 2. Counts current entries inside window
 * 3. Adds current request ONLY if under limit (rejected 429s don't extend lockout)
 */
const SLIDING_WINDOW_LUA = `
  local key = KEYS[1]
  local now = tonumber(ARGV[1])
  local windowMs = tonumber(ARGV[2])
  local max = tonumber(ARGV[3])
  local member = ARGV[4]

  redis.call('ZREMRANGEBYSCORE', key, 0, now - windowMs)
  local current = redis.call('ZCARD', key)

  if current >= max then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retryAfterMs = windowMs
    if oldest[2] then
      retryAfterMs = math.max(1, (tonumber(oldest[2]) + windowMs) - now)
    end
    return {0, current, retryAfterMs}
  end

  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, windowMs)
  return {1, current + 1, 0}
`;

export function createRateLimiter(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (options.bypassInTest && env.NODE_ENV === 'test') {
      return next();
    }

    const identifier = req.user?.id ?? req.ip ?? 'unknown';
    const key = `ratelimit:${options.scope}:${identifier}`;
    const now = Date.now();
    const member = `${now}-${randomUUID()}`;

    const [allowed, count, retryAfterMs] = (await redis.eval(
      SLIDING_WINDOW_LUA,
      1,
      key,
      String(now),
      String(options.windowMs),
      String(options.max),
      member
    )) as [number, number, number];

    const remaining = Math.max(0, options.max - count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (allowed === 0) {
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return next(
        new AppError(
          429,
          `Too many requests. Please retry in ${retryAfterSeconds}s`,
          'RATE_LIMITED'
        )
      );
    }

    return next();
  };
}

export const authRateLimiter = createRateLimiter({
  scope: 'auth',
  windowMs: 60_000,
  max: 10,
  bypassInTest: true,
});

export const apiRateLimiter = createRateLimiter({
  scope: 'api',
  windowMs: 60_000,
  max: 100,
  bypassInTest: true,
});
