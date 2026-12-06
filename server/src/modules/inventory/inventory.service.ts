import { ClientSession, Types } from 'mongoose';
import { AppError } from '../../utils/api-error.js';
import { Inventory } from './inventory.model.js';

export const inventoryService = {
  async createForProduct(
    data: { productId: Types.ObjectId; sku: string; initialStock: number },
    session?: ClientSession
  ) {
    const existingSku = await Inventory.findOne({ sku: data.sku.toUpperCase() })
      .session(session ?? null)
      .lean();
    if (existingSku) {
      throw AppError.conflict(`SKU "${data.sku.toUpperCase()}" already exists`);
    }

    const [inventory] = await Inventory.create(
      [
        {
          productId: data.productId,
          sku: data.sku,
          stock: data.initialStock,
          reserved: 0,
        },
      ],
      { session }
    );

    return inventory;
  },

  async getByProductId(productId: string) {
    const inventory = await Inventory.findOne({ productId }).lean();
    if (!inventory) {
      throw AppError.notFound('Inventory record not found for product');
    }
    return inventory;
  },

  /**
   * Atomic stock reservation:
   * Filter `stock >= quantity` + `$inc` execute as ONE atomic write in MongoDB,
   * preventing overselling when concurrent buyers hit the last unit.
   */
  async reserveStock(productId: string, quantity: number, session?: ClientSession) {
    const updated = await Inventory.findOneAndUpdate(
      { productId, stock: { $gte: quantity } },
      { $inc: { stock: -quantity, reserved: quantity } },
      { returnDocument: 'after', session }
    );

    if (!updated) {
      throw AppError.conflict('Insufficient stock to reserve requested quantity');
    }

    return updated;
  },

  async releaseStock(productId: string, quantity: number, session?: ClientSession) {
    const updated = await Inventory.findOneAndUpdate(
      { productId, reserved: { $gte: quantity } },
      { $inc: { stock: quantity, reserved: -quantity } },
      { returnDocument: 'after', session }
    );

    if (!updated) {
      throw AppError.conflict('Cannot release more stock than currently reserved');
    }

    return updated;
  },

  async confirmReservedStock(productId: string, quantity: number, session?: ClientSession) {
    const updated = await Inventory.findOneAndUpdate(
      { productId, reserved: { $gte: quantity } },
      { $inc: { reserved: -quantity } },
      { returnDocument: 'after', session }
    );

    if (!updated) {
      throw AppError.conflict('Reserved stock mismatch during confirmation');
    }

    return updated;
  },
};
