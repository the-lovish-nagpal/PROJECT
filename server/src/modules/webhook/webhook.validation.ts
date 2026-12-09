import { z } from 'zod';

export const razorpayWebhookSchema = z.object({
  body: z.object({
    eventId: z.string().trim().min(4),
    eventType: z.enum(['payment.captured', 'payment.failed']),
    payload: z.object({
      providerOrderId: z.string().trim().min(5),
      providerPaymentId: z.string().trim().min(5).optional(),
      reason: z.string().trim().max(300).optional(),
    }),
  }),
});

export type RazorpayWebhookBody = z.infer<typeof razorpayWebhookSchema>['body'];
