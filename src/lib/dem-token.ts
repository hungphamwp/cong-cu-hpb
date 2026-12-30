// Dữ liệu và phép tính của công cụ đếm token, ước tính chi phí AI.
// Giá lấy từ trang giá chính thức của từng hãng ngày 24/12/2026 (link ở NGUON_GIA). Người dùng sửa được giá trên trang.
// Phần đếm token thật nằm ở src/lib/tach-token.ts (nạp thư viện khi cần).

export const NGAY_GIA = '24/12/2026';

export type Hang = 'claude' | 'openai' | 'gemini' | 'deepseek';

/**
 * Bộ đếm dùng cho từng mô hình:
 * - o200k, cl100k, deepseek: đếm chính xác bằng bảng mã công khai
 * - claude-moi, claude-cu, gemini: ước tính từ số token o200k (xem uocTinh bên dưới)
 */
export type BoDem = 'o200k' | 'cl100k' | 'deepseek' | 'claude-moi' | 'claude-cu' | 'gemini';

export interface MoHinh {
  ma: string;
  ten: string;
  hang: Hang;
  boDem: BoDem;
  /** USD cho mỗi 1 triệu token */
  vao: number;
  ra: number;
  /** giá đầu vào trúng cache (đọc cache), USD / 1 triệu token; null nếu hãng không có */
  cache: number | null;
  /** cửa sổ ngữ cảnh, đơn vị token */
  ngucanh: number;
  /** có giảm 50% khi gửi theo lô (Batch API) */
  batch: boolean;
  /** giá ngữ cảnh dài: áp cho cả lượt khi số token đầu vào vượt ngưỡng */
  dai?: { nguong: number; vao: number; ra: number; cache: number | null };
  ghiChu?: string;
  /** chọn sẵn khi mở lần đầu */
  macDinh?: boolean;
}

export const TEN_HANG: Record<Hang, string> = {
  claude: 'Anthropic Claude',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
};

export const NGUON_GIA: Record<Hang, string> = {
  claude: 'https://platform.claude.com/docs/en/about-claude/pricing',
  openai: 'https://developers.openai.com/api/docs/pricing',
  gemini: 'https://ai.google.dev/gemini-api/docs/pricing',
  deepseek: 'https://api-docs.deepseek.com/quick_start/pricing',
};

