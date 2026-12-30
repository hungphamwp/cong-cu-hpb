// Hàm thuần cho công cụ phụ đề: mốc thời gian, xuất SRT / VTT / TXT, cắt âm thanh thành đoạn.

export interface DongPhuDe {
  /** giây */
  bd: number;
  kt: number;
  chu: string;
}

const hai = (n: number) => String(n).padStart(2, '0');

/** 3725.5 → "01:02:05,500" (SRT) hoặc "01:02:05.500" (VTT) */
export function mocDayDu(giay: number, dau: ',' | '.' = ','): string {
  const ms = Math.max(0, Math.round(giay * 1000));
  const g = Math.floor(ms / 3600000);
  const p = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${hai(g)}:${hai(p)}:${hai(s)}${dau}${String(ms % 1000).padStart(3, '0')}`;
}

/** Mốc gọn để hiện trong ô sửa: 65.2 → "01:05,2" */
export function mocGon(giay: number): string {
  const ds = Math.max(0, Math.round(giay * 10));
  const g = Math.floor(ds / 36000);
  const p = Math.floor((ds % 36000) / 600);
  const s = Math.floor((ds % 600) / 10);
  return `${g ? `${g}:` : ''}${hai(p)}:${hai(s)},${ds % 10}`;
}

/** Đọc mốc người dùng gõ: "1:05,2", "65", "00:01:05.200". Sai định dạng trả về null. */
export function docMoc(chu: string): number | null {
  const s = chu.trim().replace(',', '.');
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(s)) return null;
  return s.split(':').reduce((tong, phan) => tong * 60 + Number(phan), 0);
}

/** Chữ của 1 dòng khi ghi ra file: có cách ngắt hàng thì chia hàng, không thì giữ nguyên */
const chuRa = (chu: string, ngat?: { kyTu: number; soHang: number }) =>
  ngat && !chu.includes('\n') ? ngatHang(chu, ngat.kyTu, ngat.soHang).join('\n') : chu.trim();

export function raSrt(ds: DongPhuDe[], ngat?: { kyTu: number; soHang: number }): string {
  return ds.map((d, i) => `${i + 1}\n${mocDayDu(d.bd)} --> ${mocDayDu(d.kt)}\n${chuRa(d.chu, ngat)}\n`).join('\n');
}

export function raVtt(ds: DongPhuDe[], ngat?: { kyTu: number; soHang: number }): string {
  return 'WEBVTT\n\n' + ds.map((d) => `${mocDayDu(d.bd, '.')} --> ${mocDayDu(d.kt, '.')}\n${chuRa(d.chu, ngat)}\n`).join('\n');
}

export function raTxt(ds: DongPhuDe[]): string {
  return ds.map((d) => d.chu.trim()).join('\n') + '\n';
}

/** Số ký tự tối đa của 1 dòng phụ đề (khoảng 2 hàng chữ trên video) */
export const DAI_DONG = 84;

/**
 * Dòng dài quá thì tách thành nhiều dòng ngắn, ưu tiên ngắt ở dấu câu, thời gian chia theo số ký tự.
 * Mô hình chỉ cho mốc theo cả câu nên mốc của các dòng con là ước lượng.
 */
export function tachDongDai(d: DongPhuDe, toiDa = DAI_DONG): DongPhuDe[] {
  const chu = d.chu.trim();
  // dài hơn chút ít thì để nguyên, tách ra sẽ thành 2 dòng cụt
  if (chu.length <= toiDa * 1.05) return [{ ...d, chu }];
  const soPhan = Math.ceil(chu.length / toiDa);
  const dich = chu.length / soPhan;
  const phan: string[] = [];
  let con = chu;
  while (phan.length < soPhan - 1 && con.length > toiDa * 0.6) {
    // tìm chỗ ngắt gần mốc "dich" nhất: dấu câu được ưu tiên hơn dấu cách
    let tot = -1;
    let diem = Infinity;
    for (let i = 8; i < Math.min(con.length - 8, toiDa); i++) {
      if (con[i] !== ' ') continue;
      const truoc = con[i - 1];
      const phat = /[.!?…]/.test(truoc) ? 0 : /[,;:]/.test(truoc) ? 6 : 14;
      const x = Math.abs(i - dich) + phat;
      if (x < diem) [diem, tot] = [x, i];
    }
    if (tot < 0) break;
    phan.push(con.slice(0, tot).trim());
    con = con.slice(tot + 1).trim();
  }
  phan.push(con);
  const tong = phan.reduce((a, x) => a + x.length, 0);
  const dai = d.kt - d.bd;
  let tu = d.bd;
  return phan.map((x, i) => {
    const kt = i === phan.length - 1 ? d.kt : tu + (dai * x.length) / tong;
    const dong = { bd: tu, kt, chu: x };
    tu = kt;
    return dong;
  });
}

export const TAN_SO = 16000;
const DAI_DOAN = 30;

/** Độ to trung bình (RMS) của 1 khúc âm thanh */
export function doTo(am: Float32Array, tu: number, den: number): number {
  let tong = 0;
  for (let i = tu; i < den; i++) tong += am[i] * am[i];
  return Math.sqrt(tong / Math.max(1, den - tu));
}

/**
 * Chia âm thanh 16 kHz thành các đoạn dài tối đa 30 giây. Điểm cắt được dời về chỗ lặng nhất
 * trong 6 giây cuối của mỗi đoạn để không cắt ngang 1 từ.
 */
export function chiaDoan(am: Float32Array): { tu: number; den: number }[] {
  const kq: { tu: number; den: number }[] = [];
  const toiDa = DAI_DOAN * TAN_SO;
  const khung = Math.round(0.1 * TAN_SO);
  let tu = 0;
  while (tu < am.length) {
    let den = Math.min(am.length, tu + toiDa);
    if (den < am.length) {
      let nhoNhat = Infinity;
      let cho = den;
      for (let i = den - 6 * TAN_SO; i + khung <= den; i += khung) {
        const d = doTo(am, i, i + khung);
        if (d < nhoNhat) {
          nhoNhat = d;
          cho = i + Math.round(khung / 2);
        }
      }
      den = cho;
    }
    kq.push({ tu, den });
    tu = den;
  }
  return kq;
}

// ---------- phần thêm cho bản nâng cấp: nhập file, ngắt hàng, gộp tách, xuất ASS / JSON ----------

/** Mốc thời gian của từng từ (karaoke). Không bắt buộc: không có thì ước lượng theo số ký tự. */
export interface TuPhuDe {
  bd: number;
  kt: number;
  chu: string;
}
export interface DongCoTu extends DongPhuDe {
  tu?: TuPhuDe[];
}

/** Đọc mốc trong file SRT / VTT: "00:01:05,200", "01:05.200", "1:05" */
function docMocFile(s: string): number | null {
  const k = s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (!k) return null;
  const ms = k[4] ? Number(k[4].padEnd(3, '0')) : 0;
  return Number(k[1] ?? 0) * 3600 + Number(k[2]) * 60 + Number(k[3]) + ms / 1000;
}

/** Đọc nội dung file .srt hoặc .vtt thành danh sách dòng. Bỏ thẻ định dạng (<i>, {\an8}...). */
export function docFilePhuDe(noiDung: string): DongPhuDe[] {
  const chu = noiDung.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const khoi = chu.split(/\n{2,}/);
  const kq: DongPhuDe[] = [];
  for (const k of khoi) {
    const hang = k.split('\n').filter((h) => h.trim() !== '');
    const viTri = hang.findIndex((h) => h.includes('-->'));
    if (viTri < 0) continue;
    const [trai, phai] = hang[viTri].split('-->');
    const bd = docMocFile(trai);
    // VTT có thể ghi thêm cài đặt sau mốc kết thúc: "00:05.000 align:start"
    const kt = docMocFile((phai ?? '').trim().split(/\s+/)[0] ?? '');
    if (bd === null || kt === null || kt <= bd) continue;
    const noi = hang
      .slice(viTri + 1)
      .map((h) => h.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').trim())
      .filter(Boolean)
      .join('\n');
    if (noi) kq.push({ bd, kt, chu: noi });
  }
  return kq.sort((a, b) => a.bd - b.bd);
}

/**
 * Chia chữ thành tối đa `soHang` hàng, mỗi hàng khoảng `kyTu` ký tự, các hàng dài gần bằng nhau.
 * Chữ dài hơn sức chứa thì hàng cuối dài hơn (người dùng nên tách dòng).
 */
export function ngatHang(chu: string, kyTu = 42, soHang = 2): string[] {
  const tuDs = chu.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!tuDs.length) return [];
  const tong = tuDs.join(' ').length;
  if (tong <= kyTu || soHang <= 1) return [tuDs.join(' ')];
  const can = Math.min(soHang, Math.ceil(tong / kyTu));
  const dich = tong / can;
  const hang: string[] = [];
  let hienTai = '';
  for (const t of tuDs) {
    const thu = hienTai ? `${hienTai} ${t}` : t;
    const conHang = can - hang.length;
    // sang hàng mới khi vượt quá mức chia đều (và còn hàng để sang)
    if (hienTai && conHang > 1 && (thu.length > kyTu || Math.abs(thu.length - dich) > Math.abs(hienTai.length - dich))) {
      hang.push(hienTai);
      hienTai = t;
    } else hienTai = thu;
  }
  if (hienTai) hang.push(hienTai);
  return hang;
}

/** Dịch cả file đi `ms` mili giây (âm là sớm hơn). Mốc không xuống dưới 0. */
export function dichThoiGian<T extends DongCoTu>(ds: T[], ms: number): T[] {
  const d = ms / 1000;
  return ds.map((x) => {
    const bd = Math.max(0, x.bd + d);
    const kt = Math.max(bd + 0.1, x.kt + d);
    return { ...x, bd, kt, tu: x.tu?.map((t) => ({ ...t, bd: Math.max(0, t.bd + d), kt: Math.max(0, t.kt + d) })) };
  });
}

/** Gộp 2 dòng liền nhau thành 1 */
export function gopDong(a: DongCoTu, b: DongCoTu): DongCoTu {
  const tu = a.tu && b.tu ? [...a.tu, ...b.tu] : undefined;
  return { bd: Math.min(a.bd, b.bd), kt: Math.max(a.kt, b.kt), chu: `${a.chu.trim()} ${b.chu.trim()}`.trim(), tu };
}

/**
 * Tách 1 dòng tại vị trí ký tự `cho` (vị trí con trỏ trong ô chữ). Không có vị trí thì tách ở dấu cách gần giữa nhất.
 * Mốc chia theo tỉ lệ số ký tự, hoặc theo mốc từ nếu có.
 */
export function tachDong(d: DongCoTu, cho?: number): [DongCoTu, DongCoTu] | null {
  const chu = d.chu;
  let vt = cho ?? -1;
  if (vt <= 0 || vt >= chu.length) {
    const giua = chu.length / 2;
    let tot = -1;
    for (let i = 1; i < chu.length - 1; i++) if (/\s/.test(chu[i]) && (tot < 0 || Math.abs(i - giua) < Math.abs(tot - giua))) tot = i;
    vt = tot;
  }
  if (vt <= 0 || vt >= chu.length) return null;
  const truoc = chu.slice(0, vt).trim();
  const sau = chu.slice(vt).trim();
  if (!truoc || !sau) return null;
  let giuaTg = d.bd + ((d.kt - d.bd) * truoc.length) / (truoc.length + sau.length);
  let tuA: TuPhuDe[] | undefined;
  let tuB: TuPhuDe[] | undefined;
  if (d.tu?.length) {
    const soTuTruoc = truoc.split(/\s+/).length;
    tuA = d.tu.slice(0, soTuTruoc);
    tuB = d.tu.slice(soTuTruoc);
    if (tuA.length && tuB.length) giuaTg = (tuA[tuA.length - 1].kt + tuB[0].bd) / 2;
    else tuA = tuB = undefined;
  }
  return [
    { bd: d.bd, kt: giuaTg, chu: truoc, tu: tuA },
    { bd: giuaTg, kt: d.kt, chu: sau, tu: tuB },
  ];
}

/**
 * Mốc từng từ của 1 dòng: dùng mốc mô hình trả về nếu khớp số từ, không thì chia thời gian theo độ dài từ.
 */
export function mocTu(d: DongCoTu): TuPhuDe[] {
  const tuDs = d.chu.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (d.tu && d.tu.length === tuDs.length) return d.tu.map((t, i) => ({ ...t, chu: tuDs[i] }));
  const tong = tuDs.reduce((a, t) => a + t.length + 1, 0);
  let tg = d.bd;
  return tuDs.map((t) => {
    const kt = tg + ((d.kt - d.bd) * (t.length + 1)) / tong;
    const x = { bd: tg, kt, chu: t };
    tg = kt;
    return x;
  });
}

/**
 * Ghép các từ có mốc (Whisper trả theo từ) thành dòng phụ đề: tối đa `toiDa` ký tự, ngắt ở chỗ ngừng lâu
 * hoặc dấu kết câu.
 */
export function ghepTuThanhDong(tuDs: TuPhuDe[], toiDa = 84): DongCoTu[] {
  const kq: DongCoTu[] = [];
  let hien: TuPhuDe[] = [];
  const day = () => {
    if (!hien.length) return;
    kq.push({ bd: hien[0].bd, kt: hien[hien.length - 1].kt, chu: hien.map((t) => t.chu).join(' '), tu: hien });
    hien = [];
  };
  for (const t of tuDs) {
    const chu = t.chu.trim();
    if (!chu) continue;
    const truoc = hien[hien.length - 1];
    const dai = hien.reduce((a, x) => a + x.chu.length + 1, 0) + chu.length;
    if (truoc && (dai > toiDa || t.bd - truoc.kt > 0.8 || (/[.!?…]$/.test(truoc.chu) && dai > toiDa * 0.45))) day();
    hien.push({ ...t, chu });
  }
  day();
  return kq;
}

const assMau = (hex: string, doTrong = 0) => {
  const h = hex.replace('#', '').padEnd(6, '0');
  const a = Math.round(Math.max(0, Math.min(1, doTrong)) * 255);
  return `&H${a.toString(16).padStart(2, '0')}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase();
};
const mocAss = (giay: number) => {
  const cs = Math.max(0, Math.round(giay * 100));
  return `${Math.floor(cs / 360000)}:${hai(Math.floor((cs % 360000) / 6000))}:${hai(Math.floor((cs % 6000) / 100))}.${hai(cs % 100)}`;
};

