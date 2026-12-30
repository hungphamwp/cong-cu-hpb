// Xử lý chữ cho công cụ giọng đọc: thẻ nghỉ [nghỉ 1s], từ điển phát âm riêng, tách câu theo chữ gốc
// (để phụ đề hiện đúng chữ người dùng gõ), chia câu thành đoạn ngắn theo dấu phẩy, phụ đề SRT, tên file.
// Thuần hàm, không đụng DOM, chạy được cả trong Node để kiểm.
import { chuanHoa, tachCau } from './chuan-hoa-doc';

export interface MucTuDien {
  viet: string;
  doc: string;
  bat: boolean;
}

/** Vài mục mẫu, người dùng tắt hoặc xoá được */
export const TU_DIEN_MAU: MucTuDien[] = [
  { viet: 'HPB', doc: 'hát pê bê', bat: true },
  { viet: 'KOL', doc: 'cây ô eo', bat: true },
  { viet: 'livestream', doc: 'lai xtrim', bat: true },
  { viet: 'Facebook', doc: 'phây búc', bat: true },
  { viet: 'TikTok', doc: 'tích tóc', bat: true },
  { viet: 'Shopee', doc: 'sóp pi', bat: true },
];

const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * Thay chữ theo từ điển, chỉ thay nguyên từ. Mục viết toàn chữ hoa (từ viết tắt như HPB, KOL) thì phân biệt hoa thường
 * để không đổi nhầm chữ thường trùng mặt chữ; mục còn lại không phân biệt hoa thường.
 */
export function apTuDien(vanBan: string, tuDien: MucTuDien[]): string {
  let s = vanBan;
  const ds = tuDien.filter((m) => m.bat && m.viet.trim() && m.doc.trim()).sort((a, b) => b.viet.length - a.viet.length);
  for (const m of ds) {
    const viet = m.viet.trim().normalize('NFC');
    const vietHoa = viet === viet.toUpperCase() && viet !== viet.toLowerCase();
    const mau = new RegExp(`(?<![\\p{L}\\d])${thoat(viet)}(?![\\p{L}\\d])`, vietHoa ? 'gu' : 'giu');
    s = s.replace(mau, m.doc.trim());
  }
  return s;
}

/** Thẻ nghỉ thủ công: [nghỉ 1s], [nghỉ 0.5s], [nghỉ 0,5 giây], [nghỉ 800ms] */
export const MAU_THE_NGHI = /\[\s*nghỉ\s+(\d+(?:[.,]\d+)?)\s*(ms|s|giây)?\s*\]/giu;

export function msCuaThe(so: string, donVi = 's'): number {
  const n = Number(so.replace(',', '.'));
  const ms = donVi.toLowerCase() === 'ms' ? n : n * 1000;
  return Math.max(0, Math.min(10_000, Math.round(ms)));
}

/** Bỏ thẻ nghỉ khỏi chữ (để đếm, xem trước) */
export const boTheNghi = (s: string) => s.replace(MAU_THE_NGHI, ' ');

const VIET_TAT_CHAM = new Set(['TP', 'Tp', 'TX', 'GS', 'PGS', 'TS', 'ThS', 'BS', 'KS', 'Th', 'St', 'Mr', 'Mrs', 'Ms', 'Dr', 'v']);

