import { randomBytes } from 'node:crypto';
import { UserRole } from '@commerceflow/shared';
import { pgPool } from '../../database/postgres.js';
import { AppError } from '../../utils/api-error.js';
import { orderService } from '../order/order.service.js';
import { paymentProvider } from './payment.provider.js';

interface PaymentRow {
  id: string;
  order_id: string;
  user_id: string;
  provider: string;
  provider_order_id: string;
  provider_payment_id: string | null;
  amount_paise: number;
  currency: string;
  status: 'created' | 'captured' | 'failed' | 'refunded';
  idempotency_key: string;
  created_at: Date;
  updated_at: Date;
}

export const paymentService = {
  async initiatePayment(userId: string, orderId: string, idempotencyKey: string) {
    const order = await orderService.getOrderById(orderId, userId, 'customer');

    if (order.userId.toString() !== userId) {
      throw AppError.forbidden('You can only pay for your own order');
    }
    if (order.status !== 'pending' && order.status !== 'payment_pending') {
      throw AppError.conflict(`Order in "${order.status}" status cannot be paid`);
    }

    // Idempotency check in PostgreSQL before calling external gateway
    const existingRes = await pgPool.query<PaymentRow>(
      `SELECT * FROM payments
       WHERE order_id = $1 AND (idempotency_key = $2 OR status IN ('created', 'captured'))
       ORDER BY created_at DESC
       LIMIT 1`,
      [orderId, idempotencyKey]
    );

    if (existingRes.rowCount && existingRes.rowCount > 0) {
      const existing = existingRes.rows[0];
      if (existing.status === 'captured') {
        throw AppError.conflict('Order is already paid');
      }
      return { payment: existing, replayed: true };
    }

    const { providerOrderId } = await paymentProvider.createGatewayOrder({
      orderId,
      amountPaise: order.totalPaise,
      currency: 'INR',
    });

    const insertRes = await pgPool.query<PaymentRow>(
      `INSERT INTO payments (
        order_id, user_id, provider, provider_order_id, amount_paise, currency, status, idempotency_key
      ) VALUES ($1, $2, $3, $4, $5, 'INR', 'created', $6)
      RETURNING *`,
      [orderId, userId, paymentProvider.name, providerOrderId, order.totalPaise, idempotencyKey]
    );

    await orderService.markPaymentPending(orderId, userId);

    return { payment: insertRes.rows[0], replayed: false };
  },

  /**
   * Captures payment inside a PostgreSQL ACID transaction with FOR UPDATE row locking,
   * appends immutable double-entry ledger rows, then marks the MongoDB Order as `paid`.
   */
  async verifyAndCapture(
    userId: string,
    input: { providerOrderId: string; providerPaymentId: string; signature: string }
  ) {
    const isValidSig = paymentProvider.verifySignature(input);
    if (!isValidSig) {
      throw AppError.badRequest('Invalid payment signature');
    }

    const client = await pgPool.connect();
    let capturedPayment: PaymentRow | undefined;
    let alreadyCaptured = false;

    try {
      await client.query('BEGIN');

      // Row-level lock prevents concurrent verify/webhook calls from double-capturing
      const lockRes = await client.query<PaymentRow>(
        'SELECT * FROM payments WHERE provider_order_id = $1 FOR UPDATE',
        [input.providerOrderId]
      );

      if (!lockRes.rowCount || lockRes.rowCount === 0) {
        throw AppError.notFound('Payment intent not found');
      }

      const payment = lockRes.rows[0];
      if (payment.user_id !== userId) {
        throw AppError.forbidden('You do not own this payment');
      }

      if (payment.status === 'captured') {
        capturedPayment = payment;
        alreadyCaptured = true;
        await client.query('COMMIT');
      } else if (payment.status !== 'created') {
        throw AppError.conflict(`Payment in "${payment.status}" status cannot be captured`);
      } else {
        const updateRes = await client.query<PaymentRow>(
          `UPDATE payments
           SET status = 'captured', provider_payment_id = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [input.providerPaymentId, payment.id]
        );
        capturedPayment = updateRes.rows[0];

        // Double-entry ledger: DEBIT clearing, CREDIT platform_escrow (sum always balances to 0)
        await client.query(
          `INSERT INTO ledger_entries (payment_id, order_id, account, entry_type, amount_paise, description)
           VALUES
             ($1, $2, 'customer_clearing', 'DEBIT',  $3, $4),
             ($1, $2, 'platform_escrow',   'CREDIT', $3, $4)`,
          [
            payment.id,
            payment.order_id,
            payment.amount_paise,
            `Captured payment ${input.providerPaymentId}`,
          ]
        );

        await client.query('COMMIT');
      }
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const order = await orderService.markPaid(
      capturedPayment!.order_id,
      input.providerPaymentId
    );

    return { payment: capturedPayment!, order, alreadyCaptured };
  },

  async refundOrderPayment(orderId: string, actorId: string, actorRole: UserRole, reason: string) {
    if (actorRole !== 'merchant' && actorRole !== 'admin') {
      throw AppError.forbidden('Only merchants/admins can issue refunds');
    }

    const client = await pgPool.connect();
    let refundedPayment: PaymentRow | undefined;

    try {
      await client.query('BEGIN');

      const lockRes = await client.query<PaymentRow>(
        `SELECT * FROM payments WHERE order_id = $1 AND status = 'captured' FOR UPDATE`,
        [orderId]
      );

      if (!lockRes.rowCount || lockRes.rowCount === 0) {
        throw AppError.conflict('No captured payment found to refund for this order');
      }

      const payment = lockRes.rows[0];

      const updateRes = await client.query<PaymentRow>(
        `UPDATE payments SET status = 'refunded', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [payment.id]
      );
      refundedPayment = updateRes.rows[0];

      // Reversing ledger entries (never UPDATE/DELETE existing ledger rows!)
      await client.query(
        `INSERT INTO ledger_entries (payment_id, order_id, account, entry_type, amount_paise, description)
         VALUES
           ($1, $2, 'platform_escrow', 'DEBIT',  $3, $4),
           ($1, $2, 'refund_payable',  'CREDIT', $3, $4)`,
        [payment.id, orderId, payment.amount_paise, `Refund: ${reason}`]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const order = await orderService.markRefunded(orderId, actorId, reason);
    return { payment: refundedPayment!, order };
  },

  async getByOrder(orderId: string, requesterId: string, requesterRole: UserRole) {
    await orderService.getOrderById(orderId, requesterId, requesterRole);

    const [paymentsRes, ledgerRes] = await Promise.all([
      pgPool.query<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC',
        [orderId]
      ),
      pgPool.query(
        'SELECT * FROM ledger_entries WHERE order_id = $1 ORDER BY id ASC',
        [orderId]
      ),
    ]);

    return {
      payments: paymentsRes.rows,
      ledgerEntries: ledgerRes.rows,
    };
  },

  computeDevSignature(providerOrderId: string, customPaymentId?: string) {
    const providerPaymentId = customPaymentId ?? `pay_${randomBytes(8).toString('hex')}`;
    const signature = paymentProvider.computeSignature(providerOrderId, providerPaymentId);
    return { providerOrderId, providerPaymentId, signature };
  },
};
