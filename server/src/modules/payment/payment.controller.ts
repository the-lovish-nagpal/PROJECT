import { randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/api-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { paymentService } from './payment.service.js';

export const paymentController = {
  async initiate(req: Request, res: Response) {
    const rawKey = req.header('idempotency-key');
    const idempotencyKey = rawKey && rawKey.trim().length > 0 ? rawKey.trim() : randomUUID();

    const result = await paymentService.initiatePayment(
      req.user!.id,
      req.body.orderId,
      idempotencyKey
    );

    sendSuccess(res, result, result.replayed ? 200 : 201);
  },

  async verify(req: Request, res: Response) {
    const result = await paymentService.verifyAndCapture(req.user!.id, req.body);
    sendSuccess(res, result);
  },

  async refund(req: Request, res: Response) {
    const result = await paymentService.refundOrderPayment(
      String(req.params.orderId),
      req.user!.id,
      req.user!.role,
      req.body.reason
    );
    sendSuccess(res, result);
  },

  async getByOrder(req: Request, res: Response) {
    const result = await paymentService.getByOrder(
      String(req.params.orderId),
      req.user!.id,
      req.user!.role
    );
    sendSuccess(res, result);
  },

  async devSignature(req: Request, res: Response) {
    if (env.NODE_ENV === 'production') {
      throw AppError.notFound('Route not available in production');
    }
    const result = paymentService.computeDevSignature(
      req.body.providerOrderId,
      req.body.providerPaymentId
    );
    sendSuccess(res, result);
  },
};
