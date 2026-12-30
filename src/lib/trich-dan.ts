// Vẽ ảnh trích dẫn bằng canvas: 8 mẫu bố cục, 7 phông chữ có tiếng Việt, nền dải màu và hoạ tiết,
// tô nhấn từ khoá bằng cú pháp *từ*, giãn dòng, giãn chữ, IN HOA, tên tài khoản, kéo dời khối chữ.
// Mọi số đo tính theo đơn vị u = cạnh ngắn / 1080 nên 1 mẫu dùng được cho cả 4 cỡ ảnh.
// Phải nạp phông xong (napPhong) rồi mới gọi veTrichDan, nếu không chữ có dấu sẽ rơi về phông hệ thống.

export type Canh = 'trai' | 'giua' | 'phai';

export interface Phong {
  ma: string;
  ten: string;
  ho: string;
  /** độ đậm của câu trích */
  dam: number;
  /** độ đậm của tên tác giả */
  vua: number;
  /** bù cỡ chữ: phông viết tay trông nhỏ hơn phông thường cùng cỡ */
  heSo: number;
  dongCao: number;
  /** phông viết tay: tên tác giả cỡ nhỏ dùng phông thường cho dễ đọc */
  vietTay?: boolean;
}

export const PHONG: Phong[] = [
  { ma: 'montserrat', ten: 'Montserrat', ho: '"Montserrat Variable"', dam: 700, vua: 500, heSo: 1, dongCao: 1.34 },
  { ma: 'be-vietnam', ten: 'Be Vietnam Pro', ho: '"Be Vietnam Pro"', dam: 700, vua: 400, heSo: 0.98, dongCao: 1.4 },
  { ma: 'lora', ten: 'Lora', ho: '"Lora Variable"', dam: 600, vua: 400, heSo: 1.05, dongCao: 1.38 },
  { ma: 'playfair', ten: 'Playfair Display', ho: '"Playfair Display Variable"', dam: 700, vua: 500, heSo: 1.04, dongCao: 1.3 },
  { ma: 'merriweather', ten: 'Merriweather', ho: '"Merriweather Variable"', dam: 700, vua: 400, heSo: 0.92, dongCao: 1.45 },
  { ma: 'dancing', ten: 'Dancing Script', ho: '"Dancing Script Variable"', dam: 700, vua: 700, heSo: 1.36, dongCao: 1.3, vietTay: true },
  { ma: 'pacifico', ten: 'Pacifico', ho: '"Pacifico"', dam: 400, vua: 400, heSo: 1.06, dongCao: 1.55, vietTay: true },
];
export const timPhong = (ma: string): Phong => PHONG.find((p) => p.ma === ma) ?? PHONG[0];

const HO_PHU = '"Montserrat Variable"';
const HO_NGOAC = '"Lora Variable"';
const DU_PHONG = 'system-ui, sans-serif';

export interface Mau {
  ma: string;
  ten: string;
  phong: string;
  canh: Canh;
  nen: string;
  chu: string;
  nhan: string;
  /** mẫu có dùng ảnh nền */
  dungAnh: boolean;
  /** độ tối lớp phủ trên ảnh nền, 0 tới 0,9 */
  doToi: number;
}

export const MAU: Mau[] = [
  { ma: 'ngoac-lon', ten: 'Ngoặc kép lớn', phong: 'montserrat', canh: 'trai', nen: '#0E1430', chu: '#FFFFFF', nhan: '#6C8CFF', dungAnh: false, doToi: 0 },
  { ma: 'vach-nhan', ten: 'Vạch nhấn', phong: 'lora', canh: 'trai', nen: '#F4EFE6', chu: '#1C1B19', nhan: '#C2410C', dungAnh: false, doToi: 0 },
  { ma: 'khung-vien', ten: 'Khung viền', phong: 'lora', canh: 'giua', nen: '#1F3D36', chu: '#F3EAD7', nhan: '#D9B26A', dungAnh: false, doToi: 0 },
  { ma: 'anh-phu-toi', ten: 'Ảnh phủ tối', phong: 'be-vietnam', canh: 'giua', nen: '#0B1020', chu: '#FFFFFF', nhan: '#FFD166', dungAnh: true, doToi: 0.62 },
  { ma: 'anh-nua', ten: 'Nửa ảnh, nửa chữ', phong: 'montserrat', canh: 'trai', nen: '#FFFFFF', chu: '#14161F', nhan: '#2F55E6', dungAnh: true, doToi: 0 },
  { ma: 'viet-tay', ten: 'Viết tay', phong: 'dancing', canh: 'giua', nen: '#FBF1E9', chu: '#4A1D24', nhan: '#D4604D', dungAnh: false, doToi: 0 },
  { ma: 'khoi-mau', ten: 'Khối màu đậm', phong: 'montserrat', canh: 'trai', nen: '#FFC93C', chu: '#141414', nhan: '#141414', dungAnh: false, doToi: 0 },
  { ma: 'anh-day', ten: 'Ảnh, chữ ở đáy', phong: 'be-vietnam', canh: 'trai', nen: '#080B18', chu: '#FFFFFF', nhan: '#FF7A59', dungAnh: true, doToi: 0.5 },
];
export const timMau = (ma: string): Mau => MAU.find((m) => m.ma === ma) ?? MAU[0];

