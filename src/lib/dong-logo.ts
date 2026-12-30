// Vẽ dấu (logo, chữ hoặc cả 2) lên ảnh cho công cụ đóng logo. Chạy bằng canvas trên trình duyệt.
// Dấu được dựng thành 1 tấm canvas riêng (taoDau) ở đúng cỡ điểm ảnh cần vẽ cho nét,
// rồi đặt lên ảnh ở 1 vị trí (theo 9 điểm neo hoặc tự do theo %) hoặc lặp phủ kín (veDau).

export interface TuyChonDau {
  coLogo: boolean;
  coChu: boolean;
  chu: string;
  mauChu: string;
  phong: string;
  dam: number;
  vien: boolean;
  mauVien: string;
  /** độ dày viền, % cỡ chữ */
  dayVien: number;
  bong: boolean;
  /** khi có cả logo và chữ: logo trên chữ hoặc logo cạnh chữ */
  boCuc: string;
  /** 0–8 theo lưới 3×3, -1 là đặt tự do theo x, y */
  neo: number;
  /** tâm dấu, % chiều rộng / chiều cao ảnh (khi neo = -1) */
  x: number;
  y: number;
  xoay: number;
  lap: boolean;
  gocLap: number;
  co: number;
  mo: number;
  le: number;
  hoaTron: string;
  tuSangToi: boolean;
}

export const MAC_DINH_DAU: TuyChonDau = {
  coLogo: true,
  coChu: false,
  chu: '© Tên cửa hàng của bạn',
  mauChu: '#FFFFFF',
  phong: 'montserrat',
  dam: 700,
  vien: false,
  mauVien: '#0E1430',
  dayVien: 6,
  bong: true,
  boCuc: 'canh',
  neo: 8,
  x: 80,
  y: 88,
  xoay: 0,
  lap: false,
  gocLap: -30,
  co: 22,
  mo: 10,
  le: 4,
  hoaTron: 'source-over',
  tuSangToi: false,
};

export const PHONG: Record<string, { ten: string; ho: string }> = {
  montserrat: { ten: 'Montserrat', ho: '"Montserrat Variable"' },
  'be-vietnam': { ten: 'Be Vietnam Pro', ho: '"Be Vietnam Pro"' },
  lora: { ten: 'Lora', ho: '"Lora Variable"' },
  dancing: { ten: 'Dancing Script', ho: '"Dancing Script Variable"' },
};

export const hoPhong = (ma: string) => `${(PHONG[ma] ?? PHONG.montserrat).ho}, system-ui, sans-serif`;

/** Chờ phông tải xong để canvas vẽ đúng phông (canvas không tự chờ như HTML) */
export async function napPhong(tc: Pick<TuyChonDau, 'phong' | 'dam' | 'chu'>): Promise<void> {
  try {
    await document.fonts.load(`${tc.dam} 40px ${hoPhong(tc.phong)}`, tc.chu || 'Aa');
  } catch {
    /* trình duyệt không có FontFaceSet: vẽ bằng phông dự phòng */
  }
}

export interface AnhNguon {
  nguon: CanvasImageSource;
  rong: number;
  cao: number;
}

export interface Dau {
  cv: HTMLCanvasElement;
  /** cỡ phần nội dung (không tính lề chừa cho viền, bóng), điểm ảnh */
  rong: number;
  cao: number;
  /** lề chừa mỗi bên, điểm ảnh */
  dem: number;
}

let doChu: CanvasRenderingContext2D | null = null;

/** Độ sáng trung bình (0–1) của phần có màu trong ảnh, tính theo độ đục */
function doSangCoAlpha(c: CanvasRenderingContext2D, w: number, h: number): number {
  const k = Math.min(1, 64 / Math.max(w, h));
  const nho = document.createElement('canvas');
  nho.width = Math.max(1, Math.round(w * k));
  nho.height = Math.max(1, Math.round(h * k));
  const cn = nho.getContext('2d', { willReadFrequently: true })!;
  cn.drawImage(c.canvas, 0, 0, nho.width, nho.height);
  const d = cn.getImageData(0, 0, nho.width, nho.height).data;
  let tong = 0;
  let trongSo = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    tong += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    trongSo += a;
  }
  return trongSo ? tong / trongSo / 255 : 0.5;
}

