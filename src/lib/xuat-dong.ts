// Xuất chuyển động từ canvas ngay trên trình duyệt: video (MediaRecorder) và GIF (gifenc, giấy phép MIT).
// Hàm ve(t) vẽ khung hình ở giây thứ t lên canvas được truyền vào.

import { GIFEncoder, quantize, applyPalette } from 'gifenc';

/** Kiểu video tốt nhất trình duyệt ghi được: MP4 nếu có (Chrome mới, Safari), không thì WebM */
export function chonKieuVideo(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const ds = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return ds.find((k) => MediaRecorder.isTypeSupported(k)) ?? null;
}

export const duoiVideo = (kieu: string) => (kieu.startsWith('video/mp4') ? 'mp4' : 'webm');

const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Ghi canvas thành video trong `giay` giây theo thời gian thực.
 * Dùng setTimeout thay vì requestAnimationFrame để vẫn chạy khi cửa sổ không được vẽ lại.
 */
export async function quayCanvas(
  cv: HTMLCanvasElement,
  ve: (t: number) => void,
  giay: number,
  tienDo?: (phan: number) => void,
  fps = 30,
): Promise<{ blob: Blob; kieu: string }> {
  const kieu = chonKieuVideo();
  if (!kieu || !('captureStream' in cv)) throw new Error('khong-ho-tro');
  ve(0);
  const luong = cv.captureStream(fps);
  const rec = new MediaRecorder(luong, { mimeType: kieu, videoBitsPerSecond: 8_000_000 });
  const manh: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && manh.push(e.data);
  const dung = new Promise<void>((xong) => (rec.onstop = () => xong()));
  rec.start(250);
  const t0 = performance.now();
  for (;;) {
    const t = (performance.now() - t0) / 1000;
    ve(Math.min(t, giay));
    tienDo?.(Math.min(1, t / giay));
    if (t >= giay) break;
    await ngu(1000 / fps);
  }
  // giữ khung cuối thêm 1 nhịp để bộ ghi kịp nhận
  await ngu(120);
  rec.stop();
  await dung;
  luong.getTracks().forEach((tr) => tr.stop());
  return { blob: new Blob(manh, { type: kieu.split(';')[0] }), kieu };
}

/** Tạo GIF lặp vô hạn. Dùng chung 1 bảng 256 màu lấy từ vài khung đại diện cho đỡ nhấp nháy màu. */
export async function taoGif(
  cv: HTMLCanvasElement,
  ve: (t: number) => void,
  giay: number,
  tienDo?: (phan: number) => void,
  fps = 15,
): Promise<Blob> {
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const { width: r, height: h } = cv;
  const mau: Uint8ClampedArray[] = [];
  for (const t of [0, giay * 0.25, giay * 0.5, giay * 0.75]) {
    ve(t);
    mau.push(c.getImageData(0, 0, r, h).data);
  }
  const gop = new Uint8ClampedArray(mau.reduce((n, m) => n + m.length, 0));
  let viTri = 0;
  for (const m of mau) {
    gop.set(m, viTri);
    viTri += m.length;
  }
  const bang = quantize(gop, 256);
  const gif = GIFEncoder();
  const soKhung = Math.max(2, Math.round(giay * fps));
  for (let i = 0; i < soKhung; i++) {
    ve(i / fps);
    const chiSo = applyPalette(c.getImageData(0, 0, r, h).data, bang);
    gif.writeFrame(chiSo, r, h, { palette: i === 0 ? bang : undefined, delay: Math.round(1000 / fps), repeat: 0 });
    tienDo?.((i + 1) / soKhung);
    if (i % 3 === 2) await ngu(0);
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}
