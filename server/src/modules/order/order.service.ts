import { createHash } from 'node:crypto';
import { OrderStatus, UserRole } from '@commerceflow/shared';
import mongoose from 'mongoose';
import { emitOrderUpdate } from '../../config/socket.js';
import { cancelOrderTimeout, scheduleOrderTimeout } from '../../jobs/queues.js';
import { AppError } from '../../utils/api-error.js';
import { cartService } from '../cart/cart.service.js';
import { calculateOrderPricing } from '../cart/pricing.js';
import { couponService } from '../coupon/coupon.service.js';
import { inventoryService } from '../inventory/inventory.service.js';
import { Product } from '../product/product.model.js';
import { IOrder, Order, OrderItemSnapshot } from './order.model.js';
import { assertOrderTransition } from './order.state-machine.js';
import type { CheckoutFromCartInput, CreateOrderInput } from './order.validation.js';

function hashPayload(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

// Merge duplicate product lines and sort by productId to prevent lock-order deadlocks
function normalizeItems(items: CreateOrderInput['items']) {
  const merged = new Map<string, number>();
  for (const item of items) {
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(merged.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, quantity]) => ({ productId, quantity }));
}

async function checkIdempotency(userId: string, idempotencyKey: string, requestHash: string) {
  const existing = await Order.findOne({ userId, idempotencyKey }).lean();
  if (!existing) return null;

  if (existing.requestHash !== requestHash) {
    throw AppError.conflict('Idempotency-Key was already used with a different order payload');
  }
  return existing;
}

async function executeOrderTransaction(params: {
  userId: string;
  items: CreateOrderInput['items'];
  shippingAddress: CreateOrderInput['shippingAddress'];
  couponCode?: string;
  idempotencyKey?: string;
  requestHash?: string;
}) {
  const itemsToReserve = normalizeItems(params.items);
  const session = await mongoose.startSession();

  try {
    let createdOrder: IOrder | undefined;

    await session.withTransaction(async () => {
      const snapshots: OrderItemSnapshot[] = [];
      let subtotalPaise = 0;

      for (const item of itemsToReserve) {
        const product = await Product.findById(item.productId).session(session).lean();
        if (!product || !product.isActive) {
          throw AppError.notFound(`Product ${item.productId} not found or inactive`);
        }

        await inventoryService.reserveStock(item.productId, item.quantity, session);

        snapshots.push({
          productId: product._id,
          name: product.name,
          pricePaise: product.pricePaise,
          quantity: item.quantity,
        });
        subtotalPaise += product.pricePaise * item.quantity;
      }

      let claimedCoupon: { code: string; discountPaise: number } | undefined;
      if (params.couponCode) {
        claimedCoupon = await couponService.claimCoupon(
          params.couponCode,
          subtotalPaise,
          session
        );
      }

      const pricing = calculateOrderPricing(subtotalPaise, claimedCoupon?.discountPaise ?? 0);

      const [order] = await Order.create(
        [
          {
            userId: params.userId,
            items: snapshots,
            subtotalPaise: pricing.subtotalPaise,
            discountPaise: pricing.discountPaise,
            taxPaise: pricing.taxPaise,
            shippingPaise: pricing.shippingPaise,
            totalPaise: pricing.totalPaise,
            ...(claimedCoupon ? { couponCode: claimedCoupon.code } : {}),
            status: 'pending',
            statusHistory: [
              {
                status: 'pending',
                timestamp: new Date(),
                actor: params.userId,
                reason: 'Order placed and inventory reserved',
              },
            ],
            shippingAddress: params.shippingAddress,
            ...(params.idempotencyKey
              ? { idempotencyKey: params.idempotencyKey, requestHash: params.requestHash }
              : {}),
          },
        ],
        { session }
      );

      createdOrder = order;
    });

    const orderId = createdOrder!._id.toString();
    await scheduleOrderTimeout(orderId);
    emitOrderUpdate(params.userId, { orderId, status: 'pending', reason: 'Order created' });

    return { order: createdOrder!, replayed: false };
  } finally {
    await session.endSession();
  }
}

