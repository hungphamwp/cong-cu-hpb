/// <reference lib="webworker" />
// Luồng phụ (Web Worker) chạy máy đọc VieNeu-TTS v3 Turbo hoàn toàn trên trình duyệt (onnxruntime-web WASM).
// Trang gửi:  { loai: 'nap', doChinhXac }                         → 'tai' (tiến độ theo byte) rồi 'san-sang'
//             { loai: 'doc', id, chu, tocDo, caoDo, giong: {emb, codes} }
//                                                                → 'dang-doc' (tiến độ khung) rồi 'xong' kèm PCM 16 bit 48 kHz
//             { loai: 'chuan-hoa', id, ds: string[] }             → 'chuan-hoa-xong' (chữ sea-g2p sẽ đọc, để xem trước)
//             { loai: 'nhan-ban', id, pcm (Float32), tanSo, khuNhieu }
//                                                                → 'tai' (file nhân bản) rồi 'nhan-ban-xong' { emb, codes, giay }
// File mô hình tải thẳng từ Hugging Face (có CORS), lưu Cache Storage để lần sau khỏi tải lại.
import * as ort from 'onnxruntime-web/wasm';
import { SeaG2p, giaiNenGzip } from './vieneu/g2p.ts';
import { MayDocVieNeu, tepCanTai, tepNhanBan, TAN_SO, type DoChinhXac } from './vieneu/may-doc.ts';
import { TEN_KHO_VIENEU, urlTep } from './vieneu/nguon.ts';
import { doiTocDo } from './keo-gian-2a';
import { layMauLai, sangFloat, sangInt16, catLang } from './am-thanh-giong';

