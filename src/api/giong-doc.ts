// Bộ thư viện "API giọng đọc" của HPB: đọc tiếng Việt bằng VieNeu-TTS v3 Turbo ngay trên trình duyệt của người dùng.
// Không có máy chủ API: file này, luồng phụ và dữ liệu giọng là file tĩnh trên giongdoc.hmarketing.vn,
// mô hình tải từ Hugging Face rồi lưu trong Cache Storage của trang gọi. Không cần khoá, không giới hạn lượt.
//
//   import { taoMayDoc } from 'https://giongdoc.hmarketing.vn/api/giong-doc.js';
//   const may = await taoMayDoc({ chatLuong: 'tiet-kiem' });
//   const { wav } = await may.doc('Xin chào các bạn.', { giong: 'truc-ly' });
//
// Mã lõi dùng chung với app Tạo giọng đọc: src/lib/vieneu-tho.ts (luồng phụ), src/lib/van-ban-giong.ts (tách câu, thẻ nghỉ),
// src/lib/am-thanh-giong.ts (chuẩn hoá độ lớn, WAV, MP3), src/lib/giong-cua-toi.ts (giọng nhân bản trong IndexedDB).
import { phanTich, taoSrt, type MucTuDien } from '../lib/van-ban-giong';
import { chinhAmLuong, sangFloat, taoWav, taoMp3 } from '../lib/am-thanh-giong';
import { dsGiongCuaToi, luuGiongCuaToi, xoaGiongCuaToi, type GiongCuaToi } from '../lib/giong-cua-toi';
import { PHONG_CACH } from '../lib/giong-doc-ds';

/** Phiên bản bộ thư viện */
export const PHIEN_BAN = '1.0.0';

/** Gốc tên miền phục vụ thư viện (lấy theo địa chỉ file này, không theo trang gọi) */
const GOC = new URL(import.meta.url).origin;
const TAN_SO = 48_000;
const TOI_DA_KY_TU = 20_000;
const NB_TOI_DA = 15;
const NB_TOI_THIEU = 3;

export type ChatLuong = 'cao' | 'tiet-kiem';
export type MaPhongCach = 'tu-nhien' | 'tin-tuc' | 'ke-chuyen' | 'quang-cao' | 'huong-dan';
export type MaLoi = 'trinh-duyet' | 'mang' | 'bo-nho' | 'chu' | 'giong' | 'am-mau' | 'da-huy' | 'da-giai-phong';

/** Lỗi của thư viện: `message` là câu tiếng Việt đưa thẳng cho người dùng xem được, `ma` để lập trình viên rẽ nhánh */
export class LoiGiongDoc extends Error {
  ma: MaLoi;
  constructor(ma: MaLoi, thongBao: string, goc?: unknown) {
    super(thongBao);
    this.name = 'LoiGiongDoc';
    this.ma = ma;
    if (goc !== undefined) (this as { cause?: unknown }).cause = goc;
  }
}

/** Tiến độ báo qua `onTienDo` */
export interface TienDo {
  /** 'tai': đang tải mô hình; 'khoi-dong': đang dựng mô hình; 'doc': đang đọc; 'nhan-ban': đang nghe giọng mẫu */
  giai: 'tai' | 'khoi-dong' | 'doc' | 'nhan-ban';
  /** 0 đến 100 */
  phanTram: number;
  /** số MB đã tải (khi giai = 'tai') */
  daMB?: number;
  /** tổng số MB cần tải (khi giai = 'tai') */
  tongMB?: number;
  /** câu đang đọc, đếm từ 1 (khi giai = 'doc') */
  cau?: number;
  tongCau?: number;
}

export interface TuyChonTao {
  /** 'cao' (mặc định, tải khoảng 538 MB lần đầu) hoặc 'tiet-kiem' (khoảng 229 MB, nhẹ máy hơn, chất lượng gần như nhau) */
  chatLuong?: ChatLuong;
  /** gọi mỗi khi có tiến độ tải hoặc khởi động */
  onTienDo?: (t: TienDo) => void;
}

