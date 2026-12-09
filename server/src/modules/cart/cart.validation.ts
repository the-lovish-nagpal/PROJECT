import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const getCartSchema = z.object({
  query: z.object({
    couponCode: z.string().trim().min(3).max(30).optional(),
  }),
});

export const addCartItemSchema = z.object({
  body: z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid productId'),
    quantity: z.number().int().min(1).max(20).default(1),
  }),
});

export const updateCartItemSchema = z.object({
  params: z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid productId'),
  }),
  body: z.object({
    quantity: z.number().int().min(0).max(20),
  }),
});

export const removeCartItemSchema = z.object({
  params: z.object({
    productId: z.string().regex(objectIdRegex, 'Invalid productId'),
  }),
});
