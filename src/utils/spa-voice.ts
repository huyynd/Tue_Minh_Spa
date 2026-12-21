/**
 * Hiểu câu nói tiếng Việt để điền nhanh form đặt lịch, ví dụ:
 *  "Chị Lan 0901 234 567 massage body với gội đầu 3 giờ chiều mai, lực nhẹ"
 *  "Anh Minh không chín không một hai ba bốn năm sáu bảy, làm nail tay thứ bảy 10 giờ rưỡi, KTV Hoa"
 */
import type { ProductItem, SpaModuleConfig } from '../types/site-config';
import { normPhone, todayIso, type Pressure } from './storage';

export interface VoiceResult {
  phone?: string;
  name?: string;
  itemIds: string[];
  date?: string;
  time?: number;
  pressure?: Pressure;
  staffId?: string;
}

/** Bỏ dấu từng ký tự (giữ nguyên độ dài chuỗi để cắt lại được bản có dấu). */
export const fold = (s: string) =>
  [...s.toLowerCase()].map((c) => (c === 'đ' ? 'd' : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')[0] ?? c)).join('');

const DIGIT_WORDS: Record<string, string> = {
  khong: '0', linh: '0', mot: '1', hai: '2', ba: '3', bon: '4', tu: '4', nam: '5', sau: '6', bay: '7', tam: '8', chin: '9',
};

/** Đổi chuỗi số đọc bằng chữ ("không chín không…") thành chữ số khi đủ dài để là SĐT. */
function spokenDigits(folded: string): string {
  const words = folded.split(/\s+/);
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length >= 9) out.push(run.map((w) => DIGIT_WORDS[w] ?? w).join(''));
    else out.push(...run);
    run = [];
  };
  for (const w of words) {
    if (DIGIT_WORDS[w] !== undefined || /^\d+$/.test(w)) run.push(w);
    else {
      flush();
      out.push(w);
    }
  }
  flush();
  return out.join(' ');
}

const STOP = new Set(['so', 'sdt', 'dien', 'thoai', 'dat', 'lam', 'massage', 'mat', 'xa', 'goi', 'nail', 'son', 'luc', 'ngay', 'hom', 'gio', 'h', 'sang', 'trua', 'chieu', 'toi', 'ktv', 'voi', 'va', 'luc', 'can', 'muon', 'cho', 'la']);
const HONORIFIC = ['chi', 'anh', 'em', 'co', 'ba', 'ong', 'bac', 'chu', 'di', 'ban'];

const pad = (n: number) => String(n).padStart(2, '0');
function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const WEEKDAYS: [RegExp, number][] = [
  [/chu nhat|cn\b/, 0], [/thu (hai|2)\b/, 1], [/thu (ba|3)\b/, 2], [/thu (tu|4)\b/, 3], [/thu (nam|5)\b/, 4], [/thu (sau|6)\b/, 5], [/thu (bay|7)\b/, 6],
];

