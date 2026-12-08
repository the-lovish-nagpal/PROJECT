# 🏗️ CommerceFlow — HLD & LLD Mastery Guide

> **Goal:** Learn High-Level Design (HLD) and Low-Level Design (LLD) by building a production-grade commerce platform step by step.
> **Approach:** AI-assisted micro-steps — you ask, analyze, learn, then move forward. No blind copy-paste.

---

## ⚙️ AI Agent Instructions (READ FIRST)

> **These rules are mandatory for any AI agent working on this project.**

### 🚫 Hard Rules

1. **NEVER run commands.** Do not execute `npm install`, `docker-compose up`, `git init`, or any CLI command. The user will run all commands manually.
2. **NEVER download or install anything.** No package installations, no dependency fetches, no binary downloads. Only provide the exact commands the user should run.
3. **NEVER auto-execute scripts.** If a script needs to run (seed data, migrations, tests), write the script file and tell the user the exact command to execute it.

### ✅ What the AI Agent Should Do

- **Write code files** — Create/edit source files, configs, schemas, etc.
- **Provide commands as text** — When a command is needed, present it in a fenced code block with a clear label:
  ```
  👉 Run this command:
  npm install express mongoose redis
  ```
- **Explain before writing** — Every file or code block must come with a "why" explanation. The user is here to learn, not to copy-paste.
- **Wait for confirmation** — After providing a command, wait for the user to confirm they ran it before proceeding.
- **Go micro-step by micro-step** — One concept, one file, one decision at a time. Never dump 10 files at once.
- **Ask questions** — If a design decision has trade-offs, present them and let the user decide.
- **Target senior-level depth** — Explain trade-offs, failure modes, alternatives, and production concerns. No beginner hand-holding.
- **Keep answers short & to the point** — Concise explanations without fluff.
- **Postman + Database Visualization on every feature** — Provide step-by-step Postman requests (URL, headers, body, cookies) AND exact DB inspection commands (`mongosh`, `psql`, `redis-cli`) so the user can visually see every DB entry created, updated, or deleted.
- **Keep `FLOW_DIAGRAMS.md` updated** — For every new feature or flow built, add/update a clear visual flow diagram in `FLOW_DIAGRAMS.md` showing the Request sent, Response returned, and exact DB fields created/changed at every step.
- **Commit & Push reminder after every change** — At the end of every micro-step, always provide the exact `git add`, `git commit`, and `git push` commands for the user to run manually (with a clean conventional commit message).

### 📋 Workflow Template

For each learning step, follow this pattern:

```
1. 🎯 CONCEPT   — What are we learning and why?
2. 🧠 THEORY    — Explain the design principle / pattern (with trade-offs)
3. 📝 EXERCISE  — User thinks about it, answers a question
4. 💻 CODE      — Write the implementation (explain every decision)
5. 👉 COMMANDS  — List any commands the user needs to run (user runs them)
6. ✅ VERIFY    — How to confirm it works (user runs verification)
7. 🔍 REVIEW    — What could go wrong? What would you change in production?
```

---

## 📖 What Is CommerceFlow?

A **multi-role commerce platform** where:
- **Customers** browse, buy, pay (Razorpay), track orders, request refunds
- **Merchants** manage catalog, inventory, orders, fulfillment, webhooks
- **Admins** monitor operations, audit events, moderate
- **Support agents** search orders, communicate with customers
- **Integration consumers** receive signed outbound webhooks

### Why This Project Teaches Senior Engineering

This is **not a CRUD app**. It forces you to solve real distributed-system problems:

| Problem | Why It's Hard |
|---------|--------------|
| Customer clicks "Pay" twice | Idempotency design |
| Browser closes after payment | Can't trust browser callbacks |
| Webhooks arrive out of order | State machine + deduplication |
| Two users buy the last item | Concurrency + atomic updates |
| Worker crashes mid-job | Idempotent job processing |
| WebSocket client disconnects | Reconnect + replay |
| Deployment fails after DB change | Expand-migrate-contract |

---

## 🏛️ Part 1: HIGH-LEVEL DESIGN (HLD)

