import { redis } from '../../database/redis.js';
import { AppError } from '../../utils/api-error.js';
import { couponService } from '../coupon/coupon.service.js';
import { Inventory } from '../inventory/inventory.model.js';
import { Product } from '../product/product.model.js';
import { calculateOrderPricing } from './pricing.js';

const CART_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function cartKey(userId: string) {
  return `cart:${userId}`;
}

export const cartService = {
  async getRawItems(userId: string): Promise<Array<{ productId: string; quantity: number }>> {
    const rawHash = await redis.hgetall(cartKey(userId));
    return Object.entries(rawHash)
      .map(([productId, qty]) => ({ productId, quantity: Number.parseInt(qty, 10) }))
      .filter((item) => Number.isInteger(item.quantity) && item.quantity > 0);
  },

  /**
   * Server-authoritative repricing:
   * Redis only stores { productId: quantity }. Prices & stock are always fetched live from MongoDB.
   */
  async getCart(userId: string, couponCode?: string) {
    const rawItems = await this.getRawItems(userId);
    if (rawItems.length === 0) {
      return {
        items: [],
        coupon: null,
        pricing: calculateOrderPricing(0, 0),
      };
    }

    const productIds = rawItems.map((i) => i.productId);
    const [products, inventories] = await Promise.all([
      Product.find({ _id: { $in: productIds } }).lean(),
      Inventory.find({ productId: { $in: productIds } }).lean(),
    ]);

    const productMap = new Map(products.map((p) => [p._id.toString(), p]));
    const stockMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv.stock]));

    let subtotalPaise = 0;
    const items = rawItems.map((entry) => {
      const product = productMap.get(entry.productId);
      const availableStock = stockMap.get(entry.productId) ?? 0;
      const isAvailable = Boolean(product && product.isActive);
      const unitPricePaise = isAvailable ? product!.pricePaise : 0;
      const lineTotalPaise = unitPricePaise * entry.quantity;
      subtotalPaise += lineTotalPaise;

      return {
        productId: entry.productId,
        name: product?.name ?? 'Unavailable Product',
        unitPricePaise,
        quantity: entry.quantity,
        lineTotalPaise,
        availableStock,
        inStock: isAvailable && availableStock >= entry.quantity,
      };
    });

    let appliedCoupon: { code: string; discountPaise: number } | null = null;
    if (couponCode) {
      appliedCoupon = await couponService.previewDiscount(couponCode, subtotalPaise);
    }

    const pricing = calculateOrderPricing(subtotalPaise, appliedCoupon?.discountPaise ?? 0);
    return { items, coupon: appliedCoupon, pricing };
  },

  async addItem(userId: string, productId: string, quantity: number) {
    const [product, inventory] = await Promise.all([
      Product.findById(productId).lean(),
      Inventory.findOne({ productId }).lean(),
    ]);

    if (!product || !product.isActive) {
      throw AppError.notFound('Product not found or inactive');
    }

    const key = cartKey(userId);
    const existingQtyRaw = await redis.hget(key, productId);
    const currentQty = existingQtyRaw ? Number.parseInt(existingQtyRaw, 10) : 0;
    const nextQty = currentQty + quantity;

    if (!inventory || inventory.stock < nextQty) {
      throw AppError.conflict(
        `Only ${inventory?.stock ?? 0} unit(s) available in stock`
      );
    }

    await redis.hset(key, productId, String(nextQty));
    await redis.expire(key, CART_TTL_SECONDS);

    return this.getCart(userId);
  },

  async updateItem(userId: string, productId: string, quantity: number) {
    const key = cartKey(userId);

    if (quantity === 0) {
      await redis.hdel(key, productId);
      return this.getCart(userId);
    }

    const [product, inventory] = await Promise.all([
      Product.findById(productId).lean(),
      Inventory.findOne({ productId }).lean(),
    ]);

    if (!product || !product.isActive) {
      throw AppError.notFound('Product not found or inactive');
    }
    if (!inventory || inventory.stock < quantity) {
      throw AppError.conflict(
        `Only ${inventory?.stock ?? 0} unit(s) available in stock`
      );
    }

    await redis.hset(key, productId, String(quantity));
    await redis.expire(key, CART_TTL_SECONDS);

    return this.getCart(userId);
  },

  async removeItem(userId: string, productId: string) {
    await redis.hdel(cartKey(userId), productId);
    return this.getCart(userId);
  },

  async clearCart(userId: string) {
    await redis.del(cartKey(userId));
    return this.getCart(userId);
  },
};
