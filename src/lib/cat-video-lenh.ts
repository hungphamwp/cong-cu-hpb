// Dựng lệnh ffmpeg cho công cụ cắt video: nhiều đoạn ghép lại, khung cắt, xoay, lật, tốc độ, âm lượng,
// mờ dần, nén, đổi định dạng, GIF. Hàm thuần, không đụng tới giao diện.

export interface Doan {
  bd: number;
  kt: number;
}
export interface KhungCat {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface TuyChonXuat {
  /** các đoạn GIỮ LẠI theo thứ tự thời gian (đã tính sẵn từ chế độ giữ hoặc xoá) */
  doan: Doan[];
  coTieng: boolean;
  /** cỡ khung hình gốc như trình duyệt hiển thị */
  rongGoc: number;
  caoGoc: number;
  khung: KhungCat | null;
  xoay: 0 | 90 | 180 | 270;
  latNgang: boolean;
  latDoc: boolean;
  tocDo: number;
  /** 1 là giữ nguyên, 0 là tắt tiếng, tối đa 2 */
  amLuong: number;
  fadeVao: number;
  fadeRa: number;
  /** cạnh ngắn tối đa (1080, 720, 480), 0 là giữ cỡ */
  doPhanGiai: number;
  crf: number;
  dinhDang: 'mp4' | 'webm' | 'mov';
}

const so = (n: number) => String(Math.round(n * 1000) / 1000);
const chan = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Gộp các đoạn chồng nhau; chế độ "xoa" thì lấy phần còn lại của video */
export function doanGiuLai(doan: Doan[], cheDo: 'giu' | 'xoa', dai: number): Doan[] {
  const sx = doan
    .map((d) => ({ bd: Math.max(0, Math.min(d.bd, d.kt)), kt: Math.min(dai, Math.max(d.bd, d.kt)) }))
    .filter((d) => d.kt - d.bd > 0.05)
    .sort((a, b) => a.bd - b.bd);
  const gop: Doan[] = [];
  for (const d of sx) {
    const cuoi = gop[gop.length - 1];
    if (cuoi && d.bd <= cuoi.kt + 0.01) cuoi.kt = Math.max(cuoi.kt, d.kt);
    else gop.push({ ...d });
  }
  if (cheDo === 'giu') return gop;
  const con: Doan[] = [];
  let tu = 0;
  for (const d of gop) {
    if (d.bd - tu > 0.05) con.push({ bd: tu, kt: d.bd });
    tu = d.kt;
  }
  if (dai - tu > 0.05) con.push({ bd: tu, kt: dai });
  return con;
}

export const tongDai = (doan: Doan[]) => doan.reduce((a, d) => a + (d.kt - d.bd), 0);

/** Thời lượng file ra (đã tính tốc độ) */
export const daiRa = (tc: Pick<TuyChonXuat, 'doan' | 'tocDo'>) => tongDai(tc.doan) / (tc.tocDo || 1);

/** Cỡ khung hình ra sau khi cắt khung, xoay và giới hạn độ phân giải (luôn là số chẵn) */
export function coRa(tc: Pick<TuyChonXuat, 'rongGoc' | 'caoGoc' | 'khung' | 'xoay' | 'doPhanGiai'>): { w: number; h: number } {
  let w = tc.khung ? tc.khung.w : tc.rongGoc;
  let h = tc.khung ? tc.khung.h : tc.caoGoc;
  if (tc.xoay === 90 || tc.xoay === 270) [w, h] = [h, w];
  if (tc.doPhanGiai > 0 && Math.min(w, h) > tc.doPhanGiai) {
    const tl = tc.doPhanGiai / Math.min(w, h);
    w *= tl;
    h *= tl;
  }
  return { w: chan(w), h: chan(h) };
}

/** Có chỉnh gì về hình, tiếng không (có thì không cắt nhanh bằng cách chép thẳng được) */
export function coChinhSua(tc: TuyChonXuat): boolean {
  return (
    tc.doan.length > 1 ||
    !!tc.khung ||
    tc.xoay !== 0 ||
    tc.latNgang ||
    tc.latDoc ||
    Math.abs(tc.tocDo - 1) > 0.001 ||
    Math.abs(tc.amLuong - 1) > 0.001 ||
    tc.fadeVao > 0 ||
    tc.fadeRa > 0 ||
    tc.doPhanGiai > 0
  );
}

/** Phần đầu lệnh: mỗi đoạn là 1 đầu vào có -ss/-t (tua nhanh tới đúng chỗ, không phải giải mã từ đầu file) */
function dauVao(vao: string, doan: Doan[]): string[] {
  return doan.flatMap((d) => ['-ss', so(d.bd), '-t', so(d.kt - d.bd), '-i', vao]);
}

/** Bộ lọc hình (sau khi đã ghép các đoạn): khung cắt, xoay, lật, cỡ, tốc độ, mờ dần */
function locHinh(tc: TuyChonXuat, choGif = false): string[] {
  const f: string[] = [];
  if (tc.khung) f.push(`crop=${chan(tc.khung.w)}:${chan(tc.khung.h)}:${Math.round(tc.khung.x)}:${Math.round(tc.khung.y)}`);
  if (tc.xoay === 90) f.push('transpose=1');
  else if (tc.xoay === 270) f.push('transpose=2');
  else if (tc.xoay === 180) f.push('hflip', 'vflip');
  if (tc.latNgang) f.push('hflip');
  if (tc.latDoc) f.push('vflip');
  if (!choGif) {
    if (tc.rongGoc > 0 && tc.caoGoc > 0) {
      const { w, h } = coRa(tc);
      f.push(`scale=${w}:${h}`, 'setsar=1');
    } else f.push('scale=trunc(iw/2)*2:trunc(ih/2)*2', 'setsar=1');
  }
  if (Math.abs(tc.tocDo - 1) > 0.001) f.push(`setpts=PTS/${so(tc.tocDo)}`);
  const dai = daiRa(tc);
  if (tc.fadeVao > 0) f.push(`fade=t=in:st=0:d=${so(Math.min(tc.fadeVao, dai / 2))}`);
  if (tc.fadeRa > 0) f.push(`fade=t=out:st=${so(Math.max(0, dai - tc.fadeRa))}:d=${so(Math.min(tc.fadeRa, dai / 2))}`);
  return f;
}

/** Bộ lọc tiếng: tốc độ (giữ cao độ), âm lượng, mờ dần */
function locTieng(tc: TuyChonXuat): string[] {
  const f: string[] = [];
  let s = tc.tocDo;
  // atempo chỉ nhận 0,5 đến 2 mỗi lần, ngoài khoảng đó thì xếp nhiều lần
  while (s > 2.0001) {
    f.push('atempo=2');
    s /= 2;
  }
  while (s < 0.4999) {
    f.push('atempo=0.5');
    s /= 0.5;
  }
  if (Math.abs(s - 1) > 0.001) f.push(`atempo=${so(s)}`);
  if (Math.abs(tc.amLuong - 1) > 0.001) f.push(`volume=${so(tc.amLuong)}`);
  const dai = daiRa(tc);
  if (tc.fadeVao > 0) f.push(`afade=t=in:st=0:d=${so(Math.min(tc.fadeVao, dai / 2))}`);
  if (tc.fadeRa > 0) f.push(`afade=t=out:st=${so(Math.max(0, dai - tc.fadeRa))}:d=${so(Math.min(tc.fadeRa, dai / 2))}`);
  return f;
}

/** Đồ thị lọc ghép các đoạn rồi áp bộ lọc. Trả về filter_complex và tên luồng ra. */
function doThi(tc: TuyChonXuat, hinh: string[] | null, tieng: string[] | null): { fc: string; v?: string; a?: string } {
  const n = tc.doan.length;
  const phan: string[] = [];
  let v: string | undefined;
  let a: string | undefined;
  const coA = !!tieng;
  if (n === 1) {
    if (hinh) {
      phan.push(`[0:v]${['setpts=PTS-STARTPTS', ...hinh].join(',')}[vo]`);
      v = '[vo]';
    }
    if (tieng) {
      phan.push(`[0:a]${['asetpts=PTS-STARTPTS', ...tieng].join(',')}[ao]`);
      a = '[ao]';
    }
  } else {
    const vao: string[] = [];
    for (let i = 0; i < n; i++) {
      if (hinh) {
        phan.push(`[${i}:v]setpts=PTS-STARTPTS[v${i}]`);
        vao.push(`[v${i}]`);
      }
      if (coA) {
        // nối các đoạn tiếng cho liền, đặt cùng tần số để bộ ghép không báo lỗi
        phan.push(`[${i}:a]aresample=48000,asetpts=PTS-STARTPTS[a${i}]`);
        vao.push(`[a${i}]`);
      }
    }
    phan.push(`${vao.join('')}concat=n=${n}:v=${hinh ? 1 : 0}:a=${coA ? 1 : 0}${hinh ? '[vc]' : ''}${coA ? '[ac]' : ''}`);
    if (hinh) {
      phan.push(hinh.length ? `[vc]${hinh.join(',')}[vo]` : '[vc]null[vo]');
      v = '[vo]';
    }
    if (tieng) {
      phan.push(tieng.length ? `[ac]${tieng.join(',')}[ao]` : '[ac]anull[ao]');
      a = '[ao]';
    }
  }
  return { fc: phan.join(';'), v, a };
}

/** Lệnh xuất video đã chỉnh (nén lại). Chưa có tên file ra. */
export function lenhVideo(vao: string, tc: TuyChonXuat): { lenh: string[]; duoi: string } {
  const giuTieng = tc.coTieng && tc.amLuong > 0.001;
  const { fc, v, a } = doThi(tc, [...locHinh(tc), 'format=yuv420p'], giuTieng ? locTieng(tc) : null);
  const lenh = [...dauVao(vao, tc.doan), '-filter_complex', fc, '-map', v!];
  if (a) lenh.push('-map', a);
  if (tc.dinhDang === 'webm') {
    // VP8 (giấy phép BSD), chế độ thời gian thực cho đỡ chậm trong trình duyệt
    const crf = Math.max(4, Math.min(63, Math.round(tc.crf * 1.2 - 8)));
    lenh.push('-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-crf', String(crf), '-b:v', '4M');
    if (a) lenh.push('-c:a', 'libopus', '-b:a', '128k');
  } else {
    lenh.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', String(tc.crf));
    if (a) lenh.push('-c:a', 'aac', '-b:a', '160k');
    lenh.push('-movflags', '+faststart');
  }
  if (!a) lenh.push('-an');
  return { lenh, duoi: tc.dinhDang };
}

/** Lệnh tách tiếng ra MP3 (có tính tốc độ, âm lượng, mờ dần và nhiều đoạn) */
export function lenhAm(vao: string, tc: TuyChonXuat, kbps: string): string[] {
  const { fc, a } = doThi(tc, null, locTieng(tc));
  return [...dauVao(vao, tc.doan), '-filter_complex', fc, '-map', a!, '-c:a', 'libmp3lame', '-b:a', `${kbps}k`];
}

export interface TuyChonGif {
  rong: number;
  fps: number;
  /** true: lặp mãi; false: chạy 1 lần */
  lap: boolean;
  kieu: 'thuong' | 'dao' | 'boomerang';
  /** giây tối đa của ảnh GIF ra */
  toiDa: number;
}

/** Số giây của video gốc (sau tốc độ) được lấy vào GIF */
export function daiGif(tc: TuyChonXuat, g: TuyChonGif): number {
  const gioi = g.kieu === 'boomerang' ? g.toiDa / 2 : g.toiDa;
  return Math.min(gioi, daiRa(tc));
}

export function lenhGif(vao: string, tc: TuyChonXuat, g: TuyChonGif): string[] {
  const dai = daiGif(tc, g);
  // mờ dần không áp cho GIF (bảng màu GIF ít, mờ dần ra dải màu xấu)
  const hinh = locHinh({ ...tc, fadeVao: 0, fadeRa: 0 }, true);
  hinh.push(`trim=duration=${so(dai)}`, 'setpts=PTS-STARTPTS', `fps=${g.fps}`, `scale=${g.rong}:-2:flags=lanczos`);
  if (g.kieu === 'dao') hinh.push('reverse');
  const { fc, v } = doThi(tc, hinh, null);
  let doThiGif = fc;
  let luong = v!;
  if (g.kieu === 'boomerang') {
    doThiGif += `;${luong}split[xuoi][nguoc0];[nguoc0]reverse[nguoc];[xuoi][nguoc]concat=n=2:v=1:a=0[bm]`;
    luong = '[bm]';
  }
  doThiGif += `;${luong}split[g1][g2];[g1]palettegen=stats_mode=diff[p];[g2][p]paletteuse=dither=bayer:bayer_scale=4[gif]`;
  return [...dauVao(vao, tc.doan), '-filter_complex', doThiGif, '-map', '[gif]', '-an', '-loop', g.lap ? '0' : '-1'];
}

/** Khung cắt lớn nhất theo tỉ lệ rong:cao, đặt giữa khung hình gốc */
export function khungTheoTiLe(rongGoc: number, caoGoc: number, tiLe: number): KhungCat {
  let w = rongGoc;
  let h = w / tiLe;
  if (h > caoGoc) {
    h = caoGoc;
    w = h * tiLe;
  }
  w = Math.floor(w / 2) * 2;
  h = Math.floor(h / 2) * 2;
  return { x: Math.round((rongGoc - w) / 2), y: Math.round((caoGoc - h) / 2), w, h };
}
