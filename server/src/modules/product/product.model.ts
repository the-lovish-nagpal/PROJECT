import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IProduct extends Document {
  merchantId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  pricePaise: number;
  category: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    merchantId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    // Always store money in smallest integer unit (paise/cents) — never floats!
    pricePaise: {
      type: Number,
      required: true,
      min: 1,
    },
    category: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const Product = mongoose.model<IProduct>('Product', productSchema);
