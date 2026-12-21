import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BadgeCheck, CalendarCheck, Clock, Flower2 } from 'lucide-react';
import { allItems, useShop } from '../../utils/shop-context';
import { normPhone, PRESSURES, todayIso, type CartLine, type DemoOrder, type Pressure } from '../../utils/storage';
import { activeSpaOrders, listSlots, planBooking, spaDetails, toHhmm, type SlotState } from '../../utils/spa-schedule';
import { apiErrorText, getSpaApi, type SpaApi } from '../../utils/spa-api';
import { parseVoice } from '../../utils/spa-voice';
import { formatVnd } from '../../utils/zalo';
import { Card, Field, inputCls, ModuleShell, primaryBtn } from '../shared/ui';
import VoiceInput from '../shared/VoiceInput';

const SLOT_STYLE: Record<SlotState, string> = {
  free: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  few: 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
  full: 'cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400 line-through',
};

/** Thông tin của chính khách trên máy này (không tra cứu khách khác để bảo vệ riêng tư). */
const ME_KEY = 'spa-me';
const loadMe = (): { name: string; phone: string; pressure: Pressure } => {
  try {
    return { name: '', phone: '', pressure: '', ...JSON.parse(localStorage.getItem(ME_KEY) ?? '{}') };
  } catch {
    return { name: '', phone: '', pressure: '' };
  }
};

