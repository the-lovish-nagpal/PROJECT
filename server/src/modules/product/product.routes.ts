import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { productController } from './product.controller.js';
import {
  createProductSchema,
  listProductsSchema,
  productIdSchema,
} from './product.validation.js';

const router: Router = Router();

router.get('/', validate(listProductsSchema), productController.list);
router.get('/:id', validate(productIdSchema), productController.getById);
router.post(
  '/',
  authenticate,
  authorize('merchant', 'admin'),
  validate(createProductSchema),
  productController.create
);

export { router as productRoutes };