const PHIEN_BAN_ORT = '1.21.0';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${PHIEN_BAN_ORT}/dist/`;

const gui = (tin: unknown, chuyen: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(tin, chuyen);

/** Tải 1 file (có trong kho trình duyệt thì lấy ra), báo số byte đã nhận */
async function tai(url: string, khiNhan?: (them: number) => void, tongDuKien = 0): Promise<Uint8Array> {
  const kho = 'caches' in self ? await caches.open(TEN_KHO_VIENEU).catch(() => null) : null;
  const co = await kho?.match(url);
  if (co) {
    const b = new Uint8Array(await co.arrayBuffer());
    khiNhan?.(b.length);
    return b;
  }
  const tl = await fetch(url);
  if (!tl.ok || !tl.body) throw new Error(`fetch ${tl.status} ${url}`);
  const tong = Number(tl.headers.get('Content-Length') ?? 0) || tongDuKien;
  const doc = tl.body.getReader();
  // file lớn: đọc thẳng vào 1 vùng nhớ đúng kích thước để không phải giữ 2 bản khi ghép
  let du = new Uint8Array(tong || 1 << 20);
  let da = 0;
  for (;;) {
    const { done, value } = await doc.read();
    if (done) break;
    if (da + value.length > du.length) {
      const moi = new Uint8Array(Math.max(du.length * 2, da + value.length));
      moi.set(du.subarray(0, da));
      du = moi;
    }
    du.set(value, da);
    da += value.length;
    khiNhan?.(value.length);
  }
  const ra = da === du.length ? du : du.slice(0, da);
  // lưu không được (hết chỗ, chế độ ẩn danh) thì vẫn chạy tiếp, chỉ là lần sau phải tải lại
  await kho?.put(url, new Response(ra, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(ra.length) } })).catch(() => {});
  return ra;
}

/** Tải 1 nhóm file, gộp tiến độ thành 1 thanh theo MB */
function boTai(ds: [string, string, number][]) {
  const tong = ds.reduce((a, [, , n]) => a + n, 0);
  let da = 0;
  const nho = new Map<string, Promise<Uint8Array>>();
  const lay = (kho: string, duong: string) => {
    const k = `${kho}/${duong}`;
    let p = nho.get(k);
    if (!p) {
      const muc = ds.find(([a, b]) => a === kho && b === duong);
      p = tai(
        urlTep(kho, duong),
        (n) => {
          da += n;
          gui({ loai: 'tai', da: Math.min(da, tong), tong });
        },
        muc?.[2] ?? 0,
      );
      nho.set(k, p);
    }
    return p;
  };
  return lay;
}

// lấy gốc theo địa chỉ của chính file luồng phụ (không theo trang): bộ thư viện API nạp luồng này từ tên miền khác
// qua blob, khi đó self.location là của trang gọi còn file từ điển nằm trên giongdoc.hmarketing.vn
const GOC_TRANG = `${new URL(import.meta.url).origin}/giong-doc/vieneu/`;
const TEP_G2P: [string, string, number][] = [
  ['', `${GOC_TRANG}sea_g2p.wasm`, 3385331],
  ['', `${GOC_TRANG}sea_g2p_vi.gzbin`, 15133302],
];
let g2pHua: Promise<SeaG2p> | null = null;
function napG2p(lay: (kho: string, duong: string) => Promise<Uint8Array>): Promise<SeaG2p> {
  g2pHua ??= (async () => {
    const [w, d] = await Promise.all([lay('', TEP_G2P[0][1]), lay('', TEP_G2P[1][1])]);
    return SeaG2p.tao(w as BufferSource, await giaiNenGzip(d));
  })();
  g2pHua.catch(() => (g2pHua = null));
  return g2pHua;
}

let may: MayDocVieNeu | null = null;
let dcxDaNap: DoChinhXac | '' = '';

async function nap(dcx: DoChinhXac) {
  if (may && dcxDaNap === dcx) return;
  await may?.giaiPhong();
  may = null;
  dcxDaNap = '';
  // từ điển phiên âm tính chung vào thanh tiến độ
  const lay = boTai([...tepCanTai(dcx), ...TEP_G2P]);
  const g2p = await napG2p(lay);
  may = await MayDocVieNeu.tao({ ort: ort as never, layTep: lay, g2p, doChinhXac: dcx, ep: ['wasm'] });
  dcxDaNap = dcx;
}

interface YeuCauDoc {
  id: number;
  chu: string;
  tocDo: number;
  caoDo: number;
  giong: { emb: number[]; codes: number[] };
}

async function doc(yc: YeuCauDoc): Promise<{ pcm: Int16Array; tanSo: number }> {
  if (!may) throw new Error('Chưa nạp giọng đọc');
  const giong = { emb: Float32Array.from(yc.giong.emb), codes: Int32Array.from(yc.giong.codes) };
  const wav = await may.doc(yc.chu, giong, undefined, (doan, tong, khung, tran) => gui({ loai: 'dang-doc', id: yc.id, doan, tong, khung, tran }));
  let pcm = sangInt16(wav);
  const tocDo = Math.min(2, Math.max(0.5, yc.tocDo || 1));
  const r = Math.pow(2, Math.min(6, Math.max(-6, yc.caoDo || 0)) / 12);
  // giống bên Piper: kéo giãn (giữ cao độ) rồi lấy mẫu lại theo r, để ra đúng tốc độ và cao độ mong muốn
  const q = r / tocDo;
  if (pcm.length && Math.abs(q - 1) > 0.01) pcm = doiTocDo(pcm, TAN_SO, 1 / q);
  if (Math.abs(r - 1) > 1e-4) pcm = sangInt16(layMauLai(sangFloat(pcm), r));
  return { pcm: catLang(pcm, TAN_SO), tanSo: TAN_SO };
}

async function nhanBan(tin: { pcm: Float32Array; tanSo: number; khuNhieu: boolean }) {
  if (!may) throw new Error('Chưa nạp giọng đọc');
  may.layTep = boTai(tepNhanBan(tin.khuNhieu));
  return may.nhanBan(tin.pcm, tin.tanSo, tin.khuNhieu);
}

let hang: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const tin = e.data;
  hang = hang.then(async () => {
    try {
      if (tin.loai === 'nap') {
        await nap(tin.doChinhXac ?? 'fp32');
        gui({ loai: 'san-sang', giong: tin.giong });
      } else if (tin.loai === 'doc') {
        const kq = await doc(tin);
        gui({ loai: 'xong', id: tin.id, ...kq }, [kq.pcm.buffer]);
      } else if (tin.loai === 'nhan-ban') {
        const kq = await nhanBan(tin);
        gui({ loai: 'nhan-ban-xong', id: tin.id, emb: Array.from(kq.emb), codes: Array.from(kq.codes), giay: kq.giay });
      } else if (tin.loai === 'chuan-hoa') {
        // xem trước chữ sẽ đọc: chỉ cần bộ chuẩn hoá sea-g2p (18 MB), chưa phải tải mô hình
        const g = await napG2p(boTai(TEP_G2P));
        gui({ loai: 'chuan-hoa-xong', id: tin.id, ds: (tin.ds as string[]).map((c) => g.chuanHoa(c)) });
      } else if (tin.loai === 'thong-ke') {
        gui({ loai: 'thong-ke', id: tin.id, ...(may?.thongKe ?? {}) });
      }
    } catch (loi) {
      gui({ loai: 'loi', id: tin.id, viec: tin.loai, thongBao: String((loi as Error)?.message ?? loi) });
    }
  });
};
