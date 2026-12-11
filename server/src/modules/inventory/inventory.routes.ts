import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import {
  inventoryController,
  productIdParamSchema,
  stockAdjustmentSchema,
} from './inventory.controller.js';

const router: Router = Router();

router.get('/:productId', validate(productIdParamSchema), inventoryController.getByProduct);
router.post('/:productId/reserve', authenticate, validate(stockAdjustmentSchema), inventoryController.reserve);
router.post('/:productId/release', authenticate, validate(stockAdjustmentSchema), inventoryController.release);

export { router as inventoryRoutes };
