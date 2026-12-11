import type { ProductItem } from '../types/models';
import { api } from './api';

export const productService = {
  async list(page = 1, limit = 20) {
    const res = await api.get<{ success: true; data: { products: ProductItem[] } }>(
      '/products',
      { params: { page, limit } }
    );
    return res.data.data.products;
  },

  async create(input: {
    name: string;
    description: string;
    pricePaise: number;
    category: string;
    sku: string;
    initialStock: number;
  }) {
    const res = await api.post('/products', input);
    return res.data.data;
  },
};
