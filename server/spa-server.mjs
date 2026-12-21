#!/usr/bin/env node
/**
 * Máy chủ nội bộ cho spa: chạy trên 1 máy tính trong tiệm, mọi điện thoại cùng wifi dùng chung dữ liệu.
 * Chỉ dùng thư viện có sẵn của Node (không cài thêm gói).
 *
 *   npm run build      (tạo thư mục dist/)
 *   npm run spa        (chạy máy chủ, mặc định cổng 8080)
 *
 * Dữ liệu: server/data/spa-db.json  (sao lưu file này là sao lưu toàn bộ lịch & khách)
 * Mã PIN chủ spa lần đầu: server/data/admin-pin.txt (tự tạo) hoặc biến môi trường SPA_PIN.
 * Chủ spa tự tạo tài khoản cho nhân viên trong Cài đặt (xem accounts.mjs).
 */
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync, createReadStream } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAccounts } from './accounts.mjs';
import { createImages, imagesOk, MAX_IMAGE_BYTES } from './images.mjs';
import { loadVapid, sendPush } from './web-push.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const DIST = join(ROOT, 'dist');
// Nhiều spa trên 1 máy: mỗi spa chạy 1 tiến trình với SPA_DATA_DIR và PORT riêng
const DATA_DIR = resolve(process.env.SPA_DATA_DIR || join(HERE, 'data'));
const DB_FILE = join(DATA_DIR, 'spa-db.json');
const PIN_FILE = join(DATA_DIR, 'admin-pin.txt');
const PORT = Number(process.env.PORT || 8080);
// Chạy sau Cloudflare Tunnel: đặt HOST=127.0.0.1 để chỉ tunnel vào được, và tin IP thật trong CF-Connecting-IP
const HOST = process.env.HOST || '0.0.0.0';
const BEHIND_CF = HOST === '127.0.0.1' || process.env.SPA_BEHIND_CLOUDFLARE === '1';
const TZ_OFFSET_MIN = 7 * 60; // giờ Việt Nam
// Apple yêu cầu thông tin liên hệ của bên gửi thông báo (email hoặc trang web của bạn)
const PUSH_CONTACT = process.env.SPA_PUSH_CONTACT || 'mailto:admin@example.com';

mkdirSync(DATA_DIR, { recursive: true });

// ---------- Dữ liệu ----------
let db = { bookings: [], customers: {}, pushSubs: [], settings: null };
if (existsSync(DB_FILE)) {
  try {
    db = JSON.parse(readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    console.error('Không đọc được', DB_FILE, e.message);
    process.exit(1);
  }
}
db.pushSubs ??= [];
const images = createImages(join(DATA_DIR, 'images'));
const accounts = createAccounts({
  db,
  persist,
  pinFile: PIN_FILE,
  sessionsFile: join(DATA_DIR, 'sessions.json'),
  envPin: process.env.SPA_PIN?.trim(),
  // máy bị đăng xuất thì cũng không nhận thông báo (có tên khách) nữa
  onRevoke: (accountId, keepSid) => dropPush((s) => s.accountId === accountId && s.sid !== keepSid),
});
const vapid = loadVapid(join(DATA_DIR, 'vapid-key.json'));

/** Báo cho mọi máy nhân viên đã bật thông báo. Máy đã gỡ app → tự xóa khỏi danh sách. */
async function notifyStaff(data) {
  if (!db.pushSubs.length) return { sent: 0 };
  const results = await Promise.all(db.pushSubs.map((s) => sendPush(s, data, vapid, PUSH_CONTACT)));
  const gone = new Set(db.pushSubs.filter((_, i) => results[i] === 'gone').map((s) => s.endpoint));
  if (gone.size) {
    db.pushSubs = db.pushSubs.filter((s) => !gone.has(s.endpoint));
    persist();
  }
  return { sent: results.filter((r) => r === 'ok').length, failed: results.filter((r) => r === 'error').length };
}

function dropPush(match) {
  const n = db.pushSubs.length;
  db.pushSubs = db.pushSubs.filter((s) => !match(s));
  if (db.pushSubs.length !== n) persist();
}

/** Ghi lại ai đã làm gì với lịch. */
function logAct(b, who, act) {
  b.log = [...(b.log ?? []), { at: new Date().toISOString(), by: who?.name ?? 'Khách', act }].slice(-30);
}

function persist() {
  const tmp = DB_FILE + '.tmp';
  writeFileSync(tmp, JSON.stringify(db, null, 1));
  renameSync(tmp, DB_FILE);
}

const normPhone = (s) => {
  const d = String(s ?? '').replace(/\D/g, '');
  return d.startsWith('84') && d.length >= 11 ? '0' + d.slice(2) : d;
};
const todayVN = () => new Date(Date.now() + TZ_OFFSET_MIN * 60000).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const PRESSURE = ['', 'Nhẹ', 'Vừa', 'Mạnh'];
const STATUSES = ['Mới', 'Đã xác nhận', 'Hoàn tất', 'Đã hủy'];

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

/** Kiểm tra & làm sạch danh sách chặng dịch vụ gửi lên. */
function cleanSegments(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 6) throw new HttpError(400, 'invalid_segments');
  return raw.map((s) => {
    const seg = {
      itemId: str(s.itemId, 60),
      name: str(s.name, 120),
      staffId: str(s.staffId, 60),
      resourceId: str(s.resourceId, 60),
      start: Number(s.start),
      end: Number(s.end),
      blockEnd: Number(s.blockEnd),
    };
    const ok =
      seg.itemId && seg.staffId && seg.resourceId &&
      Number.isInteger(seg.start) && Number.isInteger(seg.end) && Number.isInteger(seg.blockEnd) &&
      seg.start >= 0 && seg.end > seg.start && seg.blockEnd >= seg.end && seg.blockEnd <= 1440;
    if (!ok) throw new HttpError(400, 'invalid_segments');
    return seg;
  });
}

