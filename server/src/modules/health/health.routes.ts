import { Request, Response, Router } from 'express';
import { env } from '../../config/env.js';
import { checkMongoHealth } from '../../database/mongo.js';
import { checkPostgresHealth } from '../../database/postgres.js';
import { checkRedisHealth } from '../../database/redis.js';
import { sendSuccess } from '../../utils/api-response.js';

const router: Router = Router();

// Liveness probe: is the Express process responsive?
router.get('/', (req: Request, res: Response) => {
  sendSuccess(res, {
    status: 'ok',
    service: 'commerceflow-api',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    requestId: req.requestId,
  });
});

// Readiness probe: are all backing datastores reachable?
router.get('/ready', async (req: Request, res: Response) => {
  const [mongo, postgres, redis] = await Promise.allSettled([
    checkMongoHealth(),
    checkPostgresHealth(),
    checkRedisHealth(),
  ]);

  const checks = {
    mongodb: mongo.status === 'fulfilled' && mongo.value ? 'up' : 'down',
    postgres: postgres.status === 'fulfilled' && postgres.value ? 'up' : 'down',
    redis: redis.status === 'fulfilled' && redis.value ? 'up' : 'down',
  };

  const allHealthy = Object.values(checks).every((status) => status === 'up');

  if (!allHealthy) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more dependencies are unavailable',
        requestId: req.requestId,
        details: checks,
      },
    });
  }

  return sendSuccess(res, {
    status: 'ready',
    checks,
    timestamp: new Date().toISOString(),
  });
});

export { router as healthRoutes };
