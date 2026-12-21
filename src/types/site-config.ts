export type IndustryId = 'fnb-restaurant' | 'fashion-retail' | 'auto-parts' | 'cleaning-service' | 'spa-beauty';
export type FramePreset = 'portrait' | 'square' | 'landscape';
export type ActiveModule = 'FoodMenu' | 'FashionGrid' | 'AutoFinder' | 'ServiceQuote' | 'SpaBooking';
export type BackgroundStyle = 'warm' | 'minimal' | 'metal' | 'fresh';

export interface Theme {
  primaryColor: string;
  accentColor: string;
  backgroundStyle: BackgroundStyle;
}

export interface Brand {
  name: string;
  slogan: string;
  description: string;
  phoneDemo: string;
  zaloDemo: string;
  addressDemo: string;
  openingHours: string;
}

export interface Hero {
  title: string;
  subtitle: string;
  ctaLabel: string;
  secondaryCtaLabel?: string;
}

export interface Spec {
  label: string;
  value: string;
}

export interface VariantGroup {
  name: string;
  options: string[];
}

export interface CompatibleModel {
  brand: string;
  model: string;
  years: number[];
}

/** Ảnh: đường dẫn `/products/sp-01.jpg` hoặc placeholder `ph:Nhãn|#màu1|#màu2`. */
export type ImageSrc = string;

export interface ProductItem {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  badge?: string;
  images: ImageSrc[];
  shortDesc: string;
  specs: Spec[];
  variants: VariantGroup[];
  compatibleModels?: CompatibleModel[];
  unitPricePerSqm?: number;
}

export interface ProductLine {
  id: string;
  name: string;
  tagline: string;
  bannerImage?: ImageSrc;
  items: ProductItem[];
}

export interface FoodModuleConfig {
  tasteNotes: string[];
  toppings: { name: string; price: number }[];
  prepTimeMinutes: number;
  maxGuests: number;
  bookingSlots: string[];
}

export interface SizeRule {
  size: string;
  heightMin: number;
  heightMax: number;
  weightMin: number;
  weightMax: number;
}

export interface FashionModuleConfig {
  sizeChart: SizeRule[];
  sizeNote: string;
}

export interface AutoModuleConfig {
  carBrands: { brand: string; models: { name: string; years: number[] }[] }[];
  warrantyNote: string;
  installSlots: string[];
  garageAddressDemo: string;
}

export interface RoomPackage {
  id: string;
  name: string;
  rooms: number;
  price: number;
  durationHours: number;
}

export interface CleaningModuleConfig {
  minArea: number;
  maxArea: number;
  areaStep: number;
  roomPackages: RoomPackage[];
  timeSlots: string[];
  processSteps: string[];
  commitments: string[];
}

/** Spa: mỗi dịch vụ cần 1 nhân viên có kỹ năng + 1 chỗ (giường/ghế) đúng loại trong suốt thời gian làm. */
export interface SpaResourceType {
  id: string;
  name: string;
}

export interface SpaResource {
  id: string;
  name: string;
  type: string;
}

export interface SpaStaff {
  id: string;
  name: string;
  /** id dịch vụ (ProductItem.id) nhân viên làm được */
  skills: string[];
}

export interface SpaServiceRule {
  itemId: string;
  durationMin: number;
  resourceType: string;
  /** cách gọi khác để nhận giọng nói, vd ["mát xa", "massage body"] */
  aliases?: string[];
}

export interface SpaModuleConfig {
  openTime: string;
  closeTime: string;
  slotStepMin: number;
  /** phút dọn giường/ghế sau mỗi lượt */
  cleanupMin: number;
  resourceTypes: SpaResourceType[];
  resources: SpaResource[];
  staff: SpaStaff[];
  services: SpaServiceRule[];
  commitments: string[];
}

export interface ModuleConfig {
  spa?: SpaModuleConfig;
  food?: FoodModuleConfig;
  fashion?: FashionModuleConfig;
  auto?: AutoModuleConfig;
  cleaning?: CleaningModuleConfig;
}

export interface SiteConfig {
  industry: IndustryId;
  activeModule: ActiveModule;
  framePreset: FramePreset;
  theme: Theme;
  brand: Brand;
  hero: Hero;
  productLines: ProductLine[];
  moduleConfig: ModuleConfig;
}

export interface SiteConfigFile {
  demoNotice: string;
  activeIndustry: IndustryId;
  sites: SiteConfig[];
}

export const INDUSTRY_LABELS: Record<IndustryId, string> = {
  'fnb-restaurant': 'Nhà hàng / Ăn uống',
  'fashion-retail': 'Thời trang',
  'auto-parts': 'Phụ kiện ô tô',
  'cleaning-service': 'Dịch vụ vệ sinh',
  'spa-beauty': 'Spa / Làm đẹp',
};

const INDUSTRIES = Object.keys(INDUSTRY_LABELS) as IndustryId[];
const MODULES: ActiveModule[] = ['FoodMenu', 'FashionGrid', 'AutoFinder', 'ServiceQuote', 'SpaBooking'];
const PRESETS: FramePreset[] = ['portrait', 'square', 'landscape'];

/** Kiểm tra tối thiểu khi nạp JSON: báo lỗi rõ ràng thay vì vỡ giao diện. */
export function parseSiteConfigFile(raw: unknown): SiteConfigFile {
  const fail = (msg: string): never => {
    throw new Error(`site-config.json không hợp lệ: ${msg}`);
  };
  const f = raw as SiteConfigFile;
  if (!f || !Array.isArray(f.sites) || f.sites.length === 0) fail('thiếu "sites"');
  if (!INDUSTRIES.includes(f.activeIndustry)) fail(`activeIndustry "${String(f.activeIndustry)}"`);
  const ids = new Set<string>();
  for (const s of f.sites) {
    if (!INDUSTRIES.includes(s.industry)) fail(`industry "${String(s.industry)}"`);
    if (!MODULES.includes(s.activeModule)) fail(`activeModule "${String(s.activeModule)}"`);
    if (!PRESETS.includes(s.framePreset)) fail(`framePreset "${String(s.framePreset)}"`);
    for (const line of s.productLines) {
      for (const item of line.items) {
        if (ids.has(`${s.industry}/${item.id}`)) fail(`trùng id sản phẩm "${item.id}"`);
        ids.add(`${s.industry}/${item.id}`);
        if (typeof item.price !== 'number') fail(`giá của "${item.id}"`);
        if (!item.images?.length) fail(`"${item.id}" chưa có ảnh`);
        for (const img of item.images) {
          if (/^(https?:)?\/\//i.test(img)) fail(`ảnh ngoài không được phép: ${img}`);
        }
      }
    }
  }
  return f;
}
