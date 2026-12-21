import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Lock, LockOpen, UserPlus } from 'lucide-react';
import { apiErrorText, type Account, type AccountsApi } from '../../utils/spa-api';

const input = 'w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-[var(--primary)]';
const btn = 'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-sm';

/** Chủ spa tạo tài khoản cho nhân viên, đổi PIN, khoá người nghỉ việc. Có hiệu lực ngay, không cần bấm Lưu cài đặt. */
export default function SpaAccounts({ accounts, staffNames }: { accounts: AccountsApi; staffNames: string[] }) {
  const [list, setList] = useState<Account[]>([]);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [pinFor, setPinFor] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');

  const load = useCallback(() => accounts.list().then(setList, (e) => setMsg({ text: apiErrorText(e), bad: true })), [accounts]);
  useEffect(() => void load(), [load]);

  const run = async (fn: () => Promise<void>, done: string) => {
    try {
      await fn();
      setMsg({ text: done });
      await load();
      return true;
    } catch (e) {
      setMsg({ text: apiErrorText(e), bad: true });
      return false;
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => accounts.create(name.trim(), pin), `Đã tạo tài khoản ${name.trim()}. Nhắn mã PIN cho người đó.`)) {
      setName('');
      setPin('');
    }
  };
  const changePin = async (e: FormEvent, a: Account) => {
    e.preventDefault();
    const done = a.role === 'owner' ? 'Đã đổi PIN của bạn. Các máy khác đang dùng tài khoản này bị thoát ra.' : `Đã đổi PIN của ${a.name}. Người đó phải đăng nhập lại.`;
    if (await run(() => accounts.update(a.id, { pin: newPin }), done)) {
      setPinFor(null);
      setNewPin('');
    }
  };

  const pinInput = (value: string, set: (v: string) => void, label: string) => (
    <input value={value} onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="PIN 6 số" aria-label={label} className={input} />
  );
  const free = staffNames.filter((n) => !list.some((a) => a.name.toLowerCase() === n.toLowerCase()));

  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
      <h3 className="font-bold">Tài khoản đăng nhập ({list.filter((a) => a.active).length})</h3>
      <p className="mb-2 text-xs text-neutral-500">
        Chủ spa có toàn quyền. Nhân viên chỉ xem và sắp xếp lịch; không sửa được giá, ảnh, cài đặt và không xem được danh sách khách. Thay đổi ở mục này có hiệu lực ngay.
      </p>
      <ul className="divide-y rounded-xl border">
        {list.map((a) => (
          <li key={a.id} className="space-y-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${a.active ? '' : 'text-neutral-400 line-through'}`}>{a.name}</p>
                <p className="text-xs text-neutral-500">
                  {a.role === 'owner' ? 'Chủ spa' : a.active ? 'Nhân viên' : 'Đã khoá'} · {a.lastLoginAt ? `đăng nhập ${new Date(a.lastLoginAt).toLocaleDateString('vi-VN')}` : 'chưa đăng nhập'}
                </p>
              </div>
              <button onClick={() => { setPinFor(pinFor === a.id ? null : a.id); setNewPin(''); }} className={btn}><KeyRound className="size-4" />Đổi PIN</button>
              {a.role === 'staff' && (a.active ? (
                <button onClick={() => window.confirm(`Khoá ${a.name}? Người này bị thoát ra và không vào được nữa. Lịch cũ vẫn giữ.`) && void run(() => accounts.update(a.id, { active: false }), `Đã khoá ${a.name}.`)} className={`${btn} text-red-700`}><Lock className="size-4" />Khoá</button>
              ) : (
                <button onClick={() => void run(() => accounts.update(a.id, { active: true }), `Đã mở lại ${a.name}.`)} className={btn}><LockOpen className="size-4" />Mở lại</button>
              ))}
            </div>
            {pinFor === a.id && (
              <form onSubmit={(e) => void changePin(e, a)} className="flex gap-2">
                {pinInput(newPin, setNewPin, `PIN mới cho ${a.name}`)}
                <button disabled={newPin.length !== 6} className="shrink-0 rounded-lg bg-[var(--primary)] px-3 text-sm font-semibold text-white disabled:opacity-50">Lưu PIN</button>
              </form>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={(e) => void create(e)} className="mt-3 space-y-2 rounded-xl bg-neutral-50 p-3">
        <p className="text-sm font-semibold">Thêm tài khoản nhân viên</p>
        {free.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {free.map((n) => <button key={n} type="button" onClick={() => setName(n)} className={`rounded-full border px-2.5 py-1 text-xs ${name === n ? 'border-[var(--primary)] bg-pink-50 font-semibold' : 'bg-white'}`}>{n}</button>)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Tên nhân viên" className={input} />
          {pinInput(pin, setPin, 'PIN tài khoản mới')}
        </div>
        <button disabled={!name.trim() || pin.length !== 6} className="flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><UserPlus className="size-4" />Tạo tài khoản</button>
      </form>
      {msg && <p role="status" className={`mt-2 rounded-lg p-2 text-sm ${msg.bad ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{msg.text}</p>}
    </section>
  );
}
