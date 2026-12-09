import { useState, type FormEvent } from 'react';
import { CalendarClock, Car, Search, ShieldCheck, ShoppingCart, Wrench } from 'lucide-react';
import type { ProductItem } from '../../types/site-config';
import { allItems, defaultVariant, useShop } from '../../utils/shop-context';
import { saveOrder, todayIso } from '../../utils/storage';
import { formatVnd } from '../../utils/zalo';
import AdaptiveImageFrame from '../shared/AdaptiveImageFrame';
import { Card, Field, inputCls, isDemoPhone, ModuleShell, primaryBtn } from '../shared/ui';

interface CarFilter {
  brand: string;
  model: string;
  year: string;
}

/** Sản phẩm không khai báo compatibleModels = lắp được mọi dòng xe. */
export function matchesCar(item: ProductItem, f: CarFilter): boolean {
  if (!item.compatibleModels?.length || !f.brand) return true;
  return item.compatibleModels.some(
    (m) => m.brand === f.brand && (!f.model || m.model === f.model) && (!f.year || m.years.includes(Number(f.year))),
  );
}

export default function AutoFinder() {
  const { site, addToCart, toast, setViewItem } = useShop();
  const cfg = site.moduleConfig.auto;
  const [f, setF] = useState<CarFilter>({ brand: '', model: '', year: '' });
  const [installFor, setInstallFor] = useState<ProductItem | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', date: todayIso(), slot: cfg?.installSlots[0] ?? '', note: '' });
  if (!cfg) return null;

  const brand = cfg.carBrands.find((b) => b.brand === f.brand);
  const model = brand?.models.find((m) => m.name === f.model);
  const results = allItems(site).filter((i) => matchesCar(i, f));
  const carLabel = [f.brand, f.model, f.year].filter(Boolean).join(' ') || 'Chưa chọn xe';

  const book = (e: FormEvent) => {
    e.preventDefault();
    if (!isDemoPhone(form.phone)) return toast('SĐT giả lập cần 9–11 chữ số');
    const item = installFor ?? results[0];
    const line = item ? [{ key: item.id, itemId: item.id, name: item.name, price: item.price, qty: 1, variant: defaultVariant(item), image: item.images[0] }] : [];
    const o = saveOrder({
      kind: 'install',
      industry: site.industry,
      shopName: site.brand.name,
      customerName: form.name.trim() || 'Khách demo',
      phone: form.phone.trim(),
      note: form.note.trim(),
      lines: line,
      total: line.reduce((s, l) => s + l.price, 0),
      details: { 'Xe': carLabel, 'Ngày lắp': form.date, 'Giờ': form.slot, 'Gara': cfg.garageAddressDemo },
    });
    toast(`Đã đặt lịch lắp ${form.slot} ngày ${form.date}. Mã ${o.id}`);
    setInstallFor(null);
  };

  return (
    <ModuleShell title="Tìm phụ kiện theo xe" subtitle="Chọn Hãng – Dòng – Đời xe để xem phụ kiện tương thích, thông số và đặt lịch lắp tại gara.">
      <Card title="Bộ lọc xe" icon={<Car className="size-5" />}>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Hãng xe">
            <select className={inputCls} value={f.brand} onChange={(e) => setF({ brand: e.target.value, model: '', year: '' })}>
              <option value="">Tất cả hãng</option>
              {cfg.carBrands.map((b) => <option key={b.brand}>{b.brand}</option>)}
            </select>
          </Field>
          <Field label="Dòng xe">
            <select className={inputCls} value={f.model} disabled={!brand} onChange={(e) => setF({ ...f, model: e.target.value, year: '' })}>
              <option value="">Tất cả dòng</option>
              {brand?.models.map((m) => <option key={m.name}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Đời xe">
            <select className={inputCls} value={f.year} disabled={!model} onChange={(e) => setF({ ...f, year: e.target.value })}>
              <option value="">Tất cả đời</option>
              {model?.years.map((y) => <option key={y}>{y}</option>)}
            </select>
          </Field>
          <div className="flex items-end">
            <p className="flex w-full items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm"><Search className="size-4" /> {results.length} sản phẩm phù hợp</p>
          </div>
        </div>
      </Card>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {results.map((item) => (
          <div key={item.id} className="flex gap-4 rounded-2xl bg-white p-4 ring-1 ring-black/5">
            <button onClick={() => setViewItem(item)} className="w-28 shrink-0 overflow-hidden rounded-xl sm:w-36">
              <AdaptiveImageFrame src={item.images[0]} alt={item.name} preset="square" small />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{item.name}</p>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${item.compatibleModels ? 'bg-[var(--primary)] text-white' : 'bg-slate-200 text-slate-700'}`}>
                  {item.compatibleModels ? `Vừa ${f.model ? `${f.brand} ${f.model}` : 'theo form xe'}` : 'Lắp mọi dòng xe'}
                </span>
              </div>
              <ul className="mt-1 space-y-0.5 text-xs text-neutral-600">
                {item.specs.slice(0, 4).map((s) => (
                  <li key={s.label} className={s.label === 'Bảo hành' ? 'flex items-center gap-1 font-medium text-green-700' : ''}>
                    {s.label === 'Bảo hành' && <ShieldCheck className="size-3.5" />}
                    {s.label}: {s.value}
                  </li>
                ))}
              </ul>
              <p className="mt-1 font-bold text-[var(--accent)]">{formatVnd(item.price)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    addToCart({ itemId: item.id, name: item.name, price: item.price, qty: 1, variant: defaultVariant(item), note: f.brand ? `Xe: ${carLabel}` : undefined, image: item.images[0] });
                    toast(`Đã thêm ${item.name} vào giỏ`);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-white"
                >
                  <ShoppingCart className="size-3.5" /> Đặt mua
                </button>
                <button
                  onClick={() => {
                    setInstallFor(item);
                    document.getElementById('install-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="flex items-center gap-1 rounded-lg border border-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary)]"
                >
                  <Wrench className="size-3.5" /> Đặt lịch lắp
                </button>
              </div>
            </div>
          </div>
        ))}
        {!results.length && <p className="text-sm text-neutral-500">Chưa có phụ kiện cho đời xe này – liên hệ {site.brand.phoneDemo} để đặt hàng riêng.</p>}
      </div>

      <div id="install-form" className="mt-5 scroll-mt-24">
        <Card title="Đặt lịch lắp đặt tại gara" icon={<CalendarClock className="size-5" />}>
          <form onSubmit={book} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Sản phẩm cần lắp">
              <select className={inputCls} value={installFor?.id ?? ''} onChange={(e) => setInstallFor(allItems(site).find((i) => i.id === e.target.value) ?? null)}>
                <option value="">Tư vấn tại gara</option>
                {results.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </Field>
            <Field label="Xe của bạn"><input className={`${inputCls} bg-slate-50`} readOnly value={carLabel} /></Field>
            <Field label="Ngày"><input type="date" min={todayIso()} className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Khung giờ">
              <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                {cfg.installSlots.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Tên"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Khách demo" /></Field>
            <Field label="SĐT (giả lập)"><input className={inputCls} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0900 000 000" /></Field>
            <p className="text-xs text-neutral-500 sm:col-span-2 lg:col-span-2">
              <ShieldCheck className="mr-1 inline size-3.5 text-green-700" />{cfg.warrantyNote}<br />Địa điểm: {cfg.garageAddressDemo}
            </p>
            <button type="submit" className={primaryBtn}>Xác nhận lịch lắp</button>
          </form>
        </Card>
      </div>
    </ModuleShell>
  );
}
