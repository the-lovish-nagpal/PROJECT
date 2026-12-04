import { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.js';

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction) {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    logger.info(
      {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      },
      'HTTP request completed'
    );
  });

  next();
}