> HLD = **What** are the components, **how** do they talk, **why** this architecture.

### 1.1 Architecture Decision: Modular Monolith

```
Browser (Storefront + Admin)
   | HTTPS REST / Socket.IO
   v
Reverse Proxy / Load Balancer (TLS, routing, limits)
   |
   +---> Express API (modular monolith) ---> MongoDB replica set
   |              |                         (system of record)
   |              +---> Redis (cache, queue, rate limits, socket adapter)
   |              +---> Payment provider (Razorpay)
   |              +---> Object storage (product images, invoices)
   |
   +---> Worker process <--- BullMQ / Redis
          |-- email / invoice / webhook delivery
          |-- reservation expiry / payment reconciliation
          +-- notification fan-out
```

#### Key HLD Decisions to Understand and Defend

| Decision | Reasoning |
|----------|-----------|
| **Modular monolith** (not microservices) | One deployment = simpler ops, shared transactions, easier debugging. Split only when you can name a real scaling/ownership problem. |
| **Separate worker process** | Background jobs (email, webhooks, reconciliation) run from the same codebase but don't block HTTP request handling. |
| **MongoDB** as primary store | Document model fits products/orders with embedded snapshots. Understand when PostgreSQL is better (complex joins, financial ledgers). |
| **Redis** for multiple roles | Cache, BullMQ queue backend, rate limiting counters, Socket.IO cross-instance fan-out. |
| **Razorpay hosted checkout** | Never handle raw card data. Server creates order -> client opens hosted checkout -> server verifies signature + webhook. |

#### HLD Concepts You Must Be Able to Explain

1. **Why not microservices from day 1?** — You can't split what you don't understand. Modular boundaries first, service extraction later (Phase 5 scaling).
2. **Why a separate worker?** — CPU-heavy or slow tasks (PDF generation, email, webhook delivery) must not block the event loop of the API process.
3. **Why REST + WebSocket (not just one)?** — REST for durable commands/queries. WebSocket for ephemeral live updates (order status, typing indicators). Different delivery guarantees.
4. **Why outbox pattern?** — Dual-write problem: if you commit to DB then publish to queue and crash between them, the event is lost. Outbox ensures atomicity.
5. **Why idempotency keys?** — Network retries, user double-clicks, webhook replays can all cause duplicate requests. Idempotency ensures "effectively-once" business outcomes.

### 1.2 Technology Stack

| Layer | Choice | Why / What to Learn |
|-------|--------|-------------------|
| Language | TypeScript (full-stack) | Types at API boundaries, generics, narrowing, discriminated unions, runtime validation |
| Frontend | React + Vite + TypeScript | Core React mental model. Add Next.js later for SSR/SEO |
| Client data | TanStack Query | Server-state cache, invalidation, optimistic updates |
| Forms/UI | React Hook Form + Zod | Validation, controlled/uncontrolled, accessibility |
| API | Node.js LTS + Express | HTTP lifecycle, middleware, async errors, graceful shutdown |
| Database | MongoDB (replica set) + Mongoose | Document modeling, indexes, transactions, query plans |
| Cache / Jobs | Redis + BullMQ | Caching, rate limiting, job retries, scheduling |
| Realtime | Socket.IO | Rooms, auth, reconnect, Redis adapter |
| Payments | Razorpay (test mode) | Hosted checkout, server verification, webhooks, refunds |
| Testing | Vitest + Supertest + Playwright | Unit, integration, contract, E2E |
| Observability | Pino + OpenTelemetry | Structured logs, metrics, traces |
| Infrastructure | Docker Compose -> AWS -> Terraform | Reproducible envs, networking, secrets, rollback |

### 1.3 Repository Structure

```
commerceflow/
  apps/
    web/                  # React customer + admin application
    api/                  # Express HTTP + Socket.IO entrypoint
    worker/               # BullMQ workers and schedulers
  packages/
    contracts/            # Zod schemas, DTOs, event contracts
    domain/               # Shared domain types/state transitions (not DB models)
    config/               # Typed config and environment validation
    observability/        # logger, tracing, metrics helpers
  infra/
    docker/ nginx/ terraform/
  docs/
    architecture/ adr/ runbooks/ api/ threat-model/
  tests/
    fixtures/ integration/ load/
  .github/workflows/
```

