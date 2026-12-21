import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, ClipboardList, Trash2 } from 'lucide-react';
import { INDUSTRY_LABELS, type IndustryId, type SiteConfig } from '../../types/site-config';
import {
  clearDemoData,
  loadOrders,
  nextStatus,
  ORDER_KIND_LABELS,
  ORDER_STATUSES,
  subscribeOrders,
  updateOrderStatus,
  type DemoOrder,
  type OrderStatus,
} from '../../utils/storage';
import { formatVnd, variantText } from '../../utils/zalo';
import SpaSchedulePanel from './SpaSchedulePanel';

const STATUS_STYLE: Record<OrderStatus, string> = {
  'Mới': 'bg-amber-100 text-amber-800 ring-amber-300',
  'Đã xác nhận': 'bg-sky-100 text-sky-800 ring-sky-300',
  'Hoàn tất': 'bg-green-100 text-green-800 ring-green-300',
  'Đã hủy': 'bg-neutral-100 text-neutral-500 ring-neutral-300',
};

export default function AdminDemoView({ sites }: { sites: SiteConfig[] }) {
  const [orders, setOrders] = useState<DemoOrder[]>(loadOrders);
  const [filter, setFilter] = useState<IndustryId | 'all'>('all');
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(
    () =>
      subscribeOrders(() => {
        const next = loadOrders();
        setOrders((prev) => {
          if (next.length > prev.length) setFlash(next[0].id);
          return next;
        });
      }),
    [],
  );

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 2500);
    return () => window.clearTimeout(t);
  }, [flash]);

  const shown = useMemo(() => (filter === 'all' ? orders : orders.filter((o) => o.industry === filter)), [orders, filter]);
  const counts = ORDER_STATUSES.map((s) => ({ s, n: shown.filter((o) => o.status === s).length }));
  const revenue = shown.filter((o) => o.status !== 'Đã hủy').reduce((sum, o) => sum + o.total, 0);
  const spaSites = sites.filter((s) => s.moduleConfig.spa && (filter === 'all' || filter === s.industry));

  const clearAll = () => {
    if (window.confirm('Xóa sạch toàn bộ đơn hàng, lịch hẹn và giỏ hàng demo trên trình duyệt này?')) clearDemoData();
  };

  return (
    <div>
      <div className="bg-red-600 px-4 py-3 text-center text-sm font-extrabold tracking-wide text-white sm:text-base">
        MÀN HÌNH DEMO PRESALE - DỮ LIỆU LƯU TẠM TRÊN TRÌNH DUYỆT
      </div>
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-wrap items-center gap-3">
          <a href="#/" className="flex items-center gap-1 rounded-lg border bg-white px-3 py-2 text-sm hover:bg-neutral-50">
            <ArrowLeft className="size-4" /> Về website
          </a>
          <h1 className="flex items-center gap-2 text-xl font-bold"><ClipboardList className="size-5" /> Đơn hàng & lịch hẹn</h1>
          <div className="ml-auto flex gap-2">
            <select value={filter} onChange={(e) => setFilter(e.target.value as IndustryId | 'all')} className="rounded-lg border bg-white px-2 py-2 text-sm">
              <option value="all">Tất cả ngành</option>
              {sites.map((s) => (
                <option key={s.industry} value={s.industry}>{INDUSTRY_LABELS[s.industry]}</option>
              ))}
            </select>
            <button onClick={clearAll} className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-100">
              <Trash2 className="size-4" /> Xóa sạch dữ liệu demo
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {counts.map(({ s, n }) => (
            <div key={s} className="rounded-xl bg-white p-3 ring-1 ring-black/5">
              <p className="text-xs text-neutral-500">{s}</p>
              <p className="text-2xl font-bold">{n}</p>
            </div>
          ))}
          <div className="rounded-xl bg-white p-3 ring-1 ring-black/5">
            <p className="text-xs text-neutral-500">Tổng giá trị (demo)</p>
            <p className="text-lg font-bold">{formatVnd(revenue)}</p>
          </div>
        </div>

        {spaSites.map((s) => <SpaSchedulePanel key={s.industry} site={s} orders={orders.filter((o) => o.industry === s.industry)} />)}

        {!shown.length ? (
          <div className="mt-8 rounded-2xl border-2 border-dashed bg-white p-10 text-center text-neutral-500">
            Chưa có đơn nào. Mở website trên một tab khác, đặt thử – đơn sẽ hiện ở đây ngay lập tức.
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {shown.map((o) => (
              <li key={o.id} className={`rounded-2xl bg-white p-4 ring-1 ring-black/5 transition ${flash === o.id ? 'animate-pulse ring-2 ring-amber-400' : ''}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">{o.id}</span>
                  <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs">{ORDER_KIND_LABELS[o.kind]}</span>
                  <span className="text-xs text-neutral-500">{o.shopName} · {new Date(o.createdAt).toLocaleString('vi-VN')}</span>
                  <button
                    onClick={() => updateOrderStatus(o.id, nextStatus(o.status))}
                    disabled={o.status === 'Hoàn tất' || o.status === 'Đã hủy'}
                    title="Bấm để chuyển trạng thái tiếp theo"
                    className={`ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${STATUS_STYLE[o.status]}`}
                  >
                    {o.status}
                    {o.status !== 'Hoàn tất' && o.status !== 'Đã hủy' && <><ChevronRight className="size-3" /> {nextStatus(o.status)}</>}
                  </button>
                </div>
                <p className="mt-2 text-sm">
                  <span className="font-medium">{o.customerName}</span>
                  {o.phone && <span className="text-neutral-500"> · {o.phone}</span>}
                </p>
                {o.lines.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm text-neutral-700">
                    {o.lines.map((l) => (
                      <li key={l.key}>
                        • {l.name} ×{l.qty}
                        {(Object.keys(l.variant).length > 0 || l.note) && <span className="text-neutral-500"> ({[variantText(l.variant), l.note].filter(Boolean).join(' | ')})</span>}
                        <span className="float-right">{formatVnd(l.price * l.qty)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {Object.keys(o.details).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(o.details).map(([k, v]) => (
                      <span key={k} className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs"><b>{k}:</b> {v}</span>
                    ))}
                  </div>
                )}
                {o.note && <p className="mt-2 text-xs text-neutral-500">Ghi chú: {o.note}</p>}
                {o.total > 0 && <p className="mt-2 text-right font-bold">{formatVnd(o.total)}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
