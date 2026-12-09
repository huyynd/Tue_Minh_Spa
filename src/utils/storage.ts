import type { IndustryId } from '../types/site-config';

/** Toàn bộ dữ liệu demo nằm dưới tiền tố này trong localStorage. */
const PREFIX = 'presale-demo:';
const ORDERS_KEY = `${PREFIX}orders`;
const INDUSTRY_KEY = `${PREFIX}industry`;
const ORDERS_EVENT = 'presale-demo:orders-changed';

export type OrderStatus = 'Mới' | 'Đã xác nhận' | 'Hoàn tất';
export const ORDER_STATUSES: OrderStatus[] = ['Mới', 'Đã xác nhận', 'Hoàn tất'];

export type OrderKind = 'order' | 'booking' | 'install' | 'quote';
export const ORDER_KIND_LABELS: Record<OrderKind, string> = {
  order: 'Đơn hàng',
  booking: 'Đặt bàn',
  install: 'Lịch lắp đặt',
  quote: 'Lịch dịch vụ',
};

export interface CartLine {
  key: string;
  itemId: string;
  name: string;
  price: number;
  qty: number;
  variant: Record<string, string>;
  note?: string;
  image?: string;
}

export interface DemoOrder {
  id: string;
  createdAt: string;
  kind: OrderKind;
  industry: IndustryId;
  shopName: string;
  customerName: string;
  phone: string;
  note: string;
  lines: CartLine[];
  total: number;
  details: Record<string, string>;
  status: OrderStatus;
  isDemo: true;
}

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* bộ nhớ đầy hoặc chế độ riêng tư: bỏ qua, demo vẫn chạy */
  }
}

export const cartKey = (industry: IndustryId) => `${PREFIX}cart:${industry}`;
export const loadCart = (industry: IndustryId) => read<CartLine[]>(cartKey(industry), []);
export const saveCart = (industry: IndustryId, lines: CartLine[]) => write(cartKey(industry), lines);

export function cartLineKey(itemId: string, variant: Record<string, string>, note?: string) {
  const v = Object.entries(variant)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, val]) => `${k}=${val}`)
    .join(';');
  return `${itemId}|${v}|${note ?? ''}`;
}

export const cartTotal = (lines: CartLine[]) => lines.reduce((s, l) => s + l.price * l.qty, 0);
export const cartCount = (lines: CartLine[]) => lines.reduce((s, l) => s + l.qty, 0);

export const loadOrders = () => read<DemoOrder[]>(ORDERS_KEY, []);

function notify() {
  window.dispatchEvent(new Event(ORDERS_EVENT));
}

export function saveOrder(
  input: Omit<DemoOrder, 'id' | 'createdAt' | 'status' | 'isDemo'>,
): DemoOrder {
  const order: DemoOrder = {
    ...input,
    id: `DEMO-${Date.now().toString(36).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    status: 'Mới',
    isDemo: true,
  };
  write(ORDERS_KEY, [order, ...loadOrders()]);
  notify();
  return order;
}

export function updateOrderStatus(id: string, status: OrderStatus) {
  write(
    ORDERS_KEY,
    loadOrders().map((o) => (o.id === id ? { ...o, status } : o)),
  );
  notify();
}

export function nextStatus(s: OrderStatus): OrderStatus {
  return ORDER_STATUSES[Math.min(ORDER_STATUSES.indexOf(s) + 1, ORDER_STATUSES.length - 1)];
}

/** Xóa mọi khóa demo (đơn, giỏ hàng, ngành đã chọn). */
export function clearDemoData() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  notify();
}

/** Lắng nghe thay đổi đơn trong cùng tab và giữa các tab (sự kiện storage). */
export function subscribeOrders(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(PREFIX)) cb();
  };
  window.addEventListener(ORDERS_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(ORDERS_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export const loadIndustryOverride = () => read<IndustryId | null>(INDUSTRY_KEY, null);
export const saveIndustryOverride = (id: IndustryId) => write(INDUSTRY_KEY, id);

export const todayIso = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
