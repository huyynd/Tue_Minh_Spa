import type { SpaModuleConfig } from '../types/site-config';
import type { DemoOrder, SpaBookingData, SpaSegment } from './storage';

/** "09:30" → 570 phút */
export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
/** 570 → "09:30" */
export const toHhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Hết giờ giữ giường của chặng i: cộng thời gian dọn, trừ khi chặng kế tiếp của cùng khách dùng lại giường đó. */
export const blockEnd = (segs: SpaSegment[], i: number, cleanupMin: number) =>
  segs[i].itemId === '__block' ? segs[i].end : // khoá lịch: không cần dọn
  segs[i + 1]?.resourceId === segs[i].resourceId && segs[i + 1].start === segs[i].end ? segs[i].end : segs[i].end + cleanupMin;

interface Busy {
  start: number;
  end: number;
  orderId: string;
}

/** Lịch đang giữ chỗ trong ngày: mọi lịch spa chưa hủy. */
export const activeSpaOrders = (orders: DemoOrder[], date: string, exceptId?: string) =>
  orders.filter((o) => (o.kind === 'spa' || o.kind === 'block') && o.spa?.date === date && o.status !== 'Đã hủy' && o.id !== exceptId);

function buildBusy(cfg: SpaModuleConfig, orders: DemoOrder[]) {
  const staff = new Map<string, Busy[]>();
  const res = new Map<string, Busy[]>();
  const push = (m: Map<string, Busy[]>, k: string, b: Busy) => m.set(k, [...(m.get(k) ?? []), b]);
  for (const o of orders) {
    o.spa!.segments.forEach((s, i, all) => {
      push(staff, s.staffId, { start: s.start, end: s.end, orderId: o.id });
      // giường cần thêm thời gian dọn sau mỗi lượt
      push(res, s.resourceId, { start: s.start, end: blockEnd(all, i, cfg.cleanupMin), orderId: o.id });
    });
  }
  return { staff, res };
}

const overlaps = (list: Busy[] | undefined, start: number, end: number) =>
  (list ?? []).some((b) => start < b.end && b.start < end);

/** Khoảng trống ngay trước `start` trên lịch (càng nhỏ càng khít → ít khoảng lẻ). */
const gapBefore = (list: Busy[] | undefined, start: number, open: number) =>
  start - Math.max(open, ...(list ?? []).filter((b) => b.end <= start).map((b) => b.end));

export interface PlanRequest {
  date: string;
  start: number;
  itemIds: string[];
  names: Record<string, string>;
  preferredStaffId?: string;
}

/**
 * Xếp các dịch vụ nối tiếp nhau từ `start`, mỗi chặng chọn 1 nhân viên có kỹ năng + 1 chỗ đúng loại,
 * không trùng với lịch khác. Thử lần lượt (quay lui) và ưu tiên cách xếp khít nhất.
 * Trả về null nếu không xếp được.
 */
export function planBooking(cfg: SpaModuleConfig, existing: DemoOrder[], req: PlanRequest): SpaBookingData | null {
  const busy = buildBusy(cfg, existing);
  const open = toMin(cfg.openTime);
  const close = toMin(cfg.closeTime);
  const rules = req.itemIds.map((id) => cfg.services.find((s) => s.itemId === id));
  if (!rules.length || rules.some((r) => !r)) return null;

  const segs: SpaSegment[] = [];
  const mine = { staff: new Map<string, Busy[]>(), res: new Map<string, Busy[]>() };
  const add = (m: Map<string, Busy[]>, k: string, b: Busy) => m.set(k, [...(m.get(k) ?? []), b]);
  const pop = (m: Map<string, Busy[]>, k: string) => m.set(k, (m.get(k) ?? []).slice(0, -1));

  const go = (i: number, t: number): boolean => {
    if (i === rules.length) return true;
    const r = rules[i]!;
    const end = t + r.durationMin;
    if (t < open || end > close) return false;

    let staffs = cfg.staff.filter((s) => s.skills.includes(r.itemId));
    if (req.preferredStaffId) {
      const pref = staffs.filter((s) => s.id === req.preferredStaffId);
      if (pref.length) staffs = pref;
    }
    const freeStaff = staffs
      .filter((s) => !overlaps(busy.staff.get(s.id), t, end) && !overlaps(mine.staff.get(s.id), t, end))
      .sort((a, b) => {
        // ưu tiên người đang làm cho chính khách này (ít đổi người), rồi người khít lịch nhất
        const sameA = segs.some((x) => x.staffId === a.id) ? -1 : 0;
        const sameB = segs.some((x) => x.staffId === b.id) ? -1 : 0;
        return sameA - sameB || gapBefore(busy.staff.get(a.id), t, open) - gapBefore(busy.staff.get(b.id), t, open);
      });
    const freeRes = cfg.resources
      .filter((x) => x.type === r.resourceType)
      .filter((x) => !overlaps(busy.res.get(x.id), t, end + cfg.cleanupMin) && !overlaps(mine.res.get(x.id), t, end + cfg.cleanupMin))
      .sort((a, b) => gapBefore(busy.res.get(a.id), t, open) - gapBefore(busy.res.get(b.id), t, open));

    for (const s of freeStaff) {
      for (const x of freeRes) {
        segs.push({ itemId: r.itemId, name: req.names[r.itemId] ?? r.itemId, start: t, end, staffId: s.id, resourceId: x.id });
        add(mine.staff, s.id, { start: t, end, orderId: '' });
        // chặng sau của cùng khách có thể dùng lại giường này mà không cần chờ dọn
        add(mine.res, x.id, { start: t, end, orderId: '' });
        if (go(i + 1, end)) return true;
        segs.pop();
        pop(mine.staff, s.id);
        pop(mine.res, x.id);
      }
    }
    return false;
  };

  return go(0, req.start) ? { date: req.date, segments: [...segs] } : null;
}

