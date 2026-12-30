// Đọc và ghi khối EXIF tối giản cho ảnh JPG, tự viết, không dùng thư viện.
// Dùng ở công cụ nén ảnh: đọc ngày chụp, máy chụp, hướng xoay, có GPS hay không từ ảnh gốc;
// ghi lại khối EXIF chỉ gồm ngày chụp, hãng, đời máy, hướng xoay (KHÔNG BAO GIỜ ghi vị trí GPS).

export interface ThongTinExif {
  ngayChup?: string; // "2024:05:01 08:30:00"
  ngaySua?: string;
  hang?: string;
  may?: string;
  huong?: number; // 1–8
  coGps: boolean;
  /** ảnh có khối EXIF hay XMP nào không */
  coMeta: boolean;
}

const laJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8;

/** Duyệt các đoạn (segment) đầu file JPG tới trước dữ liệu ảnh (SOS) */
function duyetDoan(b: Uint8Array, ham: (ma: number, dau: number, dai: number) => void): number {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) break;
    const ma = b[i + 1];
    if (ma === 0xff) {
      i++;
      continue;
    }
    if (ma === 0xda || ma === 0xd9) return i; // SOS hoặc EOI
    if (ma >= 0xd0 && ma <= 0xd7) {
      i += 2;
      continue;
    }
    const dai = (b[i + 2] << 8) | b[i + 3];
    if (dai < 2) break;
    ham(ma, i, dai + 2);
    i += dai + 2;
  }
  return i;
}

const laExif = (b: Uint8Array, dau: number) =>
  b[dau + 4] === 0x45 && b[dau + 5] === 0x78 && b[dau + 6] === 0x69 && b[dau + 7] === 0x66 && b[dau + 8] === 0 && b[dau + 9] === 0;

export function docExif(buf: ArrayBuffer): ThongTinExif {
  const b = new Uint8Array(buf);
  const kq: ThongTinExif = { coGps: false, coMeta: false };
  if (!laJpeg(b)) return kq;
  try {
    duyetDoan(b, (ma, dau, dai) => {
      if (ma === 0xe1 || ma === 0xed) kq.coMeta = true;
      if (ma !== 0xe1 || !laExif(b, dau) || kq.huong !== undefined || kq.ngayChup) return;
      const goc = dau + 10;
      const het = dau + dai;
      const dv = new DataView(buf, goc, het - goc);
      const le = dv.getUint16(0) === 0x4949;
      const u16 = (o: number) => dv.getUint16(o, le);
      const u32 = (o: number) => dv.getUint32(o, le);
      const chu = (o: number, n: number) => {
        let s = '';
        for (let k = 0; k < n; k++) {
          const c = dv.getUint8(o + k);
          if (!c) break;
          s += String.fromCharCode(c);
        }
        return s.trim();
      };
      const docIfd = (o: number, ham2: (tag: number, kieu: number, dem: number, oGt: number) => void) => {
        if (o <= 0 || o + 2 > dv.byteLength) return;
        const n = u16(o);
        for (let k = 0; k < n; k++) {
          const e = o + 2 + k * 12;
          if (e + 12 > dv.byteLength) break;
          const tag = u16(e);
          const kieu = u16(e + 2);
          const dem = u32(e + 4);
          const coByte = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][kieu] ?? 1;
          const oGt = coByte * dem > 4 ? u32(e + 8) : e + 8;
          ham2(tag, kieu, dem, oGt);
        }
      };
      let exifIfd = 0;
      docIfd(u32(4), (tag, _k, dem, o) => {
        if (tag === 0x010f) kq.hang = chu(o, dem);
        else if (tag === 0x0110) kq.may = chu(o, dem);
        else if (tag === 0x0112) kq.huong = u16(o);
        else if (tag === 0x0132) kq.ngaySua = chu(o, dem);
        else if (tag === 0x8769) exifIfd = u32(o);
        else if (tag === 0x8825) kq.coGps = true;
      });
      docIfd(exifIfd, (tag, _k, dem, o) => {
        if (tag === 0x9003) kq.ngayChup = chu(o, dem);
      });
    });
  } catch {
    /* EXIF hỏng: coi như không có */
  }
  return kq;
}