export const MO_HINH: MoHinh[] = [
  // Anthropic, bảng giá platform.claude.com ngày 24/12/2026
  { ma: 'claude-fable-5-2', ten: 'Claude Fable 5.2', hang: 'claude', boDem: 'claude-moi', vao: 8, ra: 40, cache: 0.2, ngucanh: 1_000_000, batch: true },
  { ma: 'claude-opus-5-6', ten: 'Claude Opus 5.6', hang: 'claude', boDem: 'claude-moi', vao: 4, ra: 20, cache: 0.2, ngucanh: 1_000_000, batch: true, macDinh: true },
  { ma: 'claude-sonnet-5-6', ten: 'Claude Sonnet 5.6', hang: 'claude', boDem: 'claude-moi', vao: 2, ra: 10, cache: 0.1, ngucanh: 1_000_000, batch: true, macDinh: true },
  {
    ma: 'claude-haiku-5-5', ten: 'Claude Haiku 5.5', hang: 'claude', boDem: 'claude-moi', vao: 0.1, ra: 0.5, cache: 0.01, ngucanh: 1_000_000, batch: true,
    dai: { nguong: 100_000, vao: 0.5, ra: 2.5, cache: 0.05 },
    ghiChu: 'Lượt có trên 100.000 token đầu vào tính giá cao hơn',
  },
  { ma: 'claude-sonnet-4-6', ten: 'Claude Sonnet 4.6', hang: 'claude', boDem: 'claude-cu', vao: 3, ra: 15, cache: 0.3, ngucanh: 1_000_000, batch: true },
  { ma: 'claude-haiku-4-5', ten: 'Claude Haiku 4.5', hang: 'claude', boDem: 'claude-cu', vao: 1, ra: 5, cache: 0.1, ngucanh: 200_000, batch: true },
  // OpenAI, bảng giá developers.openai.com ngày 24/12/2026 (mức Standard)
  {
    ma: 'gpt-6.3-astra', ten: 'GPT-6.3 Astra', hang: 'openai', boDem: 'o200k', vao: 8, ra: 40, cache: 0.4, ngucanh: 1_050_000, batch: true,
    dai: { nguong: 272_000, vao: 16, ra: 60, cache: 0.8 }, ghiChu: 'Lượt có trên 272.000 token đầu vào tính giá ngữ cảnh dài',
  },
  {
    ma: 'gpt-6.2-sol', ten: 'GPT-6.2 Sol', hang: 'openai', boDem: 'o200k', vao: 2, ra: 10, cache: 0.1, ngucanh: 1_050_000, batch: true, macDinh: true,
    dai: { nguong: 272_000, vao: 4, ra: 15, cache: 0.2 }, ghiChu: 'Lượt có trên 272.000 token đầu vào tính giá ngữ cảnh dài',
  },
  {
    ma: 'gpt-6.1-terra', ten: 'GPT-6.1 Terra', hang: 'openai', boDem: 'o200k', vao: 1, ra: 5, cache: 0.05, ngucanh: 1_050_000, batch: true,
    dai: { nguong: 272_000, vao: 2, ra: 7.5, cache: 0.1 }, ghiChu: 'Lượt có trên 272.000 token đầu vào tính giá ngữ cảnh dài',
  },
  {
    ma: 'gpt-6-luna', ten: 'GPT-6 Luna', hang: 'openai', boDem: 'o200k', vao: 0.1, ra: 0.5, cache: 0.01, ngucanh: 1_050_000, batch: true, macDinh: true,
    dai: { nguong: 272_000, vao: 0.2, ra: 0.75, cache: 0.02 }, ghiChu: 'Lượt có trên 272.000 token đầu vào tính giá ngữ cảnh dài',
  },
  { ma: 'gpt-4o-mini', ten: 'GPT-4o mini', hang: 'openai', boDem: 'o200k', vao: 0.15, ra: 0.6, cache: 0.075, ngucanh: 128_000, batch: true },
  // Google, bảng giá ai.google.dev ngày 24/12/2026 (mức Standard, bậc trả phí)
  { ma: 'gemini-4-carbon', ten: 'Gemini Carbon', hang: 'gemini', boDem: 'gemini', vao: 4, ra: 20, cache: 0.2, ngucanh: 1_048_576, batch: true },
  { ma: 'gemini-4-neon', ten: 'Gemini Neon', hang: 'gemini', boDem: 'gemini', vao: 3, ra: 15, cache: 0.15, ngucanh: 1_048_576, batch: true, macDinh: true },
  { ma: 'gemini-helium', ten: 'Gemini Helium', hang: 'gemini', boDem: 'gemini', vao: 1.5, ra: 7.5, cache: 0.075, ngucanh: 1_048_576, batch: true },
  { ma: 'gemini-4-hydrogen', ten: 'Gemini Hydrogen', hang: 'gemini', boDem: 'gemini', vao: 1.5, ra: 7.5, cache: 0.075, ngucanh: 1_048_576, batch: true },
  {
    ma: 'gemini-3.8-flash', ten: 'Gemini 3.8 Flash', hang: 'gemini', boDem: 'gemini', vao: 0.75, ra: 3.75, cache: 0.075, ngucanh: 1_048_576, batch: true, macDinh: true,
    ghiChu: 'Giá này áp tới hết 31/12/2026; từ 01/01/2027 tăng lên 1,50 USD vào và 7,50 USD ra',
  },
  { ma: 'gemini-3.5-flash-lite', ten: 'Gemini 3.5 Flash-Lite', hang: 'gemini', boDem: 'gemini', vao: 0.3, ra: 2.5, cache: 0.03, ngucanh: 1_048_576, batch: true },
  // DeepSeek, bảng giá api-docs.deepseek.com ngày 24/12/2026 (giờ cao điểm; giờ thấp điểm giảm 50%)
  {
    ma: 'deepseek-flash', ten: 'DeepSeek V4.1 Flash', hang: 'deepseek', boDem: 'deepseek', vao: 0.3, ra: 1.2, cache: 0.006, ngucanh: 1_000_000, batch: false, macDinh: true,
    ghiChu: 'Giá giờ cao điểm; giờ thấp điểm giảm 50%',
  },
  {
    ma: 'deepseek-v4-pro', ten: 'DeepSeek V4 Pro', hang: 'deepseek', boDem: 'deepseek', vao: 1.32, ra: 3.96, cache: 0.044, ngucanh: 1_000_000, batch: false,
    ghiChu: 'Giá giờ cao điểm; giờ thấp điểm giảm 50%',
  },
];

