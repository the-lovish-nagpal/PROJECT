import { ErrorEnvelope } from '@commerceflow/shared';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/api-error.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const isAppError = err instanceof AppError;
  const statusCode = isAppError ? err.statusCode : 500;
  const code = isAppError ? err.code : 'INTERNAL_ERROR';
  const isOperational = isAppError ? err.isOperational : false;

  if (!isOperational) {
    logger.error({ requestId: req.requestId, err }, 'Unexpected unhandled error');
  }

  const message =
    isOperational || env.NODE_ENV !== 'production'
      ? err instanceof Error
        ? err.message
        : 'Unexpected error'
      : 'Something went wrong. Please try again later.';

  const body: ErrorEnvelope = {
    success: false,
    error: {
      code,
      message,
      requestId: req.requestId,
      ...(isAppError && err.details !== undefined ? { details: err.details } : {}),
    },
  };

  res.status(statusCode).json(body);
}
