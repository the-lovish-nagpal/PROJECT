import type { CartData } from '../types/models';
import { api } from './api';

export const cartService = {
  async get(couponCode?: string) {
    const res = await api.get<{ success: true; data: { cart: CartData } }>('/cart', {
      params: couponCode ? { couponCode } : undefined,
    });
    return res.data.data.cart;
  },

  async addItem(productId: string, quantity = 1) {
    const res = await api.post<{ success: true; data: { cart: CartData } }>('/cart/items', {
      productId,
      quantity,
    });
    return res.data.data.cart;
  },

  async updateItem(productId: string, quantity: number) {
    const res = await api.patch<{ success: true; data: { cart: CartData } }>(
      `/cart/items/${productId}`,
      { quantity }
    );
    return res.data.data.cart;
  },

  async removeItem(productId: string) {
    const res = await api.delete<{ success: true; data: { cart: CartData } }>(
      `/cart/items/${productId}`
    );
    return res.data.data.cart;
  },
};
