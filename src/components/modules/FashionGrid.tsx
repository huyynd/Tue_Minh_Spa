import { useState } from 'react';
import { Ruler, ShoppingCart, X } from 'lucide-react';
import type { ProductItem, SizeRule } from '../../types/site-config';
import { allItems, defaultVariant, useShop } from '../../utils/shop-context';
import { formatVnd } from '../../utils/zalo';
import AdaptiveImageFrame from '../shared/AdaptiveImageFrame';
import { Field, inputCls, ModuleShell, outlineBtn, primaryBtn } from '../shared/ui';

/** Chọn size có khoảng cách nhỏ nhất tới vùng chiều cao/cân nặng của bảng size. */
export function suggestSize(chart: SizeRule[], height: number, weight: number): SizeRule | null {
  if (!chart.length || !height || !weight) return null;
  const dist = (v: number, min: number, max: number) => (v < min ? min - v : v > max ? v - max : 0);
  return chart.reduce((best, r) => {
    const score = (x: SizeRule) => dist(height, x.heightMin, x.heightMax) / 5 + dist(weight, x.weightMin, x.weightMax) / 3;
    return score(r) < score(best) ? r : best;
  });
}

function LookCard({ item, preferredSize }: { item: ProductItem; preferredSize: string | null }) {
  const { site, addToCart, toast, setViewItem } = useShop();
  const sizeOptions = item.variants.find((g) => g.name === 'Size')?.options ?? [];
  const [variant, setVariant] = useState<Record<string, string>>(() => ({
    ...defaultVariant(item),
    ...(preferredSize && sizeOptions.includes(preferredSize) ? { Size: preferredSize } : {}),
  }));

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/5">
      <button onClick={() => setViewItem(item)} className="relative">
        <AdaptiveImageFrame src={item.images[0]} alt={item.name} preset={site.framePreset} />
        {item.badge && <span className="absolute top-2 left-2 bg-[var(--primary)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">{item.badge}</span>}
      </button>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="font-medium">{item.name}</p>
        <p className="text-sm font-bold">{formatVnd(item.price)}{item.originalPrice && <span className="ml-1.5 text-xs font-normal text-neutral-400 line-through">{formatVnd(item.originalPrice)}</span>}</p>
        {item.variants.map((g) => (
          <div key={g.name} className="flex flex-wrap gap-1">
            {g.options.map((o) => {
              const active = variant[g.name] === o;
              return (
                <button
                  key={o}
                  onClick={() => setVariant({ ...variant, [g.name]: o })}
                  className={`min-w-8 border px-2 py-0.5 text-xs ${active ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-neutral-300 hover:border-neutral-700'}`}
                >
                  {o}
                </button>
              );
            })}
          </div>
        ))}
        <button
          onClick={() => {
            addToCart({ itemId: item.id, name: item.name, price: item.price, qty: 1, variant: variant, image: item.images[0] });
            toast(`Đã thêm ${item.name} (${Object.values(variant).join(' / ')}) vào giỏ`);
          }}
          className="mt-auto flex items-center justify-center gap-1.5 bg-[var(--primary)] py-2 text-sm font-medium text-white"
        >
          <ShoppingCart className="size-4" /> Thêm vào giỏ
        </button>
      </div>
    </div>
  );
}

export default function FashionGrid() {
  const { site } = useShop();
  const cfg = site.moduleConfig.fashion;
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [preferred, setPreferred] = useState<string | null>(null);
  if (!cfg) return null;

  const result = suggestSize(cfg.sizeChart, Number(height), Number(weight));
  const looks = allItems(site).slice(0, 8);

  return (
    <ModuleShell title="Lookbook – chọn size & màu" subtitle="Chọn trực tiếp Size/Màu trên từng mẫu, hoặc để trợ lý gợi ý size theo chiều cao & cân nặng.">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <button onClick={() => setOpen(true)} className={outlineBtn}><Ruler className="size-4" /> Gợi ý size cho tôi</button>
        {preferred && (
          <span className="rounded-full bg-[var(--primary)] px-3 py-1 text-sm text-white">
            Đang áp dụng size {preferred}
            <button aria-label="Bỏ size gợi ý" onClick={() => setPreferred(null)} className="ml-2 align-middle"><X className="inline size-3.5" /></button>
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {looks.map((i) => <LookCard key={i.id + (preferred ?? '')} item={i} preferredSize={preferred} />)}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Gợi ý size" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold"><Ruler className="size-5" /> Gợi ý size</h3>
              <button aria-label="Đóng" onClick={() => setOpen(false)}><X className="size-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Chiều cao (cm)"><input type="number" inputMode="numeric" className={inputCls} value={height} onChange={(e) => setHeight(e.target.value)} placeholder="160" /></Field>
              <Field label="Cân nặng (kg)"><input type="number" inputMode="numeric" className={inputCls} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="50" /></Field>
            </div>
            <div className="mt-4 rounded-xl bg-stone-100 p-4 text-center">
              {result ? (
                <>
                  <p className="text-sm text-neutral-600">Size phù hợp với bạn</p>
                  <p className="text-5xl font-black">{result.size}</p>
                  <p className="mt-1 text-xs text-neutral-500">{result.heightMin}–{result.heightMax} cm · {result.weightMin}–{result.weightMax} kg</p>
                </>
              ) : (
                <p className="text-sm text-neutral-500">Nhập chiều cao và cân nặng để xem gợi ý</p>
              )}
            </div>
            <table className="mt-4 w-full text-center text-xs">
              <thead className="text-neutral-500"><tr><th>Size</th><th>Chiều cao</th><th>Cân nặng</th></tr></thead>
              <tbody>
                {cfg.sizeChart.map((r) => (
                  <tr key={r.size} className={result?.size === r.size ? 'bg-[var(--primary)] font-semibold text-white' : ''}>
                    <td className="py-1">{r.size}</td><td>{r.heightMin}–{r.heightMax} cm</td><td>{r.weightMin}–{r.weightMax} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-neutral-500">{cfg.sizeNote}</p>
            <button disabled={!result} onClick={() => { setPreferred(result!.size); setOpen(false); }} className={`${primaryBtn} mt-4 w-full`}>
              Áp dụng size {result?.size ?? ''} cho Lookbook
            </button>
          </div>
        </div>
      )}
    </ModuleShell>
  );
}