export const timMoHinh = (ma: string) => MO_HINH.find((m) => m.ma === ma);

// ---------- Ước tính token cho họ không có bảng mã công khai ----------
// Hệ số so với số token o200k, đo ngày 24/12/2026:
// - Gemini: đo bằng bảng mã của Gemma 4 (Google công bố mã nguồn, Apache-2.0) trên 3 mẫu chữ: tiếng Việt 0,95;
//   tiếng Anh 1,04; mã nguồn 1,16. Gemini không công bố bảng mã nên đây vẫn là ước tính.
// - Claude 4.7 trở về sau: Anthropic công bố 1 triệu token ≈ 555 nghìn từ tiếng Anh (≈ 1,8 token/từ),
//   trong khi o200k đo được ≈ 1,16 token/từ trên cùng loại chữ, nên lấy hệ số 1,5.
// - Claude 4.6 trở về trước: bảng mã cũ, Anthropic nói bảng mã mới ra nhiều hơn khoảng 30%, nên lấy 1,5 ÷ 1,3 ≈ 1,15.
export const HE_SO_GEMINI = { vi: 0.95, en: 1.04, ma: 1.16 };
export const HE_SO_CLAUDE_MOI = 1.5;
export const HE_SO_CLAUDE_CU = 1.15;
/** biên sai số hiển thị cạnh số ước tính (±) */
export const BIEN_UOC_TINH: Record<'claude-moi' | 'claude-cu' | 'gemini', number> = {
  'claude-moi': 0.25,
  'claude-cu': 0.25,
  gemini: 0.15,
};

