import type { OrderStatus, UserRole } from '@commerceflow/shared';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
}

export interface ProductItem {
  _id: string;
  name: string;
  slug: string;
  description: string;
  pricePaise: number;
  category: string;
  stock: number;
  reserved: number;
  sku: string | null;
}

export interface CartItem {
  productId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  availableStock: number;
  inStock: boolean;
}

export interface CartPricing {
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  shippingPaise: number;
  totalPaise: number;
}

export interface CartData {
  items: CartItem[];
  coupon: { code: string; discountPaise: number } | null;
  pricing: CartPricing;
}

export interface OrderRecord {
  _id: string;
  userId: string;
  items: Array<{ productId: string; name: string; pricePaise: number; quantity: number }>;
  subtotalPaise?: number;
  discountPaise?: number;
  taxPaise?: number;
  shippingPaise?: number;
  totalPaise: number;
  couponCode?: string;
  status: OrderStatus;
  statusHistory: Array<{
    status: OrderStatus;
    timestamp: string;
    actor: string;
    reason?: string;
  }>;
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  idempotencyKey?: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  provider_order_id: string;
  provider_payment_id: string | null;
  amount_paise: number;
  status: 'created' | 'captured' | 'failed' | 'refunded';
  idempotency_key: string;
  created_at: string;
}
