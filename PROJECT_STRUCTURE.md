# 📁 CommerceFlow — Project Structure & Wiring Guide

> **Package Manager:** pnpm (with workspaces)  
> **Rule:** Every file does ONE thing. No god files. No 500-line files.

---

## ⚙️ Root Configuration

```
CommerceFlow/
├── package.json               # Root workspace config
├── pnpm-workspace.yaml        # Tells pnpm which folders are packages
├── .gitignore
├── .env.example               # Template (never commit actual .env)
├── README.md
└── LEARNING_GUIDE.md
```

### `pnpm-workspace.yaml`
```yaml
packages:
  - "shared"
  - "server"
  - "client"
```

### Root `package.json`
```json
{
  "name": "commerceflow",
  "private": true,
  "scripts": {
    "dev:server": "pnpm --filter @commerceflow/server dev",
    "dev:client": "pnpm --filter @commerceflow/client dev",
    "dev": "pnpm dev:server & pnpm dev:client",
    "build": "pnpm --filter @commerceflow/server build && pnpm --filter @commerceflow/client build"
  },
  "engines": {
    "node": ">=20.0.0",
    "pnpm": ">=9.0.0"
  }
}
```

---

## 📦 shared/ — Code Used by Both Server & Client

```
shared/
├── package.json
├── constants/
│   ├── index.ts                # Re-exports everything
│   ├── order-status.ts         # Order states
│   ├── payment-status.ts       # Payment states
│   ├── roles.ts                # User roles
│   └── error-codes.ts          # Standardized error codes
├── types/
│   ├── index.ts                # Re-exports everything
│   ├── user.types.ts
│   ├── product.types.ts
│   ├── order.types.ts
│   ├── cart.types.ts
│   ├── payment.types.ts
│   └── api-response.types.ts   # Standard { success, data, error } shape
└── validators/
    ├── index.ts
    ├── email.validator.ts       # isValidEmail() — used by both sides
    └── phone.validator.ts
```

### `shared/package.json`
```json
{
  "name": "@commerceflow/shared",
  "version": "1.0.0",
  "main": "index.ts",
  "types": "index.ts"
}
```

### Why shared/?
```
Without shared/ → you write OrderStatus TWICE (server + client)
                → they drift apart → bugs

With shared/   → ONE definition, imported by both
                → change once, both sides update
```

---

## 🖥️ server/ — Backend (Express + MongoDB + Redis)