/** Bộ phối màu gợi ý: nền, nền phụ (dùng cho dải màu), chữ, nhấn */
export interface BoMau {
  ma: string;
  ten: string;
  nen: string;
  nen2: string;
  chu: string;
  nhan: string;
}
export const BO_MAU: BoMau[] = [
  { ma: 'navy', ten: 'Navy đêm', nen: '#0E1430', nen2: '#2F55E6', chu: '#FFFFFF', nhan: '#7A95FF' },
  { ma: 'giay-cu', ten: 'Giấy cũ', nen: '#F4EFE6', nen2: '#E6D7BE', chu: '#1C1B19', nhan: '#C2410C' },
  { ma: 'rung-thong', ten: 'Rừng thông', nen: '#1F3D36', nen2: '#3B6B5B', chu: '#F3EAD7', nhan: '#D9B26A' },
  { ma: 'hoang-hon', ten: 'Hoàng hôn', nen: '#FF7A59', nen2: '#FFC93C', chu: '#2B1020', nhan: '#FFFFFF' },
  { ma: 'hong-phan', ten: 'Hồng phấn', nen: '#FBE4EC', nen2: '#F4BFD3', chu: '#4A1D24', nhan: '#D6336C' },
  { ma: 'bac-ha', ten: 'Bạc hà', nen: '#E3F6EF', nen2: '#B5E5D3', chu: '#0F3D33', nhan: '#0B7A4B' },
  { ma: 'tim-than', ten: 'Tím than', nen: '#2A1B4A', nen2: '#8A3FFC', chu: '#FFFFFF', nhan: '#F2C14E' },
  { ma: 'den-vang', ten: 'Đen vàng', nen: '#141414', nen2: '#3A3A3A', chu: '#FFFFFF', nhan: '#FFC93C' },
  { ma: 'bien-xanh', ten: 'Biển xanh', nen: '#0B3C5D', nen2: '#1D7FB8', chu: '#FFFFFF', nhan: '#8FE3FF' },
  { ma: 'ca-phe', ten: 'Kem cà phê', nen: '#F3E9DC', nen2: '#DCC3A1', chu: '#3E2A1E', nhan: '#A0522D' },
];

/** Kiểu nền: màu trơn, dải màu (dùng nền và nền phụ), hoặc hoạ tiết vẽ bằng màu nhấn */
export const KIEU_NEN = [
  { ma: 'tron', ten: 'Màu trơn' },
  { ma: 'dai-cheo', ten: 'Dải chéo' },
  { ma: 'dai-doc', ten: 'Dải dọc' },
  { ma: 'dai-tron', ten: 'Dải tròn' },
  { ma: 'cham', ten: 'Chấm bi' },
  { ma: 'soc', ten: 'Sọc chéo' },
  { ma: 'luoi', ten: 'Ô lưới' },
  { ma: 'song', ten: 'Gợn sóng' },
] as const;
export type KieuNen = (typeof KIEU_NEN)[number]['ma'];
export const laDai = (k: string) => k.startsWith('dai-');

/** Cách tô từ khoá đặt giữa 2 dấu sao */
export type KieuNhan = 'mau' | 'but' | 'gach';

export interface AnhVe {
  nguon: CanvasImageSource;
  rong: number;
  cao: number;
}

export interface DauVao {
  cau: string;
  tacGia: string;
  mau: string;
  rong: number;
  cao: number;
  phong: string;
  canh: Canh;
  nen: string;
  chu: string;
  nhan: string;
  /** hệ số cỡ chữ người dùng chỉnh, 1 là mặc định */
  coChu: number;
  doToi: number;
  anhNen: AnhVe | null;
  logo: AnhVe | null;
  /** màu thứ 2 của nền dải màu */
  nen2: string;
  kieuNen: string;
  /** hệ số giãn dòng, 1 là mặc định của phông */
  gianDong: number;
  /** giãn chữ tính theo em (0,1 = 10% cỡ chữ) */
  gianChu: number;
  inHoa: boolean;
  kieuNhan: KieuNhan;
  /** tên tài khoản, ví dụ @hpbmedia */
  handle: string;
  /** độ dời khối chữ theo tỉ lệ bề rộng, bề cao ảnh */
  lechX: number;
  lechY: number;
}

/** Giá trị mặc định cho các tuỳ chọn mới, dùng khi nơi gọi chưa truyền */
export const MAC_DINH_THEM = {
  nen2: '#2F55E6',
  kieuNen: 'tron',
  gianDong: 1,
  gianChu: 0,
  inHoa: false,
  kieuNhan: 'mau' as KieuNhan,
  handle: '',
  lechX: 0,
  lechY: 0,
};

/** 1 đoạn chữ liền nhau cùng kiểu (tô nhấn hay không) */
interface Doan {
  chu: string;
  nhan: boolean;
}
/** 1 từ gồm 1 hoặc nhiều đoạn, ví dụ "*kim*." là đoạn "kim" tô nhấn và đoạn "." thường */
interface Tu {
  chu: string;
  doan: Doan[];
}

/** Bỏ dấu sao, chỉ để đếm độ dài và hiện chữ thường */
export const boDauSao = (s: string) => phanTich(s).map((p) => p.map((t) => t.chu).join(' ')).join('\n');

/**
 * Tách câu thành các đoạn văn (theo xuống dòng), mỗi đoạn là danh sách từ.
 * Chữ giữa 2 dấu * được tô nhấn. Dấu * lẻ cuối cùng giữ nguyên là chữ.
 */
export function phanTich(cau: string): Tu[][] {
  const tongSao = (cau.match(/\*/g) ?? []).length;
  let saoCon = tongSao - (tongSao % 2);
  let nhan = false;
  const ra: Tu[][] = [];
  for (const dong of cau.split(/\n+/)) {
    const ds: Tu[] = [];
    let tu: Tu | null = null;
    const them = (k: string) => {
      tu ??= { chu: '', doan: [] };
      const cuoi = tu.doan.at(-1);
      if (cuoi && cuoi.nhan === nhan) cuoi.chu += k;
      else tu.doan.push({ chu: k, nhan });
      tu.chu += k;
    };
    for (const k of dong) {
      if (k === '*' && saoCon > 0) {
        saoCon--;
        nhan = !nhan;
        continue;
      }
      if (/\s/.test(k)) {
        if (tu) ds.push(tu);
        tu = null;
        continue;
      }
      them(k);
    }
    if (tu) ds.push(tu);
    if (ds.length) ra.push(ds);
  }
  return ra;
}
const noiTu = (ds: Tu[]) => ds.map((t) => t.chu).join(' ');

