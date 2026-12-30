// Máy đọc VieNeu-TTS v3 Turbo chạy bằng onnxruntime-web, chép đúng vòng lặp của bản Python
// (vieneu/_v3_turbo_engine/onnx_runtime_lite.py, Apache-2.0, tác giả Phạm Nguyễn Ngọc Bảo):
// dựng prompt (thẻ phong cách + phiên âm + mã giọng mẫu) → prefill → mỗi khung: 16 bước đầu âm học có KV cache,
// lấy mẫu temperature/top_k/top_p kèm phạt lặp cửa sổ trượt → decode 1 bước xương sống → … → giải mã MOSS.
// Nhân bản giọng: cắt lặng → (khử nhiễu) → x-vector 192 chiều + mã MOSS của giọng mẫu.
// Không đụng DOM: chạy trong Web Worker (trình duyệt) hoặc Node (để kiểm).
import type * as OrtNs from 'onnxruntime-web';
import { TokenizerBpe } from './tokenizer.ts';
import { docNpz } from './npz.ts';
import { SeaG2p } from './g2p.ts';
import { chiaDoanV3, phienAmDoan, tranKhung, nghiNoiThem, nenThay, ghepDoanAm, NGHI_NGAT, type KetQuaCanh } from './chia-doan.ts';
import { layMauLai, fbankKaldi, stftKhuNhieu, istftKhuNhieu, catLangHaiDau } from './xu-ly-am.ts';

type Ort = typeof OrtNs;
type Tensor = OrtNs.Tensor;
type Phien = OrtNs.InferenceSession;

export const KHO_VIENEU = 'pnnbao-ump/VieNeu-TTS-v3-Turbo';
export const KHO_MOSS = 'OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX';
export const TAN_SO = 48_000;
const MAU_MOI_KHUNG = 3840;
const MA_DEM_ENCODER = 455;

export type DoChinhXac = 'fp32' | 'int8';

/** Danh sách file cần tải: [kho, đường dẫn trong kho, dung lượng byte] */
export function tepCanTai(dcx: DoChinhXac): [string, string, number][] {
  const th = dcx === 'int8' ? 'onnx_int8' : 'onnx_update';
  const lon: Record<DoChinhXac, Record<string, number>> = {
    fp32: { prefill: 324499, decode: 306134, data: 415319040 },
    int8: { prefill: 1090823, decode: 1062040, data: 103891968 },
  };
  return [
    [KHO_VIENEU, `${th}/config.json`, 2152],
    [KHO_VIENEU, `${th}/tokenizer.json`, 22320],
    [KHO_VIENEU, `${th}/vieneu_prefill.onnx`, lon[dcx].prefill],
    [KHO_VIENEU, `${th}/vieneu_decode_step.onnx`, lon[dcx].decode],
    [KHO_VIENEU, `${th}/vieneu_acoustic_cached.onnx`, 7207223],
    [KHO_VIENEU, `${th}/vieneu_backbone_shared.data`, lon[dcx].data],
    [KHO_VIENEU, `${th}/vieneu_v3_heads.npz`, 52219622],
    [KHO_MOSS, 'moss_audio_tokenizer_decode_step.onnx', 351400],
    [KHO_MOSS, 'moss_audio_tokenizer_decode_shared.data', 44198912],
    [KHO_MOSS, 'codec_browser_onnx_meta.json', 17036],
  ];
}

/** File thêm cho nhân bản giọng */
export function tepNhanBan(coKhuNhieu: boolean): [string, string, number][] {
  const ds: [string, string, number][] = [
    [KHO_VIENEU, 'speaker_encoder.onnx', 28303423],
    [KHO_MOSS, 'moss_audio_tokenizer_encode.onnx', 815775],
    [KHO_MOSS, 'moss_audio_tokenizer_encode.data', 44507136],
  ];
  if (coKhuNhieu) ds.push([KHO_VIENEU, 'denoiser.onnx', 42661414]);
  return ds;
}

export type LayTep = (kho: string, duong: string) => Promise<Uint8Array>;

export interface GiongVieNeu {
  /** x-vector 192 chiều */
  emb: Float32Array | number[];
  /** mã MOSS của giọng mẫu, (T, 16) trải phẳng */
  codes: Int32Array | number[];
}

