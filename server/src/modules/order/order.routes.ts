import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { orderController } from './order.controller.js';
import {
  checkoutFromCartSchema,
  createOrderSchema,
  orderIdParamSchema,
  updateOrderStatusSchema,
} from './order.validation.js';

const router: Router = Router();

router.use(authenticate);

router.post('/', validate(createOrderSchema), orderController.create);
router.post('/checkout', validate(checkoutFromCartSchema), orderController.checkoutFromCart);
router.get('/', orderController.listMine);
router.get('/all', authorize('merchant', 'admin', 'support'), orderController.listAll);
router.get('/:id', validate(orderIdParamSchema), orderController.getById);
router.post('/:id/cancel', validate(orderIdParamSchema), orderController.cancel);
router.patch(
  '/:id/status',
  authorize('merchant', 'admin'),
  validate(updateOrderStatusSchema),
  orderController.updateStatus
);

export { router as orderRoutes };
