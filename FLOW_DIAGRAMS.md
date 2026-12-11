# 🔄 CommerceFlow — Visual Architecture & Flow Diagrams

> Open **Preview** (`Ctrl + Shift + V` in IDE with *Markdown Preview Mermaid Support*, or view directly on **GitHub**) to see all diagrams rendered automatically at any screen size.

---

## 1. Cross-Database ID Map (How Everything Connects)

```mermaid
erDiagram
    USERS_MONGO ||--o{ ORDERS_MONGO : "places (userId)"
    PRODUCTS_MONGO ||--|| INVENTORIES_MONGO : "1-to-1 stock (productId)"
    PRODUCTS_MONGO ||--o{ ORDERS_MONGO : "snapshot in items[]"
    ORDERS_MONGO ||--o{ PAYMENTS_PG : "linked by order_id"
    PAYMENTS_PG ||--o{ LEDGER_ENTRIES_PG : "2+ immutable rows (payment_id)"
    PAYMENTS_PG ||--o{ OUTBOX_EVENTS_PG : "atomic events (aggregate_id)"
    WEBHOOK_EVENTS_PG }o..|| PAYMENTS_PG : "triggers capture/fail"

    USERS_MONGO {
        ObjectId _id
        string email
        string role
    }
    PRODUCTS_MONGO {
        ObjectId _id
        string slug
        int pricePaise
    }
    INVENTORIES_MONGO {
        ObjectId productId
        string sku
        int stock
        int reserved
    }
    ORDERS_MONGO {
        ObjectId _id
        ObjectId userId
        int totalPaise
        string status
        string idempotencyKey
    }
    PAYMENTS_PG {
        uuid id
        text order_id
        text provider_order_id
        text provider_payment_id
        int amount_paise
        text status
    }
    LEDGER_ENTRIES_PG {
        bigint id
        uuid payment_id
        text account
        text entry_type
        int amount_paise
    }
    WEBHOOK_EVENTS_PG {
        uuid id
        text provider_event_id
        text event_type
        text status
    }
    OUTBOX_EVENTS_PG {
        uuid id
        text aggregate_id
        text event_type
        text status
        int attempts
    }
```

---

## 2. Flow 1: Identity & Hybrid Auth (`Register → Refresh → Logout`)

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client / Postman
    participant API as Express API
    participant Mongo as MongoDB (users)
    participant Redis as Redis (RAM)

    Note over Client,Redis: 1. Register / Login
    Client->>API: POST /auth/register {name, email, password}
    API->>API: bcrypt.hash(pw, 12) & force role='customer'
    API->>Mongo: INSERT user (_id, passwordHash, role)
    API->>Redis: SET auth:refresh:<uid>:<jti> = "1" (TTL 7d)
    API-->>Client: 201 {user, accessToken (15m)} + Cookie: cf_refresh_token

    Note over Client,Redis: 2. Protected Request (Stateless)
    Client->>API: GET /auth/me (Authorization: Bearer accessToken)
    API->>API: Verify JWT signature in RAM (no Redis lookup!)
    API-->>Client: 200 {user}

    Note over Client,Redis: 3. Token Rotation (/refresh)
    Client->>API: POST /auth/refresh (Cookie: cf_refresh_token)
    API->>Redis: DEL auth:refresh:<uid>:<old_jti> (returns 1)
    API->>Mongo: SELECT user by _id (reads fresh role & isActive)
    API->>Redis: SET auth:refresh:<uid>:<new_jti> = "1" (TTL 7d)
    API-->>Client: 200 {new accessToken} + new Cookie: cf_refresh_token

    Note over Client,Redis: 4. Logout (Immediate Revocation)
    Client->>API: POST /auth/logout (Cookie: cf_refresh_token)
    API->>Redis: DEL auth:refresh:<uid>:<jti>
    API-->>Client: 200 Clear-Cookie