/** Nạp đủ các phông cần cho 1 lần vẽ. Truyền chữ sẽ vẽ để trình duyệt tải đúng bộ ký tự tiếng Việt. */
export async function napPhong(maPhong: string[], chu: string): Promise<void> {
  const mau = `${chu} ${chu.toLocaleUpperCase('vi')} “”— aăâêôơưđ ẠẢẤẦẨẪẬ @`;
  const can = new Set<string>([`700 40px ${HO_NGOAC}`, `500 40px ${HO_PHU}`, `600 40px ${HO_PHU}`, `700 40px ${HO_PHU}`, `800 40px ${HO_PHU}`]);
  for (const ma of maPhong) {
    const p = timPhong(ma);
    can.add(`${p.dam} 40px ${p.ho}`);
    can.add(`${p.vua} 40px ${p.ho}`);
    if (ma === 'lora') can.add(`italic 500 40px ${p.ho}`);
  }
  await Promise.all([...can].map((f) => document.fonts.load(f, mau).catch(() => [])));
}

type C2D = CanvasRenderingContext2D;

function datPhong(c: C2D, ho: string, dam: number, co: number, nghieng = false) {
  c.font = `${nghieng ? 'italic ' : ''}${dam} ${co}px ${ho}, ${DU_PHONG}`;
}
function datGian(c: C2D, px: number) {
  if ('letterSpacing' in c) (c as C2D & { letterSpacing: string }).letterSpacing = `${px}px`;
}
function mauTrong(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

/** Xếp từ vào các dòng không quá bề rộng cho trước. Mỗi đoạn văn bắt đầu dòng mới. */
function tachDong(c: C2D, doanVan: Tu[][], rong: number): Tu[][] {
  const ra: Tu[][] = [];
  for (const doan of doanVan) {
    let dong: Tu[] = [];
    for (const tu of doan) {
      const thu = [...dong, tu];
      if (dong.length && c.measureText(noiTu(thu)).width > rong) {
        ra.push(dong);
        dong = [tu];
      } else dong = thu;
    }
    if (dong.length) ra.push(dong);
  }
  return ra;
}

/** Xuống dòng cho các dòng dài gần bằng nhau, tránh dòng cuối chỉ còn 1 chữ */
function canDong(c: C2D, doanVan: Tu[][], rong: number): Tu[][] {
  const goc = tachDong(c, doanVan, rong);
  if (goc.length < 2 || doanVan.length > 1) return goc;
  let thap = rong * 0.62;
  let cao = rong;
  for (let i = 0; i < 9; i++) {
    const giua = (thap + cao) / 2;
    if (tachDong(c, doanVan, giua).length <= goc.length) cao = giua;
    else thap = giua;
  }
  return tachDong(c, doanVan, cao);
}

interface Khoi {
  dong: Tu[][];
  co: number;
  buoc: number;
  caoCau: number;
  tg: string;
  coTG: number;
  /** khoảng từ đáy câu trích tới đỉnh phần tác giả */
  khoang: number;
  cao: number;
}
type KieuTG = 'vach' | 'hoa' | 'gach' | 'hai-vach';

interface TuyChonKhoi {
  rong: number;
  caoToiDa: number;
  /** cỡ chữ gốc theo u, trước khi nhân theo độ dài câu và tuỳ chỉnh của người dùng */
  coGoc: number;
  kieuTG: KieuTG;
  dam?: number;
  nghieng?: boolean;
  khoangThem?: number;
  boTacGia?: boolean;
}

/** Câu sẽ vẽ: đã đổi IN HOA nếu cần, tách đoạn văn và từ */
const cauVe = (d: DauVao) => phanTich((d.inHoa ? d.cau.toLocaleUpperCase('vi') : d.cau).trim());

function taoKhoi(c: C2D, d: DauVao, u: number, tc: TuyChonKhoi): Khoi {
  const p = timPhong(d.phong);
  const doanVan = cauVe(d);
  const dai = doanVan.map(noiTu).join(' ').length;
  const theoDai = dai <= 45 ? 1.45 : dai <= 90 ? 1.12 : dai <= 150 ? 0.9 : dai <= 230 ? 0.76 : 0.64;
  // khổ story và khổ ngang còn nhiều chỗ so với cạnh ngắn nên cho chữ lớn hơn
  const tiLe = d.cao / d.rong;
  const theoKho = tiLe > 1.6 ? 1.3 : tiLe > 1.15 ? 1.1 : tiLe < 0.7 ? 1.3 : 1;
  // chữ IN HOA và giãn chữ rộng hơn nhiều nên hạ cỡ khởi đầu cho đỡ vòng lặp
  const theoKieu = (d.inHoa ? 0.86 : 1) / (1 + Math.max(0, d.gianChu) * 1.5);
  const coMax = tc.coGoc * u * p.heSo * theoDai * theoKho * theoKieu * d.coChu;
  const coMin = 20 * u;
  const tg = tc.boTacGia ? '' : d.tacGia.trim();
  let co = coMax;
  for (;;) {
    datPhong(c, p.ho, tc.dam ?? p.dam, co, tc.nghieng);
    datGian(c, co * d.gianChu);
    const dong = canDong(c, doanVan, tc.rong);
    const rongNhat = Math.max(0, ...dong.map((x) => c.measureText(noiTu(x)).width));
    const buoc = co * p.dongCao * d.gianDong;
    const caoCau = dong.length * buoc;
    const coTG = Math.max(24 * u, Math.min(38 * u, co * 0.44));
    const khoang = tg ? Math.max(30 * u, co * 0.62) + (tc.khoangThem ?? 0) : 0;
    const caoTG = tg ? (tc.kieuTG === 'vach' ? 34 * u : 0) + coTG * 1.3 : 0;
    const cao = caoCau + khoang + caoTG;
    datGian(c, 0);
    if ((cao <= tc.caoToiDa && rongNhat <= tc.rong) || co <= coMin) return { dong, co, buoc, caoCau, tg, coTG, khoang, cao };
    co = Math.max(coMin, co * 0.95);
  }
}

interface TuyChonVe {
  x: number;
  y: number;
  rong: number;
  kieuTG: KieuTG;
  dam?: number;
  nghieng?: boolean;
  mauTG?: string;
  doTrongTG?: number;
}

/**
 * Vẽ 1 dòng theo từng đoạn để tô nhấn được từ khoá. xChu là điểm neo theo canh lề, yChu là đường chân chữ.
 * Lượt 1 vẽ nền bút dạ quang hoặc gạch chân, lượt 2 vẽ chữ, để nền của từ sau không đè lên chữ của từ trước.
 */
function veDong(c: C2D, d: DauVao, dong: Tu[], xChu: number, yChu: number, co: number) {
  const rong = c.measureText(noiTu(dong)).width;
  const x0 = d.canh === 'trai' ? xChu : d.canh === 'giua' ? xChu - rong / 2 : xChu - rong;
  const cach = c.measureText(' ').width;
  const mauChu = c.fillStyle;
  c.textAlign = 'left';
  const coNhan = dong.some((t) => t.doan.some((x) => x.nhan));
  if (!coNhan) {
    c.fillText(noiTu(dong), x0, yChu);
    return;
  }
  for (const luot of [1, 2]) {
    let x = x0;
    dong.forEach((tu, i) => {
      for (const doan of tu.doan) {
        const r = c.measureText(doan.chu).width;
        if (luot === 1 && doan.nhan && d.kieuNhan !== 'mau') {
          // nối liền nền sang khoảng cách nếu từ kế tiếp cũng tô nhấn
          const noiSau = doan === tu.doan.at(-1) && dong[i + 1]?.doan[0]?.nhan ? cach : 0;
          c.save();
          c.shadowColor = 'transparent';
          c.fillStyle = d.nhan;
          if (d.kieuNhan === 'but') {
            // chỉ chừa mép ở 2 đầu cụm tô nhấn, giữa cụm nối khít để nền trong suốt không chồng thành vệt đậm
            const noiTruoc = doan === tu.doan[0] ? dong[i - 1]?.doan.at(-1)?.nhan : tu.doan[tu.doan.indexOf(doan) - 1]?.nhan;
            const noiTiep = noiSau > 0 || tu.doan[tu.doan.indexOf(doan) + 1]?.nhan;
            const trai = noiTruoc ? 0 : co * 0.04;
            const phai = noiTiep ? 0 : co * 0.04;
            c.globalAlpha *= 0.55;
            c.fillRect(Math.round(x - trai), yChu - co * 0.4, Math.round(x + r + noiSau + phai) - Math.round(x - trai), co * 0.5);
          } else c.fillRect(x, yChu + co * 0.1, r + noiSau, Math.max(2, co * 0.07));
          c.restore();
        }
        if (luot === 2) {
          c.fillStyle = doan.nhan && d.kieuNhan === 'mau' ? d.nhan : mauChu;
          c.fillText(doan.chu, x, yChu);
        }
        x += r;
      }
      x += cach;
    });
  }
  c.fillStyle = mauChu;
}

function veKhoi(c: C2D, d: DauVao, u: number, k: Khoi, tc: TuyChonVe) {
  const p = timPhong(d.phong);
  const xChu = d.canh === 'trai' ? tc.x : d.canh === 'giua' ? tc.x + tc.rong / 2 : tc.x + tc.rong;
  c.textAlign = d.canh === 'trai' ? 'left' : d.canh === 'giua' ? 'center' : 'right';
  c.textBaseline = 'alphabetic';
  c.fillStyle = d.chu;
  datPhong(c, p.ho, tc.dam ?? p.dam, k.co, tc.nghieng);
  datGian(c, k.co * d.gianChu);
  k.dong.forEach((dong, i) => veDong(c, d, dong, xChu, tc.y + k.buoc / 2 + k.co * 0.34 + i * k.buoc, k.co));
  datGian(c, 0);
  c.textAlign = d.canh === 'trai' ? 'left' : d.canh === 'giua' ? 'center' : 'right';
  if (!k.tg) return;

  let y = tc.y + k.caoCau + k.khoang;
  const mauTG = tc.mauTG ?? d.chu;
  c.save();
  if (tc.kieuTG === 'vach') {
    const r = 72 * u;
    c.fillStyle = d.nhan;
    c.fillRect(d.canh === 'trai' ? tc.x : d.canh === 'giua' ? tc.x + (tc.rong - r) / 2 : tc.x + tc.rong - r, y, r, 6 * u);
    y += 34 * u;
  }
  c.fillStyle = mauTG;
  c.globalAlpha = tc.doTrongTG ?? 0.82;
  const yChu = y + k.coTG * 0.98;
  if (tc.kieuTG === 'gach' || tc.kieuTG === 'vach') {
    // phông viết tay khó đọc ở cỡ nhỏ nên tên tác giả dùng phông thường
    const ho = p.vietTay ? HO_PHU : p.ho;
    datPhong(c, ho, p.vietTay ? 600 : Math.max(p.vua, 500), k.coTG);
    c.fillText(tc.kieuTG === 'gach' ? `— ${k.tg}` : k.tg, xChu, yChu, tc.rong);
  } else {
    const co = k.coTG * 0.84;
    const gian = co * 0.16;
    datPhong(c, HO_PHU, 700, co);
    datGian(c, gian);
    const chu = k.tg.toLocaleUpperCase('vi');
    const rongChu = Math.min(tc.rong, c.measureText(chu).width - ('letterSpacing' in c ? gian : 0));
    c.textAlign = 'left';
    const xTrai = d.canh === 'trai' ? tc.x : d.canh === 'giua' ? tc.x + (tc.rong - rongChu) / 2 : tc.x + tc.rong - rongChu;
    if (tc.kieuTG === 'hai-vach') {
      const dai = 56 * u;
      const ho = 22 * u;
      const yVach = yChu - co * 0.36;
      c.fillRect(xTrai - ho - dai, yVach, dai, 2.5 * u);
      c.fillRect(xTrai + rongChu + ho, yVach, dai, 2.5 * u);
    }
    c.fillText(chu, xTrai, yChu, tc.rong);
    datGian(c, 0);
  }
  c.restore();
}

interface Ngoac {
  r: number;
  cao: number;
  ve: (x: number, y: number, canh: Canh, mau: string) => void;
}
/** Dấu ngoặc kép mở. (x, y) khi vẽ là góc trên của khung bao nét chữ, canh theo trái / giữa / phải. */
function doNgoac(c: C2D, co: number, ho = HO_NGOAC, dam = 700): Ngoac {
  datGian(c, 0);
  datPhong(c, ho, dam, co);
  const m = c.measureText('“');
  const r = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const cao = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  return {
    r,
    cao,
    ve(x, y, canh, mau) {
      datGian(c, 0);
      datPhong(c, ho, dam, co);
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillStyle = mau;
      const x0 = canh === 'trai' ? x : canh === 'giua' ? x - r / 2 : x - r;
      c.fillText('“', x0 + m.actualBoundingBoxLeft, y + m.actualBoundingBoxAscent);
    },
  };
}

/** Vẽ ảnh phủ kín khung (cắt phần thừa) */
function veAnhPhu(c: C2D, a: AnhVe, x: number, y: number, r: number, cao: number) {
  const s = Math.max(r / a.rong, cao / a.cao);
  c.save();
  c.beginPath();
  c.rect(x, y, r, cao);
  c.clip();
  c.drawImage(a.nguon, x + (r - a.rong * s) / 2, y + (cao - a.cao * s) / 2, a.rong * s, a.cao * s);
  c.restore();
}

/** Vẽ logo nhỏ. (x, y) là điểm neo: canh trái/giữa/phải theo x, neo 'tren' | 'giua' | 'duoi' theo y. */
function veLogo(c: C2D, d: DauVao, u: number, x: number, y: number, canh: Canh, neo: 'tren' | 'giua' | 'duoi') {
  const l = d.logo;
  if (!l) return;
  const s = Math.min((190 * u) / l.rong, (78 * u) / l.cao);
  const r = l.rong * s;
  const cao = l.cao * s;
  const x0 = canh === 'trai' ? x : canh === 'giua' ? x - r / 2 : x - r;
  const y0 = neo === 'tren' ? y : neo === 'giua' ? y - cao / 2 : y - cao;
  c.drawImage(l.nguon, x0, y0, r, cao);
}

const canhNguoc = (canh: Canh): Canh => (canh === 'phai' ? 'trai' : 'phai');
const xTheoCanh = (canh: Canh, x: number, rong: number) => (canh === 'trai' ? x : canh === 'giua' ? x + rong / 2 : x + rong);

/**
 * Vẽ ảnh trích dẫn vào ngữ cảnh c. k là tỉ lệ từ điểm ảnh của ảnh xuất ra sang điểm ảnh của canvas
 * (1 khi xuất file, nhỏ hơn 1 khi vẽ xem trước và ảnh mẫu nhỏ).
 */
export function veTrichDan(c: C2D, d: DauVao, k = 1): void {
  const W = d.rong;
  const H = d.cao;
  const u = Math.min(W, H) / 1080;
  const M = 96 * u;
  // khổ story: chừa thêm phía trên và dưới vì ứng dụng che bằng tên tài khoản, ô trả lời
  const anToan = H / W > 1.6 ? H * 0.1 : 0;
  const coHandle = d.handle.trim().length > 0;
  const chanLogo = (d.logo ? 110 * u : 0) + (coHandle && !d.logo ? 30 * u : 0);
  const coAnh = d.anhNen;

  c.setTransform(k, 0, 0, k, 0, 0);
  c.globalAlpha = 1;
  c.shadowColor = 'transparent';
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  const nenVe = veNen(c, d, W, H, u);
  // khối chữ (và dấu ngoặc, vạch đi kèm) dời theo chỗ người dùng kéo tới
  const doi = (ve: () => void) => {
    c.save();
    c.translate(d.lechX * W, d.lechY * H);
    ve();
    c.restore();
  };

  switch (d.mau) {
    case 'vach-nhan': {
      // dấu ngoặc mờ làm hoạ tiết ở góc
      const nen = doNgoac(c, 620 * u);
      c.save();
      c.globalAlpha = 0.1;
      nen.ve(d.canh === 'phai' ? M * 0.6 : W - M * 0.6, H - anToan - M * 0.5 - nen.cao, d.canh === 'phai' ? 'trai' : 'phai', d.nhan);
      c.restore();
      const lui = d.canh === 'giua' ? 0 : 52 * u;
      const dau = d.canh === 'giua' ? 64 * u : 0;
      const rong = W - M * 2 - lui;
      const cao = H - M * 2 - anToan * 2 - chanLogo - dau;
      const khoi = taoKhoi(c, d, u, { rong, caoToiDa: cao, coGoc: 66, kieuTG: 'hoa' });
      const y = M + anToan + dau + (cao - khoi.cao) / 2;
      doi(() => {
        c.fillStyle = d.nhan;
        if (d.canh === 'trai') c.fillRect(M, y, 10 * u, khoi.cao);
        else if (d.canh === 'phai') c.fillRect(W - M - 10 * u, y, 10 * u, khoi.cao);
        else c.fillRect(W / 2 - 48 * u, y - 56 * u, 96 * u, 8 * u);
        veKhoi(c, d, u, khoi, { x: d.canh === 'trai' ? M + lui : M, y, rong, kieuTG: 'hoa', mauTG: d.nhan, doTrongTG: 1 });
      });
      veLogo(c, d, u, xTheoCanh(d.canh, M, W - M * 2), H - M * 0.8 - anToan, d.canh, 'duoi');
      break;
    }

    case 'khung-vien': {
      const vien = 54 * u;
      const tren = vien + anToan * 0.6;
      c.strokeStyle = d.nhan;
      c.lineWidth = 3 * u;
      c.strokeRect(vien, tren, W - vien * 2, H - tren * 2);
      c.globalAlpha = 0.45;
      c.lineWidth = 1.5 * u;
      c.strokeRect(vien + 14 * u, tren + 14 * u, W - (vien + 14 * u) * 2, H - (tren + 14 * u) * 2);
      c.globalAlpha = 1;
      // dấu ngoặc ngồi trên cạnh trên của khung
      const ng = doNgoac(c, 190 * u);
      c.fillStyle = nenVe;
      c.fillRect(W / 2 - ng.r / 2 - 34 * u, tren - 6 * u, ng.r + 68 * u, 28 * u);
      ng.ve(W / 2, tren + 7 * u - ng.cao / 2, 'giua', d.nhan);
      const x = vien + 84 * u;
      const dinh = tren + 110 * u;
      const cao = H - dinh * 2 - chanLogo * 0.7;
      const nghieng = d.phong === 'lora';
      const khoi = taoKhoi(c, d, u, { rong: W - x * 2, caoToiDa: cao, coGoc: 62, kieuTG: 'hai-vach', dam: nghieng ? 500 : undefined, nghieng });
      doi(() =>
        veKhoi(c, d, u, khoi, {
          x,
          y: dinh + (cao - khoi.cao) / 2,
          rong: W - x * 2,
          kieuTG: 'hai-vach',
          dam: nghieng ? 500 : undefined,
          nghieng,
          mauTG: d.nhan,
          doTrongTG: 1,
        }),
      );
      veLogo(c, d, u, W / 2, H - tren - 44 * u, 'giua', 'duoi');
      break;
    }

    case 'anh-phu-toi': {
      if (coAnh) veAnhPhu(c, coAnh, 0, 0, W, H);
      c.fillStyle = mauTrong(d.nen, coAnh ? d.doToi : 1);
      c.fillRect(0, 0, W, H);
      const ng = doNgoac(c, 200 * u);
      const ho = 40 * u;
      const cao = H - M * 2 - anToan * 2 - chanLogo;
      const khoi = taoKhoi(c, d, u, { rong: W - M * 2, caoToiDa: cao - ng.cao - ho, coGoc: 66, kieuTG: 'vach' });
      const y = M + anToan + (cao - ng.cao - ho - khoi.cao) / 2;
      doi(() => {
        ng.ve(xTheoCanh(d.canh, M, W - M * 2), y, d.canh, d.nhan);
        c.shadowColor = 'rgba(0, 0, 0, 0.4)';
        c.shadowBlur = 18 * u * k;
        c.shadowOffsetY = 2 * u * k;
        veKhoi(c, d, u, khoi, { x: M, y: y + ng.cao + ho, rong: W - M * 2, kieuTG: 'vach', doTrongTG: 0.92 });
      });
      veLogo(c, d, u, xTheoCanh(d.canh, M, W - M * 2), H - M * 0.8 - anToan, d.canh, 'duoi');
      break;
    }

    case 'anh-nua': {
      const ngang = W / H > 1.3;
      const banKinh = 56 * u;
      // phần ảnh: bên trái ở khổ ngang, phía trên ở khổ vuông và dọc
      const ra = ngang ? { x: 0, y: 0, r: W * 0.4, c: H } : { x: 0, y: 0, r: W, c: H * (anToan ? 0.5 : 0.43) };
      if (coAnh) veAnhPhu(c, coAnh, ra.x, ra.y, ra.r, ra.c);
      else {
        c.fillStyle = mauTrong(d.nhan, 0.16);
        c.fillRect(ra.x, ra.y, ra.r, ra.c);
      }
      if (d.doToi > 0) {
        c.fillStyle = `rgba(0, 0, 0, ${d.doToi * 0.6})`;
        c.fillRect(ra.x, ra.y, ra.r, ra.c);
      }
      const x = ngang ? ra.r + 84 * u : M;
      const rong = W - M - x + (ngang ? M * 0.3 : 0);
      const dinh = ngang ? M * 0.8 : ra.c + banKinh + 36 * u;
      const cao = H - dinh - M * 0.8 - anToan * 0.8 - chanLogo;
      // huy hiệu tròn có dấu ngoặc, nằm trên đường giáp giữa ảnh và chữ
      const tamX = ngang ? ra.r : xTheoCanh(d.canh, M + banKinh, W - M * 2 - banKinh * 2);
      const tamY = ngang ? H / 2 : ra.c;
      c.fillStyle = nenVe;
      c.beginPath();
      c.arc(tamX, tamY, banKinh + 10 * u, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = d.nhan;
      c.beginPath();
      c.arc(tamX, tamY, banKinh, 0, Math.PI * 2);
      c.fill();
      const ng = doNgoac(c, 120 * u);
      ng.ve(tamX, tamY - ng.cao / 2 + 2 * u, 'giua', d.nen);
      const khoi = taoKhoi(c, d, u, { rong, caoToiDa: cao, coGoc: 58, kieuTG: 'gach' });
      doi(() => veKhoi(c, d, u, khoi, { x, y: dinh + (cao - khoi.cao) / 2, rong, kieuTG: 'gach', doTrongTG: 0.68 }));
      veLogo(c, d, u, xTheoCanh(canhNguoc(d.canh), x, rong), H - M * 0.7 - anToan * 0.8, canhNguoc(d.canh), 'duoi');
      break;
    }

    case 'viet-tay': {
      const canhNho = Math.min(W, H);
      c.fillStyle = mauTrong(d.nhan, 0.13);
      c.beginPath();
      c.arc(W * 0.9, H * 0.08, canhNho * 0.34, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = mauTrong(d.nhan, 0.09);
      c.beginPath();
      c.arc(W * 0.06, H * 0.95, canhNho * 0.2, 0, Math.PI * 2);
      c.fill();
      const rong = W - M * 2.3;
      const x = (W - rong) / 2;
      const cao = H - M * 2 - anToan * 2 - chanLogo;
      const khoi = taoKhoi(c, d, u, { rong, caoToiDa: cao, coGoc: 76, kieuTG: 'hoa', khoangThem: 56 * u });
      const y = M + anToan + (cao - khoi.cao) / 2;
      doi(() => {
        veKhoi(c, d, u, khoi, { x, y, rong, kieuTG: 'hoa', doTrongTG: 0.78 });
        // nét gạch tay dưới câu trích
        const tam = d.canh === 'trai' ? x + 120 * u : d.canh === 'giua' ? W / 2 : x + rong - 120 * u;
        const yNet = y + khoi.caoCau + Math.max(26 * u, khoi.co * 0.3);
        c.strokeStyle = d.nhan;
        c.lineWidth = 7 * u;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(tam - 120 * u, yNet + 8 * u);
        c.bezierCurveTo(tam - 40 * u, yNet - 16 * u, tam + 30 * u, yNet + 26 * u, tam + 120 * u, yNet);
        c.stroke();
      });
      veLogo(c, d, u, xTheoCanh(d.canh, x, rong), H - M * 0.8 - anToan, d.canh, 'duoi');
      break;
    }

    case 'khoi-mau': {
      const tg = d.tacGia.trim();
      const dai = (tg || d.logo ? 168 * u : coHandle ? 96 * u : 48 * u) + anToan * 0.7;
      c.fillStyle = d.chu;
      c.fillRect(0, H - dai, W, dai);
      const ng = doNgoac(c, 360 * u, HO_PHU, 800);
      const ho = 44 * u;
      const cao = H - dai - 56 * u - (M * 0.9 + anToan) - ng.cao - ho;
      const khoi = taoKhoi(c, d, u, { rong: W - M * 2, caoToiDa: cao, coGoc: 74, kieuTG: 'hoa', dam: 800, boTacGia: true });
      // dấu ngoặc và câu trích đi thành 1 cụm, hơi lệch lên trên giữa phần nền màu
      const dinh = M * 0.9 + anToan + Math.max(0, cao - khoi.cao) * 0.4;
      doi(() => {
        ng.ve(xTheoCanh(d.canh, M, W - M * 2), dinh, d.canh, d.nhan);
        veKhoi(c, d, u, khoi, { x: M, y: dinh + ng.cao + ho, rong: W - M * 2, kieuTG: 'hoa', dam: 800 });
      });
      // dải đậm ở đáy mang tên tác giả, chữ lấy màu nền
      const yGiua = H - dai + (coHandle ? 70 : 84) * u;
      if (tg) {
        const co = 32 * u;
        const gian = co * 0.14;
        datPhong(c, HO_PHU, 700, co);
        datGian(c, gian);
        const coLogoBen = d.logo && d.canh !== 'giua';
        const canhTG: Canh = coLogoBen ? 'trai' : d.canh;
        c.textAlign = canhTG === 'trai' ? 'left' : canhTG === 'giua' ? 'center' : 'right';
        c.textBaseline = 'middle';
        c.fillStyle = d.nen;
        c.fillText(tg.toLocaleUpperCase('vi'), xTheoCanh(canhTG, M, W - M * 2), yGiua + co * 0.06, W - M * 2 - (d.logo ? 220 * u : 0));
        datGian(c, 0);
      }
      if (d.logo) {
        if (tg && d.canh === 'giua') veLogo(c, d, u, W / 2, H - dai - 36 * u, 'giua', 'duoi');
        else veLogo(c, d, u, tg ? W - M : xTheoCanh(d.canh, M, W - M * 2), yGiua, tg ? 'phai' : d.canh, 'giua');
      }
      break;
    }

    case 'anh-day': {
      if (coAnh) veAnhPhu(c, coAnh, 0, 0, W, H);
      c.fillStyle = mauTrong(d.nen, coAnh ? d.doToi * 0.3 : 1);
      c.fillRect(0, 0, W, H);
      const dai = c.createLinearGradient(0, H * 0.2, 0, H);
      dai.addColorStop(0, mauTrong(d.nen, 0));
      dai.addColorStop(0.55, mauTrong(d.nen, Math.min(0.92, d.doToi + 0.25)));
      dai.addColorStop(1, mauTrong(d.nen, Math.min(0.97, d.doToi + 0.45)));
      c.fillStyle = dai;
      c.fillRect(0, 0, W, H);
      const rong = W - M * 2;
      const khoi = taoKhoi(c, d, u, { rong, caoToiDa: H * 0.56 - anToan, coGoc: 58, kieuTG: 'gach' });
      const y = H - M * 0.9 - anToan * 1.2 - khoi.cao - (coHandle ? 30 * u : 0);
      doi(() => {
        c.fillStyle = d.nhan;
        const rVach = 96 * u;
        c.fillRect(d.canh === 'trai' ? M : d.canh === 'giua' ? (W - rVach) / 2 : W - M - rVach, y - 44 * u, rVach, 9 * u);
        c.shadowColor = 'rgba(0, 0, 0, 0.35)';
        c.shadowBlur = 16 * u * k;
        veKhoi(c, d, u, khoi, { x: M, y, rong, kieuTG: 'gach', doTrongTG: 0.86 });
      });
      veLogo(c, d, u, xTheoCanh(d.canh, M, rong), M * 0.8 + anToan, d.canh, 'tren');
      break;
    }

    default: {
      // 'ngoac-lon'
      const ng = doNgoac(c, 330 * u);
      const ho = 46 * u;
      const cao = H - M * 2 - anToan * 2 - chanLogo;
      const khoi = taoKhoi(c, d, u, { rong: W - M * 2, caoToiDa: cao - ng.cao - ho, coGoc: 68, kieuTG: 'vach' });
      const y = M + anToan + (cao - ng.cao - ho - khoi.cao) / 2;
      doi(() => {
        ng.ve(xTheoCanh(d.canh, M, W - M * 2), y, d.canh, d.nhan);
        veKhoi(c, d, u, khoi, { x: M, y: y + ng.cao + ho, rong: W - M * 2, kieuTG: 'vach' });
      });
      veLogo(c, d, u, xTheoCanh(canhNguoc(d.canh), M, W - M * 2), H - M * 0.8 - anToan, canhNguoc(d.canh), 'duoi');
    }
  }
  veHandle(c, d, u, W, H, anToan, nenVe);
  c.globalAlpha = 1;
  datGian(c, 0);
}

/** Tên tài khoản nhỏ ở mép dưới, giữa ảnh (mẫu khung viền: nằm trên cạnh dưới của khung) */
function veHandle(c: C2D, d: DauVao, u: number, W: number, H: number, anToan: number, nenVe: string | CanvasGradient) {
  const chu = d.handle.trim();
  if (!chu) return;
  const co = 26 * u;
  c.save();
  c.shadowColor = 'transparent';
  datPhong(c, HO_PHU, 600, co);
  datGian(c, co * 0.04);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let x = W / 2;
  let y = H - 46 * u - anToan * 0.55;
  let mau = d.chu;
  let doTrong = 0.8;
  if (d.mau === 'khoi-mau') {
    mau = d.nen;
    y = H - 38 * u - anToan * 0.35;
  } else if (d.mau === 'khung-vien') {
    y = H - (54 * u + anToan * 0.6);
    const r = c.measureText(chu).width;
    c.fillStyle = nenVe;
    c.fillRect(x - r / 2 - 24 * u, y - 14 * u, r + 48 * u, 28 * u);
    mau = d.nhan;
    doTrong = 1;
  } else if (d.mau === 'anh-nua' && W / H > 1.3) {
    x = W * 0.7;
  }
  if (d.anhNen && (d.mau === 'anh-phu-toi' || d.mau === 'anh-day')) {
    c.shadowColor = 'rgba(0, 0, 0, 0.45)';
    c.shadowBlur = 10 * u;
  }
  c.globalAlpha = doTrong;
  c.fillStyle = mau;
  c.fillText(chu, x, y, W - 192 * u);
  c.restore();
}

/** Tô nền: màu trơn, dải màu hoặc hoạ tiết. Trả về kiểu tô để các mảng che (dưới dấu ngoặc) dùng lại cho khớp. */
function veNen(c: C2D, d: DauVao, W: number, H: number, u: number): string | CanvasGradient {
  let to: string | CanvasGradient = d.nen;
  if (d.kieuNen === 'dai-cheo') {
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, d.nen);
    g.addColorStop(1, d.nen2);
    to = g;
  } else if (d.kieuNen === 'dai-doc') {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, d.nen2);
    g.addColorStop(1, d.nen);
    to = g;
  } else if (d.kieuNen === 'dai-tron') {
    const g = c.createRadialGradient(W * 0.28, H * 0.22, 0, W * 0.28, H * 0.22, Math.hypot(W, H) * 0.9);
    g.addColorStop(0, d.nen2);
    g.addColorStop(1, d.nen);
    to = g;
  }
  c.fillStyle = to;
  c.fillRect(0, 0, W, H);

  const k = d.kieuNen;
  if (k !== 'cham' && k !== 'soc' && k !== 'luoi' && k !== 'song') return to;
  c.save();
  c.fillStyle = c.strokeStyle = mauTrong(d.nhan, 0.16);
  if (k === 'cham') {
    const buoc = 44 * u;
    const r = 4.5 * u;
    c.beginPath();
    for (let y = buoc / 2, hang = 0; y < H; y += buoc, hang++)
      for (let x = hang % 2 ? buoc : buoc / 2; x < W; x += buoc) {
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI * 2);
      }
    c.fill();
  } else if (k === 'soc') {
    const buoc = 54 * u;
    c.lineWidth = 14 * u;
    c.beginPath();
    for (let x = -H; x < W + H; x += buoc) {
      c.moveTo(x, 0);
      c.lineTo(x + H, H);
    }
    c.stroke();
  } else if (k === 'luoi') {
    const buoc = 72 * u;
    c.lineWidth = 2 * u;
    c.beginPath();
    for (let x = buoc; x < W; x += buoc) {
      c.moveTo(x, 0);
      c.lineTo(x, H);
    }
    for (let y = buoc; y < H; y += buoc) {
      c.moveTo(0, y);
      c.lineTo(W, y);
    }
    c.stroke();
  } else {
    const buoc = 64 * u;
    const bien = 12 * u;
    const nhip = 120 * u;
    c.lineWidth = 3 * u;
    c.beginPath();
    for (let y = buoc / 2; y < H + bien; y += buoc) {
      c.moveTo(0, y);
      for (let x = 0; x <= W; x += 8 * u) c.lineTo(x, y + Math.sin((x / nhip) * Math.PI * 2) * bien);
    }
    c.stroke();
  }
  c.restore();
  return to;
}
