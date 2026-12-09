import { ORDER_STATUS, OrderStatus } from '@commerceflow/shared';
import mongoose, { Document, Schema, Types } from 'mongoose';

export interface OrderItemSnapshot {
  productId: Types.ObjectId;
  name: string;
  pricePaise: number;
  quantity: number;
}

export interface OrderStatusEntry {
  status: OrderStatus;
  timestamp: Date;
  actor: string;
  reason?: string;
}

export interface IOrder extends Document {
  userId: Types.ObjectId;
  items: OrderItemSnapshot[];
  subtotalPaise?: number;
  discountPaise?: number;
  taxPaise?: number;
  shippingPaise?: number;
  totalPaise: number;
  couponCode?: string;
  status: OrderStatus;
  statusHistory: OrderStatusEntry[];
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  idempotencyKey?: string;
  requestHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItemSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    pricePaise: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<OrderStatusEntry>(
  {
    status: { type: String, enum: ORDER_STATUS, required: true },
    timestamp: { type: Date, default: Date.now },
    actor: { type: String, required: true },
    reason: { type: String },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    subtotalPaise: { type: Number, min: 0 },
    discountPaise: { type: Number, min: 0, default: 0 },
    taxPaise: { type: Number, min: 0, default: 0 },
    shippingPaise: { type: Number, min: 0, default: 0 },
    totalPaise: { type: Number, required: true, min: 1 },
    couponCode: { type: String, uppercase: true, trim: true },
    status: { type: String, enum: ORDER_STATUS, default: 'pending', index: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    shippingAddress: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    idempotencyKey: { type: String },
    requestHash: { type: String },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export const Order = mongoose.model<IOrder>('Order', orderSchema);
