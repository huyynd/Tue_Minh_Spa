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

const config = parseSiteConfigFile(rawConfig);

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
};

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.startsWith('#/admin') ? 'admin' : 'shop';
}

export default function App() {
  const route = useHashRoute();
  const [industry, setIndustry] = useState<IndustryId>(() => {
    const o = loadIndustryOverride();
    return o && config.sites.some((s) => s.industry === o) ? o : config.activeIndustry;
  });
  const site = useMemo(
    () => config.sites.find((s) => s.industry === industry) ?? config.sites[0],
    [industry],
  );

  const changeIndustry = (id: IndustryId) => {
    saveIndustryOverride(id);
    setIndustry(id);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    document.title = `${site.brand.name} – ${site.brand.slogan}`;
  }, [site]);

  const vars = { '--primary': site.theme.primaryColor, '--accent': site.theme.accentColor } as CSSProperties;
  const Module = MODULES[site.activeModule];

  if (route === 'admin') {
    return (
      <div style={vars} className="min-h-screen bg-neutral-100 text-neutral-900">
        <AdminDemoView sites={config.sites} />
      </div>
    );
  }

  return (
    <div style={vars} className={`min-h-screen text-neutral-900 ${BACKGROUNDS[site.theme.backgroundStyle]}`}>
      <ShopProvider key={site.industry} site={site}>
        <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-medium text-amber-950">{config.demoNotice}</div>
        <Header industries={config.sites.map((s) => s.industry)} onIndustryChange={changeIndustry} />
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
              <p>Hotline (demo): {site.brand.phoneDemo}</p>
              <p>Zalo (demo): {site.brand.zaloDemo}</p>
              <p className="text-xs text-neutral-500">Giá hiển thị là giá tham khảo – dữ liệu demo.</p>
            </div>
          </div>
        </footer>
        <CartDrawer />
        <ShowcaseModal />
      </ShopProvider>
    </div>
  );
}
