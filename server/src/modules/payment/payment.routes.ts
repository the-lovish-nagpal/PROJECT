import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { paymentController } from './payment.controller.js';
import {
  devSignatureSchema,
  initiatePaymentSchema,
  orderPaymentsParamSchema,
  refundPaymentSchema,
  verifyPaymentSchema,
} from './payment.validation.js';

const router: Router = Router();

router.use(authenticate);

router.post('/initiate', validate(initiatePaymentSchema), paymentController.initiate);
router.post('/verify', validate(verifyPaymentSchema), paymentController.verify);
router.post(
  '/orders/:orderId/refund',
  authorize('merchant', 'admin'),
  validate(refundPaymentSchema),
  paymentController.refund
);
router.get('/orders/:orderId', validate(orderPaymentsParamSchema), paymentController.getByOrder);

// Local development helper to simulate Razorpay's HMAC signature
router.post('/dev-signature', validate(devSignatureSchema), paymentController.devSignature);

export { router as paymentRoutes };
