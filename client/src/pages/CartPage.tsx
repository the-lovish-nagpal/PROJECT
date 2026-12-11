import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { extractErrorMessage, formatPaise } from '../utils/format';

export function CartPage() {
  const { cart, couponCode, setCouponCode, refreshCart, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();
  const [couponInput, setCouponInput] = useState(couponCode);
  const [error, setError] = useState('');

  async function handleApplyCoupon(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const normalized = couponInput.trim().toUpperCase();
      setCouponCode(normalized);
      await refreshCart(normalized);
    } catch (err) {
      setError(extractErrorMessage(err));
      setCouponCode('');
    }
  }

  async function handleQty(productId: string, nextQty: number) {
    setError('');
    try {
      await updateQuantity(productId, nextQty);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="container">
        <div className="card stack">
          <h2>Your Cart Is Empty</h2>
          <p className="muted">
            Redis stores only <span className="mono">{'{ productId: quantity }'}</span> — add
            items from the catalog to see live server-authoritative repricing.
          </p>
          <div>
            <button className="btn" onClick={() => navigate('/')}>
              Browse Products
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container stack">
      <h2>Shopping Cart (Redis Hash + Live Server Repricing)</h2>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card stack">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Unit Price</th>
              <th>Quantity</th>
              <th>Line Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cart.items.map((item) => (
              <tr key={item.productId}>
                <td>
                  <strong>{item.name}</strong>
                  <div className="muted">Stock available: {item.availableStock}</div>
                </td>
                <td>{formatPaise(item.unitPricePaise)}</td>
                <td>
                  <div className="row">
                    <button
                      className="btn btn-secondary"
                      onClick={() => void handleQty(item.productId, item.quantity - 1)}
                    >
                      -
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      className="btn btn-secondary"
                      onClick={() => void handleQty(item.productId, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                </td>
                <td>{formatPaise(item.lineTotalPaise)}</td>
                <td>
                  <button
                    className="btn btn-danger"
                    onClick={() => void removeItem(item.productId)}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid">
        <form onSubmit={handleApplyCoupon} className="card stack">
          <h3>Coupon Code</h3>
          <div className="row">
            <input
              className="input"
              placeholder="e.g. WELCOME10"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
            />
            <button className="btn btn-secondary" type="submit">
              Apply
            </button>
          </div>
          {cart.coupon && (
            <div className="alert alert-success">
              Applied <strong>{cart.coupon.code}</strong> (-
              {formatPaise(cart.coupon.discountPaise)})
            </div>
          )}
        </form>

        <div className="card stack">
          <h3>Server-Authoritative Pricing</h3>
          <div className="between">
            <span className="muted">Subtotal</span>
            <span>{formatPaise(cart.pricing.subtotalPaise)}</span>
          </div>
          <div className="between">
            <span className="muted">Discount</span>
            <span>-{formatPaise(cart.pricing.discountPaise)}</span>
          </div>
          <div className="between">
            <span className="muted">GST (18%)</span>
            <span>{formatPaise(cart.pricing.taxPaise)}</span>
          </div>
          <div className="between">
            <span className="muted">Shipping (free &ge; ₹500)</span>
            <span>
              {cart.pricing.shippingPaise === 0
                ? 'FREE'
                : formatPaise(cart.pricing.shippingPaise)}
            </span>
          </div>
          <hr style={{ borderColor: 'var(--border)' }} />
          <div className="between">
            <strong>Total</strong>
            <strong style={{ fontSize: '1.2rem' }}>
              {formatPaise(cart.pricing.totalPaise)}
            </strong>
          </div>
          <button className="btn" onClick={() => navigate('/checkout')}>
            Proceed to Checkout Wizard →
          </button>
        </div>
      </div>
    </div>
  );
}
