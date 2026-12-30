// MỘT danh sách duy nhất mọi công cụ. Thêm công cụ mới: thêm 1 mục ở đây,
// rồi tạo trang src/pages/<slug>/index.astro dùng layout TrangCongCu.
// File này phải thuần dữ liệu (không import gì) vì astro.config.mjs cũng đọc nó
// để sinh worker/ban-do.json. Link theo chế độ tên miền nằm ở src/data/duong-dan.ts

export type Nhom = 'anh' | 'chu' | 'giong-doc-am-thanh' | 'video' | 'ai-lap-trinh';

export interface CongCu {
  slug: string;
  /** subdomain riêng của công cụ khi lên web thật */
  tenMien: string;
  ten: string;
  /** 1 dòng mô tả, hiện trên thẻ và dưới H1 */
  moTa: string;
  nhom: Nhom;
  /** tên icon Phosphor, dạng "ph:ten-icon" */
  icon: string;
  tuKhoa: string[];
  sanSang: boolean;
}

/** Thứ tự nhóm trên trang chủ */
export const NHOM: { ma: Nhom; ten: string; moTa: string }[] = [
  { ma: 'anh', ten: 'Ảnh', moTa: 'Nén, đổi cỡ, tách nền, đóng logo, tạo mã QR.' },
  { ma: 'chu', ten: 'Chữ', moTa: 'Đếm ký tự cho từng nền tảng, nhắc chữ khi quay.' },
  { ma: 'giong-doc-am-thanh', ten: 'Giọng đọc và âm thanh', moTa: 'Biến chữ thành giọng đọc tiếng Việt.' },
  { ma: 'video', ten: 'Video', moTa: 'Cắt video, tách âm thanh, tạo phụ đề.' },
  { ma: 'ai-lap-trinh', ten: 'AI và lập trình', moTa: 'Đếm token, tính chi phí AI, dựng prompt, tạo file quy tắc cho AI agent, favicon cho web.' },
];

