// Ghi độ phân giải in (DPI) vào file JPG và PNG xuất từ canvas, để máy in và phần mềm dàn trang
// hiểu đúng cỡ thật (ví dụ A4 ở 300 dpi). Canvas không tự ghi DPI nên phải sửa phần đầu file.
// WebP không có chỗ ghi DPI chuẩn nên giữ nguyên.

let bangCrc: Uint32Array | null = null;
function crc32(b: Uint8Array): number {
  if (!bangCrc) {
    bangCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      bangCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = bangCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** JPG: sửa khối JFIF (APP0) ngay sau FFD8 nếu có, nếu không thì chèn khối JFIF mới */
function ghiJpg(b: Uint8Array, dpi: number): Uint8Array {
  if (b[0] !== 0xff || b[1] !== 0xd8) return b;
  const coJfif = b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46;
  if (coJfif) {
    const ra = b.slice();
    ra[13] = 1; // đơn vị: điểm mỗi inch
    ra[14] = dpi >> 8;
    ra[15] = dpi & 0xff;
    ra[16] = dpi >> 8;
    ra[17] = dpi & 0xff;
    return ra;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 0xff, dpi >> 8, dpi & 0xff, 0, 0]);
  const ra = new Uint8Array(b.length + app0.length);
  ra.set(b.subarray(0, 2), 0);
  ra.set(app0, 2);
  ra.set(b.subarray(2), 2 + app0.length);
  return ra;
}

/** PNG: chèn khối pHYs ngay sau IHDR (bỏ khối pHYs cũ nếu có) */
function ghiPng(b: Uint8Array, dpi: number): Uint8Array {
  if (b[0] !== 0x89 || b[1] !== 0x50) return b;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const sauIhdr = 8 + 12 + dv.getUint32(8);
  const ppm = Math.round(dpi / 0.0254);
  const khoi = new Uint8Array(21);
  const dk = new DataView(khoi.buffer);
  dk.setUint32(0, 9);
  khoi.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  dk.setUint32(8, ppm);
  dk.setUint32(12, ppm);
  khoi[16] = 1; // đơn vị: mét
  dk.setUint32(17, crc32(khoi.subarray(4, 17)));
  // gom các khối còn lại, bỏ pHYs cũ
  const phan: Uint8Array[] = [b.subarray(0, sauIhdr), khoi];
  let i = sauIhdr;
  while (i + 8 <= b.length) {
    const dai = dv.getUint32(i);
    const loai = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const het = i + 12 + dai;
    if (loai !== 'pHYs') phan.push(b.subarray(i, het));
    i = het;
  }
  const tong = phan.reduce((t, p) => t + p.length, 0);
  const ra = new Uint8Array(tong);
  let o = 0;
  for (const p of phan) {
    ra.set(p, o);
    o += p.length;
  }
  return ra;
}

/** Trả về Blob mới có ghi DPI. Định dạng khác JPG, PNG thì trả nguyên. */
export async function ghiDpi(blob: Blob, dpi: number): Promise<Blob> {
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  if (blob.type !== 'image/jpeg' && blob.type !== 'image/png') return blob;
  const b = new Uint8Array(await blob.arrayBuffer());
  const ra = blob.type === 'image/jpeg' ? ghiJpg(b, d) : ghiPng(b, d);
  return new Blob([ra as BlobPart], { type: blob.type });
}
