// Nạp bảng mã (tokenizer) khi cần, đếm và tách token ngay trên trình duyệt.
// - o200k_base, cl100k_base: thư viện gpt-tokenizer (MIT), bảng mã của OpenAI
// - DeepSeek V4: file tokenizer.json chính thức của DeepSeek (MIT), đặt sẵn ở /bang-ma/deepseek-v4/,
//   chạy bằng @huggingface/tokenizers (Apache-2.0). File nặng khoảng 4 MB nên chỉ nạp khi dùng tới.

export type BangMa = 'o200k' | 'cl100k' | 'deepseek';

export interface BoTach {
  dem(chu: string): number;
  ma(chu: string): number[];
  giai(ma: number[]): string;
}

const daNap = new Map<BangMa, Promise<BoTach>>();

// coi các chuỗi đặc biệt như <|endoftext|> là chữ thường, không báo lỗi
const KHONG_DAC_BIET = { disallowedSpecial: new Set<string>() } as const;

async function napO200k(): Promise<BoTach> {
  const m = await import('gpt-tokenizer/encoding/o200k_base');
  return {
    dem: (c) => m.encode(c, KHONG_DAC_BIET).length,
    ma: (c) => m.encode(c, KHONG_DAC_BIET),
    giai: (ds) => m.decode(ds),
  };
}

async function napCl100k(): Promise<BoTach> {
  const m = await import('gpt-tokenizer/encoding/cl100k_base');
  return {
    dem: (c) => m.encode(c, KHONG_DAC_BIET).length,
    ma: (c) => m.encode(c, KHONG_DAC_BIET),
    giai: (ds) => m.decode(ds),
  };
}

async function napDeepSeek(): Promise<BoTach> {
  const [{ Tokenizer }, tj, tc] = await Promise.all([
    import('@huggingface/tokenizers'),
    fetch('/bang-ma/deepseek-v4/tokenizer.json').then((r) => {
      if (!r.ok) throw new Error(`Không tải được bảng mã DeepSeek (${r.status})`);
      return r.json();
    }),
    fetch('/bang-ma/deepseek-v4/tokenizer_config.json').then((r) => {
      if (!r.ok) throw new Error(`Không tải được cấu hình bảng mã DeepSeek (${r.status})`);
      return r.json();
    }),
  ]);
  const tk = new Tokenizer(tj, tc);
  const ma = (c: string) => (c ? tk.encode(c, { add_special_tokens: false }).ids : []);
  return {
    dem: (c) => ma(c).length,
    ma,
    giai: (ds) => tk.decode(ds, { skip_special_tokens: false }),
  };
}

export function napBangMa(b: BangMa): Promise<BoTach> {
  let p = daNap.get(b);
  if (!p) {
    p = b === 'o200k' ? napO200k() : b === 'cl100k' ? napCl100k() : napDeepSeek();
    // nạp hỏng thì lần sau thử lại
    p.catch(() => daNap.delete(b));
    daNap.set(b, p);
  }
  return p;
}

export const daSanSang = (b: BangMa) => daNap.has(b);

export interface ManhToken {
  chu: string;
  /** các mã token ghép thành mảnh chữ này (1 token, hoặc vài token khi 1 ký tự bị chia nhỏ theo byte) */
  ma: number[];
}

/**
 * Tách chữ thành từng mảnh để tô màu. Token cắt giữa 1 ký tự nhiều byte (chữ có dấu, emoji) thì gộp
 * với token kế tiếp cho tới khi giải mã ra chữ đọc được, giống cách xem token của OpenAI.
 */
export function tachManh(bo: BoTach, ma: number[], toiDa = 4000): ManhToken[] {
  const ra: ManhToken[] = [];
  let dem: number[] = [];
  for (let i = 0; i < ma.length && ra.length < toiDa; i++) {
    dem.push(ma[i]);
    const chu = bo.giai(dem);
    if (chu.includes('\uFFFD') && dem.length < 4 && i < ma.length - 1) continue;
    ra.push({ chu, ma: dem });
    dem = [];
  }
  return ra;
}
