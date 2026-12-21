import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';

type State = 'checking' | 'unsupported' | 'need-install' | 'need-https' | 'off' | 'on' | 'denied';

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('spa-staff:token') ?? ''}` });

const toKey = (b64u: string) => {
  const s = atob(b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64u.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

async function register(sub: PushSubscription) {
  const res = await fetch('/api/spa/push/subscribe', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ subscription: sub.toJSON(), device: navigator.userAgent.slice(0, 80) }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'HTTP ' + res.status);
}

/** Nút bật/tắt thông báo lịch mới cho máy nhân viên (chỉ chế độ máy chủ). */
export default function PushToggle() {
  const [state, setState] = useState<State>('checking');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!window.isSecureContext) return setState('need-https');
      if (isIos() && !isStandalone()) return setState('need-install');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const sub = await (await registration()).pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
      // đăng nhập lại / đổi tài khoản trên cùng máy: đăng ký lại để máy chủ gắn đúng người
      if (sub) await register(sub).catch(() => setState('off'));
    })();
  }, []);

  const enable = async () => {
    setBusy(true);
    setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off');
      const { key } = await (await fetch('/api/spa/push/key')).json();
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
      await register(sub);
      setState('on');
      setMsg('Đã bật. Bấm "Gửi thử" để kiểm tra.');
    } catch (e) {
      setMsg('Không bật được: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) {
      await fetch('/api/spa/push/unsubscribe', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState('off');
    setMsg('');
  };

  const test = async () => {
    const r = await (await fetch('/api/spa/push/test', { method: 'POST', headers: authHeaders() })).json().catch(() => null);
    setMsg(r?.sent ? `Đã gửi tới ${r.sent} máy.` : 'Chưa gửi được – thử bật lại thông báo.');
  };

  if (state === 'checking') return null;

  const box = 'mt-3 rounded-xl p-3 text-sm';
  if (state === 'on')
    return (
      <div className={`${box} flex flex-wrap items-center gap-2 bg-emerald-50 text-emerald-900`}>
        <BellRing className="size-5" /> <b>Thông báo lịch mới: đang bật</b>
        <button onClick={test} className="ml-auto rounded-lg bg-white px-3 py-1.5 ring-1 ring-emerald-300">Gửi thử</button>
        <button onClick={disable} className="rounded-lg px-2 py-1.5 text-emerald-700 underline">Tắt</button>
        {msg && <p className="w-full text-xs">{msg}</p>}
      </div>
    );
  if (state === 'off')
    return (
      <div className={`${box} flex flex-wrap items-center gap-2 bg-amber-50 text-amber-900`}>
        <Bell className="size-5" /> Bật để điện thoại báo ngay khi khách đặt lịch.
        <button onClick={enable} disabled={busy} className="ml-auto rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-white disabled:opacity-60">
          {busy ? 'Đang bật…' : 'Bật thông báo'}
        </button>
        {msg && <p className="w-full text-xs">{msg}</p>}
      </div>
    );
  const text: Record<string, string> = {
    'need-install': 'Muốn nhận thông báo trên iPhone: bấm Chia sẻ → "Thêm vào Màn hình chính", rồi mở bằng biểu tượng "Lịch spa" và bấm Bật thông báo.',
    'need-https': 'Thông báo chỉ hoạt động khi web chạy bằng tên miền https (sau khi đưa lên Cloudflare).',
    unsupported: 'Máy/trình duyệt này chưa hỗ trợ thông báo. iPhone cần iOS 16.4 trở lên.',
    denied: 'Bạn đã chặn thông báo. Vào Cài đặt → Thông báo → Lịch spa để cho phép lại.',
  };
  return (
    <div className={`${box} flex gap-2 bg-neutral-100 text-neutral-700`}>
      <BellOff className="size-5 shrink-0" /> {text[state]}
    </div>
  );
}