/** 1 giọng trong danh sách */
export interface ThongTinGiong {
  /** mã dùng cho `doc({ giong })`, ví dụ "truc-ly"; giọng nhân bản có dạng "toi:<id>" */
  ma: string;
  ten: string;
  gioiTinh: 'nam' | 'nu';
  /** 'bac' | 'trung' | 'nam' | 'khac'; giọng nhân bản là 'khac' */
  mien: string;
  /** 'tre' | 'trung-nien' | 'lon-tuoi' */
  tuoi: string;
  /** chất giọng gợi ý, ví dụ "Tự nhiên", "Tin tức", "Kể chuyện" */
  phongCach: string;
  /** true với giọng nhân bản lưu trong trình duyệt */
  rieng: boolean;
}

export interface TuyChonDoc {
  /** mã giọng (xem `dsGiong()`), mặc định "hai-dang" */
  giong?: string;
  /** phong cách đọc: đặt sẵn tốc độ, cao độ và độ nghỉ. Mặc định 'tu-nhien' */
  phongCach?: MaPhongCach;
  /** 0,5 đến 2, ghi đè tốc độ của phong cách */
  tocDo?: number;
  /** −6 đến +6 bán cung, ghi đè cao độ của phong cách */
  caoDo?: number;
  /** ms nghỉ sau mỗi câu, ghi đè phong cách */
  nghiCau?: number;
  /** ms nghỉ sau mỗi đoạn (xuống dòng), ghi đè phong cách */
  nghiDoan?: number;
  /** từ điển phát âm riêng: [{ viet: 'HPB', doc: 'hát pê bê' }] */
  tuDien?: { viet: string; doc: string }[];
  /** true thì trả thêm `mp3` (128 kbps) */
  mp3?: boolean;
  /** huỷ giữa chừng (giữa 2 câu) */
  signal?: AbortSignal;
  onTienDo?: (t: TienDo) => void;
}

/** 1 dòng phụ đề, thời gian tính bằng giây */
export interface DongPhuDe {
  batDau: number;
  ketThuc: number;
  chu: string;
}

export interface KetQuaDoc {
  /** file WAV 16 bit 48 kHz 1 kênh */
  wav: Blob;
  /** file MP3 128 kbps, chỉ có khi gọi với `mp3: true` */
  mp3?: Blob;
  /** mẫu âm thanh 1 kênh, giá trị −1 đến 1 */
  amThanh: Float32Array;
  /** tần số lấy mẫu của `amThanh` (48000) */
  tanSo: number;
  /** thời lượng (giây) */
  thoiLuong: number;
  /** phụ đề theo từng câu */
  phuDe: DongPhuDe[];
  /** phụ đề dạng SRT, ghi thẳng ra file .srt được */
  srt: string;
}

export interface TuyChonNhanBan {
  /** tên hiện trong danh sách giọng */
  ten?: string;
  /** khử nhiễu giọng mẫu trước khi nhân bản (mặc định true, tải thêm khoảng 43 MB lần đầu) */
  khuNhieu?: boolean;
  onTienDo?: (t: TienDo) => void;
}

export interface GiongNhanBan {
  /** mã dùng cho `doc({ giong })`, dạng "toi:<id>" */
  ma: string;
  ten: string;
  /** số giây âm mẫu đã dùng */
  giay: number;
}

export interface MayDoc {
  /** chất lượng mô hình đang nạp */
  readonly chatLuong: ChatLuong;
  /** danh sách giọng: 157 giọng có sẵn và các giọng nhân bản đã lưu trong trình duyệt */
  dsGiong(): Promise<ThongTinGiong[]>;
  /** đọc 1 đoạn chữ, văn bản dài tự chia câu; trả WAV, mẫu âm thanh và phụ đề */
  doc(chu: string, tuyChon?: TuyChonDoc): Promise<KetQuaDoc>;
  /** nhân bản giọng từ file âm thanh 3 đến 15 giây (MP3, WAV, M4A…), lưu IndexedDB của trang gọi */
  nhanBan(file: Blob, tuyChon?: TuyChonNhanBan): Promise<GiongNhanBan>;
  /** xoá 1 giọng nhân bản */
  xoaGiong(ma: string): Promise<void>;
  /** dừng luồng phụ, giải phóng bộ nhớ mô hình; muốn đọc tiếp thì gọi lại taoMayDoc */
  huy(): void;
}

interface GiongGoc {
  ma: string;
  ten: string;
  gioi: 'nam' | 'nu';
  tuoi: string;
  mien: string;
  phongCach: string;
}
type DuLieuGiong = { emb: number[]; codes: number[] };

