import { describe, expect, it } from 'vitest';
import {
  assertOrderTransition,
  canOrderTransition,
} from '../src/modules/order/order.state-machine.js';

describe('Order State Machine', () => {
  it('allows valid forward lifecycle transitions', () => {
    expect(canOrderTransition('pending', 'payment_pending')).toBe(true);
    expect(canOrderTransition('payment_pending', 'paid')).toBe(true);
    expect(canOrderTransition('paid', 'processing')).toBe(true);
    expect(canOrderTransition('processing', 'shipped')).toBe(true);
    expect(canOrderTransition('shipped', 'delivered')).toBe(true);
    expect(canOrderTransition('delivered', 'refunded')).toBe(true);
  });

  it('blocks skipping payment directly to delivered', () => {
    expect(canOrderTransition('pending', 'delivered')).toBe(false);
    expect(() => assertOrderTransition('pending', 'delivered')).toThrow(
      /Invalid order transition/
    );
  });

  it('treats cancelled and refunded as terminal states', () => {
    expect(canOrderTransition('cancelled', 'paid')).toBe(false);
    expect(canOrderTransition('refunded', 'processing')).toBe(false);
  });
});
