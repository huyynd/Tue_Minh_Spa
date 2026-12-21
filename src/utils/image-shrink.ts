const MAX_SIDE = 1400;

/**
 * Thu nhỏ ảnh ngay trên điện thoại và chuyển thành JPG.
 * Vẽ lại qua canvas nên thông tin kèm theo ảnh (vị trí chụp, kiểu máy…) bị bỏ hết.
 */
export async function shrinkToJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; // ảnh PNG trong suốt → nền trắng
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) throw new Error('image_unreadable');
    return blob;
  } catch {
    throw new Error('image_unreadable');
  } finally {
    URL.revokeObjectURL(url);
  }
}
