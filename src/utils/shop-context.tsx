import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProductItem, SiteConfig } from '../types/site-config';
import { cartLineKey, loadCart, saveCart, type CartLine } from './storage';

interface ShopContextValue {
  site: SiteConfig;
  cart: CartLine[];
  addToCart: (line: Omit<CartLine, 'key'>) => void;
  updateQty: (key: string, qty: number) => void;
  clearCart: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  viewItem: ProductItem | null;
  setViewItem: (item: ProductItem | null) => void;
  toast: (message: string) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

export function useShop(): ShopContextValue {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop phải nằm trong <ShopProvider>');
  return ctx;
}

export function ShopProvider({ site, children }: { site: SiteConfig; children: ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>(() => loadCart(site.industry));
  const [cartOpen, setCartOpen] = useState(false);
  const [viewItem, setViewItem] = useState<ProductItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => saveCart(site.industry, cart), [site.industry, cart]);

  const addToCart = useCallback((line: Omit<CartLine, 'key'>) => {
    const key = cartLineKey(line.itemId, line.variant, line.note);
    setCart((prev) => {
      const found = prev.find((l) => l.key === key);
      if (found) return prev.map((l) => (l.key === key ? { ...l, qty: l.qty + line.qty } : l));
      return [...prev, { ...line, key }];
    });
  }, []);

  const updateQty = useCallback((key: string, qty: number) => {
    setCart((prev) => (qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty } : l))));
  }, []);

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const value = useMemo<ShopContextValue>(
    () => ({ site, cart, addToCart, updateQty, clearCart: () => setCart([]), cartOpen, setCartOpen, viewItem, setViewItem, toast }),
    [site, cart, addToCart, updateQty, cartOpen, viewItem, toast],
  );

  return (
    <ShopContext.Provider value={value}>
      {children}
      {toastMsg && (
        <div role="status" className="fixed bottom-5 left-1/2 z-[70] w-[min(92vw,420px)] -translate-x-1/2 rounded-xl bg-neutral-900 px-4 py-3 text-center text-sm text-white shadow-2xl">
          {toastMsg}
        </div>
      )}
    </ShopContext.Provider>
  );
}

/** Tất cả sản phẩm của site (phẳng hóa các dòng hàng). */
export const allItems = (site: SiteConfig) => site.productLines.flatMap((l) => l.items);

/** Biến thể mặc định: lựa chọn đầu tiên của mỗi nhóm. */
export const defaultVariant = (item: ProductItem): Record<string, string> =>
  Object.fromEntries(item.variants.filter((v) => v.options.length).map((v) => [v.name, v.options[0]]));
