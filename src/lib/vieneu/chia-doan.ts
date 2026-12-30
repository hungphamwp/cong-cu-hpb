// Chia chữ thành đoạn (chunk) và các luật phụ của VieNeu-TTS v3 Turbo, chép đúng từ mã Python tham chiếu
// (vieneu_utils/phonemize_text.py và vieneu_utils/core_utils.py, Apache-2.0):
// tách câu nhận biết ngoặc/trích dẫn → chuẩn hoá từng câu → đóng gói theo độ dài ĐÃ chuẩn hoá (max_chars 256)
// → chốt dấu câu cuối → gộp đoạn quá ngắn; trần số khung theo độ dài phiên âm; bộ canh "nói thêm".
// Thuần hàm, không đụng DOM.
import type { SeaG2p } from './g2p.ts';

/** độ dài theo điểm mã (như len() của Python) */
const dai = (s: string) => {
  let n = 0;
  for (const _ of s) n++;
  return n;
};
const laKhoangTrang = (c: string | undefined) => c !== undefined && /^\s$/u.test(c);

// ─── tách câu ───────────────────────────────────────────────────────────────
const MO_DONG: Record<string, string> = { '(': ')', '[': ']', '{': '}', '“': '”', '‘': '’', '«': '»', '‹': '›', '「': '」', '『': '』' };
const MO = new Set(Object.keys(MO_DONG));
const DONG = new Set(Object.values(MO_DONG));
const KET_CAU = new Set(['.', '!', '?', '…']);
const DONG_SAU = new Set([...DONG, '"', "'", '’', '”']);

function quetCau(chu: string, theoNgoac: boolean): [string[], boolean] {
  const cau: string[] = [];
  const n = chu.length;
  let dau = 0;
  let i = 0;
  let sau = 0;
  let trongNhay = false;
  while (i < n) {
    const c = chu[i];
    if (theoNgoac && c === '"') trongNhay = !trongNhay;
    else if (theoNgoac && MO.has(c)) sau++;
    else if (theoNgoac && DONG.has(c)) {
      if (sau) sau--;
    } else if (KET_CAU.has(c) && sau === 0 && !trongNhay) {
      let j = i + 1;
      while (j < n && KET_CAU.has(chu[j])) j++;
      while (j < n && DONG_SAU.has(chu[j])) j++;
      if (j >= n || laKhoangTrang(chu[j])) {
        cau.push(chu.slice(dau, j));
        dau = i = j;
        continue;
      }
      i = j;
      continue;
    }
    i++;
  }
  if (dau < n) cau.push(chu.slice(dau));
  return [cau.map((s) => s.trim()).filter(Boolean), sau === 0 && !trongNhay];
}

export function tachCau(chu: string): string[] {
  if (!chu) return [];
  const [cau, canBang] = quetCau(chu, true);
  return canBang ? cau : quetCau(chu, false)[0];
}

// ─── đóng gói câu thành đoạn ─────────────────────────────────────────────────
const TU_NOI = new Set('và nhưng hoặc song rồi nên vì nếu khi để do bởi'.split(' '));
const CAP_NOI = new Set(
  [
    ['sau', 'khi'], ['trước', 'khi'], ['trong', 'khi'], ['mỗi', 'khi'], ['đến', 'khi'], ['tới', 'khi'], ['cho', 'nên'], ['cho', 'đến'],
    ['bởi', 'vì'], ['nếu', 'như'], ['tuy', 'nhiên'], ['thế', 'nhưng'], ['vì', 'vậy'], ['vì', 'thế'], ['do', 'đó'], ['sau', 'đó'],
  ].map(([a, b]) => `${a}\u0000${b}`),
);
const laCap = (a: string, b: string) => CAP_NOI.has(`${a}\u0000${b}`);
const BO_NOI = new Set([...'"\'“”‘’()[]«»…']);
function khoaNoi(t: string): string {
  const k = [...t];
  let a = 0;
  let b = k.length;
  while (a < b && BO_NOI.has(k[a])) a++;
  while (b > a && BO_NOI.has(k[b - 1])) b--;
  return k.slice(a, b).join('').toLowerCase();
}
// từ đọc số của bộ chuẩn hoá (_NUMBER_WORDS bên Python), mỗi phần tử 1 từ
const SO_CHU = new Set(['không', 'một', 'mốt', 'hai', 'ba', 'bốn', 'tư', 'năm', 'lăm', 'sáu', 'bảy', 'tám', 'chín']
  .concat(['mười', 'mươi', 'trăm', 'nghìn', 'ngàn', 'triệu', 'tỷ', 'tỉ', 'linh', 'lẻ', 'phẩy', 'chấm']));
