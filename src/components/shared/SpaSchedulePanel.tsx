import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CalendarClock, Check, MessageCircle, Phone, RefreshCw, UserRound, X } from 'lucide-react';
import type { SiteConfig } from '../../types/site-config';
import { todayIso, updateOrderStatus, updateSpaBooking, type DemoOrder, type OrderStatus, type SpaBookingData } from '../../utils/storage';
import { activeSpaOrders, findConflicts, spaDetails, suggestTimes, toHhmm, toMin } from '../../utils/spa-schedule';
import { copyText } from '../../utils/zalo';

const BLOCK: Record<OrderStatus, string> = {
  'Mới': 'bg-amber-200 text-amber-900 ring-amber-400',
  'Đã xác nhận': 'bg-sky-200 text-sky-900 ring-sky-400',
  'Hoàn tất': 'bg-green-200 text-green-900 ring-green-400',
  'Đã hủy': 'bg-neutral-200 text-neutral-500 ring-neutral-300',
};

type View = 'list' | 'resource' | 'staff';

export interface SpaActions {
  setStatus: (id: string, status: OrderStatus) => void | Promise<void>;
  reschedule: (order: DemoOrder, plan: SpaBookingData, details: Record<string, string>) => void | Promise<void>;
}

const localActions: SpaActions = {
  setStatus: updateOrderStatus,
  reschedule: (o, plan, details) => updateSpaBooking(o.id, plan, details),
};

interface Props {
  site: SiteConfig;
  orders: DemoOrder[];
  /** Ngày do bên ngoài điều khiển (chế độ máy chủ cần tải lại theo ngày). */
  date?: string;
  onDateChange?: (d: string) => void;
  actions?: SpaActions;
  toolbar?: ReactNode;
  /** mở chi tiết lịch (đổi nhân viên/giường, hồ sơ khách) */
  onOpen?: (o: DemoOrder) => void;
  hideDatePicker?: boolean;
}