### 1.4 Functional Modules Overview

| Module | Features | Engineering Depth |
|--------|----------|------------------|
| **Identity and Access** | Register, login, logout, email verify, password reset, refresh rotation, RBAC | Auth vs authz, secure cookies, revocation, brute-force defense |
| **Tenant/Store** | Create store, members, roles, settings | Multi-tenant boundaries, isolation, permissions |
| **Catalog** | Products, variants/SKUs, categories, images, search, filters | Data modeling, pagination, indexes, CDN |
| **Inventory** | Available/reserved/committed stock, adjustments, low-stock alerts | Atomic updates, oversell prevention, race conditions |
| **Cart and Pricing** | Cart CRUD, coupons/promotions, tax/shipping calculation | Server-authoritative pricing, money precision |
| **Checkout and Orders** | Order creation, snapshots, state machine, cancellation | Idempotency, transactions, saga/compensation |
| **Payments** | Razorpay checkout, verification, capture/refund, attempts | External side effects, signature validation, reconciliation |
| **Webhooks** | Inbound provider + outbound merchant webhooks | Raw-body HMAC, deduplication, retries, SSRF defense |
| **Realtime** | Order progress, admin board, support chat, notifications | Socket auth, rooms, delivery guarantees, reconnect/replay |
| **Background Jobs** | Emails, invoices, reservation expiry, webhook delivery | Queues, retries, backoff, idempotent workers |
| **Operations** | Dashboards, audit logs, health endpoints, metrics, tracing | Observability, SLOs, incident diagnosis |

### 1.5 Communication Patterns

| Tool | Use For | NOT For |
|------|---------|---------|
| REST/HTTP | Commands, queries, durable business ops | High-frequency ephemeral presence |
| Socket.IO | Live order status, chat, presence | System of record (unless persisted) |
| SSE | One-way server-to-browser streams | Bidirectional flows |
| Redis Pub/Sub | Cross-instance fan-out/invalidation | Durable queue or guaranteed delivery |
| BullMQ (Redis) | Durable async jobs with retries | Real-time user-facing responses |

---

## 🔬 Part 2: LOW-LEVEL DESIGN (LLD)

> LLD = **How** each component works internally — data models, state machines, algorithms, code structure.

### 2.1 Domain Model — Core Collections

| Collection | Key Fields | Important Indexes |
|-----------|------------|------------------|
| `users` | emailNormalized, passwordHash, status, profile | Unique `emailNormalized`; `status+createdAt` |
| `sessions` | userId, refreshTokenHash, familyId, expiresAt, revokedAt | Unique token identifier; TTL for cleanup only |
| `stores` | ownerId, slug, name, settings, status | Unique `slug`; `ownerId+status` |
| `memberships` | storeId, userId, role, permissions | Unique `{storeId,userId}` |
| `products` | storeId, title, slug, status, categoryIds, imageKeys | Unique `{storeId,slug}`; `{storeId,status,createdAt}` |
| `variants` | storeId, productId, sku, priceMinor, currency | Unique `{storeId,sku}` |
| `inventory` | storeId, variantId, onHand, reserved, version | Unique `{storeId,variantId}` |
| `carts` | userId/guestId, storeId, items, version | Unique active cart per owner/store |
| `orders` | storeId, customerId, orderNumber, itemsSnapshot, totalsMinor, status, version | Unique `orderNumber`; `{customerId,createdAt}` |
| `payments` | orderId, provider, providerOrderId, amountMinor, status, attempts | Unique `providerPaymentId` |
| `webhookEvents` | provider, eventId, signatureValid, processingStatus | Unique `{provider,eventId}` |
| `outboxEvents` | eventId, aggregateId, type, payload, publishedAt | Unique `eventId` |

#### Modeling Rules You Must Defend

