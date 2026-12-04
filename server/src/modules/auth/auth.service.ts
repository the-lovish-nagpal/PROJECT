import { randomUUID } from 'node:crypto';
import { UserRole } from '@commerceflow/shared';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { redis } from '../../database/redis.js';
import { AppError } from '../../utils/api-error.js';
import { IUser, PublicUser, toPublicUser, User } from '../user/user.model.js';
import type { LoginInput, RegisterInput } from './auth.validation.js';

interface AccessPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

interface RefreshPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

const BCRYPT_ROUNDS = 12;

function refreshKey(userId: string, jti: string) {
  return `auth:refresh:${userId}:${jti}`;
}

async function issueTokenPair(user: IUser) {
  const userId = user._id.toString();
  const jti = randomUUID();

  const accessToken = jwt.sign(
    { sub: userId, email: user.email, role: user.role, type: 'access' } satisfies AccessPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_SECONDS }
  );

  const refreshToken = jwt.sign(
    { sub: userId, jti, type: 'refresh' } satisfies RefreshPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_SECONDS }
  );

  await redis.set(refreshKey(userId, jti), '1', 'EX', env.JWT_REFRESH_EXPIRES_SECONDS);

  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: RegisterInput): Promise<{
    user: PublicUser;
    accessToken: string;
    refreshToken: string;
  }> {
    const existing = await User.findOne({ email: input.email }).lean();
    if (existing) {
      throw AppError.conflict('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    // Role is intentionally locked to 'customer' on public signup (prevents privilege escalation)
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'customer',
    });

    const tokens = await issueTokenPair(user);
    return { user: toPublicUser(user), ...tokens };
  },

  async login(input: LoginInput): Promise<{
    user: PublicUser;
    accessToken: string;
    refreshToken: string;
  }> {
    const user = await User.findOne({ email: input.email }).select('+passwordHash');
    if (!user || !user.isActive) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!isMatch) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const tokens = await issueTokenPair(user);
    return { user: toPublicUser(user), ...tokens };
  },

  async refresh(token: string) {
    let payload: RefreshPayload;
    try {
      payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshPayload;
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.jti) {
      throw AppError.unauthorized('Invalid refresh token payload');
    }

    const key = refreshKey(payload.sub, payload.jti);
    const exists = await redis.del(key);
    if (exists === 0) {
      throw AppError.unauthorized('Refresh session revoked or already used');
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      throw AppError.unauthorized('Account unavailable');
    }

    return issueTokenPair(user);
  },

  async logout(token?: string) {
    if (!token) return;
    try {
      const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshPayload;
      if (payload.sub && payload.jti) {
        await redis.del(refreshKey(payload.sub, payload.jti));
      }
    } catch {
      // Token already invalid/expired — logout remains idempotent
    }
  },

  async getMe(userId: string): Promise<PublicUser> {
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw AppError.notFound('User not found');
    }
    return toPublicUser(user);
  },
};
