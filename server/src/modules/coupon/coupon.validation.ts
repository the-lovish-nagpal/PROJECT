import { z } from 'zod';

export const createCouponSchema = z.object({
  body: z
    .object({
      code: z.string().trim().min(3).max(30).toUpperCase(),
      discountType: z.enum(['percentage', 'flat_paise']),
      discountValue: z.number().int().positive(),
      maxDiscountPaise: z.number().int().positive().nullable().optional(),
      minOrderPaise: z.number().int().min(0).default(0),
      usageLimit: z.number().int().positive().nullable().optional(),
      expiresAt: z.coerce.date().nullable().optional(),
    })
    .refine(
      (data) => data.discountType !== 'percentage' || data.discountValue <= 90,
      { message: 'Percentage discount cannot exceed 90%', path: ['discountValue'] }
    ),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>['body'];
