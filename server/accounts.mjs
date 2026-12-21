/**
 * Tài khoản & phân quyền cho màn hình spa.
 *  - owner (chủ spa): toàn quyền. Luôn có đúng 1 tài khoản, id "owner".
 *  - staff (nhân viên): chỉ xem & sắp xếp lịch.
 * PIN chỉ lưu dạng băm (scrypt). Quên PIN chủ: tạo lại file admin-pin.txt chứa PIN mới rồi khởi động lại máy chủ.
 */
import { randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const TOKEN_TTL = 30 * 24 * 3600 * 1000;
const IP_WINDOW = 5 * 60000;
const ACCOUNT_WINDOW = 3600 * 1000;
const MAX_PER_IP = 5; // sai tối đa / 5 phút / mỗi máy + tài khoản
const MAX_PER_ACCOUNT = 50; // sai tối đa / giờ / tài khoản, chống dò từ nhiều nơi

const hashSync = (pin, salt) => scryptSync(pin, salt, 32).toString('hex');
const hashAsync = (pin, salt) => new Promise((ok, fail) => scrypt(pin, salt, 32, (e, k) => (e ? fail(e) : ok(k))));
const makeSecret = (pin) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: hashSync(pin, salt) };
};

/** PIN mới: đúng 6 số, không phải dãy quá dễ đoán. */
export function pinProblem(pin) {
  if (!/^\d{6}$/.test(pin)) return 'pin_format';
  const steps = new Set([...pin].slice(1).map((c, i) => Number(c) - Number(pin[i])));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]) ? 'pin_weak' : null;
}

