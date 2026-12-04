import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@commerceflow/shared';
import { env } from '../config/env.js';
import { AppError } from '../utils/api-error.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Missing Bearer token'));
  }

  const token = authHeader.slice(7).trim();

  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (payload.type !== 'access' || !payload.sub) {
      return next(AppError.unauthorized('Invalid access token'));
    }

    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };

    return next();
  } catch {
    return next(AppError.unauthorized('Invalid or expired access token'));
  }
}
