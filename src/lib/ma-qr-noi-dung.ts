// Dựng chuỗi dữ liệu cho từng loại mã QR (vCard, email, SMS, Zalo, bản đồ, sự kiện lịch, Wi-Fi).

export const thoatWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

/** Thoát ký tự đặc biệt cho vCard và iCalendar */
const thoatV = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

export const chiSo = (s: string) => s.replace(/[^\d+]/g, '');

export type DanhThiep = {
  hoTen: string;
  chucDanh?: string;
  congTy?: string;
  sdt?: string;
  sdt2?: string;
  email?: string;
  web?: string;
  diaChi?: string;
  ghiChu?: string;
};

export function taoVCard(d: DanhThiep): string {
  const ten = d.hoTen.trim();
  if (!ten && !d.sdt?.trim() && !d.email?.trim()) return '';
  // tên Việt: tiếng cuối là tên, phần trước là họ và tên đệm
  const phan = ten.split(/\s+/).filter(Boolean);
  const tenRieng = phan.length > 1 ? phan[phan.length - 1] : ten;
  const ho = phan.length > 1 ? phan.slice(0, -1).join(' ') : '';
  const dong = ['BEGIN:VCARD', 'VERSION:3.0', `N:${thoatV(ho)};${thoatV(tenRieng)};;;`, `FN:${thoatV(ten || d.congTy || d.sdt || '')}`];
  if (d.congTy?.trim()) dong.push(`ORG:${thoatV(d.congTy.trim())}`);
  if (d.chucDanh?.trim()) dong.push(`TITLE:${thoatV(d.chucDanh.trim())}`);
  if (d.sdt && chiSo(d.sdt)) dong.push(`TEL;TYPE=CELL:${chiSo(d.sdt)}`);
  if (d.sdt2 && chiSo(d.sdt2)) dong.push(`TEL;TYPE=WORK:${chiSo(d.sdt2)}`);
  if (d.email?.trim()) dong.push(`EMAIL;TYPE=INTERNET:${d.email.trim()}`);
  if (d.web?.trim()) dong.push(`URL:${chuanLink(d.web)}`);
  if (d.diaChi?.trim()) dong.push(`ADR;TYPE=WORK:;;${thoatV(d.diaChi.trim())};;;;`);
  if (d.ghiChu?.trim()) dong.push(`NOTE:${thoatV(d.ghiChu.trim())}`);
  dong.push('END:VCARD');
  return dong.join('\n');
}

export function chuanLink(v: string): string {
  const t = v.trim();
  if (!t) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
}

export function taoEmail(den: string, tieuDe: string, noiDung: string): string {
  const d = den.trim();
  if (!d) return '';
  const q = [tieuDe.trim() && `subject=${encodeURIComponent(tieuDe.trim())}`, noiDung.trim() && `body=${encodeURIComponent(noiDung.trim())}`].filter(Boolean);
  return `mailto:${d}${q.length ? `?${q.join('&')}` : ''}`;
}

export function taoSms(sdt: string, noiDung: string): string {
  const so = chiSo(sdt);
  if (!so) return '';
  return `SMSTO:${so}:${noiDung.trim()}`;
}

export function taoZalo(sdt: string): string {
  const so = chiSo(sdt).replace(/^\+?84/, '0');
  return so ? `https://zalo.me/${so}` : '';
}

/** Đọc toạ độ từ "10.77, 106.70" hoặc từ link Google Maps có "@10.77,106.70" hay "q=10.77,106.70" */
export function docToaDo(s: string): { vi: number; kinh: number } | null {
  const t = s.trim();
  if (!t) return null;
  const m =
    t.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/) ??
    t.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/) ??
    t.match(/[?&](?:q|query|ll)=(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/) ??
    t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const vi = Number(m[1]);
  const kinh = Number(m[2]);
  if (!(Math.abs(vi) <= 90 && Math.abs(kinh) <= 180)) return null;
  return { vi, kinh };
}

export function taoBanDo(toaDo: { vi: number; kinh: number }, kieu: 'google' | 'geo'): string {
  const ll = `${toaDo.vi},${toaDo.kinh}`;
  return kieu === 'geo' ? `geo:${ll}` : `https://www.google.com/maps/search/?api=1&query=${ll}`;
}

/** "2026-12-24T19:00" (giờ máy người dùng) → "20261224T120000Z" */
function gioUTC(giaTri: string): string {
  const d = new Date(giaTri);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export type SuKien = { tieuDe: string; diaDiem?: string; batDau: string; ketThuc?: string; moTa?: string };

export function taoSuKien(s: SuKien): string {
  const bd = gioUTC(s.batDau);
  if (!s.tieuDe.trim() || !bd) return '';
  let kt = s.ketThuc ? gioUTC(s.ketThuc) : '';
  if (!kt || kt <= bd) kt = gioUTC(new Date(new Date(s.batDau).getTime() + 3600_000).toISOString());
  const dong = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `SUMMARY:${thoatV(s.tieuDe.trim())}`, `DTSTART:${bd}`, `DTEND:${kt}`];
  if (s.diaDiem?.trim()) dong.push(`LOCATION:${thoatV(s.diaDiem.trim())}`);
  if (s.moTa?.trim()) dong.push(`DESCRIPTION:${thoatV(s.moTa.trim())}`);
  dong.push('END:VEVENT', 'END:VCALENDAR');
  return dong.join('\n');
}

/** qr-code-styling 1.9 ghi mỗi ký tự thành 1 byte (cắt mất chữ có dấu), nên đổi trước sang chuỗi byte UTF-8 */
export function sangByteUtf8(s: string): string {
  let ra = '';
  for (const b of new TextEncoder().encode(s)) ra += String.fromCharCode(b);
  return ra;
}
