import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { cartService } from '../services/cart.service';
import type { CartData } from '../types/models';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: CartData | null;
  couponCode: string;
  setCouponCode: (code: string) => void;
  refreshCart: (overrideCoupon?: string) => Promise<void>;
  addToCart: (productId: string, quantity?: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  itemCount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<CartData | null>(null);
  const [couponCode, setCouponCode] = useState('');

  const refreshCart = useCallback(
    async (overrideCoupon?: string) => {
      if (!user) {
        setCart(null);
        return;
      }
      const code = overrideCoupon !== undefined ? overrideCoupon : couponCode;
      const data = await cartService.get(code || undefined);
      setCart(data);
    },
    [user, couponCode]
  );

  useEffect(() => {
    void refreshCart();
  }, [user, refreshCart]);

  async function addToCart(productId: string, quantity = 1) {
    const data = await cartService.addItem(productId, quantity);
    setCart(data);
  }

  async function updateQuantity(productId: string, quantity: number) {
    const data = await cartService.updateItem(productId, quantity);
    setCart(data);
  }

  async function removeItem(productId: string) {
    const data = await cartService.removeItem(productId);
    setCart(data);
  }

  const itemCount = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <CartContext.Provider
      value={{
        cart,
        couponCode,
        setCouponCode,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        itemCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
