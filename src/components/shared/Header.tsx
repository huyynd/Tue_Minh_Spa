import { LayoutDashboard, Phone, ShoppingBag } from 'lucide-react';
import { INDUSTRY_LABELS, type IndustryId } from '../../types/site-config';
import { useShop } from '../../utils/shop-context';
import { cartCount } from '../../utils/storage';

export const SELECT_LINE_EVENT = 'presale:select-line';

interface Props {
  industries: IndustryId[];
  onIndustryChange: (id: IndustryId) => void;
  /** web thật của khách: ẩn nút vào trang quản lý */
  live?: boolean;
}

export default function Header({ industries, onIndustryChange, live }: Props) {
  const { site, cart, setCartOpen } = useShop();
  const count = cartCount(cart);

  const goLine = (id: string) => window.dispatchEvent(new CustomEvent(SELECT_LINE_EVENT, { detail: id }));

  return (
    <header className="sticky top-0 z-40 border-b border-black/5 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="min-w-0 text-left">
          <p className="truncate text-lg font-bold text-[var(--primary)]">{site.brand.name}</p>
          <p className="hidden truncate text-xs text-neutral-500 sm:block">{site.brand.slogan}</p>
        </button>
        <div className="ml-auto flex items-center gap-2">
          {industries.length > 1 && (
            <select
              aria-label="Đổi ngành demo"
              value={site.industry}
              onChange={(e) => onIndustryChange(e.target.value as IndustryId)}
              className="max-w-[9.5rem] rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs sm:max-w-none"
            >
              {industries.map((id) => (
                <option key={id} value={id}>
                  Ngành: {INDUSTRY_LABELS[id]}
                </option>
              ))}
            </select>
          )}
          <span className="hidden items-center gap-1 text-sm text-neutral-600 md:flex">
            <Phone className="size-4" /> {site.brand.phoneDemo}
          </span>
          {!live && <a
            href="#/admin"
            className="flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50"
          >
            <LayoutDashboard className="size-4" />
            <span className="hidden sm:inline">Demo Admin</span>
          </a>}
          {!site.moduleConfig.spa && <button
            onClick={() => setCartOpen(true)}
            className="relative flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-sm font-medium text-white"
          >
            <ShoppingBag className="size-4" />
            <span className="hidden sm:inline">Giỏ hàng</span>
            {count > 0 && (
              <span className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
                {count}
              </span>
            )}
          </button>}
        </div>
      </div>
      <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2 text-sm">
        {site.productLines.map((l) => (
          <button
            key={l.id}
            onClick={() => goLine(l.id)}
            className="shrink-0 rounded-full px-3 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-[var(--primary)]"
          >
            {l.name}
          </button>
        ))}
      </nav>
    </header>
  );
}
