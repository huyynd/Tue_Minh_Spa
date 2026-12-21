import { useState } from 'react';
import { ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { apiErrorText, type SpaApi } from '../../utils/spa-api';
import { shrinkToJpeg } from '../../utils/image-shrink';
import { MAX_IMAGES } from '../../utils/spa-settings';

interface Props {
  api: SpaApi;
  /** ảnh chủ spa đã chọn; undefined = đang dùng ảnh gốc */
  images?: string[];
  original: string[];
  onChange: (images: string[] | undefined) => void;
}

/** Ảnh của 1 dịch vụ: thêm từ điện thoại, chọn ảnh chính, xóa, quay về ảnh gốc. */
export default function ServiceImages({ api, images, original, onChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const list = images?.length ? images : original;

  const add = async (files: File[]) => {
    setBusy(true);
    setErr('');
    const added: string[] = [];
    try {
      for (const f of files.slice(0, MAX_IMAGES - list.length)) added.push(await api.uploadImage(await shrinkToJpeg(f)));
      if (files.length > added.length) setErr(`Mỗi dịch vụ tối đa ${MAX_IMAGES} ảnh.`);
    } catch (e) {
      setErr(apiErrorText(e));
    } finally {
      if (added.length) onChange([...list, ...added]);
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="text-xs text-neutral-500">Ảnh trên web khách ({list.length}/{MAX_IMAGES})</p>
      <div className="mt-1 flex flex-wrap items-start gap-2">
        {list.map((src, i) => (
          <div key={src} className="w-20">
            <img src={src} alt={`Ảnh ${i + 1}`} className={`h-24 w-20 rounded-lg object-cover ${i === 0 ? 'ring-2 ring-[var(--primary)]' : ''}`} />
            <div className="mt-1 flex items-center justify-between text-xs">
              {i === 0 ? (
                <span className="font-semibold text-[var(--primary)]">Ảnh chính</span>
              ) : (
                <button type="button" disabled={busy} onClick={() => onChange([src, ...list.filter((x) => x !== src)])} className="py-1 underline">Đặt chính</button>
              )}
              {list.length > 1 && (
                <button type="button" disabled={busy} onClick={() => onChange(list.filter((x) => x !== src))} className="p-1 text-red-600" aria-label={`Xóa ảnh ${i + 1}`}><Trash2 className="size-4" /></button>
              )}
            </div>
          </div>
        ))}
        {list.length < MAX_IMAGES && (
          <label className={`flex h-24 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-neutral-300 text-center text-xs text-neutral-600 ${busy ? 'opacity-50' : ''}`}>
            <ImagePlus className="size-5" />
            {busy ? 'Đang tải…' : 'Thêm ảnh'}
            {/* iPhone tự đổi ảnh HEIC sang JPG khi chỉ nhận các loại này */}
            <input
              type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (files.length) void add(files);
              }}
            />
          </label>
        )}
      </div>
      {images && original.length > 0 && (
        <button type="button" disabled={busy} onClick={() => onChange(undefined)} className="mt-1 flex items-center gap-1 text-xs text-neutral-600 underline"><RotateCcw className="size-3.5" />Dùng lại ảnh gốc</button>
      )}
      {err && <p className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}