/** Độ sáng trung bình (0–1) của 1 vùng ảnh (toạ độ theo điểm ảnh của nguồn) */
export function doSangVung(n: AnhNguon, x: number, y: number, w: number, h: number): number {
  const x0 = Math.max(0, Math.min(n.rong - 1, x));
  const y0 = Math.max(0, Math.min(n.cao - 1, y));
  const w0 = Math.max(1, Math.min(n.rong - x0, w));
  const h0 = Math.max(1, Math.min(n.cao - y0, h));
  const nho = document.createElement('canvas');
  nho.width = nho.height = 24;
  const c = nho.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(n.nguon, x0, y0, w0, h0, 0, 0, 24, 24);
  const d = c.getImageData(0, 0, 24, 24).data;
  let tong = 0;
  for (let i = 0; i < d.length; i += 4) tong += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return tong / (d.length / 4) / 255;
}

/**
 * Dựng tấm dấu rộng rongPx điểm ảnh.
 * @param nenSang độ sáng nền dưới dấu (0–1). Có thì dấu tự đổi sang trắng hoặc đen khi quá gần màu nền.
 */
export function taoDau(tc: TuyChonDau, logo: AnhNguon | null, rongPx: number, nenSang?: number): Dau | null {
  const coLogo = tc.coLogo && !!logo;
  const chu = tc.coChu ? tc.chu.trim() : '';
  if ((!coLogo && !chu) || !(rongPx > 0)) return null;

  const F = 100;
  const font = `${tc.dam} ${F}px ${hoPhong(tc.phong)}`;
  let tw = 0;
  let len = 0;
  let xuong = 0;
  let trai = 0;
  if (chu) {
    doChu ??= document.createElement('canvas').getContext('2d')!;
    doChu.font = font;
    const m = doChu.measureText(chu);
    trai = m.actualBoundingBoxLeft;
    tw = Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    len = m.actualBoundingBoxAscent;
    xuong = m.actualBoundingBoxDescent;
  }
  const th = Math.max(1, len + xuong);

  // bố cục trong hệ đơn vị tạm, sau đó co giãn về rongPx
  let W: number;
  let H: number;
  let oLogo: [number, number, number, number] | null = null;
  let oChu: [number, number] | null = null;
  if (coLogo && chu) {
    const ar = logo!.rong / logo!.cao;
    const cuaChu = Math.max(th, F * 0.75);
    if (tc.boCuc === 'tren') {
      let lw = cuaChu * 2.2 * ar;
      lw = Math.min(lw, Math.max(tw, F * 2));
      const lh = lw / ar;
      const gian = F * 0.25;
      W = Math.max(lw, tw);
      H = lh + gian + th;
      oLogo = [(W - lw) / 2, 0, lw, lh];
      oChu = [(W - tw) / 2, lh + gian];
    } else {
      const lh = cuaChu * 1.35;
      const lw = lh * ar;
      const gian = F * 0.3;
      W = lw + gian + tw;
      H = Math.max(lh, th);
      oLogo = [0, (H - lh) / 2, lw, lh];
      oChu = [lw + gian, (H - th) / 2];
    }
  } else if (coLogo) {
    W = logo!.rong;
    H = logo!.cao;
    oLogo = [0, 0, W, H];
  } else {
    W = tw;
    H = th;
    oChu = [0, 0];
  }

  const k = rongPx / W;
  const rong = Math.max(1, Math.round(W * k));
  const cao = Math.max(1, Math.round(H * k));
  if (rong > 12000 || cao > 12000) return null;
  const vien = chu && tc.vien ? (tc.dayVien / 100) * F * k : 0;
  const mo = tc.bong ? Math.max(1.5, Math.min(rong, cao) * 0.06) : 0;
  const dem = Math.ceil(vien + mo * 2 + 2);

  // lượt 1: nội dung, chưa có bóng
  const nd = document.createElement('canvas');
  nd.width = rong + dem * 2;
  nd.height = cao + dem * 2;
  const c = nd.getContext('2d', { willReadFrequently: true })!;
  c.translate(dem, dem);
  c.scale(k, k);
  c.imageSmoothingQuality = 'high';
  if (oLogo) c.drawImage(logo!.nguon, ...oLogo);
  if (oChu) {
    c.font = font;
    c.textBaseline = 'alphabetic';
    const x = oChu[0] + trai;
    const y = oChu[1] + len;
    if (vien) {
      c.lineJoin = 'round';
      c.miterLimit = 2;
      c.strokeStyle = tc.mauVien;
      c.lineWidth = ((tc.dayVien / 100) * F) * 2;
      c.strokeText(chu, x, y);
    }
    c.fillStyle = tc.mauChu;
    c.fillText(chu, x, y);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);

  if (nenSang !== undefined) {
    const sangDau = doSangCoAlpha(c, nd.width, nd.height);
    if (Math.abs(sangDau - nenSang) < 0.35) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = nenSang > 0.5 ? '#141414' : '#FFFFFF';
      c.fillRect(0, 0, nd.width, nd.height);
      c.globalCompositeOperation = 'source-over';
    }
  }
  if (!mo) return { cv: nd, rong, cao, dem };

  // lượt 2: thêm bóng mềm phía dưới
  const ra = document.createElement('canvas');
  ra.width = nd.width;
  ra.height = nd.height;
  const r = ra.getContext('2d')!;
  r.shadowColor = 'rgba(0, 0, 0, 0.42)';
  r.shadowBlur = mo;
  r.shadowOffsetY = mo * 0.3;
  r.drawImage(nd, 0, 0);
  nd.width = nd.height = 0;
  return { cv: ra, rong, cao, dem };
}