```
server/
├── package.json
├── tsconfig.json
├── .env.example
├── nodemon.json               # Auto-restart config for dev
│
└── src/
    ├── server.ts              # Entry point: starts HTTP server
    ├── app.ts                 # Express app: mounts middleware + routes
    │
    │── ─────── CONFIGURATION ──────────────────────────────
    │
    ├── config/
    │   ├── index.ts           # Master config (reads all env vars)
    │   ├── database.ts        # MongoDB connection
    │   ├── redis.ts           # Redis connection
    │   ├── logger.ts          # Logger setup (Pino/Winston)
    │   └── socket.ts          # Socket.IO server setup
    │
    │── ─────── DOMAIN MODULES (one folder = one feature) ──
    │
    ├── modules/
    │   ├── auth/
    │   │   ├── auth.routes.ts
    │   │   ├── auth.controller.ts
    │   │   ├── auth.service.ts
    │   │   ├── auth.validation.ts
    │   │   └── auth.types.ts
    │   │
    │   ├── user/
    │   │   ├── user.routes.ts
    │   │   ├── user.controller.ts
    │   │   ├── user.service.ts
    │   │   ├── user.model.ts
    │   │   ├── user.validation.ts
    │   │   └── user.types.ts
    │   │
    │   ├── product/
    │   │   ├── product.routes.ts
    │   │   ├── product.controller.ts
    │   │   ├── product.service.ts
    │   │   ├── product.model.ts
    │   │   ├── product.validation.ts
    │   │   └── product.types.ts
    │   │
    │   ├── inventory/
    │   │   ├── inventory.routes.ts
    │   │   ├── inventory.controller.ts
    │   │   ├── inventory.service.ts
    │   │   ├── inventory.model.ts
    │   │   └── inventory.types.ts
    │   │
    │   ├── cart/
    │   │   ├── cart.routes.ts
    │   │   ├── cart.controller.ts
    │   │   ├── cart.service.ts
    │   │   ├── cart.model.ts
    │   │   └── cart.types.ts
    │   │
    │   ├── order/
    │   │   ├── order.routes.ts
    │   │   ├── order.controller.ts
    │   │   ├── order.service.ts
    │   │   ├── order.model.ts
    │   │   ├── order.validation.ts
    │   │   ├── order.types.ts
    │   │   └── order.state-machine.ts
    │   │
    │   ├── payment/
    │   │   ├── payment.routes.ts
    │   │   ├── payment.controller.ts
    │   │   ├── payment.service.ts
    │   │   ├── payment.model.ts
    │   │   └── payment.types.ts
    │   │
    │   ├── webhook/
    │   │   ├── webhook.routes.ts
    │   │   ├── webhook.controller.ts
    │   │   ├── webhook.service.ts
    │   │   ├── webhook.model.ts
    │   │   └── webhook.types.ts
    │   │
    │   └── notification/
    │       ├── notification.routes.ts
    │       ├── notification.controller.ts
    │       ├── notification.service.ts
    │       └── notification.types.ts
    │
    │── ─────── MIDDLEWARE (cross-cutting, applies to all) ──
    │
    ├── middleware/
    │   ├── authenticate.ts         # Verify JWT → attach user to req
    │   ├── authorize.ts            # Check role (admin, merchant, etc.)
    │   ├── validate.ts             # Run Zod/Joi schema on req.body
    │   ├── rate-limit.ts           # Redis-based rate limiting
    │   ├── error-handler.ts        # Catch all errors, send clean response
    │   ├── request-id.ts           # Attach UUID to every request
    │   ├── cors.ts                 # CORS configuration
    │   └── helmet.ts               # Security headers
    │
    │── ─────── BACKGROUND JOBS ────────────────────────────
    │
    ├── jobs/
    │   ├── queue.ts                # BullMQ queue setup
    │   ├── worker.ts               # Worker process entry point
    │   ├── processors/
    │   │   ├── email.processor.ts       # Send emails
    │   │   ├── order-timeout.processor.ts   # Cancel unpaid orders
    │   │   ├── inventory-release.processor.ts # Release held stock
    │   │   └── webhook-dispatch.processor.ts  # Send outbound webhooks
    │   └── schedules/
    │       └── cleanup.schedule.ts      # Periodic cleanup tasks
    │
    │── ─────── EVENTS & OUTBOX ────────────────────────────
    │
    ├── events/
    │   ├── event-bus.ts            # In-process event emitter
    │   ├── event-types.ts          # All event names as typed constants
    │   ├── handlers/
    │   │   ├── order-paid.handler.ts       # When order paid → notify merchant
    │   │   ├── order-shipped.handler.ts    # When shipped → notify customer
    │   │   └── inventory-low.handler.ts    # When stock low → alert
    │   └── outbox/
    │       ├── outbox.model.ts     # Outbox collection schema
    │       └── outbox.publisher.ts # Polls outbox, dispatches events
    │
    │── ─────── DATABASE ───────────────────────────────────
    │
    ├── database/
    │   ├── connection.ts           # MongoDB replica set connect
    │   ├── seed.ts                 # Dev seed data
    │   └── indexes.ts              # Create/ensure indexes on startup
    │
    │── ─────── UTILITIES ──────────────────────────────────
    │
    ├── utils/
    │   ├── api-response.ts         # success(), error() response helpers
    │   ├── api-error.ts            # Custom error classes
    │   ├── async-handler.ts        # Wrap async route handlers (catch errors)
    │   ├── pagination.ts           # Cursor/offset pagination
    │   ├── idempotency.ts          # Idempotency key logic
    │   └── crypto.ts               # Hash, token, signature helpers
    │
    │── ─────── TYPE EXTENSIONS ────────────────────────────
    │
    └── types/
        ├── express.d.ts            # Extend Express Request type
        └── environment.d.ts        # Type-safe process.env
```

---

## 🔌 How Files Wire Together (The Flow)

This is the most important part — how small files connect into a working app.

### Step 1: Entry Point → App Setup

```typescript
// server/src/server.ts (TINY — just starts the server)
import { app } from './app';
import { config } from './config';
import { connectDB } from './database/connection';
import { connectRedis } from './config/redis';
import { logger } from './config/logger';

const start = async () => {
  await connectDB();
  await connectRedis();
  
  app.listen(config.port, () => {
    logger.info(`Server running on port ${config.port}`);
  });
};

start();
```

### Step 2: App Mounts Middleware + All Module Routes

