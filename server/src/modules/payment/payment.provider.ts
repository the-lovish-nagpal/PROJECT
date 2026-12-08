import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

export interface CreateGatewayOrderInput {
  orderId: string;
  amountPaise: number;
  currency: string;
}

export interface VerifyPaymentInput {
  providerOrderId: string;
  providerPaymentId: string;
  signature: string;
}

export interface PaymentProvider {
  readonly name: string;
  createGatewayOrder(input: CreateGatewayOrderInput): Promise<{ providerOrderId: string }>;
  verifySignature(input: VerifyPaymentInput): boolean;
  computeSignature(providerOrderId: string, providerPaymentId: string): string;
}

class MockRazorpayProvider implements PaymentProvider {
  public readonly name = 'mock_razorpay';

  async createGatewayOrder(input: CreateGatewayOrderInput) {
    // Mimics Razorpay order ID format: order_<randomHex>
    const providerOrderId = `order_${randomBytes(8).toString('hex')}`;
    void input;
    return { providerOrderId };
  }

  computeSignature(providerOrderId: string, providerPaymentId: string): string {
    return createHmac('sha256', env.PAYMENT_SIGNING_SECRET)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest('hex');
  }

  verifySignature(input: VerifyPaymentInput): boolean {
    const expected = this.computeSignature(input.providerOrderId, input.providerPaymentId);
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(input.signature, 'utf8');

    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }

    return timingSafeEqual(expectedBuf, actualBuf);
  }
}

export const paymentProvider: PaymentProvider = new MockRazorpayProvider();
