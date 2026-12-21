/**
 * Kết nối máy chủ dữ liệu Supabase cho đặt lịch spa (chỉ dùng fetch, không thêm thư viện).
 * Bật khi có VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY trong file .env.local.
 * Không có → website chạy chế độ demo (localStorage) như cũ.
 * Lược đồ & phân quyền: supabase/spa-schema.sql
 */
import type { IndustryId } from '../types/site-config';
import type { CartLine, DemoOrder, OrderStatus, SpaBookingData, SpaSegment } from './storage';
import { blockEnd } from './spa-schedule';

const BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const backendEnabled = Boolean(BASE && KEY);

const SESSION_KEY = 'spa-admin:session';

interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  email: string;
}

export class BackendError extends Error {}

/** Thông báo tiếng Việt cho lỗi từ máy chủ. */
export function errorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes('slot_taken')) return 'Giờ này vừa có người đặt. Vui lòng chọn giờ khác.';
  if (m.includes('too_many')) return 'Số điện thoại này đã đặt đủ 3 lịch trong ngày.';
  if (m.includes('invalid_date')) return 'Chỉ nhận đặt lịch từ hôm nay đến 60 ngày tới.';
  if (m.includes('Invalid login')) return 'Sai email hoặc mật khẩu.';
  if (m.includes('forbidden') || m.includes('permission')) return 'Tài khoản chưa được cấp quyền quản lý spa.';
  if (m.includes('Failed to fetch')) return 'Mất kết nối mạng. Thử lại sau ít phút.';
  return 'Có lỗi xảy ra: ' + m;
}

function loadSession(): Session | null {
  try {
    const v = localStorage.getItem(SESSION_KEY);
    return v ? (JSON.parse(v) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(s: Session | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

async function parse(res: Response) {
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new BackendError(body?.message || body?.error_description || body?.msg || `HTTP ${res.status}`);
  return body;
}

function toSession(b: { access_token: string; refresh_token: string; expires_in: number; user?: { email?: string } }, email?: string): Session {
  return { access_token: b.access_token, refresh_token: b.refresh_token, expires_at: Date.now() + b.expires_in * 1000, email: b.user?.email ?? email ?? '' };
}

async function token(): Promise<string | null> {
  const s = loadSession();
  if (!s) return null;
  if (s.expires_at - Date.now() > 60_000) return s.access_token;
  try {
    const b = await parse(
      await fetch(`${BASE}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: KEY!, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      }),
    );
    const next = toSession(b, s.email);
    saveSession(next);
    return next.access_token;
  } catch {
    saveSession(null);
    return null;
  }
}

async function api(path: string, init: RequestInit = {}, asAdmin = false) {
  if (!backendEnabled) throw new BackendError('Chưa cấu hình máy chủ dữ liệu');
  const t = asAdmin ? await token() : null;
  if (asAdmin && !t) throw new BackendError('session_expired');
  return parse(
    await fetch(`${BASE}${path}`, {
      ...init,
      headers: { apikey: KEY!, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    }),
  );
}

const rpc = (fn: string, args: unknown, asAdmin = false) => api(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, asAdmin);

// ---------------- Khách ----------------

interface BusyRow {
  booking_key: string;
  staff_id: string;
  resource_id: string;
  start_min: number;
  end_min: number;
}

/** Giờ bận trong ngày, gom theo lịch để bộ xếp lịch dùng như dữ liệu demo. */
export async function fetchBusy(date: string, industry: IndustryId): Promise<DemoOrder[]> {
  const rows = (await rpc('spa_busy', { p_date: date })) as BusyRow[];
  const groups = new Map<string, SpaSegment[]>();
  for (const r of rows) {
    groups.set(r.booking_key, [
      ...(groups.get(r.booking_key) ?? []),
      { itemId: '', name: '', start: r.start_min, end: r.end_min, staffId: r.staff_id, resourceId: r.resource_id },
    ]);
  }
  return [...groups].map(([id, segs]) => ({
    id,
    createdAt: '',
    kind: 'spa',
    industry,
    shopName: '',
    customerName: '',
    phone: '',
    note: '',
    lines: [],
    total: 0,
    details: {},
    status: 'Đã xác nhận',
    spa: { date, segments: segs.sort((a, b) => a.start - b.start) },
    isDemo: true,
  }));
}

const segPayload = (plan: SpaBookingData, cleanupMin: number) =>
  plan.segments.map((s, i, all) => ({ ...s, blockEnd: blockEnd(all, i, cleanupMin) }));

export async function createBooking(input: {
  shopName: string;
  customerName: string;
  phone: string;
  note: string;
  lines: CartLine[];
  total: number;
  details: Record<string, string>;
  plan: SpaBookingData;
  cleanupMin: number;
}): Promise<string> {
  return (await rpc('spa_create_booking', {
    p: {
      date: input.plan.date,
      shopName: input.shopName,
      customerName: input.customerName,
      phone: input.phone,
      note: input.note,
      lines: input.lines,
      total: input.total,
      details: input.details,
      segments: segPayload(input.plan, input.cleanupMin),
    },
  })) as string;
}

// ---------------- Spa (admin) ----------------

export const currentAdminEmail = () => loadSession()?.email ?? null;

export async function signIn(email: string, password: string) {
  const b = await parse(
    await fetch(`${BASE}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );
  saveSession(toSession(b, email));
  const ok = (await rpc('is_spa_admin', {}, true)) as boolean;
  if (!ok) {
    saveSession(null);
    throw new BackendError('forbidden');
  }
}

export function signOut() {
  saveSession(null);
}

interface BookingRow {
  id: string;
  created_at: string;
  shop_name: string;
  customer_name: string;
  phone: string;
  note: string;
  lines: CartLine[];
  total: number;
  details: Record<string, string>;
  status: OrderStatus;
  booking_date: string;
  spa_segments: { item_id: string; name: string; staff_id: string; resource_id: string; start_min: number; end_min: number }[];
}

export async function fetchDayBookings(date: string, industry: IndustryId): Promise<DemoOrder[]> {
  const rows = (await api(
    `/rest/v1/spa_bookings?booking_date=eq.${encodeURIComponent(date)}&select=*,spa_segments(item_id,name,staff_id,resource_id,start_min,end_min)&order=created_at.desc`,
    {},
    true,
  )) as BookingRow[];
  return rows
    .filter((r) => r.spa_segments.length)
    .map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      kind: 'spa',
      industry,
      shopName: r.shop_name,
      customerName: r.customer_name,
      phone: r.phone,
      note: r.note,
      lines: r.lines,
      total: r.total,
      details: r.details,
      status: r.status,
      spa: {
        date: r.booking_date,
        segments: r.spa_segments
          .map((s) => ({ itemId: s.item_id, name: s.name, start: s.start_min, end: s.end_min, staffId: s.staff_id, resourceId: s.resource_id }))
          .sort((a, b) => a.start - b.start),
      },
      isDemo: true,
    }));
}

export async function setBookingStatus(id: string, status: OrderStatus) {
  await api(`/rest/v1/spa_bookings?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }, true);
}

export async function rescheduleBooking(id: string, plan: SpaBookingData, details: Record<string, string>, cleanupMin: number) {
  await rpc('spa_reschedule', { p_id: id, p_date: plan.date, p_segments: segPayload(plan, cleanupMin), p_details: details }, true);
}
