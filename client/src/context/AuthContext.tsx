import { createContext, useContext, useEffect, useState } from 'react';
import { authService } from '../services/auth.service';
import type { AuthUser } from '../types/models';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Silent session restore using HttpOnly cf_refresh_token cookie on page reload
  useEffect(() => {
    void authService.restoreSession().then((restored) => {
      setUser(restored);
      setLoading(false);
    });
  }, []);

  async function login(email: string, password: string) {
    const loggedIn = await authService.login({ email, password });
    setUser(loggedIn);
    return loggedIn;
  }

  async function register(name: string, email: string, password: string) {
    const registered = await authService.register({ name, email, password });
    setUser(registered);
    return registered;
  }

  async function logout() {
    await authService.logout();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
