import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Ban, BellRing, CalendarDays, Settings, ChevronLeft, ChevronRight, ExternalLink, History, Lock, LogOut, Plus, Search, UserRound, Users, X } from 'lucide-react';
import type { SiteConfig } from '../../types/site-config';
import { allItems } from '../../utils/shop-context';
import { normPhone, PRESSURES, todayIso, type CartLine, type DemoOrder, type Pressure, type SpaBookingData, type SpaCustomer } from '../../utils/storage';
import { findConflicts, listSlots, planBooking, spaDetails, toHhmm } from '../../utils/spa-schedule';
import { apiErrorText, getSpaApi, type CustomerInfo, type Me, type SpaApi } from '../../utils/spa-api';
import { parseVoice } from '../../utils/spa-voice';
import { formatVnd } from '../../utils/zalo';
import SpaSchedulePanel, { type SpaActions } from './SpaSchedulePanel';
import VoiceInput from './VoiceInput';
import PushToggle from './PushToggle';
import SpaSettingsEditor from './SpaSettingsEditor';

const input = 'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base outline-none focus:border-[var(--primary)]';
const shift = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const viDate = (iso: string) => iso.split('-').reverse().join('/');

/** Màn hình cho người ở tiệm: xem lịch, sắp xếp nhân viên/giường, thêm lịch, hồ sơ khách. */
export default function SpaStaffScreen({ site, baseSite }: { site: SiteConfig; baseSite: SiteConfig }) {
  const [api, setApi] = useState<SpaApi | null>(null);
  const [logged, setLogged] = useState(false);
  useEffect(() => {
    void getSpaApi().then((a) => {
      setApi(a);
      setLogged(a.isLoggedIn());
    });
  }, []);

  const logout = useCallback(() => {
    api?.logout();
    setLogged(false);
  }, [api]);

  if (!api) return <p className="p-10 text-center text-neutral-500">Đang kết nối…</p>;
  if (api.needsLogin && !logged) return <Login api={api} site={site} onDone={() => setLogged(true)} />;
  return <Board api={api} site={site} baseSite={baseSite} onLogout={logout} />;
}

const LAST_ACCOUNT = 'spa-staff:account';

function Login({ api, site, onDone }: { api: SpaApi; site: SiteConfig; onDone: () => void }) {
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [names, setNames] = useState<{ id: string; name: string }[]>([]);
  const [account, setAccount] = useState(() => localStorage.getItem(LAST_ACCOUNT) ?? '');
  useEffect(() => {
    if (api.mode !== 'server') return;
    void api.loginNames().then(
      (list) => {
        setNames(list);
        setAccount((a) => (list.some((x) => x.id === a) ? a : list.length === 1 ? list[0].id : ''));
      },
      (e) => setErr(apiErrorText(e)),
    );
  }, [api]);
  const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (api.mode === 'server' && !account) return setErr('Chọn tên của bạn trước.');
    try {
      await api.login(pin, api.mode === 'server' ? account : email);
      if (api.mode === 'server') localStorage.setItem(LAST_ACCOUNT, account);
      onDone();
    } catch (x) {
      setPin('');
      setErr(apiErrorText(x));
    }
  };
  return (
    <form onSubmit={submit} className="mx-auto mt-16 max-w-xs space-y-3 rounded-2xl bg-white p-6 ring-1 ring-black/5">
      <h1 className="flex items-center gap-2 text-lg font-bold"><Lock className="size-5" />{site.brand.name}</h1>
      {names.length > 1 && (
        <div>
          <p className="mb-1.5 text-sm text-neutral-600">Bạn là ai?</p>
          <div className="flex flex-wrap gap-1.5">
            {names.map((n) => (
              <button key={n.id} type="button" onClick={() => { setAccount(n.id); setErr(''); }} aria-pressed={account === n.id}
                className={`rounded-full border-2 px-3 py-1.5 text-sm ${account === n.id ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200'}`}>{n.name}</button>
            ))}
          </div>
        </div>
      )}
      {api.mode === 'supabase' && <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />}
      <input
        type="password"
        inputMode={api.mode === 'server' ? 'numeric' : undefined}
        autoComplete="current-password"
        placeholder={api.mode === 'server' ? 'Mã PIN' : 'Mật khẩu'}
        value={pin}
        onChange={(e) => setPin(e.target.value)}
        className={`${input} text-center text-2xl tracking-[0.4em]`}
        autoFocus
      />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="w-full rounded-lg bg-[var(--primary)] py-3 font-semibold text-white">Vào màn hình spa</button>
    </form>
  );
}

