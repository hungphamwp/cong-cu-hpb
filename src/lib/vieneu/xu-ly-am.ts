// Xử lý âm thanh cho bước nhân bản giọng của VieNeu (thay cho soxr, kaldi-native-fbank, numpy.fft bên Python):
// lấy mẫu lại (sinc cửa sổ Kaiser), đặc trưng fbank kiểu Kaldi 80 dải mel, STFT/iSTFT cho bộ khử nhiễu,
// cắt lặng hai đầu kiểu librosa.effects.trim. Thuần số học, chạy được trong Worker và Node.

// ─── FFT ─────────────────────────────────────────────────────────────────────
/** FFT phức tại chỗ, n là luỹ thừa của 2 */
export function fft(re: Float64Array, im: Float64Array, nguoc = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const goc = ((nguoc ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(goc);
    const wi = Math.sin(goc);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** DFT độ dài bất kỳ bằng thuật toán Bluestein (dùng cho n_fft 1680 của bộ khử nhiễu) */
export class DftBatKy {
  private m: number;
  private wr: Float64Array;
  private wi: Float64Array;
  private br: Float64Array;
  private bi: Float64Array;
  constructor(public n: number) {
    let m = 1;
    while (m < 2 * n - 1) m <<= 1;
    this.m = m;
    this.wr = new Float64Array(n);
    this.wi = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const g = (Math.PI * ((k * k) % (2 * n))) / n;
      this.wr[k] = Math.cos(g);
      this.wi[k] = -Math.sin(g);
    }
    this.br = new Float64Array(m);
    this.bi = new Float64Array(m);
    for (let k = 0; k < n; k++) {
      this.br[k] = this.wr[k];
      this.bi[k] = -this.wi[k];
      if (k) {
        this.br[m - k] = this.wr[k];
        this.bi[m - k] = -this.wi[k];
      }
    }
    fft(this.br, this.bi);
  }
  /** biến đổi thuận (nguoc = false) hoặc nghịch chưa chia n */
  chay(xr: Float64Array, xi: Float64Array, nguoc = false): [Float64Array, Float64Array] {
    const { n, m } = this;
    const ar = new Float64Array(m);
    const ai = new Float64Array(m);
    const s = nguoc ? -1 : 1;
    for (let k = 0; k < n; k++) {
      const wr = this.wr[k];
      const wi = s * this.wi[k];
      ar[k] = xr[k] * wr - xi[k] * wi;
      ai[k] = xr[k] * wi + xi[k] * wr;
    }
    fft(ar, ai);
    const bi = this.bi;
    for (let k = 0; k < m; k++) {
      const r = ar[k] * this.br[k] - ai[k] * s * bi[k];
      const i = ar[k] * s * bi[k] + ai[k] * this.br[k];
      ar[k] = r;
      ai[k] = i;
    }
    fft(ar, ai, true);
    const yr = new Float64Array(n);
    const yi = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const r = ar[k] / m;
      const i = ai[k] / m;
      const wr = this.wr[k];
      const wi = s * this.wi[k];
      yr[k] = r * wr - i * wi;
      yi[k] = r * wi + i * wr;
    }
    return [yr, yi];
  }
}

// ─── lấy mẫu lại ─────────────────────────────────────────────────────────────
function besselI0(x: number): number {
  let s = 1;
  let t = 1;
  for (let k = 1; k < 50; k++) {
    t *= (x / (2 * k)) * (x / (2 * k));
    s += t;
    if (t < 1e-12 * s) break;
  }
  return s;
}

/** Lấy mẫu lại chất lượng cao (sinc cửa sổ Kaiser β 9, 32 điểm cắt 0 mỗi bên) */
export function layMauLai(x: Float32Array, tu: number, den: number): Float32Array {
  if (tu === den) return Float32Array.from(x);
  const tiLe = den / tu;
  const n = Math.ceil(x.length * tiLe);
  const y = new Float32Array(n);
  const cat = Math.min(1, tiLe) * 0.97;
  const nua = 32 / cat;
  const beta = 9;
  const i0b = besselI0(beta);
  for (let j = 0; j < n; j++) {
    const t = j / tiLe;
    const a = Math.ceil(t - nua);
    const b = Math.floor(t + nua);
    let s = 0;
    for (let k = Math.max(0, a); k <= Math.min(x.length - 1, b); k++) {
      const d = t - k;
      const u = d / nua;
      if (u <= -1 || u >= 1) continue;
      const w = besselI0(beta * Math.sqrt(1 - u * u)) / i0b;
      const z = Math.PI * d * cat;
      s += x[k] * w * cat * (z === 0 ? 1 : Math.sin(z) / z);
    }
    y[j] = s;
  }
  return y;
}

// ─── fbank kiểu Kaldi ────────────────────────────────────────────────────────
const melScale = (f: number) => 1127 * Math.log(1 + f / 700);

/** Fbank 80 dải mel kiểu Kaldi (16 kHz, cửa sổ povey 25 ms, bước 10 ms, snip_edges, tiền nhấn 0,97), trừ trung bình theo chiều đặc trưng */
export function fbankKaldi(wav: Float32Array, tanSo = 16000, soMel = 80): { duLieu: Float32Array; soKhung: number } {
  const dai = Math.round((tanSo * 25) / 1000);
  const buoc = Math.round((tanSo * 10) / 1000);
  let nfft = 1;
  while (nfft < dai) nfft <<= 1;
  const soKhung = wav.length < dai ? 0 : 1 + Math.floor((wav.length - dai) / buoc);
  if (!soKhung) throw new Error('Đoạn âm thanh quá ngắn');
  const cuaSo = new Float64Array(dai);
  for (let i = 0; i < dai; i++) cuaSo[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (dai - 1)), 0.85);
  const soBin = nfft / 2;
  const rongBin = tanSo / nfft;
  const melThap = melScale(20);
  const melCao = melScale(tanSo / 2);
  const delta = (melCao - melThap) / (soMel + 1);
  const trongSo: { dau: number; w: Float64Array }[] = [];
  for (let m = 0; m < soMel; m++) {
    const trai = melThap + m * delta;
    const giua = melThap + (m + 1) * delta;
    const phai = melThap + (m + 2) * delta;
    const w = new Float64Array(soBin);
    let dau = -1;
    let cuoi = -1;
    for (let i = 0; i < soBin; i++) {
      const mel = melScale(rongBin * i);
      if (mel > trai && mel < phai) {
        w[i] = mel <= giua ? (mel - trai) / (giua - trai) : (phai - mel) / (phai - giua);
        if (dau < 0) dau = i;
        cuoi = i;
      }
    }
    trongSo.push({ dau, w: w.subarray(Math.max(0, dau), cuoi + 1) });
  }
  const ra = new Float32Array(soKhung * soMel);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  const eps = 1.1920928955078125e-7;
  for (let f = 0; f < soKhung; f++) {
    re.fill(0);
    im.fill(0);
    let tb = 0;
    for (let i = 0; i < dai; i++) tb += wav[f * buoc + i];
    tb /= dai;
    for (let i = 0; i < dai; i++) re[i] = wav[f * buoc + i] - tb;
    for (let i = dai - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1];
    re[0] -= 0.97 * re[0];
    for (let i = 0; i < dai; i++) re[i] *= cuaSo[i];
    fft(re, im);
    for (let m = 0; m < soMel; m++) {
      const { dau, w } = trongSo[m];
      let e = 0;
      for (let i = 0; i < w.length; i++) {
        const k = dau + i;
        e += w[i] * (re[k] * re[k] + im[k] * im[k]);
      }
      ra[f * soMel + m] = Math.log(Math.max(e, eps));
    }
  }
  for (let m = 0; m < soMel; m++) {
    let tb = 0;
    for (let f = 0; f < soKhung; f++) tb += ra[f * soMel + m];
    tb /= soKhung;
    for (let f = 0; f < soKhung; f++) ra[f * soMel + m] -= tb;
  }
  return { duLieu: ra, soKhung };
}