1. **Embed vs Reference**: Embed data read/updated together and bounded in size. Reference independently owned or unbounded data.
2. **Snapshot at order time**: Copy product name, price, tax into the order. Historical orders must NOT change when product listings change.
3. **Money as integers**: Store amounts in **minor units** (paise). Never use floating-point for money. Define rounding rules.
4. **Indexes from query patterns**: Use ESR (Equality, Sort, Range). Measure with `explain()`. Know COLLSCAN vs IXSCAN.
5. **Cursor pagination**: Not offset pagination. Offset gets expensive and produces shifting pages at scale.
6. **Optimistic concurrency**: Version field + conditional update to prevent lost updates.
7. **TTL indexes are not precise schedulers**: TTL deletion is asynchronous. Reservation expiry must be driven by a worker, not assumed to happen at an exact second.
8. **Short transactions only**: Never hold a MongoDB transaction open while calling a payment API or email provider.

### 2.2 Order State Machine

```
PENDING_PAYMENT --> CONFIRMED --> PROCESSING --> SHIPPED --> DELIVERED
       |                |              |                        |
       v                v              v                        v
  PAYMENT_FAILED   CANCELLED    CANCELLED              RETURN_REQUESTED
  EXPIRED          REFUND_PENDING  REFUND_PENDING
  CANCELLED            |              |
                       v              v
               PARTIALLY_REFUNDED / REFUNDED / REFUND_FAILED
```

**Critical rule**: Keep **order state** and **payment state** separate. An order can be CONFIRMED while a partial refund exists. Payment status models attempts/captures/refunds independently.

### 2.3 Checkout Sequence (The Most Critical Workflow)

```
Step 1: Client sends checkout with cart ID, address ID, Idempotency-Key
Step 2: Server reloads current prices, promotions, tax, stock (NEVER trust browser prices)
Step 3: Server atomically reserves inventory + creates pending order + payment-attempt record
Step 4: Server creates Razorpay order (with provider idempotency) — NOT inside DB transaction
Step 5: Client opens hosted checkout
Step 6: Server verifies checkout signature using server-stored provider order ID
Step 7: Provider webhook arrives -> verify HMAC -> deduplicate -> persist -> acknowledge -> process async
Step 8: On confirmed payment -> transition order -> commit reservation -> write outbox event
Step 9: Scheduled reconciliation worker checks unresolved attempts against provider APIs
```

### 2.4 Inventory Concurrency (LLD Deep Dive)

The classic **race condition**: two users buy the last item simultaneously.

```
UNSAFE (read-then-write):
   Thread A reads: available = 1   OK
   Thread B reads: available = 1   OK
   Thread A writes: reserved += 1  -> reserved = 1
   Thread B writes: reserved += 1  -> reserved = 2  OVERSOLD!

SAFE (conditional atomic update):
   UPDATE inventory
   WHERE variantId = ? AND (onHand - reserved) >= requestedQty
   SET reserved = reserved + requestedQty, version = version + 1
```

