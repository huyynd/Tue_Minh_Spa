import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import rawConfig from './data/site-config.json';
import { parseSiteConfigFile, type ActiveModule, type BackgroundStyle, type IndustryId } from './types/site-config';
import { ShopProvider } from './utils/shop-context';
import { loadIndustryOverride, saveIndustryOverride } from './utils/storage';
import Header from './components/shared/Header';
import HeroBanner from './components/shared/HeroBanner';
import ProductLineSection from './components/shared/ProductLineSection';
import CartDrawer from './components/shared/CartDrawer';
import AdminDemoView from './components/shared/AdminDemoView';
import { ShowcaseModal } from './components/shared/AdaptiveImageFrame';
import FoodMenu from './components/modules/FoodMenu';
import FashionGrid from './components/modules/FashionGrid';
import AutoFinder from './components/modules/AutoFinder';
import ServiceQuote from './components/modules/ServiceQuote';
import SpaBooking from './components/modules/SpaBooking';
import SpaStaffScreen from './components/shared/SpaStaffScreen';
import { getSpaApi } from './utils/spa-api';
import { applySpaSettings, SETTINGS_EVENT, type SpaSettings } from './utils/spa-settings';

/** VITE_LIVE_SITE=1 khi build cho khách thật: chỉ 1 ngành (activeIndustry), bỏ dải chữ DEMO và nút đổi ngành. */
const LIVE = import.meta.env.VITE_LIVE_SITE === '1';
const config = (() => {
  const c = parseSiteConfigFile(rawConfig);
  return LIVE ? { ...c, demoNotice: '', sites: c.sites.filter((s) => s.industry === c.activeIndustry) } : c;
})();

const BACKGROUNDS: Record<BackgroundStyle, string> = {
  warm: 'bg-orange-50/60',
  minimal: 'bg-stone-50',
  metal: 'bg-slate-100',
  fresh: 'bg-sky-50/70',
};

const MODULES: Record<ActiveModule, () => React.JSX.Element | null> = {
  FoodMenu,
  FashionGrid,
  AutoFinder,
  ServiceQuote,
  SpaBooking,
};

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  if (hash.startsWith('#/admin/all')) return 'admin-all';
  return hash.startsWith('#/admin') ? 'admin' : 'shop';
}

export default function App() {
  const route = useHashRoute();
  const [industry, setIndustry] = useState<IndustryId>(() => {
    const o = loadIndustryOverride();
    return o && config.sites.some((s) => s.industry === o) ? o : config.activeIndustry;
  });
  // Cài đặt chủ spa tự sửa (dịch vụ, giá, nhân viên, giường…) ghép đè lên site-config.json
  const [spaSettings, setSpaSettings] = useState<SpaSettings | null>(null);
  useEffect(() => {
    const load = () => void getSpaApi().then((a) => a.getSettings()).then(setSpaSettings, () => undefined);
    load();
    window.addEventListener(SETTINGS_EVENT, load);
    return () => window.removeEventListener(SETTINGS_EVENT, load);
  }, []);
  const site = useMemo(
    () => applySpaSettings(config.sites.find((s) => s.industry === industry) ?? config.sites[0], spaSettings),
    [industry, spaSettings],
  );
  const spaSite = useMemo(() => {
    const s = config.sites.find((x) => x.moduleConfig.spa);
    return s && applySpaSettings(s, spaSettings);
  }, [spaSettings]);

  const changeIndustry = (id: IndustryId) => {
    saveIndustryOverride(id);
    setIndustry(id);
    window.scrollTo({ top: 0 });
  };

  // Thêm vào màn hình chính: web khách → icon "Đặt lịch"; màn hình spa → icon "Lịch spa" mở thẳng #/admin
  useEffect(() => {
    const staff = route !== 'shop';
    const set = (id: string, attr: string, v: string) => document.getElementById(id)?.setAttribute(attr, v);
    set('app-manifest', 'href', staff ? '/manifest-spa.webmanifest' : '/manifest-khach.webmanifest');
    set('app-icon', 'href', staff ? '/icons/spa-180.png' : '/icons/khach-180.png');
    set('app-title', 'content', staff ? 'Lịch spa' : 'Đặt lịch');
    set('app-theme', 'content', staff ? '#0d9488' : site.theme.primaryColor);
  }, [route, site.theme.primaryColor]);

  useEffect(() => {
    document.title = `${site.brand.name} – ${site.brand.slogan}`;
  }, [site]);

  const vars = { '--primary': site.theme.primaryColor, '--accent': site.theme.accentColor } as CSSProperties;
  const Module = MODULES[site.activeModule];

  // Màn hình spa: khi đang xem ngành spa (hoặc web chỉ có 1 site spa)
  if (route === 'admin' && spaSite && (site.moduleConfig.spa || config.sites.length === 1)) {
    return (
      <div style={{ '--primary': spaSite.theme.primaryColor, '--accent': spaSite.theme.accentColor } as CSSProperties} className="min-h-screen bg-neutral-100 text-neutral-900">
        <SpaStaffScreen site={spaSite} baseSite={config.sites.find((s) => s.industry === spaSite.industry)!} />
      </div>
    );
  }

  if (route === 'admin' || route === 'admin-all') {
    return (
      <div style={vars} className="min-h-screen bg-neutral-100 text-neutral-900">
        <AdminDemoView sites={config.sites} />
      </div>
    );
  }

  return (
    <div style={vars} className={`min-h-screen text-neutral-900 ${BACKGROUNDS[site.theme.backgroundStyle]}`}>
      <ShopProvider key={site.industry} site={site}>
        {config.demoNotice && <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-medium text-amber-950">{config.demoNotice}</div>}
        <Header industries={config.sites.map((s) => s.industry)} onIndustryChange={changeIndustry} live={LIVE} />
        <main>
          <HeroBanner />
          <section id="module" className="scroll-mt-20">
            <Module />
          </section>
          <ProductLineSection />
        </main>
        <footer className="mt-16 bg-neutral-900 px-4 py-10 text-sm text-neutral-300">
          <div className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-3">
            <div>
              <p className="text-base font-semibold text-white">{site.brand.name}</p>
              <p className="mt-1">{site.brand.description}</p>
            </div>
            <div className="space-y-1">
              <p>Địa chỉ: {site.brand.addressDemo}</p>
              <p>Giờ mở cửa: {site.brand.openingHours}</p>
            </div>
            <div className="space-y-1">
              <p>Hotline{LIVE ? '' : ' (demo)'}: {site.brand.phoneDemo}</p>
              <p>Zalo{LIVE ? '' : ' (demo)'}: {site.brand.zaloDemo}</p>
              {!LIVE && <p className="text-xs text-neutral-500">Giá hiển thị là giá tham khảo – dữ liệu demo.</p>}
            </div>
          </div>
        </footer>
        <CartDrawer />
        <ShowcaseModal />
      </ShopProvider>
    </div>
  );
}
