/// <reference lib="webworker" />
// Luồng phụ (Web Worker) chạy mô hình Whisper bằng @huggingface/transformers để nhận giọng nói thành chữ.
// Trang gửi:  { loai: 'nap', moHinh, thietBi? }       → nhận 'tai' (tiến độ) rồi 'san-sang' kèm thiết bị đang dùng
//             { loai: 'chep', id, am, ngonNgu, theoTu? } → nhận 'xong' kèm các dòng chữ có mốc thời gian (giây, tính trong đoạn);
//                                                       theoTu: thử lấy mốc từng từ (karaoke), được thì trả thêm mảng tu
// am: Float32Array 16 kHz 1 kênh, dài tối đa 30 giây.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
// trang tĩnh không có COOP/COEP nên không dùng được nhiều luồng; đặt sẵn 1 luồng để khỏi cảnh báo
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

const gui = (tin: unknown) => (self as DedicatedWorkerGlobalScope).postMessage(tin);

type May = ((am: Float32Array, tuyChon: Record<string, unknown>) => Promise<{ text: string; chunks?: { timestamp: [number, number | null]; text: string }[] }>) & {
  dispose?: () => Promise<void>;
};
let may: May | null = null;
let khoa = '';
/** khoá của mô hình đã thử lấy mốc từng từ mà không được */
let khongCoMocTu = '';

async function coWebGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    return !!gpu && (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

// Đo trên video mẫu 19 giây (Mac mini, Chrome): bản base chạy WASM đã nhanh gấp 6 lần thời gian thực
// và chỉ nặng 77 MB, dùng WebGPU phải tải 206 MB mà không nhanh hơn bao nhiêu → bản base luôn chạy WASM.
// Bản small chạy WASM chỉ nhanh gấp 1,8 lần thời gian thực, dùng WebGPU nhanh gấp 6 lần → có WebGPU thì dùng.
async function nap(moHinh: string, epThietBi?: 'webgpu' | 'wasm') {
  const thietBi = epThietBi ?? (moHinh.endsWith('whisper-small') && (await coWebGpu()) ? 'webgpu' : 'wasm');
  if (may && khoa === `${moHinh}|${thietBi}`) return thietBi;
  await may?.dispose?.().catch(() => {});
  may = null;
  const daTai = new Map<string, { da: number; tong: number }>();
  const tienDo = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file?.endsWith('.onnx') || !p.total) return;
    daTai.set(p.file, { da: p.loaded ?? 0, tong: p.total });
    let da = 0;
    let tong = 0;
    daTai.forEach((v) => ((da += v.da), (tong += v.tong)));
    gui({ loai: 'tai', da, tong, soFile: daTai.size });
  };
  const tao = (tb: 'webgpu' | 'wasm') =>
    pipeline('automatic-speech-recognition', moHinh, {
      device: tb,
      // WebGPU: nén 4 bit (bản small 299 MB). WASM: nén 8 bit (bản base 77 MB, bản small 249 MB).
      dtype: tb === 'webgpu' ? { encoder_model: 'q4', decoder_model_merged: 'q4' } : { encoder_model: 'q8', decoder_model_merged: 'q8' },
      progress_callback: tienDo as never,
    }) as unknown as Promise<May>;
  let dung = thietBi;
  try {
    may = await tao(thietBi);
  } catch (loi) {
    if (thietBi !== 'webgpu' || epThietBi) throw loi;
    // card đồ hoạ không chạy được thì quay về WASM
    daTai.clear();
    dung = 'wasm';
    may = await tao('wasm');
  }
  khoa = `${moHinh}|${dung}`;
  return dung;
}

let hang: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const tin = e.data;
  hang = hang.then(async () => {
    try {
      if (tin.loai === 'nap') {
        const thietBi = await nap(tin.moHinh, tin.thietBi);
        gui({ loai: 'san-sang', thietBi });
      } else if (tin.loai === 'chep') {
        if (!may) throw new Error('Chưa nạp mô hình');
        const tuyChon = {
          language: tin.ngonNgu || undefined,
          task: 'transcribe',
          return_timestamps: true as boolean | 'word',
          // chặn kiểu lặp đi lặp lại 1 cụm từ khi gặp đoạn khó nghe
          no_repeat_ngram_size: 4,
        };
        // Karaoke cần mốc từng từ. Bản mô hình không hỗ trợ thì nhớ lại để lần sau khỏi thử, và trả mốc theo câu.
        if (tin.theoTu && khongCoMocTu !== khoa) {
          try {
            const kq = await may(tin.am as Float32Array, { ...tuyChon, return_timestamps: 'word' });
            const tu = (kq.chunks ?? [])
              .map((c) => ({ bd: c.timestamp[0] ?? 0, kt: c.timestamp[1] ?? (c.timestamp[0] ?? 0) + 0.3, chu: c.text.trim() }))
              .filter((d) => d.chu);
            if (tu.length) {
              gui({ loai: 'xong', id: tin.id, doan: [], tu });
              return;
            }
          } catch {
            khongCoMocTu = khoa;
          }
        }
        const kq = await may(tin.am as Float32Array, tuyChon);
        const doan = (kq.chunks ?? []).map((c) => ({ bd: c.timestamp[0] ?? 0, kt: c.timestamp[1], chu: c.text.trim() })).filter((d) => d.chu);
        if (!doan.length && kq.text.trim()) doan.push({ bd: 0, kt: null, chu: kq.text.trim() });
        gui({ loai: 'xong', id: tin.id, doan });
      }
    } catch (loi) {
      gui({ loai: 'loi', id: tin.id, viec: tin.loai, thongBao: String((loi as Error)?.message ?? loi) });
    }
  });
};
