import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { couponController } from './coupon.controller.js';
import { createCouponSchema } from './coupon.validation.js';

const router: Router = Router();

router.use(authenticate, authorize('merchant', 'admin'));

router.post('/', validate(createCouponSchema), couponController.create);
router.get('/', couponController.list);

export { router as couponRoutes };
