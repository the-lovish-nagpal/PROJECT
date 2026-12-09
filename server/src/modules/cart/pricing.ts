export interface OrderPricingBreakdown {
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  shippingPaise: number;
  totalPaise: number;
}

const FREE_SHIPPING_THRESHOLD_PAISE = 50_000; // ₹500
const STANDARD_SHIPPING_PAISE = 4_900;        // ₹49
const GST_RATE_PERCENT = 18;                  // 18% GST

export function calculateOrderPricing(
  subtotalPaise: number,
  discountPaise = 0
): OrderPricingBreakdown {
  if (subtotalPaise <= 0) {
    return {
      subtotalPaise: 0,
      discountPaise: 0,
      taxablePaise: 0,
      taxPaise: 0,
      shippingPaise: 0,
      totalPaise: 0,
    };
  }

  const clampedDiscount = Math.min(Math.max(0, discountPaise), subtotalPaise);
  const taxablePaise = subtotalPaise - clampedDiscount;
  const taxPaise = Math.round((taxablePaise * GST_RATE_PERCENT) / 100);
  const shippingPaise =
    subtotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE ? 0 : STANDARD_SHIPPING_PAISE;
  const totalPaise = taxablePaise + taxPaise + shippingPaise;

  return {
    subtotalPaise,
    discountPaise: clampedDiscount,
    taxablePaise,
    taxPaise,
    shippingPaise,
    totalPaise,
  };
}
