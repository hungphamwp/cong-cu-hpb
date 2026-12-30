// Tạo bản mờ của 1 ảnh để làm nền. Tự tính trên điểm ảnh nên trình duyệt nào cũng ra giống nhau
// (Safari chưa có bộ lọc mờ cho canvas). Bản mờ nhỏ, khi vẽ phóng to lên vẫn mịn.

function moHop(d: Uint8ClampedArray, r: number, w: number, h: number): void {
  const tam = new Uint8ClampedArray(d.length);
  const lan = (nguon: Uint8ClampedArray, dich: Uint8ClampedArray, dai: number, soHang: number, buoc: number, buocHang: number) => {
    const rong = r * 2 + 1;
    for (let hang = 0; hang < soHang; hang++) {
      const goc = hang * buocHang;
      for (let k = 0; k < 4; k++) {
        let tong = 0;
        for (let i = -r; i <= r; i++) tong += nguon[goc + Math.min(dai - 1, Math.max(0, i)) * buoc + k];
        for (let i = 0; i < dai; i++) {
          dich[goc + i * buoc + k] = tong / rong;
          const vao = Math.min(dai - 1, i + r + 1);
          const ra = Math.max(0, i - r);
          tong += nguon[goc + vao * buoc + k] - nguon[goc + ra * buoc + k];
        }
      }
    }
  };
  // 3 lượt mờ hộp cho gần giống mờ Gauss
  for (let luot = 0; luot < 3; luot++) {
    lan(d, tam, w, h, 4, w * 4);
    lan(tam, d, h, w, w * 4, 4);
  }
}

/**
 * @param canh cạnh dài của bản mờ (điểm ảnh)
 * @param doMo bán kính mờ, tính theo tỉ lệ cạnh dài
 */
export function taoBanMo(nguon: CanvasImageSource, rong: number, cao: number, canh = 200, doMo = 0.05): HTMLCanvasElement {
  const k = canh / Math.max(rong, cao);
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, Math.round(rong * k));
  cv.height = Math.max(2, Math.round(cao * k));
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.imageSmoothingQuality = 'high';
  // nền trắng phòng ảnh PNG trong suốt
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(nguon, 0, 0, cv.width, cv.height);
  const duLieu = c.getImageData(0, 0, cv.width, cv.height);
  moHop(duLieu.data, Math.max(1, Math.round(canh * doMo)), cv.width, cv.height);
  c.putImageData(duLieu, 0, 0);
  return cv;
}
