// Vẽ favicon trên canvas theo tuỳ chọn, sinh favicon.svg, đổi chữ thành đường viền véc-tơ.
// Mọi thứ chạy trên trình duyệt.

export type Nguon = 'anh' | 'chu' | 'emoji' | 'icon';
export type Hinh = 'vuong' | 'bo' | 'tron' | 'trong';

export interface TuyChonIcon {
  nguon: Nguon;
  /** ảnh đã giải mã (nguồn ảnh) */
  anh: CanvasImageSource | null;
  anhRong: number;
  anhCao: number;
  /** mã SVG gốc khi người dùng tải file .svg */
  svgGoc: string | null;
  chu: string;
  phong: string;
  dam: number;
  mauChu: string;
  coChu: number; // % cạnh vùng nội dung
  dichDoc: number; // % cạnh, âm là lên trên
  emoji: string;
  /** các chuỗi d của biểu tượng Phosphor (khung 256) */
  iconD: string[];
  mauIcon: string;
  hinh: Hinh;
  bo: number; // % cạnh, 0 đến 50
  nenKieu: 'mau' | 'dai';
  mau1: string;
  mau2: string;
  gocDai: number; // độ
  le: number; // % cạnh mỗi bên
  bong: boolean;
}

export const PHONG_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';

/** 2 điểm đầu cuối của dải màu theo góc (độ), trong khung vuông cạnh s */
function diemDai(goc: number, s: number) {
  const r = ((goc - 90) * Math.PI) / 180;
  const dx = Math.cos(r) * s * 0.5;
  const dy = Math.sin(r) * s * 0.5;
  return { x1: s / 2 - dx, y1: s / 2 - dy, x2: s / 2 + dx, y2: s / 2 + dy };
}

function duongHinh(ctx: CanvasRenderingContext2D, s: number, hinh: Hinh, bo: number) {
  ctx.beginPath();
  if (hinh === 'tron') ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
  else if (hinh === 'bo') ctx.roundRect(0, 0, s, s, (Math.min(50, Math.max(0, bo)) / 100) * s);
  else ctx.rect(0, 0, s, s);
}