export function parseVoice(text: string, cfg: SpaModuleConfig, items: ProductItem[], today = todayIso()): VoiceResult {
  const raw = text.replace(/\s+/g, ' ').trim();
  const f = fold(raw);
  const r: VoiceResult = { itemIds: [] };

  // SĐT: chữ số (có thể cách nhau bởi dấu cách/chấm) hoặc đọc bằng chữ
  const digitsText = spokenDigits(f.replace(/[.,]/g, ' '));
  const pm = digitsText.replace(/(\d)[\s.-]+(?=\d)/g, '$1').match(/(?:\+?84|0)\d{8,10}/);
  if (pm) {
    const p = normPhone(pm[0]);
    if (p.length >= 9 && p.length <= 11) r.phone = p;
  }

  // Dịch vụ: theo aliases trong cấu hình hoặc tên dịch vụ; chọn khớp dài nhất, giữ thứ tự nói
  const hits: { id: string; at: number; len: number }[] = [];
  for (const rule of cfg.services) {
    const item = items.find((i) => i.id === rule.itemId);
    const keys = [...(rule.aliases ?? []), item?.name ?? ''].map(fold).filter(Boolean);
    for (const k of keys) {
      const at = f.indexOf(k);
      if (at >= 0) hits.push({ id: rule.itemId, at, len: k.length });
    }
  }
  hits.sort((a, b) => b.len - a.len);
  const taken: [number, number][] = [];
  for (const h of hits) {
    if (r.itemIds.includes(h.id)) continue;
    if (taken.some(([s, e]) => h.at < e && s < h.at + h.len)) continue; // đã bị cụm dài hơn chiếm
    taken.push([h.at, h.at + h.len]);
    r.itemIds.push(h.id);
  }
  r.itemIds.sort((a, b) => (hits.find((h) => h.id === a)?.at ?? 0) - (hits.find((h) => h.id === b)?.at ?? 0));

  // Ngày
  if (/hom nay/.test(f)) r.date = today;
  else if (/ngay kia|ngay mot/.test(f)) r.date = addDays(today, 2);
  // "mai" cũng có thể là tên (chị Mai) → chỉ hiểu là ngày khi đi kèm buổi / giờ
  else if (/ngay mai|\bmai (sang|trua|chieu|toi|luc|\d)|(sang|trua|chieu|toi) mai\b/.test(f)) r.date = addDays(today, 1);
  const dm = f.match(/ngay (\d{1,2})(?:\s*(?:thang|\/)\s*(\d{1,2}))?/) ?? f.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (dm) {
    const t = new Date(today + 'T00:00:00');
    const day = Number(dm[1]);
    let month = dm[2] ? Number(dm[2]) : t.getMonth() + 1;
    let year = t.getFullYear();
    if (!dm[2] && day < t.getDate()) month += 1;
    if (month > 12) (month = 1), (year += 1);
    const iso = `${year}-${pad(month)}-${pad(day)}`;
    if (iso < today && dm[2]) r.date = `${year + 1}-${pad(month)}-${pad(day)}`;
    else if (day >= 1 && day <= 31) r.date = iso;
  }
  for (const [re, wd] of WEEKDAYS) {
    if (re.test(f)) {
      const t = new Date(today + 'T00:00:00');
      r.date = addDays(today, (wd - t.getDay() + 7) % 7);
      break;
    }
  }

  // Giờ: "3 giờ chiều", "15h30", "10 giờ rưỡi", "9:45"
  const tm = f.match(/(\d{1,2})\s*(?:gio|h|:)\s*(\d{1,2}|ruoi|kem\s*\d{1,2})?\s*(?:phut)?\s*(sang|trua|chieu|toi)?/);
  if (tm) {
    let h = Number(tm[1]);
    let min = 0;
    if (tm[2] === 'ruoi') min = 30;
    else if (tm[2]?.startsWith('kem')) {
      h -= 1;
      min = 60 - Number(tm[2].replace(/\D/g, ''));
    } else if (tm[2]) min = Number(tm[2]);
    const period = tm[3] ?? (f.match(/\b(sang|trua|chieu|toi)\b/)?.[1]);
    if ((period === 'chieu' || period === 'toi') && h < 12) h += 12;
    else if (period === 'trua' && h <= 2) h += 12;
    else if (!period && h >= 1 && h <= 8) h += 12; // spa không mở 1–8 giờ sáng → hiểu là chiều
    if (h <= 23 && min < 60) r.time = h * 60 + min;
  }

  // Lực massage
  if (/luc (rat )?nhe|nhe tay|lam nhe/.test(f)) r.pressure = 'Nhẹ';
  else if (/luc (rat )?manh|manh tay|lam manh/.test(f)) r.pressure = 'Mạnh';
  else if (/luc vua|vua tay|vua phai/.test(f)) r.pressure = 'Vừa';

  // KTV: chỉ nhận khi có chữ "ktv / nhân viên / thợ / kỹ thuật viên" đứng trước tên
  for (const s of cfg.staff) {
    const short = fold(s.name.replace(/^ktv\s+/i, ''));
    if (new RegExp(`(ktv|ky thuat vien|nhan vien|tho|voi ban|em)\\s+${short}\\b`).test(f) && !new RegExp(`^(${HONORIFIC.join('|')})\\s+${short}\\b`).test(f)) {
      r.staffId = s.id;
      break;
    }
  }

  // Tên: "tên (là) X" hoặc mở đầu bằng "chị/anh/em X"
  const nameAt = (start: number) => {
    const words = raw.slice(start).split(' ');
    const fw = f.slice(start).split(' ');
    const out: string[] = [];
    for (let i = 0; i < words.length && out.length < 3; i++) {
      const w = fw[i].replace(/[^a-z]/g, '');
      const next = (fw[i + 1] ?? '').replace(/[^a-z0-9]/g, '');
      if (!w || STOP.has(w) || /\d/.test(fw[i])) break;
      if (DIGIT_WORDS[w] !== undefined && DIGIT_WORDS[next] !== undefined) break; // bắt đầu đọc SĐT
      if ((w === 'thu' || w === 'chu') && /^(hai|ba|tu|nam|sau|bay|nhat|\d)$/.test(next)) break; // thứ bảy, chủ nhật
      if (w === 'mai' && /^(sang|trua|chieu|toi|luc|\d{1,2}h?)$/.test(next)) break; // mai 3 giờ
      out.push(words[i].replace(/[,.;]/g, ''));
      if (/[,.;]$/.test(words[i])) break;
    }
    return out.join(' ');
  };
  const tn = f.match(/\bten (?:la )?/);
  const hn = f.match(new RegExp(`^(?:${HONORIFIC.join('|')}) `));
  if (tn?.index !== undefined) r.name = nameAt(tn.index + tn[0].length);
  else if (hn) {
    const n = nameAt(hn[0].length);
    if (n) r.name = raw.slice(0, hn[0].length - 1) + ' ' + n;
  }
  if (r.name) r.name = r.name.replace(/(^|\s)\S/g, (c) => c.toUpperCase());

  return r;
}
