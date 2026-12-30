// Chuẩn hoá chữ tiếng Việt trước khi đưa vào mô hình giọng đọc:
// đổi số, ngày tháng, giờ, tiền, phần trăm, đơn vị và từ viết tắt sang dạng đọc thành tiếng,
// rồi tách thành từng câu ngắn. Thuần hàm, không đụng DOM, chạy được cả trong Node để kiểm.

const CHU_SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const TEN_NHOM = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function docBaSo(n: number, dayDu: boolean): string {
  const tram = Math.floor(n / 100);
  const chuc = Math.floor((n % 100) / 10);
  const donVi = n % 10;
  const kq: string[] = [];
  const coTram = tram > 0 || dayDu;
  if (coTram) kq.push(CHU_SO[tram], 'trăm');
  if (chuc === 0) {
    if (donVi > 0 && coTram) kq.push('linh');
  } else if (chuc === 1) kq.push('mười');
  else kq.push(CHU_SO[chuc], 'mươi');
  if (donVi > 0) {
    if (donVi === 1 && chuc > 1) kq.push('mốt');
    else if (donVi === 5 && chuc > 0) kq.push('lăm');
    else kq.push(CHU_SO[donVi]);
  }
  return kq.join(' ');
}

/** Đọc rời từng chữ số: "0901" → "không chín không một" */
export function docTungSo(s: string): string {
  return s
    .replace(/\D/g, '')
    .split('')
    .map((c) => CHU_SO[Number(c)])
    .join(' ');
}

/** Đọc số nguyên viết bằng chuỗi chữ số thành chữ để mô hình phát âm */
export function docSoNguyen(chuoi: string): string {
  const s = chuoi.replace(/\D/g, '');
  if (!s) return '';
  // số có số 0 đứng đầu (mã, số điện thoại) hoặc quá dài thì đọc rời từng số
  if ((s.length > 1 && s[0] === '0') || s.length > 18) return docTungSo(s);
  if (Number(s) === 0) return CHU_SO[0];
  const nhom: number[] = [];
  for (let i = s.length; i > 0; i -= 3) nhom.unshift(Number(s.slice(Math.max(0, i - 3), i)));
  const kq: string[] = [];
  nhom.forEach((g, i) => {
    if (g === 0) return;
    const ten = TEN_NHOM[nhom.length - 1 - i];
    kq.push(docBaSo(g, kq.length > 0) + (ten ? ` ${ten}` : ''));
  });
  return kq.join(' ');
}

/** Đọc 1 số có thể có dấu chấm ngăn nghìn và dấu phẩy thập phân: "1.500,25" */
export function docSo(chuoi: string): string {
  let s = chuoi.trim();
  let am = '';
  if (/^[-−]/.test(s)) {
    am = 'âm ';
    s = s.slice(1);
  }
  let nguyen = s;
  let le = '';
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    [nguyen, le = ''] = s.split(',');
    nguyen = nguyen.replaceAll('.', '');
  } else if (/^\d+,\d+$/.test(s)) {
    [nguyen, le] = s.split(',');
  } else if (/^\d+\.\d+$/.test(s)) {
    [nguyen, le] = s.split('.');
  }
  let kq = docSoNguyen(nguyen);
  if (le) kq += ' phẩy ' + (le.length > 2 || le[0] === '0' ? docTungSo(le) : docSoNguyen(le));
  return am + kq;
}

