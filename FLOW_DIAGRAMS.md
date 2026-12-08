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
