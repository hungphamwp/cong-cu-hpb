// Tô màu mã nguồn lúc build (không thêm thư viện): JS, JSX, HTML, Vue, lệnh shell.
// Chỉ tách chú thích, chuỗi, từ khoá, số, tên thẻ; đủ để khối mã ví dụ dễ đọc.

const TU_KHOA = new Set(
  'import from export default const let var await async function return new if else for of in try catch finally throw class extends typeof null undefined true false this setup'.split(' '),
);

const thoat = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// thứ tự nhánh: chú thích → chuỗi → thẻ HTML → số → từ. "//" ngay sau dấu hai chấm là địa chỉ web (curl), không phải chú thích
const MAU = /(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*|^#[^\n]*)|('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|(<\/?[A-Za-z][\w.-]*|\/?>)|(\b\d[\d._]*\b)|([A-Za-z_$][\w$]*)/gm;

export function toMauMa(ma: string): string {
  let ra = '';
  let cuoi = 0;
  for (const m of ma.matchAll(MAU)) {
    ra += thoat(ma.slice(cuoi, m.index));
    const [tat, chuThich, chuoi, the, so, tu] = m;
    if (chuThich) ra += `<span class="m-cm">${thoat(chuThich)}</span>`;
    else if (chuoi) ra += `<span class="m-str">${thoat(chuoi)}</span>`;
    else if (the) ra += `<span class="m-the">${thoat(the)}</span>`;
    else if (so) ra += `<span class="m-so">${so}</span>`;
    else if (tu && TU_KHOA.has(tu)) ra += `<span class="m-kw">${tu}</span>`;
    else if (tu && ma[m.index! + tu.length] === '(') ra += `<span class="m-ham">${tu}</span>`;
    else ra += thoat(tat);
    cuoi = m.index! + tat.length;
  }
  return ra + thoat(ma.slice(cuoi));
}
