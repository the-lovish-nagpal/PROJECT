import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response.js';
import { orderService } from './order.service.js';

export const orderController = {
  async create(req: Request, res: Response) {
    const rawKey = req.header('idempotency-key');
    const idempotencyKey = rawKey && rawKey.trim().length > 0 ? rawKey.trim() : undefined;

    const { order, replayed } = await orderService.createOrder(
      req.user!.id,
      req.body,
      idempotencyKey
    );

    sendSuccess(res, { order, replayed }, replayed ? 200 : 201);
  },

  async checkoutFromCart(req: Request, res: Response) {
    const rawKey = req.header('idempotency-key');
    const idempotencyKey = rawKey && rawKey.trim().length > 0 ? rawKey.trim() : undefined;

    const { order, replayed } = await orderService.checkoutFromCart(
      req.user!.id,
      req.body,
      idempotencyKey
    );

    sendSuccess(res, { order, replayed }, replayed ? 200 : 201);
  },

  async listMine(req: Request, res: Response) {
    const orders = await orderService.getMyOrders(req.user!.id);
    sendSuccess(res, { orders });
  },

  async listAll(_req: Request, res: Response) {
    const orders = await orderService.getAllOrders();
    sendSuccess(res, { orders });
  },

  async getById(req: Request, res: Response) {
    const order = await orderService.getOrderById(
      String(req.params.id),
      req.user!.id,
      req.user!.role
    );
    sendSuccess(res, { order });
  },

  async cancel(req: Request, res: Response) {
    const order = await orderService.updateStatus(
      String(req.params.id),
      'cancelled',
      req.user!.id,
      req.user!.role,
      req.body?.reason ?? 'Cancelled by user'
    );
    sendSuccess(res, { order });
  },

  async updateStatus(req: Request, res: Response) {
    const order = await orderService.updateStatus(
      String(req.params.id),
      req.body.status,
      req.user!.id,
      req.user!.role,
      req.body.reason
    );
    sendSuccess(res, { order });
  },
};
