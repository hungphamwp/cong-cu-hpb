// Lịch sử giọng đọc: lưu 20 bản gần nhất trong IndexedDB của trình duyệt (chữ, thông số, âm thanh, phụ đề).
// Không gửi đi đâu, xoá dữ liệu trình duyệt là mất.

export interface BanLichSu {
  id: string;
  /** thời điểm tạo (ms) */
  luc: number;
  chu: string;
  thongSo: Record<string, unknown>;
  tenFile: string;
  thoiLuong: number;
  tanSo: number;
  /** từng kênh âm thanh, PCM 16 bit */
  kenh: ArrayBuffer[];
  srt: string;
}

const TEN_CSDL = 'hpb-giong-doc-lich-su';
const KHO = 'ban';
export const TOI_DA_LICH_SU = 20;

let moSan: Promise<IDBDatabase> | null = null;
function mo(): Promise<IDBDatabase> {
  moSan ??= new Promise<IDBDatabase>((xong, hong) => {
    const yc = indexedDB.open(TEN_CSDL, 1);
    yc.onupgradeneeded = () => {
      const db = yc.result;
      if (!db.objectStoreNames.contains(KHO)) db.createObjectStore(KHO, { keyPath: 'id' }).createIndex('luc', 'luc');
    };
    yc.onsuccess = () => xong(yc.result);
    yc.onerror = () => hong(yc.error ?? new Error('indexeddb'));
  });
  moSan.catch(() => (moSan = null));
  return moSan;
}

function cho<T>(yc: IDBRequest<T>): Promise<T> {
  return new Promise((xong, hong) => {
    yc.onsuccess = () => xong(yc.result);
    yc.onerror = () => hong(yc.error ?? new Error('indexeddb'));
  });
}

/** Danh sách mới nhất trước. Chỉ lấy thông tin, không lấy âm thanh cho nhẹ */
export async function dsLichSu(): Promise<Omit<BanLichSu, 'kenh'>[]> {
  const db = await mo();
  const tat = (await cho(db.transaction(KHO).objectStore(KHO).getAll())) as BanLichSu[];
  return tat.sort((a, b) => b.luc - a.luc).map(({ kenh: _bo, ...con }) => con);
}

export async function layBan(id: string): Promise<BanLichSu | undefined> {
  const db = await mo();
  return (await cho(db.transaction(KHO).objectStore(KHO).get(id))) as BanLichSu | undefined;
}

/** Lưu (hoặc cập nhật nếu trùng id), rồi xoá bớt bản cũ quá 20 */
export async function luuBan(ban: BanLichSu): Promise<void> {
  const db = await mo();
  const gd = db.transaction(KHO, 'readwrite');
  const kho = gd.objectStore(KHO);
  kho.put(ban);
  const tat = (await cho(kho.index('luc').getAllKeys())) as IDBValidKey[];
  // khoá theo thứ tự luc tăng dần: bản cũ nằm đầu
  for (let i = 0; i < tat.length - TOI_DA_LICH_SU; i++) kho.delete(tat[i]);
  await new Promise<void>((xong, hong) => {
    gd.oncomplete = () => xong();
    gd.onerror = () => hong(gd.error ?? new Error('indexeddb'));
    gd.onabort = () => hong(gd.error ?? new Error('indexeddb'));
  });
}

export async function xoaBan(id: string): Promise<void> {
  const db = await mo();
  await cho(db.transaction(KHO, 'readwrite').objectStore(KHO).delete(id));
}

export async function xoaHet(): Promise<void> {
  const db = await mo();
  await cho(db.transaction(KHO, 'readwrite').objectStore(KHO).clear());
}