const laTuSo = (t: string) => {
  const k = khoaNoi(t);
  return SO_CHU.has(k) || /^\p{Nd}+$/u.test(k);
};
const duDuoi = (toiDa: number) => Math.min(15, Math.floor(toiDa / 8));
function vua(dang: number, them: number, toiDa: number): boolean {
  const tong = dang ? dang + 1 + them : them;
  const du = duDuoi(toiDa);
  return tong <= toiDa || (them <= du && tong <= toiDa + du);
}
const tachTu = (s: string) => s.match(/<en>.*?<\/en>|\S+/gisu) ?? [];
function daiKhoang(tu: string[], a: number, b: number): number {
  if (b <= a) return 0;
  let n = b - a - 1;
  for (let i = a; i < b; i++) n += dai(tu[i]);
  return n;
}
function catCanBang(tu: string[], a: number, dich: number, toiDa: number, toiThieuTrai: number): number {
  let tot: [number, number] | null = null;
  let thuong: [number, number] | null = null;
  let tran = a + 1;
  for (let j = a + 1; j < tu.length; j++) {
    const trai = daiKhoang(tu, a, j);
    if (trai > toiDa) break;
    tran = j;
    const k = khoaNoi(tu[j]);
    const truoc = khoaNoi(tu[j - 1]);
    const ke = j + 1 < tu.length ? khoaNoi(tu[j + 1]) : '';
    const d = Math.abs(trai - dich);
    const giuaCap = laCap(truoc, k);
    const tuNhien = (TU_NOI.has(k) || laCap(k, ke)) && !TU_NOI.has(truoc);
    if (tuNhien && !giuaCap && trai >= toiThieuTrai && (tot === null || d < tot[0])) tot = [d, j];
    const ok = !giuaCap && !(laTuSo(tu[j - 1]) && laTuSo(tu[j]));
    if (ok && (thuong === null || d < thuong[0])) thuong = [d, j];
  }
  if (tot) return tot[1];
  if (thuong) return thuong[1];
  let cuoi = tran;
  while (cuoi > a + 1 && laCap(khoaNoi(tu[cuoi - 1]), khoaNoi(tu[cuoi] ?? ''))) cuoi--;
  return cuoi;
}
function catManhDai(manh: string, toiDa: number): string[] {
  const tu = tachTu(manh);
  const toiThieu = Math.floor(toiDa / 3);
  const kq: string[] = [];
  let a = 0;
  while (a < tu.length) {
    const con = daiKhoang(tu, a, tu.length);
    if (con <= toiDa) {
      kq.push(tu.slice(a).join(' '));
      break;
    }
    let day = a + 1;
    while (day < tu.length && daiKhoang(tu, a, day + 1) <= toiDa) day++;
    if (vua(daiKhoang(tu, a, day), daiKhoang(tu, day, tu.length), toiDa)) {
      kq.push(tu.slice(a).join(' '));
      break;
    }
    const soManh = Math.ceil(con / toiDa);
    const b = catCanBang(tu, a, con / soManh, toiDa, toiThieu);
    kq.push(tu.slice(a, b).join(' '));
    a = b;
  }
  return kq;
}

