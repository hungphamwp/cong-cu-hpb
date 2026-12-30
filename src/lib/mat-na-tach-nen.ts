// Xử lý mặt nạ (kênh alpha, 1 byte mỗi điểm ảnh) cho công cụ tách nền:
// cọ xoá / khôi phục, co giãn mép, làm mềm mép, tìm khung chủ thể, lưu vùng để hoàn tác.
// Mọi hàm chạy trên mảng Uint8ClampedArray cỡ rộng × cao, không đụng tới canvas.

export type MatNa = Uint8ClampedArray;

export interface Vung {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Lọc max (giãn) hoặc min (co) 1 chiều với cửa sổ 2r+1, thuật toán van Herk / Gil-Werman, O(n) */
function locMotChieu(nguon: MatNa, dich: MatNa, dai: number, soHang: number, buoc: number, buocHang: number, r: number, laMax: boolean, g: Uint8ClampedArray, h: Uint8ClampedArray) {
  const k = 2 * r + 1;
  const tot = laMax ? (a: number, b: number) => (a > b ? a : b) : (a: number, b: number) => (a < b ? a : b);
  const bien = laMax ? 0 : 255;
  const n = dai + 2 * r;
  for (let hang = 0; hang < soHang; hang++) {
    const goc = hang * buocHang;
    const lay = (i: number) => {
      const j = i - r;
      if (j < 0 || j >= dai) return laMax ? bien : nguon[goc + (j < 0 ? 0 : dai - 1) * buoc];
      return nguon[goc + j * buoc];
    };
    for (let i = 0; i < n; i++) g[i] = i % k === 0 ? lay(i) : tot(g[i - 1], lay(i));
    for (let i = n - 1; i >= 0; i--) h[i] = i === n - 1 || (i + 1) % k === 0 ? lay(i) : tot(h[i + 1], lay(i));
    for (let i = 0; i < dai; i++) dich[goc + i * buoc] = tot(h[i], g[i + k - 1]);
  }
}

/** Co (r < 0) hoặc giãn (r > 0) mặt nạ r điểm ảnh. Trả mảng mới. */
export function coGian(a: MatNa, w: number, h: number, r: number): MatNa {
  const rr = Math.round(Math.abs(r));
  if (!rr) return a.slice();
  const laMax = r > 0;
  const tam = new Uint8ClampedArray(a.length);
  const ra = new Uint8ClampedArray(a.length);
  const g = new Uint8ClampedArray(Math.max(w, h) + 2 * rr + 2);
  const hh = new Uint8ClampedArray(g.length);
  locMotChieu(a, tam, w, h, 1, w, rr, laMax, g, hh);
  locMotChieu(tam, ra, h, w, w, 1, rr, laMax, g, hh);
  return ra;
}

/** Làm mềm mép: 3 lượt mờ hộp (gần giống mờ Gauss) bán kính r. Sửa tại chỗ. */
export function lamMem(a: MatNa, w: number, h: number, r: number): MatNa {
  const rr = Math.round(r);
  if (rr < 1) return a;
  const tam = new Uint8ClampedArray(a.length);
  const lan = (nguon: MatNa, dich: MatNa, dai: number, soHang: number, buoc: number, buocHang: number) => {
    const rong = rr * 2 + 1;
    for (let hang = 0; hang < soHang; hang++) {
      const goc = hang * buocHang;
      let tong = 0;
      for (let i = -rr; i <= rr; i++) tong += nguon[goc + Math.min(dai - 1, Math.max(0, i)) * buoc];
      for (let i = 0; i < dai; i++) {
        dich[goc + i * buoc] = tong / rong;
        tong += nguon[goc + Math.min(dai - 1, i + rr + 1) * buoc] - nguon[goc + Math.max(0, i - rr) * buoc];
      }
    }
  };
  for (let luot = 0; luot < 3; luot++) {
    lan(a, tam, w, h, 1, w);
    lan(tam, a, h, w, w, 1);
  }
  return a;
}

/** Alpha cuối cùng = mặt nạ đã sửa → co/giãn mép → làm mềm mép */
export function alphaCuoi(matNa: MatNa, w: number, h: number, gian: number, mem: number): MatNa {
  const a = coGian(matNa, w, h, gian);
  return lamMem(a, w, h, mem);
}

/** Khung bao chủ thể (điểm có alpha > ngưỡng). Không có chủ thể thì trả null. */
export function khungChuThe(a: MatNa, w: number, h: number, nguong = 8): Vung | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const goc = y * w;
    let trai = -1;
    for (let x = 0; x < w; x++) {
      if (a[goc + x] > nguong) {
        trai = x;
        break;
      }
    }
    if (trai < 0) continue;
    let phai = trai;
    for (let x = w - 1; x > trai; x--) {
      if (a[goc + x] > nguong) {
        phai = x;
        break;
      }
    }
    if (trai < x0) x0 = trai;
    if (phai > x1) x1 = phai;
    if (y < y0) y0 = y;
    y1 = y;
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Vẽ 1 nét cọ hình viên thuốc từ (x0, y0) tới (x1, y1), bán kính r, mép khử răng cưa.
 * xoa = true: hạ alpha về 0. xoa = false (khôi phục): nâng alpha lên 255.
 * Trả vùng đã đổi.
 */
export function veNet(m: MatNa, w: number, h: number, x0: number, y0: number, x1: number, y1: number, r: number, xoa: boolean): Vung | null {
  const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - r - 1));
  const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - r - 1));
  const bx1 = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + r + 1));
  const by1 = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + r + 1));
  if (bx1 < bx0 || by1 < by0) return null;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dd = dx * dx + dy * dy;
  for (let y = by0; y <= by1; y++) {
    const py = y + 0.5;
    for (let x = bx0; x <= bx1; x++) {
      const px = x + 0.5;
      let t = dd ? ((px - x0) * dx + (py - y0) * dy) / dd : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const kx = px - (x0 + t * dx);
      const ky = py - (y0 + t * dy);
      const phu = r + 0.5 - Math.sqrt(kx * kx + ky * ky);
      if (phu <= 0) continue;
      const p = phu >= 1 ? 1 : phu;
      const i = y * w + x;
      if (xoa) m[i] = m[i] * (1 - p);
      else {
        const v = 255 * p;
        if (v > m[i]) m[i] = v;
      }
    }
  }
  return { x: bx0, y: by0, w: bx1 - bx0 + 1, h: by1 - by0 + 1 };
}

