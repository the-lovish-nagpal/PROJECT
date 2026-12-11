import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../utils/format';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('buyer@test.com');
  const [password, setPassword] = useState('Password123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate('/');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 440 }}>
      <div className="card stack">
        <div className="between">
          <h2>{mode === 'login' ? 'Sign In' : 'Create Account'}</h2>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Switch to Register' : 'Switch to Login'}
          </button>
        </div>

        <p className="muted">
          Access Token stays in RAM (never localStorage); Refresh Token stays in an{' '}
          <span className="mono">HttpOnly</span> cookie.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="stack">
          {mode === 'register' && (
            <div>
              <label className="label">Full Name</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}
          </button>
        </form>

        <div className="row" style={{ marginTop: 4 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMode('login');
              setEmail('buyer@test.com');
              setPassword('Password123');
            }}
          >
            Fill Customer (Rahul)
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMode('login');
              setEmail('lovish@test.com');
              setPassword('Password123');
            }}
          >
            Fill Merchant (Lovish)
          </button>
        </div>
      </div>
    </div>
  );
}
