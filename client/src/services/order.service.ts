import type { OrderStatus } from '@commerceflow/shared';
import type { OrderRecord } from '../types/models';
import { api } from './api';

export const orderService = {
  async checkoutFromCart(
    input: {
      shippingAddress: { street: string; city: string; state: string; pincode: string };
      couponCode?: string;
    },
    idempotencyKey: string
  ) {
    const res = await api.post<{
      success: true;
      data: { order: OrderRecord; replayed: boolean };
    }>('/orders/checkout', input, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return res.data.data;
  },

  async listMine() {
    const res = await api.get<{ success: true; data: { orders: OrderRecord[] } }>('/orders');
    return res.data.data.orders;
  },

  async listAll() {
    const res = await api.get<{ success: true; data: { orders: OrderRecord[] } }>('/orders/all');
    return res.data.data.orders;
  },

  async cancel(orderId: string) {
    const res = await api.post<{ success: true; data: { order: OrderRecord } }>(
      `/orders/${orderId}/cancel`
    );
    return res.data.data.order;
  },

  async updateStatus(orderId: string, status: OrderStatus, reason?: string) {
    const res = await api.patch<{ success: true; data: { order: OrderRecord } }>(
      `/orders/${orderId}/status`,
      { status, reason }
    );
    return res.data.data.order;
  },
};