const LOI_MANG = 'Không tải được giọng đọc. Bạn kiểm tra kết nối mạng rồi thử lại nhé.';
const LOI_BO_NHO = 'Máy chưa chạy được giọng đọc, thường do thiếu bộ nhớ. Bạn đóng bớt thẻ rồi thử lại, hoặc dùng chất lượng "tiet-kiem".';

/** đổi lỗi thô của luồng phụ thành lỗi tiếng Việt */
function dichLoi(e: unknown): LoiGiongDoc {
  if (e instanceof LoiGiongDoc) return e;
  const thu = String((e as Error)?.message ?? e);
  if (/fetch|network|load|Failed to|NetworkError|404|403/i.test(thu)) return new LoiGiongDoc('mang', LOI_MANG, e);
  return new LoiGiongDoc('bo-nho', LOI_BO_NHO, e);
}

let dsGiongHua: Promise<{ macDinh: string; ds: GiongGoc[] }> | null = null;
function napDsGiong() {
  dsGiongHua ??= fetch(`${GOC}/giong-doc/vieneu/giong.json`).then((r) => {
    if (!r.ok) throw new Error(`fetch ${r.status}`);
    return r.json();
  });
  dsGiongHua.catch(() => (dsGiongHua = null));
  return dsGiongHua;
}

const duLieuHua = new Map<string, Promise<DuLieuGiong>>();
function napDuLieuGiong(ma: string): Promise<DuLieuGiong> {
  let h = duLieuHua.get(ma);
  if (!h) {
    h = fetch(`${GOC}/giong-doc/vieneu/du-lieu/${encodeURIComponent(ma)}.json`).then((r) => {
      if (!r.ok) throw new Error(`fetch ${r.status}`);
      return r.json();
    });
    h.catch(() => duLieuHua.delete(ma));
    duLieuHua.set(ma, h);
  }
  return h;
}

/** Dựng luồng phụ chạy máy đọc. Trình duyệt không cho tạo Worker thẳng từ tên miền khác nên dùng blob nhỏ import file luồng phụ. */
function taoLuong(): Worker {
  // địa chỉ đặt qua biến để Vite không coi đây là tài nguyên cần đóng gói
  const tenTep = 'may-doc-tho.js';
  const url = new URL(tenTep, import.meta.url).href;
  if (typeof location !== 'undefined' && new URL(url).origin === location.origin) return new Worker(url, { type: 'module' });
  const blob = new Blob([`import ${JSON.stringify(url)};`], { type: 'text/javascript' });
  const urlBlob = URL.createObjectURL(blob);
  const w = new Worker(urlBlob, { type: 'module' });
  setTimeout(() => URL.revokeObjectURL(urlBlob), 60_000);
  return w;
}

/**
 * Tạo máy đọc: dựng luồng phụ, tải mô hình (lần đầu khoảng 229 đến 538 MB, các lần sau lấy trong bộ nhớ trình duyệt) và khởi động.
 * @example
 * const may = await taoMayDoc({ chatLuong: 'tiet-kiem', onTienDo: (t) => console.log(t.giai, t.phanTram) });
 */
