// Ghép và xuất âm thanh PCM 16 bit 1 kênh: WAV, MP3. Dùng cho công cụ giọng đọc.
import { nhuongLuot } from './giao-dien';

export function ghepPcm(ds: Int16Array[]): Int16Array {
  const kq = new Int16Array(ds.reduce((t, p) => t + p.length, 0));
  let vt = 0;
  for (const p of ds) {
    kq.set(p, vt);
    vt += p.length;
  }
  return kq;
}

export function pcmRaWav(pcm: Int16Array, tanSo: number): Blob {
  const dau = new DataView(new ArrayBuffer(44));
  const chu = (vt: number, s: string) => [...s].forEach((c, i) => dau.setUint8(vt + i, c.charCodeAt(0)));
  chu(0, 'RIFF');
  dau.setUint32(4, 36 + pcm.byteLength, true);
  chu(8, 'WAVE');
  chu(12, 'fmt ');
  dau.setUint32(16, 16, true);
  dau.setUint16(20, 1, true);
  dau.setUint16(22, 1, true);
  dau.setUint32(24, tanSo, true);
  dau.setUint32(28, tanSo * 2, true);
  dau.setUint16(32, 2, true);
  dau.setUint16(34, 16, true);
  chu(36, 'data');
  dau.setUint32(40, pcm.byteLength, true);
  return new Blob([dau.buffer, pcm as BlobPart], { type: 'audio/wav' });
}

/** Mã hoá MP3 ngay trên trình duyệt. Thư viện chỉ nạp khi gọi hàm này. */
export async function pcmRaMp3(
  pcm: Int16Array,
  tanSo: number,
  kbps = 96,
  tienDo?: (phanTram: number) => void,
): Promise<Blob> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const may = new Mp3Encoder(1, tanSo, kbps);
  const manh: BlobPart[] = [];
  const KHOI = 1152 * 40;
  for (let i = 0, dem = 0; i < pcm.length; i += KHOI, dem++) {
    const ra = may.encodeBuffer(pcm.subarray(i, i + KHOI));
    if (ra.length) manh.push(new Uint8Array(ra) as BlobPart);
    if (dem % 8 === 7) {
      tienDo?.((i / pcm.length) * 100);
      await nhuongLuot();
    }
  }
  const cuoi = may.flush();
  if (cuoi.length) manh.push(new Uint8Array(cuoi) as BlobPart);
  return new Blob(manh, { type: 'audio/mpeg' });
}

/** 75 giây → "1:15" */
export function dinhDangThoiLuong(giay: number): string {
  const g = Math.max(0, Math.floor(giay));
  return `${Math.floor(g / 60)}:${String(g % 60).padStart(2, '0')}`;
}