```typescript
// server/src/app.ts (mounts everything — still small)
import express from 'express';
import { errorHandler } from './middleware/error-handler';
import { requestId } from './middleware/request-id';
import { authRoutes } from './modules/auth/auth.routes';
import { userRoutes } from './modules/user/user.routes';
import { productRoutes } from './modules/product/product.routes';
import { cartRoutes } from './modules/cart/cart.routes';
import { orderRoutes } from './modules/order/order.routes';
import { paymentRoutes } from './modules/payment/payment.routes';
import { webhookRoutes } from './modules/webhook/webhook.routes';
import { inventoryRoutes } from './modules/inventory/inventory.routes';

const app = express();

// ── Global Middleware ──
app.use(express.json());
app.use(requestId);

// ── Mount Module Routes (each module owns its own routes) ──
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/inventory', inventoryRoutes);

// ── Global Error Handler (must be LAST) ──
app.use(errorHandler);

export { app };
```

### Step 3: Each Module Has Its Own Router

```typescript
// server/src/modules/order/order.routes.ts
// ONLY defines routes — no logic here
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { orderController } from './order.controller';
import { createOrderSchema, updateStatusSchema } from './order.validation';

const router = Router();

// All order routes require authentication
router.use(authenticate);

router.get('/',                    orderController.getMyOrders);
router.get('/:id',                 orderController.getOrderById);
router.post('/', validate(createOrderSchema), orderController.createOrder);

// Only merchant/admin can update order status
router.patch(
  '/:id/status',
  authorize('merchant', 'admin'),
  validate(updateStatusSchema),
  orderController.updateStatus
);

export { router as orderRoutes };
```

### Step 4: Controller Calls Service (Thin Controller)

```typescript
// server/src/modules/order/order.controller.ts
// ONLY handles HTTP — no business logic here
import { Request, Response } from 'express';
import { orderService } from './order.service';
import { asyncHandler } from '../../utils/async-handler';
import { success } from '../../utils/api-response';

export const orderController = {
  
  getMyOrders: asyncHandler(async (req: Request, res: Response) => {
    const orders = await orderService.getOrdersByUser(req.user.id);
    res.json(success(orders));
  }),

  getOrderById: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.getOrderById(req.params.id, req.user.id);
    res.json(success(order));
  }),

  createOrder: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.createOrder(req.user.id, req.body);
    res.status(201).json(success(order));
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.updateStatus(
      req.params.id,
      req.body.status,
      req.user.id
    );
    res.json(success(order));
  }),
};
```

### Step 5: Service Contains Business Logic

```typescript
// server/src/modules/order/order.service.ts
// ALL business logic lives here — testable without HTTP
import { Order } from './order.model';
import { inventoryService } from '../inventory/inventory.service';
import { orderStateMachine } from './order.state-machine';
import { eventBus } from '../../events/event-bus';
import { ApiError } from '../../utils/api-error';

export const orderService = {

  async createOrder(userId: string, data: CreateOrderInput) {
    // 1. Reserve inventory (atomic operation)
    await inventoryService.reserveStock(data.items);

    // 2. Create order with initial status
    const order = await Order.create({
      userId,
      items: data.items,
      status: 'pending',
      statusHistory: [{
        status: 'pending',
        timestamp: new Date(),
        actor: userId,
        reason: 'Order placed',
      }],
    });

    // 3. Emit event (other modules react to this)
    eventBus.emit('order.created', { orderId: order._id, userId });

    return order;
  },

  async updateStatus(orderId: string, newStatus: string, actorId: string) {
    const order = await Order.findById(orderId);
    if (!order) throw new ApiError(404, 'Order not found');

    // Validate state transition using state machine
    if (!orderStateMachine.canTransition(order.status, newStatus)) {
      throw new ApiError(400, `Cannot transition from ${order.status} to ${newStatus}`);
    }

    // Update status and APPEND to history (never lose data)
    order.status = newStatus;
    order.statusHistory.push({
      status: newStatus,
      timestamp: new Date(),
      actor: actorId,
    });

    await order.save();

    // Emit event
    eventBus.emit(`order.${newStatus}`, { orderId, actorId });

    return order;
  },
};
```

### Step 6: Model Defines Schema Only