- For multi-SKU: short transaction + deterministic SKU ordering (prevents deadlocks)
- Add unique reservation record + idempotency key (retry can't reserve twice)
- **Test**: 50-100 concurrent requests -> assert `onHand >= reserved >= 0`

### 2.5 Idempotency Design

For `POST /checkout`, `POST /refunds`, `POST /webhook-endpoints`:

```
Idempotency Record
  key: string (Idempotency-Key header)
  actorId: string (scoped to user/tenant)
  requestHash: string (hash of request body)
  status: IN_PROGRESS | COMPLETED | FAILED
  responseRef: ObjectId (pointer to result)
  expiresAt: Date

  Rules:
  - Same key + same body -> return cached response
  - Same key + different body -> 409 Conflict
  - Concurrent same key -> unique index prevents race
```

### 2.6 Webhook Processing (Inbound)

```
POST /webhooks/razorpay
  1. Preserve raw request bytes (do NOT parse before signature check)
  2. Validate X-Razorpay-Signature (HMAC-SHA256 over raw bytes)
  3. Validate account/mode and event shape
  4. INSERT event using unique (provider, providerEventId)
  5. If already present -> return 2xx (deduplicate)
  6. Enqueue event ID for async processing
  7. Return 2xx after durable acceptance (fast!)

Worker (async):
  8. Load event + current payment/order state
  9. Apply allowed idempotent state transition
  10. Write audit + outbox event in same DB transaction
  11. Emit live update / notification
```

### 2.7 Transactional Outbox Pattern

```
THE BUG (dual-write problem):
  1. API commits order to MongoDB     OK
  2. API publishes "order.created"    CRASH HERE
  -> Order exists but no event is published

THE FIX (Outbox):
  1. In ONE transaction: write order + write outbox event record
  2. Worker polls outbox for unpublished events
  3. Worker publishes event + marks outbox record as delivered
  4. Consumer deduplicates by eventId (publication can repeat)
```

### 2.8 Backend Layering (Request Flow)

```
Route --> Middleware --> Controller --> Use Case --> Domain --> Repository
  |          |              |              |            |           |
  |      Auth, RBAC     HTTP->Command   Orchestrate   Pure rules  MongoDB
  |      Validation     Command->HTTP   Transaction   Invariants  Provider
  |      Rate limit     Status codes    Boundary      No Express  Adapters
  |      Request ID                                   No Mongoose
```

**Rule**: HTTP concerns stay in controller. Database queries stay in repository. Domain is framework-agnostic.

### 2.9 Authentication and Session Design

**Two models to implement and compare:**

| Aspect | JWT Access Token | Opaque Session ID |
|--------|-----------------|-------------------|
| Storage | Stateless (signed token) | Server-side session store |
| Revocation | Hard (need blacklist) | Easy (delete from store) |
| Scaling | No DB lookup per request | DB/Redis lookup per request |
| Token theft | Can't revoke until expiry | Revoke immediately |
| Refresh | Separate refresh token | Built into session |

**Browser storage**: HttpOnly + Secure + SameSite cookies. NEVER put bearer tokens in localStorage.

### 2.10 Security Checklist

| Attack | Defense |
|--------|---------|
| BOLA (Broken Object Level Auth) | Check ownership/tenant on EVERY resource access |
| Mass assignment | Explicit DTO allowlists; never spread `req.body` into updates |
| CSRF | SameSite cookies + CSRF token for state-changing requests |
| XSS | Escape output, CSP headers, HttpOnly cookies |
| NoSQL injection | Validate types; reject keys starting with `$` |
| SSRF (via webhook URLs) | Block private/loopback/metadata IPs; validate DNS at connect time |
| Brute force | Rate limit by IP + account; never reveal if email exists |

---

## Part 3: IMPLEMENTATION ROADMAP

> Work phase by phase. Don't advance because the screen looks finished — advance when you can **explain the code, test failures, and defend trade-offs**.

| Phase | What to Build | Exit Criteria |
|-------|--------------|--------------|
| **0. Design First** | Requirements, domain glossary, HLD/LLD diagrams, ADRs, threat model | Can explain boundaries, states, risks, stack choices |
| **1. Foundation** | Monorepo, TS strict, config, logger, Express, React, Docker Compose, CI | Reproducible local startup; health checks; lint/typecheck/tests pass |
| **2. Identity** | Register/login/logout, email verify, sessions, RBAC, multi-tenant | BOLA tests; refresh rotation; secure cookies; CSRF defense |
| **3. Catalog** | Stores, products, variants, images, categories, search, admin UI | Indexes verified with `explain()`; cursor pagination; upload security |
| **4. Cart and Pricing** | Cart, coupons, tax/shipping, server-authoritative repricing | Money in minor units; tampered client totals rejected |
| **5. Inventory** | Atomic stock reservation, expiry, adjustment, audit | Concurrent test proves no oversell; duplicate request test |
| **6. Orders** | Checkout idempotency, order state machine, cancellation, snapshots | Race/error tests; transitions enforced centrally |
| **7. Payments** | Razorpay test checkout, signature verification, refunds | Browser callback not trusted; reconciliation works |
| **8. Webhooks** | Inbound verified receiver + outbox; outbound signed webhooks | Duplicate/out-of-order/SSRF tests; retry defense |
| **9. Realtime and Jobs** | Socket.IO live updates/chat; BullMQ emails/invoices/retries | Reconnect/replay; worker crash idempotency tests |
| **10. Hardening** | Security review, query tuning, cache, load testing, tracing | Measured p95; OWASP review; alerts; log redaction |
| **11. Deployment** | Docker prod build, Nginx/ALB, AWS, Terraform, backup/restore | Staged deploy, rollback, restore drill demonstrated |
| **12. Extensions** | Next.js SSR, CQRS read models, search engine, K8s, PG comparison | Can explain when each is justified and its operational cost |

---

## Part 4: LLD PRACTICE EXERCISES

### Code-Level Design Exercises (TypeScript)

| Exercise | Key Classes/Modules | Design Concern |
|----------|-------------------|---------------|
| Payment provider adapter | `PaymentProvider` interface, `RazorpayAdapter`, `PaymentService` | Interface segregation, adapter pattern |
| Webhook delivery engine | `WebhookEndpoint`, `EventEnvelope`, `DeliveryAttempt`, `Dispatcher` | Retry policy, SSRF-safe HTTP, signing |
| Rate limiter | `RateLimiter` interface, token bucket vs sliding window, Redis impl | Algorithm comparison, clock injection |
| Notification system | `NotificationChannel` interface, email/in-app adapters, templates | Strategy pattern, deduplication |
| Inventory reservation | `InventoryItem`, `Reservation`, reserve/commit/release/expire | Atomic updates, concurrency |
| Order state machine | `Order` aggregate, transition map, policy guards, history | State pattern, discriminated unions |
| Job scheduler | `Job`, `WorkerRegistry`, retry/backoff, dead-letter workflow | Idempotency, fault tolerance |
| Chat service | `Conversation`, `Message`, auth, delivery/read receipts | Reconnect cursor, persistence |
| File upload service | Upload policy, presigned URL, content validation, scanning | Security, access control |
| Audit log | Append-only events, actor/resource/action, redaction | Immutability, searchable indexes |

### HLD Practice Prompts

1. Design a scalable e-commerce checkout and payment platform
2. Design a WhatsApp-like support chat for customers and merchants
3. Design a notification platform with in-app, email and webhook channels
4. Design a webhook delivery platform with retries, replay and endpoint security
5. Design a flash-sale inventory system that avoids overselling
6. Design a URL shortener (caching, ID generation, abuse controls)
7. Design a file upload/storage service with signed URLs and CDN
8. Design a rate limiter shared across multiple API instances
9. Design a background job system (retries, scheduling, observability)
10. Design a multi-tenant SaaS admin platform with strict data isolation

---

## Part 5: TESTING STRATEGY

| Layer | What to Test | Tools |
|-------|-------------|-------|
| **Unit** | Pricing, tax allocation, state transitions, permission matrix, idempotency | Vitest; deterministic clock + fakes |
| **Repository/Integration** | Unique indexes, transactions, conditional inventory updates, outbox atomicity | Real MongoDB replica set |
| **API Integration** | Auth, authz, validation, errors, pagination, webhook raw body, rate limits | Supertest against Express |
| **Contract** | OpenAPI compatibility, provider adapter mapping, webhook event schemas | Schema validation fixtures |
| **Frontend Component** | Loading/empty/error/success states, permissions, form validation | React Testing Library + Vitest |
| **E2E** | Register -> browse -> cart -> pay -> order -> refund; merchant fulfillment | Playwright |
| **Concurrency** | Simultaneous checkouts for limited stock; duplicate POSTs; concurrent refresh rotation | Parallel test harness |
| **Resilience** | Provider timeout, Mongo failover, Redis outage, worker crash, duplicate events | Fakes, fault injection |
| **Performance** | Search, checkout, Socket.IO fan-out, webhook backlog | k6 or autocannon |
| **Security** | BOLA, CSRF, XSS, injection, SSRF, file upload, rate limits, secret leakage | Manual threat tests + SAST/DAST |

---

## Part 6: COMPLETION RUBRIC

| Level | Definition | Evidence |
|-------|-----------|---------|
| **0 - Copied** | Happy path only; code not understood | Cannot explain request flow |
| **1 - Functional** | Happy path + basic validation | Can demo; limited tests |
| **2 - Reliable** | Auth, idempotency, retry, concurrency, recovery | Tests demonstrate invariants |
| **3 - Production-ready** | Observability, security, performance, deploy/rollback | Measured behavior, alerts, runbooks |
| **4 - Senior ownership** | Trade-offs, scale limits, migration strategy defended | Can design alternatives and explain choices |

> **Target**: Every critical workflow should reach **Level 3**. Be able to discuss **Level 4** trade-offs in interviews.

---

## Part 7: HOW TO USE AI WITHOUT OUTSOURCING UNDERSTANDING

### Required Workflow for Every Feature

```
1. Write requirement + acceptance criteria yourself (including failure states)
2. Ask AI for DESIGN PROPOSAL only (data model, API, sequence diagram, invariants)
3. Review the design — challenge each abstraction
4. Ask for a SMALL implementation slice — read every file, trace request->DB->response
5. Ask AI to identify edge cases + security issues — verify against docs
6. Write or review tests yourself (concurrency, duplicate, timeout, auth tests)
7. Explain the feature aloud without looking at code
```

### Knowledge Ownership Checklist (Per Feature)

- [ ] I can explain the code without reading comments line by line
- [ ] I can redraw the sequence and data flow on a whiteboard
- [ ] I know which data is authoritative and which is cached/derived
- [ ] I can explain what happens when each external dependency times out
- [ ] I can predict the result of duplicate and concurrent requests
- [ ] I can write the important tests without AI
- [ ] I can identify the security boundary and authorization rule
- [ ] I can find the production dashboard/log/trace for diagnosis
- [ ] I can refactor or extend the module without generating a replacement

---

## Part 8: INTERVIEW QUESTIONS THIS PROJECT SHOULD ANSWER

### JavaScript / Node.js
- Event loop phases and microtasks (nextTick vs Promise vs setImmediate vs setTimeout)
- Why one CPU-heavy handler reduces throughput for every request
- Streams, backpressure — processing a 5 GB upload without loading into memory
- Memory leaks: listeners, timers, closures, caches
- SIGTERM handling — why `process.exit()` in request handlers is dangerous

### React / Browser
- What triggers a render? Reconciliation? Why stable keys matter?
- When useEffect should NOT be used
- Dividing server state / local UI state / URL state / form state
- Diagnosing slow renders, bundle bloat, Core Web Vitals
- CORS, preflight, cookies, SameSite, CSRF, XSS

### MongoDB / Data
- Embedded vs referenced — what changes when documents grow unbounded?
- Compound index prefixes and ESR — reading `explain executionStats`
- When are transactions justified? Operational costs and failure modes?
- Read concern, write concern, read preference, replica elections
- Preventing overselling with 100 concurrent checkouts

### API / Architecture
- Idempotency for POST when two identical requests arrive concurrently
- Transactional outbox and the dual-write problem
- Choosing between REST, WebSockets, SSE, queues, Pub/Sub
- Controller vs application service vs domain vs repository vs adapter
- API + schema evolution without downtime

### Payments / Distributed Systems
- Why browser success callback is not source of truth
- Why webhook HMAC must use raw bytes
- Reconciling provider state after missed webhook
- At-most-once vs at-least-once vs effectively-once
- Customer pays after reservation expires — recovery/refund policy

### Security / Operations
- Testing for BOLA and mass assignment
- Webhook URL as SSRF primitive — DNS rebinding defense
- p95/p99 latency — which dashboard to check during checkout outage
- Liveness vs readiness — RPO and RTO
- Rolling back a release with database schema changes

---

## NEXT STEP

**We start with Phase 0: Design First.**

Tell me which topic you want to dive into first:
1. **HLD deep-dive** — Architecture diagrams, component responsibilities, trade-off discussions
2. **LLD deep-dive** — Start with a specific module (Identity, Inventory, Orders, Payments, etc.)
3. **Domain modeling** — Design the MongoDB collections, indexes, and relationships
4. **State machine design** — Order lifecycle, payment lifecycle, reservation lifecycle
5. **System design interview practice** — Pick an HLD/LLD prompt and work through it

> *"Do not measure progress by the number of technologies installed or screens completed. Measure it by the number of important invariants you can state, test and defend."*
