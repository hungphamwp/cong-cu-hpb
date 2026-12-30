// Xử lý âm thanh cho công cụ giọng đọc: lấy mẫu lại (đổi cao độ), cắt khoảng lặng đầu cuối,
// chuẩn hoá độ lớn, fade, xuất WAV/MP3 1 hoặc 2 kênh. Thuần tính toán, chạy được trong Web Worker và Node.

/**
 * Lấy mẫu lại theo hệ số r bằng nội suy sinc có cửa sổ: ra mảng dài len/r.
 * Phát ở tần số cũ thì cao độ nhân r. r > 1 thì lọc thông thấp trước để không bị răng cưa.
 */
export function layMauLai(vao: Float32Array, r: number): Float32Array {
  if (Math.abs(r - 1) < 1e-4) return vao;
  const dai = Math.max(1, Math.round(vao.length / r));
  const ra = new Float32Array(dai);
  const cat = Math.min(1, 1 / r) * 0.95; // tần số cắt so với Nyquist
  const NUA = 12; // số mẫu mỗi phía của nhân lọc (tính theo mẫu ra)
  const rong = Math.ceil(NUA / cat);
  for (let i = 0; i < dai; i++) {
    const tam = i * r;
    const goc = Math.floor(tam);
    let tong = 0;
    let trongSo = 0;
    for (let k = goc - rong + 1; k <= goc + rong; k++) {
      if (k < 0 || k >= vao.length) continue;
      const x = (k - tam) * cat;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const cs = 0.5 + 0.5 * Math.cos((Math.PI * (k - tam)) / rong); // cửa sổ Hann
      const w = sinc * cs;
      tong += vao[k] * w;
      trongSo += w;
    }
    ra[i] = trongSo ? tong / trongSo : 0;
  }
  return ra;
}

export const sangFloat = (pcm: Int16Array): Float32Array => {
  const ra = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) ra[i] = pcm[i] / 32768;
  return ra;
};

export const sangInt16 = (f: Float32Array): Int16Array => {
  const ra = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = f[i];
    ra[i] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
  }
  return ra;
};

/** Cắt khoảng lặng ở đầu và cuối, chừa lại lề ms để không mất âm đầu, âm cuối */
export function catLang(pcm: Int16Array, tanSo: number, leMs = 40): Int16Array {
  const nguong = 400; // khoảng −38 dB
  const khung = Math.round(tanSo * 0.01);
  const to = (vt: number) => {
    let max = 0;
    for (let i = vt; i < Math.min(pcm.length, vt + khung); i++) max = Math.max(max, Math.abs(pcm[i]));
    return max > nguong;
  };
  let dau = 0;
  while (dau < pcm.length && !to(dau)) dau += khung;
  let cuoi = pcm.length;
  while (cuoi > dau && !to(Math.max(0, cuoi - khung))) cuoi -= khung;
  if (cuoi <= dau) return pcm.subarray(0, 0);
  const le = Math.round((tanSo * leMs) / 1000);
  return pcm.slice(Math.max(0, dau - le), Math.min(pcm.length, cuoi + le));
}

export type KieuChuanHoa = 'khong' | 'dinh' | 'lufs';

/** Đỉnh tuyệt đối */
export function dinh(f: Float32Array): number {
  let m = 0;
  for (let i = 0; i < f.length; i++) {
    const v = Math.abs(f[i]);
    if (v > m) m = v;
  }
  return m;
}

/**
 * Độ lớn gần đúng theo LUFS (EBU R128 rút gọn: lọc K-weighting 2 tầng, khối 400 ms chồng 75%,
 * cổng tuyệt đối −70 và cổng tương đối −10). Đủ để đưa giọng về khoảng −16 LUFS.
 */
export function doLon(f: Float32Array, tanSo: number): number {
  // tầng 1: lọc kệ cao +4 dB quanh 1,5 kHz; tầng 2: lọc thông cao 38 Hz. Hệ số tính theo tần số lấy mẫu.
  const biquad = (b0: number, b1: number, b2: number, a1: number, a2: number, x: Float32Array) => {
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
      y[i] = v;
    }
    return y;
  };
  {
    // kệ cao
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan((Math.PI * f0) / tanSo);
    const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    f = biquad((Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0, f);
  }
  {
    const f0 = 38.13547087602444, Q = 0.5003270373238773;
    const K = Math.tan((Math.PI * f0) / tanSo);
    const a0 = 1 + K / Q + K * K;
    f = biquad(1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0, f);
  }
  const khoi = Math.round(tanSo * 0.4);
  const buoc = Math.round(khoi / 4);
  const ds: number[] = [];
  for (let vt = 0; vt + khoi <= f.length; vt += buoc) {
    let t = 0;
    for (let i = vt; i < vt + khoi; i++) t += f[i] * f[i];
    ds.push(t / khoi);
  }
  if (!ds.length) {
    let t = 0;
    for (let i = 0; i < f.length; i++) t += f[i] * f[i];
    ds.push(t / Math.max(1, f.length));
  }
  const lufs = (p: number) => -0.691 + 10 * Math.log10(p || 1e-12);
  let qua = ds.filter((p) => lufs(p) > -70);
  if (!qua.length) return -70;
  const tb = qua.reduce((a, b) => a + b, 0) / qua.length;
  qua = qua.filter((p) => lufs(p) > lufs(tb) - 10);
  return lufs(qua.reduce((a, b) => a + b, 0) / Math.max(1, qua.length));
}