```typescript
// server/src/modules/order/order.model.ts
// ONLY schema definition — no logic
import mongoose, { Schema, Document } from 'mongoose';

const statusHistorySchema = new Schema({
  status:    { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  actor:     { type: String, required: true },
  reason:    { type: String },
}, { _id: false });

const orderItemSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  name:      { type: String, required: true },
  price:     { type: Number, required: true },
  quantity:  { type: Number, required: true },
}, { _id: false });

const orderSchema = new Schema({
  userId:         { type: Schema.Types.ObjectId, ref: 'User', required: true },
  items:          { type: [orderItemSchema], required: true },
  totalAmount:    { type: Number, required: true },
  status:         { type: String, default: 'pending' },
  statusHistory:  { type: [statusHistorySchema], default: [] },
  paymentId:      { type: String },
  shippingAddress: {
    street: String,
    city: String,
    state: String,
    pincode: String,
  },
  idempotencyKey: { type: String, unique: true, sparse: true },
}, { timestamps: true });

// Indexes for fast queries
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1 });

export const Order = mongoose.model('Order', orderSchema);
```

---

## The Request Flow (How a Request Travels)

```
User clicks "Place Order"
       │
       ▼
  [middleware/request-id.ts]     → Attach UUID to request
       │
  [middleware/authenticate.ts]   → Verify JWT, attach user to req
       │
  [middleware/validate.ts]       → Validate body against Zod schema
       │
  [modules/order/order.routes.ts]      → Match POST /api/orders
       │
  [modules/order/order.controller.ts]  → Extract data from req
       │
  [modules/order/order.service.ts]     → Business logic:
       │                                  - reserve inventory
       │                                  - create order
       │                                  - emit event
       │
  [modules/order/order.model.ts]       → Save to MongoDB
       │
  [events/event-bus.ts]                → 'order.created' event fires
       │
  [events/handlers/order-created.handler.ts] → Queue email job
       │
  [jobs/processors/email.processor.ts]       → Send confirmation email
       │
  [utils/api-response.ts]             → Format { success: true, data: order }
       │
       ▼
  Response sent to user: 201 Created
```

---

## 🌐 client/ — Frontend (React + Vite + TypeScript)

```
client/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
│
└── src/
    ├── main.tsx                    # Entry point
    ├── App.tsx                     # Router setup
    │
    │── ─────── PAGES (one per route) ──────────────────
    │
    ├── pages/
    │   ├── Home.tsx
    │   ├── Login.tsx
    │   ├── Register.tsx
    │   │
    │   ├── products/
    │   │   ├── ProductList.tsx      # /products
    │   │   └── ProductDetail.tsx    # /products/:id
    │   │
    │   ├── cart/
    │   │   └── Cart.tsx             # /cart
    │   │
    │   ├── checkout/
    │   │   ├── Checkout.tsx         # /checkout (wizard parent)
    │   │   ├── ShippingStep.tsx     # Step 1
    │   │   ├── PaymentStep.tsx      # Step 2
    │   │   └── ReviewStep.tsx       # Step 3
    │   │
    │   ├── orders/
    │   │   ├── OrderHistory.tsx     # /orders
    │   │   └── OrderDetail.tsx      # /orders/:id
    │   │
    │   ├── merchant/               # /merchant/*
    │   │   ├── MerchantLayout.tsx   # Sidebar layout for merchant
    │   │   ├── Dashboard.tsx
    │   │   ├── ProductManager.tsx
    │   │   ├── OrderManager.tsx
    │   │   └── InventoryManager.tsx
    │   │
    │   └── admin/                  # /admin/*
    │       ├── AdminLayout.tsx
    │       ├── Dashboard.tsx
    │       ├── UserManager.tsx
    │       └── AuditLog.tsx
    │
    │── ─────── COMPONENTS (reusable pieces) ───────────
    │
    ├── components/
    │   ├── ui/                     # Generic (used everywhere)
    │   │   ├── Button.tsx
    │   │   ├── Input.tsx
    │   │   ├── Select.tsx
    │   │   ├── Modal.tsx
    │   │   ├── Spinner.tsx
    │   │   ├── Badge.tsx
    │   │   ├── Toast.tsx
    │   │   ├── Pagination.tsx
    │   │   ├── EmptyState.tsx
    │   │   └── ErrorBoundary.tsx
    │   │
    │   ├── layout/                 # App shell
    │   │   ├── Header.tsx
    │   │   ├── Footer.tsx
    │   │   ├── Sidebar.tsx
    │   │   └── ProtectedRoute.tsx  # Redirect if not logged in
    │   │
    │   ├── product/                # Product-specific
    │   │   ├── ProductCard.tsx
    │   │   ├── ProductGrid.tsx
    │   │   ├── ProductFilters.tsx
    │   │   └── ProductVariantSelector.tsx
    │   │
    │   ├── cart/
    │   │   ├── CartItem.tsx
    │   │   ├── CartSummary.tsx
    │   │   └── CartIcon.tsx        # Header cart with count badge
    │   │
    │   └── order/
    │       ├── OrderCard.tsx
    │       ├── OrderTimeline.tsx    # Visual statusHistory
    │       └── OrderStatusBadge.tsx # Colored status pill
    │
    │── ─────── HOOKS (reusable logic) ─────────────────
    │
    ├── hooks/
    │   ├── useAuth.ts              # Current user, login state
    │   ├── useCart.ts              # Cart add/remove/update
    │   ├── useProducts.ts         # Fetch products with filters
    │   ├── useOrders.ts           # Fetch user orders
    │   ├── useSocket.ts           # WebSocket connection
    │   ├── useDebounce.ts         # Debounce search input
    │   └── usePagination.ts       # Pagination state
    │
    │── ─────── CONTEXT (global state) ─────────────────
    │
    ├── context/
    │   ├── AuthContext.tsx         # Auth state + provider
    │   ├── CartContext.tsx         # Cart state + provider
    │   └── SocketContext.tsx       # Socket.IO connection
    │
    │── ─────── SERVICES (API calls) ───────────────────
    │
    ├── services/
    │   ├── api.ts                  # Axios instance + interceptors
    │   ├── auth.service.ts         # login(), register(), logout()
    │   ├── product.service.ts      # getProducts(), getProduct()
    │   ├── cart.service.ts         # getCart(), addToCart()
    │   ├── order.service.ts        # createOrder(), getOrders()
    │   └── payment.service.ts      # createPayment(), verifyPayment()
    │
    │── ─────── UTILITIES ──────────────────────────────
    │
    ├── utils/
    │   ├── format-price.ts         # ₹2,999.00
    │   ├── format-date.ts          # "2 hours ago"
    │   ├── cn.ts                   # Tailwind class merger
    │   └── storage.ts              # localStorage wrapper
    │
    │── ─────── TYPES ──────────────────────────────────
    │
    ├── types/
    │   └── routes.ts               # Route path constants
    │
    │── ─────── ASSETS ─────────────────────────────────
    │
    └── assets/
        ├── images/
        └── styles/
            └── globals.css         # Tailwind imports + global styles
```

