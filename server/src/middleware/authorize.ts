import { UserRole } from '@commerceflow/shared';
import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/api-error.js';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden('You do not have permission for this action'));
    }

    return next();
  };
}