/** Tạo đoạn APP1 Exif (gồm cả FF E1 và độ dài). Trả null nếu không có gì để ghi. */
export function taoExif(tt: { ngayChup?: string; ngaySua?: string; hang?: string; may?: string; huong?: number }): Uint8Array | null {
  type Muc = { tag: number; kieu: number; dem: number; byte: Uint8Array };
  const ascii = (tag: number, s?: string): Muc | null => {
    if (!s) return null;
    const sach = s.replace(/[^\x20-\x7e]/g, '').slice(0, 64);
    const byte = new Uint8Array(sach.length + 1);
    for (let k = 0; k < sach.length; k++) byte[k] = sach.charCodeAt(k);
    return { tag, kieu: 2, dem: byte.length, byte };
  };
  const ifd0: Muc[] = [];
  const them = (m: Muc | null, ds: Muc[]) => m && ds.push(m);
  them(ascii(0x010f, tt.hang), ifd0);
  them(ascii(0x0110, tt.may), ifd0);
  if (tt.huong && tt.huong >= 1 && tt.huong <= 8) ifd0.push({ tag: 0x0112, kieu: 3, dem: 1, byte: new Uint8Array([0, tt.huong, 0, 0]) });
  them(ascii(0x0132, tt.ngaySua ?? tt.ngayChup), ifd0);
  const exif: Muc[] = [];
  them(ascii(0x9003, tt.ngayChup), exif);
  if (exif.length) ifd0.push({ tag: 0x8769, kieu: 4, dem: 1, byte: new Uint8Array(4) });
  if (!ifd0.length) return null;

  const coIfd = (ds: Muc[]) => 2 + ds.length * 12 + 4;
  const duLieu = (ds: Muc[]) => ds.reduce((t, m) => t + (m.byte.length > 4 ? m.byte.length + (m.byte.length & 1) : 0), 0);
  const o0 = 8;
  const oExif = o0 + coIfd(ifd0) + duLieu(ifd0);
  const tong = oExif + (exif.length ? coIfd(exif) + duLieu(exif) : 0);
  const tiff = new Uint8Array(tong);
  const dv = new DataView(tiff.buffer);
  tiff.set([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8]); // big-endian "MM"
  if (exif.length) {
    const m = ifd0.find((x) => x.tag === 0x8769)!;
    new DataView(m.byte.buffer).setUint32(0, oExif);
  }
  const ghiIfd = (ds: Muc[], o: number) => {
    ds.sort((a, b) => a.tag - b.tag);
    dv.setUint16(o, ds.length);
    let oDl = o + coIfd(ds);
    ds.forEach((m, k) => {
      const e = o + 2 + k * 12;
      dv.setUint16(e, m.tag);
      dv.setUint16(e + 2, m.kieu);
      dv.setUint32(e + 4, m.dem);
      if (m.byte.length > 4) {
        dv.setUint32(e + 8, oDl);
        tiff.set(m.byte, oDl);
        oDl += m.byte.length + (m.byte.length & 1);
      } else tiff.set(m.byte, e + 8);
    });
    dv.setUint32(o + 2 + ds.length * 12, 0);
  };
  ghiIfd(ifd0, o0);
  if (exif.length) ghiIfd(exif, oExif);

  const dai = 2 + 6 + tiff.length;
  const ra = new Uint8Array(2 + dai);
  ra.set([0xff, 0xe1, dai >> 8, dai & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  ra.set(tiff, 10);
  return ra;
}

/**
 * Bỏ mọi khối EXIF, XMP (APP1) và IPTC (APP13) của file JPG, giữ nguyên dữ liệu ảnh và hồ sơ màu (APP2).
 * Có app1 thì chèn khối mới vào sau APP0 (JFIF) hoặc ngay sau SOI.
 */
export function ganLaiMetaJpeg(buf: ArrayBuffer, app1: Uint8Array | null): Uint8Array {
  const b = new Uint8Array(buf);
  if (!laJpeg(b)) return b;
  const phan: Uint8Array[] = [b.subarray(0, 2)];
  let daChen = false;
  const chen = () => {
    if (app1 && !daChen) phan.push(app1);
    daChen = true;
  };
  let dauApp0 = true;
  const het = duyetDoan(b, (ma, dau, dai) => {
    if (ma === 0xe0 && dauApp0) {
      phan.push(b.subarray(dau, dau + dai));
      dauApp0 = false;
      return;
    }
    dauApp0 = false;
    chen();
    if (ma === 0xe1 || ma === 0xed) return;
    phan.push(b.subarray(dau, dau + dai));
  });
  chen();
  phan.push(b.subarray(het));
  const tong = phan.reduce((t, p) => t + p.length, 0);
  const ra = new Uint8Array(tong);
  let o = 0;
  for (const p of phan) {
    ra.set(p, o);
    o += p.length;
  }
  return ra;
}