---

## File Count Per Module — Proof It's Manageable

| Module | Files | Each File Responsibility |
|--------|-------|-------------------------|
| `order/` | 7 | routes, controller, service, model, validation, types, state-machine |
| `product/` | 6 | routes, controller, service, model, validation, types |
| `auth/` | 5 | routes, controller, service, validation, types |
| `cart/` | 5 | routes, controller, service, model, types |
| `payment/` | 5 | routes, controller, service, model, types |
| `inventory/` | 5 | routes, controller, service, model, types |
| `webhook/` | 5 | routes, controller, service, model, types |
| `notification/` | 4 | routes, controller, service, types |

**Each file: 30-80 lines max.** No file should ever exceed 150 lines.

---

## Scalability Proof

```
Today (Day 1):
  8 modules, ~50 backend files, ~40 frontend files

6 months later — need to add "Reviews" feature:
  1. Create server/src/modules/review/
  2. Add review.routes.ts, review.controller.ts, etc.
  3. Mount in app.ts: app.use('/api/reviews', reviewRoutes)
  4. Create client/src/components/review/
  5. DONE. Zero changes to existing modules.

1 year later — need to extract "Payment" into a microservice:
  1. The entire payment/ folder is already self-contained
  2. Move it to its own repo
  3. Replace import with HTTP call
  4. Rest of the app doesn't change
```

---

## ⚠️ Rules to Keep It Clean

1. **Controllers NEVER call the database directly** → always go through service
2. **Services NEVER access `req` or `res`** → they receive plain data, return plain data
3. **Models NEVER contain business logic** → only schema definition + indexes
4. **Routes NEVER contain logic** → only wire middleware + controller methods
5. **Modules NEVER import from other module's internal files** → only from that module's service
6. **Frontend services NEVER contain UI logic** → only API calls
7. **Components NEVER call APIs directly** → use hooks or context

```
✅ order.service.ts imports from inventory.service.ts   (service → service)
❌ order.controller.ts imports from inventory.model.ts   (controller → other model)
❌ order.routes.ts contains database queries              (routes → DB directly)
```
