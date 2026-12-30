// Bộ phiên âm sea-g2p (Apache-2.0, github.com/pnnbao97/sea-g2p) chạy trên trình duyệt.
// Lõi Rust gốc được biên dịch sang WebAssembly (wasm32-unknown-unknown, bản C ABI của thư viện),
// nên chuẩn hoá chữ (số, ngày, tiền, viết tắt) và phiên âm cho ra ĐÚNG như bản Python mà VieNeu-TTS dùng.
// Từ điển phát âm (sea_g2p.bin, đã bỏ phần tiếng Thái và Indonesia, nén gzip) nạp 1 lần rồi đưa vào bộ nhớ WASM.
// Chạy được cả trong Web Worker lẫn Node (để kiểm so khớp với Python).

interface XuatWasm {
  memory: WebAssembly.Memory;
  sea_g2p_alloc(n: number): number;
  sea_g2p_dealloc(p: number, n: number): void;
  sea_g2p_set_dict(p: number, n: number): number;
  sea_g2p_open(duongDan: number): number;
  sea_g2p_phonemize(h: number, chu: number, puncNorm: number): number;
  sea_g2p_normalize(h: number, chu: number, puncNorm: number): number;
  sea_g2p_g2p_only(h: number, chu: number, puncNorm: number): number;
  sea_g2p_punc_norm(chu: number): number;
  sea_g2p_string_free(p: number): void;
  sea_g2p_last_error(): number;
}

const ma = new TextEncoder();
const giai = new TextDecoder();

export class SeaG2p {
  private constructor(
    private x: XuatWasm,
    private h: number,
  ) {}

  /** wasm: file sea_g2p.wasm; tuDien: nội dung sea_g2p.bin (đã giải nén) */
  static async tao(wasm: BufferSource, tuDien: Uint8Array): Promise<SeaG2p> {
    const { instance } = await WebAssembly.instantiate(wasm, {});
    const x = instance.exports as unknown as XuatWasm;
    const p = x.sea_g2p_alloc(tuDien.length);
    new Uint8Array(x.memory.buffer, p, tuDien.length).set(tuDien);
    if (!x.sea_g2p_set_dict(p, tuDien.length)) throw new Error('sea-g2p: không nạp được từ điển');
    const g = new SeaG2p(x, 0);
    const duong = g.chuoiC('@mem');
    const h = x.sea_g2p_open(duong.p);
    duong.tra();
    if (!h) throw new Error(`sea-g2p: ${g.docLoi()}`);
    g.h = h;
    return g;
  }

  private chuoiC(s: string) {
    const b = ma.encode(s);
    const p = this.x.sea_g2p_alloc(b.length + 1);
    const v = new Uint8Array(this.x.memory.buffer, p, b.length + 1);
    v.set(b);
    v[b.length] = 0;
    return { p, tra: () => this.x.sea_g2p_dealloc(p, b.length + 1) };
  }

  private docC(p: number): string {
    const m = new Uint8Array(this.x.memory.buffer);
    let k = p;
    while (m[k] !== 0) k++;
    return giai.decode(m.subarray(p, k));
  }

  private docLoi(): string {
    const p = this.x.sea_g2p_last_error();
    return p ? this.docC(p) : 'lỗi không rõ';
  }

  private goi(ham: (p: number) => number, chu: string): string {
    if (!chu) return '';
    const c = this.chuoiC(chu);
    const r = ham(c.p);
    c.tra();
    if (!r) throw new Error(`sea-g2p: ${this.docLoi()}`);
    const s = this.docC(r);
    this.x.sea_g2p_string_free(r);
    return s;
  }

  /** Normalizer.normalize(text, punc_norm) */
  chuanHoa(chu: string, puncNorm = false): string {
    return this.goi((p) => this.x.sea_g2p_normalize(this.h, p, puncNorm ? 1 : 0), chu);
  }

  /** SEAPipeline.run(text, punc_norm): chuẩn hoá rồi phiên âm */
  phienAm(chu: string, puncNorm = false): string {
    return this.goi((p) => this.x.sea_g2p_phonemize(this.h, p, puncNorm ? 1 : 0), chu);
  }

  /** G2P.phonemize(text, punc_norm) trên chữ đã chuẩn hoá */
  chiPhienAm(chu: string, puncNorm = false): string {
    return this.goi((p) => this.x.sea_g2p_g2p_only(this.h, p, puncNorm ? 1 : 0), chu);
  }

  /** punc_norm: câu < 5 từ ép dấu cuối về ".", câu dài thiếu dấu kết thì thêm "." */
  puncNorm(chu: string): string {
    if (!chu) return '';
    return this.goi((p) => this.x.sea_g2p_punc_norm(p), chu);
  }
}

/** Giải nén gzip bằng DecompressionStream (có sẵn trong trình duyệt và Node 18+) */
export async function giaiNenGzip(du: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const b = du instanceof Uint8Array ? du : new Uint8Array(du);
  // máy chủ đã tự giải nén (gửi kèm Content-Encoding: gzip) thì dùng luôn
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  const ds = new Blob([du as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}
