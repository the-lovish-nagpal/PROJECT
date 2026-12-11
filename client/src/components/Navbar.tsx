import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const { connected, lastEvent } = useSocket();

  return (
    <>
      <nav className="navbar">
        <div className="row">
          <strong style={{ fontSize: '1.1rem' }}>CommerceFlow</strong>
          <div className="nav-links">
            <NavLink to="/" className="nav-link">
              Products
            </NavLink>
            {user && (
              <>
                <NavLink to="/cart" className="nav-link">
                  Cart ({itemCount})
                </NavLink>
                <NavLink to="/orders" className="nav-link">
                  My Orders
                </NavLink>
                {(user.role === 'merchant' || user.role === 'admin') && (
                  <NavLink to="/merchant" className="nav-link">
                    Merchant Dashboard
                  </NavLink>
                )}
              </>
            )}
          </div>
        </div>

        <div className="row">
          {user ? (
            <>
              <span className={`badge ${connected ? 'badge-live' : ''}`}>
                {connected ? '● Socket Live' : '○ Socket Offline'}
              </span>
              <span className="badge">
                {user.name} ({user.role})
              </span>
              <button className="btn btn-secondary" onClick={() => void logout()}>
                Logout
              </button>
            </>
          ) : (
            <NavLink to="/login" className="btn">
              Login / Register
            </NavLink>
          )}
        </div>
      </nav>

      {lastEvent && (
        <div className="container" style={{ paddingBottom: 0 }}>
          <div className="alert alert-success between">
            <span>
              ⚡ Live Socket Update: Order <span className="mono">{lastEvent.orderId}</span> →{' '}
              <strong>{lastEvent.status}</strong>
              {lastEvent.reason ? ` (${lastEvent.reason})` : ''}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
