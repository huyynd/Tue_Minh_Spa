import { useEffect, useState, type ReactNode } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import type { SiteConfig } from '../../types/site-config';
import { apiErrorText, type SpaApi } from '../../utils/spa-api';
import SpaAccounts from './SpaAccounts';
import ServiceImages from './ServiceImages';
import { newId, originalImages, settingsFromSite, validateSettings, type SpaSettings } from '../../utils/spa-settings';

const input = 'w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-[var(--primary)]';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <h3 className="font-bold">{title}</h3>
      {hint && <p className="mb-2 text-xs text-neutral-500">{hint}</p>}
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

const Label = ({ t, children }: { t: string; children: ReactNode }) => (
  <label className="block text-xs text-neutral-500">
    {t}
    {children}
  </label>
);

/** Chủ spa tự sửa: thông tin spa, giờ mở cửa, loại chỗ, giường/ghế, nhân viên & kỹ năng, dịch vụ & giá. */
export default function SpaSettingsEditor({ api, site, baseSite }: { api: SpaApi; site: SiteConfig; baseSite: SiteConfig }) {
  const [s, setS] = useState<SpaSettings | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    void api.getSettings().then((x) => setS(x ?? settingsFromSite(site)), () => setS(settingsFromSite(site)));
    // chỉ nạp 1 lần khi mở tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  if (!s) return <p className="p-6 text-center text-neutral-500">Đang tải cài đặt…</p>;

  const up = (patch: Partial<SpaSettings>) => {
    setS({ ...s, ...patch });
    setDirty(true);
    setMsg('');
  };

  // tải ảnh mất vài giây: ghép vào bản mới nhất để không mất phần vừa gõ trong lúc chờ
  const setImages = (itemId: string, images: string[] | undefined) => {
    setS((cur) => cur && { ...cur, services: cur.services.map((y) => (y.itemId === itemId ? { ...y, images } : y)) });
    setDirty(true);
    setMsg('');
  };

  const save = async () => {
    const e = validateSettings(s);
    setErrors(e);
    if (e.length) return;
    try {
      await api.saveSettings(s);
      setDirty(false);
      setMsg('Đã lưu. Web khách cập nhật ngay.');
    } catch (x) {
      setMsg(apiErrorText(x));
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <Section title="Thông tin spa" hint="Hiện trên web cho khách xem.">
        <div className="grid gap-2 sm:grid-cols-2">
          <Label t="Tên spa"><input className={input} value={s.brand.name} onChange={(e) => up({ brand: { ...s.brand, name: e.target.value } })} /></Label>
          <Label t="Khẩu hiệu"><input className={input} value={s.brand.slogan} onChange={(e) => up({ brand: { ...s.brand, slogan: e.target.value } })} /></Label>
          <Label t="Hotline"><input className={input} inputMode="tel" value={s.brand.phoneDemo} onChange={(e) => up({ brand: { ...s.brand, phoneDemo: e.target.value } })} /></Label>
          <Label t="Zalo"><input className={input} inputMode="tel" value={s.brand.zaloDemo} onChange={(e) => up({ brand: { ...s.brand, zaloDemo: e.target.value } })} /></Label>
          <Label t="Địa chỉ"><input className={input} value={s.brand.addressDemo} onChange={(e) => up({ brand: { ...s.brand, addressDemo: e.target.value } })} /></Label>
          <Label t="Giờ mở cửa (chữ hiển thị)"><input className={input} value={s.brand.openingHours} onChange={(e) => up({ brand: { ...s.brand, openingHours: e.target.value } })} /></Label>
        </div>
      </Section>

      <Section title="Giờ nhận lịch">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Label t="Mở cửa"><input type="time" className={input} value={s.openTime} onChange={(e) => up({ openTime: e.target.value })} /></Label>
          <Label t="Đóng cửa"><input type="time" className={input} value={s.closeTime} onChange={(e) => up({ closeTime: e.target.value })} /></Label>
          <Label t="Mỗi khung giờ">
            <select className={input} value={s.slotStepMin} onChange={(e) => up({ slotStepMin: Number(e.target.value) })}>
              {[15, 30, 60].map((n) => <option key={n} value={n}>{n} phút</option>)}
            </select>
          </Label>
          <Label t="Dọn giường sau mỗi khách"><input type="number" min={0} max={60} className={input} value={s.cleanupMin} onChange={(e) => up({ cleanupMin: Number(e.target.value) })} /></Label>
        </div>
      </Section>

      <Section title="Loại chỗ làm" hint="Ví dụ: Giường massage, Giường gội, Ghế nail.">
        {s.resourceTypes.map((t, i) => (
          <div key={t.id} className="flex gap-2">
            <input className={input} value={t.name} onChange={(e) => up({ resourceTypes: s.resourceTypes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <button
              onClick={() => (s.resources.some((r) => r.type === t.id) || s.services.some((x) => x.resourceType === t.id) ? alert('Loại này đang được dùng cho giường hoặc dịch vụ.') : up({ resourceTypes: s.resourceTypes.filter((_, j) => j !== i) }))}
              className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Xóa loại"
            ><Trash2 className="size-4" /></button>
          </div>
        ))}
        <AddBtn onClick={() => up({ resourceTypes: [...s.resourceTypes, { id: newId('loai'), name: 'Loại mới' }] })}>Thêm loại chỗ</AddBtn>
      </Section>

      <Section title={`Giường / ghế (${s.resources.length})`}>
        {s.resources.map((r, i) => (
          <div key={r.id} className="flex gap-2">
            <input className={input} value={r.name} onChange={(e) => up({ resources: s.resources.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <select className={`${input} max-w-[45%]`} value={r.type} onChange={(e) => up({ resources: s.resources.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)) })}>
              {s.resourceTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <button onClick={() => confirm(`Xóa "${r.name}"? Lịch cũ trên giường này vẫn giữ.`) && up({ resources: s.resources.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Xóa"><Trash2 className="size-4" /></button>
          </div>
        ))}
        <AddBtn onClick={() => up({ resources: [...s.resources, { id: newId('cho'), name: `Chỗ ${s.resources.length + 1}`, type: s.resourceTypes[0]?.id ?? '' }] })}>Thêm giường / ghế</AddBtn>
      </Section>

      <Section title={`Dịch vụ (${s.services.filter((x) => x.active).length} đang nhận)`} hint="Tắt “Nhận đặt” để tạm ngưng một dịch vụ. “Cách gọi khác” giúp nhận giọng nói, cách nhau bằng dấu phẩy.">
        {s.services.map((x, i) => {
          const set = (p: Partial<typeof x>) => up({ services: s.services.map((y, j) => (j === i ? { ...y, ...p } : y)) });
          return (
            <div key={x.itemId} className={`space-y-2 rounded-xl border p-3 ${x.active ? '' : 'opacity-60'}`}>
              <div className="flex items-center gap-2">
                <input className={`${input} font-medium`} value={x.name} onChange={(e) => set({ name: e.target.value })} />
                <label className="flex shrink-0 items-center gap-1 text-xs"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={x.active} onChange={(e) => set({ active: e.target.checked })} />Nhận đặt</label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Label t="Giá (đ)"><input type="number" min={0} step={10000} className={input} value={x.price} onChange={(e) => set({ price: Number(e.target.value) })} /></Label>
                <Label t="Thời gian (phút)"><input type="number" min={5} step={5} className={input} value={x.durationMin} onChange={(e) => set({ durationMin: Number(e.target.value) })} /></Label>
                <Label t="Làm tại">
                  <select className={input} value={x.resourceType} onChange={(e) => set({ resourceType: e.target.value })}>
                    {s.resourceTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </Label>
              </div>
              <ServiceImages api={api} images={x.images} original={originalImages(baseSite, x.itemId)} onChange={(images) => setImages(x.itemId, images)} />
              {/* defaultValue: nếu ghép lại chữ sau mỗi phím thì không gõ được dấu phẩy, dấu cách */}
              <Label t="Cách gọi khác"><input className={input} defaultValue={x.aliases.join(', ')} onChange={(e) => set({ aliases: e.target.value.split(',').map((a) => a.trim()).filter(Boolean) })} placeholder="mát xa, massage" /></Label>
            </div>
          );
        })}
        <AddBtn onClick={() => up({ services: [...s.services, { itemId: newId('dv'), name: 'Dịch vụ mới', price: 200000, durationMin: 60, resourceType: s.resourceTypes[0]?.id ?? '', aliases: [], active: true }] })}>Thêm dịch vụ</AddBtn>
      </Section>

      <Section title={`Nhân viên (${s.staff.length})`} hint="Đánh dấu những dịch vụ mỗi người làm được. Hệ thống chỉ xếp đúng người.">
        {s.staff.map((st, i) => (
          <div key={st.id} className="rounded-xl border p-3">
            <div className="flex gap-2">
              <input className={`${input} font-medium`} value={st.name} onChange={(e) => up({ staff: s.staff.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <button onClick={() => confirm(`Xóa ${st.name}? Lịch cũ vẫn giữ. Nếu người này nghỉ việc, nhớ khoá cả tài khoản đăng nhập ở cuối trang.`) && up({ staff: s.staff.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Xóa"><Trash2 className="size-4" /></button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {s.services.filter((x) => x.active).map((x) => {
                const on = st.skills.includes(x.itemId);
                return (
                  <button
                    key={x.itemId}
                    onClick={() => up({ staff: s.staff.map((y, j) => (j === i ? { ...y, skills: on ? y.skills.filter((k) => k !== x.itemId) : [...y.skills, x.itemId] } : y)) })}
                    className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'border-neutral-200 text-neutral-500'}`}
                  >
                    {on ? '✓ ' : ''}{x.name}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <AddBtn onClick={() => up({ staff: [...s.staff, { id: newId('nv'), name: `KTV mới`, skills: [] }] })}>Thêm nhân viên</AddBtn>
      </Section>

      <p className="text-xs text-neutral-500">Loại chỗ đang có: {s.resourceTypes.map((t) => `${t.name} (${s.resources.filter((r) => r.type === t.id).length})`).join(', ') || '–'}</p>

      {errors.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-xl bg-red-50 p-3 pl-7 text-sm text-red-700">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <div className="sticky bottom-20 z-20 flex items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-black/5 backdrop-blur">
        <button onClick={save} disabled={!dirty} className="flex items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 font-semibold text-white disabled:opacity-50">
          <Save className="size-4" /> Lưu cài đặt
        </button>
        <span className="text-sm text-neutral-600">{msg || (dirty ? 'Có thay đổi chưa lưu' : 'Chưa có thay đổi')}</span>
      </div>
      {api.accounts && <SpaAccounts accounts={api.accounts} staffNames={s.staff.map((x) => x.name)} />}
    </div>
  );
}

function AddBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 rounded-lg border border-dashed border-neutral-400 px-3 py-1.5 text-sm text-neutral-600 hover:bg-neutral-50">
      <Plus className="size-4" /> {children}
    </button>
  );
}
