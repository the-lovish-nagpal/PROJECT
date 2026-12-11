import type { OrderRecord, PaymentRecord } from '../types/models';
import { api } from './api';

export const paymentService = {
  async initiate(orderId: string, idempotencyKey: string) {
    const res = await api.post<{
      success: true;
      data: { payment: PaymentRecord; replayed: boolean };
    }>(
      '/payments/initiate',
      { orderId },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return res.data.data;
  },

  async devSignature(providerOrderId: string) {
    const res = await api.post<{
      success: true;
      data: { providerOrderId: string; providerPaymentId: string; signature: string };
    }>('/payments/dev-signature', { providerOrderId });
    return res.data.data;
  },

  async verify(input: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }) {
    const res = await api.post<{
      success: true;
      data: { payment: PaymentRecord; order: OrderRecord; alreadyCaptured: boolean };
    }>('/payments/verify', input);
    return res.data.data;
  },

  async simulateWebhookCapture(providerOrderId: string) {
    const eventId = `evt_ui_${crypto.randomUUID().slice(0, 8)}`;
    const body = {
      eventId,
      eventType: 'payment.captured' as const,
      payload: {
        providerOrderId,
        providerPaymentId: `pay_wh_${crypto.randomUUID().slice(0, 8)}`,
      },
    };
    const signed = await api.post<{
      success: true;
      data: { signature: string; rawJsonBody: string };
    }>('/webhooks/dev-sign', body);

    const res = await api.post('/webhooks/razorpay', signed.data.data.rawJsonBody, {
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signed.data.data.signature,
      },
    });
    return res.data.data;
  },

  async refund(orderId: string, reason: string) {
    const res = await api.post(`/payments/orders/${orderId}/refund`, { reason });
    return res.data.data;
  },

  async getByOrder(orderId: string) {
    const res = await api.get(`/payments/orders/${orderId}`);
    return res.data.data;
  },
};
