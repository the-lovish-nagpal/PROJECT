import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { apiRateLimiter } from './middleware/rate-limit.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { requestLoggerMiddleware } from './middleware/request-logger.js';
import { sanitizeInput } from './middleware/sanitize.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { cartRoutes } from './modules/cart/cart.routes.js';
import { couponRoutes } from './modules/coupon/coupon.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { inventoryRoutes } from './modules/inventory/inventory.routes.js';
import { orderRoutes } from './modules/order/order.routes.js';
import { paymentRoutes } from './modules/payment/payment.routes.js';
import { productRoutes } from './modules/product/product.routes.js';
import { webhookRoutes } from './modules/webhook/webhook.routes.js';

export function createApp(): Express {
  const app = express();

  // Trust 1 proxy hop (Nginx/ALB) so req.ip & rate limits see real client IPs
  app.set('trust proxy', 1);

  // Security headers and cross-origin rules
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );

  // Body & cookie parsing with explicit size limit + rawBody capture for webhook HMAC verification
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  // Attach correlation ID, structured logger, and NoSQL-injection sanitizer
  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);
  app.use(sanitizeInput);

  // Health probes stay exempt from API rate limiting
  app.use(`${env.API_PREFIX}/health`, healthRoutes);
  app.use(env.API_PREFIX, apiRateLimiter);

  // Mount module routes
  app.use(`${env.API_PREFIX}/auth`, authRoutes);
  app.use(`${env.API_PREFIX}/products`, productRoutes);
  app.use(`${env.API_PREFIX}/inventory`, inventoryRoutes);
  app.use(`${env.API_PREFIX}/cart`, cartRoutes);
  app.use(`${env.API_PREFIX}/coupons`, couponRoutes);
  app.use(`${env.API_PREFIX}/orders`, orderRoutes);
  app.use(`${env.API_PREFIX}/payments`, paymentRoutes);
  app.use(`${env.API_PREFIX}/webhooks`, webhookRoutes);

  // 404 + centralized error handler (must be registered last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