// ─── STFT/iSTFT của bộ khử nhiễu (n_fft 1680, bước 420, cửa sổ Hann tuần hoàn) ─
export const N_FFT_KN = 1680;
export const BUOC_KN = 420;

/** torch.stft(center=True, đệm phản chiếu), bỏ khung cuối → (độ lớn, cos, sin) dạng (841, t) */
export function stftKhuNhieu(x: Float32Array): { mag: Float32Array; cos: Float32Array; sin: Float32Array; t: number } {
  const N = N_FFT_KN;
  const pad = N / 2;
  const L = x.length + 2 * pad;
  const xp = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    let k = i - pad;
    if (k < 0) k = -k;
    if (k >= x.length) k = 2 * (x.length - 1) - k;
    xp[i] = x[k];
  }
  const n = 1 + Math.floor((L - N) / BUOC_KN);
  const t = n - 1;
  const F = N / 2 + 1;
  const dft = new DftBatKy(N);
  const cuaSo = new Float64Array(N);
  for (let i = 0; i < N; i++) cuaSo[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const mag = new Float32Array(F * t);
  const cos = new Float32Array(F * t);
  const sin = new Float32Array(F * t);
  const xr = new Float64Array(N);
  const xi = new Float64Array(N);
  for (let j = 0; j < t; j++) {
    for (let i = 0; i < N; i++) xr[i] = xp[j * BUOC_KN + i] * cuaSo[i];
    xi.fill(0);
    const [yr, yi] = dft.chay(xr, xi);
    for (let f = 0; f < F; f++) {
      const m = Math.hypot(yr[f], yi[f]);
      const phi = Math.atan2(yi[f], yr[f]);
      mag[f * t + j] = m;
      cos[f * t + j] = Math.cos(phi);
      sin[f * t + j] = Math.sin(phi);
    }
  }
  return { mag, cos, sin, t };
}

