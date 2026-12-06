import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IInventory extends Document {
  productId: Types.ObjectId;
  sku: string;
  stock: number;
  reserved: number;
  updatedAt: Date;
}

const inventorySchema = new Schema<IInventory>(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
    },
    reserved: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

export const Inventory = mongoose.model<IInventory>('Inventory', inventorySchema);
