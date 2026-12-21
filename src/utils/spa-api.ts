/**
 * Lớp dữ liệu chung cho đặt lịch spa. Tự chọn 1 trong 3 chế độ:
 *  - server : web được mở từ máy chủ nội bộ (server/spa-server.mjs) → dữ liệu dùng chung cho mọi máy cùng wifi.
 *  - supabase: có VITE_SUPABASE_URL (chưa hỗ trợ hồ sơ khách).
 *  - demo   : còn lại → localStorage trên trình duyệt (trình diễn presale).
 */
import type { IndustryId } from '../types/site-config';
import * as sb from './backend';
import { blockEnd, findConflicts } from './spa-schedule';
import { SETTINGS_EVENT, type SpaSettings } from './spa-settings';
import {
  loadCustomers,
  loadOrders,
  normPhone,
  NONE,
  saveCustomerLocal,
  saveOrder,
  subscribeOrders,
  updateOrderStatus,
  updateSpaBooking,
  type CartLine,
  type DemoOrder,
  type OrderStatus,
  type Pressure,
  type SpaBookingData,
  type SpaCustomer,
} from './storage';

export interface NewBooking {
  shopName: string;
  customerName: string;
  phone: string;
  note: string;
  pressure?: Pressure;
  lines: CartLine[];
  total: number;
  details: Record<string, string>;
  plan: SpaBookingData;
  cleanupMin: number;
}

export interface BlockInput {
  date: string;
  staffId?: string;
  resourceId?: string;
  start: number;
  end: number;
  reason: string;
}

const blockPlan = (b: BlockInput): SpaBookingData => ({
  date: b.date,
  segments: [{ itemId: '__block', name: b.reason || 'Khoá lịch', start: b.start, end: b.end, staffId: b.staffId || NONE, resourceId: b.resourceId || NONE }],
});

export interface CustomerInfo {
  customer: SpaCustomer | null;
  history: DemoOrder[];
  /** tài khoản nhân viên: máy chủ đã ẩn số tiền */
  limited?: boolean;
}

