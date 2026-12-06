import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from '../../utils/api-error.js';
import { Inventory } from '../inventory/inventory.model.js';
import { inventoryService } from '../inventory/inventory.service.js';
import { Product } from './product.model.js';
import type { CreateProductInput, ListProductsQuery } from './product.validation.js';

function buildSlug(name: string) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const suffix = randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

export const productService = {
  /**
   * Uses a MongoDB Replica Set ACID transaction so Product + Inventory
   * are either BOTH created or BOTH rolled back together.
   */
  async createProduct(merchantId: string, input: CreateProductInput) {
    const session = await mongoose.startSession();
    try {
      let result: { product: unknown; inventory: unknown } | undefined;

      await session.withTransaction(async () => {
        const [product] = await Product.create(
          [
            {
              merchantId,
              name: input.name,
              slug: buildSlug(input.name),
              description: input.description,
              pricePaise: input.pricePaise,
              category: input.category,
            },
          ],
          { session }
        );

        const inventory = await inventoryService.createForProduct(
          {
            productId: product._id,
            sku: input.sku,
            initialStock: input.initialStock,
          },
          session
        );

        result = { product, inventory };
      });

      return result!;
    } finally {
      await session.endSession();
    }
  },

  async listProducts(query: ListProductsQuery) {
    const filter: Record<string, unknown> = { isActive: true };
    if (query.category) {
      filter.category = query.category;
    }

    const skip = (query.page - 1) * query.limit;

    const [products, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).lean(),
      Product.countDocuments(filter),
    ]);

    const productIds = products.map((p) => p._id);
    const inventories = await Inventory.find({ productId: { $in: productIds } }).lean();
    const stockMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv]));

    const items = products.map((p) => {
      const inv = stockMap.get(p._id.toString());
      return {
        ...p,
        stock: inv?.stock ?? 0,
        reserved: inv?.reserved ?? 0,
        sku: inv?.sku ?? null,
      };
    });

    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  },

  async getProductById(id: string) {
    const product = await Product.findById(id).lean();
    if (!product || !product.isActive) {
      throw AppError.notFound('Product not found');
    }

    const inventory = await Inventory.findOne({ productId: product._id }).lean();
    return {
      ...product,
      stock: inventory?.stock ?? 0,
      reserved: inventory?.reserved ?? 0,
      sku: inventory?.sku ?? null,
    };
  },
};