export function dongGoiCau(cauDs: string[], toiDa = 256): string[] {
  const kq: string[] = [];
  let dem = '';
  for (let cau of cauDs) {
    cau = cau.trim();
    if (!cau) continue;
    if (dai(cau) > toiDa) {
      if (dem) {
        kq.push(dem);
        dem = '';
      }
      for (let p of cau.split(/(?<=[,;:\-–—])\s+/u)) {
        p = p.trim();
        if (!p) continue;
        if (vua(dai(dem), dai(p), toiDa)) dem = dem ? `${dem} ${p}` : p;
        else {
          if (dem) kq.push(dem);
          dem = p;
          if (dai(dem) > toiDa) {
            const m = catManhDai(dem, toiDa);
            kq.push(...m.slice(0, -1));
            dem = m.length ? m[m.length - 1] : '';
          }
        }
      }
    } else if (dem && !vua(dai(dem), dai(cau), toiDa)) {
      kq.push(dem);
      dem = cau;
    } else dem = dem ? `${dem} ${cau}` : cau;
  }
  if (dem) kq.push(dem);
  return kq.map((c) => c.trim()).filter(Boolean);
}

// ─── thẻ cảm xúc [cười] [thở dài] [hắng giọng] ───────────────────────────────
const THE_CAM_XUC: Record<string, number> = {
  chuckle: 1, 'cười': 1, cuoi: 1, sigh: 2, 'thở dài': 2, 'tho dai': 2, 'clear throat': 3, 'hắng giọng': 3, 'hang giong': 3,
};
const TACH_CAM_XUC = /(\[[^\]]+\]|<\|emotion_\d+\|>)/u;
const DAU_BAM = new Set([...'.,!?;:…)]}"\'’”']);
function maCamXuc(the: string): string | null {
  const t = the.trim();
  if (t.startsWith('<|')) return t;
  const k = THE_CAM_XUC[t.slice(1, -1).trim().toLowerCase()];
  return k !== undefined ? `<|emotion_${k}|>` : null;
}

export type LoaiNgat = 'para' | 'sentence' | 'minor';
export const NGHI_NGAT: Record<LoaiNgat, number> = { para: 0.7, sentence: 0.5, minor: 0.3 };

function chuanHoaCauGiuThe(cau: string, g: SeaG2p): string {
  if (!cau.includes('[') && !cau.includes('<|emotion_')) return g.chuanHoa(cau, false);
  const phan: string[] = [];
  cau.split(TACH_CAM_XUC).forEach((p, i) => {
    if (i % 2 === 1) phan.push(maCamXuc(p) ?? p);
    else if (p.trim()) phan.push(g.chuanHoa(p, false));
  });
  return phan.filter(Boolean).join(' ');
}

const doDaiThuc = (c: string) => dai(c.replace(/<\|emotion_\d+\|>/gu, '').trim());

function gopDoanNgan(doan: string[], ngat: LoaiNgat[], toiThieu: number): [string[], LoaiNgat[]] {
  while (doan.length > 1) {
    const ngan = doan.map((c, i) => [doDaiThuc(c), i]).filter(([d]) => d < toiThieu);
    if (!ngan.length) break;
    let i = ngan[0][1];
    for (const [d, k] of ngan) if (d < doDaiThuc(doan[i])) i = k;
    const ben: [[number, number], 'R' | 'L'][] = [];
    if (i < doan.length - 1) ben.push([[ngat[i] !== 'para' ? 1 : 0, -dai(doan[i + 1])], 'R']);
    if (i > 0) ben.push([[ngat[i - 1] !== 'para' ? 1 : 0, -dai(doan[i - 1])], 'L']);
    let chon = ben[0];
    for (const b of ben.slice(1)) if (b[0][0] > chon[0][0] || (b[0][0] === chon[0][0] && b[0][1] > chon[0][1])) chon = b;
    if (chon[1] === 'R') {
      doan[i] = `${doan[i]} ${doan.splice(i + 1, 1)[0]}`;
      ngat.splice(i, 1);
    } else {
      doan[i - 1] = `${doan[i - 1]} ${doan.splice(i, 1)[0]}`;
      ngat.splice(i - 1, 1);
    }
  }
  return [doan, ngat];
}

