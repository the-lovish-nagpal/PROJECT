import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const initiatePaymentSchema = z.object({
  body: z.object({
    orderId: z.string().regex(objectIdRegex, 'Invalid orderId'),
  }),
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    providerOrderId: z.string().trim().min(5),
    providerPaymentId: z.string().trim().min(5),
    signature: z.string().trim().min(10),
  }),
});

export const refundPaymentSchema = z.object({
  params: z.object({
    orderId: z.string().regex(objectIdRegex, 'Invalid orderId'),
  }),
  body: z.object({
    reason: z.string().trim().min(3).max(300).default('Customer refund requested'),
  }),
});

export const orderPaymentsParamSchema = z.object({
  params: z.object({
    orderId: z.string().regex(objectIdRegex, 'Invalid orderId'),
  }),
});

export const devSignatureSchema = z.object({
  body: z.object({
    providerOrderId: z.string().trim().min(5),
    providerPaymentId: z.string().trim().min(5).optional(),
  }),
});
