import { useState, type FormEvent } from 'react';
import { CalendarDays, Clock, UtensilsCrossed } from 'lucide-react';
import { allItems, defaultVariant, useShop } from '../../utils/shop-context';
import { saveOrder, todayIso } from '../../utils/storage';
import { formatVnd } from '../../utils/zalo';
import { Card, Field, inputCls, isDemoPhone, ModuleShell, primaryBtn } from '../shared/ui';

export default function FoodMenu() {
  const { site, addToCart, toast } = useShop();
  const cfg = site.moduleConfig.food;
  const items = allItems(site);
  const [dishId, setDishId] = useState(items[0]?.id ?? '');
  const [notes, setNotes] = useState<string[]>([]);
  const [toppings, setToppings] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [booking, setBooking] = useState({ name: '', phone: '', date: todayIso(), slot: cfg?.bookingSlots[0] ?? '', guests: 2, note: '' });

  if (!cfg || !items.length) return null;
  const dish = items.find((i) => i.id === dishId) ?? items[0];
  const toppingSum = cfg.toppings.filter((t) => toppings.includes(t.name)).reduce((s, t) => s + t.price, 0);
  const unit = dish.price + toppingSum;
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const addDish = () => {
    addToCart({
      itemId: dish.id,
      name: dish.name,
      price: unit,
      qty,
      variant: defaultVariant(dish),
      note: [...notes, ...toppings.map((t) => `+${t}`)].join(', ') || undefined,
      image: dish.images[0],
    });
    toast(`Đã thêm ${qty} × ${dish.name} vào giỏ`);
    setNotes([]);
    setToppings([]);
    setQty(1);
  };

  const book = (e: FormEvent) => {
    e.preventDefault();
    if (!isDemoPhone(booking.phone)) return toast('SĐT giả lập cần 9–11 chữ số');
    const o = saveOrder({
      kind: 'booking',
      industry: site.industry,
      shopName: site.brand.name,
      customerName: booking.name.trim() || 'Khách demo',
      phone: booking.phone.trim(),
      note: booking.note.trim(),
      lines: [],
      total: 0,
      details: { 'Ngày': booking.date, 'Giờ': booking.slot, 'Số khách': String(booking.guests) },
    });
    toast(`Đã giữ bàn ${booking.guests} người lúc ${booking.slot} ${booking.date}. Mã ${o.id}`);
  };

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${active ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-neutral-300 bg-white hover:border-neutral-500'}`;

  return (
    <ModuleShell title="Đặt món nhanh & đặt bàn" subtitle={`Chọn món, ghi chú khẩu vị theo ý bạn. Thời gian chuẩn bị khoảng ${cfg.prepTimeMinutes} phút.`}>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="Chọn món & ghi chú khẩu vị" icon={<UtensilsCrossed className="size-5" />} className="lg:col-span-3">
          <div className="space-y-4">
            <Field label="Món">
              <select className={inputCls} value={dish.id} onChange={(e) => setDishId(e.target.value)}>
                {site.productLines.map((l) => (
                  <optgroup key={l.id} label={l.name}>
                    {l.items.map((i) => <option key={i.id} value={i.id}>{i.name} – {formatVnd(i.price)}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Ghi chú khẩu vị</p>
              <div className="flex flex-wrap gap-2">
                {cfg.tasteNotes.map((n) => <button key={n} type="button" onClick={() => setNotes(toggle(notes, n))} className={chip(notes.includes(n))}>{n}</button>)}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Topping thêm</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {cfg.toppings.map((t) => (
                  <label key={t.name} className="flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm has-[:checked]:border-[var(--primary)]">
                    <input type="checkbox" checked={toppings.includes(t.name)} onChange={() => setToppings(toggle(toppings, t.name))} className="accent-[var(--primary)]" />
                    <span className="flex-1">{t.name}</span>
                    <span className="text-neutral-500">+{formatVnd(t.price)}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Field label="Số lượng">
                <input type="number" min={1} max={50} className={`${inputCls} w-24`} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} />
              </Field>
              <div className="ml-auto text-right">
                <p className="text-xs text-neutral-500"><Clock className="mr-1 inline size-3" />{dish.specs.find((s) => s.label.includes('chuẩn bị'))?.value ?? `${cfg.prepTimeMinutes} phút`}</p>
                <p className="text-xl font-bold text-[var(--primary)]">{formatVnd(unit * qty)}</p>
              </div>
            </div>
            <button onClick={addDish} className={`${primaryBtn} w-full`}>Thêm vào giỏ – Đặt món giao ngay</button>
          </div>
        </Card>

        <Card title="Đặt bàn trước" icon={<CalendarDays className="size-5" />} className="lg:col-span-2">
          <form onSubmit={book} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tên"><input className={inputCls} value={booking.name} onChange={(e) => setBooking({ ...booking, name: e.target.value })} placeholder="Khách demo" /></Field>
              <Field label="SĐT (giả lập)"><input className={inputCls} inputMode="tel" value={booking.phone} onChange={(e) => setBooking({ ...booking, phone: e.target.value })} placeholder="0900 000 000" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Ngày"><input type="date" min={todayIso()} className={inputCls} value={booking.date} onChange={(e) => setBooking({ ...booking, date: e.target.value })} /></Field>
              <Field label="Số khách"><input type="number" min={1} max={cfg.maxGuests} className={inputCls} value={booking.guests} onChange={(e) => setBooking({ ...booking, guests: Math.min(cfg.maxGuests, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Khung giờ</p>
              <div className="flex flex-wrap gap-2">
                {cfg.bookingSlots.map((s) => <button key={s} type="button" onClick={() => setBooking({ ...booking, slot: s })} className={chip(booking.slot === s)}>{s}</button>)}
              </div>
            </div>
            <Field label="Ghi chú"><input className={inputCls} value={booking.note} onChange={(e) => setBooking({ ...booking, note: e.target.value })} placeholder="Ghế trẻ em, bàn gần cửa sổ…" /></Field>
            <button type="submit" className={`${primaryBtn} w-full`}>Giữ bàn ngay</button>
          </form>
        </Card>
      </div>
    </ModuleShell>
  );
}
