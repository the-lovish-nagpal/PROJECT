import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { webhookController } from './webhook.controller.js';
import { razorpayWebhookSchema } from './webhook.validation.js';

const router: Router = Router();

// Public server-to-server endpoint (verified via X-Webhook-Signature HMAC on raw body)
router.post('/razorpay', validate(razorpayWebhookSchema), webhookController.razorpay);

// Staff inspection endpoints
router.get('/events', authenticate, authorize('merchant', 'admin'), webhookController.listEvents);
router.get('/outbox', authenticate, authorize('merchant', 'admin'), webhookController.listOutbox);

// Local development helper to compute raw-body webhook HMAC signature
router.post('/dev-sign', authenticate, validate(razorpayWebhookSchema), webhookController.devSign);

export { router as webhookRoutes };
