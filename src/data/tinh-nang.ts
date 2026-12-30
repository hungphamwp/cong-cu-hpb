// Tính năng nổi bật của từng công cụ: hiện ở khối "Có gì trong app" và 2 nhãn nổi cạnh ảnh xem trước.
// Chỉ ghi điều app làm được thật (đã có bài kiểm), không hứa thêm.

export interface TinhNang {
  icon: string;
  ten: string;
  moTa: string;
}
export interface GioiThieu {
  /** 2 nhãn nổi trên ảnh xem trước: [số hoặc chữ nổi bật, dòng giải thích] */
  nhan: [[string, string], [string, string]];
  tinhNang: TinhNang[];
}

export const GIOI_THIEU: Record<string, GioiThieu> = {
  'tao-giong-doc': {
    nhan: [['158', 'giọng nam, nữ 3 miền'], ['MP3 + SRT', 'tải kèm phụ đề']],
    tinhNang: [
      { icon: 'ph:users-three', ten: '158 giọng + nhân bản giọng', moTa: 'Giọng VieNeu-TTS nam, nữ, trẻ đến lớn tuổi, có giọng Bắc, Trung, Nam; lọc theo giới tính, độ tuổi, miền và nghe thử từng giọng; thu 5 đến 15 giây để tạo giọng của riêng bạn.' },
      { icon: 'ph:microphone-stage', ten: '5 phong cách đọc', moTa: 'Tự nhiên, tin tức, kể chuyện, quảng cáo, hướng dẫn: mỗi kiểu có nhịp riêng; chỉnh thêm tốc độ 0,5 đến 2 lần, cao độ 6 bán cung.' },
      { icon: 'ph:pause-circle', ten: 'Ngắt nghỉ, phát âm theo ý', moTa: 'Gõ [nghỉ 1s] vào giữa câu, chỉnh độ nghỉ sau dấu phẩy, dấu chấm; dạy app đọc đúng tên riêng, viết tắt, tiếng Anh.' },
      { icon: 'ph:music-notes', ten: 'Nhạc nền tự hạ', moTa: 'Thêm nhạc nền, nhạc tự nhỏ lại khi có giọng đọc; cân âm lượng chuẩn để đăng mạng xã hội.' },
      { icon: 'ph:clock-counter-clockwise', ten: 'Lịch sử 20 bản', moTa: 'Bản đã tạo được giữ lại trên máy, nghe lại, tải lại hoặc nạp lại chữ để sửa.' },
      { icon: 'ph:code', ten: 'API cho lập trình viên', moTa: 'Gắn giọng đọc vào web, app: REST API với khoá miễn phí tự nhận (gửi chữ, nhận MP3), hoặc thư viện JS miễn phí chạy ngay trên trình duyệt.' },
    ],
  },
  'tao-ma-qr': {
    nhan: [['11', 'loại mã QR'], ['VietQR', '45 ngân hàng']],
    tinhNang: [
      { icon: 'ph:bank', ten: 'QR chuyển khoản', moTa: 'Mã VietQR chuẩn cho 45 ngân hàng, điền sẵn số tiền và nội dung chuyển khoản.' },
      { icon: 'ph:squares-four', ten: '11 loại mã', moTa: 'Link, Wi-Fi, danh thiếp, Zalo, điện thoại, SMS, email, bản đồ, sự kiện, chữ thường.' },
      { icon: 'ph:palette', ten: 'Đổi kiểu, đổi màu', moTa: 'Chọn kiểu chấm, góc, màu đơn hoặc dải màu để mã hợp nhận diện thương hiệu.' },
      { icon: 'ph:image-square', ten: 'Chèn logo, khung chữ', moTa: 'Đặt logo giữa mã, thêm khung kèm lời kêu gọi như “Quét để xem menu”.' },
      { icon: 'ph:scan', ten: 'Tự quét thử', moTa: 'App đọc lại mã vừa tạo, báo ngay nếu màu hoặc logo làm mã khó quét.' },
      { icon: 'ph:file-svg', ten: 'Tải PNG, SVG, JPG, WebP', moTa: 'Ảnh tới 4096 px để in khổ lớn, hoặc SVG phóng to bao nhiêu cũng nét.' },
    ],
  },
  'dem-ky-tu': {
    nhan: [['12', 'giới hạn nền tảng'], ['Tức thì', 'đếm khi đang gõ']],
    tinhNang: [
      { icon: 'ph:list-numbers', ten: 'Đếm đủ mọi thứ', moTa: 'Ký tự, có và không khoảng trắng, từ, câu, đoạn, hashtag, emoji, thời gian đọc.' },
      { icon: 'ph:traffic-signal', ten: 'Giới hạn từng nền tảng', moTa: '12 giới hạn SEO, TikTok, Instagram, YouTube, Facebook, Zalo, tự thêm giới hạn riêng.' },
      { icon: 'ph:magnifying-glass', ten: 'Mật độ từ khoá', moTa: 'Xem từ và cụm từ lặp nhiều nhất để bài viết SEO không nhồi từ khoá.' },
      { icon: 'ph:text-aa', ten: 'Đổi kiểu chữ', moTa: 'CHỮ HOA, chữ thường, Viết Hoa Đầu Từ, bỏ dấu, tạo slug cho đường dẫn.' },
      { icon: 'ph:broom', ten: 'Dọn khoảng trắng', moTa: 'Xoá dòng trống, khoảng trắng thừa, tìm và thay hàng loạt chỉ với 1 lần bấm.' },
      { icon: 'ph:floppy-disk', ten: 'Tự lưu bản nháp', moTa: 'Chữ đang gõ được giữ trên máy, lỡ tắt trang mở lại vẫn còn.' },
    ],
  },
  'nen-anh': {
    nhan: [['-70%', 'dung lượng ảnh'], ['Hàng loạt', 'tải về 1 file zip']],
    tinhNang: [
      { icon: 'ph:target', ten: 'Nén theo dung lượng đích', moTa: 'Gõ 100 KB hay 500 KB, app tự tìm chất lượng cao nhất mà vẫn dưới mức đó.' },
      { icon: 'ph:columns', ten: 'So sánh trước sau', moTa: 'Kéo thanh chia để soi ảnh gốc và ảnh nén, phóng 100% và 200% để xem từng chi tiết.' },
      { icon: 'ph:swap', ten: 'Đổi định dạng', moTa: 'Ra JPG, PNG, WebP hoặc giữ nguyên định dạng gốc cho từng ảnh.' },
      { icon: 'ph:arrows-in', ten: 'Giới hạn kích thước', moTa: 'Thu nhỏ ảnh quá to về bề ngang, bề cao tối đa bạn đặt.' },
      { icon: 'ph:eye-slash', ten: 'Xoá thông tin ảnh', moTa: 'Bỏ vị trí GPS và thông tin máy chụp trước khi đăng ảnh lên mạng.' },
      { icon: 'ph:file-zip', ten: 'Nhiều ảnh 1 lần', moTa: 'Thả cả chục ảnh, chỉnh riêng từng ảnh nếu cần, tải tất cả bằng 1 file zip.' },
    ],
  },
  'doi-co-anh': {
    nhan: [['17', 'mẫu cỡ có sẵn'], ['Nhiều cỡ', 'ra 1 lần, tải zip']],
    tinhNang: [
      { icon: 'ph:layout', ten: '17 mẫu cỡ', moTa: 'Bài Facebook, ảnh bìa, Story, Reels, TikTok, ảnh bìa YouTube, LinkedIn, Zalo.' },
      { icon: 'ph:stack', ten: 'Nhiều ảnh nhân nhiều cỡ', moTa: 'Chọn 3 ảnh và 3 cỡ là ra đủ 9 file, đặt tên rõ ràng trong 1 file zip.' },
      { icon: 'ph:crop', ten: 'Kéo chọn vùng cắt', moTa: 'Kéo ảnh trong khung để giữ đúng phần quan trọng, có lưới 1/3 để căn bố cục.' },
      { icon: 'ph:ruler', ten: 'Cỡ in theo cm, inch', moTa: 'Nhập 10 × 15 cm ở 300 DPI, app tính đúng số điểm ảnh để in.' },
      { icon: 'ph:paint-bucket', ten: 'Nền, viền, bo góc', moTa: 'Ảnh không vừa khung thì thêm nền màu, dải màu hoặc nền mờ thay vì cắt mất.' },
      { icon: 'ph:arrows-clockwise', ten: 'Xoay, lật', moTa: 'Xoay 90 độ, lật ngang, lật dọc trước khi xuất.' },
    ],
  },
  'tach-nen-anh': {
    nhan: [['AI', 'tách nền tự động'], ['Ảnh thẻ', '3x4 và 4x6']],
    tinhNang: [
      { icon: 'ph:magic-wand', ten: 'Tách nền bằng AI', moTa: 'Mô hình chạy ngay trên máy bạn, ảnh không gửi lên máy chủ nào.' },
      { icon: 'ph:paint-brush', ten: 'Cọ xoá, cọ khôi phục', moTa: 'Sửa từng chi tiết bằng cọ, có hoàn tác, làm mềm và co giãn mép.' },
      { icon: 'ph:image', ten: 'Thay nền', moTa: 'Nền trong suốt, màu, dải màu, ảnh riêng của bạn hoặc giữ nền gốc nhưng làm mờ.' },
      { icon: 'ph:identification-card', ten: 'Ảnh thẻ, ảnh vuông', moTa: 'Cắt sát chủ thể, khung 1:1, ảnh thẻ 3x4 và 4x6, dời và phóng chủ thể.' },
      { icon: 'ph:sticker', ten: 'Viền sticker, bóng đổ', moTa: 'Viền quanh chủ thể như sticker, bóng đổ chỉnh hướng và độ mờ.' },
      { icon: 'ph:download-simple', ten: 'Xuất PNG, WebP, mặt nạ', moTa: 'Giữ nền trong suốt, tải kèm mặt nạ đen trắng để dùng trong phần mềm khác.' },
    ],
  },
  'dong-logo-anh': {
    nhan: [['Hàng loạt', 'đóng dấu 1 lần'], ['Kéo thả', 'đặt dấu tự do']],
    tinhNang: [
      { icon: 'ph:hand-grabbing', ten: 'Kéo dấu tự do', moTa: 'Kéo logo tới đúng chỗ trên ảnh, có đường gióng giữa, xoay góc tuỳ ý.' },
      { icon: 'ph:stack-plus', ten: 'Logo và chữ cùng lúc', moTa: 'Ghép logo với dòng bản quyền, 4 phông chữ, viền chữ, bóng đổ.' },
      { icon: 'ph:grid-nine', ten: 'Lặp phủ kín ảnh', moTa: 'Rải dấu khắp ảnh chống lấy cắp, chỉnh góc nghiêng và khoảng cách.' },
      { icon: 'ph:circle-half', ten: 'Tự đổi sáng tối', moTa: 'Dấu tự chuyển màu sáng hoặc tối theo nền bên dưới để luôn nhìn rõ.' },
      { icon: 'ph:bookmark-simple', ten: 'Lưu mẫu dấu', moTa: 'Lưu tới 12 mẫu dấu cho từng trang, từng shop, lần sau bấm 1 lần là dùng.' },
      { icon: 'ph:images', ten: 'Vị trí riêng từng ảnh', moTa: 'Ảnh nào vướng chủ thể thì dời dấu riêng ảnh đó, các ảnh khác giữ nguyên.' },
    ],
  },
  'anh-trich-dan': {
    nhan: [['Hàng loạt', 'nhiều câu ra zip'], ['5', 'cỡ mạng xã hội']],
    tinhNang: [
      { icon: 'ph:layout', ten: 'Nhiều mẫu bố cục', moTa: 'Mẫu tối giản, tạp chí, ảnh nền, khung viền: đổi mẫu là ảnh đổi ngay.' },
      { icon: 'ph:text-t', ten: 'Phông chữ tiếng Việt', moTa: 'Montserrat, Be Vietnam Pro, Lora, Playfair, Dancing Script, giữ dấu chuẩn.' },
      { icon: 'ph:highlighter', ten: 'Nhấn từ khoá', moTa: 'Đặt từ trong dấu *sao* để tô màu nhấn, chỉnh cỡ, giãn dòng, IN HOA.' },
      { icon: 'ph:image-square', ten: 'Ảnh nền, logo riêng', moTa: 'Dùng ảnh của bạn làm nền, chỉnh độ tối, chèn logo và tên tài khoản.' },
      { icon: 'ph:rows', ten: 'Làm hàng loạt', moTa: 'Dán nhiều câu, mỗi dòng 1 câu, tải về 1 file zip đủ ảnh cùng kiểu.' },
      { icon: 'ph:frame-corners', ten: 'Đúng cỡ từng nền tảng', moTa: 'Vuông, dọc 4:5, Story, Pinterest, ngang; xuất PNG, JPG, WebP.' },
    ],
  },
  'ghep-anh-truoc-sau': {
    nhan: [['GIF', 'thanh trượt chuyển động'], ['HTML', 'nhúng lên web']],
    tinhNang: [
      { icon: 'ph:columns', ten: '4 bố cục', moTa: 'Ngang, dọc, chéo, lưới nhiều ảnh cho quá trình từng bước.' },
      { icon: 'ph:frame-corners', ten: '5 cỡ mạng xã hội', moTa: 'Bài vuông, dọc 4:5, Story, bài Facebook, ảnh bìa YouTube.' },
      { icon: 'ph:tag', ten: 'Nhãn, đường chia, logo', moTa: 'Đổi chữ “Trước”, “Sau”, màu đường chia, mũi tên, chèn logo góc.' },
      { icon: 'ph:film-strip', ten: 'GIF và video thanh trượt', moTa: 'Đường chia chạy qua lại để khoe kết quả, đăng Reels, TikTok rất hút mắt.' },
      { icon: 'ph:code', ten: 'Mã nhúng web', moTa: 'Tải file HTML có thanh kéo thật, dán vào trang web hay bài blog.' },
      { icon: 'ph:sun', ten: 'Chỉnh sáng 2 ảnh', moTa: 'Cân độ sáng, phóng to từng ảnh để 2 bên khớp nhau trước khi ghép.' },
    ],
  },
  'may-nhac-chu': {
    nhan: [['Theo giọng', 'chữ cuộn khi bạn nói'], ['Quay luôn', 'camera ngay trên trang']],
    tinhNang: [
      { icon: 'ph:scroll', ten: 'Cuộn đều theo tốc độ', moTa: 'Chỉnh tốc độ đọc, đếm ngược trước khi chạy, phím tắt dừng và tua.' },
      { icon: 'ph:microphone', ten: 'Cuộn theo giọng nói', moTa: 'Chữ tự chạy tới câu bạn đang đọc, ngừng nói thì chữ dừng.' },
      { icon: 'ph:video-camera', ten: 'Quay video ngay trên máy', moTa: 'Bật camera làm nền sau chữ, quay và tải video về không cần app khác.' },
      { icon: 'ph:flip-horizontal', ten: 'Lật gương cho kính nhắc', moTa: 'Lật ngang, lật dọc khi dùng với kính phản chiếu của bộ teleprompter.' },
      { icon: 'ph:text-aa', ten: 'Chữ to, dễ đọc', moTa: 'Đổi cỡ, màu, lề, dải đánh dấu dòng đang đọc; đánh dấu [CƯỜI], [NGỪNG].' },
      { icon: 'ph:folders', ten: 'Lưu kịch bản', moTa: 'Lưu nhiều kịch bản trên máy, ước tính thời lượng đọc trước khi quay.' },
    ],
  },
  'tao-phu-de': {
    nhan: [['AI', 'nghe tiếng Việt'], ['Karaoke', 'chữ sáng theo lời']],
    tinhNang: [
      { icon: 'ph:waveform', ten: 'Tự nghe ra phụ đề', moTa: 'Mô hình Whisper chạy trên máy bạn, nhận tiếng Việt, tiếng Anh hoặc tự nhận.' },
      { icon: 'ph:pencil-simple-line', ten: 'Sửa từng dòng', moTa: 'Sửa chữ, mốc thời gian, tách gộp dòng, tìm và thay, dịch thời gian cả file.' },
      { icon: 'ph:monitor-play', ten: 'Xem chữ trên video', moTa: 'Phụ đề chạy chồng lên video, dòng đang đọc sáng lên trong bảng.' },
      { icon: 'ph:text-aa', ten: 'Kiểu chữ đẹp', moTa: 'Phông, cỡ, màu, viền, nền chữ, vị trí và hiệu ứng karaoke từng từ.' },
      { icon: 'ph:film-slate', ten: 'Xuất video phụ đề cứng', moTa: 'Đốt chữ thẳng vào video để đăng TikTok, Reels mà không cần CapCut.' },
      { icon: 'ph:file-text', ten: 'SRT, VTT, ASS, TXT, JSON', moTa: 'Tải đủ định dạng để chèn vào CapCut, Premiere, YouTube.' },
    ],
  },
  'cat-video': {
    nhan: [['9:16', 'cắt khung dọc'], ['GIF, MP3', 'xuất 1 lần bấm']],
    tinhNang: [
      { icon: 'ph:film-strip', ten: 'Dải ảnh thu nhỏ', moTa: 'Kéo 2 đầu trên dải khung hình, phím tắt I, O, J, L như phần mềm dựng phim.' },
      { icon: 'ph:scissors', ten: 'Cắt nhiều đoạn', moTa: 'Lấy nhiều đoạn rồi ghép lại, hoặc xoá các đoạn thừa giữ phần còn lại.' },
      { icon: 'ph:crop', ten: 'Khung 9:16, 1:1, 4:5', moTa: 'Đổi video ngang thành dọc cho TikTok, Reels; kéo khung chọn vùng giữ lại.' },
      { icon: 'ph:gauge', ten: 'Tốc độ, xoay, lật', moTa: 'Tua nhanh, quay chậm, xoay, lật, chỉnh âm lượng, mờ dần đầu cuối.' },
      { icon: 'ph:music-note', ten: 'Tách MP3', moTa: 'Lấy riêng tiếng hoặc nhạc trong video để làm podcast, nhạc nền.' },
      { icon: 'ph:gif', ten: 'Đổi sang GIF', moTa: 'Ảnh động lặp, đảo chiều hoặc boomerang, chọn cỡ và số khung hình.' },
    ],
  },
  'tao-prompt': {
    nhan: [['46', 'prompt mẫu tiếng Việt'], ['3 khung', 'đơn giản, XML, Markdown']],
    tinhNang: [
      { icon: 'ph:stack', ten: 'Dựng theo khung chuẩn', moTa: 'Vai trò, bối cảnh, nhiệm vụ, đầu vào, ràng buộc, định dạng đầu ra, giọng văn, độ dài, ngôn ngữ trả lời.' },
      { icon: 'ph:code', ten: '3 kiểu khung', moTa: 'Văn xuôi đơn giản, thẻ XML theo khuyến nghị của Anthropic, Markdown có tiêu đề; đổi qua lại không mất chữ.' },
      { icon: 'ph:brackets-curly', ten: 'Biến {{...}} tự nhận', moTa: 'Gõ {{ten_san_pham}} là có ô điền riêng, xem ngay bản đã điền, dùng lại prompt cho nhiều sản phẩm.' },
      { icon: 'ph:books', ten: 'Kho 46 mẫu', moTa: 'Content, bán hàng, SEO, email, học tập, vibe code, dữ liệu, ảnh và video AI; tìm, lọc, nạp 1 lần bấm.' },
      { icon: 'ph:list-checks', ten: 'Chấm điểm prompt', moTa: 'Danh sách kiểm chạy trên máy, không dùng AI: thiếu vai trò, định dạng, ví dụ hay từ mơ hồ đều được chỉ ra.' },
      { icon: 'ph:arrow-square-out', ten: 'Mở ngay trong ChatGPT, Claude', moTa: 'Mở trang chat có sẵn prompt, sao chép, tải .txt, .md; lưu prompt của tôi, xuất nhập JSON.' },
    ],
  },
  'tao-favicon': {
    nhan: [['ICO, PNG, SVG', 'kèm manifest, mã HTML'], ['1200×630', 'ảnh chia sẻ OG']],
    tinhNang: [
      { icon: 'ph:shapes', ten: '3 nguồn tạo icon', moTa: 'Tải logo PNG, JPG, SVG; gõ 1 đến 3 chữ với phông có tiếng Việt; hoặc chọn emoji, biểu tượng có sẵn.' },
      { icon: 'ph:paint-brush', ten: 'Chỉnh như phần mềm', moTa: 'Nền vuông, bo góc, tròn, trong suốt; màu đơn hoặc dải màu; lề, bóng nhẹ, cỡ và vị trí chữ.' },
      { icon: 'ph:file-zip', ten: 'Đủ bộ file chuẩn', moTa: 'favicon.ico 16, 32, 48; PNG 16, 32; Apple 180; Android 192, 512; icon maskable; favicon.svg; site.webmanifest.' },
      { icon: 'ph:browser', ten: 'Xem trước thật', moTa: 'Tab trình duyệt sáng và tối, màn hình điện thoại, kết quả tìm kiếm Google, vùng an toàn maskable.' },
      { icon: 'ph:image-square', ten: 'Ảnh chia sẻ Open Graph', moTa: '6 bố cục 1200×630, nền màu, dải màu hoặc ảnh; xem như khi chia sẻ lên Facebook, Zalo, X, LinkedIn.' },
      { icon: 'ph:code-block', ten: 'Mã dán vào <head>', moTa: 'Thẻ link cho favicon và thẻ meta og:, twitter: điền sẵn, sao chép 1 lần bấm.' },
    ],
  },
  'dem-token': {
    nhan: [['3', 'bảng mã đếm chính xác'], ['19', 'mô hình so chi phí']],
    tinhNang: [
      { icon: 'ph:coins', ten: 'Đếm token từng họ mô hình', moTa: 'Chính xác cho GPT (o200k, cl100k) và DeepSeek V4; Claude, Gemini ghi rõ là ước tính kèm biên sai số.' },
      { icon: 'ph:highlighter', ten: 'Xem từng token', moTa: 'Tô màu từng token như trang tokenizer của OpenAI, bật hiện mã số token khi cần soi kỹ.' },
      { icon: 'ph:text-aa', ten: 'So với bản không dấu', moTa: 'Đo ngay tiếng Việt có dấu tốn thêm bao nhiêu token so với bản bỏ dấu trên từng bảng mã.' },
      { icon: 'ph:calculator', ten: 'Bảng chi phí nhiều mô hình', moTa: 'Chi phí 1 lượt, mỗi ngày, mỗi tháng ra USD và VND; tính cả cache, Batch API, giờ thấp điểm DeepSeek.' },
      { icon: 'ph:pencil-simple', ten: 'Giá chính thức, sửa được', moTa: 'Giá lấy từ trang giá của 4 hãng ngày 24/12/2026, kèm link nguồn; hãng đổi giá thì sửa ngay trong bảng.' },
      { icon: 'ph:file-csv', ten: 'Cửa sổ ngữ cảnh, xuất CSV', moTa: 'Thanh báo văn bản chiếm bao nhiêu phần cửa sổ ngữ cảnh; xuất bảng chi phí CSV hoặc sao chép kết quả.' },
    ],
  },
  'quy-tac-ai': {
    nhan: [['6', 'định dạng file 1 lần'], ['8', 'mẫu dựng sẵn']],
    tinhNang: [
      { icon: 'ph:files', ten: '6 định dạng cùng lúc', moTa: 'CLAUDE.md, AGENTS.md, quy tắc Cursor .mdc, Copilot, GEMINI.md, Windsurf, đúng chuẩn kiểm ngày 24/12/2026.' },
      { icon: 'ph:rocket-launch', ten: '8 mẫu dựng sẵn', moTa: 'Next.js, Astro, WordPress, Laravel, Python, FastAPI, Expo, thư viện npm: bấm 1 lần là điền đủ biểu mẫu.' },
      { icon: 'ph:list-checks', ten: 'Biểu mẫu 4 bước', moTa: 'Dự án, công nghệ và lệnh, cấu trúc và quy ước, điều cấm và cách kiểm trước khi báo xong.' },
      { icon: 'ph:eye', ten: 'Xem trước, sửa trực tiếp', moTa: 'Xem Markdown đã dựng hoặc chữ gốc, sửa tay từng file; bỏ sửa là tạo lại theo biểu mẫu.' },
      { icon: 'ph:ruler', ten: 'Cảnh báo độ dài', moTa: 'Đếm dòng, ký tự, KiB và báo khi vượt giới hạn của Claude Code, Cursor, Windsurf, Codex.' },
      { icon: 'ph:file-zip', ten: 'Tải zip đúng thư mục', moTa: 'Tải từng file hoặc 1 file zip giữ đường dẫn .cursor/rules, .github, .windsurf; bản nháp tự lưu.' },
    ],
  },
};