export async function taoMayDoc(tuyChon: TuyChonTao = {}): Promise<MayDoc> {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined' || typeof window === 'undefined')
    throw new LoiGiongDoc('trinh-duyet', 'Thư viện giọng đọc chỉ chạy trên trình duyệt (Chrome, Edge, Safari, Firefox bản mới). Phía máy chủ, bạn dùng gói Python VieNeu-TTS.');
  const chatLuong: ChatLuong = tuyChon.chatLuong === 'tiet-kiem' ? 'tiet-kiem' : 'cao';
  const dcx = chatLuong === 'tiet-kiem' ? 'int8' : 'fp32';

  let luong: Worker | null = taoLuong();
  let dangCho: { xong: (v: any) => void; hong: (e: unknown) => void } | null = null;
  let khiTai: ((da: number, tong: number) => void) | null = null;
  let khiDoc: ((khung: number, tran: number) => void) | null = null;
  let hang: Promise<unknown> = Promise.resolve();

  luong.onmessage = (e: MessageEvent) => {
    const t = e.data;
    if (t.loai === 'tai') return khiTai?.(t.da, t.tong);
    if (t.loai === 'dang-doc') return khiDoc?.(t.khung, t.tran);
    const c = dangCho;
    if (!c) return;
    dangCho = null;
    if (t.loai === 'loi') c.hong(new Error(t.thongBao));
    else c.xong(t);
  };
  luong.onerror = (e) => {
    e.preventDefault?.();
    const c = dangCho;
    dangCho = null;
    c?.hong(new Error(`load: ${e.message || 'không nạp được luồng phụ'}`));
  };

  /** gửi 1 việc cho luồng phụ, các việc chạy lần lượt */
  const hoi = <T>(tin: Record<string, unknown>, chuyen: Transferable[] = []): Promise<T> => {
    const p = hang.then(
      () =>
        new Promise<T>((xong, hong) => {
          if (!luong) return hong(new LoiGiongDoc('da-giai-phong', 'Máy đọc đã được giải phóng. Bạn gọi taoMayDoc() để tạo lại.'));
          dangCho = { xong, hong };
          luong.postMessage(tin, chuyen);
        }),
    );
    hang = p.catch(() => {});
    return p;
  };

  const baoTai = (cb?: (t: TienDo) => void) => (da: number, tong: number) => {
    if (da >= tong) cb?.({ giai: 'khoi-dong', phanTram: 100 });
    else cb?.({ giai: 'tai', phanTram: Math.min(100, (da / tong) * 100), daMB: Math.round(da / 1e5) / 10, tongMB: Math.round(tong / 1e5) / 10 });
  };

  try {
    khiTai = baoTai(tuyChon.onTienDo);
    tuyChon.onTienDo?.({ giai: 'khoi-dong', phanTram: 0 });
    await Promise.all([hoi({ loai: 'nap', doChinhXac: dcx }), napDsGiong()]);
    khiTai = null;
  } catch (e) {
    luong?.terminate();
    luong = null;
    throw dichLoi(e);
  }

  let rieng: GiongCuaToi[] | null = null;
  const giongRieng = async () => (rieng ??= await dsGiongCuaToi().catch(() => []));

  async function layGiong(ma: string): Promise<DuLieuGiong> {
    if (ma.startsWith('toi:')) {
      const g = (await giongRieng()).find((x) => `toi:${x.id}` === ma);
      if (!g) throw new LoiGiongDoc('giong', `Không thấy giọng nhân bản "${ma}" trong trình duyệt này. Giọng nhân bản chỉ lưu trên máy đã tạo ra nó.`);
      return { emb: g.emb, codes: g.codes };
    }
    const { ds } = await napDsGiong();
    if (!ds.some((g) => g.ma === ma)) throw new LoiGiongDoc('giong', `Không có giọng "${ma}". Gọi dsGiong() để xem các mã giọng.`);
    try {
      return await napDuLieuGiong(ma);
    } catch (e) {
      throw new LoiGiongDoc('mang', LOI_MANG, e);
    }
  }

  const may: MayDoc = {
    chatLuong,

    async dsGiong() {
      const { ds } = await napDsGiong();
      const coSan: ThongTinGiong[] = ds.map((g) => ({ ma: g.ma, ten: g.ten, gioiTinh: g.gioi, mien: g.mien, tuoi: g.tuoi, phongCach: g.phongCach, rieng: false }));
      const toi: ThongTinGiong[] = (await giongRieng()).map((g) => ({ ma: `toi:${g.id}`, ten: g.ten, gioiTinh: 'nam', mien: 'khac', tuoi: 'tre', phongCach: 'Giọng của tôi', rieng: true }));
      return [...coSan, ...toi];
    },

    async doc(chu, tc = {}) {
      if (typeof chu !== 'string' || !chu.trim()) throw new LoiGiongDoc('chu', 'Chưa có chữ để đọc. Bạn truyền 1 đoạn chữ tiếng Việt vào doc().');
      if (chu.length > TOI_DA_KY_TU) throw new LoiGiongDoc('chu', `Đoạn chữ dài ${chu.length.toLocaleString('vi-VN')} ký tự, tối đa ${TOI_DA_KY_TU.toLocaleString('vi-VN')} ký tự mỗi lần. Bạn chia nhỏ rồi gọi nhiều lần nhé.`);
      const pc = PHONG_CACH.find((p) => p.ma === (tc.phongCach ?? 'tu-nhien'));
      if (!pc) throw new LoiGiongDoc('chu', `Không có phong cách "${tc.phongCach}". Chọn 1 trong: ${PHONG_CACH.map((p) => p.ma).join(', ')}.`);
      const kep = (v: number | undefined, mac: number, nho: number, lon: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(lon, Math.max(nho, v)) : mac);
      const tocDo = kep(tc.tocDo, pc.thongSo.tocDo, 0.5, 2);
      const caoDo = kep(tc.caoDo, pc.thongSo.caoDo, -6, 6);
      const nghiCau = kep(tc.nghiCau, pc.thongSo.nghiCau, 0, 10_000);
      const nghiDoan = kep(tc.nghiDoan, pc.thongSo.nghiDoan, 0, 10_000);
      const tuDien: MucTuDien[] = (tc.tuDien ?? []).map((m) => ({ viet: String(m.viet ?? ''), doc: String(m.doc ?? ''), bat: true }));
      const ban = phanTich(chu, tuDien);
      if (!ban.muc.length) throw new LoiGiongDoc('chu', 'Đoạn chữ chưa có chữ hoặc số nào đọc được.');
      const maGiong = tc.giong ?? (await napDsGiong()).macDinh;
      const giong = await layGiong(maGiong);

      const tong = ban.muc.length;
      const manh: Int16Array[] = [];
      const phuDe: DongPhuDe[] = [];
      const lang = (ms: number) => new Int16Array(Math.max(0, Math.round((TAN_SO * ms) / 1000)));
      let vt = 0;
      const them = (p: Int16Array) => {
        manh.push(p);
        vt += p.length;
      };
      them(lang(ban.nghiDau));
      for (let i = 0; i < tong; i++) {
        if (tc.signal?.aborted) throw new LoiGiongDoc('da-huy', 'Đã huỷ đọc.');
        const m = ban.muc[i];
        tc.onTienDo?.({ giai: 'doc', phanTram: (i / tong) * 100, cau: i + 1, tongCau: tong });
        khiDoc = (khung, tran) => tc.onTienDo?.({ giai: 'doc', phanTram: ((i + Math.min(1, khung / Math.max(1, tran))) / tong) * 100, cau: i + 1, tongCau: tong });
        let kq: { pcm: Int16Array };
        try {
          kq = await hoi<{ pcm: Int16Array }>({ loai: 'doc', chu: m.tho, tocDo, caoDo, giong });
        } catch (e) {
          throw dichLoi(e);
        } finally {
          khiDoc = null;
        }
        const batDau = vt / TAN_SO;
        them(kq.pcm);
        phuDe.push({ batDau, ketThuc: vt / TAN_SO, chu: m.goc });
        const cuoi = i === tong - 1;
        them(lang(m.sau === 'the' ? m.msThe : cuoi ? 300 : m.sau === 'doan' ? nghiDoan : nghiCau));
      }
      const pcm = new Int16Array(vt);
      let o = 0;
      for (const p of manh) {
        pcm.set(p, o);
        o += p.length;
      }
      const amThanh = chinhAmLuong(sangFloat(pcm), TAN_SO, 'lufs', 1);
      const ketQua: KetQuaDoc = { wav: taoWav([amThanh], TAN_SO), amThanh, tanSo: TAN_SO, thoiLuong: amThanh.length / TAN_SO, phuDe, srt: taoSrt(phuDe) };
      if (tc.mp3) ketQua.mp3 = await taoMp3([amThanh], TAN_SO, 128);
      tc.onTienDo?.({ giai: 'doc', phanTram: 100, cau: tong, tongCau: tong });
      return ketQua;
    },

    async nhanBan(file, tc = {}) {
      if (!(file instanceof Blob) || !file.size) throw new LoiGiongDoc('am-mau', 'Chưa có file âm thanh. Bạn truyền 1 File hoặc Blob (MP3, WAV, M4A) dài 3 đến 15 giây.');
      if (file.size > 50 * 1024 * 1024) throw new LoiGiongDoc('am-mau', 'File nặng quá 50 MB. Bạn cắt lấy 5 đến 15 giây rồi thử lại nhé.');
      const mau = await giaiMaMau(file);
      const ten = (tc.ten ?? '').trim().slice(0, 60) || `Giọng của tôi ${(await giongRieng()).length + 1}`;
      khiTai = (da, t) => (da >= t ? tc.onTienDo?.({ giai: 'nhan-ban', phanTram: 50 }) : baoTai(tc.onTienDo)(da, t));
      tc.onTienDo?.({ giai: 'nhan-ban', phanTram: 0 });
      let kq: { emb: number[]; codes: number[]; giay: number };
      try {
        const pcm = mau.pcm.slice();
        kq = await hoi({ loai: 'nhan-ban', pcm, tanSo: mau.tanSo, khuNhieu: tc.khuNhieu !== false }, [pcm.buffer]);
      } catch (e) {
        const l = dichLoi(e);
        throw l.ma === 'mang' ? l : new LoiGiongDoc('am-mau', 'Chưa tạo được giọng từ đoạn âm này. Bạn thử đoạn khác rõ tiếng hơn, hoặc đóng bớt thẻ cho máy đỡ thiếu bộ nhớ nhé.', e);
      } finally {
        khiTai = null;
      }
      const moi: GiongCuaToi = {
        id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        ten,
        luc: Date.now(),
        emb: kq.emb,
        codes: kq.codes,
        giay: kq.giay,
        mau: taoWav([mau.pcm], mau.tanSo),
      };
      // không lưu được (ẩn danh, hết chỗ) thì giọng vẫn dùng được tới khi đóng trang
      await luuGiongCuaToi(moi).catch(() => {});
      (await giongRieng()).push(moi);
      tc.onTienDo?.({ giai: 'nhan-ban', phanTram: 100 });
      return { ma: `toi:${moi.id}`, ten, giay: kq.giay };
    },

    async xoaGiong(ma) {
      if (!ma.startsWith('toi:')) throw new LoiGiongDoc('giong', 'Chỉ xoá được giọng nhân bản (mã bắt đầu bằng "toi:").');
      const id = ma.slice(4);
      await xoaGiongCuaToi(id).catch(() => {});
      rieng = (await giongRieng()).filter((g) => g.id !== id);
    },

    huy() {
      luong?.terminate();
      luong = null;
      const c = dangCho;
      dangCho = null;
      c?.hong(new LoiGiongDoc('da-giai-phong', 'Máy đọc đã được giải phóng.'));
    },
  };
  return may;
}