```

---

## 3. Flow 2: Product Creation & Atomic Inventory

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Merchant / Buyer
    participant API as Express API
    participant Prod as MongoDB (products)
    participant Inv as MongoDB (inventories)

    Note over Merchant,Inv: 1. Transactional Product + Inventory Creation
    Merchant->>API: POST /products {name, pricePaise, sku, initialStock}
    API->>Prod: START TRANSACTION (rs0) -> INSERT product
    API->>Inv: INSERT inventory {productId, sku, stock: 2, reserved: 0}
    Note right of Inv: Duplicate SKU? Entire transaction ROLLS BACK!
    API-->>Merchant: 201 {product, inventory}

    Note over Merchant,Inv: 2. Atomic Stock Reservation (No Overselling)
    Merchant->>API: POST /inventory/:id/reserve {quantity: 2}
    API->>Inv: findOneAndUpdate({stock >= 2}, {$inc: {stock: -2, reserved: +2}})
    API-->>Merchant: 200 {stock: 0, reserved: 2}

    Merchant->>API: POST /inventory/:id/reserve {quantity: 1}
    API->>Inv: Filter {stock >= 1} matches 0 docs!
    API-->>Merchant: 409 CONFLICT (Insufficient stock)
```

---

## 4. Flow 3: Order → Payment → Double-Entry Ledger → Refund

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer / Merchant
    participant API as Express API
    participant Mongo as MongoDB (orders & inventories)
    participant PG as PostgreSQL (payments & ledger)
    participant GW as Razorpay Provider

    Note over User,GW: Step 1 — Place Order (Idempotent + ACID)
    User->>API: POST /orders (Header: Idempotency-Key #1, {items, address})
    API->>Mongo: Transaction: inventories.stock -1, reserved +1
    API->>Mongo: Transaction: INSERT orders (status='pending', totalPaise=499900)
    API-->>User: 201 {order, replayed: false}

    Note over User,GW: Step 2 — Initiate Payment
    User->>API: POST /payments/initiate (Header: Idempotency-Key #2, {orderId})
    API->>GW: Create gateway order (499900 INR)
    GW-->>API: provider_order_id (order_...)
    API->>PG: INSERT payments (id=UUID, status='created', provider_payment_id=NULL)
    API->>Mongo: UPDATE orders.status = 'payment_pending'
    API-->>User: 201 {payment, replayed: false}

    Note over User,GW: Step 3 — Customer Pays (or /dev-signature in local dev)
    User->>GW: Completes UPI/Card using provider_order_id
    GW-->>User: provider_payment_id (pay_...) + HMAC signature

    Note over User,GW: Step 4 — Verify Signature & Capture
    User->>API: POST /payments/verify {providerOrderId, providerPaymentId, signature}
    API->>API: Verify HMAC-SHA256 (timingSafeEqual)
    API->>PG: BEGIN + SELECT ... FOR UPDATE (row lock)
    API->>PG: UPDATE payments SET status='captured', provider_payment_id='pay_...'
    API->>PG: INSERT ledger_entries: #1 DEBIT customer_clearing, #2 CREDIT platform_escrow
    API->>Mongo: Transaction: inventories.reserved -1 & orders.status = 'paid'
    API-->>User: 200 {payment, order}

    Note over User,GW: Step 5 — Refund (Merchant / Admin)
    User->>API: POST /payments/orders/:orderId/refund {reason}
    API->>PG: BEGIN + UPDATE payments SET status='refunded'
    API->>PG: INSERT ledger_entries: #3 DEBIT platform_escrow, #4 CREDIT refund_payable
    API->>Mongo: UPDATE orders.status = 'refunded'
    API-->>User: 200 {payment, order}
```

### Exact Fields Changed Per Step

| Step | Endpoint | Request Data | Response | MongoDB Changes | PostgreSQL Changes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Order** | `POST /orders` | `Idempotency-Key`, `items`, `shippingAddress` | `201` `{ order, replayed }` | `inventories`: `stock -qty`, `reserved +qty`; `orders`: new `_id`, `status='pending'` | — |
| **2. Initiate** | `POST /payments/initiate` | `Idempotency-Key`, `orderId` | `201` `{ payment, replayed }` | `orders`: `status='payment_pending'` | `payments`: new `id`, `provider_order_id`, `status='created'` |
| **3. Dev Sign** | `POST /payments/dev-signature` | `providerOrderId` | `200` `{ providerPaymentId, signature }` | — | — |
| **4. Verify** | `POST /payments/verify` | `providerOrderId`, `providerPaymentId`, `signature` | `200` `{ payment, order }` | `inventories`: `reserved -qty`; `orders`: `status='paid'` | `payments`: `status='captured'`, `provider_payment_id`; `ledger_entries`: `+2` (`DEBIT` + `CREDIT`) |
| **5. Refund** | `POST /payments/orders/:id/refund` | `reason` | `200` `{ payment, order }` | `orders`: `status='refunded'` | `payments`: `status='refunded'`; `ledger_entries`: `+2` reversing rows |

---

## 5. Flow 4: Inbound Webhook + Deduplication + Transactional Outbox

```mermaid
sequenceDiagram
    autonumber
    participant GW as Razorpay Server
    participant API as Express (/webhooks/razorpay)
    participant PG as PostgreSQL (webhook_events, payments, outbox_events)
    participant Worker as Outbox Dispatcher (every 3s)
    participant Mongo as MongoDB (orders & inventories)

    Note over GW,Mongo: Case A — Browser closed before /verify, Webhook saves the order!
    GW->>API: POST /webhooks/razorpay + Header: X-Webhook-Signature
    API->>API: Verify HMAC on rawBody bytes (timingSafeEqual)
    API->>PG: INSERT webhook_events ON CONFLICT (provider_event_id) DO NOTHING
    Note right of PG: Duplicate eventId? Returns 200 {deduplicated: true} immediately!

    API->>PG: BEGIN + SELECT payments FOR UPDATE
    API->>PG: UPDATE payments status='captured' + INSERT 2 ledger_entries
    API->>PG: INSERT outbox_events (status='pending', event_type='payment.captured')
    API->>PG: COMMIT (Payment + Ledger + Outbox commit atomically!)
    API->>Mongo: Transaction: inventories.reserved -1 & orders.status = 'paid'
    API->>PG: UPDATE webhook_events SET status='processed'
    API-->>GW: 200 {deduplicated: false, status: 'processed'}

    Note over Worker,PG: Background Outbox Dispatcher
    Worker->>PG: SELECT outbox_events WHERE status='pending' FOR UPDATE SKIP LOCKED
    Worker->>Worker: Emit internal event (emails, merchant webhooks, analytics)
    Worker->>PG: UPDATE outbox_events SET status='published', published_at=NOW()
```

### Fields Changed in Flow 4

| Step | Endpoint | Request | Response | PostgreSQL Changes | MongoDB Changes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Webhook Capture** | `POST /webhooks/razorpay` *(public, real prod)* | Header `X-Webhook-Signature` + `{ eventId, eventType, payload }` | `200` `{ deduplicated, status }` | `webhook_events`: `received → processed`; `payments`: `captured`; `ledger_entries`: `+2`; `outbox_events`: `+1 pending` | `orders`: `status='paid'`; `inventories`: `reserved -qty` |
| **Webhook Failed** | `POST /webhooks/razorpay` *(`payment.failed`)* | Same, with `eventType: 'payment.failed'` | `200` `{ status: 'processed' \| 'ignored' }` | `payments`: `created → failed` *(ignored if already `captured`!)*; `outbox_events`: `+1` | *(order stays `payment_pending` so customer can retry!)* |
| **Duplicate Webhook** | `POST /webhooks/razorpay` *(same `eventId`)* | Same payload & signature | `200` `{ deduplicated: true }` | *(none — blocked by `UNIQUE provider_event_id`)* | *(none)* |
| **Outbox Poll** | *(background every 3s)* | — | — | `outbox_events`: `status: 'pending' → 'published'`, `attempts +1`, `published_at` | *(none)* |
| **Dev Sign Helper** | `POST /webhooks/dev-sign` *(local dev only)* | `{ eventId, eventType, payload }` | `200` `{ signature, rawJsonBody }` | — *(does NOT exist in prod; simulates Razorpay signing)* | — |

---

## 6. Flow 5: Redis Cart + Coupon + Server Repricing + Checkout

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Customer
    participant API as Express API
    participant Redis as Redis Hash (cart:userId)
    participant Mongo as MongoDB (products, inventories, coupons, orders)

    Note over Buyer,Mongo: 1. Add to Cart (stores ONLY productId -> qty in Redis!)
    Buyer->>API: POST /cart/items {productId, quantity: 1}
    API->>Mongo: Verify Product active & Inventory.stock >= 1
    API->>Redis: HSET cart:<userId> <productId> "1" + EXPIRE 30d
    API->>Mongo: Re-fetch live prices & compute GST + Shipping
    API-->>Buyer: 200 {items, pricing}

    Note over Buyer,Mongo: 2. Preview Cart with Coupon
    Buyer->>API: GET /cart?couponCode=WELCOME10
    API->>Redis: HGETALL cart:<userId>
    API->>Mongo: Fetch live Product prices + validate Coupon
    API-->>Buyer: 200 {items, coupon: {discountPaise}, pricing: {subtotal, discount, tax, shipping, total}}

    Note over Buyer,Mongo: 3. Checkout from Cart (Atomic Stock + Atomic Coupon + Clear Cart)
    Buyer->>API: POST /orders/checkout (Idempotency-Key, {shippingAddress, couponCode})
    API->>API: Check idempotency BEFORE reading cart!
    API->>Redis: HGETALL cart:<userId>
    API->>Mongo: ACID Transaction: reserveStock + claimCoupon ($inc usedCount) + INSERT Order
    API->>Redis: DEL cart:<userId>
    API-->>Buyer: 201 {order, replayed: false}
```

### Fields Changed in Flow 5

| Step | Endpoint | Request | Response | Redis Changes | MongoDB Changes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Create Coupon** *(merchant)* | `POST /coupons` | `{ code, discountType, discountValue, usageLimit }` | `201` `{ coupon }` | — | `coupons`: new doc (`usedCount: 0`) |
| **Add to Cart** | `POST /cart/items` | `{ productId, quantity }` | `200` `{ cart }` | `HSET cart:<uid> <pid> <qty>` (`TTL 30d`) | *(reads `products`, `inventories`)* |
| **View / Reprice Cart** | `GET /cart?couponCode=...` | query `couponCode` | `200` `{ items, coupon, pricing }` | `HGETALL cart:<uid>` | *(reads live prices, stock, coupon)* |
| **Checkout Cart** | `POST /orders/checkout` | `Idempotency-Key`, `{ shippingAddress, couponCode? }` | `201` `{ order, replayed }` | `DEL cart:<uid>` | `inventories`: `stock -qty`, `reserved +qty`; `coupons`: `usedCount +1`; `orders`: new `_id` |

---

## 7. Flow 6: BullMQ Delayed Jobs & Socket.IO Realtime Tracking

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Customer (Browser / Postman)
    participant API as Express + Socket.IO
    participant Redis as Redis (BullMQ Queues + Pub/Sub)
    participant Worker as BullMQ Workers
    participant Mongo as MongoDB (orders & inventories)

    Note over Buyer,Mongo: 0. Connect WebSocket with JWT
    Buyer->>API: WebSocket Connect (auth: { token: accessToken })
    API->>API: Verify JWT -> socket.join("user:" + userId)

    Note over Buyer,Mongo: 1. Place Order -> Schedules 60s Delayed Timeout Job
    Buyer->>API: POST /orders/checkout
    API->>Mongo: Reserve stock + create Order (status='pending')
    API->>Redis: BullMQ ZADD bull:order-timeout:delayed (delay=60000ms)
    API-->>Buyer: Emit 'order:updated' {status: 'pending'} to room user:<uid>

    alt Customer DOES NOT PAY within 60s
        Redis->>Worker: Timer fires -> delivers job {orderId}
        Worker->>Mongo: Transaction: if still pending -> releaseStock + status='cancelled'
        Worker-->>Buyer: Emit 'order:updated' {status: 'cancelled', reason: 'expired'}
    else Customer PAYS in time (via /verify or /webhook)
        API->>Mongo: Confirm stock + status='paid'
        API->>Redis: Remove delayed job 'order-timeout-<orderId>'
        API-->>Buyer: Emit 'order:updated' {status: 'paid'}
        Note over API,Worker: Outbox Dispatcher -> eventBus -> BullMQ 'notifications' (3 retries)
    end
```

### Fields Changed in Flow 6

| Event | Trigger | Redis Changes | MongoDB Changes | Realtime Socket Event |
| :--- | :--- | :--- | :--- | :--- |
| **Order Created** | `POST /orders` or `/checkout` | Adds delayed job `order-timeout-<id>` (`ZSET`) | `orders`: `pending`, `inventories`: `reserved +qty` | `order:updated` (`pending`) |
| **Order Paid** | `/verify` or `/razorpay` | Removes delayed timeout job; enqueues `notifications` job | `orders`: `paid`, `inventories`: `reserved -qty` | `order:updated` (`paid`) |
| **60s Timeout Fires** | Unpaid after `ORDER_PAYMENT_TIMEOUT_MS` | Job moves `delayed → completed` (`removeOnComplete`) | `orders`: `cancelled`, `inventories`: `stock +qty, reserved -qty` | `order:updated` (`cancelled`) |

---

## 8. Flow 7: Request Security Pipeline & Redis Sliding-Window Rate Limiter

```mermaid
flowchart LR
    Req["Incoming HTTP Request"] --> Helmet["helmet() + cors() + 100kb JSON limit"]
    Helmet --> ReqId["requestIdMiddleware (UUID)"]
    ReqId --> Sanitize["sanitizeInput (Block $, ., __proto__)"]
    Sanitize -->|Prohibited key| Err400["400 BAD_REQUEST"]
    Sanitize -->|Clean| HealthCheck{"Path = /health?"}
    HealthCheck -->|Yes| Health["200 OK (Exempt from limit)"]
    HealthCheck -->|No| RL["Redis Lua Sliding-Window ZSET"]
    RL -->|ZCARD >= max| Err429["429 RATE_LIMITED + Retry-After"]
    RL -->|Allowed| Route["Module Route -> validate() -> Controller -> Service"]
```

---

## 9. Flow 8: React Frontend (`client/`) — RAM Token, Single-Flight Refresh & Checkout UI

```mermaid
sequenceDiagram
    autonumber
    actor User as Browser (React :5173)
    participant Vite as Vite Proxy
    participant API as Express API (:5000)

    Note over User,API: 1. Page Reload / New Tab -> Silent Cookie Restore
    User->>Vite: POST /api/v1/auth/refresh (HttpOnly cf_refresh_token auto-sent)
    Vite->>API: Proxies same-origin request + cookie
    API-->>User: 200 {accessToken} (stored ONLY in JS RAM, never localStorage!)
    User->>API: GET /api/v1/auth/me (Bearer accessToken)

    Note over User,API: 2. 1-Hour Expiry -> Single-Flight 401 Interceptor
    User->>API: 3 parallel requests fail with 401
    API-->>User: 401 UNAUTHORIZED
    Note right of User: refreshPromise lock ensures ONLY ONE /auth/refresh fires!
    User->>API: POST /auth/refresh (rotates Redis jti once)
    API-->>User: 200 {new accessToken}
    User->>API: Automatically retries all 3 queued requests!

    Note over User,API: 3. Checkout Wizard -> Socket.IO Live Updates
    User->>API: POST /orders/checkout (Idempotency-Key in useRef)
    User->>API: POST /payments/initiate -> /dev-signature -> /verify (or /webhooks/razorpay)
    API-->>User: WebSocket 'order:updated' -> live banner + timeline refresh!
```

---

## 10. Flow 9: Production Deployment Topology (Nginx + Split API & Worker Containers)

```mermaid
flowchart TB
    Browser["Browser (:8080)"] -->|"/ -> Static React SPA"| Nginx["Nginx Reverse Proxy (:80)"]
    Nginx -->|"/api/* (X-Forwarded-For)"| API["API Container (server.js)<br/>RUN_EMBEDDED_WORKERS=false"]
    Nginx -->|"/socket.io/* (Upgrade: websocket)"| API

    API <--> Mongo["MongoDB (rs0)"]
    API <--> PG["PostgreSQL 16"]
    API <--> Redis["Redis 7 (Sessions, Cart, Rate Limit, Queues, Pub/Sub)"]

    Worker["Worker Container (worker.js)<br/>Outbox Dispatcher + BullMQ Workers"] <--> Mongo
    Worker <--> PG
    Worker <--> Redis

    Worker -->|"redis.publish('cf:order:updated')"| Redis
    Redis -->|"Pub/Sub delivers to API room user:id"| API
```






