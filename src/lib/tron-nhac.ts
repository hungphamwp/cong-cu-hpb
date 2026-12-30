// Trộn giọng đọc với nhạc nền bằng OfflineAudioContext, chạy hoàn toàn trên trình duyệt.
// Nhạc tự lặp cho đủ dài, có đoạn nhạc dạo trước khi giọng vào, tự hạ nhạc khi có giọng (ducking), fade cuối.

export interface CaiDatNhac {
  /** âm lượng nhạc, 0 đến 1 */
  amLuong: number;
  /** tự hạ nhạc khi có giọng */
  haKhiCoGiong: boolean;
  /** số giây nhạc dạo trước khi giọng vào */
  nhacDao: number;
  /** số giây nhạc còn lại sau khi giọng đọc xong (có fade) */
  nhacCuoi: number;
}

export const TAN_SO_TRON = 44100;

/** Đọc file nhạc của người dùng (mp3, wav, m4a...) thành AudioBuffer */
export async function giaiMaNhac(file: Blob): Promise<AudioBuffer> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * @param giong   giọng đọc 1 kênh (float −1..1)
 * @param tanSo   tần số lấy mẫu của giọng
 * @param doanCoGiong  các khoảng [bắt đầu, kết thúc] (giây, tính trên dải giọng) đang có tiếng nói, để hạ nhạc
 * @returns 2 kênh trái phải ở 44.100 Hz
 */
export async function tronNhac(
  giong: Float32Array,
  tanSo: number,
  nhac: AudioBuffer,
  cd: CaiDatNhac,
  doanCoGiong: [number, number][],
): Promise<Float32Array[]> {
  const daiGiong = giong.length / tanSo;
  const tong = cd.nhacDao + daiGiong + cd.nhacCuoi;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(tong * TAN_SO_TRON)), TAN_SO_TRON);

  const bufGiong = ctx.createBuffer(1, Math.max(1, giong.length), tanSo);
  bufGiong.copyToChannel(giong as Float32Array<ArrayBuffer>, 0);
  const nguonGiong = ctx.createBufferSource();
  nguonGiong.buffer = bufGiong;
  nguonGiong.connect(ctx.destination);
  nguonGiong.start(cd.nhacDao);

  const nguonNhac = ctx.createBufferSource();
  nguonNhac.buffer = nhac;
  nguonNhac.loop = true;
  const g = ctx.createGain();
  nguonNhac.connect(g).connect(ctx.destination);
  const goc = cd.amLuong;
  const thap = goc * 0.25; // hạ còn 1/4 (khoảng −12 dB) khi có giọng
  g.gain.setValueAtTime(0, 0);
  g.gain.linearRampToValueAtTime(goc, Math.min(0.6, tong / 4));
  if (cd.haKhiCoGiong && goc > 0) {
    // gộp các khoảng có giọng cách nhau dưới 0,8 giây để nhạc không nhấp nhô liên tục
    const gop: [number, number][] = [];
    for (const [a, b] of doanCoGiong) {
      const t = [a + cd.nhacDao, b + cd.nhacDao] as [number, number];
      const cuoi = gop[gop.length - 1];
      if (cuoi && t[0] - cuoi[1] < 0.8) cuoi[1] = t[1];
      else gop.push(t);
    }
    for (const [a, b] of gop) {
      const vao = Math.max(0.61, a - 0.25);
      g.gain.setValueAtTime(goc, vao);
      g.gain.linearRampToValueAtTime(thap, Math.max(vao + 0.05, a));
      g.gain.setValueAtTime(thap, b);
      g.gain.linearRampToValueAtTime(goc, b + 0.45);
    }
  }
  // fade cuối 2 giây (hoặc cả đoạn cuối nếu ngắn hơn)
  const fadeDai = Math.min(2.5, Math.max(0.5, cd.nhacCuoi + 0.5));
  const batDauFade = Math.max(0, tong - fadeDai);
  g.gain.cancelScheduledValues(batDauFade);
  g.gain.setValueAtTime(cd.haKhiCoGiong && batDauFade < cd.nhacDao + daiGiong ? thap : goc, batDauFade);
  g.gain.linearRampToValueAtTime(0, tong);
  nguonNhac.start(0);
  nguonNhac.stop(tong);

  const kq = await ctx.startRendering();
  const trai = kq.getChannelData(0);
  const phai = kq.getChannelData(1);
  // chống vỡ tiếng khi cộng giọng và nhạc
  let dinh = 0;
  for (let i = 0; i < trai.length; i++) dinh = Math.max(dinh, Math.abs(trai[i]), Math.abs(phai[i]));
  const tran = 0.966;
  if (dinh > tran) {
    const k = tran / dinh;
    for (let i = 0; i < trai.length; i++) {
      trai[i] *= k;
      phai[i] *= k;
    }
  }
  return [new Float32Array(trai), new Float32Array(phai)];
}
