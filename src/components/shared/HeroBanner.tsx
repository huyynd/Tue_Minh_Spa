import { ArrowRight, Clock, MapPin } from 'lucide-react';
import { useShop } from '../../utils/shop-context';

export default function HeroBanner() {
  const { site } = useShop();
  const { hero, brand } = site;
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section
      className="relative overflow-hidden text-white"
      style={{ background: `linear-gradient(135deg, var(--primary) 0%, color-mix(in srgb, var(--primary) 55%, var(--accent)) 100%)` }}
    >
      <svg aria-hidden className="absolute inset-0 h-full w-full opacity-15" preserveAspectRatio="none" viewBox="0 0 400 200">
        <circle cx="340" cy="30" r="90" fill="white" />
        <circle cx="40" cy="190" r="70" fill="white" />
      </svg>
      <div className="relative mx-auto max-w-6xl px-4 py-14 sm:py-20">
        <p className="mb-3 inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-medium">{brand.slogan}</p>
        <h1 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">{hero.title}</h1>
        <p className="mt-4 max-w-xl text-base text-white/90 sm:text-lg">{hero.subtitle}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            onClick={() => scrollTo('module')}
            className="flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-[var(--primary)] shadow-lg hover:shadow-xl"
          >
            {hero.ctaLabel} <ArrowRight className="size-4" />
          </button>
          {hero.secondaryCtaLabel && (
            <button onClick={() => scrollTo('module')} className="rounded-xl border border-white/60 px-5 py-3 font-semibold hover:bg-white/10">
              {hero.secondaryCtaLabel}
            </button>
          )}
        </div>
        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/85">
          <span className="flex items-center gap-1.5"><MapPin className="size-4" /> {brand.addressDemo}</span>
          <span className="flex items-center gap-1.5"><Clock className="size-4" /> {brand.openingHours}</span>
        </div>
      </div>
    </section>
  );
}
