import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/api-error.js';

export function validate(schema: z.ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(AppError.badRequest('Validation failed', issues));
    }

    const data = result.data as {
      body?: unknown;
      query?: Record<string, unknown>;
      params?: Record<string, string>;
    };

    if (data.body !== undefined) {
      req.body = data.body;
    }

    req.validated = data;
    next();
  };
}
