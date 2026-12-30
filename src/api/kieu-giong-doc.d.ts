// Kiểu TypeScript của thư viện giọng đọc HPB (https://giongdoc.hmarketing.vn/api/giong-doc.js).
// Dùng: import type { MayDoc } from 'https://giongdoc.hmarketing.vn/api/v1/giong-doc.js'; hoặc chép file này vào dự án.

/** Phiên bản bộ thư viện */
export declare const PHIEN_BAN: string;

export type ChatLuong = 'cao' | 'tiet-kiem';
export type MaPhongCach = 'tu-nhien' | 'tin-tuc' | 'ke-chuyen' | 'quang-cao' | 'huong-dan';
export type MaLoi = 'trinh-duyet' | 'mang' | 'bo-nho' | 'chu' | 'giong' | 'am-mau' | 'da-huy' | 'da-giai-phong';

/** Lỗi của thư viện: `message` là câu tiếng Việt đưa thẳng cho người dùng xem được, `ma` để lập trình viên rẽ nhánh */
export declare class LoiGiongDoc extends Error {
  ma: MaLoi;
  constructor(ma: MaLoi, thongBao: string, goc?: unknown);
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

/**
 * Tạo máy đọc: dựng luồng phụ, tải mô hình (lần đầu khoảng 229 đến 538 MB, các lần sau lấy trong bộ nhớ trình duyệt) và khởi động.
 * @example
 * const may = await taoMayDoc({ chatLuong: 'tiet-kiem', onTienDo: (t) => console.log(t.giai, t.phanTram) });
 */
export declare function taoMayDoc(tuyChon?: TuyChonTao): Promise<MayDoc>;

declare const _default: { taoMayDoc: typeof taoMayDoc; PHIEN_BAN: string; LoiGiongDoc: typeof LoiGiongDoc };
export default _default;
