import type { Server as HttpServer } from 'node:http';
import { UserRole } from '@commerceflow/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from './env.js';
import { logger } from './logger.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access';
}

let io: Server | undefined;
let pubClient: Redis | undefined;
let subClient: Redis | undefined;

export async function initSocketServer(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  // Redis Pub/Sub adapter lets multiple Node instances broadcast to any user room
  pubClient = new Redis(env.REDIS_URL);
  subClient = pubClient.duplicate();
  io.adapter(createAdapter(pubClient, subClient));

  io.use((socket, next) => {
    const authHeader = socket.handshake.headers.authorization;
    const rawToken =
      (socket.handshake.auth?.token as string | undefined) ??
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined);

    if (!rawToken) {
      return next(new Error('Authentication token required'));
    }

    try {
      const payload = jwt.verify(rawToken, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      if (payload.type !== 'access' || !payload.sub) {
        return next(new Error('Invalid access token'));
      }
      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const room = `user:${userId}`;
    void socket.join(room);
    logger.info({ userId, socketId: socket.id }, 'Socket client connected');

    socket.on('disconnect', () => {
      logger.info({ userId, socketId: socket.id }, 'Socket client disconnected');
    });
  });

  logger.info('Socket.IO server initialized with Redis adapter');
}

export function emitOrderUpdate(
  userId: string,
  payload: { orderId: string; status: string; reason?: string }
) {
  if (!io) return;
  io.to(`user:${userId}`).emit('order:updated', {
    ...payload,
    timestamp: new Date().toISOString(),
  });
}

export async function closeSocketServer() {
  if (io) {
    await io.close();
    io = undefined;
  }
  await Promise.allSettled([
    pubClient?.quit(),
    subClient?.quit(),
  ]);
  pubClient = undefined;
  subClient = undefined;
}
