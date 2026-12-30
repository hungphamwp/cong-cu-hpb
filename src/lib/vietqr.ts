// Tạo và đọc lại chuỗi VietQR (chuẩn EMVCo QR thanh toán của NAPAS), tính CRC16 ngay trên máy.
// Cấu trúc: mỗi trường là ID (2 số) + độ dài (2 số) + giá trị. Trường 63 là CRC16-CCITT (0x1021, khởi tạo 0xFFFF)
// tính trên cả chuỗi phía trước kèm "6304".

export type NganHang = { bin: string; ma: string; ten: string };

/** Mã BIN các ngân hàng Việt Nam phổ biến (theo danh sách thành viên NAPAS) */
export const NGAN_HANG: NganHang[] = [
  { bin: '970436', ma: 'VCB', ten: 'Vietcombank' },
  { bin: '970415', ma: 'ICB', ten: 'VietinBank' },
  { bin: '970418', ma: 'BIDV', ten: 'BIDV' },
  { bin: '970405', ma: 'VBA', ten: 'Agribank' },
  { bin: '970407', ma: 'TCB', ten: 'Techcombank' },
  { bin: '970422', ma: 'MB', ten: 'MB Bank (Quân đội)' },
  { bin: '970416', ma: 'ACB', ten: 'ACB (Á Châu)' },
  { bin: '970432', ma: 'VPB', ten: 'VPBank' },
  { bin: '970423', ma: 'TPB', ten: 'TPBank (Tiên Phong)' },
  { bin: '970403', ma: 'STB', ten: 'Sacombank' },
  { bin: '970437', ma: 'HDB', ten: 'HDBank' },
  { bin: '970441', ma: 'VIB', ten: 'VIB (Quốc tế)' },
  { bin: '970443', ma: 'SHB', ten: 'SHB (Sài Gòn - Hà Nội)' },
  { bin: '970431', ma: 'EIB', ten: 'Eximbank' },
  { bin: '970426', ma: 'MSB', ten: 'MSB (Hàng hải)' },
  { bin: '970440', ma: 'SEAB', ten: 'SeABank' },
  { bin: '970448', ma: 'OCB', ten: 'OCB (Phương Đông)' },
  { bin: '970449', ma: 'LPB', ten: 'LPBank (Lộc Phát)' },
  { bin: '970428', ma: 'NAB', ten: 'Nam A Bank' },
  { bin: '970409', ma: 'BAB', ten: 'Bac A Bank' },
  { bin: '970425', ma: 'ABB', ten: 'ABBANK (An Bình)' },
  { bin: '970427', ma: 'VAB', ten: 'VietABank' },
  { bin: '970412', ma: 'PVCB', ten: 'PVcomBank' },
  { bin: '970429', ma: 'SCB', ten: 'SCB (Sài Gòn)' },
  { bin: '970438', ma: 'BVB', ten: 'BaoViet Bank' },
  { bin: '970452', ma: 'KLB', ten: 'Kienlongbank' },
  { bin: '970419', ma: 'NCB', ten: 'NCB (Quốc Dân)' },
  { bin: '970400', ma: 'SGICB', ten: 'Saigonbank' },
  { bin: '970430', ma: 'PGB', ten: 'PGBank' },
  { bin: '970433', ma: 'VIETBANK', ten: 'Vietbank' },
  { bin: '970454', ma: 'VCCB', ten: 'BVBank (Bản Việt)' },
  { bin: '970414', ma: 'OCEANBANK', ten: 'MBV (OceanBank cũ)' },
  { bin: '970408', ma: 'GPB', ten: 'GPBank' },
  { bin: '970446', ma: 'COOPBANK', ten: 'Co-opBank' },
  { bin: '546034', ma: 'CAKE', ten: 'CAKE by VPBank' },
  { bin: '546035', ma: 'UBANK', ten: 'Ubank by VPBank' },
  { bin: '970424', ma: 'SHBVN', ten: 'Shinhan Bank' },
  { bin: '970457', ma: 'WVN', ten: 'Woori Bank' },
  { bin: '970458', ma: 'UOB', ten: 'UOB Việt Nam' },
  { bin: '458761', ma: 'HSBC', ten: 'HSBC Việt Nam' },
  { bin: '970410', ma: 'SCVN', ten: 'Standard Chartered' },
  { bin: '970439', ma: 'PBVN', ten: 'Public Bank' },
  { bin: '422589', ma: 'CIMB', ten: 'CIMB Việt Nam' },
  { bin: '970434', ma: 'IVB', ten: 'Indovina Bank' },
  { bin: '970421', ma: 'VRB', ten: 'VRB (Việt - Nga)' },
];

