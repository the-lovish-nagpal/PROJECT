import { useCallback, useEffect, useState } from 'react';
import { useSocket } from '../context/SocketContext';
import { orderService } from '../services/order.service';
import { paymentService } from '../services/payment.service';
import type { OrderRecord } from '../types/models';
import { extractErrorMessage, formatDate, formatPaise } from '../utils/format';

export function OrdersPage() {
  const { lastEvent } = useSocket();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ledgerByOrder, setLedgerByOrder] = useState<
    Record<string, Array<{ id: number; account: string; entry_type: string; amount_paise: number; description: string }>>
  >({});

  const loadOrders = useCallback(async () => {
    try {
      setError('');
      const list = await orderService.listMine();
      setOrders(list);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  // Automatically refresh orders whenever Socket.IO emits order:updated!
  useEffect(() => {
    if (lastEvent) {
      void loadOrders();
    }
  }, [lastEvent, loadOrders]);

  async function handleCancel(orderId: string) {
    try {
      setError('');
      await orderService.cancel(orderId);
      await loadOrders();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  async function handleToggleLedger(orderId: string) {
    if (ledgerByOrder[orderId]) {
      const copy = { ...ledgerByOrder };
      delete copy[orderId];
      setLedgerByOrder(copy);
      return;
    }
    try {
      const data = await paymentService.getByOrder(orderId);
      setLedgerByOrder((prev) => ({ ...prev, [orderId]: data.ledgerEntries }));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="container stack">
      <div className="between">
        <div>
          <h2>My Orders (Live Socket.IO + Audit Timeline)</h2>
          <p className="muted">
            Updates automatically via WebSocket when paid, shipped, refunded, or expired after 60s.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => void loadOrders()}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <p className="muted">Loading orders...</p>
      ) : orders.length === 0 ? (
        <div className="card">No orders placed yet.</div>
      ) : (
        <div className="stack">
          {orders.map((order) => (
            <div key={order._id} className="card stack">
              <div className="between">
                <div>
                  <span className="mono">{order._id}</span>
                  <div className="muted">{formatDate(order.createdAt)}</div>
                </div>
                <div className="row">
                  <strong>{formatPaise(order.totalPaise)}</strong>
                  <span className={`badge badge-${order.status}`}>{order.status}</span>
                </div>
              </div>

              <div>
                {order.items.map((item, idx) => (
                  <div key={idx} className="between muted">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span>{formatPaise(item.pricePaise * item.quantity)}</span>
                  </div>
                ))}
                {order.couponCode && (
                  <div className="muted">
                    Coupon: <strong>{order.couponCode}</strong> (-
                    {formatPaise(order.discountPaise ?? 0)})
                  </div>
                )}
              </div>

              <div className="timeline">
                {order.statusHistory.map((entry, idx) => (
                  <div key={idx}>
                    <span className={`badge badge-${entry.status}`}>{entry.status}</span>{' '}
                    <span className="muted">{formatDate(entry.timestamp)}</span>
                    {entry.reason && <div className="muted">{entry.reason}</div>}
                  </div>
                ))}
              </div>

              <div className="row">
                {(order.status === 'pending' || order.status === 'payment_pending') && (
                  <button
                    className="btn btn-danger"
                    onClick={() => void handleCancel(order._id)}
                  >
                    Cancel Unpaid Order
                  </button>
                )}
                <button
                  className="btn btn-secondary"
                  onClick={() => void handleToggleLedger(order._id)}
                >
                  {ledgerByOrder[order._id] ? 'Hide PG Ledger' : 'Inspect PostgreSQL Ledger'}
                </button>
              </div>

              {ledgerByOrder[order._id] && (
                <div className="card" style={{ background: 'var(--bg)' }}>
                  {ledgerByOrder[order._id].length === 0 ? (
                    <p className="muted">No ledger entries yet for this order.</p>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Account</th>
                          <th>Type</th>
                          <th>Amount</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerByOrder[order._id].map((row) => (
                          <tr key={row.id}>
                            <td className="mono">{row.account}</td>
                            <td>{row.entry_type}</td>
                            <td>{formatPaise(row.amount_paise)}</td>
                            <td>{row.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
