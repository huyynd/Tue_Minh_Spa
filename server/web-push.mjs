/**
 * Gửi thông báo đẩy (Web Push, RFC 8030/8291/8292) chỉ bằng thư viện có sẵn của Node 18+.
 * Dùng được cho Safari iOS 16.4+ (web đã thêm vào Màn hình chính), Chrome, Edge, Firefox.
 */
import { createECDH, createHmac, createCipheriv, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(s, 'base64url');

/** Khóa VAPID của máy chủ: tạo 1 lần, lưu file. Đổi khóa = mọi máy phải bật thông báo lại. */
export function loadVapid(file) {
  if (!existsSync(file)) {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    writeFileSync(file, JSON.stringify(privateKey.export({ format: 'jwk' })));
  }
  const jwk = JSON.parse(readFileSync(file, 'utf8'));
  const key = createPrivateKey({ key: jwk, format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), fromB64u(jwk.x), fromB64u(jwk.y)]); // 65 byte, dạng trình duyệt cần
  return { key, publicKey: b64u(publicKey) };
}

const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/** Mã hóa nội dung theo aes128gcm (RFC 8291). Trả về body gửi đi. */
export function encrypt(payload, p256dh, auth, salt = randomBytes(16), ecdh = null) {
  if (!ecdh) {
    ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
  }
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo).subarray(0, 32);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const plain = Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])]); // 0x02 = bản ghi cuối
  const body = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(16 + 4 + 1);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

function vapidJwt(endpoint, vapid, contact) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact }));
  const sig = sign('sha256', Buffer.from(`${head}.${claims}`), { key: vapid.key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${claims}.${b64u(sig)}`;
}

/**
 * Gửi 1 thông báo. Trả về 'ok' | 'gone' (máy đã hủy đăng ký → xóa) | 'error'.
 * contact: "mailto:..." hoặc "https://..." – Apple bắt buộc có.
 */
export async function sendPush(sub, data, vapid, contact) {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${vapidJwt(sub.endpoint, vapid, contact)}, k=${vapid.publicKey}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: encrypt(JSON.stringify(data), sub.keys.p256dh, sub.keys.auth),
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    if (!res.ok) {
      console.error('Web Push lỗi', res.status, (await res.text()).slice(0, 200));
      return 'error';
    }
    return 'ok';
  } catch (e) {
    console.error('Web Push lỗi mạng', e.message);
    return 'error';
  }
}