/** Tách 1 đoạn chữ gốc thành câu: chỉ cắt sau dấu chấm câu khi sau đó là khoảng trắng rồi chữ hoa hoặc ngoặc, để không cắt "350.000đ", "TP.HCM", "v.v. và" */
export function tachCauGoc(doan: string): string[] {
  const kq: string[] = [];
  const mau = /[.!?…]+["'”’)\]]*\s+/gu;
  let dau = 0;
  for (const m of doan.matchAll(mau)) {
    const sau = doan.slice(m.index! + m[0].length, m.index! + m[0].length + 1);
    if (!/[\p{Lu}"“'‘(]/u.test(sau)) continue;
    // chữ viết tắt có dấu chấm (TP. Hồ Chí Minh, PGS. TS. Nguyễn...) thì không phải hết câu
    const truoc = doan.slice(0, m.index!).match(/(\p{L}+)$/u)?.[1] ?? '';
    if (m[0].trim() === '.' && (VIET_TAT_CHAM.has(truoc) || /^\p{Lu}$/u.test(truoc))) continue;
    kq.push(doan.slice(dau, m.index! + m[0].length).trim());
    dau = m.index! + m[0].length;
  }
  kq.push(doan.slice(dau).trim());
  return kq.filter((c) => /[\p{L}\d]/u.test(c));
}

export interface MucDoc {
  /** chữ gốc người dùng gõ, dùng cho phụ đề và danh sách câu */
  goc: string;
  /** chữ đã áp từ điển và chuẩn hoá, sẽ đưa vào mô hình Piper */
  chu: string;
  /** chữ đã áp từ điển nhưng chưa chuẩn hoá: máy đọc VieNeu tự chuẩn hoá bằng sea-g2p */
  tho: string;
  /** loại khoảng nghỉ sau câu này */
  sau: 'cau' | 'doan' | 'the';
  /** số ms của thẻ nghỉ (khi sau = 'the') */
  msThe: number;
}

export interface BanPhanTich {
  /** thẻ nghỉ đứng trước câu đầu tiên */
  nghiDau: number;
  muc: MucDoc[];
}

/** Chữ người dùng nhập → danh sách câu kèm loại khoảng nghỉ sau mỗi câu */
export function phanTich(vanBan: string, tuDien: MucTuDien[]): BanPhanTich {
  const kq: BanPhanTich = { nghiDau: 0, muc: [] };
  const doanDs = vanBan.normalize('NFC').replace(/\r/g, '').split(/\n+/);
  for (const doan of doanDs) {
    if (!doan.trim()) continue;
    let dau = 0;
    const manh: { chu: string; msThe: number | null }[] = [];
    for (const m of doan.matchAll(MAU_THE_NGHI)) {
      manh.push({ chu: doan.slice(dau, m.index), msThe: msCuaThe(m[1], m[2]) });
      dau = m.index! + m[0].length;
    }
    manh.push({ chu: doan.slice(dau), msThe: null });
    const truocDoan = kq.muc.length;
    for (const { chu, msThe } of manh) {
      for (const goc of tachCauGoc(chu)) {
        const tho = apTuDien(goc, tuDien);
        const docDuoc = chuanHoa(tho);
        if (!/[\p{L}\d]/u.test(docDuoc)) continue;
        kq.muc.push({ goc, chu: docDuoc, tho, sau: 'cau', msThe: 0 });
      }
      if (msThe !== null) {
        const cuoi = kq.muc[kq.muc.length - 1];
        if (!cuoi) kq.nghiDau += msThe;
        else if (cuoi.sau === 'the') cuoi.msThe += msThe;
        else {
          cuoi.sau = 'the';
          cuoi.msThe = msThe;
        }
      }
    }
    const cuoi = kq.muc[kq.muc.length - 1];
    if (kq.muc.length > truocDoan && cuoi.sau === 'cau') cuoi.sau = 'doan';
  }
  return kq;
}

export interface DoanDoc {
  chu: string;
  /** khoảng nghỉ sau đoạn này nằm trong cùng câu: sau dấu phẩy hay sau 1 câu con */
  sau: 'phay' | 'cau' | 'het';
}

/** Chia 1 câu đã chuẩn hoá thành các đoạn ngắn theo dấu phẩy, chấm phẩy, hai chấm để chèn khoảng nghỉ đúng số ms */
export function chiaDoan(chu: string): DoanDoc[] {
  const kq: DoanDoc[] = [];
  const cauCon = tachCau(chu, 220);
  cauCon.forEach((c, i) => {
    const manh = (c.chu.match(/[^,;:]+[,;:]*/g) ?? [c.chu]).map((m) => m.trim()).filter((m) => /[\p{L}\d]/u.test(m));
    // mảnh quá ngắn (1 chữ) thì gộp vào mảnh sau cho đỡ vấp
    const gop: string[] = [];
    for (const m of manh) {
      const truoc = gop[gop.length - 1];
      if (truoc && truoc.split(/\s+/).length < 2) gop[gop.length - 1] = `${truoc} ${m}`;
      else gop.push(m);
    }
    gop.forEach((m, j) => kq.push({ chu: m, sau: j < gop.length - 1 ? 'phay' : i < cauCon.length - 1 ? 'cau' : 'het' }));
  });
  return kq;
}

/** Số ký tự mô hình đọc được mỗi giây ở tốc độ 1× (đo trên giọng vais1000) */
export const KY_TU_MOI_GIAY = 15.5;

export interface KhoangNghi {
  phay: number;
  cau: number;
  doan: number;
}

/** Ước tính thời lượng đọc (giây) */
export function uocTinhGiay(ban: BanPhanTich, tocDo: number, nghi: KhoangNghi): number {
  let giay = ban.nghiDau / 1000;
  for (const m of ban.muc) {
    giay += m.chu.length / KY_TU_MOI_GIAY / tocDo;
    giay += ((m.chu.match(/[,;:]/g)?.length ?? 0) * nghi.phay) / 1000;
    giay += (m.sau === 'the' ? m.msThe : m.sau === 'doan' ? nghi.doan : nghi.cau) / 1000;
  }
  return giay;
}

/** 3725.4 giây → "01:02:05,400" */
export function mocSrt(giay: number): string {
  const ms = Math.max(0, Math.round(giay * 1000));
  const h = Math.floor(ms / 3_600_000);
  const p = Math.floor((ms % 3_600_000) / 60_000);
  const g = Math.floor((ms % 60_000) / 1000);
  const d = (n: number, k = 2) => String(n).padStart(k, '0');
  return `${d(h)}:${d(p)}:${d(g)},${d(ms % 1000, 3)}`;
}

export function taoSrt(ds: { batDau: number; ketThuc: number; chu: string }[]): string {
  return (
    ds
      .map((c, i) => `${i + 1}\n${mocSrt(c.batDau)} --> ${mocSrt(c.ketThuc)}\n${c.chu.replace(/\s+/g, ' ').trim()}`)
      .join('\n\n') + '\n'
  );
}

/** Bỏ dấu tiếng Việt, ra chuỗi dùng làm tên file: "Xin chào các bạn" → "xin-chao-cac-ban" */
export function tenFileTuChu(chu: string, soChu = 6): string {
  const sach = boTheNghi(chu)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, soChu)
    .join('-')
    .slice(0, 48)
    .replace(/-+$/, '');
  return sach || 'giong-doc-hpb';
}

/** Làm sạch tên file người dùng gõ: bỏ ký tự cấm, bỏ đuôi nếu có */
export function lamSachTenFile(ten: string): string {
  const s = ten
    .normalize('NFC')
    .replace(/\.(mp3|wav|srt)$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return s || 'giong-doc-hpb';
}
