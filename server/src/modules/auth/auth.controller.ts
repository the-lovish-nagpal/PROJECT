import { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/api-error.js';
import { sendSuccess } from '../../utils/api-response.js';
import { authService } from './auth.service.js';

const REFRESH_COOKIE_NAME = 'cf_refresh_token';

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: `${env.API_PREFIX}/auth`,
    maxAge: env.JWT_REFRESH_EXPIRES_SECONDS * 1000,
  });
}

export const authController = {
  async register(req: Request, res: Response) {
    const { user, accessToken, refreshToken } = await authService.register(req.body);
    setRefreshCookie(res, refreshToken);
    sendSuccess(res, { user, accessToken }, 201);
  },

  async login(req: Request, res: Response) {
    const { user, accessToken, refreshToken } = await authService.login(req.body);
    setRefreshCookie(res, refreshToken);
    sendSuccess(res, { user, accessToken });
  },

  async refresh(req: Request, res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!token) {
      throw AppError.unauthorized('Refresh token cookie missing');
    }

    const { accessToken, refreshToken } = await authService.refresh(token);
    setRefreshCookie(res, refreshToken);
    sendSuccess(res, { accessToken });
  },

  async logout(req: Request, res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.logout(token);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: `${env.API_PREFIX}/auth` });
    sendSuccess(res, { message: 'Logged out' });
  },

  async me(req: Request, res: Response) {
    const user = await authService.getMe(req.user!.id);
    sendSuccess(res, { user });
  },
};