/** normalize_to_chunks_v3_with_gaps: chữ thô → (đoạn đã chuẩn hoá, loại ngắt giữa các đoạn) */
export function chiaDoanV3(chu: string, g: SeaG2p, toiDa = 256, toiThieu = 20): { doan: string[]; ngat: LoaiNgat[] } {
  if (!chu) return { doan: [], ngat: [] };
  const giuThe = chu.includes('[') || chu.includes('<|emotion_');
  let doan: string[] = [];
  let ngat: LoaiNgat[] = [];
  for (const para of chu.split(/[\r\n]+/u).filter((p) => p.trim())) {
    const cau = tachCau(para);
    if (!cau.length) continue;
    const daChuan = cau.map((c) => (giuThe ? chuanHoaCauGiuThe(c, g) : g.chuanHoa(c, false)));
    const goi = dongGoiCau(daChuan, toiDa);
    if (!goi.length) continue;
    if (doan.length) ngat.push('para');
    goi.forEach((c, j) => {
      if (j > 0) ngat.push('sentence');
      doan.push(c);
    });
  }
  doan = doan.map((c) => g.puncNorm(c));
  ngat = ngat.map((n, i) => (n === 'para' ? n : /[.!?]$/u.test(doan[i].trimEnd()) ? 'sentence' : 'minor'));
  [doan, ngat] = gopDoanNgan(doan, ngat, toiThieu);
  return { doan, ngat };
}

/** phonemize_text_with_emotions: 1 đoạn đã chia → chuỗi phiên âm đưa vào mô hình */
export function phienAmDoan(chu: string, g: SeaG2p): string {
  if (!chu.includes('[') && !chu.includes('<|emotion_')) return g.phienAm(chu, true);
  let ra = '';
  chu.split(TACH_CAM_XUC).forEach((p, i) => {
    const the = i % 2 === 1 ? maCamXuc(p) : null;
    if (the !== null) {
      ra = ra ? `${ra} ${the}` : the;
      return;
    }
    const ph = p && p.trim() ? g.phienAm(p, false) : '';
    if (!ph) return;
    if (!ra) ra = ph;
    else if (DAU_BAM.has(ph[0])) ra += ph;
    else ra += ` ${ph}`;
  });
  return g.puncNorm(ra);
}

// ─── trần số khung và bộ canh "nói thêm" ─────────────────────────────────────
const MARKUP = /<\|emotion_\d+\|>|<\/?en>/gu;
const NGUYEN_AM = new Set([...'aeiouyæɐɑɒɔəɘɛɜɤɯɵøœʉʊʌɪɨɚɝᵻᵿ']);
const laChu = (c: string) => /\p{L}/u.test(c);

export function demAmTiet(phienAm: string): number {
  let tong = 0;
  for (const tok of (phienAm || '').replace(MARKUP, '').split(/\s+/u).filter(Boolean)) {
    let nhom = 0;
    let trongNA = false;
    let daPhuAm = true;
    for (const c of tok) {
      if (NGUYEN_AM.has(c)) {
        if (!trongNA && daPhuAm) nhom++;
        trongNA = true;
        daPhuAm = false;
      } else if ('ːˈˌ'.includes(c) || /\p{Nd}/u.test(c)) {
        if ((c === 'ˈ' || c === 'ˌ') && nhom > 0) {
          trongNA = false;
          daPhuAm = true;
        } else trongNA = false;
      } else {
        trongNA = false;
        daPhuAm = true;
      }
    }
    if ([...tok].some(laChu)) tong += Math.max(1, nhom);
  }
  return tong;
}

export function chiCamXuc(phienAm: string): boolean {
  const p = phienAm || '';
  return p.includes('<|emotion_') && ![...p.replace(MARKUP, '')].some(laChu);
}

/** max_expected_frames */
export function tranKhung(phienAm: string): number {
  const daiHieu = dai((phienAm || '').replace(MARKUP, ''));
  let tran = 24 + Math.ceil(2 * daiHieu);
  if (chiCamXuc(phienAm)) return Math.min(tran, 13);
  if (!(phienAm || '').includes('<|emotion_')) {
    const at = Math.max(1, demAmTiet(phienAm));
    if (at <= 4 && daiHieu <= 24 * at) tran = Math.min(tran, 13 + 5 * (at - 1));
  }
  return tran;
}

