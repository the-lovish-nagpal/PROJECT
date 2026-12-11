import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/api-error.js';

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasProhibitedKey(value: unknown, depth = 0): boolean {
  if (depth > 15 || value === null || typeof value !== 'object') {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasProhibitedKey(item, depth + 1));
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || BLOCKED_KEYS.has(key)) {
      return true;
    }
    if (hasProhibitedKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }

  return false;
}

/**
 * Blocks NoSQL operator injection (`$ne`, `$gt`, `$where`) and prototype pollution keys
 * before any validation or database query executes.
 */
export function sanitizeInput(req: Request, _res: Response, next: NextFunction) {
  if (
    hasProhibitedKey(req.body) ||
    hasProhibitedKey(req.query) ||
    hasProhibitedKey(req.params)
  ) {
    return next(AppError.badRequest('Prohibited key pattern detected in request input'));
  }

  return next();
}
