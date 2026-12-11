import type { AuthUser } from '../types/models';
import { api, setAccessToken } from './api';

export const authService = {
  async register(input: { name: string; email: string; password: string }) {
    const res = await api.post<{ success: true; data: { user: AuthUser; accessToken: string } }>(
      '/auth/register',
      input
    );
    setAccessToken(res.data.data.accessToken);
    return res.data.data.user;
  },

  async login(input: { email: string; password: string }) {
    const res = await api.post<{ success: true; data: { user: AuthUser; accessToken: string } }>(
      '/auth/login',
      input
    );
    setAccessToken(res.data.data.accessToken);
    return res.data.data.user;
  },

  async restoreSession(): Promise<AuthUser | null> {
    try {
      const refreshRes = await api.post<{ success: true; data: { accessToken: string } }>(
        '/auth/refresh'
      );
      setAccessToken(refreshRes.data.data.accessToken);
      const meRes = await api.get<{ success: true; data: { user: AuthUser } }>('/auth/me');
      return meRes.data.data.user;
    } catch {
      setAccessToken(null);
      return null;
    }
  },

  async logout() {
    await api.post('/auth/logout');
    setAccessToken(null);
  },
};