export function demCumAm(wav: Float32Array, tanSo: number): number {
  const buoc = Math.max(1, Math.floor(tanSo * 0.01));
  const n = Math.floor(wav.length / buoc);
  if (n === 0) return 0;
  const env = new Float32Array(n);
  let dinh = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = i * buoc; k < (i + 1) * buoc; k++) s += wav[k] * wav[k];
    env[i] = Math.sqrt(s / buoc);
    if (env[i] > dinh) dinh = env[i];
  }
  if (dinh <= 1e-6) return 0;
  const nguong = dinh * 10 ** (-18 / 20);
  const cum: [number, number][] = [];
  let bd: number | null = null;
  let cuoi = -1;
  for (let i = 0; i < n; i++) {
    if (env[i] > nguong) {
      if (bd === null) bd = i;
      else if (i - cuoi > 6) {
        cum.push([bd, cuoi]);
        bd = i;
      }
      cuoi = i;
    }
  }
  if (bd !== null) cum.push([bd, cuoi]);
  return cum.filter(([a, b]) => b - a + 1 >= 3).length;
}

export type KetQuaCanh = [nghi: boolean, amTiet: number, cum: number, soKhung: number];

/** babble_suspect */
export function nghiNoiThem(wav: Float32Array, tanSo: number, phienAm: string, tran: number, soKhung: number): KetQuaCanh {
  if (chiCamXuc(phienAm)) return [soKhung >= tran - 1, 0, 0, soKhung];
  const at = demAmTiet(phienAm);
  if (at === 0 || at > 3 || phienAm.includes('<|emotion_')) return [false, at, 0, 0];
  const cum = demCumAm(wav, tanSo);
  const chamTran = at <= 2 && soKhung >= tran - 1;
  return [cum > at || chamTran, at, cum, soKhung];
}

/** babble_prefer */
export function nenThay(moi: KetQuaCanh, cu: KetQuaCanh): boolean {
  if (moi[0] !== cu[0]) return !moi[0];
  return moi[2] < cu[2] || (moi[2] === cu[2] && moi[3] < cu[3]);
}

/** đo im lặng hai đầu (edge_silence), ngưỡng −45 dB trên trung bình |x| cửa sổ 10 ms */
export function imLangHaiDau(wav: Float32Array, tanSo: number, nguongDb = -45): [number, number] {
  const n = wav.length;
  const cs = Math.max(1, Math.floor(0.01 * tanSo));
  const soCs = Math.floor(n / cs);
  if (soCs === 0) return [n, 0];
  const ng = 10 ** (nguongDb / 20);
  let dau = -1;
  let cuoi = -1;
  for (let i = 0; i < soCs; i++) {
    let s = 0;
    for (let k = i * cs; k < (i + 1) * cs; k++) s += Math.abs(wav[k]);
    if (s / cs > ng) {
      if (dau < 0) dau = i;
      cuoi = i;
    }
  }
  if (dau < 0) return [n, 0];
  return [dau * cs, n - (cuoi + 1) * cs];
}

/** join_audio_chunks với silence_ps: chỉ chèn zeros cho đủ khoảng nghỉ tối thiểu theo loại ngắt */
export function ghepDoanAm(ds: Float32Array[], tanSo: number, nghi: number[]): Float32Array {
  if (!ds.length) return new Float32Array(0);
  const phan: Float32Array[] = [ds[0]];
  for (let i = 1; i < ds.length; i++) {
    const [dauTruoc, duoiTruoc0] = imLangHaiDau(ds[i - 1], tanSo);
    const duoiTruoc = dauTruoc === ds[i - 1].length ? ds[i - 1].length : duoiTruoc0;
    const [dauSau] = imLangHaiDau(ds[i], tanSo);
    const them = Math.max(0, Math.floor((nghi[i - 1] ?? 0) * tanSo) - duoiTruoc - dauSau);
    if (them > 0) phan.push(new Float32Array(them));
    phan.push(ds[i]);
  }
  let n = 0;
  for (const p of phan) n += p.length;
  const ra = new Float32Array(n);
  let vt = 0;
  for (const p of phan) {
    ra.set(p, vt);
    vt += p.length;
  }
  return ra;
}