export const CONG_CU: CongCu[] = [
  {
    slug: 'dem-ky-tu',
    tenMien: 'demchu.hmarketing.vn',
    ten: 'Đếm ký tự, đếm từ',
    moTa: 'Đếm ký tự, từ, câu, giới hạn Facebook, TikTok, SEO; xem mật độ từ khoá, đổi chữ hoa thường, tìm và thay.',
    nhom: 'chu',
    icon: 'ph:text-aa',
    tuKhoa: ['đếm chữ', 'đếm số từ', 'word counter', 'giới hạn ký tự', 'tiêu đề seo', 'caption', 'mô tả tiktok', 'mật độ từ khoá', 'chữ hoa', 'bỏ dấu', 'tìm và thay'],
    sanSang: true,
  },
  {
    slug: 'tao-ma-qr',
    tenMien: 'maqr.hmarketing.vn',
    ten: 'Tạo mã QR có logo',
    moTa: 'Tạo mã QR cho link, chuyển khoản VietQR, Wi-Fi, danh thiếp, Zalo; đổi màu, chèn logo, thêm khung chữ.',
    nhom: 'anh',
    icon: 'ph:qr-code',
    tuKhoa: ['qr code', 'mã vạch', 'quét mã', 'qr wifi', 'qr link', 'qr zalo', 'vietqr', 'qr chuyển khoản', 'qr ngân hàng', 'vcard', 'danh thiếp'],
    sanSang: true,
  },
  {
    slug: 'nen-anh',
    tenMien: 'nenanh.hmarketing.vn',
    ten: 'Nén ảnh, đổi định dạng',
    moTa: 'Giảm dung lượng nhiều ảnh cùng lúc, đổi sang JPG, WebP, PNG.',
    nhom: 'anh',
    icon: 'ph:arrows-in',
    tuKhoa: ['giảm dung lượng ảnh', 'nén hình', 'đổi đuôi ảnh', 'jpg', 'png', 'webp', 'heic', 'tối ưu ảnh'],
    sanSang: true,
  },
  {
    slug: 'doi-co-anh',
    tenMien: 'coanh.hmarketing.vn',
    ten: 'Đổi cỡ ảnh theo mạng xã hội',
    moTa: 'Đổi cỡ nhiều ảnh theo 17 mẫu Facebook, TikTok, YouTube, tải zip.',
    nhom: 'anh',
    icon: 'ph:crop',
    tuKhoa: ['resize ảnh', 'cắt ảnh', 'kích thước ảnh facebook', 'ảnh bìa', 'thumbnail', 'story', 'reels', 'ảnh đại diện'],
    sanSang: true,
  },
  {
    slug: 'tach-nen-anh',
    tenMien: 'tachnen.hmarketing.vn',
    ten: 'Tách nền, thay nền ảnh',
    moTa: 'Xoá phông ảnh sản phẩm, chân dung, thay nền, làm ảnh thẻ.',
    nhom: 'anh',
    icon: 'ph:selection-background',
    tuKhoa: ['xoá phông', 'xoá nền', 'remove background', 'ảnh sản phẩm', 'nền trắng'],
    sanSang: true,
  },
  {
    slug: 'dong-logo-anh',
    tenMien: 'donglogo.hmarketing.vn',
    ten: 'Đóng logo hàng loạt lên ảnh',
    moTa: 'Chèn logo và chữ bản quyền lên nhiều ảnh trong 1 lần.',
    nhom: 'anh',
    icon: 'ph:stamp',
    tuKhoa: ['watermark', 'chèn logo', 'đóng dấu ảnh', 'bản quyền ảnh'],
    sanSang: true,
  },
  {
    slug: 'anh-trich-dan',
    tenMien: 'trichdan.hmarketing.vn',
    ten: 'Tạo ảnh trích dẫn',
    moTa: 'Biến câu nói thành ảnh đăng mạng xã hội, làm hàng loạt.',
    nhom: 'anh',
    icon: 'ph:quotes',
    tuKhoa: ['quote', 'ảnh câu nói', 'ảnh chữ', 'status'],
    sanSang: true,
  },
  {
    slug: 'ghep-anh-truoc-sau',
    tenMien: 'truocsau.hmarketing.vn',
    ten: 'Ghép ảnh trước và sau',
    moTa: 'Ghép 2 ảnh so sánh trước và sau, xuất ảnh và GIF.',
    nhom: 'anh',
    icon: 'ph:square-split-horizontal',
    tuKhoa: ['before after', 'so sánh ảnh', 'ghép 2 ảnh', 'spa', 'nha khoa'],
    sanSang: true,
  },
  {
    slug: 'may-nhac-chu',
    tenMien: 'nhacchu.hmarketing.vn',
    ten: 'Máy nhắc chữ khi quay video',
    moTa: 'Chữ tự cuộn để nhìn ống kính khi quay, cuộn theo giọng nói.',
    nhom: 'chu',
    icon: 'ph:scroll',
    tuKhoa: ['teleprompter', 'nhắc lời', 'kịch bản', 'quay video'],
    sanSang: true,
  },
  {
    slug: 'tao-giong-doc',
    tenMien: 'giongdoc.hmarketing.vn',
    ten: 'Tạo giọng đọc tiếng Việt',
    moTa: 'Chữ thành giọng đọc: 158 giọng nam, nữ 3 miền + nhân bản giọng, 5 phong cách, nhạc nền, tải MP3 kèm phụ đề.',
    nhom: 'giong-doc-am-thanh',
    icon: 'ph:waveform',
    tuKhoa: ['text to speech', 'tts', 'chuyển văn bản thành giọng nói', 'lồng tiếng', 'mp3', 'nhân bản giọng', 'clone giọng', 'giọng miền nam', 'vieneu'],
    sanSang: true,
  },
  {
    slug: 'tao-phu-de',
    tenMien: 'phude.hmarketing.vn',
    ten: 'Tạo phụ đề từ video',
    moTa: 'Nhận giọng nói thành phụ đề, xuất SRT hoặc video có phụ đề cứng.',
    nhom: 'video',
    icon: 'ph:closed-captioning',
    tuKhoa: ['sub', 'subtitle', 'srt', 'chép lời', 'caption video'],
    sanSang: true,
  },
  {
    slug: 'cat-video',
    tenMien: 'catvideo.hmarketing.vn',
    ten: 'Cắt video, tách âm thanh, đổi sang GIF',
    moTa: 'Cắt nhiều đoạn video, khung 9:16, tách MP3 hoặc xuất GIF.',
    nhom: 'video',
    icon: 'ph:scissors',
    tuKhoa: ['cắt clip', 'tách nhạc', 'mp3 từ video', 'video sang gif', 'ảnh động'],
    sanSang: true,
  },
  {
    slug: 'tao-prompt',
    tenMien: 'prompt.hmarketing.vn',
    ten: 'Dựng prompt AI và kho mẫu',
    moTa: 'Dựng prompt theo khung chuẩn cho ChatGPT, Claude, Gemini; 46 mẫu tiếng Việt, biến {{...}}, chấm điểm, lưu dùng lại.',
    nhom: 'ai-lap-trinh',
    icon: 'ph:sparkle',
    tuKhoa: ['prompt', 'câu lệnh ai', 'viết prompt', 'prompt chatgpt', 'prompt claude', 'prompt gemini', 'prompt mẫu', 'thư viện prompt', 'prompt engineering', 'vibe code', 'prompt tạo ảnh', 'prompt video ai', 'few-shot', 'thẻ xml'],
    sanSang: true,
  },
  {
    slug: 'tao-favicon',
    tenMien: 'favicon.hmarketing.vn',
    ten: 'Tạo favicon và ảnh chia sẻ cho web',
    moTa: 'Tạo favicon từ logo, chữ, emoji: đủ bộ ICO, PNG, Apple, Android, manifest, mã HTML; làm ảnh chia sẻ Open Graph 1200×630.',
    nhom: 'ai-lap-trinh',
    icon: 'ph:app-window',
    tuKhoa: ['favicon', 'favicon.ico', 'icon web', 'apple touch icon', 'android chrome', 'site.webmanifest', 'pwa', 'maskable', 'og image', 'open graph', 'ảnh chia sẻ', 'thumbnail link', 'meta og', 'twitter card'],
    sanSang: true,
  },
  {
    slug: 'dem-token',
    tenMien: 'demtoken.hmarketing.vn',
    ten: 'Đếm token, tính chi phí AI',
    moTa: 'Đếm token GPT, DeepSeek, ước tính Claude, Gemini; xem từng token, tính chi phí mỗi lượt, mỗi tháng ra USD và VND.',
    nhom: 'ai-lap-trinh',
    icon: 'ph:coins',
    tuKhoa: ['token counter', 'đếm token', 'tokenizer', 'tiktoken', 'o200k', 'chi phí api', 'giá gpt', 'giá claude', 'giá gemini', 'giá deepseek', 'cửa sổ ngữ cảnh', 'context window', 'tính tiền ai', 'chatgpt api', 'llm'],
    sanSang: true,
  },
  {
    slug: 'quy-tac-ai',
    tenMien: 'quytacai.hmarketing.vn',
    ten: 'Tạo file quy tắc cho AI agent',
    moTa: 'Điền vài bước là có CLAUDE.md, AGENTS.md, quy tắc Cursor, Copilot, Gemini, Windsurf; xem trước, sửa, tải zip.',
    nhom: 'ai-lap-trinh',
    icon: 'ph:robot',
    tuKhoa: ['claude.md', 'agents.md', 'cursor rules', 'mdc', 'copilot instructions', 'gemini.md', 'windsurf rules', 'vibe code', 'lập trình bằng ai', 'prompt hệ thống', 'claude code', 'codex', 'quy tắc dự án', 'ai agent'],
    sanSang: true,
  },
];

