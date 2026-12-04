import { ErrorEnvelope, SuccessEnvelope } from '@commerceflow/shared';
import { Response } from 'express';

export type { ErrorEnvelope, SuccessEnvelope };

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>
) {
  const body: SuccessEnvelope<T> = meta ? { success: true, data, meta } : { success: true, data };
  return res.status(statusCode).json(body);
}
