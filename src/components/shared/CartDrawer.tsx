import { useState, type FormEvent } from 'react';
import { CheckCircle2, MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useShop } from '../../utils/shop-context';
import { cartTotal, saveOrder } from '../../utils/storage';
import { buildOrderMessage, copyText, formatVnd, variantText } from '../../utils/zalo';
import AdaptiveImageFrame from './AdaptiveImageFrame';
import { Field, inputCls, isDemoPhone, outlineBtn, primaryBtn } from './ui';

export default function CartDrawer() {
  const { site, cart, updateQty, clearCart, cartOpen, setCartOpen, toast } = useShop();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [doneId, setDoneId] = useState<string | null>(null);
  const total = cartTotal(cart);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cart.length) return toast('Giỏ hàng đang trống');
    if (!isDemoPhone(phone)) return toast('SĐT giả lập cần 9–11 chữ số');
    const order = saveOrder({
      kind: 'order',
      industry: site.industry,
      shopName: site.brand.name,
      customerName: name.trim() || 'Khách demo',
      phone: phone.trim(),
      note: note.trim(),
      lines: cart,
      total,
      details: {},
    });
    clearCart();
    setNote('');
    setDoneId(order.id);
    toast(`Đặt hàng thử thành công! Mã đơn ${order.id}`);
  };

  const zalo = async () => {
    if (!cart.length) return toast('Giỏ hàng đang trống');
    const ok = await copyText(buildOrderMessage({ shopName: site.brand.name, lines: cart, customerName: name, phone, note }));
    toast(ok ? `Đã copy tin nhắn chốt đơn – mở Zalo ${site.brand.zaloDemo} và dán vào` : 'Trình duyệt chặn copy, hãy thử lại');
  };

  return (
    <>
      <div onClick={() => setCartOpen(false)} className={`fixed inset-0 z-50 bg-black/40 transition-opacity ${cartOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <aside
        aria-label="Giỏ hàng"
        aria-hidden={!cartOpen}
        className={`fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ${cartOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold"><ShoppingBag className="size-5" /> Giỏ hàng</h2>
          <button aria-label="Đóng giỏ hàng" onClick={() => setCartOpen(false)} className="rounded-full p-1.5 hover:bg-neutral-100"><X className="size-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {doneId && !cart.length && (
            <div className="mb-4 flex gap-3 rounded-xl bg-green-50 p-4 text-sm text-green-800">
              <CheckCircle2 className="size-5 shrink-0" />
              <div>
                <p className="font-semibold">Đặt hàng thử thành công!</p>
                <p>Mã đơn {doneId}. Đơn đã hiện ở <a href="#/admin" className="underline">Demo Admin</a>.</p>
              </div>
            </div>
          )}
          {!cart.length ? (
            <p className="py-10 text-center text-sm text-neutral-500">Chưa có sản phẩm nào. Hãy chọn món/sản phẩm bạn thích nhé!</p>
          ) : (
            <ul className="space-y-3">
              {cart.map((l) => (
                <li key={l.key} className="flex gap-3">
                  {l.image && (
                    <div className="w-16 shrink-0 overflow-hidden rounded-lg">
                      <AdaptiveImageFrame src={l.image} alt={l.name} preset="square" small />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.name}</p>
                    {(Object.keys(l.variant).length > 0 || l.note) && (
                      <p className="text-xs text-neutral-500">{[variantText(l.variant), l.note].filter(Boolean).join(' | ')}</p>
                    )}
                    <div className="mt-1 flex items-center justify-between">
                      <div className="flex items-center rounded-md border">
                        <button aria-label="Giảm" onClick={() => updateQty(l.key, l.qty - 1)} className="p-1"><Minus className="size-3.5" /></button>
                        <span className="w-7 text-center text-sm">{l.qty}</span>
                        <button aria-label="Tăng" onClick={() => updateQty(l.key, l.qty + 1)} className="p-1"><Plus className="size-3.5" /></button>
                      </div>
                      <span className="text-sm font-semibold">{formatVnd(l.price * l.qty)}</span>
                    </div>
                  </div>
                  <button aria-label="Xóa" onClick={() => updateQty(l.key, 0)} className="self-start p-1 text-neutral-400 hover:text-red-600"><Trash2 className="size-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <form onSubmit={submit} className="space-y-3 border-t bg-neutral-50 px-5 py-4">
          <div className="flex justify-between text-base font-bold">
            <span>Tạm tính</span>
            <span className="text-[var(--primary)]">{formatVnd(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tên"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Khách demo" /></Field>
            <Field label="SĐT (giả lập)"><input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0900 000 000" /></Field>
          </div>
          <Field label="Ghi chú"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Giao giờ hành chính…" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <button type="submit" className={primaryBtn} disabled={!cart.length}>Đặt hàng thử</button>
            <button type="button" onClick={zalo} className={outlineBtn}><MessageCircle className="size-4" /> Chốt qua Zalo</button>
          </div>
          <p className="text-center text-[11px] text-neutral-400">Bản demo: đơn chỉ lưu trên trình duyệt này, không gửi đi đâu.</p>
        </form>
      </aside>
    </>
  );
}
