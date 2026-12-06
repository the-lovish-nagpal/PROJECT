import { Request, Response } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../../utils/api-response.js';
import { inventoryService } from './inventory.service.js';

export const stockAdjustmentSchema = z.object({
  params: z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid productId'),
  }),
  body: z.object({
    quantity: z.number().int().positive('Quantity must be at least 1'),
  }),
});

export const productIdParamSchema = z.object({
  params: z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid productId'),
  }),
});

export const inventoryController = {
  async getByProduct(req: Request, res: Response) {
    const inventory = await inventoryService.getByProductId(String(req.params.productId));
    sendSuccess(res, { inventory });
  },

  async reserve(req: Request, res: Response) {
    const inventory = await inventoryService.reserveStock(
      String(req.params.productId),
      req.body.quantity
    );
    sendSuccess(res, { inventory });
  },

  async release(req: Request, res: Response) {
    const inventory = await inventoryService.releaseStock(
      String(req.params.productId),
      req.body.quantity
    );
    sendSuccess(res, { inventory });
  },
};