/** giải mã file mẫu, gộp 1 kênh, bỏ lặng 2 đầu, giữ tối đa 15 giây (giống app) */
async function giaiMaMau(file: Blob): Promise<{ pcm: Float32Array; tanSo: number }> {
  let buf: AudioBuffer;
  try {
    const ctx = new OfflineAudioContext(1, 1, 48_000);
    buf = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch (e) {
    throw new LoiGiongDoc('am-mau', 'Không đọc được file âm thanh này. Bạn thử file MP3, WAV hoặc M4A khác nhé.', e);
  }
  const n = buf.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const k = buf.getChannelData(c);
    for (let i = 0; i < n; i++) mono[i] += k[i] / buf.numberOfChannels;
  }
  let dinh = 0;
  for (let i = 0; i < n; i++) dinh = Math.max(dinh, Math.abs(mono[i]));
  const nguong = dinh * 0.01;
  let dau = 0;
  let cuoi = n;
  while (dau < n && Math.abs(mono[dau]) < nguong) dau++;
  while (cuoi > dau && Math.abs(mono[cuoi - 1]) < nguong) cuoi--;
  dau = Math.max(0, dau - Math.round(buf.sampleRate * 0.1));
  cuoi = Math.min(n, cuoi + Math.round(buf.sampleRate * 0.1), dau + NB_TOI_DA * buf.sampleRate);
  const pcm = mono.slice(dau, cuoi);
  const giay = pcm.length / buf.sampleRate;
  if (dinh < 0.01) throw new LoiGiongDoc('am-mau', 'Đoạn âm gần như im lặng. Bạn kiểm tra lại file mẫu nhé.');
  if (giay < NB_TOI_THIEU) throw new LoiGiongDoc('am-mau', `Đoạn có tiếng chỉ dài ${giay.toFixed(1).replace('.', ',')} giây, cần ít nhất ${NB_TOI_THIEU} giây (nên 5 đến 15 giây).`);
  return { pcm, tanSo: buf.sampleRate };
}

export default { taoMayDoc, PHIEN_BAN, LoiGiongDoc };
