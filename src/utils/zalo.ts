import type { CartLine } from './storage';

export const formatVnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

export const variantText = (v: Record<string, string>) =>
  Object.entries(v)
    .map(([k, val]) => `${k}: ${val}`)
    .join(', ');

interface MessageInput {
  shopName: string;
  lines: CartLine[];
  customerName?: string;
  phone?: string;
  note?: string;
  extra?: Record<string, string>;
}

/** Tin nhắn chốt đơn chuẩn tiếng Việt để dán vào Zalo / Messenger. */
export function buildOrderMessage({ shopName, lines, customerName, phone, note, extra }: MessageInput) {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const rows = lines.map((l, i) => {
    const v = variantText(l.variant);
    const meta = [v, l.note].filter(Boolean).join(' | ');
    return `${i + 1}. ${l.name} x${l.qty}${meta ? ` (${meta})` : ''} = ${formatVnd(l.price * l.qty)}`;
  });
  const parts = [
    `Chào ${shopName}, mình muốn đặt:`,
    ...rows,
    ...(lines.length ? [`Tổng tạm tính: ${formatVnd(total)}`] : []),
    ...Object.entries(extra ?? {}).map(([k, v]) => `${k}: ${v}`),
    customerName ? `Người đặt: ${customerName}` : '',
    phone ? `SĐT: ${phone}` : '',
    note ? `Ghi chú: ${note}` : '',
    'Shop xác nhận giúp mình nhé. Cảm ơn shop!',
    '[Tin nhắn tạo từ website DEMO]',
  ];
  return parts.filter(Boolean).join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Dự phòng khi trình duyệt chặn Clipboard API (vd http qua LAN trên điện thoại)
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