/** Nghịch đảo: lặp khung cuối, chồng cửa sổ chia tổng bình phương cửa sổ, bỏ đệm giữa */
export function istftKhuNhieu(re: Float32Array, im: Float32Array, t0: number, daiRa: number): Float32Array {
  const N = N_FFT_KN;
  const F = N / 2 + 1;
  const T = t0 + 1;
  const dft = new DftBatKy(N);
  const cuaSo = new Float64Array(N);
  for (let i = 0; i < N; i++) cuaSo[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const dai = N + BUOC_KN * (T - 1);
  const ra = new Float64Array(dai);
  const tong = new Float64Array(dai);
  const xr = new Float64Array(N);
  const xi = new Float64Array(N);
  for (let j = 0; j < T; j++) {
    const jj = Math.min(j, t0 - 1);
    for (let f = 0; f < F; f++) {
      xr[f] = re[f * t0 + jj];
      xi[f] = im[f * t0 + jj];
    }
    // phổ đối xứng Hermite cho irfft (bỏ phần ảo của bin 0 và bin Nyquist như numpy)
    xi[0] = 0;
    xi[F - 1] = 0;
    for (let f = 1; f < F - 1; f++) {
      xr[N - f] = xr[f];
      xi[N - f] = -xi[f];
    }
    const [yr] = dft.chay(xr, xi, true);
    const s = j * BUOC_KN;
    for (let i = 0; i < N; i++) {
      ra[s + i] += (yr[i] / N) * cuaSo[i];
      tong[s + i] += cuaSo[i] * cuaSo[i];
    }
  }
  const pad = N / 2;
  const y = new Float32Array(daiRa);
  for (let i = 0; i < daiRa; i++) {
    const k = i + pad;
    if (k < dai - pad) y[i] = ra[k] / Math.max(tong[k], 1e-11);
  }
  return y;
}

// ─── cắt lặng hai đầu (librosa.effects.trim, top_db 30) ─────────────────────
export function catLangHaiDau(wav: Float32Array, topDb = 30): Float32Array {
  const dai = 2048;
  const buoc = 512;
  // librosa đệm 0 hai đầu (center=True, pad_mode constant) khi tính RMS từng khung
  const n = 1 + Math.floor(wav.length / buoc);
  const rms = new Float64Array(n);
  let max = 0;
  for (let f = 0; f < n; f++) {
    const c = f * buoc;
    let s = 0;
    for (let k = Math.max(0, c - dai / 2); k < Math.min(wav.length, c + dai / 2); k++) s += wav[k] * wav[k];
    rms[f] = Math.sqrt(s / dai);
    if (rms[f] > max) max = rms[f];
  }
  if (max <= 0) return wav;
  let dau = -1;
  let cuoi = -1;
  for (let f = 0; f < n; f++) {
    const db = 20 * Math.log10(Math.max(rms[f], 1e-10) / max);
    if (db > -topDb) {
      if (dau < 0) dau = f;
      cuoi = f;
    }
  }
  if (dau < 0) return wav;
  return wav.slice(dau * buoc, Math.min(wav.length, (cuoi + 1) * buoc));
}
