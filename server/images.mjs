/**
 * Ảnh dịch vụ do chủ spa tải lên. Điện thoại đã thu nhỏ và chuyển sang JPG trước khi gửi,
 * nên máy chủ chỉ nhận JPG, tự đặt tên file và không bao giờ dùng tên do người gửi đặt.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 500;
const NAME = /^[a-f0-9]{24}\.jpg$/;
/** Đường dẫn ảnh được phép có trong cài đặt: ảnh đã tải lên hoặc ảnh có sẵn của web. */
const ALLOWED_SRC = /^\/(uploads\/[a-f0-9]{24}\.jpg|products\/[\w-]+\.(jpg|jpeg|png|webp))$/;

export const imagesOk = (list) => list === undefined || (Array.isArray(list) && list.length <= 4 && list.every((s) => typeof s === 'string' && ALLOWED_SRC.test(s)));

export function createImages(dir) {
  mkdirSync(dir, { recursive: true });
  return {
    /** @returns {{src?: string, error?: string}} */
    save(buf) {
      const isJpeg = buf.length > 100 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isJpeg) return { error: 'invalid_image' };
      if (readdirSync(dir).length >= MAX_FILES) return { error: 'too_many_images' };
      const name = randomBytes(12).toString('hex') + '.jpg';
      writeFileSync(join(dir, name), buf);
      return { src: '/uploads/' + name };
    },
    /** Đường dẫn file thật, hoặc null nếu tên không hợp lệ / không có. */
    file(name) {
      const f = join(dir, name);
      return NAME.test(name) && existsSync(f) ? f : null;
    },
    /** Xóa ảnh đã tải lên mà không dịch vụ nào dùng (chờ 24 giờ, phòng khi đang sửa dở trên máy khác). */
    cleanup(usedSrcs) {
      const used = new Set(usedSrcs);
      for (const n of readdirSync(dir)) {
        const f = join(dir, n);
        if (NAME.test(n) && !used.has('/uploads/' + n) && Date.now() - statSync(f).mtimeMs > 24 * 3600 * 1000) unlinkSync(f);
      }
    },
  };
}
