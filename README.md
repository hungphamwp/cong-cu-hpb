# Bộ công cụ content miễn phí của HPB Media

16 công cụ làm ảnh, chữ, giọng đọc, video và AI bằng tiếng Việt, dùng ngay tại **https://congcu.hmarketing.vn**.

![Bộ công cụ HPB Media](public/og.png)

## Các công cụ

| Công cụ | Làm được gì |
| --- | --- |
| [Đếm ký tự, đếm từ](https://demchu.hmarketing.vn) | Đếm ký tự, từ, câu, giới hạn Facebook, TikTok, SEO; xem mật độ từ khoá, đổi chữ hoa thường, tìm và thay. |
| [Tạo mã QR có logo](https://maqr.hmarketing.vn) | Tạo mã QR cho link, chuyển khoản VietQR, Wi-Fi, danh thiếp, Zalo; đổi màu, chèn logo, thêm khung chữ. |
| [Nén ảnh, đổi định dạng](https://nenanh.hmarketing.vn) | Giảm dung lượng nhiều ảnh cùng lúc, đổi sang JPG, WebP, PNG. |
| [Đổi cỡ ảnh theo mạng xã hội](https://coanh.hmarketing.vn) | Đổi cỡ nhiều ảnh theo 17 mẫu Facebook, TikTok, YouTube, tải zip. |
| [Tách nền, thay nền ảnh](https://tachnen.hmarketing.vn) | Xoá phông ảnh sản phẩm, chân dung, thay nền, làm ảnh thẻ. |
| [Đóng logo hàng loạt lên ảnh](https://donglogo.hmarketing.vn) | Chèn logo và chữ bản quyền lên nhiều ảnh trong 1 lần. |
| [Tạo ảnh trích dẫn](https://trichdan.hmarketing.vn) | Biến câu nói thành ảnh đăng mạng xã hội, làm hàng loạt. |
| [Ghép ảnh trước và sau](https://truocsau.hmarketing.vn) | Ghép 2 ảnh so sánh trước và sau, xuất ảnh và GIF. |
| [Máy nhắc chữ khi quay video](https://nhacchu.hmarketing.vn) | Chữ tự cuộn để nhìn ống kính khi quay, cuộn theo giọng nói. |
| [Tạo giọng đọc tiếng Việt](https://giongdoc.hmarketing.vn) | Chữ thành giọng đọc: 158 giọng nam, nữ 3 miền + nhân bản giọng, 5 phong cách, nhạc nền, tải MP3 kèm phụ đề. |
| [Tạo phụ đề từ video](https://phude.hmarketing.vn) | Nhận giọng nói thành phụ đề, xuất SRT hoặc video có phụ đề cứng. |
| [Cắt video, tách âm thanh, đổi sang GIF](https://catvideo.hmarketing.vn) | Cắt nhiều đoạn video, khung 9:16, tách MP3 hoặc xuất GIF. |
| [Dựng prompt AI và kho mẫu](https://prompt.hmarketing.vn) | Dựng prompt theo khung chuẩn cho ChatGPT, Claude, Gemini; 46 mẫu tiếng Việt, biến {{...}}, chấm điểm, lưu dùng lại. |
| [Tạo favicon và ảnh chia sẻ cho web](https://favicon.hmarketing.vn) | Tạo favicon từ logo, chữ, emoji: đủ bộ ICO, PNG, Apple, Android, manifest, mã HTML; làm ảnh chia sẻ Open Graph 1200×630. |
| [Đếm token, tính chi phí AI](https://demtoken.hmarketing.vn) | Đếm token GPT, DeepSeek, ước tính Claude, Gemini; xem từng token, tính chi phí mỗi lượt, mỗi tháng ra USD và VND. |
| [Tạo file quy tắc cho AI agent](https://quytacai.hmarketing.vn) | Điền vài bước là có CLAUDE.md, AGENTS.md, quy tắc Cursor, Copilot, Gemini, Windsurf; xem trước, sửa, tải zip. |

## Chạy trên máy

Đã dựng thử với Node.js 22.

```bash
git clone https://github.com/hungphamwp/cong-cu-hpb.git
cd cong-cu-hpb
npm ci
npm run dev
```

Dựng bản tĩnh: `npm run build`, xem thử: `npm run preview` (cổng 4388).

## Đưa lên Cloudflare Workers

1. Đổi các tên miền `hmarketing.vn` trong `src/data/cong-cu.ts` sang tên miền của bạn.
2. Bỏ dấu `//` ở phần `routes` trong `wrangler.jsonc` và điền tên miền.
3. Chạy `npm run build:web`, rồi `npx wrangler deploy`.

## Cấu trúc

- `src/data/cong-cu.ts`: danh sách công cụ, thêm công cụ mới bắt đầu từ đây.
- `src/pages/<slug>/`: trang của từng công cụ.
- `src/lib/`: phần xử lý ảnh, âm thanh, video, giọng đọc.
- `src/api/`: thư viện nhúng giọng đọc vào web khác.
- `worker/`: Cloudflare Worker chia trang theo tên miền con.
- `cong-cu-vieneu/`, `kiem-vieneu/`: cách dựng và kiểm bộ giọng VieNeu.
- `kiem-tra*.mjs`: bài kiểm bằng Playwright. Phần nhân bản giọng cần bạn tự đặt 1 file ghi âm tại `kiem-vieneu/giong-mau-doan.wav`.

Dịch vụ REST API giọng đọc (`apigiong.hmarketing.vn`) là máy chủ riêng, mã của máy chủ đó không nằm trong repo này.

## Nguồn và giấy phép

Thư viện, mô hình AI và phông chữ bên thứ 3 giữ giấy phép riêng của từng dự án, liệt kê trong `src/pages/ghi-nguon/index.astro` và tại https://congcu.hmarketing.vn/ghi-nguon/.

Logo và tên HPB Media thuộc HPB Media. Khi dựng web của bạn, hãy thay bằng logo và tên của bạn.

## Liên hệ

Hưng Phạm, HPB Media: https://hmarketing.vn/lien-he/
