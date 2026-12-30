/// <reference lib="webworker" />
// Luồng phụ (Web Worker) chạy mô hình tách nền bằng @huggingface/transformers (Apache-2.0),
// để trang không bị đứng trong lúc máy tính toán.
// Mô hình: onnx-community/ormbg-ONNX (Open Remove Background Model, giấy phép Apache-2.0, kiến trúc ISNet).
// Trang gửi:  { id, tep: Blob, moHinh: 'dep' | 'nhe', thietBi? }
// Nhận lại:   { loai: 'tai', da, tong } khi đang tải mô hình, { loai: 'tinh' } khi bắt đầu tính,
//             { loai: 'xong', id, blob, thietBi } hoặc { loai: 'loi', id, thongBao }
// Mô hình được transformers.js tự lưu vào kho của trình duyệt (Cache API), lần sau không phải tải lại.
import { pipeline, env, RawImage } from '@huggingface/transformers';

const MA_MO_HINH = 'onnx-community/ormbg-ONNX';
type Ban = 'dep' | 'nhe';
type ThietBi = 'webgpu' | 'wasm';

env.allowLocalModels = false;
// trang tĩnh không có COOP/COEP nên không dùng được nhiều luồng
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

const gui = (tin: unknown) => (self as DedicatedWorkerGlobalScope).postMessage(tin);

type May = ((anh: RawImage) => Promise<RawImage | RawImage[]>) & { dispose?: () => Promise<void> };
let may: May | null = null;
let khoa = '';
let dangDung: ThietBi = 'wasm';

async function coWebGpu(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    return !!gpu && (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

// Bản đẹp: trọng số 16 bit (88 MB), có card đồ hoạ (WebGPU) thì dùng cho nhanh.
// Bản nhẹ: trọng số nén 8 bit (44 MB), luôn chạy WASM vì kiểu nén này không hợp với WebGPU.
async function nap(ban: Ban, epThietBi?: ThietBi) {
  const thietBi: ThietBi = epThietBi ?? (ban === 'dep' && (await coWebGpu()) ? 'webgpu' : 'wasm');
  if (may && khoa === `${ban}|${thietBi}`) return;
  await may?.dispose?.().catch(() => {});
  may = null;
  const tienDo = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file?.endsWith('.onnx') && p.total) gui({ loai: 'tai', da: p.loaded ?? 0, tong: p.total });
  };
  const tao = (tb: ThietBi) =>
    pipeline('background-removal', MA_MO_HINH, { device: tb, dtype: ban === 'dep' ? 'fp16' : 'q8', progress_callback: tienDo as never }) as unknown as Promise<May>;
  dangDung = thietBi;
  try {
    may = await tao(thietBi);
  } catch (loi) {
    if (thietBi !== 'webgpu' || epThietBi) throw loi;
    // card đồ hoạ không chạy được thì quay về WASM
    dangDung = 'wasm';
    may = await tao('wasm');
  }
  khoa = `${ban}|${thietBi}`;
}

let hang: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  const { id, tep, moHinh, thietBi } = e.data as { id: number; tep: Blob; moHinh: Ban; thietBi?: ThietBi };
  hang = hang.then(async () => {
    try {
      await nap(moHinh, thietBi);
      gui({ loai: 'tinh', id });
      const anh = await RawImage.fromBlob(tep);
      const kq = await may!(anh);
      const ra = Array.isArray(kq) ? kq[0] : kq;
      gui({ loai: 'xong', id, blob: await ra.toBlob('image/png'), thietBi: dangDung });
    } catch (loi) {
      gui({ loai: 'loi', id, thongBao: String((loi as Error)?.message ?? loi) });
    }
  });
};
