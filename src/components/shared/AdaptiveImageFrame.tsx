import { useEffect, useState } from 'react';
import { MessageCircle, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import type { FramePreset, ImageSrc } from '../../types/site-config';
import { defaultVariant, useShop } from '../../utils/shop-context';
import { buildOrderMessage, copyText, formatVnd } from '../../utils/zalo';

const ASPECT: Record<FramePreset, string> = {
  portrait: 'aspect-[3/4]',
  square: 'aspect-square',
  landscape: 'aspect-[16/10]',
};

/** `ph:Nhãn|#màu1|#màu2` → placeholder dựng bằng CSS gradient + SVG nội bộ. */
function parsePlaceholder(src: ImageSrc) {
  if (!src.startsWith('ph:')) return null;
  const [label, c1 = '#64748b', c2 = '#cbd5e1'] = src.slice(3).split('|');
  return { label, c1, c2 };
}

function Placeholder({ src, small }: { src: ImageSrc; small?: boolean }) {
  const ph = parsePlaceholder(src)!;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center" style={{ background: `linear-gradient(135deg, ${ph.c1}, ${ph.c2})` }}>
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 h-full w-full opacity-20">
        <defs>
          <pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="white" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#dots)" />
      </svg>
      {!small && (
        <>
          <span className="relative rounded-lg bg-black/30 px-3 py-1.5 text-sm font-semibold text-white drop-shadow">{ph.label}</span>
          <span className="relative mt-2 text-[10px] uppercase tracking-wider text-white/80">Ảnh minh họa demo</span>
        </>
      )}
    </div>
  );
}

interface FrameProps {
  src: ImageSrc;
  alt: string;
  preset: FramePreset;
  className?: string;
  small?: boolean;
}

/**
 * Khung ảnh 3 tỷ lệ. Preset `square` dùng lớp nền ảnh làm mờ phía sau + ảnh chính `object-contain`
 * để ảnh chụp điện thoại lệch tỷ lệ không bị cắt mất chi tiết sản phẩm.
 */
export default function AdaptiveImageFrame({ src, alt, preset, className = '', small }: FrameProps) {
  const isPh = src.startsWith('ph:');
  return (
    <div className={`relative w-full overflow-hidden bg-neutral-200 ${ASPECT[preset]} ${className}`}>
      {isPh ? (
        <Placeholder src={src} small={small} />
      ) : preset === 'square' ? (
        <>
          <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-xl" />
          <div className="absolute inset-0 bg-white/10 backdrop-blur-sm" />
          <img src={src} alt={alt} loading="lazy" className="relative h-full w-full object-contain" />
        </>
      ) : (
        <img src={src} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      )}
    </div>
  );
}