export default function SpaSchedulePanel({ site, orders, date: dateProp, onDateChange, actions = localActions, toolbar, onOpen, hideDatePicker }: Props) {
  const cfg = site.moduleConfig.spa!;
  const [dateState, setDateState] = useState(todayIso());
  const date = dateProp ?? dateState;
  const setDate = onDateChange ?? setDateState;
  const [view, setView] = useState<View>(() => (window.innerWidth < 640 ? 'list' : 'resource'));
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const open = toMin(cfg.openTime);
  const close = toMin(cfg.closeTime);
  const span = close - open;
  const pct = (m: number) => `${((m - open) / span) * 100}%`;

  const dayOrders = useMemo(() => activeSpaOrders(orders, date), [orders, date]);
  const conflicts = useMemo(() => findConflicts(cfg, dayOrders), [cfg, dayOrders]);
  const bookings = dayOrders.filter((o) => o.kind !== 'block');
  const pending = bookings.filter((o) => o.status === 'Mới' || conflicts.has(o.id)).sort((a, b) => a.spa!.segments[0].start - b.spa!.segments[0].start);
  const name = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? id;

  // tỷ lệ giường đang dùng trong ngày
  const usedMin = bookings.flatMap((o) => o.spa!.segments).reduce((s, g) => s + g.end - g.start, 0);
  const usage = Math.round((usedMin / (span * cfg.resources.length)) * 100);

  const rows = view === 'resource'
    ? cfg.resources.map((r) => ({ id: r.id, label: r.name, sub: name(cfg.resourceTypes, r.type) }))
    : cfg.staff.map((s) => ({ id: s.id, label: s.name, sub: `${s.skills.length} dịch vụ` }));

  const hours: number[] = [];
  for (let h = Math.ceil(open / 60) * 60; h <= close; h += 60) hours.push(h);

  const reschedule = async (o: DemoOrder, plan: SpaBookingData) => {
    await actions.reschedule(o, plan, spaDetails(cfg, plan));
    setMoving(null);
  };

  const zaloMsg = async (o: DemoOrder, ok: boolean) => {
    const segs = o.spa!.segments;
    const text = ok
      ? `${site.brand.name} xác nhận lịch của ${o.customerName}: ${segs.map((s) => s.name).join(' + ')} lúc ${toHhmm(segs[0].start)} ngày ${o.spa!.date}. Hẹn gặp bạn!`
      : `${site.brand.name} xin lỗi ${o.customerName}, khung giờ bạn chọn đã kín. Bạn có thể đổi sang giờ khác giúp spa được không ạ?`;
    if (await copyText(text)) {
      setCopied(o.id);
      window.setTimeout(() => setCopied(null), 2000);
    }
  };

  return (
    <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold"><CalendarClock className="size-5" /> Lịch spa – {site.brand.name}</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {toolbar}
          {!hideDatePicker && <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border px-2 py-1.5 text-sm" />}
          <div className="flex rounded-lg bg-neutral-100 p-0.5 text-sm">
            {(['list', 'resource', 'staff'] as View[]).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`rounded-md px-3 py-1 ${view === v ? 'bg-white font-medium shadow' : 'text-neutral-600'}`}>
                {v === 'list' ? 'Danh sách' : v === 'resource' ? 'Theo giường' : 'Theo nhân viên'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Lịch trong ngày" value={bookings.length} />
        <Stat label="Chờ phản hồi" value={bookings.filter((o) => o.status === 'Mới').length} tone="amber" />
        <Stat label="Bị trùng" value={conflicts.size} tone={conflicts.size ? 'red' : undefined} />
        <Stat label="Giường đã dùng" value={`${usage}%`} />
      </div>

      {view === 'list' ? (
        <ul className="mt-4 divide-y rounded-xl ring-1 ring-black/5">
          {!dayOrders.length && <li className="p-6 text-center text-sm text-neutral-500">Ngày này chưa có lịch nào.</li>}
          {[...dayOrders].sort((a, b) => a.spa!.segments[0].start - b.spa!.segments[0].start).map((o) => {
            const segs = o.spa!.segments;
            const bad = conflicts.has(o.id);
            const isBlock = o.kind === 'block';
            return (
              <li key={o.id}>
                <button onClick={() => onOpen?.(o)} className={`flex w-full gap-3 px-3 py-2.5 text-left ${bad ? 'bg-red-50' : ''}`}>
                  <span className="w-14 shrink-0 font-bold tabular-nums">{toHhmm(segs[0].start)}<span className="block text-xs font-normal text-neutral-500">{toHhmm(segs.at(-1)!.end)}</span></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{bad && '⚠ '}{isBlock ? '🔒 ' : ''}{o.customerName}</span>
                    <span className="block truncate text-xs text-neutral-500">
                      {isBlock
                        ? segs.map((s) => (s.staffId !== '__none' ? name(cfg.staff, s.staffId) : name(cfg.resources, s.resourceId))).join(', ')
                        : segs.map((s) => `${s.name} – ${name(cfg.staff, s.staffId)}, ${name(cfg.resources, s.resourceId)}`).join(' → ')}
                    </span>
                  </span>
                  {!isBlock && <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${bad ? 'bg-red-200 text-red-900 ring-red-400' : BLOCK[o.status]}`}>{bad ? 'Trùng' : o.status}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (<>
      {/* Bảng thời gian */}
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="relative ml-32 h-5 text-[11px] text-neutral-500">
            {hours.map((h) => <span key={h} className="absolute -translate-x-1/2" style={{ left: pct(h) }}>{toHhmm(h)}</span>)}
          </div>
          {rows.map((r) => {
            const blocks = dayOrders.flatMap((o) =>
              o.spa!.segments.filter((s) => (view === 'resource' ? s.resourceId : s.staffId) === r.id).map((s, i) => ({ o, s, i })),
            );
            return (
              <div key={r.id} className="flex items-stretch border-t">
                <div className="w-32 shrink-0 py-2 pr-2">
                  <p className="text-sm font-medium leading-tight">{r.label}</p>
                  <p className="text-[11px] text-neutral-500">{r.sub}</p>
                </div>
                <div className="relative h-14 flex-1">
                  {hours.map((h) => <span key={h} className="absolute inset-y-0 w-px bg-neutral-200" style={{ left: pct(h) }} />)}
                  {blocks.map(({ o, s, i }) => {
                    const bad = conflicts.has(o.id);
                    return (
                      <button
                        key={`${o.id}-${i}`}
                        onClick={() => (onOpen ? onOpen(o) : setSelected(selected === o.id ? null : o.id))}
                        title={`${o.customerName} · ${s.name} · ${toHhmm(s.start)}–${toHhmm(s.end)}`}
                        className={`absolute inset-y-1 overflow-hidden rounded-md px-1.5 text-left text-[11px] leading-tight ring-1 ${bad ? 'bg-red-200 text-red-900 ring-2 ring-red-500' : o.kind === 'block' ? 'bg-[repeating-linear-gradient(45deg,#e5e5e5,#e5e5e5_6px,#d4d4d4_6px,#d4d4d4_12px)] text-neutral-700 ring-neutral-400' : BLOCK[o.status]} ${selected === o.id ? 'outline-2 outline-offset-1 outline-neutral-900' : ''}`}
                        style={{ left: pct(s.start), width: `calc(${((s.end - s.start) / span) * 100}% - 2px)` }}
                      >
                        <span className="block truncate font-semibold">{bad && '⚠ '}{o.customerName}</span>
                        <span className="block truncate">{o.kind === 'block' ? '🔒 Khoá' : `${s.name} · ${name(view === 'resource' ? cfg.staff : cfg.resources, view === 'resource' ? s.staffId : s.resourceId)}`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Ô trống = còn rảnh. Màu: <b className="text-amber-700">vàng</b> chờ phản hồi, <b className="text-sky-700">xanh dương</b> đã xác nhận, <b className="text-green-700">xanh lá</b> hoàn tất, <b className="text-red-700">đỏ</b> bị trùng. Sau mỗi lượt giường được giữ thêm {cfg.cleanupMin} phút để dọn.
      </p>
      </>)}

      {/* Danh sách cần phản hồi */}
      <h3 className="mt-5 text-sm font-bold">Cần phản hồi ({pending.length})</h3>
      {!pending.length ? (
        <p className="mt-2 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-500">Không có lịch nào đang chờ trong ngày này.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {pending.map((o) => {
            const segs = o.spa!.segments;
            const bad = conflicts.has(o.id);
            const options = moving === o.id ? suggestTimes(cfg, orders, o, date) : [];
            return (
              <li key={o.id} className={`rounded-xl border p-3 ${bad ? 'border-red-300 bg-red-50' : selected === o.id ? 'border-neutral-900' : 'border-amber-200 bg-amber-50/50'}`}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {bad && <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white"><AlertTriangle className="size-3" />Trùng lịch</span>}
                  <span className="font-semibold">{toHhmm(segs[0].start)}–{toHhmm(segs.at(-1)!.end)}</span>
                  <span>{o.customerName}</span>
                  <span className="text-neutral-500">{o.phone}</span>
                  <span className="text-neutral-600">· {segs.map((s) => `${s.name} (${name(cfg.staff, s.staffId)}, ${name(cfg.resources, s.resourceId)})`).join(' → ')}</span>
                </div>
                {o.note && <p className="mt-1 text-xs text-neutral-500">Ghi chú: {o.note}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {!bad && o.status === 'Mới' && (
                    <Btn onClick={() => actions.setStatus(o.id, 'Đã xác nhận')} className="bg-sky-600 text-white hover:bg-sky-700"><Check className="size-3.5" />Xác nhận</Btn>
                  )}
                  {onOpen && <Btn onClick={() => onOpen(o)} className="bg-white ring-1 ring-neutral-300 hover:bg-neutral-50"><UserRound className="size-3.5" />Chi tiết</Btn>}
                  <Btn onClick={() => setMoving(moving === o.id ? null : o.id)} className="bg-white ring-1 ring-neutral-300 hover:bg-neutral-50"><RefreshCw className="size-3.5" />Đổi giờ</Btn>
                  <Btn onClick={() => { if (window.confirm(`Từ chối lịch của ${o.customerName}?`)) void actions.setStatus(o.id, 'Đã hủy'); }} className="bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50"><X className="size-3.5" />Từ chối</Btn>
                  {o.phone && <a href={`tel:${o.phone.replace(/\D/g, '')}`} className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium ring-1 ring-neutral-300 hover:bg-neutral-50"><Phone className="size-3.5" />Gọi</a>}
                  <Btn onClick={() => zaloMsg(o, !bad)} className="bg-white ring-1 ring-neutral-300 hover:bg-neutral-50">
                    <MessageCircle className="size-3.5" />{copied === o.id ? 'Đã chép tin nhắn' : 'Chép tin Zalo'}
                  </Btn>
                </div>
                {moving === o.id && (
                  <div className="mt-2">
                    <p className="text-xs text-neutral-600">Giờ trống gần nhất (bấm để chuyển):</p>
                    {!options.length ? (
                      <p className="mt-1 text-xs text-red-600">Ngày này đã kín. Hãy gọi khách để hẹn sang ngày khác.</p>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {options.map((p) => (
                          <button key={p.segments[0].start} onClick={() => reschedule(o, p)} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
                            {toHhmm(p.segments[0].start)} · {p.segments.map((s) => name(cfg.staff, s.staffId)).join(', ')}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: 'amber' | 'red' }) {
  const c = tone === 'red' ? 'text-red-600' : tone === 'amber' ? 'text-amber-600' : '';
  return (
    <div className="rounded-xl bg-neutral-50 p-2.5">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className={`text-xl font-bold ${c}`}>{value}</p>
    </div>
  );
}

function Btn({ onClick, className, children }: { onClick: () => void; className: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${className}`}>
      {children}
    </button>
  );
}