export interface TuyChonLayMau {
  temperature: number;
  topK: number;
  topP: number;
  phatLap: number;
  cuaSoLap: number;
  khungToiDa: number;
  thuLai: number;
}
export const LAY_MAU_MAC_DINH: TuyChonLayMau = { temperature: 0.8, topK: 25, topP: 0.95, phatLap: 1.2, cuaSoLap: 64, khungToiDa: 300, thuLai: 2 };

interface CauHinh {
  n_vq: number;
  hidden_size: number;
  num_hidden_layers: number;
  local_num_hidden_layers?: number;
  local_num_attention_heads?: number;
  audio_pad_token_id: number;
  text_prompt_start_token_id: number;
  text_prompt_end_token_id: number;
  speech_generation_start_token_id: number;
  speech_generation_end_token_id: number;
  audio_ref_slot_token_id: number;
  default_style_token_id?: number;
}

interface DacTaDongCache {
  transformer_offsets: { input_name: string; output_name: string; shape: number[] }[];
  attention_caches: {
    offset_input_name: string;
    offset_output_name: string;
    cached_keys_input_name: string;
    cached_keys_output_name: string;
    cached_values_input_name: string;
    cached_values_output_name: string;
    cached_positions_input_name: string;
    cached_positions_output_name: string;
    offset_shape: number[];
    cache_shape: number[];
    positions_shape: number[];
  }[];
}

/** cửa sổ trượt phạt lặp của 1 kênh mã (rep_history.py) */
class CuaSoLap {
  dem = new Map<number, number>();
  hang: number[] = [];
  constructor(private w: number) {}
  them(ma: number) {
    this.dem.set(ma, (this.dem.get(ma) ?? 0) + 1);
    if (this.w > 0) {
      this.hang.push(ma);
      if (this.hang.length > this.w) {
        const cu = this.hang.shift()!;
        const c = this.dem.get(cu)!;
        if (c <= 1) this.dem.delete(cu);
        else this.dem.set(cu, c - 1);
      }
    }
  }
}

const tich = (s: number[]) => s.reduce((a, b) => a * b, 1);
const thoiGian = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export interface ThongKe {
  /** giây xử lý */
  xuLy: number;
  /** giây âm thanh sinh ra */
  amThanh: number;
  soKhung: number;
}

export class MayDocVieNeu {
  cfg!: CauHinh;
  private tok!: TokenizerBpe;
  private textEmb!: Float32Array;
  private audioEmb!: Float32Array;
  private xvecW!: Float32Array;
  private xvecB!: Float32Array;
  private lnW!: Float32Array;
  private lnB!: Float32Array;
  private lnEps = 1e-5;
  private pre!: Phien;
  private dec!: Phien;
  private ac!: Phien;
  private codec!: Phien;
  private dacTa!: DacTaDongCache;
  private H = 768;
  private nvq = 16;
  private L = 12;
  private Lloc = 1;
  private nHloc = 8;
  private hdLoc = 96;
  private Va = 1024;
  private Vt = 419;
  g2p!: SeaG2p;
  thongKe: ThongKe = { xuLy: 0, amThanh: 0, soKhung: 0 };
  /** nhân bản giọng (nạp khi cần) */
  private spk: Phien | null = null;
  private enc: Phien | null = null;
  private khuNhieu: Phien | null = null;

  private constructor(
    private ort: Ort,
    public layTep: LayTep,
    private ep: string[],
    private ngauNhien: () => number,
  ) {}

  static async tao(opt: {
    ort: Ort;
    layTep: LayTep;
    g2p: SeaG2p;
    doChinhXac: DoChinhXac;
    ep?: string[];
    ngauNhien?: () => number;
  }): Promise<MayDocVieNeu> {
    const m = new MayDocVieNeu(opt.ort, opt.layTep, opt.ep ?? ['wasm'], opt.ngauNhien ?? Math.random);
    m.g2p = opt.g2p;
    await m.nap(opt.doChinhXac);
    return m;
  }

