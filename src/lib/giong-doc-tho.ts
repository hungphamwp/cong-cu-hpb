/// <reference lib="webworker" />
// Luồng phụ (Web Worker) chạy mô hình giọng đọc Piper, để trang không bị đứng khi đang đọc.
// Trang gửi:  { loai: 'nap', giong, url }            → nhận 'tai' (tiến độ) rồi 'san-sang'
//             { loai: 'doc', id, chu, tocDo, caoDo, bieuCam, deuNhip, nguoi }
//                                                    → nhận 'xong' kèm PCM 16 bit đã cắt lặng đầu cuối
//
// Vì sao không gọi thẳng TtsSession của @mintplex-labs/piper-tts-web: lớp đó chạy trên luồng chính,
// không chỉnh được tốc độ và dùng 1 bảng mã âm vị chung nên giọng 25hours_single báo lỗi vượt bảng.
// Ở đây dùng bộ phiên âm (espeak-ng bản WebAssembly) đi kèm thư viện, còn bước đổi âm vị sang mã
// và chạy mô hình thì tự làm theo đúng file cấu hình của từng giọng.
import { doiTocDo } from './keo-gian-2a';
import { layMauLai, sangFloat, sangInt16, catLang } from './am-thanh-giong';
import * as ort from 'onnxruntime-web/wasm';
// @ts-ignore file nội bộ của thư viện, không có khai báo kiểu
import { createPiperPhonemize } from '../../node_modules/@mintplex-labs/piper-tts-web/dist/piper-o91UDS6e.js';