type Tab = 'schedule' | 'customers' | 'settings';

function Board({ api, site, baseSite, onLogout }: { api: SpaApi; site: SiteConfig; baseSite: SiteConfig; onLogout: () => void }) {
  const cfg = site.moduleConfig.spa!;
  const [tab, setTab] = useState<Tab>('schedule');
  const [me, setMe] = useState<Me | null>(null);
  const isOwner = me?.role === 'owner';
  useEffect(() => {
    void api.me().then(setMe, (e) => e instanceof Error && e.message === 'unauthorized' && onLogout());
  }, [api, onLogout]);
  const [date, setDate] = useState(todayIso());
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [err, setErr] = useState('');
  const [newCount, setNewCount] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await api.day(date, site.industry);
      if (known.current) {
        const fresh = rows.filter((r) => !known.current!.has(r.id) && r.status === 'Mới').length;
        if (fresh) setNewCount((n) => n + fresh);
      }
      known.current = new Set(rows.map((r) => r.id));
      setOrders(rows);
      setErr('');
    } catch (e) {
      if (e instanceof Error && e.message === 'unauthorized') return onLogout();
      setErr(apiErrorText(e));
    }
  }, [api, date, site.industry, onLogout]);

  useEffect(() => {
    known.current = null;
    void load();
    return api.subscribe(() => void load(), 10_000);
  }, [api, load]);

  useEffect(() => {
    document.title = newCount ? `(${newCount}) Lịch mới – ${site.brand.name}` : `Lịch spa – ${site.brand.name}`;
  }, [newCount, site.brand.name]);

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
      setErr('');
    } catch (e) {
      setErr(apiErrorText(e));
    }
    await load();
  };

  const actions: SpaActions = {
    setStatus: (id, s) => run(() => api.setStatus(id, s)),
    reschedule: (o, plan, details) => run(() => api.reschedule(o.id, plan, details, cfg.cleanupMin)),
  };

  const opened = orders.find((o) => o.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-3 pb-40 pt-3 sm:px-4" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-bold">{site.brand.name}</h1>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${api.mode === 'demo' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
          {api.mode === 'demo' ? 'Demo – lưu trên trình duyệt' : api.mode === 'server' ? (me ? (me.role === 'owner' ? `${me.name} · toàn quyền` : `${me.name} · nhân viên`) : '…') : 'Online'}
        </span>
        <div className="ml-auto flex gap-1.5">
          <a href="#/" className="flex items-center gap-1 rounded-lg border bg-white px-2.5 py-1.5 text-sm"><ExternalLink className="size-4" />Web khách</a>
          {api.needsLogin && <button onClick={onLogout} className="flex items-center gap-1 rounded-lg border bg-white px-2.5 py-1.5 text-sm"><LogOut className="size-4" />Thoát</button>}
        </div>
      </header>

      {/* Thanh tab cố định ở đáy như app */}
      {isOwner && <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-white/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {([['schedule', 'Lịch hẹn', <CalendarDays key="i" className="size-6" />], ['customers', 'Khách hàng', <Users key="i" className="size-6" />], ['settings', 'Cài đặt', <Settings key="i" className="size-6" />]] as [Tab, string, ReactNode][]).map(([t, label, icon]) => (
          <button key={t} onClick={() => { setTab(t); window.scrollTo({ top: 0 }); }} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${tab === t ? 'text-[var(--primary)]' : 'text-neutral-500'}`}>
            {icon}{label}
            {t === 'schedule' && newCount > 0 && <span className="absolute -mt-1 ml-8 grid size-5 place-items-center rounded-full bg-red-500 text-[11px] text-white">{newCount}</span>}
          </button>
        ))}
      </nav>}

      {api.mode === 'server' && tab === 'schedule' && <PushToggle />}
      {err && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      {tab === 'schedule' ? (
        <>
          {newCount > 0 && (
            <button onClick={() => setNewCount(0)} className="mt-3 flex w-full animate-pulse items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-amber-950">
              <BellRing className="size-5" /> Có {newCount} lịch mới – bấm để tắt
            </button>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button onClick={() => setDate(shift(date, -1))} className="rounded-lg border bg-white p-2" aria-label="Hôm trước"><ChevronLeft className="size-5" /></button>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="rounded-lg border bg-white px-2 py-1.5" />
            <button onClick={() => setDate(shift(date, 1))} className="rounded-lg border bg-white p-2" aria-label="Hôm sau"><ChevronRight className="size-5" /></button>
            {date !== todayIso() && <button onClick={() => setDate(todayIso())} className="text-sm text-[var(--primary)] underline">Hôm nay</button>}
          </div>
          <SpaSchedulePanel
            site={site}
            orders={orders}
            date={date}
            onDateChange={setDate}
            actions={actions}
            onOpen={(o) => setOpenId(o.id)}
            hideDatePicker
          />
        </>
      ) : tab === 'customers' ? (
        <CustomersTab api={api} onOpen={setPhoneOpen} />
      ) : (
        <SpaSettingsEditor api={api} site={site} baseSite={baseSite} />
      )}

      {tab !== 'settings' && <button
        onClick={() => setAdding(true)}
        style={{ bottom: `calc(${isOwner ? 4.5 : 1.25}rem + env(safe-area-inset-bottom))` }}
        className="fixed right-4 z-30 flex items-center gap-2 rounded-full bg-[var(--primary)] px-5 py-4 text-base font-bold text-white shadow-xl"
      >
        <Plus className="size-6" /> Thêm lịch
      </button>}

      {adding && (
        <Sheet title="Thêm lịch" onClose={() => setAdding(false)}>
          <AddSheet api={api} site={site} date={date} onDone={(d) => { setAdding(false); setDate(d); setTab('schedule'); void load(); }} />
        </Sheet>
      )}
      {opened && (
        <Sheet title={`Lịch ${opened.id}`} onClose={() => setOpenId(null)}>
          <BookingDetail api={api} site={site} order={opened} dayOrders={orders} onChanged={load} onRun={run} />
        </Sheet>
      )}
      {phoneOpen && (
        <Sheet title="Hồ sơ khách" onClose={() => setPhoneOpen(null)}>
          <CustomerCard api={api} site={site} phone={phoneOpen} />
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-neutral-50 p-4 sm:max-w-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="ml-auto rounded-full p-1.5 hover:bg-neutral-200" aria-label="Đóng"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------------- Chi tiết lịch: đổi nhân viên / giường ----------------
function BookingDetail({ api, site, order, dayOrders, onChanged, onRun }: {
  api: SpaApi;
  site: SiteConfig;
  order: DemoOrder;
  dayOrders: DemoOrder[];
  onChanged: () => void;
  onRun: (fn: () => Promise<void>) => Promise<void>;
}) {
  const cfg = site.moduleConfig.spa!;
  const segs = order.spa!.segments;
  if (order.kind === 'block') {
    const who = segs.map((s) => (s.staffId !== '__none' ? cfg.staff.find((x) => x.id === s.staffId)?.name : cfg.resources.find((x) => x.id === s.resourceId)?.name) ?? '?').join(', ');
    return (
      <div className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-black/5">
        <p className="text-lg font-semibold">🔒 {order.customerName}</p>
        <p className="text-sm text-neutral-600">{who} · {viDate(order.spa!.date)} · {toHhmm(segs[0].start)}–{toHhmm(segs.at(-1)!.end)}</p>
        <button onClick={() => void onRun(() => api.setStatus(order.id, 'Đã hủy'))} className="rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-white">Bỏ khoá (mở lại nhận lịch)</button>
        <ActivityLog order={order} />
      </div>
    );
  }
  const others = dayOrders.filter((o) => o.id !== order.id && o.status !== 'Đã hủy');
  const fits = (plan: SpaBookingData) => !findConflicts(cfg, [...others, { ...order, id: '__x', spa: plan }]).has('__x');

  const change = (i: number, key: 'staffId' | 'resourceId', value: string) => {
    const plan: SpaBookingData = { ...order.spa!, segments: segs.map((s, j) => (j === i ? { ...s, [key]: value } : s)) };
    void onRun(() => api.reschedule(order.id, plan, spaDetails(cfg, plan), cfg.cleanupMin));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-white p-3 ring-1 ring-black/5">
        <p className="text-sm text-neutral-500">{viDate(order.spa!.date)} · {toHhmm(segs[0].start)}–{toHhmm(segs.at(-1)!.end)} · <b>{order.status}</b></p>
        {order.note && <p className="mt-1 text-sm">Ghi chú lần này: {order.note}</p>}
        <p className="mt-1 text-sm font-semibold">{formatVnd(order.total)}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(['Đã xác nhận', 'Hoàn tất', 'Đã hủy'] as const).filter((s) => s !== order.status).map((s) => (
            <button
              key={s}
              onClick={() => (s !== 'Đã hủy' || window.confirm('Hủy lịch này?')) && void onRun(() => api.setStatus(order.id, s))}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${s === 'Hoàn tất' ? 'bg-green-600 text-white' : s === 'Đã hủy' ? 'bg-white text-red-700 ring-1 ring-red-200' : 'bg-sky-600 text-white'}`}
            >
              {s === 'Đã xác nhận' ? 'Xác nhận' : s === 'Hoàn tất' ? 'Đã làm xong' : 'Hủy lịch'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-bold">Sắp xếp nhân viên & giường</p>
        {segs.map((s, i) => {
          const staffOpts = cfg.staff.filter((st) => st.skills.includes(s.itemId));
          const resType = cfg.services.find((r) => r.itemId === s.itemId)?.resourceType;
          const resOpts = cfg.resources.filter((r) => r.type === resType);
          const ok = (key: 'staffId' | 'resourceId', v: string) => fits({ ...order.spa!, segments: segs.map((x, j) => (j === i ? { ...x, [key]: v } : x)) });
          return (
            <div key={i} className="rounded-xl bg-white p-3 ring-1 ring-black/5">
              <p className="font-medium">{s.name} <span className="text-sm font-normal text-neutral-500">{toHhmm(s.start)}–{toHhmm(s.end)}</span></p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="text-xs text-neutral-500">Nhân viên
                  <select value={s.staffId} onChange={(e) => change(i, 'staffId', e.target.value)} className={input}>
                    {staffOpts.map((st) => <option key={st.id} value={st.id} disabled={st.id !== s.staffId && !ok('staffId', st.id)}>{st.name}{st.id !== s.staffId && !ok('staffId', st.id) ? ' (bận)' : ''}</option>)}
                  </select>
                </label>
                <label className="text-xs text-neutral-500">Giường / ghế
                  <select value={s.resourceId} onChange={(e) => change(i, 'resourceId', e.target.value)} className={input}>
                    {resOpts.map((r) => <option key={r.id} value={r.id} disabled={r.id !== s.resourceId && !ok('resourceId', r.id)}>{r.name}{r.id !== s.resourceId && !ok('resourceId', r.id) ? ' (bận)' : ''}</option>)}
                  </select>
                </label>
              </div>
            </div>
          );
        })}
      </div>
      <CustomerCard api={api} site={site} phone={order.phone} onSaved={onChanged} compact />
      <ActivityLog order={order} />
    </div>
  );
}

/** Ai đã đặt, xác nhận, đổi, hủy lịch này. */
function ActivityLog({ order }: { order: DemoOrder }) {
  if (!order.log?.length) return null;
  const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  return (
    <div className="rounded-xl bg-white p-3 text-sm ring-1 ring-black/5">
      <p className="mb-1 flex items-center gap-1 font-bold"><History className="size-4" />Ai đã làm gì</p>
      <ul className="space-y-0.5 text-neutral-600">
        {[...order.log].reverse().map((l, i) => <li key={i}>{when(l.at)} · <b>{l.by}</b>: {l.act}</li>)}
      </ul>
    </div>
  );
}

// ---------------- Hồ sơ khách theo SĐT ----------------
function CustomerCard({ api, site, phone, onSaved, compact }: { api: SpaApi; site: SiteConfig; phone: string; onSaved?: () => void; compact?: boolean }) {
  const cfg = site.moduleConfig.spa!;
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [form, setForm] = useState<{ name: string; pressure: Pressure; notes: string }>({ name: '', pressure: '', notes: '' });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    void api.customer(phone).then(
      (r) => {
        setInfo(r);
        setForm({ name: r.customer?.name ?? r.history[0]?.customerName ?? '', pressure: r.customer?.pressure ?? '', notes: r.customer?.notes ?? '' });
      },
      (e) => setMsg(apiErrorText(e)),
    );
  }, [api, phone]);

  const save = async () => {
    try {
      await api.saveCustomer({ phone, ...form });
      setMsg('Đã lưu');
      onSaved?.();
      window.setTimeout(() => setMsg(''), 1500);
    } catch (e) {
      setMsg(apiErrorText(e));
    }
  };

  if (!info) return <p className="text-sm text-neutral-500">{msg || 'Đang tải hồ sơ…'}</p>;
  const done = info.history.filter((h) => h.status !== 'Đã hủy');
  const spent = info.history.filter((h) => h.status === 'Hoàn tất').reduce((s, h) => s + h.total, 0);
  const staffName = (id: string) => cfg.staff.find((s) => s.id === id)?.name ?? id;

  return (
    <div className="space-y-3 rounded-xl bg-white p-3 ring-1 ring-black/5">
      <div className="flex items-center gap-2">
        <UserRound className="size-5 text-[var(--primary)]" />
        <p className="font-bold">{compact ? 'Khách hàng' : form.name || 'Khách mới'}</p>
        <a href={`tel:${phone}`} className="ml-auto rounded-lg bg-neutral-100 px-2 py-1 text-sm font-medium">{phone}</a>
      </div>
      <div className={`grid gap-2 text-center text-xs ${info.limited ? 'grid-cols-2' : 'grid-cols-3'}`}>
        <div className="rounded-lg bg-neutral-50 p-2"><p className="text-lg font-bold">{done.length}</p>lần đặt</div>
        <div className="rounded-lg bg-neutral-50 p-2"><p className="text-lg font-bold">{info.history.filter((h) => h.status === 'Hoàn tất').length}</p>đã làm</div>
        {!info.limited && <div className="rounded-lg bg-neutral-50 p-2"><p className="text-sm font-bold leading-7">{formatVnd(spent)}</p>đã chi</div>}
      </div>
      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Tên khách" className={input} />
      <div>
        <p className="mb-1 text-xs text-neutral-500">Lực massage ưa thích</p>
        <div className="flex gap-1.5">
          {PRESSURES.map((p) => (
            <button key={p} type="button" onClick={() => setForm({ ...form, pressure: form.pressure === p ? '' : p })} className={`flex-1 rounded-lg border-2 py-1.5 text-sm ${form.pressure === p ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200'}`}>{p}</button>
          ))}
        </div>
      </div>
      <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Nhu cầu, sở thích: da nhạy cảm, dị ứng tinh dầu, hay đau vai gáy, thích KTV Lan…" className={input} />
      <div className="flex items-center gap-2">
        <button onClick={save} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white">Lưu hồ sơ</button>
        {msg && <span className="text-sm text-neutral-500">{msg}</span>}
      </div>
      {info.history.length > 0 && (
        <div>
          <p className="mb-1 flex items-center gap-1 text-sm font-bold"><History className="size-4" />Các lần trước</p>
          <ul className="divide-y text-sm">
            {info.history.slice(0, 12).map((h) => (
              <li key={h.id} className={`py-1.5 ${h.status === 'Đã hủy' ? 'text-neutral-400 line-through' : ''}`}>
                <span className="font-medium">{viDate(h.spa!.date)} {toHhmm(h.spa!.segments[0].start)}</span>
                {' · '}{h.spa!.segments.map((s) => `${s.name} (${staffName(s.staffId)})`).join(', ')}
                {h.note && <span className="block text-xs text-neutral-500">“{h.note}”</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function CustomersTab({ api, onOpen }: { api: SpaApi; onOpen: (phone: string) => void }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState<SpaCustomer[]>([]);
  useEffect(() => {
    const t = window.setTimeout(() => void api.searchCustomers(q).then(setList, () => setList([])), 250);
    return () => window.clearTimeout(t);
  }, [api, q]);
  return (
    <div className="mt-3 space-y-3">
      <label className="flex items-center gap-2 rounded-lg border bg-white px-3">
        <Search className="size-4 text-neutral-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo số điện thoại hoặc tên…" className="w-full py-2.5 outline-none" />
      </label>
      {!list.length ? (
        <p className="rounded-lg bg-white p-6 text-center text-sm text-neutral-500">Chưa có khách nào. Khách được lưu tự động khi đặt lịch.</p>
      ) : (
        <ul className="divide-y rounded-xl bg-white ring-1 ring-black/5">
          {list.map((c) => (
            <li key={c.phone}>
              <button onClick={() => onOpen(c.phone)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-50">
                <UserRound className="size-5 text-neutral-400" />
                <span className="flex-1">
                  <span className="block font-medium">{c.name || '(chưa có tên)'}</span>
                  <span className="text-xs text-neutral-500">{c.phone}{c.pressure && ` · lực ${c.pressure.toLowerCase()}`}{c.notes && ` · ${c.notes.slice(0, 40)}`}</span>
                </span>
                <ChevronRight className="size-4 text-neutral-400" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------- Thêm: lịch khách hoặc khoá lịch ----------------
function AddSheet({ api, site, date, onDone }: { api: SpaApi; site: SiteConfig; date: string; onDone: (date: string) => void }) {
  const [mode, setMode] = useState<'booking' | 'block'>('booking');
  return (
    <>
      <div className="mb-3 flex gap-1 rounded-xl bg-neutral-200/70 p-1">
        <button onClick={() => setMode('booking')} className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === 'booking' ? 'bg-white shadow' : 'text-neutral-600'}`}>Lịch khách</button>
        <button onClick={() => setMode('block')} className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-2 text-sm font-medium ${mode === 'block' ? 'bg-white shadow' : 'text-neutral-600'}`}><Ban className="size-4" />Nghỉ / khoá giờ</button>
      </div>
      {mode === 'booking' ? <NewBooking api={api} site={site} defaultDate={date} onDone={onDone} /> : <NewBlock api={api} site={site} defaultDate={date} onDone={onDone} />}
    </>
  );
}

function NewBlock({ api, site, defaultDate, onDone }: { api: SpaApi; site: SiteConfig; defaultDate: string; onDone: (date: string) => void }) {
  const cfg = site.moduleConfig.spa!;
  const [target, setTarget] = useState(`s:${cfg.staff[0]?.id ?? ''}`);
  const [date, setDate] = useState(defaultDate < todayIso() ? todayIso() : defaultDate);
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState(cfg.openTime);
  const [to, setTo] = useState(cfg.closeTime);
  const [reason, setReason] = useState('Nghỉ phép');
  const [err, setErr] = useState('');
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

  const save = async () => {
    const start = allDay ? toMin(cfg.openTime) : toMin(from);
    const end = allDay ? toMin(cfg.closeTime) : toMin(to);
    if (!(end > start)) return setErr('Giờ kết thúc phải sau giờ bắt đầu');
    const [kind, id] = target.split(':');
    try {
      await api.createBlock({ date, start, end, reason: reason.trim() || 'Khoá lịch', ...(kind === 's' ? { staffId: id } : { resourceId: id }) });
      onDone(date);
    } catch (e) {
      setErr(apiErrorText(e));
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">Khoá để khách không đặt được vào người / giường này trong khoảng giờ chọn.</p>
      <select value={target} onChange={(e) => setTarget(e.target.value)} className={input}>
        <optgroup label="Nhân viên">{cfg.staff.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name}</option>)}</optgroup>
        <optgroup label="Giường / ghế">{cfg.resources.map((r) => <option key={r.id} value={`r:${r.id}`}>{r.name}</option>)}</optgroup>
      </select>
      <input type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} className={input} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-[var(--primary)]" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />Cả ngày</label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-2">
          <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
          <input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={input} />
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {['Nghỉ phép', 'Nghỉ ốm', 'Việc riêng', 'Giường hỏng', 'Họp / đào tạo'].map((r) => (
          <button key={r} onClick={() => setReason(r)} className={`rounded-full border px-3 py-1 text-sm ${reason === r ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200 bg-white'}`}>{r}</button>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do" className={input} />
      {err && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{err}</p>}
      <button onClick={save} className="w-full rounded-xl bg-neutral-800 py-3 text-base font-bold text-white">Khoá lịch</button>
    </div>
  );
}

// ---------------- Thêm lịch nhanh (có giọng nói, tự điền tên theo SĐT) ----------------
function NewBooking({ api, site, defaultDate, onDone }: { api: SpaApi; site: SiteConfig; defaultDate: string; onDone: (date: string) => void }) {
  const cfg = site.moduleConfig.spa!;
  const items = allItems(site);
  const services = items.filter((i) => cfg.services.some((s) => s.itemId === i.id));
  const names = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.name])), [items]);

  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [pressure, setPressure] = useState<Pressure>('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(defaultDate < todayIso() ? todayIso() : defaultDate);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState<DemoOrder[]>([]);
  const [known, setKnown] = useState<CustomerInfo | null>(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => void api.busy(date, site.industry).then(setBusy, (e) => setErr(apiErrorText(e))), [api, date, site.industry]);

  // Gõ/nói đủ SĐT → tự hiện tên, lực massage, ghi chú của khách cũ
  useEffect(() => {
    const p = normPhone(phone);
    if (p.length < 9) return setKnown(null);
    let live = true;
    void api.customer(p).then((r) => {
      if (!live) return;
      setKnown(r);
      if (r.customer) {
        setName((n) => n || r.customer!.name);
        setPressure((x) => x || r.customer!.pressure);
      }
      if (!picked.length && r.history[0]) setPicked(r.history[0].spa!.segments.map((s) => s.itemId));
    }, () => setKnown(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, phone]);

  const slots = useMemo(
    () => (picked.length ? listSlots(cfg, busy, { date, itemIds: picked, names, preferredStaffId: staffId || undefined }) : []),
    [cfg, busy, date, picked, names, staffId],
  );

  const onVoice = (text: string) => {
    const v = parseVoice(text, cfg, items);
    if (v.phone) setPhone(v.phone);
    if (v.name) setName(v.name);
    if (v.itemIds.length) setPicked(v.itemIds);
    if (v.date) setDate(v.date < todayIso() ? todayIso() : v.date);
    if (v.time !== undefined) setSlot(v.time);
    if (v.pressure) setPressure(v.pressure);
    if (v.staffId) setStaffId(v.staffId);
  };

  const save = async () => {
    setErr('');
    const p = normPhone(phone);
    if (p.length < 9) return setErr('Thiếu số điện thoại');
    if (!name.trim()) return setErr('Thiếu tên khách');
    if (!picked.length) return setErr('Chọn dịch vụ');
    if (slot === null) return setErr('Chọn giờ');
    const plan = planBooking(cfg, busy, { date, start: slot, itemIds: picked, names, preferredStaffId: staffId || undefined });
    if (!plan) return setErr(`Giờ ${toHhmm(slot)} không còn đủ giường/nhân viên. Chọn giờ màu xanh.`);
    const chosen = picked.map((id) => services.find((s) => s.id === id)!).filter(Boolean);
    const lines: CartLine[] = chosen.map((i) => ({ key: i.id, itemId: i.id, name: i.name, price: i.price, qty: 1, variant: {} }));
    setSaving(true);
    try {
      await api.create(
        { shopName: site.brand.name, customerName: name.trim(), phone: p, note: note.trim(), pressure, lines, total: chosen.reduce((s, i) => s + i.price, 0), details: spaDetails(cfg, plan), plan, cleanupMin: cfg.cleanupMin },
        site.industry,
      );
      if (pressure || known?.customer) await api.saveCustomer({ phone: p, name: name.trim(), pressure }).catch(() => undefined);
      onDone(date);
    } catch (e) {
      setErr(apiErrorText(e));
      void api.busy(date, site.industry).then(setBusy);
    } finally {
      setSaving(false);
    }
  };

  const plan = slot !== null && picked.length ? planBooking(cfg, busy, { date, start: slot, itemIds: picked, names, preferredStaffId: staffId || undefined }) : null;

  return (
    <div className="space-y-3">
      <VoiceInput onText={onVoice} placeholder="Nói: tên, SĐT, dịch vụ, giờ…" example="Chị Hà 0987 654 321 gội đầu với nail tay 4 giờ chiều nay" />
      <div className="grid grid-cols-2 gap-2">
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Số điện thoại" className={input} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên khách" className={input} />
      </div>
      {known?.customer && (
        <div className="rounded-lg bg-sky-50 p-2.5 text-sm text-sky-900">
          <b>Khách cũ</b> · {known.history.filter((h) => h.status !== 'Đã hủy').length} lần
          {known.customer.pressure && <> · thích lực <b>{known.customer.pressure.toLowerCase()}</b></>}
          {known.customer.notes && <span className="block">📝 {known.customer.notes}</span>}
          {known.history[0] && <span className="block text-xs">Lần gần nhất: {viDate(known.history[0].spa!.date)} – {known.history[0].spa!.segments.map((s) => s.name).join(', ')}</span>}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {services.map((s) => (
          <button key={s.id} type="button" onClick={() => { setSlot(null); setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id])); }}
            className={`rounded-full border-2 px-3 py-1.5 text-sm ${picked.includes(s.id) ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200 bg-white'}`}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input type="date" min={todayIso()} value={date} onChange={(e) => { setDate(e.target.value); setSlot(null); }} className={input} />
        <select value={staffId} onChange={(e) => { setStaffId(e.target.value); setSlot(null); }} className={input}>
          <option value="">KTV: tự xếp</option>
          {cfg.staff.filter((s) => picked.every((id) => s.skills.includes(id))).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {picked.length > 0 && (
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
          {slots.map((s) => (
            <button key={s.time} type="button" disabled={s.state === 'full'} onClick={() => setSlot(s.time)}
              className={`rounded-lg border py-1.5 text-sm ${slot === s.time ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : s.state === 'full' ? 'border-neutral-200 bg-neutral-100 text-neutral-400' : s.state === 'few' ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'}`}>
              {toHhmm(s.time)}
            </button>
          ))}
        </div>
      )}
      {plan && (
        <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">
          {plan.segments.map((g) => `${toHhmm(g.start)} ${g.name}: ${cfg.staff.find((x) => x.id === g.staffId)?.name} @ ${cfg.resources.find((x) => x.id === g.resourceId)?.name}`).join(' → ')}
        </p>
      )}
      <div className="flex gap-1.5">
        {PRESSURES.map((p) => (
          <button key={p} type="button" onClick={() => setPressure(pressure === p ? '' : p)} className={`flex-1 rounded-lg border-2 py-1.5 text-sm ${pressure === p ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200 bg-white'}`}>Lực {p.toLowerCase()}</button>
        ))}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú cho lần này" className={input} />
      {err && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{err}</p>}
      <button onClick={save} disabled={saving} className="w-full rounded-xl bg-[var(--primary)] py-3 text-base font-bold text-white disabled:opacity-60">
        {saving ? 'Đang lưu…' : 'Lưu lịch'}
      </button>
    </div>
  );
}
