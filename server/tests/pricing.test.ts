import { describe, expect, it } from 'vitest';
import { calculateOrderPricing } from '../src/modules/cart/pricing.js';

describe('Integer Pricing Engine', () => {
  it('returns zeroed breakdown for empty cart', () => {
    expect(calculateOrderPricing(0, 0)).toEqual({
      subtotalPaise: 0,
      discountPaise: 0,
      taxablePaise: 0,
      taxPaise: 0,
      shippingPaise: 0,
      totalPaise: 0,
    });
  });

  it('charges standard ₹49 shipping below ₹500 threshold and 18% GST', () => {
    const result = calculateOrderPricing(20_000, 0); // ₹200
    expect(result).toEqual({
      subtotalPaise: 20_000,
      discountPaise: 0,
      taxablePaise: 20_000,
      taxPaise: 3_600,
      shippingPaise: 4_900,
      totalPaise: 28_500,
    });
  });

  it('grants free shipping at/above ₹500 and clamps discount to subtotal', () => {
    const result = calculateOrderPricing(100_000, 150_000); // discount > subtotal
    expect(result).toEqual({
      subtotalPaise: 100_000,
      discountPaise: 100_000,
      taxablePaise: 0,
      taxPaise: 0,
      shippingPaise: 0,
      totalPaise: 0,
    });
  });
});