export function crc16(s: string): string {
  let crc = 0xffff;
  for (const b of new TextEncoder().encode(s)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const truong = (id: string, giaTri: string) => {
  if (giaTri.length > 99) throw new Error(`Trường ${id} dài quá 99 ký tự`);
  return id + String(giaTri.length).padStart(2, '0') + giaTri;
};

/** Nội dung chuyển khoản: bỏ dấu, chỉ giữ chữ, số, khoảng trắng (nhiều ngân hàng không nhận ký tự khác) */
export function chuanNoiDung(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

export type ThongTinVietQR = { bin: string; soTk: string; soTien?: number; noiDung?: string; theNganHang?: boolean };

export function taoVietQR({ bin, soTk, soTien, noiDung, theNganHang }: ThongTinVietQR): string {
  if (!/^\d{6}$/.test(bin)) throw new Error('Mã ngân hàng (BIN) phải gồm 6 chữ số');
  if (!/^[0-9A-Za-z]{4,19}$/.test(soTk)) throw new Error('Số tài khoản gồm 4 đến 19 chữ hoặc số, không có dấu cách');
  const coTien = soTien !== undefined && soTien > 0;
  if (coTien && (!Number.isInteger(soTien) || String(soTien).length > 13)) throw new Error('Số tiền không hợp lệ');
  const nguoiNhan = truong('00', bin) + truong('01', soTk);
  const tk = truong('00', 'A000000727') + truong('01', nguoiNhan) + truong('02', theNganHang ? 'QRIBFTTC' : 'QRIBFTTA');
  const nd = chuanNoiDung(noiDung ?? '');
  let s =
    truong('00', '01') +
    truong('01', coTien ? '12' : '11') +
    truong('38', tk) +
    truong('53', '704') +
    (coTien ? truong('54', String(soTien)) : '') +
    truong('58', 'VN') +
    (nd ? truong('62', truong('08', nd)) : '');
  s += '6304';
  return s + crc16(s);
}

export type TLV = { id: string; giaTri: string };

/** Tách chuỗi EMVCo thành các trường. Lỗi cấu trúc thì ném lỗi. */
export function docTLV(s: string): TLV[] {
  const ra: TLV[] = [];
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const dai = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(s.slice(i + 2, i + 4)) || i + 4 + dai > s.length) throw new Error(`Sai cấu trúc ở vị trí ${i}`);
    ra.push({ id, giaTri: s.slice(i + 4, i + 4 + dai) });
    i += 4 + dai;
  }
  return ra;
}

export type KetQuaKiem = { hopLe: boolean; loi: string[]; bin?: string; soTk?: string; soTien?: number; noiDung?: string; crc?: string };

/** Giải mã lại chuỗi VietQR, đối chiếu cấu trúc tag và CRC */
export function kiemVietQR(s: string): KetQuaKiem {
  const loi: string[] = [];
  let ds: TLV[];
  try {
    ds = docTLV(s);
  } catch (e) {
    return { hopLe: false, loi: [String((e as Error).message)] };
  }
  const lay = (id: string) => ds.find((t) => t.id === id)?.giaTri;
  if (lay('00') !== '01') loi.push('Thiếu trường 00 = 01');
  if (!['11', '12'].includes(lay('01') ?? '')) loi.push('Trường 01 phải là 11 hoặc 12');
  const t38 = lay('38');
  let bin: string | undefined, soTk: string | undefined;
  if (!t38) loi.push('Thiếu trường 38 (tài khoản nhận)');
  else {
    try {
      const con = docTLV(t38);
      if (con.find((t) => t.id === '00')?.giaTri !== 'A000000727') loi.push('Trường 38.00 phải là A000000727');
      const nn = con.find((t) => t.id === '01')?.giaTri;
      const dv = con.find((t) => t.id === '02')?.giaTri;
      if (!nn) loi.push('Thiếu trường 38.01');
      else {
        const c2 = docTLV(nn);
        bin = c2.find((t) => t.id === '00')?.giaTri;
        soTk = c2.find((t) => t.id === '01')?.giaTri;
        if (!bin || !/^\d{6}$/.test(bin)) loi.push('BIN ngân hàng sai');
        if (!soTk) loi.push('Thiếu số tài khoản');
      }
      if (!['QRIBFTTA', 'QRIBFTTC'].includes(dv ?? '')) loi.push('Mã dịch vụ 38.02 sai');
    } catch (e) {
      loi.push(`Trường 38: ${(e as Error).message}`);
    }
  }
  if (lay('53') !== '704') loi.push('Tiền tệ 53 phải là 704 (VND)');
  if (lay('58') !== 'VN') loi.push('Quốc gia 58 phải là VN');
  const tien = lay('54');
  if ((lay('01') === '12') !== Boolean(tien)) loi.push('Trường 01 không khớp với việc có số tiền');
  let noiDung: string | undefined;
  const t62 = lay('62');
  if (t62) {
    try {
      noiDung = docTLV(t62).find((t) => t.id === '08')?.giaTri;
    } catch (e) {
      loi.push(`Trường 62: ${(e as Error).message}`);
    }
  }
  const cuoi = ds[ds.length - 1];
  if (cuoi?.id !== '63' || cuoi.giaTri.length !== 4) loi.push('Trường 63 (CRC) phải ở cuối và dài 4 ký tự');
  else if (crc16(s.slice(0, -4)) !== cuoi.giaTri) loi.push('CRC không khớp');
  return { hopLe: !loi.length, loi, bin, soTk, soTien: tien ? Number(tien) : undefined, noiDung, crc: cuoi?.giaTri };
}
