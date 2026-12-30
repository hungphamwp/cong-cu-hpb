// Vẽ phụ đề lên canvas: dùng chung cho lớp chữ chồng trên video lúc xem và cho ảnh ghép khi xuất video phụ đề cứng.
// Vẽ bằng phông của trình duyệt (tự host qua Fontsource) nên dấu tiếng Việt luôn đúng, không phụ thuộc ffmpeg có phông hay không.
import { ngatHang } from './phu-de-2a';

export interface KieuChu {
  phong: string;
  /** cỡ chữ: phần trăm chiều cao video */
  co: number;
  mau: string;
  mauVien: string;
  /** độ dày viền: phần trăm cỡ chữ, 0 là không viền */
  vien: number;
  coNen: boolean;
  mauNen: string;
  /** 0 đến 1 */
  doDucNen: number;
  viTri: 'tren' | 'giua' | 'duoi';
  karaoke: boolean;
  mauKaraoke: string;
}

export const PHONG: Record<string, { ten: string; css: string }> = {
  'be-vietnam': { ten: 'Be Vietnam Pro', css: '"Be Vietnam Pro"' },
  montserrat: { ten: 'Montserrat', css: '"Montserrat Variable"' },
  lora: { ten: 'Lora (có chân)', css: '"Lora Variable"' },
  'dancing-script': { ten: 'Dancing Script (viết tay)', css: '"Dancing Script Variable"' },
};

export const KIEU_MAC_DINH: KieuChu = {
  phong: 'be-vietnam',
  co: 6,
  mau: '#ffffff',
  mauVien: '#000000',
  vien: 12,
  coNen: false,
  mauNen: '#000000',
  doDucNen: 0.6,
  viTri: 'duoi',
  karaoke: false,
  mauKaraoke: '#ffd400',
};

const cssPhong = (k: KieuChu) => (PHONG[k.phong] ?? PHONG['be-vietnam']).css;
const coChu = (cao: number, k: KieuChu) => Math.max(10, Math.round((cao * k.co) / 100));

/** Chờ phông chữ đã chọn tải xong (kể cả bộ ký tự tiếng Việt) trước khi vẽ */
export async function choPhong(k: KieuChu): Promise<void> {
  try {
    await document.fonts.load(`700 32px ${cssPhong(k)}`, 'Aa Ặặ Ữữ Ỵỵ đĐ');
  } catch {
    /* trình duyệt cũ: vẽ bằng phông dự phòng */
  }
}

/** Chia chữ của 1 dòng phụ đề thành các hàng để vẽ. Người dùng tự xuống dòng thì giữ nguyên. */
export function hangCuaDong(chu: string, kyTu: number, soHang: number): string[] {
  if (chu.includes('\n')) return chu.split('\n').map((h) => h.trim()).filter(Boolean);
  return ngatHang(chu, kyTu, soHang);
}

/** Vùng dọc (từ trên xuống) mà phụ đề có `soHang` hàng chiếm trên khung cao `cao`. Dùng để cắt ảnh ghép cho nhẹ. */
export function vungChu(cao: number, soHang: number, k: KieuChu): { tren: number; duoi: number } {
  const co = coChu(cao, k);
  const caoHang = co * 1.3;
  const dem = co * 0.5 + (co * k.vien) / 100;
  const tong = caoHang * soHang;
  const le = Math.round(cao * 0.06);
  let tren: number;
  if (k.viTri === 'tren') tren = le;
  else if (k.viTri === 'giua') tren = (cao - tong) / 2;
  else tren = cao - le - tong;
  return { tren: Math.max(0, Math.floor(tren - dem)), duoi: Math.min(cao, Math.ceil(tren + tong + dem)) };
}

/**
 * Vẽ các hàng chữ lên ctx (khung rộng × cao, gốc toạ độ ở góc trên trái của khung video).
 * tuDangDoc: chỉ số từ đang đọc (đếm cả các hàng) khi bật karaoke; -1 là chưa tới từ nào.
 */
export function veChu(ctx: CanvasRenderingContext2D, rong: number, cao: number, hang: string[], k: KieuChu, tuDangDoc = -1): void {
  if (!hang.length) return;
  const co = coChu(cao, k);
  const caoHang = co * 1.3;
  const tong = caoHang * hang.length;
  const le = Math.round(cao * 0.06);
  let tren: number;
  if (k.viTri === 'tren') tren = le;
  else if (k.viTri === 'giua') tren = (cao - tong) / 2;
  else tren = cao - le - tong;

  ctx.save();
  ctx.font = `700 ${co}px ${cssPhong(k)}, "Be Vietnam Pro", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const vien = (co * k.vien) / 100;
  const cach = ctx.measureText(' ').width;
  let demTu = 0;

  hang.forEach((h, i) => {
    const tuDs = h.split(' ').filter(Boolean);
    const rongTu = tuDs.map((t) => ctx.measureText(t).width);
    const rongHang = rongTu.reduce((a, b) => a + b, 0) + cach * Math.max(0, tuDs.length - 1);
    const giuaY = tren + caoHang * i + caoHang / 2;
    let x = (rong - rongHang) / 2;

    if (k.coNen) {
      const dx = co * 0.35;
      const dy = co * 0.12;
      ctx.fillStyle = k.mauNen;
      ctx.globalAlpha = k.doDucNen;
      const y0 = giuaY - caoHang / 2 - dy + co * 0.05;
      const r = Math.min(co * 0.25, 12);
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x - dx, y0, rongHang + dx * 2, caoHang + dy * 2 - co * 0.1, r);
      else ctx.rect(x - dx, y0, rongHang + dx * 2, caoHang + dy * 2 - co * 0.1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    tuDs.forEach((t, j) => {
      if (vien > 0) {
        ctx.lineWidth = vien * 2;
        ctx.strokeStyle = k.mauVien;
        ctx.strokeText(t, x, giuaY);
      }
      ctx.fillStyle = k.karaoke && demTu <= tuDangDoc ? k.mauKaraoke : k.mau;
      ctx.fillText(t, x, giuaY);
      x += rongTu[j] + cach;
      demTu++;
    });
  });
  ctx.restore();
}
