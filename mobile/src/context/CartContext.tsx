import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { Business, CatalogItem } from '../types/models';

export interface CartEntry {
  item: CatalogItem;
  quantity: number;
}

interface CartContextValue {
  business: Business | null;
  entries: CartEntry[];
  deliveryAddress: string;
  setDeliveryAddress: (address: string) => void;
  totalItemsCount: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  getItemQuantity: (itemId: string) => number;
  addItem: (business: Business, item: CatalogItem) => 'ADDED' | 'CONFLICT_BUSINESS';
  replaceCartWithItem: (business: Business, item: CatalogItem) => void;
  replaceCartItems: (business: Business, nextEntries: CartEntry[]) => void;
  decrementItem: (itemId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [business, setBusiness] = useState<Business | null>(null);
  const [entries, setEntries] = useState<CartEntry[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState(
    'Toshkent sh., Amir Temur 15'
  );

  const addItem = useCallback(
    (targetBiz: Business, item: CatalogItem): 'ADDED' | 'CONFLICT_BUSINESS' => {
      if (business && business.id !== targetBiz.id && entries.length > 0) {
        return 'CONFLICT_BUSINESS';
      }

      setBusiness(targetBiz);
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.item.id === item.id);
        if (idx === -1) {
          return [...prev, { item, quantity: 1 }];
        }
        const next = [...prev];
        const current = next[idx]!;
        if (
          item.stockQty !== null &&
          current.quantity + 1 > item.stockQty
        ) {
          return prev;
        }
        next[idx] = { ...current, quantity: current.quantity + 1 };
        return next;
      });
      return 'ADDED';
    },
    [business, entries.length]
  );

  const replaceCartWithItem = useCallback(
    (targetBiz: Business, item: CatalogItem) => {
      setBusiness(targetBiz);
      setEntries([{ item, quantity: 1 }]);
    },
    []
  );

  const replaceCartItems = useCallback(
    (targetBiz: Business, nextEntries: CartEntry[]) => {
      const cleaned = nextEntries.filter((e) => e.quantity > 0);
      if (cleaned.length === 0) {
        setBusiness(null);
        setEntries([]);
        return;
      }
      setBusiness(targetBiz);
      setEntries(cleaned);
    },
    []
  );

  const decrementItem = useCallback((itemId: string) => {
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.item.id === itemId);
      if (idx === -1) return prev;
      const current = prev[idx]!;
      if (current.quantity <= 1) {
        const filtered = prev.filter((e) => e.item.id !== itemId);
        if (filtered.length === 0) {
          setBusiness(null);
        }
        return filtered;
      }
      const next = [...prev];
      next[idx] = { ...current, quantity: current.quantity - 1 };
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setBusiness(null);
    setEntries([]);
  }, []);

  const getItemQuantity = useCallback(
    (itemId: string) => {
      return entries.find((e) => e.item.id === itemId)?.quantity ?? 0;
    },
    [entries]
  );

  const { totalItemsCount, subtotal, deliveryFee, totalAmount } = useMemo(() => {
    let count = 0;
    let sub = 0;
    for (const e of entries) {
      count += e.quantity;
      sub += e.item.price * e.quantity;
    }
    const fee = entries.length > 0 ? business?.deliveryFee ?? 0 : 0;
    return {
      totalItemsCount: count,
      subtotal: sub,
      deliveryFee: fee,
      totalAmount: sub + fee,
    };
  }, [entries, business]);

  const value = useMemo<CartContextValue>(
    () => ({
      business,
      entries,
      deliveryAddress,
      setDeliveryAddress,
      totalItemsCount,
      subtotal,
      deliveryFee,
      totalAmount,
      getItemQuantity,
      addItem,
      replaceCartWithItem,
      replaceCartItems,
      decrementItem,
      clearCart,
    }),
    [
      business,
      entries,
      deliveryAddress,
      totalItemsCount,
      subtotal,
      deliveryFee,
      totalAmount,
      getItemQuantity,
      addItem,
      replaceCartWithItem,
      replaceCartItems,
      decrementItem,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
