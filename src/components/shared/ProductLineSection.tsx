import { useEffect, useState } from 'react';
import type { FramePreset, ProductItem } from '../../types/site-config';
import { useShop } from '../../utils/shop-context';
import { formatVnd } from '../../utils/zalo';
import AdaptiveImageFrame from './AdaptiveImageFrame';
import { SELECT_LINE_EVENT } from './Header';

const GRID: Record<FramePreset, string> = {
  portrait: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
  square: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
  landscape: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
};

export function ProductCard({ item }: { item: ProductItem }) {
  const { site, setViewItem } = useShop();
  return (
    <button onClick={() => setViewItem(item)} className="group flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative">
        <AdaptiveImageFrame src={item.images[0]} alt={item.name} preset={site.framePreset} />
        {item.badge && <span className="absolute top-2 left-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-white">{item.badge}</span>}
        {item.images.length > 1 && <span className="absolute right-2 bottom-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] text-white">{item.images.length} ảnh</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 font-semibold group-hover:text-[var(--primary)]">{item.name}</p>
        <p className="line-clamp-2 text-xs text-neutral-500">{item.shortDesc}</p>
        <p className="mt-auto pt-1 font-bold text-[var(--primary)]">
          {item.unitPricePerSqm ? <>Từ {formatVnd(item.unitPricePerSqm)}<span className="text-xs font-normal">/m²</span></> : formatVnd(item.price)}
          {item.originalPrice && <span className="ml-1.5 text-xs font-normal text-neutral-400 line-through">{formatVnd(item.originalPrice)}</span>}
        </p>
      </div>
    </button>
  );
}

export default function ProductLineSection() {
  const { site } = useShop();
  const [tab, setTab] = useState<string>('all');

  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      setTab('all');
      requestAnimationFrame(() => document.getElementById(`line-${id}`)?.scrollIntoView({ behavior: 'smooth' }));
    };
    window.addEventListener(SELECT_LINE_EVENT, on);
    return () => window.removeEventListener(SELECT_LINE_EVENT, on);
  }, []);

  const lines = tab === 'all' ? site.productLines : site.productLines.filter((l) => l.id === tab);
  const tabs = [{ id: 'all', name: 'Tất cả' }, ...site.productLines];

  return (
    <section id="products" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-12">
      <h2 className="text-2xl font-bold">Sản phẩm & dịch vụ</h2>
      <div className="sticky top-[104px] z-30 -mx-4 mt-3 flex gap-2 overflow-x-auto bg-white/90 px-4 py-2 backdrop-blur">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium ${tab === t.id ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-neutral-300 bg-white hover:border-neutral-500'}`}
          >
            {t.name}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-12">
        {lines.map((line) => (
          <div key={line.id} id={`line-${line.id}`} className="scroll-mt-40">
            <div className="mb-4 flex items-end justify-between gap-4 border-b border-black/10 pb-2">
              <div>
                <h3 className="text-xl font-bold text-[var(--primary)]">{line.name}</h3>
                <p className="text-sm text-neutral-500">{line.tagline}</p>
              </div>
              <span className="shrink-0 text-xs text-neutral-400">{line.items.length} sản phẩm</span>
            </div>
            {line.bannerImage && <AdaptiveImageFrame src={line.bannerImage} alt={line.name} preset="landscape" className="mb-4 rounded-2xl" />}
            <div className={`grid gap-4 ${GRID[site.framePreset]}`}>
              {line.items.map((item) => (
                <ProductCard key={item.id} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
