export const migration001PaymentsLedger = {
  id: '001_payments_ledger',
  up: `
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS payments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_order_id TEXT NOT NULL UNIQUE,
      provider_payment_id TEXT UNIQUE,
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL CHECK (status IN ('created', 'captured', 'failed', 'refunded')),
      idempotency_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (order_id, idempotency_key)
    );

    -- DB-level invariant: one order can never have two active/captured payments
    CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_active_order
      ON payments (order_id)
      WHERE status IN ('created', 'captured');

    CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);

    -- Immutable Double-Entry Accounting Ledger (append-only, never UPDATE/DELETE)
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id BIGSERIAL PRIMARY KEY,
      payment_id UUID NOT NULL REFERENCES payments(id),
      order_id TEXT NOT NULL,
      account TEXT NOT NULL CHECK (
        account IN ('customer_clearing', 'platform_escrow', 'refund_payable')
      ),
      entry_type TEXT NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      description TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_ledger_payment_id ON ledger_entries (payment_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_order_id ON ledger_entries (order_id);
  `,
};
