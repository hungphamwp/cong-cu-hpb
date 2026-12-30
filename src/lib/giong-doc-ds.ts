// Giọng đọc Piper tiếng Việt và chữ mẫu của công cụ tạo giọng đọc.
// Chỉ dùng vais1000-medium: sinh âm thanh thật rồi chép lại bằng whisper thì gần như đúng hết,
// dữ liệu huấn luyện theo giấy phép CC BY 4.0. 2 giọng Piper tiếng Việt còn lại (25hours_single, vivos)
// đọc sai dấu nhiều và giấy phép không rõ hoặc phi thương mại nên đã bỏ.

export interface GiongDoc {
  /** mã giọng trong kho Piper */
  ma: string;
  ten: string;
  moTa: string;
  /** dung lượng mô hình phải tải lần đầu (byte) */
  dungLuong: number;
  /** địa chỉ file mô hình .onnx trên kho công khai (file cấu hình là url + ".json") */
  url: string;
  /** số thứ tự người đọc, chỉ dùng với mô hình có nhiều người đọc */
  nguoi?: number;
}

const KHO = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main/vi/vi_VN';
/** tên kho lưu mô hình trong trình duyệt (Cache API), dùng chung với luồng phụ */
export const TEN_KHO = 'hpb-giong-doc';

export const GIONG: GiongDoc[] = [
  { ma: 'vi_VN-vais1000-medium', ten: 'Giọng nữ miền Bắc', moTa: 'Rõ chữ, đúng dấu', dungLuong: 63201294, url: `${KHO}/vais1000/medium/vi_VN-vais1000-medium.onnx` },
];

export const GIONG_MAC_DINH = 'vi_VN-vais1000-medium';
export const TOI_DA_KY_TU = 20000;
/** từ số ký tự này trở lên thì nhắc là sẽ đọc lâu */
export const CANH_BAO_KY_TU = 6000;

/** Thông số đọc. Thanh trượt trên trang đổi trực tiếp các giá trị này. */
export interface ThongSoDoc {
  tocDo: number;
  /** bán cung, −6 đến +6 */
  caoDo: number;
  /** noise_scale của Piper: thấp thì đều đều, cao thì biểu cảm */
  bieuCam: number;
  /** noise_w của Piper: thấp thì nhịp đều, cao thì nhịp tự do */
  deuNhip: number;
  /** khoảng nghỉ (ms) */
  nghiPhay: number;
  nghiCau: number;
  nghiDoan: number;
}

export interface PhongCach {
  ma: string;
  ten: string;
  moTa: string;
  icon: string;
  thongSo: ThongSoDoc;
}

export const PHONG_CACH: PhongCach[] = [
  { ma: 'tu-nhien', ten: 'Tự nhiên', moTa: 'Đọc vừa phải, hợp đa số nội dung', icon: 'ph:user-sound', thongSo: { tocDo: 1, caoDo: 0, bieuCam: 0.667, deuNhip: 0.8, nghiPhay: 250, nghiCau: 500, nghiDoan: 900 } },
  { ma: 'tin-tuc', ten: 'Tin tức', moTa: 'Nhanh, đều, dứt khoát', icon: 'ph:newspaper', thongSo: { tocDo: 1.1, caoDo: 0, bieuCam: 0.45, deuNhip: 0.55, nghiPhay: 180, nghiCau: 380, nghiDoan: 700 } },
  { ma: 'ke-chuyen', ten: 'Kể chuyện', moTa: 'Chậm, trầm, nghỉ dài', icon: 'ph:book-open-text', thongSo: { tocDo: 0.9, caoDo: -1, bieuCam: 0.8, deuNhip: 0.9, nghiPhay: 350, nghiCau: 750, nghiDoan: 1200 } },
  { ma: 'quang-cao', ten: 'Quảng cáo sôi nổi', moTa: 'Nhanh, cao giọng, biểu cảm', icon: 'ph:megaphone', thongSo: { tocDo: 1.2, caoDo: 2, bieuCam: 0.85, deuNhip: 1, nghiPhay: 140, nghiCau: 300, nghiDoan: 550 } },
  { ma: 'huong-dan', ten: 'Hướng dẫn chậm rãi', moTa: 'Chậm, rõ từng ý', icon: 'ph:chalkboard-teacher', thongSo: { tocDo: 0.8, caoDo: 0, bieuCam: 0.55, deuNhip: 0.7, nghiPhay: 400, nghiCau: 850, nghiDoan: 1300 } },
];
export const PHONG_CACH_MAC_DINH = 'tu-nhien';

/** Câu dùng cho nút nghe thử của từng giọng */
export const CAU_NGHE_THU = 'Xin chào, đây là giọng đọc thử của bộ công cụ làm content miễn phí.';

export const CHU_MAU = `Xin chào các bạn, hôm nay mình giới thiệu mẫu bình giữ nhiệt mới của cửa hàng.
Bình nặng 0,5 kg, giữ nóng 12 giờ, giá 350.000đ và đang giảm 20% đến hết ngày 15/03/2026.
Cửa hàng ở TP.HCM giao trong bán kính 10 km, mở cửa từ 8h30 mỗi ngày.`;
