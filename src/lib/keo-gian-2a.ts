// Đổi tốc độ đọc mà giữ nguyên cao độ giọng (thuật toán WSOLA: cắt âm thành khung ngắn, xếp lại dày hoặc thưa hơn,
// mỗi khung dò vị trí khớp sóng nhất với khung trước để không bị lộp cộp).
// Công cụ giọng đọc cho mô hình Piper tự đọc nhanh/chậm (length_scale) trước, nhưng mô hình làm không chính xác
// (length_scale 0,5 chỉ ngắn còn khoảng 0,72), nên phần chênh còn lại được bù ở bước này.

/**
 * @param pcm    âm thanh 16 bit 1 kênh
 * @param tanSo  tần số lấy mẫu (Hz)
 * @param tocDo  1 = giữ nguyên, 1.3 = nhanh hơn 1,3 lần (ngắn đi 1,3 lần), 0.8 = chậm lại
 */
export function doiTocDo(pcm: Int16Array, tanSo: number, tocDo: number): Int16Array {
  if (!(tocDo > 0) || Math.abs(tocDo - 1) < 0.005 || pcm.length < tanSo * 0.1) return pcm;
  const khung = Math.round(tanSo * 0.03) & ~1; // 30 mili giây
  const buoc = khung >> 1; // các khung chồng nhau 50%
  const do_ = Math.round(tanSo * 0.012); // dò lệch tối đa 12 mili giây mỗi phía, đủ 1 chu kỳ giọng trầm
  const daiRa = Math.round(pcm.length / tocDo);
  const ra = new Float32Array(daiRa + khung);
  const cuaSo = new Float32Array(khung);
  for (let i = 0; i < khung; i++) cuaSo[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / khung);
  const lay = (i: number) => (i >= 0 && i < pcm.length ? pcm[i] : 0);

  let truoc = 0; // vị trí khung vừa dùng trong âm gốc
  for (let k = 0; k * buoc < daiRa; k++) {
    let vt = Math.round(k * buoc * tocDo);
    if (k > 0) {
      // đoạn nối tiếp tự nhiên của khung trước; tìm quanh vị trí lý thuyết chỗ giống đoạn này nhất
      const mau = truoc + buoc;
      let tot = 0;
      let diemTot = -Infinity;
      for (let d = -do_; d <= do_; d++) {
        const p = vt + d;
        if (p < 0 || p + khung > pcm.length) continue;
        let tich = 0;
        let nangLuong = 1;
        for (let i = 0; i < khung; i += 2) {
          const a = pcm[p + i];
          tich += a * lay(mau + i);
          nangLuong += a * a;
        }
        const diem = tich / Math.sqrt(nangLuong);
        if (diem > diemTot) [diemTot, tot] = [diem, d];
      }
      vt += tot;
    }
    const dau = k * buoc;
    for (let i = 0; i < khung; i++) ra[dau + i] += lay(vt + i) * cuaSo[i];
    truoc = vt;
  }
  const kq = new Int16Array(daiRa);
  for (let i = 0; i < daiRa; i++) {
    const v = ra[i];
    kq[i] = v > 32767 ? 32767 : v < -32768 ? -32768 : Math.round(v);
  }
  // nửa khung đầu chỉ có 1 lớp cửa sổ nên nhỏ tiếng dần lên trong 15 mili giây: chấp nhận, đầu câu vốn là khoảng lặng
  return kq;
}
