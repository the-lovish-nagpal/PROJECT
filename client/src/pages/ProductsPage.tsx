import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { productService } from '../services/product.service';
import type { ProductItem } from '../types/models';
import { extractErrorMessage, formatPaise } from '../utils/format';

export function ProductsPage() {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  async function loadProducts() {
    try {
      setLoading(true);
      const list = await productService.list();
      setProducts(list);
    } catch (err) {
      setFeedback({ type: 'err', msg: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  async function handleAdd(productId: string, name: string) {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      setFeedback(null);
      await addToCart(productId, 1);
      setFeedback({ type: 'ok', msg: `Added "${name}" to Redis Cart` });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractErrorMessage(err) });
    }
  }

  return (
    <div className="container stack">
      <div className="between">
        <div>
          <h2>Product Catalog</h2>
          <p className="muted">Live stock & integer prices from MongoDB (Products + Inventory)</p>
        </div>
        <button className="btn btn-secondary" onClick={() => void loadProducts()}>
          Refresh Stock
        </button>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'err' ? 'alert-error' : 'alert-success'}`}>
          {feedback.msg}
        </div>
      )}

      {loading ? (
        <p className="muted">Loading catalog...</p>
      ) : products.length === 0 ? (
        <div className="card">No active products yet.</div>
      ) : (
        <div className="grid">
          {products.map((product) => (
            <div key={product._id} className="card stack" style={{ justifyContent: 'space-between' }}>
              <div className="stack" style={{ gap: '0.45rem' }}>
                <div className="between">
                  <span className="badge">{product.category}</span>
                  <span className="mono muted">{product.sku}</span>
                </div>
                <h3>{product.name}</h3>
                <p className="muted">{product.description || 'No description'}</p>
              </div>

              <div className="stack" style={{ gap: '0.6rem', marginTop: '0.5rem' }}>
                <div className="between">
                  <strong style={{ fontSize: '1.15rem' }}>
                    {formatPaise(product.pricePaise)}
                  </strong>
                  <span className={`badge ${product.stock > 0 ? 'badge-paid' : 'badge-failed'}`}>
                    {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                  </span>
                </div>
                {product.reserved > 0 && (
                  <span className="muted">({product.reserved} reserved in active checkouts)</span>
                )}
                <button
                  className="btn"
                  disabled={product.stock <= 0}
                  onClick={() => void handleAdd(product._id, product.name)}
                >
                  {product.stock > 0 ? 'Add to Cart' : 'Unavailable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
