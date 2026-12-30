/** Bỏ dấu tiếng Việt + về chữ thường, dùng khi so khớp tìm kiếm */
export function boDau(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Số kiểu Việt: 2200 → "2.200" */
export function so(n: number): string {
  return n.toLocaleString('vi-VN');
}
