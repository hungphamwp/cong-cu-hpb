// Dựng prompt từ các ô của công cụ Dựng prompt, nhận biến {{...}}, chấm điểm theo danh sách kiểm.
// Mọi thứ chạy bằng quy tắc trên máy, không gọi AI nào.
import type { DinhDang, GiongVan, DoDai } from './prompt-mau';

export type Khung = 'don-gian' | 'xml' | 'markdown';
export type NgonNgu = 'vi' | 'en' | 'theo-dau-vao';

export interface ViDu {
  dauVao: string;
  ketQua: string;
}

export interface DuLieuPrompt {
  vaiTro: string;
  boiCanh: string;
  nhiemVu: string;
  dauVao: string;
  yeuCau: string;
  dinhDang: DinhDang;
  cotBang: string;
  schemaJson: string;
  giongVan: GiongVan | 'rieng';
  giongRieng: string;
  doDai: DoDai | 'so-tu';
  soTu: string;
  ngonNgu: NgonNgu;
  viDu: ViDu[];
  hoiLai: boolean;
  tungBuoc: boolean;
}

export const DU_LIEU_TRONG: DuLieuPrompt = {
  vaiTro: '',
  boiCanh: '',
  nhiemVu: '',
  dauVao: '',
  yeuCau: '',
  dinhDang: 'tu-do',
  cotBang: '',
  schemaJson: '',
  giongVan: '',
  giongRieng: '',
  doDai: '',
  soTu: '',
  ngonNgu: 'vi',
  viDu: [],
  hoiLai: false,
  tungBuoc: false,
};

export const TEN_GIONG: Record<string, string> = {
  'than-thien': 'thân thiện, gần gũi, xưng hô tự nhiên',
  'chuyen-nghiep': 'chuyên nghiệp, rõ ràng, đáng tin cậy',
  'hai-huoc': 'hài hước, dí dỏm nhưng không lố',
  'truyen-cam-hung': 'truyền cảm hứng, tích cực, có năng lượng',
  'trang-trong': 'trang trọng, lịch sự, chuẩn mực',
  'suc-tich': 'ngắn gọn, súc tích, đi thẳng vào ý chính',
  'ke-chuyen': 'kể chuyện, có hình ảnh và cảm xúc',
  'thuyet-phuc': 'thuyết phục, có lập luận và dẫn chứng',
};

export const TEN_DO_DAI: Record<string, string> = {
  'rat-ngan': 'rất ngắn, tối đa khoảng 50 từ',
  ngan: 'ngắn, khoảng 100 từ',
  vua: 'vừa phải, khoảng 300 từ',
  dai: 'dài, khoảng 800 từ',
  'rat-dai': 'chi tiết, từ 1.500 từ trở lên',
};

const TEN_NGON_NGU: Record<NgonNgu, string> = {
  vi: 'Trả lời bằng tiếng Việt có dấu.',
  en: 'Trả lời bằng tiếng Anh (English).',
  'theo-dau-vao': 'Trả lời bằng cùng ngôn ngữ với dữ liệu đầu vào.',
};