/** Showcase Modal: ảnh chính lớn + thumbnail góc chụp, thông số, biến thể, thêm giỏ / chốt nhanh. */
export function ShowcaseModal() {
  const { site, viewItem: item, setViewItem, addToCart, setCartOpen, toast } = useShop();
  const [active, setActive] = useState(0);
  const [variant, setVariant] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!item) return;
    setActive(0);
    setQty(1);
    setVariant(defaultVariant(item));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewItem(null);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [item, setViewItem]);

  if (!item) return null;
  const line = { itemId: item.id, name: item.name, price: item.price, qty, variant, image: item.images[0] };

  const add = () => {
    addToCart(line);
    toast(`Đã thêm ${qty} × ${item.name} vào giỏ`);
    setViewItem(null);
  };
  const quickZalo = async () => {
    const ok = await copyText(buildOrderMessage({ shopName: site.brand.name, lines: [{ ...line, key: 'quick' }] }));
    toast(ok ? `Đã copy tin nhắn – dán vào Zalo ${site.brand.zaloDemo} để chốt đơn` : 'Trình duyệt chặn copy, hãy thử lại');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={() => setViewItem(null)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        onClick={(e) => e.stopPropagation()}
        className="relative grid max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl bg-white sm:rounded-2xl md:grid-cols-2"
      >
        <button onClick={() => setViewItem(null)} aria-label="Đóng" className="absolute top-3 right-3 z-10 rounded-full bg-white/90 p-2 shadow">
          <X className="size-5" />
        </button>
        <div className="bg-neutral-50 p-4">
          <AdaptiveImageFrame src={item.images[active]} alt={item.name} preset={site.framePreset} className="rounded-xl" />
          {item.images.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {item.images.slice(0, 4).map((img, i) => (
                <button
                  key={img + i}
                  onClick={() => setActive(i)}
                  className={`overflow-hidden rounded-lg ring-2 ${i === active ? 'ring-[var(--primary)]' : 'ring-transparent opacity-70 hover:opacity-100'}`}
                >
                  <AdaptiveImageFrame src={img} alt={`${item.name} góc ${i + 1}`} preset={site.framePreset} small />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4 p-5">
          <div>
            {item.badge && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-white">{item.badge}</span>}
            <h2 className="mt-2 text-2xl font-bold">{item.name}</h2>
            <p className="mt-1 text-xl font-bold text-[var(--primary)]">
              {formatVnd(item.unitPricePerSqm ?? item.price)}
              {item.unitPricePerSqm && <span className="text-sm font-normal">/m²</span>}
              {item.originalPrice && <span className="ml-2 text-sm font-normal text-neutral-400 line-through">{formatVnd(item.originalPrice)}</span>}
            </p>
            <p className="mt-2 text-sm text-neutral-600">{item.shortDesc}</p>
          </div>
          {item.specs.length > 0 && (
            <dl className="divide-y rounded-xl border text-sm">
              {item.specs.map((s) => (
                <div key={s.label} className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-neutral-500">{s.label}</dt>
                  <dd className="text-right font-medium">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {item.compatibleModels && (
            <p className="text-xs text-neutral-500">
              Tương thích: {item.compatibleModels.map((m) => `${m.brand} ${m.model} (${m.years[0]}–${m.years[m.years.length - 1]})`).join(', ')}
            </p>
          )}
          {item.variants.map((g) => (
            <div key={g.name}>
              <p className="mb-1.5 text-sm font-medium">{g.name}</p>
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => (
                  <button
                    key={o}
                    onClick={() => setVariant((v) => ({ ...v, [g.name]: o }))}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${variant[g.name] === o ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-neutral-300 hover:border-neutral-500'}`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {site.moduleConfig.spa ? (
            <button
              onClick={() => {
                setViewItem(null);
                window.dispatchEvent(new CustomEvent('spa:pick', { detail: item.id }));
              }}
              className="mt-auto rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white"
            >
              Đặt lịch dịch vụ này
            </button>
          ) : (<>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">Số lượng</span>
            <div className="flex items-center rounded-lg border">
              <button aria-label="Giảm" onClick={() => setQty((q) => Math.max(1, q - 1))} className="p-2"><Minus className="size-4" /></button>
              <span className="w-8 text-center">{qty}</span>
              <button aria-label="Tăng" onClick={() => setQty((q) => q + 1)} className="p-2"><Plus className="size-4" /></button>
            </div>
          </div>
          <div className="mt-auto grid gap-2 sm:grid-cols-2">
            <button onClick={add} className="flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white">
              <ShoppingCart className="size-4" /> Thêm vào giỏ
            </button>
            <button onClick={quickZalo} className="flex items-center justify-center gap-2 rounded-xl border-2 border-[var(--primary)] px-4 py-3 font-semibold text-[var(--primary)]">
              <MessageCircle className="size-4" /> Chốt nhanh qua Zalo
            </button>
          </div>
          <button onClick={() => { add(); setCartOpen(true); }} className="text-sm text-neutral-500 underline">
            Thêm & mở giỏ hàng
          </button>
          </>)}
        </div>
      </div>
    </div>
  );
}
