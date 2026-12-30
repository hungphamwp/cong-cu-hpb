// Ghi file .ico chứa nhiều ảnh PNG (16, 32, 48…). Từ Windows Vista, mọi trình duyệt đều đọc được ICO nhúng PNG.
// Cấu trúc: 6 byte đầu (0, kiểu 1 = icon, số ảnh), mỗi ảnh 16 byte mô tả, rồi tới dữ liệu PNG.

export interface AnhIco {
  co: number;
  png: Uint8Array;
}

export function taoIco(ds: AnhIco[]): Uint8Array {
  const dau = 6 + ds.length * 16;
  const tong = dau + ds.reduce((a, x) => a + x.png.length, 0);
  const ra = new Uint8Array(tong);
  const v = new DataView(ra.buffer);
  v.setUint16(0, 0, true);
  v.setUint16(2, 1, true);
  v.setUint16(4, ds.length, true);
  let viTri = dau;
  ds.forEach((a, i) => {
    const o = 6 + i * 16;
    v.setUint8(o, a.co >= 256 ? 0 : a.co); // rộng, 0 nghĩa là 256
    v.setUint8(o + 1, a.co >= 256 ? 0 : a.co); // cao
    v.setUint8(o + 2, 0); // số màu bảng màu
    v.setUint8(o + 3, 0);
    v.setUint16(o + 4, 1, true); // số mặt phẳng màu
    v.setUint16(o + 6, 32, true); // bit mỗi điểm ảnh
    v.setUint32(o + 8, a.png.length, true);
    v.setUint32(o + 12, viTri, true);
    ra.set(a.png, viTri);
    viTri += a.png.length;
  });
  return ra;
}

/** Đọc lại danh sách cỡ ảnh trong 1 file ICO (dùng để tự kiểm) */
export function docIco(du: Uint8Array): { co: number; laPng: boolean }[] {
  const v = new DataView(du.buffer, du.byteOffset, du.byteLength);
  if (v.getUint16(0, true) !== 0 || v.getUint16(2, true) !== 1) return [];
  const n = v.getUint16(4, true);
  const ra: { co: number; laPng: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16;
    const viTri = v.getUint32(o + 12, true);
    ra.push({ co: v.getUint8(o) || 256, laPng: v.getUint32(viTri) === 0x89504e47 });
  }
  return ra;
}
