import { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/api-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { webhookService } from './webhook.service.js';

export const webhookController = {
  async razorpay(req: Request, res: Response) {
    const signature = req.header('x-webhook-signature');
    const result = await webhookService.handleRazorpayWebhook(req.body, req.rawBody, signature);
    sendSuccess(res, result);
  },

  async listEvents(_req: Request, res: Response) {
    const events = await webhookService.listRecentEvents();
    sendSuccess(res, { events });
  },

  async listOutbox(_req: Request, res: Response) {
    const outbox = await webhookService.listRecentOutbox();
    sendSuccess(res, { outbox });
  },

  async devSign(req: Request, res: Response) {
    if (env.NODE_ENV === 'production') {
      throw AppError.notFound('Route not available in production');
    }
    const result = webhookService.computeDevWebhookSignature(req.body);
    sendSuccess(res, result);
  },
};
