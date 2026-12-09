import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response.js';
import { cartService } from './cart.service.js';

export const cartController = {
  async getCart(req: Request, res: Response) {
    const query = (req.validated?.query ?? {}) as { couponCode?: string };
    const cart = await cartService.getCart(req.user!.id, query.couponCode);
    sendSuccess(res, { cart });
  },

  async addItem(req: Request, res: Response) {
    const cart = await cartService.addItem(req.user!.id, req.body.productId, req.body.quantity);
    sendSuccess(res, { cart });
  },

  async updateItem(req: Request, res: Response) {
    const cart = await cartService.updateItem(
      req.user!.id,
      String(req.params.productId),
      req.body.quantity
    );
    sendSuccess(res, { cart });
  },

  async removeItem(req: Request, res: Response) {
    const cart = await cartService.removeItem(req.user!.id, String(req.params.productId));
    sendSuccess(res, { cart });
  },

  async clearCart(req: Request, res: Response) {
    const cart = await cartService.clearCart(req.user!.id);
    sendSuccess(res, { cart });
  },
};
