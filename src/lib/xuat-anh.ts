// Xuất ảnh dùng chung cho các công cụ ảnh: định dạng, chất lượng, đặt tên file, nén theo dung lượng đích.
// Đi cùng component src/components/KhoiXuatAnh.astro (khối giao diện "Định dạng và chất lượng xuất").
// Dùng:
//   const kx = ganKhoiXuat(lay('#xuat'), () => veLai());   // gọi lại mỗi khi người dùng đổi tuỳ chọn
//   const tc = kx.doc();                                    // { kieu, chatLuong, tienTo, hauTo }
//   const { blob, kieu } = await xuatCanvas(cv, tc.kieu, tc.chatLuong);
//   const ten = datTenFile('anh-goc.jpg', tc, kieu, 'da-nen');

import { canvasRaBlob } from './anh';

export type KieuAnh = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';

export const DUOI_ANH: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export const TEN_DINH_DANG: Record<string, string> = {
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
};

/** Định dạng có thanh chất lượng (PNG giữ nguyên từng điểm ảnh nên không có) */
export const coChatLuong = (kieu: string) => kieu !== 'image/png';

/** Định dạng giữ được nền trong suốt */
export const coTrongSuot = (kieu: string) => kieu !== 'image/jpeg';

const daThu = new Map<string, Promise<boolean>>();

/** Trình duyệt có xuất được định dạng này bằng canvas không (thử thật bằng canvas 2×2, nhớ kết quả) */
export function hoTroXuat(kieu: string): Promise<boolean> {
  if (kieu === 'image/png' || kieu === 'image/jpeg') return Promise.resolve(true);
  let p = daThu.get(kieu);
  if (!p) {
    p = new Promise<boolean>((xong) => {
      try {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 2;
        cv.getContext('2d')!.fillRect(0, 0, 1, 1);
        cv.toBlob((b) => xong(!!b && b.type === kieu), kieu, 0.8);
      } catch {
        xong(false);
      }
    });
    daThu.set(kieu, p);
  }
  return p;
}

export interface KetQuaXuat {
  blob: Blob;
  /** định dạng thật đã xuất (có thể khác định dạng xin nếu trình duyệt không hỗ trợ) */
  kieu: string;
  /** câu giải thích khi phải đổi định dạng, rỗng nếu không */
  ghiChu: string;
}

/**
 * Xuất canvas ra file. JPG không có nền trong suốt nên tự lót nền (mặc định trắng) bên dưới.
 * Trình duyệt không xuất được WebP/AVIF thì lui về JPG (hoặc PNG nếu ảnh cần trong suốt) và báo lại.
 * @param chatLuong 1–100
 */
export async function xuatCanvas(cv: HTMLCanvasElement, kieu: string, chatLuong = 85, nenJpg = '#ffffff'): Promise<KetQuaXuat> {
  const q = Math.min(1, Math.max(0.01, chatLuong / 100));
  const lotNen = (nguon: HTMLCanvasElement) => {
    const tam = document.createElement('canvas');
    tam.width = nguon.width;
    tam.height = nguon.height;
    const c = tam.getContext('2d')!;
    c.fillStyle = nenJpg;
    c.fillRect(0, 0, tam.width, tam.height);
    c.drawImage(nguon, 0, 0);
    return tam;
  };
  if (kieu === 'image/jpeg') {
    const tam = lotNen(cv);
    const blob = await canvasRaBlob(tam, 'image/jpeg', q);
    tam.width = tam.height = 0;
    return { blob, kieu: 'image/jpeg', ghiChu: '' };
  }
  const blob = await canvasRaBlob(cv, kieu, coChatLuong(kieu) ? q : undefined);
  if (blob.type === kieu) return { blob, kieu, ghiChu: '' };
  // trình duyệt trả về PNG thay cho định dạng không hỗ trợ
  const ten = TEN_DINH_DANG[kieu] ?? kieu;
  const tam = lotNen(cv);
  const jpg = await canvasRaBlob(tam, 'image/jpeg', q);
  tam.width = tam.height = 0;
  return { blob: jpg, kieu: 'image/jpeg', ghiChu: `Trình duyệt này chưa xuất được ${ten} nên ảnh được lưu thành JPG.` };
}