/** Chống trùng: cùng nhân viên chồng giờ, hoặc cùng giường chồng giờ (tính cả thời gian dọn). */
function clashes(date, segments, exceptId) {
  for (const b of db.bookings) {
    if (b.id === exceptId || b.status === 'Đã hủy' || b.spa.date !== date) continue;
    for (const o of b.spa.segments) {
      for (const n of segments) {
        if (o.staffId === n.staffId && n.staffId !== '__none' && n.start < o.end && o.start < n.end) return true;
        if (o.resourceId === n.resourceId && n.resourceId !== '__none' && n.start < o.blockEnd && o.start < n.blockEnd) return true;
      }
    }
  }
  return false;
}

function upsertCustomer(phone, patch) {
  const now = new Date().toISOString();
  const prev = db.customers[phone];
  db.customers[phone] = {
    phone,
    name: patch.name ?? prev?.name ?? '',
    pressure: PRESSURE.includes(patch.pressure) ? patch.pressure : prev?.pressure ?? '',
    notes: patch.notes ?? prev?.notes ?? '',
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
  return db.customers[phone];
}

const publicSeg = (s) => ({ itemId: s.itemId === '__block' ? '__block' : '', name: '', start: s.start, end: s.end, staffId: s.staffId, resourceId: s.resourceId });

// ---------- API ----------
async function api(req, url, ip) {
  const path = url.pathname.replace(/^\/api\/spa/, '');
  const m = req.method;
  const me = accounts.who(req);
  const ownerOnly = () => {
    if (!me) throw new HttpError(401, 'unauthorized');
    if (me.role !== 'owner') throw new HttpError(403, 'forbidden');
  };
  const orFail = (code) => {
    if (code) throw new HttpError(code === 'not_found' ? 404 : 400, code);
    return { ok: true };
  };

  // tải ảnh lên: kiểm tra quyền trước khi nhận dữ liệu
  if (path === '/images' && m === 'POST') {
    ownerOnly();
    const { src, error } = images.save(await readBody(req, MAX_IMAGE_BYTES));
    if (error) throw new HttpError(400, error);
    return { src };
  }

  const body = m === 'GET' ? null : await readJson(req);

  if (path === '/health' && m === 'GET') return { ok: true };
  if (path === '/push/key' && m === 'GET') return { key: vapid.publicKey };
  // cài đặt spa: ai cũng đọc được (web khách cần danh sách dịch vụ, giờ mở cửa)
  if (path === '/settings' && m === 'GET') return { settings: db.settings ?? null };

  if (path === '/login-names' && m === 'GET') return accounts.loginNames();

  // Khách: giờ bận (không kèm tên, SĐT)
  if (path === '/busy' && m === 'GET') {
    const date = url.searchParams.get('date') ?? '';
    if (!isDate(date)) throw new HttpError(400, 'invalid_date');
    return db.bookings
      .filter((b) => b.spa.date === date && b.status !== 'Đã hủy')
      .map((b, i) => ({
        id: 'busy-' + i, createdAt: '', kind: 'spa', industry: b.industry, shopName: '', customerName: '', phone: '', note: '',
        lines: [], total: 0, details: {}, status: 'Đã xác nhận', isDemo: true,
        spa: { date, segments: b.spa.segments.map(publicSeg) },
      }));
  }

  // Khách hoặc nhân viên: tạo lịch
  if (path === '/bookings' && m === 'POST') {
    const date = str(body.date, 10);
    const today = todayVN();
    if (!isDate(date) || date < today || date > addDays(today, 60)) throw new HttpError(400, 'invalid_date');
    const phone = normPhone(body.phone);
    if (phone.length < 9 || phone.length > 11) throw new HttpError(400, 'invalid_phone');
    const name = str(body.customerName, 80);
    if (!name) throw new HttpError(400, 'invalid_name');
    const staff = me;
    if (!staff && db.bookings.filter((b) => b.phone === phone && b.spa.date === date && b.status !== 'Đã hủy').length >= 3) {
      throw new HttpError(429, 'too_many');
    }
    const segments = cleanSegments(body.segments);
    if (clashes(date, segments)) throw new HttpError(409, 'slot_taken');
    const lines = Array.isArray(body.lines) ? body.lines.slice(0, 10) : [];
    const booking = {
      id: 'SPA-' + randomBytes(4).toString('hex').toUpperCase(),
      createdAt: new Date().toISOString(),
      kind: 'spa',
      industry: str(body.industry, 40) || 'spa-beauty',
      shopName: str(body.shopName, 120),
      customerName: name,
      phone,
      note: str(body.note, 300),
      lines,
      total: Math.max(0, Number(body.total) || 0),
      details: typeof body.details === 'object' && body.details ? body.details : {},
      status: staff ? 'Đã xác nhận' : 'Mới',
      source: staff ? staff.name : 'Khách đặt web',
      isDemo: true,
      spa: { date, segments },
    };
    logAct(booking, me, 'Đặt lịch');
    db.bookings.push(booking);
    // khách cũ: giữ tên & ghi chú đã lưu; khách mới: tạo hồ sơ
    const prev = db.customers[phone];
    // lực massage: nhân viên ghi đè được; khách chỉ điền khi hồ sơ chưa có
    const pressureOk = PRESSURE.includes(body.pressure) && body.pressure && (staff || !prev?.pressure);
    upsertCustomer(phone, { name: prev?.name || name, ...(pressureOk ? { pressure: body.pressure } : {}) });
    persist();
    if (!staff) {
      const segs = booking.spa.segments;
      const hhmm = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
      void notifyStaff({
        title: `🌸 Lịch mới: ${name}`,
        body: `${segs.map((s) => s.name).join(' + ')} · ${hhmm(segs[0].start)} ngày ${date.split('-').reverse().join('/')}`,
        url: '/#/admin',
        tag: booking.id,
      });
    }
    return { id: booking.id };
  }

  if (path === '/login' && m === 'POST') {
    const out = await accounts.login(str(body.account, 40) || 'owner', String(body.pin ?? ''), ip);
    if (out.error) throw new HttpError(out.error === 'bad_pin' ? 401 : 429, out.error);
    return out;
  }

  // ----- từ đây trở xuống: phải đăng nhập (chủ hoặc nhân viên) -----
  if (!me) throw new HttpError(401, 'unauthorized');

  if (path === '/me' && m === 'GET') return { id: me.id, name: me.name, role: me.role };
  if (path === '/logout' && m === 'POST') {
    accounts.logout(me.token);
    dropPush((s) => s.sid === me.sid);
    return { ok: true };
  }

  // ----- tài khoản: chỉ chủ spa -----
  if (path === '/accounts' && m === 'GET') {
    ownerOnly();
    return accounts.list();
  }
  if (path === '/accounts' && m === 'POST') {
    ownerOnly();
    return orFail(accounts.create(str(body.name, 40), String(body.pin ?? '')));
  }
  const acc = path.match(/^\/accounts\/([\w-]+)$/);
  if (acc && m === 'PATCH') {
    ownerOnly();
    return orFail(
      accounts.update(
        acc[1],
        {
          ...(body.name !== undefined ? { name: str(body.name, 40) } : {}),
          ...(body.pin !== undefined ? { pin: String(body.pin) } : {}),
          ...(body.active !== undefined ? { active: body.active === true } : {}),
        },
        me.token,
      ),
    );
  }

  if (path === '/settings' && m === 'PUT') {
    ownerOnly();
    const s = body;
    const ok =
      s && typeof s === 'object' && s.brand && typeof s.brand.name === 'string' &&
      /^\d{2}:\d{2}$/.test(s.openTime) && /^\d{2}:\d{2}$/.test(s.closeTime) &&
      [s.resourceTypes, s.resources, s.staff, s.services].every((a) => Array.isArray(a) && a.length <= 100) &&
      s.services.every((x) => x && imagesOk(x.images));
    if (!ok) throw new HttpError(400, 'invalid_settings');
    db.settings = { ...s, updatedAt: new Date().toISOString() };
    persist();
    images.cleanup(s.services.flatMap((x) => x.images ?? []));
    return { ok: true };
  }

  if (path === '/push/subscribe' && m === 'POST') {
    const s = body.subscription;
    const ok = s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.keys?.p256dh && s.keys?.auth;
    if (!ok) throw new HttpError(400, 'invalid_subscription');
    db.pushSubs = db.pushSubs.filter((x) => x.endpoint !== s.endpoint);
    db.pushSubs.push({ endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) }, device: str(body.device, 80), accountId: me.id, sid: me.sid, at: new Date().toISOString() });
    if (db.pushSubs.length > 30) db.pushSubs = db.pushSubs.slice(-30);
    persist();
    return { ok: true, devices: db.pushSubs.length };
  }

  if (path === '/push/unsubscribe' && m === 'POST') {
    db.pushSubs = db.pushSubs.filter((x) => x.endpoint !== body.endpoint);
    persist();
    return { ok: true };
  }

  if (path === '/push/test' && m === 'POST') {
    return notifyStaff({ title: '🔔 Thông báo thử', body: 'Thông báo đã hoạt động! Lịch mới sẽ báo như thế này.', url: '/#/admin', tag: 'test' });
  }

  if (path === '/blocks' && m === 'POST') {
    const date = str(body.date, 10);
    if (!isDate(date)) throw new HttpError(400, 'invalid_date');
    const segments = cleanSegments(body.segments).map((s) => ({ ...s, itemId: '__block' }));
    if (clashes(date, segments)) throw new HttpError(409, 'block_has_bookings');
    const b = {
      id: 'BLK-' + randomBytes(4).toString('hex').toUpperCase(), createdAt: new Date().toISOString(), kind: 'block', industry: 'spa-beauty',
      shopName: '', customerName: str(body.reason, 80) || 'Khoá lịch', phone: '', note: '', lines: [], total: 0, details: {},
      status: 'Đã xác nhận', source: me.name, isDemo: true, spa: { date, segments },
    };
    logAct(b, me, 'Khoá lịch');
    db.bookings.push(b);
    persist();
    return { id: b.id };
  }

  if (path === '/day' && m === 'GET') {
    const date = url.searchParams.get('date') ?? '';
    return db.bookings.filter((b) => b.spa.date === date);
  }

  let r;
  if ((r = path.match(/^\/bookings\/([\w-]+)$/)) && m === 'PATCH') {
    const b = db.bookings.find((x) => x.id === r[1]);
    if (!b) throw new HttpError(404, 'not_found');
    if (!STATUSES.includes(body.status)) throw new HttpError(400, 'invalid_status');
    if (b.status === 'Đã hủy' && body.status !== 'Đã hủy' && clashes(b.spa.date, b.spa.segments, b.id)) throw new HttpError(409, 'slot_taken');
    if (b.status !== body.status) logAct(b, me, b.kind === 'block' && body.status === 'Đã hủy' ? 'Bỏ khoá' : body.status);
    b.status = body.status;
    persist();
    return { ok: true };
  }

  if ((r = path.match(/^\/bookings\/([\w-]+)\/reschedule$/)) && m === 'POST') {
    const b = db.bookings.find((x) => x.id === r[1]);
    if (!b) throw new HttpError(404, 'not_found');
    const date = str(body.date, 10);
    if (!isDate(date)) throw new HttpError(400, 'invalid_date');
    const segments = cleanSegments(body.segments);
    if (clashes(date, segments, b.id)) throw new HttpError(409, 'slot_taken');
    logAct(b, me, 'Đổi giờ / nhân viên / giường');
    b.spa = { date, segments };
    if (body.details && typeof body.details === 'object') b.details = { ...b.details, ...body.details };
    persist();
    return { ok: true };
  }

  // nhân viên chỉ tra được từng khách khi có SĐT, không xem được cả danh sách
  if (path === '/customers' && m === 'GET') {
    ownerOnly();
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const qp = normPhone(q);
    return Object.values(db.customers)
      .filter((c) => !q || (qp && c.phone.includes(qp)) || c.name.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 30);
  }

  if ((r = path.match(/^\/customers\/(\d{9,11})$/))) {
    const phone = r[1];
    if (m === 'GET') {
      const history = db.bookings
        .filter((b) => b.phone === phone)
        .sort((a, b) => b.spa.date.localeCompare(a.spa.date) || b.spa.segments[0].start - a.spa.segments[0].start)
        .slice(0, 50);
      const customer = db.customers[phone] ?? null;
      if (me.role === 'owner') return { customer, history };
      return { customer, history: history.map((h) => ({ ...h, total: 0, lines: [] })), limited: true };
    }
    if (m === 'PUT') {
      const c = upsertCustomer(phone, {
        ...(body.name !== undefined ? { name: str(body.name, 80) } : {}),
        ...(body.pressure !== undefined ? { pressure: body.pressure } : {}),
        ...(body.notes !== undefined ? { notes: str(body.notes, 1000) } : {}),
      });
      persist();
      return c;
    }
  }

  throw new HttpError(404, 'not_found');
}