function toNen(ctx: CanvasRenderingContext2D, s: number, tc: TuyChonIcon) {
  if (tc.nenKieu === 'dai') {
    const d = diemDai(tc.gocDai, s);
    const g = ctx.createLinearGradient(d.x1, d.y1, d.x2, d.y2);
    g.addColorStop(0, tc.mau1);
    g.addColorStop(1, tc.mau2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = tc.mau1;
}

export function hoPhong(phong: string): string {
  return `"${phong}", "Montserrat Variable", sans-serif`;
}

export interface CachVe {
  /** nền phủ kín khung vuông (apple-touch-icon, maskable): iOS và Android tự bo góc */
  nenDay?: boolean;
  /** thu nội dung vào vùng an toàn của icon maskable (hình tròn 80% cạnh) */
  maskable?: boolean;
  /** chỉ vẽ phần nội dung, không nền (dùng để đổi chữ thành véc-tơ) */
  chiNoiDung?: boolean;
}

/** Vẽ phần nội dung (ảnh, chữ, emoji, biểu tượng) vào ô vuông (x, y, canh) */
function veNoiDung(ctx: CanvasRenderingContext2D, tc: TuyChonIcon, x: number, y: number, canh: number) {
  if (tc.nguon === 'anh') {
    if (!tc.anh || !tc.anhRong || !tc.anhCao) return;
    const tl = Math.min(canh / tc.anhRong, canh / tc.anhCao);
    const w = tc.anhRong * tl;
    const h = tc.anhCao * tl;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tc.anh, x + (canh - w) / 2, y + (canh - h) / 2, w, h);
    return;
  }
  if (tc.nguon === 'icon') {
    if (!tc.iconD.length) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(canh / 256, canh / 256);
    ctx.fillStyle = tc.mauIcon;
    for (const d of tc.iconD) ctx.fill(new Path2D(d));
    ctx.restore();
    return;
  }
  const chu = tc.nguon === 'emoji' ? tc.emoji : tc.chu;
  if (!chu.trim()) return;
  const font = tc.nguon === 'emoji' ? PHONG_EMOJI : hoPhong(tc.phong);
  const dam = tc.nguon === 'emoji' ? 400 : tc.dam;
  let co = (canh * (tc.nguon === 'emoji' ? 0.86 : tc.coChu / 100));
  ctx.font = `${dam} ${co}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let m = ctx.measureText(chu);
  // chữ dài hơn vùng nội dung thì thu nhỏ cho vừa
  const rong = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  if (rong > canh) {
    co *= canh / rong;
    ctx.font = `${dam} ${co}px ${font}`;
    m = ctx.measureText(chu);
  }
  const tren = m.actualBoundingBoxAscent;
  const duoi = m.actualBoundingBoxDescent;
  // canh giữa theo khung bao thật của nét chữ, không theo đường cơ sở
  const lechNgang = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
  const cx = x + canh / 2 + lechNgang;
  const cy = y + canh / 2 + (tren - duoi) / 2 + (tc.nguon === 'chu' ? (tc.dichDoc / 100) * canh : 0);
  ctx.fillStyle = tc.mauChu;
  ctx.fillText(chu, cx, cy);
}

/** Vẽ icon cạnh s lên ctx (canvas đã đặt đúng cỡ) */
export function veIcon(ctx: CanvasRenderingContext2D, s: number, tc: TuyChonIcon, cach: CachVe = {}) {
  ctx.clearRect(0, 0, s, s);
  const coNen = !cach.chiNoiDung && (tc.hinh !== 'trong' || cach.nenDay || cach.maskable);
  if (coNen) {
    ctx.save();
    if (cach.nenDay || cach.maskable) {
      ctx.beginPath();
      ctx.rect(0, 0, s, s);
    }
    else duongHinh(ctx, s, tc.hinh, tc.bo);
    toNen(ctx, s, tc);
    if (tc.hinh === 'trong' && (cach.nenDay || cach.maskable) && tc.nenKieu === 'mau') ctx.fillStyle = tc.mau1;
    ctx.fill();
    ctx.restore();
  }
  let le = (Math.min(40, Math.max(0, tc.le)) / 100) * s;
  if (cach.maskable) le = Math.max(le, s * 0.2); // nội dung nằm trong vòng tròn an toàn 80%
  else if (cach.nenDay && tc.hinh === 'tron') le = Math.max(le, s * 0.12);
  const canh = s - le * 2;
  ctx.save();
  if (tc.bong && !cach.chiNoiDung) {
    ctx.shadowColor = 'rgba(14, 20, 48, 0.32)';
    ctx.shadowBlur = s * 0.045;
    ctx.shadowOffsetY = s * 0.022;
  }
  veNoiDung(ctx, tc, le, le, canh);
  ctx.restore();
}

/** Vẽ icon ra canvas mới. Cỡ nhỏ (dưới 64) vẽ ở cỡ gấp 4 rồi thu dần để nét mịn */
export function veRaCanvas(s: number, tc: TuyChonIcon, cach: CachVe = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const ctx = cv.getContext('2d')!;
  if (s >= 64) {
    veIcon(ctx, s, tc, cach);
    return cv;
  }
  let nguon = veRaCanvas(s * 4, tc, cach);
  let co = s * 4;
  while (co / 2 >= s) {
    const tam = document.createElement('canvas');
    co = co / 2;
    tam.width = tam.height = co;
    const c = tam.getContext('2d')!;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(nguon, 0, 0, co, co);
    nguon = tam;
  }
  ctx.drawImage(nguon, 0, 0);
  return cv;
}

export function canvasRaBlob(cv: HTMLCanvasElement, kieu = 'image/png', chatLuong?: number): Promise<Blob> {
  return new Promise((xong, loi) => cv.toBlob((b) => (b ? xong(b) : loi(new Error('Không xuất được ảnh'))), kieu, chatLuong));
}

// ---------- Đổi nét chữ thành đường viền véc-tơ ----------

/** Dò biên vùng đặc (alpha ≥ 128) của ảnh thành các đa giác khép kín, rồi rút gọn điểm */
export function doBien(du: Uint8ClampedArray, w: number, h: number, saiSo = 0.75): string {
  const dac = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && du[(y * w + x) * 4 + 3] >= 128;
  const W = w + 1;
  const ke = new Map<number, number[]>();
  const them = (x1: number, y1: number, x2: number, y2: number) => {
    const a = y1 * W + x1;
    const ds = ke.get(a);
    if (ds) ds.push(y2 * W + x2);
    else ke.set(a, [y2 * W + x2]);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!dac(x, y)) continue;
      if (!dac(x, y - 1)) them(x, y, x + 1, y);
      if (!dac(x + 1, y)) them(x + 1, y, x + 1, y + 1);
      if (!dac(x, y + 1)) them(x + 1, y + 1, x, y + 1);
      if (!dac(x - 1, y)) them(x, y + 1, x, y);
    }
  const vong: [number, number][][] = [];
  for (const [batDau] of ke) {
    while (ke.get(batDau)?.length) {
      const diem: [number, number][] = [];
      let a = batDau;
      for (let buoc = 0; buoc < 1e6; buoc++) {
        diem.push([a % W, Math.floor(a / W)]);
        const ds = ke.get(a)!;
        const b = ds.pop()!;
        if (!ds.length) ke.delete(a);
        a = b;
        if (a === batDau) break;
      }
      if (diem.length >= 4) vong.push(diem);
    }
  }
  const f = (n: number) => (Math.round(n * 10) / 10).toString();
  return vong
    .map((v) => rutGon(boThang(v), saiSo))
    .filter((v) => v.length >= 3)
    .map((v) => `M${v.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`)
    .join('');
}

/** Bỏ điểm nằm giữa 2 đoạn thẳng hàng */
function boThang(v: [number, number][]): [number, number][] {
  const n = v.length;
  return v.filter((p, i) => {
    const a = v[(i - 1 + n) % n];
    const b = v[(i + 1) % n];
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
  });
}

/** Rút gọn đa giác khép kín bằng thuật toán Ramer–Douglas–Peucker */
function rutGon(v: [number, number][], e: number): [number, number][] {
  if (v.length < 6) return v;
  const rdp = (ds: [number, number][]): [number, number][] => {
    if (ds.length < 3) return ds;
    const [a, b] = [ds[0], ds[ds.length - 1]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dai = Math.hypot(dx, dy) || 1;
    let max = 0;
    let vt = 0;
    for (let i = 1; i < ds.length - 1; i++) {
      const d = Math.abs(dy * ds[i][0] - dx * ds[i][1] + b[0] * a[1] - b[1] * a[0]) / dai;
      if (d > max) {
        max = d;
        vt = i;
      }
    }
    if (max <= e) return [a, b];
    const t = rdp(ds.slice(0, vt + 1));
    return [...t.slice(0, -1), ...rdp(ds.slice(vt))];
  };
  const giua = Math.floor(v.length / 2);
  const nua1 = rdp(v.slice(0, giua + 1));
  const nua2 = rdp([...v.slice(giua), v[0]]);
  return [...nua1.slice(0, -1), ...nua2.slice(0, -1)];
}

// ---------- favicon.svg ----------
const thoat = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sinh favicon.svg (khung 512). Nguồn là ảnh điểm (PNG, JPG) thì trả null */
export function taoSvg(tc: TuyChonIcon): string | null {
  const S = 512;
  if (tc.nguon === 'anh' && !tc.svgGoc) return null;
  const defs: string[] = [];
  const phan: string[] = [];
  let fillNen = tc.mau1;
  if (tc.nenKieu === 'dai') {
    const d = diemDai(tc.gocDai, S);
    defs.push(`<linearGradient id="n" gradientUnits="userSpaceOnUse" x1="${d.x1.toFixed(1)}" y1="${d.y1.toFixed(1)}" x2="${d.x2.toFixed(1)}" y2="${d.y2.toFixed(1)}"><stop offset="0" stop-color="${tc.mau1}"/><stop offset="1" stop-color="${tc.mau2}"/></linearGradient>`);
    fillNen = 'url(#n)';
  }
  if (tc.hinh === 'tron') phan.push(`<circle cx="256" cy="256" r="256" fill="${fillNen}"/>`);
  else if (tc.hinh === 'bo') phan.push(`<rect width="512" height="512" rx="${((Math.min(50, tc.bo) / 100) * S).toFixed(1)}" fill="${fillNen}"/>`);
  else if (tc.hinh === 'vuong') phan.push(`<rect width="512" height="512" fill="${fillNen}"/>`);
  const le = (Math.min(40, Math.max(0, tc.le)) / 100) * S;
  const canh = S - le * 2;
  if (tc.bong) defs.push('<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="11" stdDeviation="11" flood-color="#0e1430" flood-opacity="0.32"/></filter>');
  const locBong = tc.bong ? ' filter="url(#b)"' : '';
  let noiDung = '';
  if (tc.nguon === 'anh' && tc.svgGoc) {
    const b64 = btoa(unescape(encodeURIComponent(tc.svgGoc)));
    noiDung = `<image href="data:image/svg+xml;base64,${b64}" x="${le.toFixed(1)}" y="${le.toFixed(1)}" width="${canh.toFixed(1)}" height="${canh.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`;
  } else if (tc.nguon === 'icon') {
    const tl = canh / 256;
    noiDung = `<g transform="translate(${le.toFixed(1)} ${le.toFixed(1)}) scale(${tl.toFixed(4)})" fill="${tc.mauIcon}">${tc.iconD.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  } else if (tc.nguon === 'emoji') {
    if (!tc.emoji.trim()) return null;
    noiDung = `<text x="256" y="256" dominant-baseline="central" text-anchor="middle" font-size="${(canh * 0.86).toFixed(0)}" font-family='${PHONG_EMOJI.replace(/"/g, '')}'>${thoat(tc.emoji)}</text>`;
  } else {
    // chữ: vẽ riêng nét chữ ở 512px rồi dò biên thành đường véc-tơ, để favicon.svg giống hệt phông đã chọn
    if (!tc.chu.trim()) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    veIcon(ctx, S, { ...tc, mauChu: '#000', bong: false }, { chiNoiDung: true });
    const d = doBien(ctx.getImageData(0, 0, S, S).data, S, S);
    if (!d) return null;
    noiDung = `<path fill="${tc.mauChu}" d="${d}"/>`;
  }
  if (noiDung) phan.push(tc.bong ? `<g${locBong}>${noiDung}</g>` : noiDung);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${phan.join('')}</svg>`;
}

/** Lấy các chuỗi d trong phần thân SVG của biểu tượng Phosphor */
export function layD(than: string): string[] {
  return [...than.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
}
