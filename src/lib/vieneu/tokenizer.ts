// Bộ tách mã (tokenizer) BPE cấp byte của VieNeu-TTS v3 Turbo, đọc thẳng file tokenizer.json của mô hình.
// Làm đúng các bước của thư viện tokenizers (Hugging Face) cho file này: NFC → tách thẻ đặc biệt <|...|>
// → tách theo biểu thức kiểu GPT-2 → đổi byte sang ký tự → ghép cặp theo bảng merges → tra mã.
// Đã so với bản Python trên các chuỗi phiên âm thật (xem kiem-g2p).

interface TepTokenizer {
  added_tokens: { id: number; content: string }[];
  model: { vocab: Record<string, number>; merges: (string | [string, string])[]; unk_token: string };
}

function bangByte(): string[] {
  const bs: number[] = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  const bang: string[] = new Array(256);
  bs.forEach((b, i) => (bang[b] = String.fromCodePoint(cs[i])));
  return bang;
}

// (?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+
const TACH = /'(?:[sS]|[tT]|[rR][eE]|[vV][eE]|[mM]|[lL][lL]|[dD])|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;

export class TokenizerBpe {
  private vocab: Map<string, number>;
  private hang = new Map<string, number>();
  private dacBiet: Map<string, number>;
  private mauDacBiet: RegExp;
  private unk: number;
  private bang = bangByte();
  private nho = new Map<string, number[]>();

  constructor(tep: TepTokenizer) {
    this.vocab = new Map(Object.entries(tep.model.vocab));
    tep.model.merges.forEach((m, i) => {
      const [a, b] = Array.isArray(m) ? m : m.split(' ');
      this.hang.set(`${a} ${b}`, i);
    });
    this.dacBiet = new Map(tep.added_tokens.map((t) => [t.content, t.id]));
    const thoat = [...this.dacBiet.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    this.mauDacBiet = new RegExp(`(${thoat.join('|')})`, 'u');
    this.unk = this.vocab.get(tep.model.unk_token) ?? 0;
  }

  private bpe(tu: string): number[] {
    const co = this.nho.get(tu);
    if (co) return co;
    let phan = [...tu];
    while (phan.length > 1) {
      let tot = -1;
      let hangTot = Infinity;
      for (let i = 0; i < phan.length - 1; i++) {
        const h = this.hang.get(`${phan[i]} ${phan[i + 1]}`);
        if (h !== undefined && h < hangTot) {
          hangTot = h;
          tot = i;
        }
      }
      if (tot < 0) break;
      const a = phan[tot];
      const b = phan[tot + 1];
      const moi: string[] = [];
      for (let i = 0; i < phan.length; ) {
        if (i < phan.length - 1 && phan[i] === a && phan[i + 1] === b) {
          moi.push(a + b);
          i += 2;
        } else moi.push(phan[i++]);
      }
      phan = moi;
    }
    const ma = phan.map((p) => this.vocab.get(p) ?? this.unk);
    this.nho.set(tu, ma);
    return ma;
  }

  encode(chu: string): number[] {
    const ra: number[] = [];
    const doiByte = new TextEncoder();
    chu.normalize('NFC').split(this.mauDacBiet).forEach((phan, i) => {
      if (!phan) return;
      if (i % 2 === 1) {
        ra.push(this.dacBiet.get(phan)!);
        return;
      }
      let cuoi = 0;
      const manh: string[] = [];
      for (const m of phan.matchAll(TACH)) {
        if (m.index! > cuoi) manh.push(phan.slice(cuoi, m.index));
        manh.push(m[0]);
        cuoi = m.index! + m[0].length;
      }
      if (cuoi < phan.length) manh.push(phan.slice(cuoi));
      for (const m of manh) {
        let s = '';
        for (const b of doiByte.encode(m)) s += this.bang[b];
        ra.push(...this.bpe(s));
      }
    });
    return ra;
  }
}
