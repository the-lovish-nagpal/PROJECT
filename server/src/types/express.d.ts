import { UserRole } from '@commerceflow/shared';
import 'express';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: {
        id: string;
        email: string;
        role: UserRole;
      };
      validated?: {
        body?: unknown;
        query?: Record<string, unknown>;
        params?: Record<string, string>;
      };
    }
  }
}
