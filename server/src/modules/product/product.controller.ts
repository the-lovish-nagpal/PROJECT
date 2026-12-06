import { Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response.js';
import { productService } from './product.service.js';
import type { ListProductsQuery } from './product.validation.js';

export const productController = {
  async create(req: Request, res: Response) {
    const created = await productService.createProduct(req.user!.id, req.body);
    sendSuccess(res, created, 201);
  },

  async list(req: Request, res: Response) {
    const query = req.validated!.query as ListProductsQuery;
    const { items, meta } = await productService.listProducts(query);
    sendSuccess(res, { products: items }, 200, meta);
  },

  async getById(req: Request, res: Response) {
    const product = await productService.getProductById(String(req.params.id));
    sendSuccess(res, { product });
  },
};