export type Role = 'owner' | 'staff';
export interface Me {
  name: string;
  role: Role;
}
export interface Account {
  id: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

/** Quản lý tài khoản – chỉ có ở chế độ máy chủ, chỉ chủ spa gọi được. */
export interface AccountsApi {
  list(): Promise<Account[]>;
  create(name: string, pin: string): Promise<void>;
  update(id: string, patch: { name?: string; pin?: string; active?: boolean }): Promise<void>;
}

export interface SpaApi {
  mode: 'demo' | 'server' | 'supabase';
  /** cần đăng nhập để vào màn hình spa */
  needsLogin: boolean;
  isLoggedIn(): boolean;
  /** user: mã tài khoản (máy chủ) hoặc email (supabase) */
  login(secret: string, user?: string): Promise<void>;
  logout(): void;
  /** tên để chọn khi đăng nhập */
  loginNames(): Promise<{ id: string; name: string }[]>;
  me(): Promise<Me>;
  accounts?: AccountsApi;
  busy(date: string, industry: IndustryId): Promise<DemoOrder[]>;
  create(b: NewBooking, industry: IndustryId): Promise<string>;
  day(date: string, industry: IndustryId): Promise<DemoOrder[]>;
  setStatus(id: string, s: OrderStatus): Promise<void>;
  reschedule(id: string, plan: SpaBookingData, details: Record<string, string>, cleanupMin: number): Promise<void>;
  /** khoá 1 nhân viên hoặc 1 giường trong khoảng giờ (nghỉ, bận riêng, giường hỏng) */
  createBlock(b: BlockInput): Promise<string>;
  customer(phone: string): Promise<CustomerInfo>;
  saveCustomer(c: Partial<SpaCustomer> & { phone: string }): Promise<SpaCustomer>;
  searchCustomers(q: string): Promise<SpaCustomer[]>;
  /** cài đặt do chủ spa sửa (null = dùng site-config.json) */
  getSettings(): Promise<SpaSettings | null>;
  saveSettings(s: SpaSettings): Promise<void>;
  /** tải 1 ảnh JPG đã thu nhỏ, trả về đường dẫn để đưa vào cài đặt */
  uploadImage(jpg: Blob): Promise<string>;
  /** báo khi dữ liệu có thể đã đổi (demo: tức thì; server: mỗi vài giây) */
  subscribe(cb: () => void, everyMs?: number): () => void;
}

export class ApiError extends Error {}

export function apiErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes('slot_taken')) return 'Giờ này vừa có người đặt. Vui lòng chọn giờ khác.';
  if (m === 'too_many') return 'Số điện thoại này đã đặt đủ 3 lịch trong ngày.';
  if (m.includes('invalid_date')) return 'Chỉ nhận đặt lịch từ hôm nay đến 60 ngày tới.';
  if (m.includes('bad_pin')) return 'Sai mã PIN.';
  if (m.includes('too_many_attempts')) return 'Nhập sai quá nhiều lần. Đợi 5 phút rồi thử lại.';
  if (m.includes('forbidden')) return 'Chỉ chủ spa mới làm được việc này.';
  if (m.includes('pin_format')) return 'Mã PIN phải đúng 6 chữ số.';
  if (m.includes('pin_weak')) return 'Mã PIN quá dễ đoán (dãy 123456, 000000…). Chọn số khác.';
  if (m.includes('pin_from_env')) return 'Mã PIN chủ đang đặt trên máy chủ. Nhờ người quản lý máy chủ đổi.';
  if (m.includes('name_taken')) return 'Tên này đã có tài khoản. Chọn tên khác.';
  if (m.includes('invalid_name')) return 'Chưa nhập tên.';
  if (m.includes('too_many_accounts')) return 'Đã đủ 50 tài khoản.';
  if (m.includes('invalid_image') || m.includes('image_unreadable')) return 'Không đọc được ảnh này. Chọn ảnh JPG, PNG hoặc WebP.';
  if (m.includes('too_many_images')) return 'Kho ảnh đã đầy (500 ảnh). Nhờ người quản lý máy chủ dọn bớt.';
  if (m.includes('too_large')) return 'Ảnh quá nặng. Chọn ảnh khác.';
  if (m.includes('unauthorized')) return 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại.';
  if (m.includes('block_has_bookings')) return 'Khoảng giờ này đã có lịch khách. Hãy đổi lịch khách sang người/giường khác trước.';
  if (m.includes('not_supported')) return 'Chế độ này chưa hỗ trợ hồ sơ khách hàng.';
  if (m.includes('Failed to fetch') || m.includes('NetworkError')) return 'Mất kết nối tới máy chủ spa. Kiểm tra wifi.';
  if (m.startsWith('Giờ') || m.startsWith('Có lỗi')) return m;
  return sb.errorText(e);
}

const withBlockEnd = (plan: SpaBookingData, cleanupMin: number) =>
  plan.segments.map((s, i, all) => ({ ...s, blockEnd: blockEnd(all, i, cleanupMin) }));

const byNewest = (a: DemoOrder, b: DemoOrder) =>
  (b.spa?.date ?? '').localeCompare(a.spa?.date ?? '') || (b.spa?.segments[0]?.start ?? 0) - (a.spa?.segments[0]?.start ?? 0);

