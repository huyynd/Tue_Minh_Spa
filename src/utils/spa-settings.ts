/**
 * Cài đặt spa do chủ spa tự sửa trên màn hình nhân viên (không cần sửa site-config.json).
 * Lưu trên máy chủ (hoặc localStorage ở chế độ demo) và ghép đè lên site-config khi chạy.
 */
import type { Brand, ProductLine, SiteConfig, SpaResource, SpaResourceType, SpaStaff } from '../types/site-config';

export interface SpaServiceSetting {
  itemId: string;
  name: string;
  price: number;
  durationMin: number;
  resourceType: string;
  aliases: string[];
  /** tắt = tạm ngưng nhận đặt, không xóa lịch cũ */
  active: boolean;
  /** ảnh chủ spa tự chọn, ảnh đầu là ảnh chính; không có = ảnh gốc của web */
  images?: string[];
}

export const MAX_IMAGES = 4;

export type BrandSetting = Pick<Brand, 'name' | 'slogan' | 'phoneDemo' | 'zaloDemo' | 'addressDemo' | 'openingHours'>;

export interface SpaSettings {
  brand: BrandSetting;
  openTime: string;
  closeTime: string;
  slotStepMin: number;
  cleanupMin: number;
  resourceTypes: SpaResourceType[];
  resources: SpaResource[];
  staff: SpaStaff[];
  services: SpaServiceSetting[];
  updatedAt?: string;
}

export const SETTINGS_EVENT = 'spa-settings-changed';
const EXTRA_LINE = 'dich-vu-khac';

/** Cài đặt ban đầu lấy từ site-config.json. */
export function settingsFromSite(site: SiteConfig): SpaSettings {
  const spa = site.moduleConfig.spa!;
  const items = site.productLines.flatMap((l) => l.items);
  const { name, slogan, phoneDemo, zaloDemo, addressDemo, openingHours } = site.brand;
  return {
    brand: { name, slogan, phoneDemo, zaloDemo, addressDemo, openingHours },
    openTime: spa.openTime,
    closeTime: spa.closeTime,
    slotStepMin: spa.slotStepMin,
    cleanupMin: spa.cleanupMin,
    resourceTypes: spa.resourceTypes.map((x) => ({ ...x })),
    resources: spa.resources.map((x) => ({ ...x })),
    staff: spa.staff.map((x) => ({ ...x, skills: [...x.skills] })),
    services: spa.services.map((r) => {
      const it = items.find((i) => i.id === r.itemId);
      return { itemId: r.itemId, name: it?.name ?? r.itemId, price: it?.price ?? 0, durationMin: r.durationMin, resourceType: r.resourceType, aliases: r.aliases ?? [], active: true };
    }),
  };
}

/** Ảnh gốc của dịch vụ trong site-config (bỏ khung màu tạm). */
export const originalImages = (site: SiteConfig, itemId: string) =>
  (site.productLines.flatMap((l) => l.items).find((i) => i.id === itemId)?.images ?? []).filter((s) => !s.startsWith('ph:'));

/** Ghép cài đặt vào site: dịch vụ mới nằm trong nhóm "Dịch vụ khác", dịch vụ tắt bị ẩn khỏi web khách. */
export function applySpaSettings(site: SiteConfig, s: SpaSettings | null): SiteConfig {
  if (!s || !site.moduleConfig.spa) return site;
  const active = s.services.filter((x) => x.active);
  const byId = new Map(active.map((x) => [x.itemId, x]));
  const known = new Set<string>();
  const lines: ProductLine[] = site.productLines.map((l) => ({
    ...l,
    items: l.items
      .filter((i) => {
        known.add(i.id);
        return byId.has(i.id) || !s.services.some((x) => x.itemId === i.id);
      })
      .map((i) => {
        const x = byId.get(i.id);
        return x ? { ...i, name: x.name, price: x.price, images: x.images?.length ? x.images : i.images, specs: i.specs.map((sp) => (sp.label === 'Thời gian' ? { ...sp, value: `${x.durationMin} phút` } : sp)) } : i;
      }),
  }));
  const extra = active.filter((x) => !known.has(x.itemId));
  if (extra.length) {
    lines.push({
      id: EXTRA_LINE,
      name: 'Dịch vụ khác',
      tagline: 'Thêm lựa chọn cho bạn',
      items: extra.map((x) => ({
        id: x.itemId,
        name: x.name,
        price: x.price,
        images: x.images?.length ? x.images : [`ph:${x.name}|${site.theme.primaryColor}|${site.theme.accentColor}`],
        shortDesc: '',
        specs: [{ label: 'Thời gian', value: `${x.durationMin} phút` }],
        variants: [],
      })),
    });
  }
  return {
    ...site,
    brand: { ...site.brand, ...s.brand },
    productLines: lines.filter((l) => l.items.length),
    moduleConfig: {
      ...site.moduleConfig,
      spa: {
        ...site.moduleConfig.spa,
        openTime: s.openTime,
        closeTime: s.closeTime,
        slotStepMin: s.slotStepMin,
        cleanupMin: s.cleanupMin,
        resourceTypes: s.resourceTypes,
        resources: s.resources,
        staff: s.staff,
        services: active.map((x) => ({ itemId: x.itemId, durationMin: x.durationMin, resourceType: x.resourceType, aliases: x.aliases })),
      },
    },
  };
}

/** Kiểm tra trước khi lưu; trả về danh sách lỗi tiếng Việt (rỗng = hợp lệ). */
export function validateSettings(s: SpaSettings): string[] {
  const err: string[] = [];
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!s.brand.name.trim()) err.push('Thiếu tên spa');
  if (!hhmm.test(s.openTime) || !hhmm.test(s.closeTime) || s.openTime >= s.closeTime) err.push('Giờ mở/đóng cửa không hợp lệ');
  if (![15, 30, 60].includes(s.slotStepMin)) err.push('Bước giờ chỉ nhận 15, 30 hoặc 60 phút');
  if (s.cleanupMin < 0 || s.cleanupMin > 60) err.push('Thời gian dọn giường từ 0 đến 60 phút');
  if (!s.resources.length) err.push('Cần ít nhất 1 giường/ghế');
  if (!s.staff.length) err.push('Cần ít nhất 1 nhân viên');
  const types = new Set(s.resourceTypes.map((t) => t.id));
  for (const r of s.resources) if (!r.name.trim() || !types.has(r.type)) err.push(`Giường/ghế "${r.name || '(chưa đặt tên)'}" thiếu tên hoặc loại`);
  for (const st of s.staff) if (!st.name.trim()) err.push('Có nhân viên chưa có tên');
  for (const x of s.services) {
    if (!x.name.trim()) err.push('Có dịch vụ chưa có tên');
    if (!(x.durationMin >= 5 && x.durationMin <= 480)) err.push(`"${x.name}": thời gian 5–480 phút`);
    if (!(x.price >= 0)) err.push(`"${x.name}": giá không hợp lệ`);
    if (!types.has(x.resourceType)) err.push(`"${x.name}": chưa chọn loại giường/ghế`);
    if (x.active && !s.staff.some((st) => st.skills.includes(x.itemId))) err.push(`"${x.name}": chưa có nhân viên nào làm được`);
    if (x.active && !s.resources.some((r) => r.type === x.resourceType)) err.push(`"${x.name}": chưa có giường/ghế loại này`);
  }
  if (!s.services.some((x) => x.active)) err.push('Cần ít nhất 1 dịch vụ đang nhận đặt');
  return err;
}

/** Mã ngắn không dấu cho id mới. */
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
