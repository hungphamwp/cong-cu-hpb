// Nạp và chạy ffmpeg.wasm bản 1 luồng (không cần COOP/COEP) cho công cụ cắt video.
// Thư viện và lõi WebAssembly chỉ nạp khi gọi napFfmpeg(); lõi lấy từ jsDelivr, không nằm trong kho mã.
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import { taiCoKho } from './tai-kho-2a';

const GOC_LOI = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
const TEN_KHO = 'hpb-ffmpeg';
/** cỡ file lõi .wasm chưa nén, dùng để tính phần trăm khi máy chủ không cho biết */
export const CO_LOI = 32_232_419;

let may: FFmpeg | null = null;
let dangNap: Promise<FFmpeg> | null = null;
let tepDangGan: File | null = null;
const THU_MUC_VAO = '/vao';

export function napFfmpeg(tienDo?: (da: number, tong: number) => void): Promise<FFmpeg> {
  if (may) return Promise.resolve(may);
  dangNap ??= (async () => {
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    const m = new FFmpeg();
    const [js, wasm] = await Promise.all([
      taiCoKho(`${GOC_LOI}/ffmpeg-core.js`, TEN_KHO),
      taiCoKho(`${GOC_LOI}/ffmpeg-core.wasm`, TEN_KHO, (da, tong) => tienDo?.(da, tong || CO_LOI)),
    ]);
    const coreURL = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
    const wasmURL = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    try {
      await m.load({ coreURL, wasmURL });
    } finally {
      URL.revokeObjectURL(coreURL);
      URL.revokeObjectURL(wasmURL);
    }
    may = m;
    return m;
  })();
  dangNap.finally(() => (dangNap = null)).catch(() => {});
  return dangNap;
}

/** Tắt hẳn ffmpeg (khi người dùng bấm dừng hoặc đổi file). Lần sau gọi napFfmpeg sẽ nạp lại từ kho đã lưu. */
export function huyFfmpeg(): void {
  may?.terminate();
  may = null;
  tepDangGan = null;
}

/**
 * Đưa file của người dùng vào ffmpeg và trả về đường dẫn để dùng trong lệnh.
 * Ưu tiên gắn trực tiếp (WORKERFS) để không phải chép cả file vào bộ nhớ.
 */
export async function ganTep(m: FFmpeg, tep: File): Promise<string> {
  const duoi = (tep.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? 'mp4').toLowerCase();
  const ten = `vao.${duoi}`;
  if (tepDangGan === tep) return `${THU_MUC_VAO}/${ten}`;
  if (tepDangGan) {
    await m.unmount(THU_MUC_VAO).catch(() => {});
    tepDangGan = null;
  } else await m.createDir(THU_MUC_VAO).catch(() => {});
  try {
    await m.mount('WORKERFS' as never, { files: [new File([tep], ten, { type: tep.type })] }, THU_MUC_VAO);
    tepDangGan = tep;
    return `${THU_MUC_VAO}/${ten}`;
  } catch {
    await m.writeFile(ten, new Uint8Array(await tep.arrayBuffer()));
    return ten;
  }
}

/** "time=00:01:05.20" trong log của ffmpeg → 65.2 giây */
export function docThoiGianLog(dong: string): number | null {
  const k = dong.match(/time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  return k ? Number(k[1]) * 3600 + Number(k[2]) * 60 + Number(k[3]) : null;
}

/** Hỏi ffmpeg độ dài file khi trình duyệt không phát được định dạng đó */
export async function doThoiLuong(m: FFmpeg, duong: string): Promise<{ dai: number; coHinh: boolean; coTieng: boolean; rong: number; cao: number }> {
  let dai = 0;
  let coHinh = false;
  let coTieng = false;
  let rong = 0;
  let cao = 0;
  const nghe = ({ message }: { message: string }) => {
    const k = message.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (k) dai = Number(k[1]) * 3600 + Number(k[2]) * 60 + Number(k[3]);
    if (/Stream #.*Video:/.test(message) && !/attached pic/.test(message)) {
      coHinh = true;
      const c = message.match(/, (\d{2,5})x(\d{2,5})[\s,]/);
      if (c && !rong) [rong, cao] = [Number(c[1]), Number(c[2])];
    }
    if (/Stream #.*Audio:/.test(message)) coTieng = true;
  };
  m.on('log', nghe);
  try {
    await m.exec(['-hide_banner', '-i', duong]);
  } finally {
    m.off('log', nghe);
  }
  return { dai, coHinh, coTieng, rong, cao };
}