// ---------------- demo (localStorage) ----------------
const DEMO_SETTINGS = 'presale-demo:spa-settings';
const demoApi: SpaApi = {
  mode: 'demo',
  needsLogin: false,
  isLoggedIn: () => true,
  login: async () => {},
  logout: () => {},
  loginNames: async () => [],
  me: async () => ({ name: 'Chủ spa', role: 'owner' }),
  busy: async (date) => loadOrders().filter((o) => (o.kind === 'spa' || o.kind === 'block') && o.spa?.date === date && o.status !== 'Đã hủy'),
  async create(b, industry) {
    const existing = await demoApi.busy(b.plan.date, industry);
    const probe = { ...existing[0], id: '__new__', spa: b.plan, status: 'Mới' } as DemoOrder;
    if (findConflicts({ cleanupMin: b.cleanupMin } as never, [...existing, probe]).has('__new__')) throw new ApiError('slot_taken');
    const phone = normPhone(b.phone);
    const o = saveOrder({
      kind: 'spa',
      industry,
      shopName: b.shopName,
      customerName: b.customerName,
      phone,
      note: b.note,
      lines: b.lines,
      total: b.total,
      details: b.details,
      spa: b.plan,
    });
    const prev = loadCustomers()[phone];
    saveCustomerLocal({ phone, name: prev?.name || b.customerName, ...(b.pressure && !prev?.pressure ? { pressure: b.pressure } : {}) });
    return o.id;
  },
  day: async (date) => loadOrders().filter((o) => (o.kind === 'spa' || o.kind === 'block') && o.spa?.date === date),
  async createBlock(b) {
    const plan = blockPlan(b);
    const existing = await demoApi.busy(b.date, 'spa-beauty');
    const probe = { ...existing[0], id: '__new__', spa: plan, status: 'Đã xác nhận' } as DemoOrder;
    if (findConflicts({ cleanupMin: 0 } as never, [...existing, probe]).has('__new__')) throw new ApiError('block_has_bookings');
    return saveOrder({ kind: 'block', industry: 'spa-beauty', shopName: '', customerName: plan.segments[0].name, phone: '', note: '', lines: [], total: 0, details: {}, spa: plan }).id;
  },
  setStatus: async (id, s) => updateOrderStatus(id, s),
  reschedule: async (id, plan, details, cleanupMin) => {
    const others = loadOrders().filter((o) => (o.kind === 'spa' || o.kind === 'block') && o.spa?.date === plan.date && o.status !== 'Đã hủy' && o.id !== id);
    const probe = { ...loadOrders().find((o) => o.id === id)!, id: '__new__', spa: plan };
    if (findConflicts({ cleanupMin } as never, [...others, probe]).has('__new__')) throw new ApiError('slot_taken');
    updateSpaBooking(id, plan, details);
  },
  customer: async (phone) => {
    const p = normPhone(phone);
    return {
      customer: loadCustomers()[p] ?? null,
      history: loadOrders().filter((o) => o.kind === 'spa' && normPhone(o.phone) === p).sort(byNewest),
    };
  },
  saveCustomer: async (c) => saveCustomerLocal(c),
  searchCustomers: async (q) => {
    const s = q.trim().toLowerCase();
    return Object.values(loadCustomers())
      .filter((c) => !s || c.phone.includes(normPhone(s) || '§') || c.name.toLowerCase().includes(s))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 30);
  },
  subscribe: (cb) => subscribeOrders(cb),
  getSettings: async () => {
    try {
      return JSON.parse(localStorage.getItem(DEMO_SETTINGS) ?? 'null');
    } catch {
      return null;
    }
  },
  uploadImage: (jpg) =>
    new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => fail(new ApiError('image_unreadable'));
      r.readAsDataURL(jpg);
    }),
  saveSettings: async (s) => {
    localStorage.setItem(DEMO_SETTINGS, JSON.stringify({ ...s, updatedAt: new Date().toISOString() }));
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  },
};

// ---------------- máy chủ nội bộ ----------------
const TOKEN_KEY = 'spa-staff:token';