const sach = (s: string) => s.replace(/\r\n?/g, '\n').trim();
const dong = (s: string) =>
  sach(s)
    .split('\n')
    .map((x) => x.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

/** Câu mô tả định dạng đầu ra, dùng chung cho cả 3 khung */
export function moTaDinhDang(d: DuLieuPrompt): string {
  switch (d.dinhDang) {
    case 'doan-van':
      return 'Viết thành các đoạn văn liền mạch, mỗi đoạn 1 ý, không dùng gạch đầu dòng.';
    case 'gach-dau-dong':
      return 'Trình bày bằng gạch đầu dòng, mỗi dòng 1 ý ngắn gọn.';
    case 'danh-sach-so':
      return 'Trình bày thành danh sách đánh số theo thứ tự.';
    case 'bang': {
      const cot = d.cotBang.split(',').map((x) => x.trim()).filter(Boolean);
      return cot.length
        ? `Trình bày thành bảng Markdown gồm các cột: ${cot.join(', ')}.`
        : 'Trình bày thành bảng Markdown, mỗi hàng 1 mục.';
    }
    case 'json':
      return sach(d.schemaJson)
        ? 'Chỉ trả về JSON hợp lệ đúng cấu trúc dưới đây, không thêm lời dẫn hay khối mã bao quanh.'
        : 'Chỉ trả về JSON hợp lệ, không thêm lời dẫn hay khối mã bao quanh.';
    default:
      return '';
  }
}

function giongDoDai(d: DuLieuPrompt): { giong: string; doDai: string } {
  const giong = d.giongVan === 'rieng' ? sach(d.giongRieng) : d.giongVan ? TEN_GIONG[d.giongVan] ?? '' : '';
  const so = Math.round(Number(d.soTu));
  const doDai = d.doDai === 'so-tu' ? (so > 0 ? `khoảng ${so.toLocaleString('vi-VN')} từ` : '') : d.doDai ? TEN_DO_DAI[d.doDai] ?? '' : '';
  return { giong, doDai };
}

/** Các ý ràng buộc cuối cùng: ràng buộc người dùng gõ + giọng văn, độ dài, ngôn ngữ, hỏi lại, từng bước */
function cacRangBuoc(d: DuLieuPrompt): string[] {
  const { giong, doDai } = giongDoDai(d);
  const ds = dong(d.yeuCau);
  if (giong) ds.push(`Giọng văn: ${giong}.`);
  if (doDai) ds.push(`Độ dài: ${doDai}.`);
  ds.push(TEN_NGON_NGU[d.ngonNgu]);
  if (d.hoiLai) ds.push('Nếu thiếu thông tin quan trọng, hãy hỏi lại tôi trước khi làm, đừng tự đoán.');
  if (d.tungBuoc) ds.push('Suy nghĩ từng bước trước khi đưa ra câu trả lời cuối cùng.');
  return ds;
}

const coViDu = (d: DuLieuPrompt) => d.viDu.filter((v) => sach(v.dauVao) || sach(v.ketQua));

export function dungPrompt(d: DuLieuPrompt, khung: Khung): string {
  const vaiTro = sach(d.vaiTro);
  const boiCanh = sach(d.boiCanh);
  const nhiemVu = sach(d.nhiemVu);
  const dauVao = sach(d.dauVao);
  const rb = cacRangBuoc(d);
  const dd = moTaDinhDang(d);
  const schema = d.dinhDang === 'json' ? sach(d.schemaJson) : '';
  const viDu = coViDu(d);
  // không vai trò, bối cảnh, dữ liệu, ví dụ: thường là prompt ảnh, video gửi thẳng cho mô hình, giữ dạng mô tả từng dòng
  const chiCoNhiemVu = Boolean(nhiemVu) && !vaiTro && !boiCanh && !dauVao && !dd && !viDu.length && !d.hoiLai && !d.tungBuoc;
  if (!nhiemVu && !vaiTro && !boiCanh && !dauVao && !dong(d.yeuCau).length && !viDu.length) return '';

  if (khung === 'xml') {
    const p: string[] = [];
    if (vaiTro) p.push(`Bạn là ${vaiTro}.`);
    // tài liệu dài đặt trên cùng, câu hỏi và yêu cầu ở dưới (khuyến nghị của Anthropic cho ngữ cảnh dài)
    if (dauVao) p.push(`<du_lieu>\n${dauVao}\n</du_lieu>`);
    if (boiCanh) p.push(`<boi_canh>\n${boiCanh}\n</boi_canh>`);
    if (nhiemVu) p.push(`<nhiem_vu>\n${nhiemVu}${dauVao ? '\nDựa trên dữ liệu trong thẻ <du_lieu>.' : ''}\n</nhiem_vu>`);
    if (rb.length) p.push(`<yeu_cau>\n${rb.map((x) => `- ${x}`).join('\n')}\n</yeu_cau>`);
    if (dd || schema) p.push(`<dinh_dang_dau_ra>\n${[dd, schema].filter(Boolean).join('\n')}\n</dinh_dang_dau_ra>`);
    if (viDu.length)
      p.push(
        `<vi_du>\n${viDu
          .map((v, i) => `<vi_du_${i + 1}>\n<dau_vao>${sach(v.dauVao)}</dau_vao>\n<ket_qua>${sach(v.ketQua)}</ket_qua>\n</vi_du_${i + 1}>`)
          .join('\n')}\n</vi_du>\nCác ví dụ chỉ để tham khảo cách làm, đừng chép lại nội dung.`,
      );
    return p.join('\n\n');
  }

  if (khung === 'markdown') {
    const p: string[] = [];
    if (vaiTro) p.push(`# Vai trò\nBạn là ${vaiTro}.`);
    if (boiCanh) p.push(`## Bối cảnh\n${boiCanh}`);
    if (nhiemVu) p.push(`## Nhiệm vụ\n${nhiemVu}`);
    if (dauVao) p.push(`## Dữ liệu đầu vào\n"""\n${dauVao}\n"""`);
    if (rb.length) p.push(`## Yêu cầu\n${rb.map((x) => `- ${x}`).join('\n')}`);
    if (dd || schema) p.push(`## Định dạng đầu ra\n${dd}${schema ? `\n\`\`\`json\n${schema}\n\`\`\`` : ''}`.trim());
    if (viDu.length)
      p.push(
        `## Ví dụ\n${viDu
          .map((v, i) => `### Ví dụ ${i + 1}\n**Đầu vào:** ${sach(v.dauVao)}\n**Kết quả:** ${sach(v.ketQua)}`)
          .join('\n\n')}`,
      );
    return p.join('\n\n');
  }

  // khung đơn giản cho prompt ảnh, video: câu nhiệm vụ rồi từng dòng mô tả, bỏ dòng ngôn ngữ trả lời
  if (chiCoNhiemVu) {
    const ct = rb.filter((x) => x !== TEN_NGON_NGU[d.ngonNgu]);
    return ct.length ? `${nhiemVu}\n\n${ct.join('\n')}` : nhiemVu;
  }
  const p: string[] = [];
  const mo = [vaiTro && `Bạn là ${vaiTro}.`, boiCanh].filter(Boolean).join(' ');
  if (mo) p.push(mo);
  if (nhiemVu) p.push(`Nhiệm vụ: ${nhiemVu}`);
  if (dauVao) p.push(`Dữ liệu:\n"""\n${dauVao}\n"""`);
  if (rb.length) p.push(`Yêu cầu:\n${rb.map((x) => `- ${x}`).join('\n')}`);
  if (dd || schema) p.push(`Định dạng: ${dd}${schema ? `\n${schema}` : ''}`);
  if (viDu.length)
    p.push(`Ví dụ:\n${viDu.map((v, i) => `${i + 1}. Đầu vào: ${sach(v.dauVao)}\n   Kết quả: ${sach(v.ketQua)}`).join('\n')}`);
  return p.join('\n\n');
}

// ---------- Biến ----------
const MAU_BIEN = /\{\{\s*([^{}\n]{1,60}?)\s*\}\}/g;

/** Danh sách tên biến {{...}} theo thứ tự xuất hiện, không trùng */
export function timBien(chu: string): string[] {
  const ra: string[] = [];
  for (const m of chu.matchAll(MAU_BIEN)) if (!ra.includes(m[1])) ra.push(m[1]);
  return ra;
}

/** Thay biến bằng giá trị; biến chưa có giá trị thì giữ nguyên {{ten}} */
export function dienBien(chu: string, gt: Record<string, string>): string {
  return chu.replace(MAU_BIEN, (goc, ten: string) => (gt[ten]?.trim() ? gt[ten].trim() : goc));
}

// ---------- Đếm ----------
export function demTu(chu: string): number {
  return (chu.trim().match(/\S+/g) ?? []).length;
}

/**
 * Ước tính token: chữ tiếng Anh, số khoảng 4 ký tự 1 token; chữ có dấu tiếng Việt bị tách nhỏ hơn,
 * khoảng 2,5 ký tự 1 token; dấu câu, ký hiệu tính 1 token. Chỉ để ước lượng, mỗi mô hình đếm khác nhau.
 */
export function uocTinhToken(chu: string): number {
  let tong = 0;
  for (const m of chu.matchAll(/[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu)) {
    const t = m[0];
    if (!/[\p{L}\p{N}]/u.test(t)) tong += 1;
    else if (/^[\x00-\x7F]+$/.test(t)) tong += Math.max(1, Math.ceil(t.length / 4));
    else tong += Math.max(1, Math.ceil(t.normalize('NFC').length / 2.5));
  }
  return tong;
}

// ---------- Chấm điểm ----------
export interface MucKiem {
  ma: string;
  ten: string;
  diem: number;
  toiDa: number;
  dat: boolean;
  goiY: string;
}

const TU_MO_HO = ['hay hay', 'một chút', 'cái gì đó', 'gì đó', 'vân vân', 'v.v', 'tốt nhất có thể', 'thật hay', 'thật đẹp', 'đại loại', 'tuỳ bạn', 'tùy bạn', 'sao cũng được'];
const TU_CAM = /(^|\s)(đừng|không được|cấm|tuyệt đối không|không bao giờ)\s/giu;

export function chamDiem(d: DuLieuPrompt, prompt: string, giaTriBien: Record<string, string>): { tong: number; muc: MucKiem[]; luuY: string[] } {
  const { giong, doDai } = giongDoDai(d);
  const tuNv = demTu(d.nhiemVu);
  const tuBc = demTu(d.boiCanh);
  const tuTong = demTu(prompt);
  const bien = timBien(prompt);
  const thieuBien = bien.filter((b) => !giaTriBien[b]?.trim());
  const viDu = coViDu(d).length;
  const muc: MucKiem[] = [
    {
      ma: 'nhiem-vu',
      ten: 'Nhiệm vụ rõ ràng',
      toiDa: 25,
      diem: tuNv >= 12 ? 25 : tuNv >= 6 ? 15 : tuNv > 0 ? 6 : 0,
      dat: tuNv >= 12,
      goiY: tuNv ? 'Nhiệm vụ còn ngắn. Ghi rõ động từ (viết, tóm tắt, phân loại…), đối tượng và kết quả bạn muốn nhận.' : 'Chưa có nhiệm vụ. Đây là phần quan trọng nhất: AI cần làm gì, cho ai, để đạt kết quả gì.',
    },
    {
      ma: 'vai-tro',
      ten: 'Có vai trò cụ thể',
      toiDa: 10,
      diem: demTu(d.vaiTro) >= 4 ? 10 : d.vaiTro.trim() ? 6 : 0,
      dat: demTu(d.vaiTro) >= 4,
      goiY: 'Giao cho AI 1 vai trò có chuyên môn và kinh nghiệm, ví dụ “chuyên gia SEO 10 năm cho web thương mại điện tử”.',
    },
    {
      ma: 'boi-canh',
      ten: 'Có bối cảnh, người đọc',
      toiDa: 15,
      diem: tuBc >= 15 ? 15 : tuBc >= 5 ? 9 : tuBc > 0 ? 4 : 0,
      dat: tuBc >= 15,
      goiY: 'Thêm bối cảnh: kết quả dùng để làm gì, ai đọc, họ đã biết gì. AI làm tốt hơn hẳn khi hiểu vì sao bạn cần.',
    },
    {
      ma: 'dinh-dang',
      ten: 'Định dạng đầu ra',
      toiDa: 15,
      diem: d.dinhDang !== 'tu-do' ? (d.dinhDang === 'json' && !d.schemaJson.trim() ? 10 : 15) : 0,
      dat: d.dinhDang !== 'tu-do',
      goiY: d.dinhDang === 'json' ? 'Thêm 1 JSON mẫu để AI trả đúng tên trường.' : 'Chọn định dạng đầu ra: đoạn văn, gạch đầu dòng, bảng hay JSON để khỏi phải sửa lại.',
    },
    {
      ma: 'rang-buoc',
      ten: 'Có yêu cầu, ràng buộc',
      toiDa: 10,
      diem: dong(d.yeuCau).length >= 2 ? 10 : dong(d.yeuCau).length ? 6 : 0,
      dat: dong(d.yeuCau).length >= 2,
      goiY: 'Liệt kê 2 đến 5 yêu cầu cụ thể: điều phải có, giới hạn ký tự, từ khoá cần chèn, điều cần tránh.',
    },
    {
      ma: 'vi-du',
      ten: 'Có ví dụ mẫu',
      toiDa: 10,
      diem: viDu >= 2 ? 10 : viDu ? 7 : 0,
      dat: viDu >= 1,
      goiY: 'Thêm 1 đến 3 ví dụ đầu vào và kết quả mong muốn (few-shot). Đây là cách nhanh nhất để AI bắt đúng giọng và khuôn.',
    },
    {
      ma: 'giong-do-dai',
      ten: 'Giọng văn và độ dài',
      toiDa: 10,
      diem: (giong ? 5 : 0) + (doDai ? 5 : 0),
      dat: Boolean(giong && doDai),
      goiY: !giong && !doDai ? 'Chọn giọng văn và độ dài để kết quả không quá dài, quá chung chung.' : !giong ? 'Chọn thêm giọng văn.' : 'Chọn thêm độ dài mong muốn.',
    },
    {
      ma: 'bien',
      ten: 'Đã điền đủ biến',
      toiDa: 5,
      diem: thieuBien.length ? 0 : 5,
      dat: !thieuBien.length,
      goiY: `Còn ${thieuBien.length} biến chưa điền: ${thieuBien.slice(0, 4).map((b) => `{{${b}}}`).join(', ')}.`,
    },
  ];
  const luuY: string[] = [];
  const thuong = prompt.toLowerCase();
  const moHo = TU_MO_HO.filter((t) => thuong.includes(t));
  if (moHo.length) luuY.push(`Có từ mơ hồ: “${moHo.slice(0, 3).join('”, “')}”. Thay bằng tiêu chí đo được, ví dụ “dưới 150 ký tự”, “có 3 lợi ích”.`);
  const soCam = (prompt.match(TU_CAM) ?? []).length;
  if (soCam >= 3) luuY.push(`Có ${soCam} câu cấm đoán (đừng, không được…). Nên nói điều AI CẦN làm thay vì chỉ cấm, AI làm theo tốt hơn.`);
  if (tuTong > 1800) luuY.push(`Prompt dài ${tuTong.toLocaleString('vi-VN')} từ. Cân nhắc bỏ ý trùng, đặt dữ liệu dài lên đầu và câu hỏi ở cuối.`);
  if (d.dinhDang === 'json' && d.schemaJson.trim()) {
    try {
      JSON.parse(d.schemaJson);
    } catch {
      luuY.push('JSON mẫu đang sai cú pháp. Kiểm tra dấu phẩy, ngoặc kép để AI không bắt chước lỗi.');
    }
  }
  if (d.dauVao.trim() && !/\{\{/.test(d.dauVao) && demTu(d.dauVao) < 3) luuY.push('Dữ liệu đầu vào quá ngắn. Dán đủ nội dung cần xử lý, hoặc dùng biến {{du_lieu}} để điền sau.');
  // prompt trống thì 0 điểm, không cộng điểm biến
  const tong = prompt.trim() ? muc.reduce((a, m) => a + m.diem, 0) : 0;
  return { tong, muc, luuY };
}

export function xepLoai(diem: number): { ten: string; mau: string } {
  if (diem >= 85) return { ten: 'Rất tốt', mau: '#0B7A4B' };
  if (diem >= 65) return { ten: 'Khá', mau: '#2F55E6' };
  if (diem >= 40) return { ten: 'Tạm được', mau: '#B45309' };
  return { ten: 'Cần bổ sung', mau: '#C8102E' };
}
