import { useState, type FormEvent } from 'react';
import { BadgeCheck, Calculator, CalendarCheck, Sparkles } from 'lucide-react';
import { allItems, useShop } from '../../utils/shop-context';
import { saveOrder, todayIso, type CartLine } from '../../utils/storage';
import { formatVnd } from '../../utils/zalo';
import { Card, Field, inputCls, isDemoPhone, ModuleShell, primaryBtn } from '../shared/ui';

type Mode = 'area' | 'rooms';

export default function ServiceQuote() {
  const { site, toast } = useShop();
  const cfg = site.moduleConfig.cleaning;
  const items = allItems(site);
  const areaServices = items.filter((i) => i.unitPricePerSqm);
  const addons = items.filter((i) => !i.unitPricePerSqm);

  const [mode, setMode] = useState<Mode>('area');
  const [serviceId, setServiceId] = useState(areaServices[0]?.id ?? '');
  const [area, setArea] = useState(cfg ? Math.round((cfg.minArea + cfg.maxArea) / 4 / cfg.areaStep) * cfg.areaStep : 0);
  const [pkgId, setPkgId] = useState(cfg?.roomPackages[0]?.id ?? '');
  const [extra, setExtra] = useState<string[]>([]);
  const [form, setForm] = useState({ name: '', phone: '', date: todayIso(), slot: cfg?.timeSlots[0] ?? '', note: '' });
  if (!cfg) return null;

  const service = areaServices.find((s) => s.id === serviceId);
  const pkg = cfg.roomPackages.find((p) => p.id === pkgId) ?? cfg.roomPackages[0];
  const base =
    mode === 'area' && service
      ? Math.max(service.price, area * (service.unitPricePerSqm ?? 0))
      : pkg?.price ?? 0;
  const extraItems = addons.filter((a) => extra.includes(a.id));
  const total = base + extraItems.reduce((s, a) => s + a.price, 0);
  const baseLabel = mode === 'area' && service ? `${service.name} – ${area} m²` : `Gói ${pkg?.name}`;

  const book = (e: FormEvent) => {
    e.preventDefault();
    if (!isDemoPhone(form.phone)) return toast('SĐT giả lập cần 9–11 chữ số');
    const lines: CartLine[] = [
      { key: 'base', itemId: mode === 'area' ? serviceId : pkg.id, name: baseLabel, price: base, qty: 1, variant: {} },
      ...extraItems.map((a) => ({ key: a.id, itemId: a.id, name: a.name, price: a.price, qty: 1, variant: {} })),
    ];
    const o = saveOrder({
      kind: 'quote',
      industry: site.industry,
      shopName: site.brand.name,
      customerName: form.name.trim() || 'Khách demo',
      phone: form.phone.trim(),
      note: form.note.trim(),
      lines,
      total,
      details: { 'Ngày': form.date, 'Giờ': form.slot, 'Hình thức': mode === 'area' ? `Theo m² (${area} m²)` : `Theo phòng (${pkg.rooms} phòng)` },
    });
    toast(`Đã đặt lịch nhân viên đến ${form.slot} ngày ${form.date}. Mã ${o.id}`);
  };

  const tab = (m: Mode, label: string) => (
    <button type="button" onClick={() => setMode(m)} className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === m ? 'bg-white text-[var(--primary)] shadow' : 'text-neutral-600'}`}>
      {label}
    </button>
  );

  return (
    <ModuleShell title="Tính giá nhanh & đặt lịch" subtitle="Kéo thanh diện tích hoặc chọn gói phòng – báo giá ước tính hiện ngay, không phát sinh.">
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="Báo giá ước tính" icon={<Calculator className="size-5" />} className="lg:col-span-3">
          <div className="mb-4 flex gap-1 rounded-xl bg-neutral-100 p-1">
            {tab('area', 'Theo diện tích (m²)')}
            {tab('rooms', 'Theo số phòng')}
          </div>
          {mode === 'area' ? (
            <div className="space-y-4">
              <Field label="Dịch vụ">
                <select className={inputCls} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                  {areaServices.map((s) => <option key={s.id} value={s.id}>{s.name} – {formatVnd(s.unitPricePerSqm!)}/m²</option>)}
                </select>
              </Field>
              <div>
                <div className="flex justify-between text-sm font-medium">
                  <span>Diện tích</span>
                  <span className="text-lg font-bold text-[var(--primary)]">{area} m²</span>
                </div>
                <input
                  type="range"
                  aria-label="Diện tích m²"
                  min={cfg.minArea}
                  max={cfg.maxArea}
                  step={cfg.areaStep}
                  value={area}
                  onChange={(e) => setArea(Number(e.target.value))}
                  className="mt-2 w-full accent-[var(--primary)]"
                />
                <div className="flex justify-between text-xs text-neutral-400"><span>{cfg.minArea} m²</span><span>{cfg.maxArea} m²</span></div>
              </div>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {cfg.roomPackages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPkgId(p.id)}
                  className={`rounded-xl border-2 p-3 text-left ${pkgId === p.id ? 'border-[var(--primary)] bg-sky-50' : 'border-neutral-200'}`}
                >
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-neutral-500">~{p.durationHours} giờ</p>
                  <p className="font-bold text-[var(--primary)]">{formatVnd(p.price)}</p>
                </button>
              ))}
            </div>
          )}
          {addons.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-sm font-medium">Dịch vụ kèm theo</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {addons.map((a) => (
                  <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm has-[:checked]:border-[var(--accent)]">
                    <input type="checkbox" className="accent-[var(--accent)]" checked={extra.includes(a.id)} onChange={() => setExtra(extra.includes(a.id) ? extra.filter((x) => x !== a.id) : [...extra, a.id])} />
                    <span className="flex-1">{a.name}</span>
                    <span className="text-neutral-500">+{formatVnd(a.price)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="mt-5 flex items-center justify-between rounded-xl bg-[var(--primary)] px-5 py-4 text-white">
            <span className="text-sm">Báo giá ước tính<br /><span className="text-xs opacity-80">{baseLabel}</span></span>
            <span className="text-3xl font-extrabold">{formatVnd(total)}</span>
          </div>
        </Card>

        <Card title="Đặt lịch nhân viên đến" icon={<CalendarCheck className="size-5" />} className="lg:col-span-2">
          <form onSubmit={book} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Ngày"><input type="date" min={todayIso()} className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
              <Field label="Giờ">
                <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                  {cfg.timeSlots.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Tên"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Khách demo" /></Field>
              <Field label="SĐT (giả lập)"><input className={inputCls} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0900 000 000" /></Field>
            </div>
            <Field label="Ghi chú (khu vực, không ghi địa chỉ thật)"><input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Căn hộ tầng 12, có thú cưng…" /></Field>
            <button type="submit" className={`${primaryBtn} w-full`}>Đặt lịch – {formatVnd(total)}</button>
          </form>
          <div className="mt-5 space-y-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4 text-[var(--accent)]" /> Quy trình 4 bước</p>
            <ol className="space-y-1.5 text-sm">
              {cfg.processSteps.map((s, i) => (
                <li key={s} className="flex gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">{i + 1}</span>{s}</li>
              ))}
            </ol>
            <ul className="mt-3 space-y-1 text-sm text-neutral-700">
              {cfg.commitments.map((c) => <li key={c} className="flex gap-1.5"><BadgeCheck className="size-4 shrink-0 text-[var(--accent)]" />{c}</li>)}
            </ul>
          </div>
        </Card>
      </div>
    </ModuleShell>
  );
}