async function call(path: string, init: RequestInit = {}, auth = false) {
  const headers: Record<string, string> = { 'Content-Type': init.body instanceof Blob ? init.body.type : 'application/json' };
  const tok = localStorage.getItem(TOKEN_KEY);
  // gửi kèm token nếu máy này đã đăng nhập nhân viên (vd lịch do lễ tân thêm → tự xác nhận)
  if (auth || tok) headers.Authorization = `Bearer ${tok ?? ''}`;
  const res = await fetch(`/api/spa${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401 && auth) localStorage.removeItem(TOKEN_KEY);
  if (!res.ok) throw new ApiError(body?.error ?? `HTTP ${res.status}`);
  return body;
}

const serverApi: SpaApi = {
  mode: 'server',
  needsLogin: true,
  isLoggedIn: () => Boolean(localStorage.getItem(TOKEN_KEY)),
  async login(pin, account) {
    const r = await call('/login', { method: 'POST', body: JSON.stringify({ pin, account }) });
    localStorage.setItem(TOKEN_KEY, r.token);
  },
  logout: () => {
    // báo máy chủ hủy phiên và ngừng gửi thông báo tới máy này; mất mạng thì vẫn thoát trên máy
    if (localStorage.getItem(TOKEN_KEY)) void call('/logout', { method: 'POST', body: '{}' }).catch(() => undefined);
    localStorage.removeItem(TOKEN_KEY);
  },
  loginNames: () => call('/login-names'),
  me: () => call('/me', {}, true),
  accounts: {
    list: () => call('/accounts', {}, true),
    create: async (name, pin) => void (await call('/accounts', { method: 'POST', body: JSON.stringify({ name, pin }) }, true)),
    update: async (id, patch) => void (await call(`/accounts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }, true)),
  },
  uploadImage: async (jpg) => (await call('/images', { method: 'POST', body: jpg }, true)).src,
  busy: async (date) => call(`/busy?date=${encodeURIComponent(date)}`),
  create: async (b, industry) =>
    (
      await call('/bookings', {
        method: 'POST',
        body: JSON.stringify({ ...b, industry, plan: undefined, date: b.plan.date, segments: withBlockEnd(b.plan, b.cleanupMin) }),
      })
    ).id,
  day: async (date) => call(`/day?date=${encodeURIComponent(date)}`, {}, true),
  createBlock: async (b) => (await call('/blocks', { method: 'POST', body: JSON.stringify({ date: b.date, reason: b.reason, segments: blockPlan(b).segments.map((s) => ({ ...s, blockEnd: s.end })) }) }, true)).id,
  setStatus: async (id, status) => void (await call(`/bookings/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true)),
  reschedule: async (id, plan, details, cleanupMin) =>
    void (await call(
      `/bookings/${encodeURIComponent(id)}/reschedule`,
      { method: 'POST', body: JSON.stringify({ date: plan.date, segments: withBlockEnd(plan, cleanupMin), details }) },
      true,
    )),
  customer: async (phone) => call(`/customers/${normPhone(phone)}`, {}, true),
  saveCustomer: async (c) => call(`/customers/${normPhone(c.phone)}`, { method: 'PUT', body: JSON.stringify(c) }, true),
  searchCustomers: async (q) => call(`/customers?q=${encodeURIComponent(q)}`, {}, true),
  getSettings: async () => (await call('/settings')).settings,
  saveSettings: async (s) => {
    await call('/settings', { method: 'PUT', body: JSON.stringify(s) }, true);
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  },
  subscribe: (cb, everyMs = 10_000) => {
    const t = window.setInterval(cb, everyMs);
    const onVis = () => document.visibilityState === 'visible' && cb();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  },
};

// ---------------- Supabase (giữ cho bản online sau này) ----------------
const notSupported = async (): Promise<never> => {
  throw new ApiError('not_supported');
};
const supabaseApi: SpaApi = {
  mode: 'supabase',
  needsLogin: true,
  isLoggedIn: () => Boolean(sb.currentAdminEmail()),
  login: (password, email = '') => sb.signIn(email, password),
  logout: sb.signOut,
  loginNames: async () => [],
  me: async () => ({ name: sb.currentAdminEmail() ?? '', role: 'owner' }),
  uploadImage: notSupported,
  busy: sb.fetchBusy,
  create: (b) => sb.createBooking(b),
  day: sb.fetchDayBookings,
  setStatus: sb.setBookingStatus,
  reschedule: sb.rescheduleBooking,
  createBlock: notSupported,
  customer: async () => ({ customer: null, history: [] }),
  saveCustomer: notSupported,
  searchCustomers: async () => [],
  getSettings: async () => null,
  saveSettings: notSupported,
  subscribe: serverApi.subscribe,
};

let chosen: Promise<SpaApi> | null = null;

export function getSpaApi(): Promise<SpaApi> {
  if (!chosen) {
    chosen = (async () => {
      if (sb.backendEnabled) return supabaseApi;
      try {
        const r = await fetch('/api/spa/health', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (j?.ok) return serverApi;
      } catch {
        /* không có máy chủ → demo */
      }
      return demoApi;
    })();
  }
  return chosen;
}
