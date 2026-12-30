// Đọc ảnh, xuất ảnh và vẽ ảnh mẫu bằng canvas. Tất cả chạy trên trình duyệt.

export interface AnhDaDoc {
  nguon: ImageBitmap | HTMLImageElement;
  rong: number;
  cao: number;
}

/** Đọc file ảnh. Ném lỗi nếu trình duyệt không giải mã được (ví dụ HEIC trên Chrome). */
export async function docAnh(tep: Blob): Promise<AnhDaDoc> {
  if ('createImageBitmap' in window) {
    try {
      const bm = await createImageBitmap(tep, { imageOrientation: 'from-image' });
      return { nguon: bm, rong: bm.width, cao: bm.height };
    } catch {
      /* thử tiếp bằng thẻ img */
    }
  }
  const url = URL.createObjectURL(tep);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { nguon: img, rong: img.naturalWidth, cao: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function dongAnh(a: AnhDaDoc | null | undefined): void {
  if (a && 'close' in a.nguon) a.nguon.close();
}

export function canvasRaBlob(cv: HTMLCanvasElement, kieu: string, chatLuong?: number): Promise<Blob> {
  return new Promise((xong, hong) => {
    cv.toBlob((b) => (b ? xong(b) : hong(new Error('Không xuất được ảnh'))), kieu, chatLuong);
  });
}

export const DUOI: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function laHeic(tep: File): boolean {
  return /heic|heif/i.test(tep.type) || /\.(heic|heif)$/i.test(tep.name);
}

/**
 * Vẽ 1 ảnh mẫu (cảnh đồi núi lúc hoàng hôn, có hạt nhiễu cho giống ảnh chụp)
 * để người dùng bấm thử mà không cần có file.
 */
export function veAnhMau(rong: number, cao: number, kieu = 0): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = rong;
  cv.height = cao;
  const c = cv.getContext('2d')!;
  const bang = [
    { troi: ['#1A2247', '#5048F0', '#F7A072'], nui: ['#2B2F6B', '#1A2247', '#0E1430'], mat: '#FFE3B0' },
    { troi: ['#BFD4FF', '#E9EEFD', '#FFF4E0'], nui: ['#7C93D8', '#3F5FC8', '#1F3C9E'], mat: '#FFFFFF' },
    { troi: ['#0E1430', '#3B2A7A', '#C45BD6'], nui: ['#3A2C78', '#231B52', '#0E1430'], mat: '#FFD9F7' },
  ][kieu % 3];

  const g = c.createLinearGradient(0, 0, 0, cao);
  g.addColorStop(0, bang.troi[0]);
  g.addColorStop(0.55, bang.troi[1]);
  g.addColorStop(1, bang.troi[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, rong, cao);

  // mặt trời
  const mx = rong * (0.66 - kieu * 0.14);
  const my = cao * 0.42;
  const r = Math.min(rong, cao) * 0.13;
  const gm = c.createRadialGradient(mx, my, r * 0.2, mx, my, r * 3.2);
  gm.addColorStop(0, 'rgba(255,255,255,0.55)');
  gm.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gm;
  c.fillRect(0, 0, rong, cao);
  c.fillStyle = bang.mat;
  c.beginPath();
  c.arc(mx, my, r, 0, Math.PI * 2);
  c.fill();

  // 3 lớp núi
  let hat = 7 + kieu * 13;
  const ngau = () => {
    hat = (hat * 16807) % 2147483647;
    return hat / 2147483647;
  };
  bang.nui.forEach((mau, lop) => {
    const day = cao * (0.56 + lop * 0.14);
    const bienDo = cao * (0.16 - lop * 0.035);
    c.fillStyle = mau;
    c.beginPath();
    c.moveTo(0, cao);
    c.lineTo(0, day);
    const buoc = 10 + lop * 4;
    for (let i = 1; i <= buoc; i++) {
      const x = (rong / buoc) * i;
      const y = day - ngau() * bienDo + Math.sin(i * 1.7 + lop) * bienDo * 0.25;
      c.lineTo(x, y);
    }
    c.lineTo(rong, cao);
    c.closePath();
    c.fill();
  });

  // hạt nhiễu nhẹ để dung lượng giống ảnh chụp thật
  const duLieu = c.getImageData(0, 0, rong, cao);
  const d = duLieu.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (ngau() - 0.5) * 22;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  c.putImageData(duLieu, 0, 0);

  // chữ
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.font = `800 ${Math.round(Math.min(rong, cao) * 0.07)}px "Montserrat Variable", system-ui, sans-serif`;
  c.textBaseline = 'alphabetic';
  c.fillText('Ảnh mẫu HPB', rong * 0.06, cao * 0.92);
  return cv;
}
