import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { orderService } from '../services/order.service';
import { paymentService } from '../services/payment.service';
import type { OrderRecord, PaymentRecord } from '../types/models';
import { extractErrorMessage, formatPaise } from '../utils/format';

export function CheckoutPage() {
  const { cart, couponCode, refreshCart } = useCart();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [address, setAddress] = useState({
    street: '221B MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
  });

  // One key per checkout attempt (regenerated only when cart/address edits happen)
  const orderKeyRef = useRef<string>(crypto.randomUUID());
  const paymentKeyRef = useRef<string>(crypto.randomUUID());

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [replayedOrder, setReplayedOrder] = useState(false);
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  async function handlePlaceOrder() {
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await orderService.checkoutFromCart(
        {
          shippingAddress: address,
          ...(couponCode ? { couponCode } : {}),
        },
        orderKeyRef.current
      );
      setOrder(res.order);
      setReplayedOrder(res.replayed);
      setStatusMsg(
        res.replayed
          ? 'Idempotent replay: returned existing order without reserving stock twice!'
          : 'Order created & stock reserved! Next: initiate payment.'
      );
      await refreshCart('');
      setStep(3);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReplayTest() {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      const res = await orderService.checkoutFromCart(
        {
          shippingAddress: address,
          ...(couponCode ? { couponCode } : {}),
        },
        orderKeyRef.current
      );
      setReplayedOrder(res.replayed);
      setStatusMsg(
        `Double-Click Replay Test -> replayed: ${String(res.replayed)} (same orderId: ${res.order._id})`
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleInitiatePayment() {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      const res = await paymentService.initiate(order._id, paymentKeyRef.current);
      setPayment(res.payment);
      setStatusMsg(`Gateway Order created: ${res.payment.provider_order_id}`);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePayViaVerify(tamper = false) {
    if (!payment) return;
    setBusy(true);
    setError('');
    try {
      const signed = await paymentService.devSignature(payment.provider_order_id);
      const res = await paymentService.verify({
        providerOrderId: signed.providerOrderId,
        providerPaymentId: signed.providerPaymentId,
        signature: tamper ? 'tampered_invalid_signature_1234' : signed.signature,
      });
      setPayment(res.payment);
      setOrder(res.order);
      setStatusMsg('Payment captured & ledger entries recorded! Order is now PAID.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePayViaWebhook() {
    if (!payment) return;
    setBusy(true);
    setError('');
    try {
      await paymentService.simulateWebhookCapture(payment.provider_order_id);
      setStatusMsg(
        'Simulated Razorpay server-to-server Webhook delivered! Check My Orders or Socket banner.'
      );
      navigate('/orders');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container stack" style={{ maxWidth: 740 }}>
      <h2>Checkout Wizard</h2>

      <div className="stepper">
        <div className={`step ${step === 1 ? 'active' : ''}`}>1. Shipping Address</div>
        <div className={`step ${step === 2 ? 'active' : ''}`}>2. Review & Place Order</div>
        <div className={`step ${step === 3 ? 'active' : ''}`}>3. Payment & Capture</div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      {step === 1 && (
        <div className="card stack">
          <h3>Delivery Address</h3>
          <div>
            <label className="label">Street</label>
            <input
              className="input"
              value={address.street}
              onChange={(e) => {
                orderKeyRef.current = crypto.randomUUID();
                setAddress({ ...address, street: e.target.value });
              }}
            />
          </div>
          <div className="row">
            <div style={{ flex: 1 }}>
              <label className="label">City</label>
              <input
                className="input"
                value={address.city}
                onChange={(e) => {
                  orderKeyRef.current = crypto.randomUUID();
                  setAddress({ ...address, city: e.target.value });
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="label">State</label>
              <input
                className="input"
                value={address.state}
                onChange={(e) => {
                  orderKeyRef.current = crypto.randomUUID();
                  setAddress({ ...address, state: e.target.value });
                }}
              />
            </div>
            <div style={{ width: 120 }}>
              <label className="label">Pincode</label>
              <input
                className="input"
                value={address.pincode}
                onChange={(e) => {
                  orderKeyRef.current = crypto.randomUUID();
                  setAddress({ ...address, pincode: e.target.value });
                }}
              />
            </div>
          </div>
          <div className="between">
            <button className="btn btn-secondary" onClick={() => navigate('/cart')}>
              ← Back to Cart
            </button>
            <button className="btn" onClick={() => setStep(2)}>
              Continue to Review →
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card stack">
          <h3>Review Order</h3>
          <p className="muted">
            Idempotency-Key for this attempt:{' '}
            <span className="badge mono">{orderKeyRef.current}</span>
          </p>
          {cart && cart.items.length > 0 ? (
            <>
              {cart.items.map((item) => (
                <div key={item.productId} className="between">
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <span>{formatPaise(item.lineTotalPaise)}</span>
                </div>
              ))}
              <hr style={{ borderColor: 'var(--border)' }} />
              <div className="between">
                <strong>Total (incl. 18% GST & shipping)</strong>
                <strong>{formatPaise(cart.pricing.totalPaise)}</strong>
              </div>
            </>
          ) : (
            <p className="muted">Cart is empty.</p>
          )}
          <div className="between">
            <button className="btn btn-secondary" onClick={() => setStep(1)}>
              ← Edit Address
            </button>
            <button
              className="btn"
              disabled={busy || !cart || cart.items.length === 0}
              onClick={() => void handlePlaceOrder()}
            >
              {busy ? 'Reserving Stock...' : 'Place Order'}
            </button>
          </div>
        </div>
      )}

      {step === 3 && order && (
        <div className="card stack">
          <div className="between">
            <h3>Order Placed</h3>
            <span className={`badge badge-${order.status}`}>{order.status}</span>
          </div>
          <p className="mono muted">
            Order ID: {order._id} | replayed: {String(replayedOrder)} | Total:{' '}
            {formatPaise(order.totalPaise)}
          </p>

          <div className="row">
            <button className="btn btn-secondary" disabled={busy} onClick={() => void handleReplayTest()}>
              Simulate Double-Click Replay (Same Key)
            </button>
            {!payment && order.status === 'pending' && (
              <button className="btn" disabled={busy} onClick={() => void handleInitiatePayment()}>
                Initiate Payment (PostgreSQL)
              </button>
            )}
          </div>

          {payment && payment.status === 'created' && (
            <div className="card stack" style={{ background: 'var(--surface-alt)' }}>
              <strong>Simulated Razorpay Gateway ({payment.provider_order_id})</strong>
              <p className="muted">Choose how to test completion:</p>
              <div className="row">
                <button
                  className="btn btn-success"
                  disabled={busy}
                  onClick={() => void handlePayViaVerify(false)}
                >
                  Complete Payment (/verify HMAC)
                </button>
                <button
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => void handlePayViaVerify(true)}
                >
                  Tamper Signature (Test 400 Block)
                </button>
                <button
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void handlePayViaWebhook()}
                >
                  Simulate Browser Closed → Webhook
                </button>
              </div>
            </div>
          )}

          {order.status === 'paid' && (
            <button className="btn" onClick={() => navigate('/orders')}>
              View Live Order Timeline →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