/** Tên miền của trang danh mục (trang chủ) */
export const TEN_MIEN_DANH_MUC = 'congcu.hmarketing.vn';

export const timCongCu = (slug: string): CongCu => {
  const c = CONG_CU.find((x) => x.slug === slug);
  if (!c) throw new Error(`Chưa khai báo công cụ "${slug}" trong src/data/cong-cu.ts`);
  return c;
};

/** Địa chỉ thật của công cụ trên subdomain riêng: https://<tenMien>/ */
export const urlCongCu = (slug: string): string => `https://${timCongCu(slug).tenMien}/`;

export const tenNhom = (ma: Nhom): string => NHOM.find((n) => n.ma === ma)?.ten ?? ma;

/** 4 công cụ gợi ý: cùng nhóm trước, cái đã dùng được trước */
export const congCuKhac = (slug: string, soLuong = 4): CongCu[] => {
  const hienTai = timCongCu(slug);
  const diem = (c: CongCu) => (c.nhom === hienTai.nhom ? 0 : 2) + (c.sanSang ? 0 : 1);
  return CONG_CU.filter((c) => c.slug !== slug)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => diem(a.c) - diem(b.c) || a.i - b.i)
    .slice(0, soLuong)
    .map((x) => x.c);
};

/** Ứng dụng lớn có mã nguồn và tên miền riêng, chỉ hiện ở trang hệ sinh thái */
export interface UngDungKhac {
  ma: string;
  /** tên ảnh trong /anh/dau-trang và /anh/ung-dung */
  anh: string;
  tenNgan: string;
  url: string;
  ten: string;
  moTa: string;
  icon: string;
  tuKhoa: string[];
}
export const UNG_DUNG_KHAC: UngDungKhac[] = [
  {
    ma: 'video-ban-do',
    anh: 'video-bds',
    tenNgan: 'Video bất động sản',
    url: 'https://videobds.hmarketing.vn/',
    ten: 'Dựng video bất động sản trên bản đồ',
    moTa: 'Bay trên bản đồ vệ tinh, khoanh ranh đất, vẽ tuyến đường tới tiện ích rồi xuất video dọc MP4.',
    icon: 'ph:map-trifold',
    tuKhoa: ['video bất động sản', 'bản đồ vệ tinh', 'nhà đất', 'môi giới', 'video dự án', 'ranh đất'],
  },
  {
    ma: 'video-chu-dong',
    anh: 'video-chu-dong',
    tenNgan: 'Video chữ động',
    url: 'https://chudong.hmarketing.vn/',
    ten: 'Video chữ động kiểu TikTok bất động sản',
    moTa: 'Thêm video người nói, app tự tách người để chữ khối nằm sau lưng, phụ đề chạy theo lời, số tiền nhảy số. Chỉnh trên dòng thời gian rồi xuất MP4.',
    icon: 'ph:text-aa',
    tuKhoa: ['video chữ động', 'chữ sau lưng', 'phụ đề tự động', 'tiktok bất động sản', 'môi giới', 'reels', 'capcut'],
  },
];

/** Tên ngắn dùng trong sơ đồ hệ sinh thái */
export const TEN_NGAN: Record<string, string> = {
  'dem-ky-tu': 'Đếm ký tự',
  'tao-ma-qr': 'Mã QR',
  'nen-anh': 'Nén ảnh',
  'doi-co-anh': 'Đổi cỡ ảnh',
  'tao-giong-doc': 'Giọng đọc',
  'tach-nen-anh': 'Tách nền',
  'tao-phu-de': 'Phụ đề',
  'dong-logo-anh': 'Đóng logo',
  'anh-trich-dan': 'Ảnh trích dẫn',
  'may-nhac-chu': 'Nhắc chữ',
  'cat-video': 'Cắt video',
  'ghep-anh-truoc-sau': 'Trước và sau',
  'video-ban-do': 'Video bản đồ',
  'tao-prompt': 'Dựng prompt',
  'tao-favicon': 'Favicon, ảnh OG',
  'dem-token': 'Đếm token',
  'quy-tac-ai': 'Quy tắc AI',
};