function readBody(req, max) {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        fail(new HttpError(413, 'too_large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
}

async function readJson(req) {
  const buf = await readBody(req, 64 * 1024);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8')) ?? {};
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

// ---------- File tĩnh (dist/) ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  let file = normalize(join(DIST, rel));
  if (!file.startsWith(DIST + sep) && file !== DIST) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  const ext = extname(file);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    // chỉ file trong assets/ có tên kèm mã băm mới được lưu đệm lâu
    'Cache-Control': !file.includes(`${sep}assets${sep}`) ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('Chưa có thư mục dist/. Chạy "npm run build" trước.');
  process.exit(1);
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://local');
  if (url.pathname.startsWith('/api/spa/')) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    try {
      const ip = (BEHIND_CF && String(req.headers['cf-connecting-ip'] ?? '')) || req.socket.remoteAddress || '';
      const out = await api(req, url, ip);
      res.writeHead(200).end(JSON.stringify(out));
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      res.writeHead(status).end(JSON.stringify({ error: status === 500 ? 'server_error' : e.message }));
    }
    return;
  }
  if (url.pathname.startsWith('/uploads/')) {
    const file = images.file(url.pathname.slice('/uploads/'.length));
    if (!file) return void res.writeHead(404).end();
    // tên file ngẫu nhiên, không bao giờ đổi nội dung → lưu đệm lâu được
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    createReadStream(file).pipe(res);
    return;
  }
  serveStatic(req, res, url);
}).listen(PORT, HOST, () => {
  const ips = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  console.log('\n  Máy chủ spa đang chạy. Mở trên điện thoại cùng wifi:');
  for (const ip of ips) {
    console.log(`    Khách đặt lịch : http://${ip}:${PORT}/`);
    console.log(`    Màn hình spa   : http://${ip}:${PORT}/#/admin`);
  }
  console.log(`  Trên máy này    : http://localhost:${PORT}/`);
  console.log(existsSync(PIN_FILE) ? `  Mã PIN chủ spa  : xem file ${PIN_FILE}` : '  Mã PIN chủ spa  : chủ spa đã tự đặt');
  console.log(`  Dữ liệu lưu tại : ${DB_FILE}\n`);
});