const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export default function SpaBooking() {
  const { site, toast } = useShop();
  const cfg = site.moduleConfig.spa;
  const items = allItems(site);
  const services = items.filter((i) => cfg?.services.some((s) => s.itemId === i.id));

  const [api, setApi] = useState<SpaApi | null>(null);
  const [picked, setPicked] = useState<string[]>(() => (services[0] ? [services[0].id] : []));
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState<number | null>(null);
  const [form, setForm] = useState(() => ({ ...loadMe(), note: '' }));
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [sending, setSending] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => void getSpaApi().then(setApi), []);

  // Bấm "Đặt lịch dịch vụ này" ở thẻ dịch vụ → chọn sẵn và cuộn tới form
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      setPicked([id]);
      setSlot(null);
      document.getElementById('module')?.scrollIntoView({ behavior: 'smooth' });
    };
    window.addEventListener('spa:pick', on);
    return () => window.removeEventListener('spa:pick', on);
  }, []);

  const refresh = useCallback(async () => {
    if (!api) return;
    try {
      setOrders(await api.busy(date, site.industry));
      setLoadErr('');
    } catch (e) {
      setLoadErr(apiErrorText(e));
    }
  }, [api, date, site.industry]);
  useEffect(() => {
    if (!api) return;
    void refresh();
    return api.subscribe(() => void refresh(), 20_000);
  }, [api, refresh]);

  const names = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.name])), [items]);
  const existing = useMemo(() => activeSpaOrders(orders, date), [orders, date]);
  const slots = useMemo(
    () => (cfg && picked.length ? listSlots(cfg, existing, { date, itemIds: picked, names, preferredStaffId: staffId || undefined }, date === todayIso() ? nowMin() : undefined) : []),
    [cfg, existing, date, picked, names, staffId],
  );
  if (!cfg) return null;

  const rule = (id: string) => cfg.services.find((s) => s.itemId === id)!;
  const totalMin = picked.reduce((s, id) => s + rule(id).durationMin, 0);
  const chosen = picked.map((id) => services.find((s) => s.id === id)!).filter(Boolean);
  const total = chosen.reduce((s, i) => s + i.price, 0);
  const current = slots.find((s) => s.time === slot);
  const staffForPicked = cfg.staff.filter((st) => picked.some((id) => st.skills.includes(id)));
  const usesMassage = picked.some((id) => rule(id).resourceType.includes('massage'));

  const toggle = (id: string) => {
    setSlot(null);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };

  const onVoice = (text: string) => {
    const v = parseVoice(text, cfg, items);
    const got: string[] = [];
    if (v.itemIds.length) (setPicked(v.itemIds), got.push(v.itemIds.map((id) => names[id]).join(' + ')));
    if (v.date && v.date >= todayIso()) (setDate(v.date), got.push(v.date));
    if (v.staffId) (setStaffId(v.staffId), got.push(cfg.staff.find((s) => s.id === v.staffId)!.name));
    setForm((f) => ({ ...f, ...(v.name ? { name: v.name } : {}), ...(v.phone ? { phone: v.phone } : {}), ...(v.pressure ? { pressure: v.pressure } : {}) }));
    if (v.name) got.push(v.name);
    if (v.phone) got.push(v.phone);
    if (v.pressure) got.push('lực ' + v.pressure.toLowerCase());
    setSlot(v.time ?? null);
    if (v.time !== undefined) got.push(toHhmm(v.time));
    toast(got.length ? `Đã điền: ${got.join(' · ')}. Kiểm tra lại rồi bấm Gửi.` : 'Chưa nghe ra thông tin, bạn thử nói lại nhé.');
  };

  const book = async (e: FormEvent) => {
    e.preventDefault();
    if (!api || sending) return;
    if (!picked.length) return toast('Chọn ít nhất 1 dịch vụ');
    if (slot === null) return toast('Chọn giờ còn trống');
    const phone = normPhone(form.phone);
    if (phone.length < 9 || phone.length > 11) return toast('Nhập số điện thoại để spa gọi xác nhận');
    if (!form.name.trim()) return toast('Nhập tên của bạn');
    setSending(true);
    try {
      // kiểm tra lại ngay lúc bấm: có thể máy khác vừa đặt mất chỗ
      const fresh = activeSpaOrders(await api.busy(date, site.industry), date);
      const plan = planBooking(cfg, fresh, { date, start: slot, itemIds: picked, names, preferredStaffId: staffId || undefined });
      if (!plan) {
        setOrders(fresh);
        setSlot(null);
        return toast('Rất tiếc, giờ này vừa có người đặt. Vui lòng chọn giờ khác.');
      }
      const lines: CartLine[] = chosen.map((i) => ({ key: i.id, itemId: i.id, name: i.name, price: i.price, qty: 1, variant: {} }));
      const note = [form.pressure && usesMassage ? `Thích lực ${form.pressure.toLowerCase()}` : '', form.note.trim()].filter(Boolean).join('. ');
      const id = await api.create(
        { shopName: site.brand.name, customerName: form.name.trim(), phone, note, pressure: form.pressure, lines, total, details: spaDetails(cfg, plan), plan, cleanupMin: cfg.cleanupMin },
        site.industry,
      );
      localStorage.setItem(ME_KEY, JSON.stringify({ name: form.name.trim(), phone, pressure: form.pressure }));
      setDone(`${toHhmm(slot)} ngày ${date.split('-').reverse().join('/')} · Mã ${id}`);
      setSlot(null);
      setForm((f) => ({ ...f, note: '' }));
    } catch (err) {
      setSlot(null);
      toast(apiErrorText(err));
    } finally {
      setSending(false);
      void refresh();
    }
  };

  return (
    <ModuleShell title="Đặt lịch spa" subtitle="Chọn dịch vụ – hệ thống chỉ hiện giờ còn giường và còn kỹ thuật viên, không lo trùng lịch.">
      {done && (
        <div className="mb-4 rounded-2xl bg-emerald-600 p-4 text-white">
          <p className="text-lg font-bold">Đã gửi yêu cầu đặt lịch!</p>
          <p className="text-sm">{done}. Spa sẽ gọi hoặc nhắn Zalo xác nhận trong ít phút.</p>
          <button onClick={() => setDone(null)} className="mt-2 rounded-lg bg-white/20 px-3 py-1 text-sm">Đặt thêm lịch</button>
        </div>
      )}
      <div className="mb-4">
        <VoiceInput
          onText={onVoice}
          placeholder="Nói hoặc gõ một câu để điền nhanh…"
          example="Chị Lan 0901 234 567 massage body 3 giờ chiều mai, lực nhẹ"
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="1. Chọn dịch vụ" icon={<Flower2 className="size-5" />} className="lg:col-span-2">
          <div className="space-y-2">
            {services.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-sm has-[:checked]:border-[var(--primary)] has-[:checked]:bg-pink-50/60">
                <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />
                <span className="flex-1">
                  <span className="font-medium">{s.name}</span>
                  <span className="flex items-center gap-1 text-xs text-neutral-500"><Clock className="size-3" />{rule(s.id).durationMin} phút</span>
                </span>
                <span className="font-semibold text-[var(--primary)]">{formatVnd(s.price)}</span>
              </label>
            ))}
          </div>
          {picked.length > 1 && <p className="mt-2 text-xs text-neutral-500">Làm nối tiếp: {picked.map((id) => names[id]).join(' → ')}</p>}
          <div className="mt-4">
            <Field label="Kỹ thuật viên">
              <select className={inputCls} value={staffId} onChange={(e) => { setStaffId(e.target.value); setSlot(null); }}>
                <option value="">Bất kỳ (spa tự sắp xếp)</option>
                {staffForPicked.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--primary)] px-4 py-3 text-white">
            <span className="text-sm">Tổng {totalMin} phút</span>
            <span className="text-2xl font-extrabold">{formatVnd(total)}</span>
          </div>
          <ul className="mt-4 space-y-1 text-sm text-neutral-700">
            {cfg.commitments.map((c) => <li key={c} className="flex gap-1.5"><BadgeCheck className="size-4 shrink-0 text-[var(--accent)]" />{c}</li>)}
          </ul>
        </Card>

        <Card title="2. Chọn ngày giờ & gửi yêu cầu" icon={<CalendarCheck className="size-5" />} className="lg:col-span-3">
          <form onSubmit={book} className="space-y-4">
            <Field label="Ngày">
              <input type="date" min={todayIso()} className={inputCls} value={date} onChange={(e) => { setDate(e.target.value); setSlot(null); }} />
            </Field>
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-3 text-xs">
                <span className="text-sm font-medium">Giờ bắt đầu</span>
                <span className="flex items-center gap-1"><i className="size-3 rounded bg-emerald-300" />Còn trống</span>
                <span className="flex items-center gap-1"><i className="size-3 rounded bg-amber-300" />Sắp kín</span>
                <span className="flex items-center gap-1"><i className="size-3 rounded bg-neutral-300" />Đã kín</span>
              </div>
              {loadErr && <p className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{loadErr}</p>}
              {!picked.length ? (
                <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-500">Chọn dịch vụ để xem giờ trống.</p>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                  {slots.map((s) => (
                    <button
                      key={s.time}
                      type="button"
                      disabled={s.state === 'full'}
                      onClick={() => setSlot(s.time)}
                      className={`rounded-lg border py-2 text-sm font-medium ${slot === s.time ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : SLOT_STYLE[s.state]}`}
                    >
                      {toHhmm(s.time)}
                    </button>
                  ))}
                </div>
              )}
              {slot !== null && !current?.plan && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Giờ {toHhmm(slot)} đã kín hoặc ngoài giờ mở cửa. Chọn giờ màu xanh nhé.</p>}
              {current?.plan && (
                <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  Dự kiến {toHhmm(current.plan.segments[0].start)} – {toHhmm(current.plan.segments.at(-1)!.end)} ·{' '}
                  {current.plan.segments.map((g) => `${g.name}: ${cfg.staff.find((x) => x.id === g.staffId)?.name}`).join(', ')}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Số điện thoại"><input className={inputCls} inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0900 000 000" /></Field>
              <Field label="Tên"><input className={inputCls} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Chị Lan" /></Field>
            </div>
            {usesMassage && (
              <div>
                <p className="mb-1 text-sm font-medium">Lực massage bạn thích</p>
                <div className="flex gap-2">
                  {PRESSURES.map((p) => (
                    <button key={p} type="button" onClick={() => setForm({ ...form, pressure: form.pressure === p ? '' : p })} className={`flex-1 rounded-lg border-2 py-2 text-sm ${form.pressure === p ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200'}`}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Field label="Ghi chú"><input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Da nhạy cảm, đau vai gáy…" /></Field>
            <button type="submit" disabled={sending || !api} className={`${primaryBtn} w-full py-3 text-base disabled:opacity-60`}>
              {sending ? 'Đang gửi…' : 'Gửi yêu cầu đặt lịch'}{slot !== null && !sending ? ` – ${toHhmm(slot)}` : ''}
            </button>
            {api?.mode === 'demo' && <p className="text-center text-xs text-neutral-400">Chế độ demo: dữ liệu lưu trên trình duyệt này.</p>}
          </form>
        </Card>
      </div>
    </ModuleShell>
  );
}
