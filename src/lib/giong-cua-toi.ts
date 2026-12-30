// "Giọng của tôi": giọng nhân bản bằng VieNeu, lưu trong IndexedDB của trình duyệt
// (x-vector 192 chiều, mã giọng mẫu MOSS và đoạn âm mẫu để nghe lại). Không gửi đi đâu, xoá dữ liệu trình duyệt là mất.

export interface GiongCuaToi {
  id: string;
  ten: string;
  /** thời điểm tạo (ms) */
  luc: number;
  emb: number[];
  codes: number[];
  /** số giây âm mẫu đã dùng */
  giay: number;
  /** đoạn âm mẫu (WAV) để nghe lại */
  mau?: Blob;
}

const TEN_CSDL = 'hpb-giong-cua-toi';
const KHO = 'giong';

let moSan: Promise<IDBDatabase> | null = null;
function mo(): Promise<IDBDatabase> {
  moSan ??= new Promise<IDBDatabase>((xong, hong) => {
    const yc = indexedDB.open(TEN_CSDL, 1);
    yc.onupgradeneeded = () => {
      const db = yc.result;
      if (!db.objectStoreNames.contains(KHO)) db.createObjectStore(KHO, { keyPath: 'id' });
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

export async function dsGiongCuaToi(): Promise<GiongCuaToi[]> {
  const db = await mo();
  const tat = (await cho(db.transaction(KHO).objectStore(KHO).getAll())) as GiongCuaToi[];
  return tat.sort((a, b) => a.luc - b.luc);
}

export async function luuGiongCuaToi(g: GiongCuaToi): Promise<void> {
  const db = await mo();
  await cho(db.transaction(KHO, 'readwrite').objectStore(KHO).put(g));
}

export async function xoaGiongCuaToi(id: string): Promise<void> {
  const db = await mo();
  await cho(db.transaction(KHO, 'readwrite').objectStore(KHO).delete(id));
}