export function createAccounts({ db, persist, pinFile, sessionsFile, envPin, onRevoke }) {
  db.accounts ??= [];

  // ----- phiên đăng nhập: token → { accountId, exp }. Phiên kiểu cũ (PIN dùng chung) bị bỏ, phải đăng nhập lại -----
  let raw = {};
  try {
    if (existsSync(sessionsFile)) raw = JSON.parse(readFileSync(sessionsFile, 'utf8'));
  } catch {
    /* file hỏng → coi như chưa ai đăng nhập */
  }
  const sessions = new Map(Object.entries(raw).filter(([, s]) => s && typeof s === 'object' && s.exp > Date.now()));
  const saveSessions = () => writeFileSync(sessionsFile, JSON.stringify(Object.fromEntries(sessions)));

  const find = (id) => db.accounts.find((a) => a.id === id);

  /** Đăng xuất mọi máy của một tài khoản (trừ phiên đang dùng nếu có). */
  function revoke(accountId, exceptToken) {
    for (const [t, s] of sessions) if (s.accountId === accountId && t !== exceptToken) sessions.delete(t);
    saveSessions();
    onRevoke(accountId, exceptToken ? sessions.get(exceptToken)?.sid : undefined);
  }

  // ----- tài khoản chủ -----
  let owner = find('owner');
  if (!envPin && !existsSync(pinFile) && !owner) writeFileSync(pinFile, `${randomInt(100000, 1000000)}\n`);
  const startPin = envPin || (existsSync(pinFile) ? readFileSync(pinFile, 'utf8').trim() : '');
  if (startPin) {
    if (!owner) {
      owner = { id: 'owner', name: 'Chủ spa', role: 'owner', active: true, createdAt: new Date().toISOString(), ...makeSecret(startPin) };
      db.accounts.unshift(owner);
      persist();
    } else if (hashSync(startPin, owner.salt) !== owner.hash) {
      Object.assign(owner, makeSecret(startPin));
      revoke('owner');
      persist();
    }
  }
  if (!owner) throw new Error(`File ${pinFile} đang trống. Ghi mã PIN chủ spa vào rồi chạy lại.`);
  saveSessions();

  // ----- chống dò PIN -----
  const fails = new Map(); // khoá → { n, until }
  const bump = (key, window) => {
    const now = Date.now();
    const f = fails.get(key);
    if (f && f.until > now) f.n++;
    else fails.set(key, { n: 1, until: now + window });
    if (fails.size > 5000) for (const [k, v] of fails) if (v.until <= now) fails.delete(k);
  };
  const blocked = (key, max) => {
    const f = fails.get(key);
    return Boolean(f && f.until > Date.now() && f.n >= max);
  };

  const view = (a) => ({ id: a.id, name: a.name, role: a.role, active: a.active, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt ?? null });

  return {
    /** Danh sách tên để chọn khi đăng nhập (công khai, chỉ có tên). */
    loginNames: () => db.accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name })),
    list: () => db.accounts.map(view),

    /** @returns {{token?: string, account?: object, error?: string}} */
    async login(accountId, pin, ip) {
      const ipKey = `ip:${ip}:${accountId}`;
      const accKey = `acc:${accountId}`;
      if (blocked(ipKey, MAX_PER_IP) || blocked(accKey, MAX_PER_ACCOUNT)) return { error: 'too_many_attempts' };
      // tính 1 lần sai trước khi băm, để gửi dồn nhiều yêu cầu cùng lúc cũng không vượt được giới hạn
      bump(ipKey, IP_WINDOW);
      bump(accKey, ACCOUNT_WINDOW);
      const a = find(accountId);
      const got = await hashAsync(pin.slice(0, 64), a?.salt ?? 'khong-co');
      if (!a?.active || !timingSafeEqual(got, Buffer.from(a.hash, 'hex'))) return { error: 'bad_pin' };
      fails.delete(ipKey);
      const acc = fails.get(accKey);
      if (acc) acc.n--;
      const token = randomBytes(24).toString('hex');
      sessions.set(token, { accountId: a.id, sid: randomBytes(8).toString('hex'), exp: Date.now() + TOKEN_TTL });
      saveSessions();
      a.lastLoginAt = new Date().toISOString();
      persist();
      return { token, account: view(a) };
    },

    /** Người đang gọi, hoặc null. */
    who(req) {
      const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
      const s = token && sessions.get(token);
      if (!s) return null;
      const a = find(s.accountId);
      if (s.exp < Date.now() || !a?.active) {
        sessions.delete(token);
        return null;
      }
      return { id: a.id, name: a.name, role: a.role, token, sid: s.sid };
    },

    logout(token) {
      sessions.delete(token);
      saveSessions();
    },

    /** @returns mã lỗi hoặc null */
    create(name, pin) {
      if (!name) return 'invalid_name';
      if (db.accounts.length >= 50) return 'too_many_accounts';
      if (db.accounts.some((a) => a.name.toLowerCase() === name.toLowerCase())) return 'name_taken';
      const bad = pinProblem(pin);
      if (bad) return bad;
      db.accounts.push({ id: 'tk-' + randomBytes(5).toString('hex'), name, role: 'staff', active: true, createdAt: new Date().toISOString(), ...makeSecret(pin) });
      persist();
      return null;
    },

    /** Đổi tên / PIN / khoá-mở. @returns mã lỗi hoặc null */
    update(id, patch, byToken) {
      const a = find(id);
      if (!a) return 'not_found';
      if (patch.name !== undefined) {
        if (!patch.name) return 'invalid_name';
        if (db.accounts.some((x) => x !== a && x.name.toLowerCase() === patch.name.toLowerCase())) return 'name_taken';
      }
      if (patch.active !== undefined && a.role === 'owner') return 'owner_locked';
      if (patch.pin !== undefined) {
        const bad = pinProblem(patch.pin);
        if (bad) return bad;
        if (a.role === 'owner' && envPin) return 'pin_from_env';
      }
      if (patch.name !== undefined) a.name = patch.name;
      if (patch.active !== undefined) a.active = Boolean(patch.active);
      if (patch.pin !== undefined) Object.assign(a, makeSecret(patch.pin));
      persist();
      // PIN mới đã lưu dạng băm → bỏ file PIN chữ thường, nếu không lần khởi động sau sẽ quay về PIN cũ
      if (patch.pin !== undefined && a.role === 'owner' && existsSync(pinFile)) unlinkSync(pinFile);
      if (patch.pin !== undefined || patch.active === false) revoke(id, byToken);
      return null;
    },
  };
}