export interface HopDau {
  /** tâm và cỡ dấu theo điểm ảnh của ảnh */
  cx: number;
  cy: number;
  rong: number;
  cao: number;
}

/**
 * Đặt dấu lên ảnh W×H. Ngữ cảnh c có thể đã được co giãn (k = số điểm ảnh thật trên 1 điểm ảnh của ảnh),
 * để dấu được dựng đúng độ nét. nen dùng để đo độ sáng khi bật tự đổi sáng/tối.
 * viTriRieng: tâm dấu riêng cho ảnh này (% ảnh), bỏ qua neo.
 * Trả về hộp của dấu (khi không lặp) để trang kiểm tra chạm và kéo.
 */
export function veDau(
  c: CanvasRenderingContext2D,
  W: number,
  H: number,
  tc: TuyChonDau,
  logo: AnhNguon | null,
  k = 1,
  nen?: AnhNguon,
  viTriRieng?: { x: number; y: number } | null,
): HopDau | null {
  const rongDau = (W * tc.co) / 100;
  let dau = taoDau(tc, logo, rongDau * k);
  if (!dau) return null;
  const caoDau = dau.cao / k;
  const tiLeNen = nen ? nen.rong / W : 1;

  let cx = 0;
  let cy = 0;
  if (!tc.lap) {
    if (viTriRieng || tc.neo < 0) {
      const v = viTriRieng ?? tc;
      cx = (v.x / 100) * W;
      cy = (v.y / 100) * H;
    } else {
      const le = (Math.min(W, H) * tc.le) / 100;
      const cot = tc.neo % 3;
      const hang = Math.floor(tc.neo / 3);
      cx = cot === 0 ? le + rongDau / 2 : cot === 1 ? W / 2 : W - le - rongDau / 2;
      cy = hang === 0 ? le + caoDau / 2 : hang === 1 ? H / 2 : H - le - caoDau / 2;
    }
  }
  if (tc.tuSangToi && nen) {
    const sang = tc.lap
      ? doSangVung(nen, 0, 0, nen.rong, nen.cao)
      : doSangVung(nen, (cx - rongDau / 2) * tiLeNen, (cy - caoDau / 2) * tiLeNen, rongDau * tiLeNen, caoDau * tiLeNen);
    dau = taoDau(tc, logo, rongDau * k, sang) ?? dau;
  }

  const dem = dau.dem / k;
  const wv = dau.cv.width / k;
  const hv = dau.cv.height / k;
  c.save();
  c.globalAlpha = 1 - tc.mo / 100;
  c.globalCompositeOperation = (tc.hoaTron || 'source-over') as GlobalCompositeOperation;
  c.imageSmoothingQuality = 'high';
  if (!tc.lap) {
    c.translate(cx, cy);
    c.rotate((tc.xoay * Math.PI) / 180);
    c.drawImage(dau.cv, -rongDau / 2 - dem, -caoDau / 2 - dem, wv, hv);
    c.restore();
    return { cx, cy, rong: rongDau, cao: caoDau };
  }
  // lặp so le theo góc chọn. Thanh "lề" lúc này là khoảng cách giữa các dấu
  const gian = (W * (tc.le + 1)) / 100;
  const buocX = rongDau + gian * 2.2;
  const buocY = caoDau + gian * 2.2;
  const banKinh = Math.hypot(W, H) / 2;
  c.translate(W / 2, H / 2);
  c.rotate((tc.gocLap * Math.PI) / 180);
  const soHang = Math.ceil(banKinh / buocY) + 1;
  const soCot = Math.ceil(banKinh / buocX) + 1;
  for (let i = -soHang; i <= soHang; i++) {
    const lech = i % 2 === 0 ? 0 : buocX / 2;
    for (let j = -soCot; j <= soCot; j++) c.drawImage(dau.cv, j * buocX + lech - rongDau / 2 - dem, i * buocY - caoDau / 2 - dem, wv, hv);
  }
  c.restore();
  return null;
}