export function gopVung(a: Vung | null, b: Vung | null): Vung | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Chép 1 vùng của mặt nạ ra mảng riêng (để hoàn tác) */
export function catVung(m: MatNa, w: number, v: Vung): Uint8ClampedArray {
  const ra = new Uint8ClampedArray(v.w * v.h);
  for (let y = 0; y < v.h; y++) ra.set(m.subarray((v.y + y) * w + v.x, (v.y + y) * w + v.x + v.w), y * v.w);
  return ra;
}

export function danVung(m: MatNa, w: number, v: Vung, du: Uint8ClampedArray): void {
  for (let y = 0; y < v.h; y++) m.set(du.subarray(y * v.w, (y + 1) * v.w), (v.y + y) * w + v.x);
}

export interface Buoc {
  vung: Vung;
  truoc: Uint8ClampedArray;
  sau: Uint8ClampedArray;
}

/** Ngăn hoàn tác / làm lại theo vùng, giới hạn số bước và tổng bộ nhớ */
export class LichSu {
  private lui: Buoc[] = [];
  private toi: Buoc[] = [];
  constructor(private toiDaBuoc = 40, private toiDaByte = 48 * 1024 * 1024) {}
  them(b: Buoc) {
    this.lui.push(b);
    this.toi = [];
    let tong = this.lui.reduce((t, x) => t + x.truoc.length * 2, 0);
    while (this.lui.length > 1 && (this.lui.length > this.toiDaBuoc || tong > this.toiDaByte)) {
      const bo = this.lui.shift()!;
      tong -= bo.truoc.length * 2;
    }
  }
  hoanTac(m: MatNa, w: number): Vung | null {
    const b = this.lui.pop();
    if (!b) return null;
    danVung(m, w, b.vung, b.truoc);
    this.toi.push(b);
    return b.vung;
  }
  lamLai(m: MatNa, w: number): Vung | null {
    const b = this.toi.pop();
    if (!b) return null;
    danVung(m, w, b.vung, b.sau);
    this.lui.push(b);
    return b.vung;
  }
  get coLui() {
    return this.lui.length > 0;
  }
  get coToi() {
    return this.toi.length > 0;
  }
}
