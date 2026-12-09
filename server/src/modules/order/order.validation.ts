import { ORDER_STATUS } from '@commerceflow/shared';
import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const shippingAddressSchema = z.object({
  street: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{5,6}$/, 'Invalid pincode'),
});

export const createOrderSchema = z.object({
  body: z.object({
    items: z
      .array(
        z.object({
          productId: z.string().regex(objectIdRegex, 'Invalid productId'),
          quantity: z.number().int().positive().max(100),
        })
      )
      .min(1, 'Order must include at least one item'),
    shippingAddress: shippingAddressSchema,
    couponCode: z.string().trim().min(3).max(30).optional(),
  }),
});

export const checkoutFromCartSchema = z.object({
  body: z.object({
    shippingAddress: shippingAddressSchema,
    couponCode: z.string().trim().min(3).max(30).optional(),
  }),
});

export const orderIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid order ID'),
  }),
});

export const updateOrderStatusSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid order ID'),
  }),
  body: z.object({
    status: z.enum(ORDER_STATUS),
    reason: z.string().trim().max(300).optional(),
  }),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>['body'];
export type CheckoutFromCartInput = z.infer<typeof checkoutFromCartSchema>['body'];
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>['body'];