/** Bỏ dấu tiếng Việt, ký tự lạ thành gạch nối: "Ảnh Bìa 01" → "anh-bia-01" */
export function tenKhongDau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\w\-. ]+/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export interface TuyChonTen {
  tienTo?: string;
  hauTo?: string;
}

/** Ghép tên file ra: tiền tố + tên gốc (bỏ đuôi) + hậu tố mặc định của app + hậu tố người dùng + đuôi mới */
export function datTenFile(tenGoc: string, tc: TuyChonTen, kieu: string, hauToApp = ''): string {
  const cham = tenGoc.lastIndexOf('.');
  const goc = (cham > 0 ? tenGoc.slice(0, cham) : tenGoc) || 'anh';
  const sach = (s?: string) => (s ? s.replace(/[\\/:*?"<>|]+/g, '').trim() : '');
  const tien = sach(tc.tienTo);
  const hau = sach(tc.hauTo);
  const phan = [tien ? tien + goc : goc, hauToApp, hau].filter(Boolean);
  // hậu tố người dùng tự gõ dấu nối thì không thêm nữa
  let ten = phan[0];
  for (let i = 1; i < phan.length; i++) ten += /^[-_ .]/.test(phan[i]) ? phan[i] : `-${phan[i]}`;
  return `${ten}.${DUOI_ANH[kieu] ?? 'jpg'}`;
}

export interface TuyChonXuat extends TuyChonTen {
  kieu: string;
  chatLuong: number;
}

export interface KhoiXuat {
  doc(): TuyChonXuat;
  /** đặt định dạng bằng mã (ví dụ khi ảnh cần trong suốt) */
  datKieu(kieu: string): void;
  phanTu: HTMLElement;
}

/**
 * Nối khối giao diện KhoiXuatAnh với script của app. Tự ẩn định dạng trình duyệt không xuất được
 * (kèm ghi chú), ẩn thanh chất lượng khi chọn PNG. thayDoi được gọi mỗi khi người dùng đổi tuỳ chọn.
 */
export function ganKhoiXuat(el: HTMLElement, thayDoi?: () => void): KhoiXuat {
  const radio = () => Array.from(el.querySelectorAll<HTMLInputElement>('input[data-xuat-kieu]'));
  const truot = el.querySelector<HTMLInputElement>('input[data-xuat-chat-luong]');
  const soCL = el.querySelector<HTMLElement>('[data-xuat-so-cl]');
  const dongCL = el.querySelector<HTMLElement>('[data-xuat-dong-cl]');
  const ghiPng = el.querySelector<HTMLElement>('[data-xuat-ghi-png]');
  const tienTo = el.querySelector<HTMLInputElement>('input[data-xuat-tien-to]');
  const hauTo = el.querySelector<HTMLInputElement>('input[data-xuat-hau-to]');

  const kieuChon = () => radio().find((r) => r.checked)?.value ?? 'image/jpeg';
  const capNhat = () => {
    const k = kieuChon();
    // 'giu' (giữ định dạng gốc) vẫn hiện thanh chất lượng vì ảnh gốc thường là JPG
    const coCL = coChatLuong(k);
    if (dongCL) dongCL.hidden = !coCL;
    if (ghiPng) ghiPng.hidden = k !== 'image/png';
    if (soCL && truot) soCL.textContent = truot.value;
  };
  const bao = () => {
    capNhat();
    thayDoi?.();
  };
  for (const r of radio()) r.addEventListener('change', bao);
  truot?.addEventListener('input', bao);
  tienTo?.addEventListener('input', bao);
  hauTo?.addEventListener('input', bao);

  // ẩn định dạng trình duyệt không xuất được
  for (const r of radio()) {
    const k = r.value;
    if (k !== 'image/webp' && k !== 'image/avif') continue;
    hoTroXuat(k).then((co) => {
      if (co) return;
      const nhan = r.closest<HTMLElement>('label');
      if (nhan) nhan.hidden = true;
      const ghi = el.querySelector<HTMLElement>(`[data-xuat-khong-ho-tro="${k}"]`);
      if (ghi) ghi.hidden = false;
      if (r.checked) {
        const thay = radio().find((x) => x.value === 'image/jpeg') ?? radio().find((x) => x !== r);
        if (thay) {
          thay.checked = true;
          thay.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });
  }
  capNhat();

  return {
    phanTu: el,
    doc: () => ({
      kieu: kieuChon(),
      chatLuong: Number(truot?.value ?? 85),
      tienTo: tienTo?.value ?? '',
      hauTo: hauTo?.value ?? '',
    }),
    datKieu: (kieu) => {
      const r = radio().find((x) => x.value === kieu && !x.closest('label')?.hidden);
      if (r && !r.checked) {
        r.checked = true;
        r.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
  };
}

export interface KetQuaDich extends KetQuaXuat {
  chatLuong: number;
  rong: number;
  cao: number;
  /** false nếu đã hạ hết mức mà vẫn chưa xuống dưới đích */
  dat: boolean;
}

/**
 * Nén theo dung lượng đích: dò nhị phân theo chất lượng (khoảng 7 lượt), chưa đạt ở chất lượng thấp nhất
 * thì thu nhỏ cỡ ảnh dần (mỗi lần còn 85%) rồi dò lại.
 * @param ve hàm vẽ ảnh ra canvas ở cỡ cho trước
 * @param dich số byte tối đa
 */
export async function nenTheoDungLuong(
  ve: (rong: number, cao: number) => HTMLCanvasElement,
  rong: number,
  cao: number,
  kieu: string,
  dich: number,
  clThap = 30,
  clCao = 95,
): Promise<KetQuaDich> {
  let r = rong;
  let c = cao;
  let tot: KetQuaDich | null = null;
  for (let lanThuNho = 0; lanThuNho < 14; lanThuNho++) {
    const cv = ve(r, c);
    try {
      if (!coChatLuong(kieu)) {
        const kq = await xuatCanvas(cv, kieu, 100);
        const ra = { ...kq, chatLuong: 100, rong: r, cao: c, dat: kq.blob.size <= dich };
        if (ra.dat) return ra;
        tot = ra;
      } else {
        // thử mức cao nhất trước, đạt luôn thì khỏi dò
        const dau = await xuatCanvas(cv, kieu, clCao);
        if (dau.blob.size <= dich) return { ...dau, chatLuong: clCao, rong: r, cao: c, dat: true };
        let thap = clThap;
        let cao2 = clCao;
        let datDuoc: KetQuaDich | null = null;
        const day = await xuatCanvas(cv, kieu, clThap);
        if (day.blob.size <= dich) {
          datDuoc = { ...day, chatLuong: clThap, rong: r, cao: c, dat: true };
          while (cao2 - thap > 2) {
            const giua = Math.round((thap + cao2) / 2);
            const kq = await xuatCanvas(cv, kieu, giua);
            if (kq.blob.size <= dich) {
              thap = giua;
              datDuoc = { ...kq, chatLuong: giua, rong: r, cao: c, dat: true };
            } else cao2 = giua;
          }
          return datDuoc;
        }
        tot = { ...day, chatLuong: clThap, rong: r, cao: c, dat: false };
      }
    } finally {
      cv.width = cv.height = 0;
    }
    if (r < 64 || c < 64) break;
    r = Math.max(1, Math.round(r * 0.85));
    c = Math.max(1, Math.round(c * 0.85));
  }
  return tot!;
}