export type SlotState = 'free' | 'few' | 'full';

export interface SlotInfo {
  time: number;
  state: SlotState;
  plan: SpaBookingData | null;
}

/** Tất cả khung giờ trong ngày kèm trạng thái còn trống / sắp kín / kín. */
export function listSlots(cfg: SpaModuleConfig, existing: DemoOrder[], req: Omit<PlanRequest, 'start'>, now?: number): SlotInfo[] {
  const open = toMin(cfg.openTime);
  const close = toMin(cfg.closeTime);
  const out: SlotInfo[] = [];
  const firstRule = cfg.services.find((s) => s.itemId === req.itemIds[0]);
  for (let t = open; t < close; t += cfg.slotStepMin) {
    if (now !== undefined && t <= now) {
      out.push({ time: t, state: 'full', plan: null });
      continue;
    }
    const plan = planBooking(cfg, existing, { ...req, start: t });
    let state: SlotState = plan ? 'free' : 'full';
    if (plan && firstRule) {
      // còn đúng 1 cách xếp chặng đầu → "sắp kín"
      const taken = new Set(
        existing
          .flatMap((o) => o.spa!.segments.map((s, i, all) => ({ ...s, be: blockEnd(all, i, cfg.cleanupMin) })))
          .filter((s) => t < s.be && s.start < t + firstRule.durationMin)
          .map((s) => s.resourceId),
      );
      const freeBeds = cfg.resources.filter((x) => x.type === firstRule.resourceType && !taken.has(x.id)).length;
      if (freeBeds <= 1) state = 'few';
    }
    out.push({ time: t, state, plan });
  }
  return out;
}

/** Tìm các lịch bị trùng nhân viên hoặc giường (vd hai người đặt cùng lúc ở hai máy). */
export function findConflicts(cfg: SpaModuleConfig, orders: DemoOrder[]): Set<string> {
  const bad = new Set<string>();
  const segs = orders.flatMap((o) => o.spa!.segments.map((s, i, all) => ({ ...s, orderId: o.id, be: blockEnd(all, i, cfg.cleanupMin) })));
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      if (a.orderId === b.orderId) continue;
      const staffClash = a.staffId === b.staffId && a.staffId !== '__none' && a.start < b.end && b.start < a.end;
      const resClash = a.resourceId === b.resourceId && a.resourceId !== '__none' && a.start < b.be && b.start < a.be;
      if (staffClash || resClash) {
        bad.add(a.orderId);
        bad.add(b.orderId);
      }
    }
  }
  return bad;
}

/** Gợi ý các giờ trống gần giờ cũ nhất để đổi lịch. */
export function suggestTimes(cfg: SpaModuleConfig, orders: DemoOrder[], order: DemoOrder, date: string, limit = 6): SpaBookingData[] {
  const others = activeSpaOrders(orders, date, order.id);
  const segs = order.spa!.segments;
  const names = Object.fromEntries(segs.map((s) => [s.itemId, s.name]));
  const oldStart = segs[0].start;
  const open = toMin(cfg.openTime);
  const close = toMin(cfg.closeTime);
  const found: SpaBookingData[] = [];
  for (let t = open; t < close; t += cfg.slotStepMin) {
    const p = planBooking(cfg, others, { date, start: t, itemIds: segs.map((s) => s.itemId), names });
    if (p) found.push(p);
  }
  return found
    .sort((a, b) => Math.abs(a.segments[0].start - oldStart) - Math.abs(b.segments[0].start - oldStart))
    .slice(0, limit)
    .sort((a, b) => a.segments[0].start - b.segments[0].start);
}

export const spaDetails = (cfg: SpaModuleConfig, spa: SpaBookingData): Record<string, string> => {
  const name = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? id;
  return {
    'Ngày': spa.date,
    'Giờ': `${toHhmm(spa.segments[0].start)} – ${toHhmm(spa.segments[spa.segments.length - 1].end)}`,
    'Xếp lịch': spa.segments.map((s) => `${s.name}: ${name(cfg.staff, s.staffId)} @ ${name(cfg.resources, s.resourceId)}`).join(' → '),
  };
};
