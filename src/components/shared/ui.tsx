import type { ReactNode } from 'react';

export const inputCls =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-neutral-700">{label}</span>
      {children}
    </label>
  );
}

export function Card({ title, icon, children, className = '' }: { title: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 ${className}`}>
      <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-[var(--primary)]">
        {icon}
        {title}
      </h3>
      {children}
    </div>
  );
}

export function ModuleShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

export const primaryBtn =
  'flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-3 font-semibold text-white disabled:opacity-50';
export const outlineBtn =
  'flex items-center justify-center gap-2 rounded-xl border-2 border-[var(--primary)] px-4 py-3 font-semibold text-[var(--primary)]';

/** SĐT giả lập: chấp nhận rỗng hoặc 9–11 chữ số. */
export const isDemoPhone = (s: string) => s.trim() === '' || /^\d{9,11}$/.test(s.replace(/[\s.]/g, ''));
