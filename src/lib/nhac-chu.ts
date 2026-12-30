// Phần xử lý chữ của máy nhắc chữ: tách kịch bản thành đoạn, từ, đánh dấu; đếm từ; dò chỗ đang đọc theo giọng nói.

import { boDau } from './chu';

/** Dòng chỉ có 3 dấu gạch trở lên là ngắt cảnh */
export const LA_NGAT_CANH = /^\s*-{3,}\s*$/;
/** Ghi chú trong ngoặc vuông, ví dụ [DỪNG] [CƯỜI] [NHẤN] hoặc [nhìn máy] */
export const DANH_DAU = /\[([^\]\n]{1,24})\]/g;

export type KieuDanhDau = 'dung' | 'cuoi' | 'nhan' | 'khac';
export function kieuDanhDau(chu: string): KieuDanhDau {
  const k = boDau(chu).replace(/\s+/g, '');
  if (k === 'dung' || k === 'ngung' || k === 'nghi') return 'dung';
  if (k === 'cuoi') return 'cuoi';
  if (k === 'nhan' || k === 'nhangiong') return 'nhan';
  return 'khac';
}

/** Số từ đọc thành tiếng: bỏ ghi chú trong ngoặc vuông và dòng ngắt cảnh */
export function demTu(kichBan: string): number {
  return kichBan
    .split('\n')
    .filter((d) => !LA_NGAT_CANH.test(d))
    .join('\n')
    .replace(DANH_DAU, ' ')
    .split(/\s+/)
    .filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

/** Chuẩn hoá 1 từ để so khớp: chữ thường, bỏ dấu câu; giữ dấu thanh tiếng Việt */
export const chuanTu = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export interface TuKichBan {
  chuan: string;
  khongDau: string;
  el: HTMLElement;
}

/**
 * Dựng phần chữ cuộn: mỗi đoạn văn 1 thẻ p, mỗi từ 1 thẻ span (để dò vị trí khi đọc theo giọng),
 * ghi chú thành nhãn màu, dòng --- thành vạch "Cảnh 2", "Cảnh 3".
 */
export function dungKichBan(goc: HTMLElement, kichBan: string): TuKichBan[] {
  const tu: TuKichBan[] = [];
  const khoi: HTMLElement[] = [];
  let canh = 1;
  let doan: string[] = [];
  const dongDoan = () => {
    const chu = doan.join('\n').trim();
    doan = [];
    if (!chu) return;
    const p = document.createElement('p');
    let cuoi = 0;
    const themChu = (s: string) => {
      for (const phan of s.split(/(\s+)/)) {
        if (!phan) continue;
        if (/^\s+$/.test(phan)) {
          p.append(phan);
          continue;
        }
        const chuan = chuanTu(phan);
        if (!chuan) {
          p.append(phan);
          continue;
        }
        const span = document.createElement('span');
        span.className = 'tu';
        span.textContent = phan;
        p.append(span);
        tu.push({ chuan, khongDau: boDau(chuan), el: span });
      }
    };
    for (const m of chu.matchAll(DANH_DAU)) {
      themChu(chu.slice(cuoi, m.index));
      const nhan = document.createElement('span');
      nhan.className = `danh-dau ${kieuDanhDau(m[1])}`;
      nhan.textContent = m[1].trim().toLocaleUpperCase('vi');
      p.append(nhan);
      cuoi = (m.index ?? 0) + m[0].length;
    }
    themChu(chu.slice(cuoi));
    khoi.push(p);
  };
  for (const dong of kichBan.trim().split('\n')) {
    if (LA_NGAT_CANH.test(dong)) {
      dongDoan();
      canh++;
      const vach = document.createElement('div');
      vach.className = 'canh';
      vach.textContent = `Cảnh ${canh}`;
      khoi.push(vach);
    } else if (!dong.trim()) dongDoan();
    else doan.push(dong);
  }
  dongDoan();
  goc.replaceChildren(...khoi);
  return tu;
}

/** Điểm giống nhau của 2 từ: trùng hẳn 1, chỉ khác dấu thanh 0,7, không giống 0 */
function giong(a: string, aKhong: string, b: TuKichBan): number {
  if (a === b.chuan) return 1;
  if (aKhong === b.khongDau) return 0.7;
  if (a.length >= 4 && b.chuan.length >= 4 && (a.startsWith(b.chuan) || b.chuan.startsWith(a))) return 0.6;
  return 0;
}

/**
 * Tìm chỉ số từ trong kịch bản vừa được đọc tới, dựa vào mấy từ cuối nhận dạng được.
 * Chỉ dò quanh vị trí cũ (lùi ít, tiến nhiều) để không nhảy lung tung khi câu lặp lại.
 * Trả về -1 nếu không đủ chắc.
 */
export function doViTri(tuKB: TuKichBan[], daNoi: string, viTriCu: number): number {
  const noi = daNoi
    .split(/\s+/)
    .map(chuanTu)
    .filter(Boolean)
    .slice(-8);
  if (!noi.length || !tuKB.length) return -1;
  const noiKhong = noi.map((x) => boDau(x));
  const tu = Math.max(0, viTriCu - 6);
  const den = Math.min(tuKB.length - 1, viTriCu + 45);
  let tot = -1;
  let diemTot = 0;
  for (let j = tu; j <= den; j++) {
    let diem = 0;
    let kb = j;
    for (let q = noi.length - 1; q >= 0 && kb >= 0 && j - kb <= noi.length + 2; q--) {
      const g = giong(noi[q], noiKhong[q], tuKB[kb]);
      if (g) {
        diem += g;
        kb--;
      } else if (kb > 0) {
        // cho phép đọc sót 1 từ của kịch bản
        const g2 = giong(noi[q], noiKhong[q], tuKB[kb - 1]);
        if (g2) {
          diem += g2 * 0.8;
          kb -= 2;
        }
      }
    }
    // ưu tiên chỗ gần vị trí cũ, phạt lùi lại
    diem -= Math.abs(j - viTriCu) * 0.008 + (j < viTriCu ? 0.4 : 0);
    if (diem > diemTot) {
      diemTot = diem;
      tot = j;
    }
  }
  const can = noi.length === 1 ? 0.95 : Math.min(1.8, noi.length * 0.6);
  return diemTot >= can ? tot : -1;
}