/** Chuẩn hoá độ lớn rồi nhân âm lượng; đỉnh luôn giữ dưới −1 dBFS để không vỡ tiếng */
export function chinhAmLuong(f: Float32Array, tanSo: number, kieu: KieuChuanHoa, amLuong: number): Float32Array {
  const ra = new Float32Array(f);
  const d = dinh(ra);
  if (!d) return ra;
  const tran = Math.pow(10, -1 / 20);
  let heSo = 1;
  if (kieu === 'dinh') heSo = tran / d;
  else if (kieu === 'lufs') heSo = Math.pow(10, (-16 - doLon(ra, tanSo)) / 20);
  heSo *= amLuong;
  // không để vượt trần: nếu vượt thì nén mềm phần đỉnh
  for (let i = 0; i < ra.length; i++) {
    const v = ra[i] * heSo;
    const a = Math.abs(v);
    ra[i] = a <= 0.8 ? v : Math.sign(v) * (0.8 + (tran - 0.8) * Math.tanh((a - 0.8) / (tran - 0.8)));
  }
  return ra;
}

/** Fade vào / ra tuyến tính (sửa trực tiếp) */
export function fade(f: Float32Array, tanSo: number, vaoMs: number, raMs: number): void {
  const v = Math.min(f.length, Math.round((tanSo * vaoMs) / 1000));
  for (let i = 0; i < v; i++) f[i] *= i / v;
  const r = Math.min(f.length, Math.round((tanSo * raMs) / 1000));
  for (let i = 0; i < r; i++) f[f.length - 1 - i] *= i / r;
}

/** Gộp các kênh float thành PCM 16 bit xen kẽ */
function xenKenh(kenh: Float32Array[]): Int16Array {
  if (kenh.length === 1) return sangInt16(kenh[0]);
  const n = kenh[0].length;
  const ra = new Int16Array(n * kenh.length);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < kenh.length; c++) {
      const v = kenh[c][i];
      ra[i * kenh.length + c] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
    }
  return ra;
}

export function taoWav(kenh: Float32Array[], tanSo: number): Blob {
  const pcm = xenKenh(kenh);
  const soKenh = kenh.length;
  const dau = new DataView(new ArrayBuffer(44));
  const chu = (vt: number, s: string) => [...s].forEach((c, i) => dau.setUint8(vt + i, c.charCodeAt(0)));
  chu(0, 'RIFF');
  dau.setUint32(4, 36 + pcm.byteLength, true);
  chu(8, 'WAVE');
  chu(12, 'fmt ');
  dau.setUint32(16, 16, true);
  dau.setUint16(20, 1, true);
  dau.setUint16(22, soKenh, true);
  dau.setUint32(24, tanSo, true);
  dau.setUint32(28, tanSo * 2 * soKenh, true);
  dau.setUint16(32, 2 * soKenh, true);
  dau.setUint16(34, 16, true);
  chu(36, 'data');
  dau.setUint32(40, pcm.byteLength, true);
  return new Blob([dau.buffer, pcm as BlobPart], { type: 'audio/wav' });
}

/** Mã hoá MP3 ngay trên trình duyệt bằng @breezystack/lamejs (thư viện có sẵn của dự án, chỉ nạp khi gọi hàm này) */
export async function taoMp3(
  kenh: Float32Array[],
  tanSo: number,
  kbps: number,
  tienDo?: (phanTram: number) => void,
  nhuong?: () => Promise<void>,
): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  // MP3 ở 22.050 Hz (chuẩn MPEG-2) chỉ lên được 160 kbps; muốn 192, 320 kbps thì lấy mẫu lên 44.100 Hz trước
  if (kbps > 160 && tanSo < 32000) {
    const r = tanSo / 44100;
    kenh = kenh.map((k) => layMauLai(k, r));
    tanSo = 44100;
  }
  const soKenh = kenh.length;
  const may = new Mp3Encoder(soKenh, tanSo, kbps);
  const trai = sangInt16(kenh[0]);
  const phai = soKenh > 1 ? sangInt16(kenh[1]) : null;
  const manh: BlobPart[] = [];
  const KHOI = 1152 * 40;
  for (let i = 0, dem = 0; i < trai.length; i += KHOI, dem++) {
    const ra = phai ? may.encodeBuffer(trai.subarray(i, i + KHOI), phai.subarray(i, i + KHOI)) : may.encodeBuffer(trai.subarray(i, i + KHOI));
    if (ra.length) manh.push(new Uint8Array(ra) as BlobPart);
    if (dem % 6 === 5) {
      tienDo?.((i / trai.length) * 100);
      await nhuong?.();
    }
  }
  const cuoi = may.flush();
  if (cuoi.length) manh.push(new Uint8Array(cuoi) as BlobPart);
  return new Blob(manh, { type: 'audio/mpeg' });
}

/** Đỉnh từng cột để vẽ dạng sóng */
export function dinhTheoCot(kenh: Float32Array[], soCot: number): Float32Array {
  const n = kenh[0].length;
  const ra = new Float32Array(soCot);
  const moi = n / soCot;
  for (let c = 0; c < soCot; c++) {
    let m = 0;
    const dau = Math.floor(c * moi);
    const cuoi = Math.min(n, Math.floor((c + 1) * moi));
    const nhay = Math.max(1, Math.floor((cuoi - dau) / 400));
    for (let i = dau; i < cuoi; i += nhay)
      for (const k of kenh) {
        const v = Math.abs(k[i]);
        if (v > m) m = v;
      }
    ra[c] = m;
  }
  return ra;
}
