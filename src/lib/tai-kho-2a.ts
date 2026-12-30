// Tải 1 file lớn từ kho công khai, có báo tiến độ, và lưu vào kho của trình duyệt (Cache API)
// để lần sau khỏi tải lại. Lưu không được (hết chỗ, chế độ ẩn danh) thì vẫn trả dữ liệu như thường.
export async function taiCoKho(url: string, tenKho: string, tienDo?: (da: number, tong: number) => void): Promise<ArrayBuffer> {
  const kho = 'caches' in globalThis ? await caches.open(tenKho).catch(() => null) : null;
  const co = await kho?.match(url);
  if (co) return co.arrayBuffer();
  const tl = await fetch(url);
  if (!tl.ok || !tl.body) throw new Error(`fetch ${tl.status}`);
  // file nén khi truyền thì Content-Length là cỡ đã nén, không khớp số byte đọc được: khi đó không báo tiến độ theo byte
  const tong = tl.headers.get('Content-Encoding') ? 0 : Number(tl.headers.get('Content-Length') ?? 0);
  const doc = tl.body.getReader();
  const manh: Uint8Array[] = [];
  let da = 0;
  for (;;) {
    const { done, value } = await doc.read();
    if (done) break;
    manh.push(value);
    da += value.length;
    tienDo?.(da, tong);
  }
  const duLieu = new Uint8Array(da);
  let vt = 0;
  for (const m of manh) {
    duLieu.set(m, vt);
    vt += m.length;
  }
  await kho?.put(url, new Response(duLieu, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {});
  return duLieu.buffer;
}
