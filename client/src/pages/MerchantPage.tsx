import { FormEvent, useCallback, useEffect, useState } from 'react';
import type { OrderStatus } from '@commerceflow/shared';
import { merchantService } from '../services/merchant.service';
import { orderService } from '../services/order.service';
import { paymentService } from '../services/payment.service';
import { productService } from '../services/product.service';
import type { OrderRecord } from '../types/models';
import { extractErrorMessage, formatDate, formatPaise } from '../utils/format';

export function MerchantPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [outbox, setOutbox] = useState<Array<{ id: string; event_type: string; status: string; attempts: number; created_at: string }>>([]);
  const [webhooks, setWebhooks] = useState<Array<{ id: string; provider_event_id: string; event_type: string; status: string; received_at: string }>>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [prod, setProd] = useState({
    name: '',
    description: '',
    priceRupees: '999',
    category: 'electronics',
    sku: '',
    initialStock: '5',
  });

  const [coupon, setCoupon] = useState({
    code: '',
    discountValue: '15',
    usageLimit: '10',
  });

  const loadDashboard = useCallback(async () => {
    try {
      const [allOrders, outboxRows, webhookRows] = await Promise.all([
        orderService.listAll(),
        merchantService.listOutbox(),
        merchantService.listWebhookEvents(),
      ]);
      setOrders(allOrders);
      setOutbox(outboxRows);
      setWebhooks(webhookRows);
    } catch (e) {
      setErr(extractErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await productService.create({
        name: prod.name,
        description: prod.description,
        pricePaise: Math.round(Number(prod.priceRupees) * 100),
        category: prod.category,
        sku: prod.sku,
        initialStock: Number(prod.initialStock),
      });
      setMsg(`Created product "${prod.name}" + inventory atomically!`);
      setProd({ ...prod, name: '', description: '', sku: '' });
    } catch (e2) {
      setErr(extractErrorMessage(e2));
    }
  }

  async function handleCreateCoupon(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await merchantService.createCoupon({
        code: coupon.code,
        discountType: 'percentage',
        discountValue: Number(coupon.discountValue),
        usageLimit: Number(coupon.usageLimit),
      });
      setMsg(`Created coupon "${coupon.code.toUpperCase()}"!`);
      setCoupon({ ...coupon, code: '' });
    } catch (e2) {
      setErr(extractErrorMessage(e2));
    }
  }

  async function handleAdvance(orderId: string, status: OrderStatus) {
    setErr('');
    setMsg('');
    try {
      await orderService.updateStatus(orderId, status, `Updated by merchant -> ${status}`);
      setMsg(`Order ${orderId} moved to ${status} (pushed via Socket.IO!)`);
      await loadDashboard();
    } catch (e2) {
      setErr(extractErrorMessage(e2));
    }
  }

  async function handleRefund(orderId: string) {
    setErr('');
    setMsg('');
    try {
      await paymentService.refund(orderId, 'Merchant issued refund from dashboard');
      setMsg(`Refunded ${orderId} (reversing rows appended to PostgreSQL ledger!)`);
      await loadDashboard();
    } catch (e2) {
      setErr(extractErrorMessage(e2));
    }
  }

  return (
    <div className="container stack">
      <div className="between">
        <h2>Merchant Operations Dashboard</h2>
        <button className="btn btn-secondary" onClick={() => void loadDashboard()}>
          Refresh Data
        </button>
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="grid">
        <form onSubmit={handleCreateProduct} className="card stack">
          <h3>Create Product (MongoDB Tx)</h3>
          <input
            className="input"
            placeholder="Product Name"
            value={prod.name}
            onChange={(e) => setProd({ ...prod, name: e.target.value })}
            required
          />
          <input
            className="input"
            placeholder="SKU (e.g. USB-HUB-01)"
            value={prod.sku}
            onChange={(e) => setProd({ ...prod, sku: e.target.value })}
            required
          />
          <div className="row">
            <input
              className="input"
              style={{ flex: 1 }}
              type="number"
              placeholder="Price (₹)"
              value={prod.priceRupees}
              onChange={(e) => setProd({ ...prod, priceRupees: e.target.value })}
              required
            />
            <input
              className="input"
              style={{ flex: 1 }}
              type="number"
              placeholder="Initial Stock"
              value={prod.initialStock}
              onChange={(e) => setProd({ ...prod, initialStock: e.target.value })}
              required
            />
          </div>
          <button className="btn" type="submit">
            Create Product + Inventory
          </button>
        </form>

        <form onSubmit={handleCreateCoupon} className="card stack">
          <h3>Create Percentage Coupon</h3>
          <input
            className="input"
            placeholder="Code (e.g. SAVE15)"
            value={coupon.code}
            onChange={(e) => setCoupon({ ...coupon, code: e.target.value })}
            required
          />
          <div className="row">
            <input
              className="input"
              style={{ flex: 1 }}
              type="number"
              placeholder="Discount %"
              value={coupon.discountValue}
              onChange={(e) => setCoupon({ ...coupon, discountValue: e.target.value })}
              required
            />
            <input
              className="input"
              style={{ flex: 1 }}
              type="number"
              placeholder="Usage Limit"
              value={coupon.usageLimit}
              onChange={(e) => setCoupon({ ...coupon, usageLimit: e.target.value })}
              required
            />
          </div>
          <button className="btn" type="submit">
            Create Coupon
          </button>
        </form>
      </div>

      <div className="card stack">
        <h3>Order Fulfillment & Refunds (State Machine Protected)</h3>
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order._id}>
                <td className="mono">{order._id}</td>
                <td>{formatPaise(order.totalPaise)}</td>
                <td>
                  <span className={`badge badge-${order.status}`}>{order.status}</span>
                </td>
                <td>
                  <div className="row">
                    {order.status === 'paid' && (
                      <>
                        <button
                          className="btn btn-secondary"
                          onClick={() => void handleAdvance(order._id, 'processing')}
                        >
                          Pack
                        </button>
                        <button
                          className="btn btn-danger"
                          onClick={() => void handleRefund(order._id)}
                        >
                          Refund
                        </button>
                      </>
                    )}
                    {order.status === 'processing' && (
                      <button
                        className="btn"
                        onClick={() => void handleAdvance(order._id, 'shipped')}
                      >
                        Ship
                      </button>
                    )}
                    {order.status === 'shipped' && (
                      <button
                        className="btn btn-success"
                        onClick={() => void handleAdvance(order._id, 'delivered')}
                      >
                        Mark Delivered
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid">
        <div className="card stack">
          <h3>PostgreSQL Outbox Events</h3>
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Status</th>
                <th>Attempts</th>
              </tr>
            </thead>
            <tbody>
              {outbox.slice(0, 8).map((row) => (
                <tr key={row.id}>
                  <td className="mono">{row.event_type}</td>
                  <td>
                    <span className={`badge badge-${row.status}`}>{row.status}</span>
                  </td>
                  <td>{row.attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card stack">
          <h3>Inbound Webhook Log (Deduplicated)</h3>
          <table>
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Type</th>
                <th>Status</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {webhooks.slice(0, 8).map((row) => (
                <tr key={row.id}>
                  <td className="mono">{row.provider_event_id}</td>
                  <td>{row.event_type}</td>
                  <td>{row.status}</td>
                  <td className="muted">{formatDate(row.received_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