  private async phien(moHinh: Uint8Array, ngoai?: { path: string; data: Uint8Array }[], ep = this.ep): Promise<Phien> {
    return this.ort.InferenceSession.create(moHinh, {
      executionProviders: ep,
      graphOptimizationLevel: 'all',
      externalData: ngoai,
    } as OrtNs.InferenceSession.SessionOptions);
  }

  private async nap(dcx: DoChinhXac) {
    const th = dcx === 'int8' ? 'onnx_int8' : 'onnx_update';
    const V = KHO_VIENEU;
    const doc = (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b));
    const [cfgB, tokB, npzB, acB, metaB] = await Promise.all([
      this.layTep(V, `${th}/config.json`),
      this.layTep(V, `${th}/tokenizer.json`),
      this.layTep(V, `${th}/vieneu_v3_heads.npz`),
      this.layTep(V, `${th}/vieneu_acoustic_cached.onnx`),
      this.layTep(KHO_MOSS, 'codec_browser_onnx_meta.json'),
    ]);
    const c = (this.cfg = doc(cfgB) as CauHinh);
    this.nvq = c.n_vq;
    this.H = c.hidden_size;
    this.L = c.num_hidden_layers;
    this.Lloc = c.local_num_hidden_layers ?? 1;
    this.nHloc = c.local_num_attention_heads ?? 8;
    this.hdLoc = this.H / this.nHloc;
    this.tok = new TokenizerBpe(doc(tokB));
    this.dacTa = doc(metaB).streaming_decode as DacTaDongCache;
    const z = await docNpz(npzB);
    this.textEmb = z.text_emb.duLieu as Float32Array;
    this.audioEmb = z.audio_emb.duLieu as Float32Array;
    this.Vt = z.text_emb.hinh[0];
    this.Va = z.audio_emb.hinh[1];
    this.xvecW = z.xvec_w.duLieu as Float32Array;
    this.xvecB = z.xvec_b.duLieu as Float32Array;
    this.lnW = z.xvec_ln_w.duLieu as Float32Array;
    this.lnB = z.xvec_ln_b.duLieu as Float32Array;
    this.lnEps = Number((z.xvec_ln_eps.duLieu as Float32Array)[0]);
    this.ac = await this.phien(acB, undefined, ['wasm']);
    {
      const [preB, decB, dataB] = await Promise.all([
        this.layTep(V, `${th}/vieneu_prefill.onnx`),
        this.layTep(V, `${th}/vieneu_decode_step.onnx`),
        this.layTep(V, `${th}/vieneu_backbone_shared.data`),
      ]);
      const ngoai = [{ path: 'vieneu_backbone_shared.data', data: dataB }];
      this.pre = await this.phien(preB, ngoai);
      this.dec = await this.phien(decB, ngoai);
    }
    {
      const [cdB, cdData] = await Promise.all([
        this.layTep(KHO_MOSS, 'moss_audio_tokenizer_decode_step.onnx'),
        this.layTep(KHO_MOSS, 'moss_audio_tokenizer_decode_shared.data'),
      ]);
      this.codec = await this.phien(cdB, [{ path: 'moss_audio_tokenizer_decode_shared.data', data: cdData }], ['wasm']);
    }
  }

  // ── nhúng / neo giọng / prompt ─────────────────────────────────────────────
  /** x-vector 192 → neo (H,) : Linear + LayerNorm */
  neoGiong(emb: ArrayLike<number>): Float32Array {
    const H = this.H;
    const d = emb.length;
    const v = new Float64Array(H);
    for (let h = 0; h < H; h++) {
      let s = this.xvecB[h];
      const o = h * d;
      for (let k = 0; k < d; k++) s += this.xvecW[o + k] * emb[k];
      v[h] = s;
    }
    let tb = 0;
    for (let h = 0; h < H; h++) tb += v[h];
    tb /= H;
    let ps = 0;
    for (let h = 0; h < H; h++) ps += (v[h] - tb) ** 2;
    ps /= H;
    const mau = Math.sqrt(ps + this.lnEps);
    const ra = new Float32Array(H);
    for (let h = 0; h < H; h++) ra[h] = ((v[h] - tb) / mau) * this.lnW[h] + this.lnB[h];
    return ra;
  }

  /** hàng (T, n_vq+1) → nhúng (T, H) */
  private nhungHang(hang: Int32Array, T: number, neo: Float32Array | null, ra = new Float32Array(T * this.H)): Float32Array {
    const { H, nvq, Va } = this;
    const pad = this.cfg.audio_pad_token_id;
    for (let t = 0; t < T; t++) {
      const o = t * H;
      const tt = hang[t * (nvq + 1)] * H;
      for (let h = 0; h < H; h++) ra[o + h] = this.textEmb[tt + h];
      for (let ch = 0; ch < nvq; ch++) {
        const id = hang[t * (nvq + 1) + ch + 1];
        if (id === pad) continue;
        const a = (ch * Va + id) * H;
        for (let h = 0; h < H; h++) ra[o + h] += this.audioEmb[a + h];
      }
      if (neo) for (let h = 0; h < H; h++) ra[o + h] += neo[h];
    }
    return ra;
  }

  maPhienAm(phienAm: string): number[] {
    return this.tok.encode(phienAm);
  }

  private dungHang(phienAm: string, codes: ArrayLike<number> | null): { hang: Int32Array; T: number } {
    const { nvq } = this;
    const c = this.cfg;
    const ids = [c.default_style_token_id ?? 16, c.text_prompt_start_token_id, ...this.tok.encode(phienAm), c.text_prompt_end_token_id];
    const Tr = codes ? codes.length / nvq : 0;
    const T = ids.length + Tr;
    const hang = new Int32Array(T * (nvq + 1)).fill(c.audio_pad_token_id);
    ids.forEach((id, t) => (hang[t * (nvq + 1)] = id));
    for (let t = 0; t < Tr; t++) {
      const r = (ids.length + t) * (nvq + 1);
      hang[r] = c.audio_ref_slot_token_id;
      for (let ch = 0; ch < nvq; ch++) hang[r + 1 + ch] = codes![t * nvq + ch];
    }
    return { hang, T };
  }

  // ── lấy mẫu ────────────────────────────────────────────────────────────────
  private layMau(logits: Float32Array, lm: TuyChonLayMau, lap: CuaSoLap | null): number {
    if (lap && Math.abs(lm.phatLap - 1) > 1e-9 && lap.dem.size) {
      for (const i of lap.dem.keys()) {
        const v = logits[i];
        logits[i] = v < 0 ? v * lm.phatLap : v / lm.phatLap;
      }
    }
    const V = logits.length;
    if (!(lm.temperature > 0)) {
      let tot = 0;
      for (let i = 1; i < V; i++) if (logits[i] > logits[tot]) tot = i;
      return tot;
    }
    const k = lm.topK > 0 && lm.topK < V ? lm.topK : V;
    // giữ k ứng viên lớn nhất, xếp giảm dần
    const ung: number[] = [];
    for (let i = 0; i < V; i++) {
      const v = logits[i];
      if (ung.length < k) {
        let j = ung.length;
        ung.push(i);
        while (j > 0 && logits[ung[j - 1]] < v) {
          ung[j] = ung[j - 1];
          j--;
        }
        ung[j] = i;
      } else if (v > logits[ung[k - 1]]) {
        let j = k - 1;
        while (j > 0 && logits[ung[j - 1]] < v) {
          ung[j] = ung[j - 1];
          j--;
        }
        ung[j] = i;
      }
    }
    const t = lm.temperature;
    const max = logits[ung[0]] / t;
    const p = ung.map((i) => Math.exp(logits[i] / t - max));
    let tong = p.reduce((a, b) => a + b, 0);
    for (let i = 0; i < p.length; i++) p[i] /= tong;
    if (lm.topP && lm.topP < 1) {
      let tich = 0;
      for (let i = 0; i < p.length; i++) {
        const giu = tich < lm.topP;
        tich += p[i];
        if (!giu) p[i] = 0;
      }
      tong = p.reduce((a, b) => a + b, 0);
      for (let i = 0; i < p.length; i++) p[i] /= tong;
    }
    let r = this.ngauNhien();
    for (let i = 0; i < p.length; i++) {
      r -= p[i];
      if (r <= 0) return ung[i];
    }
    for (let i = p.length - 1; i >= 0; i--) if (p[i] > 0) return ung[i];
    return ung[0];
  }

  /** vec (H) · bảng (V, H)ᵀ → logits (V) */
  private nhanBang(vec: Float32Array, voff: number, bang: Float32Array, boff: number, V: number, ra: Float32Array) {
    const H = this.H;
    for (let v = 0; v < V; v++) {
      let s = 0;
      const o = boff + v * H;
      for (let h = 0; h < H; h++) s += vec[voff + h] * bang[o + h];
      ra[v] = s;
    }
  }

  private T(kieu: 'float32' | 'int64' | 'int32', du: Float32Array | BigInt64Array | Int32Array, hinh: number[]): Tensor {
    return new this.ort.Tensor(kieu, du as never, hinh);
  }

  // ── 1 khung âm học: 16 bước đầu âm có KV cache ─────────────────────────────
  private async khungAmHoc(h: Float32Array, lm: TuyChonLayMau, lap: CuaSoLap[] | null): Promise<{ codes: number[]; eos: boolean }> {
    const { H, nvq, Va } = this;
    const tok = new Float32Array(2 * H);
    tok.set(h, 0);
    tok.set(this.textEmb.subarray(this.cfg.speech_generation_start_token_id * H, (this.cfg.speech_generation_start_token_id + 1) * H), H);
    const rong = this.T('float32', new Float32Array(0), [1, this.nHloc, 0, this.hdLoc]);
    let feed: Record<string, Tensor> = {
      token_emb: this.T('float32', tok, [1, 2, H]),
      position_ids: this.T('int64', BigInt64Array.from([0n, 1n]), [1, 2]),
    };
    for (let i = 0; i < this.Lloc; i++) {
      feed[`past_k_${i}`] = rong;
      feed[`past_v_${i}`] = rong;
    }
    let out = await this.ac.run(feed);
    let an = out.hidden.data as Float32Array;
    const slot0 = an.slice(0, H);
    const logits = new Float32Array(Va);
    const lay = (ch: number, vec: Float32Array, off: number) => {
      this.nhanBang(vec, off, this.audioEmb, ch * Va * H, Va, logits);
      const ma = this.layMau(logits, lm, lap ? lap[ch] : null);
      lap?.[ch].them(ma);
      return ma;
    };
    const codes = [lay(0, an, H)];
    for (let ch = 1; ch < nvq; ch++) {
      const e = this.audioEmb.slice(((ch - 1) * Va + codes[ch - 1]) * H, ((ch - 1) * Va + codes[ch - 1] + 1) * H);
      const f: Record<string, Tensor> = {
        token_emb: this.T('float32', e, [1, 1, H]),
        position_ids: this.T('int64', BigInt64Array.from([BigInt(ch + 1)]), [1, 1]),
      };
      for (let i = 0; i < this.Lloc; i++) {
        f[`past_k_${i}`] = out[`present_k_${i}`];
        f[`past_v_${i}`] = out[`present_v_${i}`];
      }
      feed = f;
      out = await this.ac.run(feed);
      an = out.hidden.data as Float32Array;
      codes.push(lay(ch, an, 0));
    }
    const tl = new Float32Array(this.Vt);
    this.nhanBang(slot0, 0, this.textEmb, 0, this.Vt, tl);
    let tot = 0;
    for (let i = 1; i < this.Vt; i++) if (tl[i] > tl[tot]) tot = i;
    return { codes, eos: tot === this.cfg.speech_generation_end_token_id };
  }

  /** sinh mã cho 1 đoạn phiên âm (1 lượt) */
  async sinhKhung(phienAm: string, giong: GiongVieNeu, lm: TuyChonLayMau, khungToiDa: number, khiKhung?: (n: number) => void): Promise<Int32Array[]> {
    const { H, L, nvq } = this;
    const neo = this.neoGiong(giong.emb);
    const { hang, T } = this.dungHang(phienAm, giong.codes);
    const nhung = this.nhungHang(hang, T, neo);
    const pre = await this.pre.run({ inputs_embeds: this.T('float32', nhung, [1, T, H]) });
    let pk: Tensor[] = [];
    let pv: Tensor[] = [];
    for (let i = 0; i < L; i++) {
      pk.push(pre[`present_k_${i}`]);
      pv.push(pre[`present_v_${i}`]);
    }
    let h = (pre.hidden.data as Float32Array).slice((T - 1) * H, T * H);
    const lap = Math.abs(lm.phatLap - 1) > 1e-9 ? Array.from({ length: nvq }, () => new CuaSoLap(lm.cuaSoLap)) : null;
    const khung: Int32Array[] = [];
    const slot = new Int32Array(nvq + 1);
    const se = new Float32Array(H);
    for (let t = 0; t < khungToiDa; t++) {
      const { codes, eos } = await this.khungAmHoc(h, lm, lap);
      khung.push(Int32Array.from(codes));
      khiKhung?.(khung.length);
      if (eos) break;
      slot[0] = this.cfg.speech_generation_start_token_id;
      for (let ch = 0; ch < nvq; ch++) slot[ch + 1] = codes[ch];
      this.nhungHang(slot, 1, neo, se);
      const feed: Record<string, Tensor> = {
        inputs_embeds: this.T('float32', se.slice(), [1, 1, H]),
        position_ids: this.T('int64', BigInt64Array.from([BigInt(T + t)]), [1, 1]),
      };
      for (let i = 0; i < L; i++) {
        feed[`past_k_${i}`] = pk[i];
        feed[`past_v_${i}`] = pv[i];
      }
      const out = await this.dec.run(feed);
      h = (out.hidden.data as Float32Array).slice(0, H);
      pk = [];
      pv = [];
      for (let i = 0; i < L; i++) {
        pk.push(out[`present_k_${i}`]);
        pv.push(out[`present_v_${i}`]);
      }
    }
    return khung;
  }

  // ── giải mã MOSS theo cửa sổ 25 khung (bit-exact với decode_full) ──────────
  private trangThaiMoi(): Record<string, Tensor> {
    const st: Record<string, Tensor> = {};
    for (const t of this.dacTa.transformer_offsets) st[t.input_name] = this.T('int32', new Int32Array(tich(t.shape)), t.shape);
    for (const a of this.dacTa.attention_caches) {
      st[a.offset_input_name] = this.T('int32', new Int32Array(tich(a.offset_shape)), a.offset_shape);
      st[a.cached_keys_input_name] = this.T('float32', new Float32Array(tich(a.cache_shape)), a.cache_shape);
      st[a.cached_values_input_name] = this.T('float32', new Float32Array(tich(a.cache_shape)), a.cache_shape);
      st[a.cached_positions_input_name] = this.T('int32', new Int32Array(tich(a.positions_shape)).fill(-1), a.positions_shape);
    }
    return st;
  }

  async giaiMa(khung: Int32Array[]): Promise<Float32Array> {
    const nvq = this.nvq;
    const st = this.trangThaiMoi();
    const phan: Float32Array[] = [];
    for (let i = 0; i < khung.length; i += 25) {
      const nhom = khung.slice(i, i + 25);
      const ma = new Int32Array(nhom.length * nvq);
      nhom.forEach((k, j) => ma.set(k, j * nvq));
      const feed: Record<string, Tensor> = {
        audio_codes: this.T('int32', ma, [1, nhom.length, nvq]),
        audio_code_lengths: this.T('int32', Int32Array.from([nhom.length]), [1]),
        ...st,
      };
      const out = await this.codec.run(feed);
      for (const t of this.dacTa.transformer_offsets) st[t.input_name] = out[t.output_name];
      for (const a of this.dacTa.attention_caches) {
        st[a.offset_input_name] = out[a.offset_output_name];
        st[a.cached_keys_input_name] = out[a.cached_keys_output_name];
        st[a.cached_values_input_name] = out[a.cached_values_output_name];
        st[a.cached_positions_input_name] = out[a.cached_positions_output_name];
      }
      const am = out.audio;
      const [, kenh, dai] = am.dims;
      const d = am.data as Float32Array;
      const n = Math.min(dai, Number((out.audio_lengths.data as Int32Array)[0]));
      const mono = new Float32Array(n);
      for (let k = 0; k < kenh; k++) for (let s = 0; s < n; s++) mono[s] += d[k * dai + s] / kenh;
      phan.push(mono);
    }
    return noi(phan);
  }

  /** đọc 1 đoạn phiên âm, có canh "nói thêm" như engine Python */
  async docPhienAm(phienAm: string, giong: GiongVieNeu, lm: TuyChonLayMau = LAY_MAU_MAC_DINH, khiKhung?: (n: number, tran: number) => void): Promise<Float32Array> {
    const t0 = thoiGian();
    const tran = Math.min(lm.khungToiDa, tranKhung(phienAm));
    let khung = await this.sinhKhung(phienAm, giong, lm, tran, (n) => khiKhung?.(n, tran));
    if (!khung.length) return new Float32Array(0);
    let wav = await this.giaiMa(khung);
    let tot: KetQuaCanh = nghiNoiThem(wav, TAN_SO, phienAm, tran, khung.length);
    for (let lan = 0; tot[0] && lan < lm.thuLai; lan++) {
      const k2 = await this.sinhKhung(phienAm, giong, lm, tran);
      if (!k2.length) continue;
      const w2 = await this.giaiMa(k2);
      const c = nghiNoiThem(w2, TAN_SO, phienAm, tran, k2.length);
      if (nenThay(c, tot)) {
        khung = k2;
        wav = w2;
        tot = c;
      }
    }
    this.thongKe.xuLy += (thoiGian() - t0) / 1000;
    this.thongKe.amThanh += wav.length / TAN_SO;
    this.thongKe.soKhung += khung.length;
    return wav;
  }

  /** infer(): chữ thô → chia đoạn (max_chars 256) → phiên âm → đọc từng đoạn → ghép theo loại ngắt */
  async doc(
    chu: string,
    giong: GiongVieNeu,
    lm: TuyChonLayMau = LAY_MAU_MAC_DINH,
    khiTienDo?: (doan: number, tongDoan: number, khung: number, tran: number) => void,
  ): Promise<Float32Array> {
    const { doan, ngat } = chiaDoanV3(chu, this.g2p);
    const ds: Float32Array[] = [];
    for (let i = 0; i < doan.length; i++) {
      const ph = phienAmDoan(doan[i], this.g2p);
      ds.push(await this.docPhienAm(ph, giong, lm, (n, tran) => khiTienDo?.(i, doan.length, n, tran)));
    }
    return ghepDoanAm(ds, TAN_SO, ngat.map((n) => NGHI_NGAT[n]));
  }

  // ── nhân bản giọng ─────────────────────────────────────────────────────────
  async napNhanBan(coKhuNhieu: boolean): Promise<void> {
    if (!this.spk) this.spk = await this.phien(await this.layTep(KHO_VIENEU, 'speaker_encoder.onnx'), undefined, ['wasm']);
    if (!this.enc) {
      const [a, b] = await Promise.all([this.layTep(KHO_MOSS, 'moss_audio_tokenizer_encode.onnx'), this.layTep(KHO_MOSS, 'moss_audio_tokenizer_encode.data')]);
      this.enc = await this.phien(a, [{ path: 'moss_audio_tokenizer_encode.data', data: b }], ['wasm']);
    }
    if (coKhuNhieu && !this.khuNhieu) this.khuNhieu = await this.phien(await this.layTep(KHO_VIENEU, 'denoiser.onnx'), undefined, ['wasm']);
  }

  /** resemble-enhance (chỉ khử nhiễu) → float32 mono 44,1 kHz */
  async khuNhieuAm(wav: Float32Array, tanSo: number): Promise<Float32Array> {
    if (!this.khuNhieu) throw new Error('Chưa nạp bộ khử nhiễu');
    const x = layMauLai(wav, tanSo, 44100);
    const dai = x.length;
    let max = 1e-7;
    for (const v of x) max = Math.max(max, Math.abs(v));
    const w = new Float32Array(dai + 441);
    for (let i = 0; i < dai; i++) w[i] = x[i] / max;
    let m2 = 0;
    for (const v of w) m2 = Math.max(m2, Math.abs(v));
    for (let i = 0; i < w.length; i++) w[i] /= m2 + 1e-7;
    const { mag, cos, sin, t } = stftKhuNhieu(w);
    const F = 841;
    const out = await this.khuNhieu.run({
      mag: this.T('float32', mag, [1, F, t]),
      cos: this.T('float32', cos, [1, F, t]),
      sin: this.T('float32', sin, [1, F, t]),
    });
    const sm = out.sep_mag.data as Float32Array;
    const sc = out.sep_cos.data as Float32Array;
    const ss = out.sep_sin.data as Float32Array;
    const re = new Float32Array(F * t);
    const im = new Float32Array(F * t);
    for (let i = 0; i < re.length; i++) {
      re[i] = sm[i] * sc[i];
      im[i] = sm[i] * ss[i];
    }
    const y = istftKhuNhieu(re, im, t, w.length);
    const ra = new Float32Array(dai);
    for (let i = 0; i < dai; i++) ra[i] = y[i] * max;
    return ra;
  }

  async xVector(wav: Float32Array, tanSo: number): Promise<Float32Array> {
    if (!this.spk) throw new Error('Chưa nạp bộ mã hoá giọng');
    const cap = Math.floor(tanSo * 30);
    const x16 = layMauLai(wav.length > cap ? wav.subarray(0, cap) : wav, tanSo, 16000);
    const { duLieu, soKhung } = fbankKaldi(x16);
    const out = await this.spk.run({ input: this.T('float32', duLieu, [1, soKhung, 80]) });
    return Float32Array.from(out.output.data as Float32Array);
  }

  async maHoaGiongMau(wav: Float32Array, tanSo: number): Promise<Int32Array> {
    if (!this.enc) throw new Error('Chưa nạp bộ mã hoá MOSS');
    let x = layMauLai(wav, tanSo, TAN_SO);
    if (x.length % MAU_MOI_KHUNG) {
      const y = new Float32Array(x.length + MAU_MOI_KHUNG - (x.length % MAU_MOI_KHUNG));
      y.set(x);
      x = y;
    }
    const n = x.length / MAU_MOI_KHUNG;
    const st = new Float32Array(2 * x.length);
    st.set(x, 0);
    st.set(x, x.length);
    const out = await this.enc.run({
      waveform: this.T('float32', st, [1, 2, x.length]),
      input_lengths: this.T('int32', Int32Array.from([x.length]), [1]),
    });
    const ma = out.audio_codes;
    const d = ma.data as Int32Array | BigInt64Array;
    const T = Math.min(n, ma.dims[1]);
    const ra = new Int32Array(T * this.nvq);
    for (let i = 0; i < ra.length; i++) ra[i] = Number(d[i]);
    return ra;
  }

  /** prepare_reference: cắt lặng → tối đa 8 giây → (khử nhiễu) → x-vector + mã giọng mẫu */
  async nhanBan(wav: Float32Array, tanSo: number, coKhuNhieu = true): Promise<{ emb: Float32Array; codes: Int32Array; giay: number }> {
    await this.napNhanBan(coKhuNhieu);
    let x = catLangHaiDau(wav, 30);
    if (x.length > 8 * tanSo) x = x.slice(0, 8 * tanSo);
    const giay = x.length / tanSo;
    let sr = tanSo;
    if (coKhuNhieu) {
      x = await this.khuNhieuAm(x, sr);
      sr = 44100;
    }
    const emb = await this.xVector(x, sr);
    const codes = await this.maHoaGiongMau(x, sr);
    return { emb, codes, giay };
  }

  async giaiPhong(): Promise<void> {
    for (const p of [this.pre, this.dec, this.ac, this.codec, this.spk, this.enc, this.khuNhieu]) await p?.release().catch(() => {});
  }
}

/** bỏ khung đuôi do encoder đệm (codebook-0 = 455) khỏi mã giọng mẫu cũ */
export function boKhungDem(codes: Int32Array, nvq = 16): Int32Array {
  const T = codes.length / nvq;
  if (T > 1 && codes[(T - 1) * nvq] === MA_DEM_ENCODER) return codes.slice(0, (T - 1) * nvq);
  return codes;
}

export function noi(ds: Float32Array[]): Float32Array {
  let n = 0;
  for (const p of ds) n += p.length;
  const ra = new Float32Array(n);
  let vt = 0;
  for (const p of ds) {
    ra.set(p, vt);
    vt += p.length;
  }
  return ra;
}
