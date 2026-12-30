import { zipSync } from 'fflate';

/** Định dạng dung lượng kiểu Việt: 1,2 MB · 340 KB · 512 B */
export function dinhDangDungLuong(byte: number): string {
  const so = (n: number, le: number) =>
    n.toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: le });
  if (!Number.isFinite(byte) || byte < 0) return '0 B';
  if (byte < 1024) return `${Math.round(byte)} B`;
  const kb = byte / 1024;
  if (kb < 1000) return `${so(kb, kb < 100 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1000) return `${so(mb, mb < 100 ? 1 : 0)} MB`;
  return `${so(mb / 1024, 2)} GB`;
}

/** Tải 1 Blob về máy với tên file cho trước */
export function taiBlob(blob: Blob, ten: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = ten;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Tải nhiều file thành 1 file zip. Tên trùng sẽ tự thêm số. */
export async function taiZip(tep: { ten: string; blob: Blob }[], tenZip: string): Promise<void> {
  const daDung = new Set<string>();
  const duLieu: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const t of tep) {
    let ten = t.ten;
    const cham = ten.lastIndexOf('.');
    const goc = cham > 0 ? ten.slice(0, cham) : ten;
    const duoi = cham > 0 ? ten.slice(cham) : '';
    for (let i = 2; daDung.has(ten.toLowerCase()); i++) ten = `${goc}-${i}${duoi}`;
    daDung.add(ten.toLowerCase());
    // ảnh đã nén sẵn nên chỉ gói lại, không nén thêm
    duLieu[ten] = [new Uint8Array(await t.blob.arrayBuffer()), { level: 0 }];
  }
  const zip = zipSync(duLieu);
  taiBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), tenZip);
}

/** Đổi đuôi tên file: "anh.png" + "webp" → "anh.webp" */
export function doiDuoi(ten: string, duoi: string): string {
  const cham = ten.lastIndexOf('.');
  return `${cham > 0 ? ten.slice(0, cham) : ten}.${duoi}`;
}
