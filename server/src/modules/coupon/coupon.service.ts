import { ClientSession } from 'mongoose';
import { AppError } from '../../utils/api-error.js';
import { Coupon, ICoupon } from './coupon.model.js';
import type { CreateCouponInput } from './coupon.validation.js';

export function computeDiscountPaise(coupon: ICoupon, subtotalPaise: number): number {
  let rawDiscount =
    coupon.discountType === 'percentage'
      ? Math.round((subtotalPaise * coupon.discountValue) / 100)
      : coupon.discountValue;

  if (coupon.maxDiscountPaise !== null) {
    rawDiscount = Math.min(rawDiscount, coupon.maxDiscountPaise);
  }

  return Math.min(rawDiscount, subtotalPaise);
}

function assertCouponEligibility(coupon: ICoupon | null, subtotalPaise: number): asserts coupon is ICoupon {
  if (!coupon || !coupon.isActive) {
    throw AppError.notFound('Invalid or inactive coupon code');
  }
  if (coupon.expiresAt && coupon.expiresAt <= new Date()) {
    throw AppError.conflict('Coupon has expired');
  }
  if (subtotalPaise < coupon.minOrderPaise) {
    throw AppError.conflict(
      `Minimum order of ${coupon.minOrderPaise} paise required for coupon ${coupon.code}`
    );
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw AppError.conflict('Coupon usage limit reached');
  }
}

export const couponService = {
  async createCoupon(input: CreateCouponInput) {
    const existing = await Coupon.findOne({ code: input.code }).lean();
    if (existing) {
      throw AppError.conflict(`Coupon "${input.code}" already exists`);
    }

    return Coupon.create({
      code: input.code,
      discountType: input.discountType,
      discountValue: input.discountValue,
      maxDiscountPaise: input.maxDiscountPaise ?? null,
      minOrderPaise: input.minOrderPaise,
      usageLimit: input.usageLimit ?? null,
      expiresAt: input.expiresAt ?? null,
    });
  },

  async listCoupons() {
    return Coupon.find().sort({ createdAt: -1 }).lean();
  },

  async previewDiscount(rawCode: string, subtotalPaise: number) {
    const code = rawCode.trim().toUpperCase();
    const coupon = await Coupon.findOne({ code });
    assertCouponEligibility(coupon, subtotalPaise);

    return {
      code: coupon.code,
      discountPaise: computeDiscountPaise(coupon, subtotalPaise),
    };
  },

  /**
   * Atomically verifies usageLimit + expiry + minOrder AND increments usedCount
   * inside the checkout transaction so concurrent users cannot over-claim limited coupons.
   */
  async claimCoupon(rawCode: string, subtotalPaise: number, session: ClientSession) {
    const code = rawCode.trim().toUpperCase();
    const now = new Date();

    const claimed = await Coupon.findOneAndUpdate(
      {
        code,
        isActive: true,
        minOrderPaise: { $lte: subtotalPaise },
        $and: [
          { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
          {
            $or: [
              { usageLimit: null },
              { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
            ],
          },
        ],
      },
      { $inc: { usedCount: 1 } },
      { returnDocument: 'after', session }
    );

    if (!claimed) {
      // Run eligibility check to return an accurate user-facing error reason
      const doc = await Coupon.findOne({ code }).session(session);
      assertCouponEligibility(doc, subtotalPaise);
      throw AppError.conflict('Coupon could not be applied');
    }

    return {
      code: claimed.code,
      discountPaise: computeDiscountPaise(claimed, subtotalPaise),
    };
  },
};
