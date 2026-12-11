import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { cartController } from './cart.controller.js';
import {
  addCartItemSchema,
  getCartSchema,
  removeCartItemSchema,
  updateCartItemSchema,
} from './cart.validation.js';

const router: Router = Router();

router.use(authenticate);

router.get('/', validate(getCartSchema), cartController.getCart);
router.post('/items', validate(addCartItemSchema), cartController.addItem);
router.patch('/items/:productId', validate(updateCartItemSchema), cartController.updateItem);
router.delete('/items/:productId', validate(removeCartItemSchema), cartController.removeItem);
router.delete('/', cartController.clearCart);

export { router as cartRoutes };