export const orderService = {
  async createOrder(userId: string, input: CreateOrderInput, idempotencyKey?: string) {
    const requestHash = idempotencyKey ? hashPayload(input) : undefined;
    if (idempotencyKey && requestHash) {
      const existing = await checkIdempotency(userId, idempotencyKey, requestHash);
      if (existing) return { order: existing, replayed: true };
    }

    return executeOrderTransaction({
      userId,
      items: input.items,
      shippingAddress: input.shippingAddress,
      couponCode: input.couponCode,
      idempotencyKey,
      requestHash,
    });
  },

  async checkoutFromCart(userId: string, input: CheckoutFromCartInput, idempotencyKey?: string) {
    const requestHash = idempotencyKey
      ? hashPayload({ fromCart: true, ...input })
      : undefined;

    // Check idempotency BEFORE reading cart (first attempt cleared the Redis cart)
    if (idempotencyKey && requestHash) {
      const existing = await checkIdempotency(userId, idempotencyKey, requestHash);
      if (existing) return { order: existing, replayed: true };
    }

    const rawItems = await cartService.getRawItems(userId);
    if (rawItems.length === 0) {
      throw AppError.badRequest('Your cart is empty');
    }

    const result = await executeOrderTransaction({
      userId,
      items: rawItems,
      shippingAddress: input.shippingAddress,
      couponCode: input.couponCode,
      idempotencyKey,
      requestHash,
    });

    await cartService.clearCart(userId);
    return result;
  },

  async getMyOrders(userId: string) {
    return Order.find({ userId }).sort({ createdAt: -1 }).lean();
  },

  async getAllOrders() {
    return Order.find().sort({ createdAt: -1 }).limit(50).lean();
  },

  async getOrderById(orderId: string, requesterId: string, requesterRole: UserRole) {
    const order = await Order.findById(orderId).lean();
    if (!order) {
      throw AppError.notFound('Order not found');
    }

    const isOwner = order.userId.toString() === requesterId;
    const isStaff = requesterRole === 'merchant' || requesterRole === 'admin' || requesterRole === 'support';
    if (!isOwner && !isStaff) {
      throw AppError.forbidden('You can only access your own orders');
    }

    return order;
  },

  async updateStatus(
    orderId: string,
    nextStatus: OrderStatus,
    actorId: string,
    actorRole: UserRole,
    reason?: string
  ) {
    const session = await mongoose.startSession();
    try {
      let updatedOrder: IOrder | undefined;

      await session.withTransaction(async () => {
        const order = await Order.findById(orderId).session(session);
        if (!order) {
          throw AppError.notFound('Order not found');
        }

        const isOwner = order.userId.toString() === actorId;
        const isStaff = actorRole === 'merchant' || actorRole === 'admin';

        // Customers may only cancel their own unpaid orders
        if (!isStaff) {
          if (!isOwner || nextStatus !== 'cancelled') {
            throw AppError.forbidden('Only merchants/admins can perform this status change');
          }
          if (order.status !== 'pending' && order.status !== 'payment_pending') {
            throw AppError.conflict('Paid or shipped orders cannot be self-cancelled');
          }
        }

        const previousStatus = order.status;
        assertOrderTransition(previousStatus, nextStatus);

        // Release reserved inventory if cancelling an unpaid order
        if (
          nextStatus === 'cancelled' &&
          (previousStatus === 'pending' || previousStatus === 'payment_pending')
        ) {
          for (const item of order.items) {
            await inventoryService.releaseStock(
              item.productId.toString(),
              item.quantity,
              session
            );
          }
        }

        order.status = nextStatus;
        order.statusHistory.push({
          status: nextStatus,
          timestamp: new Date(),
          actor: actorId,
          ...(reason ? { reason } : {}),
        });

        await order.save({ session });
        updatedOrder = order;
      });

      if (nextStatus === 'cancelled') {
        await cancelOrderTimeout(orderId);
      }
      emitOrderUpdate(updatedOrder!.userId.toString(), {
        orderId,
        status: nextStatus,
        reason,
      });

      return updatedOrder!;
    } finally {
      await session.endSession();
    }
  },

  async expireUnpaidOrder(orderId: string): Promise<{ expired: boolean }> {
    const session = await mongoose.startSession();
    let expiredUserId: string | undefined;

    try {
      await session.withTransaction(async () => {
        const order = await Order.findById(orderId).session(session);
        if (!order) return;

        // Idempotent guard: only expire orders still awaiting payment
        if (order.status !== 'pending' && order.status !== 'payment_pending') {
          return;
        }

        for (const item of order.items) {
          await inventoryService.releaseStock(item.productId.toString(), item.quantity, session);
        }

        order.status = 'cancelled';
        order.statusHistory.push({
          status: 'cancelled',
          timestamp: new Date(),
          actor: 'system',
          reason: 'Unpaid order expired automatically',
        });

        await order.save({ session });
        expiredUserId = order.userId.toString();
      });

      if (expiredUserId) {
        emitOrderUpdate(expiredUserId, {
          orderId,
          status: 'cancelled',
          reason: 'Unpaid order expired automatically',
        });
        return { expired: true };
      }
      return { expired: false };
    } finally {
      await session.endSession();
    }
  },

  async markPaymentPending(orderId: string, actorId: string) {
    const order = await Order.findById(orderId);
    if (!order) {
      throw AppError.notFound('Order not found');
    }
    if (order.status === 'payment_pending') {
      return order;
    }

    assertOrderTransition(order.status, 'payment_pending');
    order.status = 'payment_pending';
    order.statusHistory.push({
      status: 'payment_pending',
      timestamp: new Date(),
      actor: actorId,
      reason: 'Payment initiated',
    });
    await order.save();
    emitOrderUpdate(order.userId.toString(), {
      orderId,
      status: 'payment_pending',
      reason: 'Payment initiated',
    });
    return order;
  },

  async markPaid(orderId: string, providerPaymentId: string) {
    const session = await mongoose.startSession();
    try {
      let updatedOrder: IOrder | undefined;

      await session.withTransaction(async () => {
        const order = await Order.findById(orderId).session(session);
        if (!order) {
          throw AppError.notFound('Order not found');
        }
        if (order.status === 'paid') {
          updatedOrder = order;
          return;
        }

        assertOrderTransition(order.status, 'paid');

        // Confirm reserved stock (removes held units from `reserved`)
        for (const item of order.items) {
          await inventoryService.confirmReservedStock(
            item.productId.toString(),
            item.quantity,
            session
          );
        }

        order.status = 'paid';
        order.statusHistory.push({
          status: 'paid',
          timestamp: new Date(),
          actor: 'system',
          reason: `Payment captured (${providerPaymentId})`,
        });

        await order.save({ session });
        updatedOrder = order;
      });

      await cancelOrderTimeout(orderId);
      emitOrderUpdate(updatedOrder!.userId.toString(), {
        orderId,
        status: 'paid',
        reason: `Payment captured (${providerPaymentId})`,
      });

      return updatedOrder!;
    } finally {
      await session.endSession();
    }
  },

  async markRefunded(orderId: string, actorId: string, reason: string) {
    const order = await Order.findById(orderId);
    if (!order) {
      throw AppError.notFound('Order not found');
    }
    if (order.status === 'refunded') {
      return order;
    }

    assertOrderTransition(order.status, 'refunded');
    order.status = 'refunded';
    order.statusHistory.push({
      status: 'refunded',
      timestamp: new Date(),
      actor: actorId,
      reason,
    });
    await order.save();
    emitOrderUpdate(order.userId.toString(), {
      orderId,
      status: 'refunded',
      reason,
    });
    return order;
  },
};