// Mẫu khớp 1 số: có ngăn nghìn bằng dấu chấm, hoặc số thường, kèm phần thập phân
const SO = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?`;
// không dính vào chữ hay số đứng liền sau
const HET = String.raw`(?![\p{L}\d])`;
const DAU = String.raw`(?<![\p{L}\d])`;

/** Từ viết tắt hay gặp. Viết đúng hoa thường mới đổi, để không đổi nhầm chữ thường. */
const VIET_TAT: [RegExp, string][] = [
  [/TP\.?\s?HCM/g, 'Thành phố Hồ Chí Minh'],
  [/Tp\.?\s?HCM/g, 'Thành phố Hồ Chí Minh'],
  [/TP\.?\s?HN/g, 'Thành phố Hà Nội'],
  [/\bTP\.\s?(?=\p{Lu})/gu, 'Thành phố '],
  [/\bTp\.\s?(?=\p{Lu})/gu, 'Thành phố '],
  [/\bTX\.\s?(?=\p{Lu})/gu, 'Thị xã '],
  [/\bQ\.\s?(?=\d)/g, 'Quận '],
  [/\bP\.\s?(?=\d)/g, 'Phường '],
  [/\bHCM\b/g, 'Hồ Chí Minh'],
  [/\bUBND\b/g, 'Uỷ ban nhân dân'],
  [/\bTNHH\b/g, 'trách nhiệm hữu hạn'],
  [/\bTHPT\b/g, 'trung học phổ thông'],
  [/\bTHCS\b/g, 'trung học cơ sở'],
  [/\bCLB\b/g, 'câu lạc bộ'],
  [/\bGS\.\s?TS\.?\s?/g, 'Giáo sư Tiến sĩ '],
  [/\bPGS\.\s?TS\.?\s?/g, 'Phó Giáo sư Tiến sĩ '],
  [/\bPGS\.\s?/g, 'Phó Giáo sư '],
  [/\bGS\.\s?/g, 'Giáo sư '],
  [/\bTS\.\s?/g, 'Tiến sĩ '],
  [/\bThS\.\s?/g, 'Thạc sĩ '],
  [/\bBS\.\s?/g, 'Bác sĩ '],
  [/\bKS\.\s?/g, 'Kỹ sư '],
  [/(?<![\p{L}\d])SĐT(?![\p{L}\d])/gu, 'số điện thoại'],
  [/(?<![\p{L}\d])ĐT(?=\s?[:.]?\s?\d)/gu, 'điện thoại'],
  [/(?<![\p{L}\d])ĐH(?![\p{L}\d])/gu, 'Đại học'],
  [/(?<![\p{L}\d])VNĐ(?![\p{L}\d])/gu, 'đồng'],
  [/\bVND\b/g, 'đồng'],
  [/\bv\.v\.?/g, 'vân vân'],
];

/** Đơn vị đứng sau số. Xếp cái dài trước để không khớp nhầm cái ngắn. */
const DON_VI: [string, string][] = [
  ['km/h', 'ki lô mét trên giờ'],
  ['km2', 'ki lô mét vuông'],
  ['km²', 'ki lô mét vuông'],
  ['m2', 'mét vuông'],
  ['m²', 'mét vuông'],
  ['m3', 'mét khối'],
  ['m³', 'mét khối'],
  ['kg', 'ki lô gam'],
  ['km', 'ki lô mét'],
  ['cm', 'xăng ti mét'],
  ['mm', 'mi li mét'],
  ['ml', 'mi li lít'],
  ['mg', 'mi li gam'],
  ['GB', 'gi ga bai'],
  ['MB', 'mê ga bai'],
  ['°C', 'độ xê'],
  ['tr', 'triệu'],
  ['m', 'mét'],
  ['g', 'gam'],
  ['l', 'lít'],
  ['k', 'nghìn'],
  ['K', 'nghìn'],
  ['đ', 'đồng'],
  ['₫', 'đồng'],
  ['%', 'phần trăm'],
];

const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const MAU_DON_VI = new RegExp(`(${SO})\\s?(${DON_VI.map(([k]) => thoat(k)).join('|')})${HET}`, 'gu');
const BANG_DON_VI = new Map(DON_VI);

const hopLeNgay = (ngay: string, thang: string) => +ngay >= 1 && +ngay <= 31 && +thang >= 1 && +thang <= 12;

/** Đổi chữ người dùng nhập sang chữ để đọc thành tiếng */
export function chuanHoa(vanBan: string): string {
  let s = vanBan.normalize('NFC').replace(/[“”„«»]/g, '"').replace(/[‘’]/g, "'").replace(/\u00a0/g, ' ');

  for (const [mau, thay] of VIET_TAT) s = s.replace(mau, thay);

  // ngày tháng: 15/03/2026, 15-03-2026, tháng 3/2026, ngày 15/3
  s = s.replace(new RegExp(`(?:ngày\\s+)?${DAU}(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})${HET}`, 'giu'), (goc, d, m, y) =>
    hopLeNgay(d, m) ? `ngày ${+d} tháng ${+m} năm ${y}` : goc,
  );
  s = s.replace(new RegExp(`tháng\\s+(\\d{1,2})[/-](\\d{4})${HET}`, 'giu'), (goc, m, y) =>
    hopLeNgay('1', m) ? `tháng ${+m} năm ${y}` : goc,
  );
  s = s.replace(new RegExp(`(ngày|sáng|trưa|chiều|tối|đêm|hôm)\\s+(\\d{1,2})[/-](\\d{1,2})${HET}`, 'giu'), (goc, tu, d, m) =>
    hopLeNgay(d, m) ? `${tu === 'ngày' || tu === 'Ngày' ? '' : tu + ' '}ngày ${+d} tháng ${+m}` : goc,
  );

  // giờ: 8h30, 8h, 14:30
  s = s.replace(new RegExp(`${DAU}(\\d{1,2})\\s?(?:h|giờ)\\s?(\\d{2})${HET}`, 'gu'), (goc, g, p) =>
    +g <= 24 && +p < 60 ? `${+g} giờ ${+p === 0 ? '' : +p + ' phút'}` : goc,
  );
  s = s.replace(new RegExp(`${DAU}(\\d{1,2})h${HET}`, 'gu'), (goc, g) => (+g <= 24 ? `${+g} giờ` : goc));
  s = s.replace(new RegExp(`${DAU}(\\d{1,2}):(\\d{2})${HET}`, 'gu'), (goc, g, p) =>
    +g <= 24 && +p < 60 ? `${+g} giờ ${+p === 0 ? '' : +p + ' phút'}` : goc,
  );

  // tiền đô, đơn vị, phần trăm
  s = s.replace(new RegExp(`\\$\\s?(${SO})`, 'gu'), '$1 đô la');
  s = s.replace(new RegExp(`(${SO})\\s?(?:USD|\\$)${HET}`, 'gu'), '$1 đô la');
  s = s.replace(MAU_DON_VI, (_, so, dv) => `${so} ${BANG_DON_VI.get(dv)}`);

  // khoảng số: 10-20 → 10 đến 20; phân số và tỉ lệ: 3/4 → 3 trên 4
  s = s.replace(new RegExp(`(${SO})\\s?[-–]\\s?(?=\\d)`, 'gu'), '$1 đến ');
  s = s.replace(/(\d)\s?\/\s?(?=\d)/g, '$1 trên ');

  // số còn lại → chữ
  s = s.replace(new RegExp(`${DAU}(?:${SO})${HET}`, 'gu'), (so) => docSo(so));
  // số dính liền chữ (ví dụ "A4", "5G") thì đọc phần số
  s = s.replace(/\d+/g, (so) => ` ${docSoNguyen(so)} `);

  s = s
    .replace(/&/g, ' và ')
    .replace(/\+/g, ' cộng ')
    .replace(/=/g, ' bằng ')
    .replace(/[#*_~^|<>\\]/g, ' ')
    .replace(/\s*[-–—]\s+/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/ *\n\s*/g, '\n')
    .trim();
  return s;
}

export interface CauDoc {
  chu: string;
  /** câu cuối của 1 đoạn: nghỉ dài hơn */
  cuoiDoan: boolean;
}

function catDai(cau: string, toiDa: number): string[] {
  if (cau.length <= toiDa) return [cau];
  const kq: string[] = [];
  let dang = '';
  const day = () => {
    if (dang.trim()) kq.push(dang.trim());
    dang = '';
  };
  // ưu tiên cắt ở dấu phẩy, chấm phẩy, hai chấm
  for (const manh of cau.match(/[^,;:]+[,;:]*\s*/g) ?? [cau]) {
    if ((dang + manh).length > toiDa) day();
    if (manh.length > toiDa) {
      for (const tu of manh.split(/\s+/)) {
        if ((dang + ' ' + tu).trim().length > toiDa) day();
        dang = dang ? `${dang} ${tu}` : tu;
      }
    } else dang += manh;
  }
  day();
  return kq;
}

/** Tách chữ đã chuẩn hoá thành từng câu để đọc lần lượt */
export function tachCau(vanBan: string, toiDa = 220): CauDoc[] {
  const kq: CauDoc[] = [];
  for (const doan of vanBan.split(/\n+/)) {
    const cau = doan.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [];
    const trongDoan: string[] = [];
    for (const c of cau) {
      const sach = c.trim();
      // bỏ mảnh chỉ có dấu câu
      if (!/[\p{L}\d]/u.test(sach)) continue;
      trongDoan.push(...catDai(sach, toiDa));
    }
    trongDoan.forEach((chu, i) => kq.push({ chu, cuoiDoan: i === trongDoan.length - 1 }));
  }
  return kq;
}
