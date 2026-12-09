import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';
import { pgPool } from '../../database/postgres.js';
import { AppError } from '../../utils/api-error.js';
import { paymentService } from '../payment/payment.service.js';
import type { RazorpayWebhookBody } from './webhook.validation.js';

function signRawBody(rawBody: Buffer | string): string {
  return createHmac('sha256', env.PAYMENT_SIGNING_SECRET).update(rawBody).digest('hex');
}

function verifyWebhookSignature(rawBody: Buffer | undefined, signature?: string): boolean {
  if (!rawBody || !signature) return false;
  const expected = signRawBody(rawBody);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, actualBuf);
}

export const webhookService = {
  async handleRazorpayWebhook(
    body: RazorpayWebhookBody,
    rawBody: Buffer | undefined,
    signatureHeader?: string
  ) {
    if (!verifyWebhookSignature(rawBody, signatureHeader)) {
      throw AppError.unauthorized('Invalid webhook signature');
    }

    // Deduplicate event atomically using provider_event_id UNIQUE constraint
    const insertRes = await pgPool.query(
      `INSERT INTO webhook_events (provider, provider_event_id, event_type, payload, status)
       VALUES ('mock_razorpay', $1, $2, $3::jsonb, 'received')
       ON CONFLICT (provider_event_id) DO NOTHING
       RETURNING id`,
      [body.eventId, body.eventType, JSON.stringify(body.payload)]
    );

    if (!insertRes.rowCount || insertRes.rowCount === 0) {
      return { deduplicated: true, eventId: body.eventId };
    }

    const webhookRowId = insertRes.rows[0].id as string;

    try {
      let outcomeStatus: 'processed' | 'ignored' = 'processed';
      let result: unknown;

      if (body.eventType === 'payment.captured') {
        if (!body.payload.providerPaymentId) {
          throw AppError.badRequest('providerPaymentId is required for payment.captured');
        }
        const captureRes = await paymentService.captureFromWebhook(
          body.payload.providerOrderId,
          body.payload.providerPaymentId
        );
        outcomeStatus = captureRes.alreadyCaptured ? 'ignored' : 'processed';
        result = captureRes;
      } else {
        const failRes = await paymentService.failFromWebhook(
          body.payload.providerOrderId,
          body.payload.reason ?? 'Gateway reported payment failure'
        );
        outcomeStatus = failRes.ignored ? 'ignored' : 'processed';
        result = failRes;
      }

      await pgPool.query(
        `UPDATE webhook_events SET status = $1, processed_at = NOW() WHERE id = $2`,
        [outcomeStatus, webhookRowId]
      );

      return { deduplicated: false, eventId: body.eventId, status: outcomeStatus, result };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook processing failed';
      await pgPool.query(
        `UPDATE webhook_events SET status = 'failed', error_message = $1, processed_at = NOW() WHERE id = $2`,
        [msg, webhookRowId]
      );
      throw err;
    }
  },

  async listRecentEvents() {
    const res = await pgPool.query(
      `SELECT id, provider, provider_event_id, event_type, status, error_message, received_at, processed_at
       FROM webhook_events
       ORDER BY received_at DESC
       LIMIT 25`
    );
    return res.rows;
  },

  async listRecentOutbox() {
    const res = await pgPool.query(
      `SELECT id, aggregate_type, aggregate_id, event_type, payload, status, attempts, created_at, published_at
       FROM outbox_events
       ORDER BY created_at DESC
       LIMIT 25`
    );
    return res.rows;
  },

  computeDevWebhookSignature(body: RazorpayWebhookBody) {
    const rawJsonBody = JSON.stringify(body);
    const signature = signRawBody(rawJsonBody);
    return {
      signatureHeaderName: 'X-Webhook-Signature',
      signature,
      rawJsonBody,
    };
  },
};