const PHIEN_BAN_ORT = '1.21.0';
const KHO_PHIEN_AM = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const TEN_KHO = 'hpb-giong-doc';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${PHIEN_BAN_ORT}/dist/`;

interface CauHinh {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Record<string, number[]>;
  num_speakers: number;
}

const gui = (tin: unknown, chuyen: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(tin, chuyen);

/** Tải 1 file, lưu vào kho của trình duyệt để lần sau khỏi tải lại */
async function tai(url: string, tienDo?: (da: number, tong: number) => void): Promise<ArrayBuffer> {
  const kho = 'caches' in self ? await caches.open(TEN_KHO).catch(() => null) : null;
  const co = await kho?.match(url);
  if (co) return co.arrayBuffer();
  const tl = await fetch(url);
  if (!tl.ok || !tl.body) throw new Error(`fetch ${tl.status}`);
  const tong = Number(tl.headers.get('Content-Length') ?? 0);
  const doc = tl.body.getReader();
  const manh: Uint8Array[] = [];
  let da = 0;
  for (;;) {
    const { done, value } = await doc.read();
    if (done) break;
    manh.push(value);
    da += value.length;
    if (tong) tienDo?.(da, tong);
  }
  const duLieu = new Uint8Array(da);
  let vt = 0;
  for (const m of manh) {
    duLieu.set(m, vt);
    vt += m.length;
  }
  // lưu không được (hết chỗ, chế độ ẩn danh) thì vẫn chạy tiếp, chỉ là lần sau phải tải lại
  await kho?.put(url, new Response(duLieu, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return duLieu.buffer;
}

let phienAm: Promise<{ wasm: ArrayBuffer; duLieu: ArrayBuffer }> | null = null;
function napPhienAm() {
  phienAm ??= Promise.all([tai(`${KHO_PHIEN_AM}.wasm`), tai(`${KHO_PHIEN_AM}.data`)]).then(([wasm, duLieu]) => ({ wasm, duLieu }));
  phienAm.catch(() => (phienAm = null));
  return phienAm;
}

/** Chữ → dãy âm vị (mỗi câu 1 mảng) bằng espeak-ng */
async function raAmVi(chu: string, giongEspeak: string): Promise<string[]> {
  const { wasm, duLieu } = await napPhienAm();
  return new Promise<string[]>((xong, hong) => {
    let ra = '';
    const hen = setTimeout(() => hong(new Error('phien-am-qua-lau')), 30_000);
    createPiperPhonemize({
      wasmBinary: wasm.slice(0),
      getPreloadedPackage: () => duLieu.slice(0),
      locateFile: (ten: string) => ten,
      print: (dong: string) => (ra += dong),
      printErr: () => {},
    })
      .then((may: { callMain: (a: string[]) => void }) => {
        may.callMain(['-l', giongEspeak, '--input', JSON.stringify([{ text: chu }]), '--espeak_data', '/espeak-ng-data']);
        clearTimeout(hen);
        xong((JSON.parse(ra) as { phonemes: string[] }).phonemes);
      })
      .catch((e: unknown) => {
        clearTimeout(hen);
        hong(e instanceof Error ? e : new Error(String(e)));
      });
  });
}

/** Âm vị → mã số theo bảng của từng giọng: ^ đầu câu, _ chèn giữa các âm, $ cuối câu */
function raMa(amVi: string[], bang: Record<string, number[]>): number[] {
  const dem = bang['_'] ?? [0];
  const ma = [...(bang['^'] ?? [1]), ...dem];
  for (const a of amVi) {
    const m = bang[a];
    if (!m) continue;
    ma.push(...m, ...dem);
  }
  ma.push(...(bang['$'] ?? [2]));
  return ma;
}

let phien: ort.InferenceSession | null = null;
let cauHinh: CauHinh | null = null;
let giongDangNap = '';

async function nap(giong: string, url: string) {
  if (phien && giongDangNap === giong) return;
  await phien?.release().catch(() => {});
  phien = null;
  giongDangNap = '';
  const [moHinh, chCauHinh] = await Promise.all([
    tai(url, (da, tong) => gui({ loai: 'tai', da, tong })),
    tai(`${url}.json`),
    napPhienAm(),
  ]);
  cauHinh = JSON.parse(new TextDecoder().decode(chCauHinh)) as CauHinh;
  phien = await ort.InferenceSession.create(moHinh, { executionProviders: ['wasm'] });
  giongDangNap = giong;
}

// Tỉ lệ thời lượng thật khi đặt length_scale (đo trên vais1000, trung bình 3 câu × 4 lần, noise_w 0,8).
// Mô hình làm tròn lên số khung của mỗi âm vị nên đọc nhanh bị chặn: length_scale 0,5 chỉ ngắn còn 0,72.
const BANG_LS: [number, number][] = [
  [0.7, 0.823], [0.8, 0.921], [0.9, 0.97], [1, 1], [1.1, 1.021], [1.25, 1.082],
  [1.5, 1.258], [1.75, 1.406], [2, 1.551], [2.5, 1.864],
];
const LS_MIN = BANG_LS[0][0];
const LS_MAX = BANG_LS[BANG_LS.length - 1][0];
function tiLeCuaLs(ls: number): number {
  for (let i = 1; i < BANG_LS.length; i++) {
    const [x0, y0] = BANG_LS[i - 1];
    const [x1, y1] = BANG_LS[i];
    if (ls <= x1) return y0 + ((ls - x0) / (x1 - x0)) * (y1 - y0);
  }
  return BANG_LS[BANG_LS.length - 1][1];
}
function lsChoTiLe(q: number): number {
  if (q <= BANG_LS[0][1]) return LS_MIN;
  for (let i = 1; i < BANG_LS.length; i++) {
    const [x0, y0] = BANG_LS[i - 1];
    const [x1, y1] = BANG_LS[i];
    if (q <= y1) return x0 + ((q - y0) / (y1 - y0)) * (x1 - x0);
  }
  return LS_MAX;
}

interface YeuCauDoc {
  chu: string;
  tocDo: number;
  /** bán cung, −6 đến +6 */
  caoDo: number;
  /** noise_scale */
  bieuCam: number;
  /** noise_w */
  deuNhip: number;
  nguoi: number;
}

async function doc(yc: YeuCauDoc): Promise<{ pcm: Int16Array; tanSo: number }> {
  if (!phien || !cauHinh) throw new Error('Chưa nạp giọng đọc');
  const ma = raMa(await raAmVi(yc.chu.trim(), cauHinh.espeak.voice), cauHinh.phoneme_id_map);
  const tanSo = cauHinh.audio.sample_rate;
  const tocDo = Math.min(2, Math.max(0.5, yc.tocDo || 1));
  const r = Math.pow(2, Math.min(6, Math.max(-6, yc.caoDo || 0)) / 12);
  // Muốn: dài bằng bản gốc chia tốc độ, cao độ nhân r. Lấy mẫu lại theo r làm âm ngắn đi r lần,
  // nên trước bước đó âm phải dài gấp q = r / tốc độ so với bản gốc.
  // Phần lớn độ dài nhờ mô hình tự đọc chậm/nhanh (length_scale) để giọng tự nhiên, không méo;
  // phần mô hình không làm chính xác được thì bù bằng kéo giãn WSOLA (thường chỉ vài phần trăm).
  const q = r / tocDo;
  const ls = lsChoTiLe(q);
  const vao: Record<string, ort.Tensor> = {
    input: new ort.Tensor('int64', BigInt64Array.from(ma.map((m) => BigInt(m))), [1, ma.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ma.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([yc.bieuCam ?? cauHinh.inference.noise_scale, ls, yc.deuNhip ?? cauHinh.inference.noise_w]), [3]),
  };
  if (cauHinh.num_speakers > 1) vao.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(yc.nguoi || 0)]), [1]);
  const ra = (await phien.run(vao)).output.data as Float32Array;
  let pcm = sangInt16(ra);
  const daiGoc = pcm.length / tiLeCuaLs(ls);
  const can = daiGoc * q;
  if (pcm.length > 0 && Math.abs(pcm.length / can - 1) > 0.01) pcm = doiTocDo(pcm, tanSo, pcm.length / can);
  if (Math.abs(r - 1) > 1e-4) pcm = sangInt16(layMauLai(sangFloat(pcm), r));
  return { pcm: catLang(pcm, tanSo), tanSo };
}

let hang: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const tin = e.data;
  hang = hang.then(async () => {
    try {
      if (tin.loai === 'nap') {
        await nap(tin.giong, tin.url);
        gui({ loai: 'san-sang', giong: tin.giong });
      } else if (tin.loai === 'doc') {
        const kq = await doc(tin);
        gui({ loai: 'xong', id: tin.id, ...kq }, [kq.pcm.buffer]);
      }
    } catch (loi) {
      gui({ loai: 'loi', id: tin.id, viec: tin.loai, thongBao: String((loi as Error)?.message ?? loi) });
    }
  });
};