const DAU_VIET = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/** Tỉ lệ chữ tiếng Việt (0..1) và tỉ lệ mã nguồn (0..1) để pha hệ số Gemini */
export function loaiChu(chu: string): { vi: number; ma: number } {
  const tu = chu.split(/\s+/).filter(Boolean);
  if (!tu.length) return { vi: 0, ma: 0 };
  const coDau = tu.filter((t) => DAU_VIET.test(t)).length;
  // văn tiếng Việt thường có khoảng 65% số từ mang dấu
  const vi = Math.min(1, coDau / tu.length / 0.65);
  const kyHieu = (chu.match(/[{}()[\];=<>`$|&*/\\]/g) ?? []).length;
  const ma = Math.min(1, kyHieu / Math.max(1, chu.length) / 0.06);
  return { vi, ma };
}

export function heSoGemini(chu: string): number {
  const { vi, ma } = loaiChu(chu);
  const van = vi * HE_SO_GEMINI.vi + (1 - vi) * HE_SO_GEMINI.en;
  return ma * HE_SO_GEMINI.ma + (1 - ma) * van;
}

/** Số token ước tính cho họ không có bảng mã công khai, từ số token o200k */
export function uocTinh(boDem: 'claude-moi' | 'claude-cu' | 'gemini', soO200k: number, chu: string): number {
  if (!soO200k) return 0;
  const k = boDem === 'claude-moi' ? HE_SO_CLAUDE_MOI : boDem === 'claude-cu' ? HE_SO_CLAUDE_CU : heSoGemini(chu);
  return Math.max(1, Math.round(soO200k * k));
}

export const laUocTinh = (b: BoDem): b is 'claude-moi' | 'claude-cu' | 'gemini' =>
  b === 'claude-moi' || b === 'claude-cu' || b === 'gemini';

// ---------- Chi phí ----------
export interface TuyChonGia {
  /** % token đầu vào trúng cache, 0..100 */
  cache: number;
  /** dùng Batch API (giảm 50% với hãng có hỗ trợ) */
  batch: boolean;
  /** DeepSeek giờ thấp điểm (giảm 50%) */
  thapDiem: boolean;
}

export interface Gia {
  vao: number;
  ra: number;
  cache: number | null;
}

export interface KetQuaGia {
  motLuot: number;
  /** có áp giá ngữ cảnh dài */
  dai: boolean;
  /** có giảm theo lô */
  daGiamBatch: boolean;
  /** có giảm giờ thấp điểm */
  daGiamThapDiem: boolean;
}

/** Chi phí 1 lượt gọi (USD) */
export function chiPhiMotLuot(m: MoHinh, gia: Gia, tokenVao: number, tokenRa: number, tc: TuyChonGia): KetQuaGia {
  const dai = !!m.dai && tokenVao > m.dai.nguong;
  // giá người dùng sửa áp cho mức thường; mức ngữ cảnh dài giữ tỉ lệ với giá đã sửa
  const tiLe = (goc: number, sua: number) => (goc ? sua / goc : 1);
  const g: Gia = dai
    ? {
        vao: m.dai!.vao * tiLe(m.vao, gia.vao),
        ra: m.dai!.ra * tiLe(m.ra, gia.ra),
        cache: m.dai!.cache === null || gia.cache === null ? null : m.dai!.cache * tiLe(m.cache ?? 0, gia.cache),
      }
    : gia;
  const phanCache = g.cache === null ? 0 : Math.min(100, Math.max(0, tc.cache)) / 100;
  let tien = (tokenVao * (1 - phanCache) * g.vao + tokenVao * phanCache * (g.cache ?? 0) + tokenRa * g.ra) / 1_000_000;
  const daGiamBatch = tc.batch && m.batch;
  if (daGiamBatch) tien *= 0.5;
  const daGiamThapDiem = tc.thapDiem && m.hang === 'deepseek';
  if (daGiamThapDiem) tien *= 0.5;
  return { motLuot: tien, dai, daGiamBatch, daGiamThapDiem };
}

// ---------- Định dạng ----------
export function usd(n: number): string {
  if (!Number.isFinite(n)) return '0 USD';
  if (n === 0) return '0 USD';
  const abs = Math.abs(n);
  const le = abs >= 100 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return `${n.toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: le })} USD`;
}

export function vnd(n: number): string {
  if (!Number.isFinite(n)) return '0 đ';
  const tron = n >= 100 ? Math.round(n) : Math.round(n * 100) / 100;
  return `${tron.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} đ`;
}

export const soNguyen = (n: number) => Math.round(n).toLocaleString('vi-VN');

/** Ô CSV: bọc nháy kép khi cần */
export const oCsv = (v: string | number) => {
  const s = typeof v === 'number' ? String(v) : v;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Văn bản mẫu: tiếng Việt có dấu, có số, có 1 đoạn mã nhỏ */
export const CHU_MAU = `Chào bạn, mình là trợ lý AI của cửa hàng. Hôm nay shop có 3 ưu đãi: giảm 20% cho áo khoác, miễn phí giao hàng cho đơn từ 500.000 đ và tặng kèm túi vải khi mua 2 sản phẩm.

Bạn cần tư vấn size hay muốn xem bảng màu? Hãy nhắn số đo chiều cao, cân nặng để mình gợi ý chính xác hơn nhé!

Ghi chú cho lập trình viên:
function tinhGiam(gia, phanTram) {
  return Math.round(gia * (1 - phanTram / 100));
}`;

/** Bỏ dấu tiếng Việt nhưng giữ chữ hoa, khoảng trắng, xuống dòng (để so số token có dấu và không dấu) */
export const boDauGiuNguyen = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
