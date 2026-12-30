// Logic của công cụ đếm ký tự: thống kê, mật độ từ khoá, đổi kiểu chữ, dọn khoảng trắng, tìm và thay.
// Không đụng tới DOM để dễ kiểm và dùng lại.

/** Đếm ký tự theo cách mạng xã hội đếm: chữ có dấu, emoji ghép đều là 1 */
export function demKyTu(s: string): number {
  const chuan = s.normalize('NFC');
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    let n = 0;
    for (const _ of new Intl.Segmenter('vi', { granularity: 'grapheme' }).segment(chuan)) n++;
    return n;
  }
  return Array.from(chuan).length;
}

export function demTu(s: string): number {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Tách câu: ngắt ở . ! ? … và xuống dòng, bỏ phần không có chữ/số */
export function tachCau(s: string): string[] {
  return s
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((c) => c.trim())
    .filter((c) => /[\p{L}\p{N}]/u.test(c));
}

export function demCau(s: string): number {
  // giữ cách đếm cũ: tách theo dấu kết câu (kể cả không có khoảng trắng phía sau)
  return s.split(/[.!?…]+|\n+/).filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
}

export function demDoan(s: string): number {
  return s.split(/\n+/).filter((d) => d.trim()).length;
}

const RE_HASHTAG = /(^|[^\p{L}\p{N}_&#])#[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*/gu;
const RE_LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']+/giu;
const RE_EMOJI = /\p{Extended_Pictographic}/u;

export function demHashtag(s: string): number {
  return (s.match(RE_HASHTAG) ?? []).length;
}
export function demLink(s: string): number {
  return (s.match(RE_LINK) ?? []).length;
}
export function demEmoji(s: string): number {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    let n = 0;
    for (const { segment } of new Intl.Segmenter('vi', { granularity: 'grapheme' }).segment(s)) {
      if (RE_EMOJI.test(segment)) n++;
    }
    return n;
  }
  return (s.match(/\p{Extended_Pictographic}/gu) ?? []).length;
}

/** "1 phút 20 giây" từ số từ và tốc độ (từ/phút) */
export function thoiGian(soTu: number, tuMoiPhut: number): string {
  const giay = Math.round((soTu / Math.max(1, tuMoiPhut)) * 60);
  if (giay < 60) return `${giay} giây`;
  const gio = Math.floor(giay / 3600);
  const phut = Math.floor((giay % 3600) / 60);
  const du = giay % 60;
  if (gio) return phut ? `${gio} giờ ${phut} phút` : `${gio} giờ`;
  return du ? `${phut} phút ${du} giây` : `${phut} phút`;
}

// ---------- Mật độ từ khoá ----------

/**
 * Từ dừng tiếng Việt (tính theo âm tiết, vì tiếng Việt viết cách nhau từng tiếng).
 * Gồm hư từ, đại từ, phó từ, từ nối hay gặp; không gồm danh từ, động từ mang nghĩa.
 */
export const TU_DUNG = new Set(
  `à ạ ai anh ấy bà bạn bao bằng bên bị bởi bỗng các cái cả cạnh càng cách cần chỉ chiếc cho chứ chúng chưa chính có còn cô cũng của cùng cứ dạ dù dưới đã đang đây đấy để đến đều đi điều do đó em gì giờ hay hãy hết hơn họ hoặc khi khiến không là lại làm lên lúc luôn mà mỗi mình mới một muốn nào này nay nên nếu ngay nhau nhé nhiều như nhưng những nơi nữa ở ơi qua quá ra rằng rất rồi sao sau sẽ so sự tại thế thì thôi theo thêm thật thấy tôi trên trong trước từ tuy từng và vài vẫn về vì việc với vừa vậy xong ừ ừm the a an and or of to in on for is are was were be been it this that with as at by from you your we our i my he she they them their not no but if so do does did have has had can will just than then there here what which who how all any each more most some such only own same too very s t`
    .split(/\s+/)
    .filter(Boolean),
);

export type MucTuKhoa = { cum: string; lan: number; phanTram: number };
export type MatDo = { tongTu: number; don: MucTuKhoa[]; doi: MucTuKhoa[]; ba: MucTuKhoa[] };

/** Tách từ để phân tích: chữ thường, giữ chữ có dấu, chữ số; mỗi câu là 1 mảng riêng để cụm từ không vắt qua câu */
export function tachTuTheoCau(s: string): string[][] {
  return s
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .replace(RE_LINK, ' . ')
    .split(/[.!?…;:()\[\]{}"“”«»\n\r]+/)
    .map((cau) => cau.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [])
    .filter((m) => m.length);
}

/**
 * Mật độ từ khoá. phanTram = số lần × số từ trong cụm / tổng số từ × 100
 * (cách tính "mật độ cụm" quen thuộc của các công cụ SEO).
 * boTuDung: bỏ từ đơn là từ dừng, bỏ cụm bắt đầu hoặc kết thúc bằng từ dừng.
 */
export function matDoTuKhoa(s: string, boTuDung = true, toiDa = 10): MatDo {
  const cau = tachTuTheoCau(s);
  const tongTu = cau.reduce((t, c) => t + c.length, 0);
  const la = (t: string) => boTuDung && (TU_DUNG.has(t) || /^\d+$/.test(t) || t.length < 2 && !/\d/.test(t));
  const dem = (n: number) => {
    const m = new Map<string, { lan: number; dau: number }>();
    let thuTu = 0;
    for (const c of cau) {
      for (let i = 0; i + n <= c.length; i++) {
        const cum = c.slice(i, i + n);
        if (la(cum[0]) || la(cum[n - 1])) continue;
        const k = cum.join(' ');
        const cu = m.get(k);
        if (cu) cu.lan++;
        else m.set(k, { lan: 1, dau: thuTu++ });
      }
    }
    return Array.from(m, ([cum, v]) => ({ cum, ...v }))
      .filter((x) => n === 1 || x.lan >= 2)
      .sort((a, b) => b.lan - a.lan || a.dau - b.dau)
      .slice(0, toiDa)
      .map(({ cum, lan }) => ({ cum, lan, phanTram: tongTu ? (lan * n * 100) / tongTu : 0 }));
  };
  return { tongTu, don: dem(1), doi: dem(2), ba: dem(3) };
}

// ---------- Câu ----------

export type PhanTichCau = { soCau: number; trungBinh: number; dai: { cau: string; tu: number } | null; quaDai: { cau: string; tu: number }[] };

export function phanTichCau(s: string, nguong = 25): PhanTichCau {
  const ds = tachCau(s).map((cau) => ({ cau, tu: demTu(cau) }));
  if (!ds.length) return { soCau: 0, trungBinh: 0, dai: null, quaDai: [] };
  const tong = ds.reduce((t, c) => t + c.tu, 0);
  const dai = ds.reduce((a, b) => (b.tu > a.tu ? b : a));
  return { soCau: ds.length, trungBinh: tong / ds.length, dai, quaDai: ds.filter((c) => c.tu > nguong) };
}

// ---------- Đổi kiểu chữ ----------

export type KieuChu = 'hoa' | 'thuong' | 'hoa-dau-tu' | 'hoa-dau-cau' | 'bo-dau' | 'slug';

export function boDauGiuHoa(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

export function taoSlug(s: string): string {
  return boDauGiuHoa(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function doiKieuChu(s: string, kieu: KieuChu): string {
  const chuan = s.normalize('NFC');
  switch (kieu) {
    case 'hoa':
      return chuan.toLocaleUpperCase('vi');
    case 'thuong':
      return chuan.toLocaleLowerCase('vi');
    case 'hoa-dau-tu':
      return chuan
        .toLocaleLowerCase('vi')
        .replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, truoc: string, c: string) => truoc + c.toLocaleUpperCase('vi'));
    case 'hoa-dau-cau':
      return chuan
        .toLocaleLowerCase('vi')
        .replace(/(^\s*|[.!?…]\s+|\n\s*)([^\p{L}\p{N}]*)(\p{L})/gu, (_, a: string, b: string, c: string) => a + b + c.toLocaleUpperCase('vi'));
    case 'bo-dau':
      return boDauGiuHoa(chuan);
    case 'slug':
      return taoSlug(chuan);
  }
}

// ---------- Dọn khoảng trắng ----------

export type KieuDon = 'khoang-trang' | 'dong-trong-thua' | 'moi-dong-trong' | 'noi-dong' | 'tat-ca';

export function donKhoangTrang(s: string, kieu: KieuDon): string {
  const gop = (x: string) =>
    x
      .replace(/\r\n?/g, '\n')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/^ +| +$/g, '');
  switch (kieu) {
    case 'khoang-trang':
      return gop(s);
    case 'dong-trong-thua':
      return s.replace(/\r\n?/g, '\n').replace(/\n[^\S\n]*(?:\n[^\S\n]*)+\n/g, '\n\n').replace(/^\s*\n|\n\s*$/g, '');
    case 'moi-dong-trong':
      return s.replace(/\r\n?/g, '\n').split('\n').filter((d) => d.trim()).join('\n');
    case 'noi-dong':
      return gop(s.replace(/\s*\n\s*/g, ' '));
    case 'tat-ca':
      return gop(s).replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  }
}

// ---------- Tìm và thay ----------

const thoatRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function taoMauTim(tim: string, phanBietHoa: boolean, nguyenTu: boolean): RegExp | null {
  if (!tim) return null;
  const goc = thoatRe(tim.normalize('NFC'));
  const mau = nguyenTu ? `(?<![\\p{L}\\p{N}_])${goc}(?![\\p{L}\\p{N}_])` : goc;
  return new RegExp(mau, phanBietHoa ? 'gu' : 'giu');
}

export function demKhop(s: string, re: RegExp | null): number {
  if (!re) return 0;
  return (s.normalize('NFC').match(re) ?? []).length;
}

export function thayTatCa(s: string, re: RegExp | null, thay: string): { ket: string; so: number } {
  if (!re) return { ket: s, so: 0 };
  let so = 0;
  const ket = s.normalize('NFC').replace(re, () => {
    so++;
    return thay;
  });
  return { ket, so };
}
