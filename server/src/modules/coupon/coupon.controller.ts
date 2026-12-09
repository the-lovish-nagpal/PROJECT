import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response.js';
import { couponService } from './coupon.service.js';

export const couponController = {
  async create(req: Request, res: Response) {
    const coupon = await couponService.createCoupon(req.body);
    sendSuccess(res, { coupon }, 201);
  },

  async list(_req: Request, res: Response) {
    const coupons = await couponService.listCoupons();
    sendSuccess(res, { coupons });
  },
};