export interface KieuChuAss {
  phong: string;
  /** cỡ chữ theo phần trăm chiều cao video */
  co: number;
  mau: string;
  mauVien: string;
  vien: number;
  coNen: boolean;
  mauNen: string;
  doDucNen: number;
  viTri: 'tren' | 'giua' | 'duoi';
  karaoke: boolean;
  mauKaraoke: string;
}

/** Xuất ASS có kiểu chữ (mở được trong Aegisub, VLC, CapCut bản máy tính) */
export function raAss(ds: DongCoTu[], k: KieuChuAss, rong = 1920, cao = 1080, kyTu = 42, soHang = 2): string {
  const can = k.viTri === 'tren' ? 8 : k.viTri === 'giua' ? 5 : 2;
  const co = Math.round((cao * k.co) / 100);
  const vien = k.coNen ? 3 : 1;
  const mauSau = k.coNen ? assMau(k.mauNen, 1 - k.doDucNen) : assMau(k.mauVien);
  const chinh = k.karaoke ? assMau(k.mauKaraoke) : assMau(k.mau);
  const phu = assMau(k.mau);
  const dau = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${rong}`,
    `PlayResY: ${cao}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${k.phong},${co},${chinh},${phu},${k.coNen ? mauSau : assMau(k.mauVien)},${mauSau},-1,0,0,0,100,100,0,0,${vien},${k.coNen ? Math.round(co * 0.25) : Math.max(0, k.vien)},0,${can},${Math.round(rong * 0.05)},${Math.round(rong * 0.05)},${Math.round(cao * 0.06)},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const dong = ds.map((d) => {
    let chu: string;
    if (k.karaoke) {
      chu = mocTu(d)
        .map((t) => `{\\kf${Math.max(1, Math.round((t.kt - t.bd) * 100))}}${t.chu}`)
        .join(' ');
    } else chu = ngatHang(d.chu, kyTu, soHang).join('\\N');
    return `Dialogue: 0,${mocAss(d.bd)},${mocAss(d.kt)},Default,,0,0,0,,${chu}`;
  });
  return [...dau, ...dong].join('\n') + '\n';
}

export function raJson(ds: DongCoTu[]): string {
  const tron = (x: number) => Math.round(x * 1000) / 1000;
  return JSON.stringify(
    ds.map((d, i) => ({
      so: i + 1,
      batDau: tron(d.bd),
      ketThuc: tron(d.kt),
      chu: d.chu.trim(),
      ...(d.tu?.length ? { tu: d.tu.map((t) => ({ batDau: tron(t.bd), ketThuc: tron(t.kt), chu: t.chu })) } : {}),
    })),
    null,
    2,
  );
}
