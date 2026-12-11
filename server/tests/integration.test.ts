import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectMongo, disconnectMongo } from '../src/database/mongo.js';
import { connectRedis, disconnectRedis, redis } from '../src/database/redis.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';
import { cancelOrderTimeout, closeQueues } from '../src/jobs/queues.js';
import { Inventory } from '../src/modules/inventory/inventory.model.js';
import { Order } from '../src/modules/order/order.model.js';
import { Product } from '../src/modules/product/product.model.js';
import { productService } from '../src/modules/product/product.service.js';
import { User } from '../src/modules/user/user.model.js';

const runId = randomUUID().slice(0, 8);
const testEmail = `test_${runId}@commerceflow.local`;
const testSku = `TEST-RACE-${runId.toUpperCase()}`;

let app: ReturnType<typeof createApp>;
let userId = '';
let accessToken = '';
let raceProductId = '';

beforeAll(async () => {
  await Promise.all([connectMongo(), connectRedis()]);
  app = createApp();
});

afterAll(async () => {
  if (redis.status === 'ready') {
    if (userId) {
      const createdOrders = await Order.find({ userId }).select('_id').lean();
      for (const o of createdOrders) {
        await cancelOrderTimeout(o._id.toString());
      }
      const refreshKeys = await redis.keys(`auth:refresh:${userId}:*`);
      if (refreshKeys.length > 0) await redis.del(...refreshKeys);
    }
    const rlKeys = await redis.keys(`ratelimit:test-${runId}:*`);
    if (rlKeys.length > 0) await redis.del(...rlKeys);
  }
  if (userId) {
    await Order.deleteMany({ userId }).catch(() => {});
  }
  if (raceProductId) {
    await Inventory.deleteMany({ productId: raceProductId }).catch(() => {});
    await Product.deleteMany({ _id: raceProductId }).catch(() => {});
  }
  await User.deleteMany({ email: testEmail }).catch(() => {});

  await closeQueues();
  await Promise.allSettled([disconnectMongo(), disconnectRedis()]);
});

describe('API Security, Rate Limit & Concurrency Integration', () => {
  it('returns health check with X-Request-Id header', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.success).toBe(true);
  });

  it('blocks NoSQL operator injection ($ne) with 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $ne: '' }, password: 'Password123' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('enforces Redis sliding-window rate limit (3 allowed, 4th returns 429)', async () => {
    const miniApp = express();
    miniApp.get(
      '/limited',
      createRateLimiter({
        scope: `test-${runId}`,
        windowMs: 5000,
        max: 3,
        bypassInTest: false,
      }),
      (_req, res) => res.json({ ok: true })
    );
    miniApp.use(errorHandler);

    for (let i = 0; i < 3; i++) {
      const ok = await request(miniApp).get('/limited');
      expect(ok.status).toBe(200);
    }

    const blocked = await request(miniApp).get('/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeTruthy();
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('locks public signup role to customer even if admin is sent', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Buyer',
      email: testEmail,
      password: 'Password123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('customer');
    userId = res.body.data.user.id;
    accessToken = res.body.data.accessToken;
  });

  it('prevents overselling when 5 concurrent orders compete for stock = 1', async () => {
    const created = await productService.createProduct(userId, {
      name: `Limited Drop ${runId}`,
      description: 'Concurrency race test item',
      pricePaise: 10_000,
      category: 'electronics',
      sku: testSku,
      initialStock: 1,
    });
    raceProductId = (created.product as { _id: { toString(): string } })._id.toString();

    const payload = {
      items: [{ productId: raceProductId, quantity: 1 }],
      shippingAddress: {
        street: '100 Race Condition Way',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        request(app)
          .post('/api/v1/orders')
          .set('Authorization', `Bearer ${accessToken}`)
          .set('Idempotency-Key', `race-${runId}-${idx}`)
          .send(payload)
      )
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(4);

    const finalInventory = await Inventory.findOne({ productId: raceProductId }).lean();
    expect(finalInventory?.stock).toBe(0);
    expect(finalInventory?.reserved).toBe(1);
  });
});
