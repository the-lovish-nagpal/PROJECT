import { api } from './api';

export const merchantService = {
  async listCoupons() {
    const res = await api.get('/coupons');
    return res.data.data.coupons as Array<{
      _id: string;
      code: string;
      discountType: string;
      discountValue: number;
      usedCount: number;
      usageLimit: number | null;
      isActive: boolean;
    }>;
  },

  async createCoupon(input: {
    code: string;
    discountType: 'percentage' | 'flat_paise';
    discountValue: number;
    maxDiscountPaise?: number | null;
    minOrderPaise?: number;
    usageLimit?: number | null;
  }) {
    const res = await api.post('/coupons', input);
    return res.data.data.coupon;
  },

  async listOutbox() {
    const res = await api.get('/webhooks/outbox');
    return res.data.data.outbox as Array<{
      id: string;
      event_type: string;
      aggregate_id: string;
      status: string;
      attempts: number;
      created_at: string;
    }>;
  },

  async listWebhookEvents() {
    const res = await api.get('/webhooks/events');
    return res.data.data.events as Array<{
      id: string;
      provider_event_id: string;
      event_type: string;
      status: string;
      received_at: string;
    }>;
  },
};
