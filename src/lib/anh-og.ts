// Vẽ ảnh chia sẻ Open Graph 1200×630 theo 6 bố cục, và sinh thẻ meta og:, twitter:.

export const OG_RONG = 1200;
export const OG_CAO = 630;

export type BoCuc = 'trai' | 'giua' | 'anh-phai' | 'the' | 'tap-chi' | 'toi-gian';

export interface TuyChonOg {
  boCuc: BoCuc;
  tieuDe: string;
  moTa: string;
  nhan: string; // tên thương hiệu hoặc tên miền
  phong: string;
  nenKieu: 'mau' | 'dai' | 'anh';
  mau1: string;
  mau2: string;
  mauNhan: string; // màu nhấn
  anhNen: CanvasImageSource | null;
  anhNenRong: number;
  anhNenCao: number;
  logo: CanvasImageSource | null;
  logoRong: number;
  logoCao: number;
}

const hoPhong = (p: string) => `"${p}", "Montserrat Variable", sans-serif`;

/** Độ sáng tương đối của màu #rrggbb (0 tối, 1 sáng) */
export function doSang(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const kenh = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * kenh[0] + 0.7152 * kenh[1] + 0.0722 * kenh[2];
}

/** Ngắt chữ thành các dòng vừa bề rộng; quá số dòng thì cắt và thêm dấu … */
function ngatDong(ctx: CanvasRenderingContext2D, chu: string, rong: number, toiDa: number): string[] {
  const tu = chu.trim().split(/\s+/).filter(Boolean);
  const dong: string[] = [];
  let hien = '';
  for (const t of tu) {
    const thu = hien ? `${hien} ${t}` : t;
    if (ctx.measureText(thu).width <= rong || !hien) hien = thu;
    else {
      dong.push(hien);
      hien = t;
    }
  }
  if (hien) dong.push(hien);
  if (dong.length > toiDa) {
    const giu = dong.slice(0, toiDa);
    let cuoi = giu[toiDa - 1];
    while (cuoi.length > 1 && ctx.measureText(`${cuoi}…`).width > rong) cuoi = cuoi.slice(0, -1).trimEnd();
    giu[toiDa - 1] = `${cuoi}…`;
    return giu;
  }
  return dong;
}

/** Chọn cỡ chữ lớn nhất (từ coMax xuống coMin) để chữ nằm gọn trong soDong dòng */
function vuaCo(ctx: CanvasRenderingContext2D, chu: string, dam: number, phong: string, rong: number, soDong: number, coMax: number, coMin: number) {
  for (let co = coMax; co >= coMin; co -= 2) {
    ctx.font = `${dam} ${co}px ${hoPhong(phong)}`;
    const d = ngatDong(ctx, chu, rong, 99);
    if (d.length <= soDong) return { co, dong: d };
  }
  ctx.font = `${dam} ${coMin}px ${hoPhong(phong)}`;
  return { co: coMin, dong: ngatDong(ctx, chu, rong, soDong) };
}

function phuAnh(ctx: CanvasRenderingContext2D, anh: CanvasImageSource, aw: number, ah: number, x: number, y: number, w: number, h: number) {
  const tl = Math.max(w / aw, h / ah);
  const sw = w / tl;
  const sh = h / tl;
  ctx.drawImage(anh, (aw - sw) / 2, (ah - sh) / 2, sw, sh, x, y, w, h);
}

function toNen(ctx: CanvasRenderingContext2D, tc: TuyChonOg, x = 0, y = 0, w = OG_RONG, h = OG_CAO) {
  if (tc.nenKieu === 'anh' && tc.anhNen) {
    phuAnh(ctx, tc.anhNen, tc.anhNenRong, tc.anhNenCao, x, y, w, h);
    return;
  }
  if (tc.nenKieu === 'dai' || tc.nenKieu === 'anh') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, tc.mau1);
    g.addColorStop(1, tc.mau2);
    ctx.fillStyle = g;
  } else ctx.fillStyle = tc.mau1;
  ctx.fillRect(x, y, w, h);
}

/** Màu chữ hợp với nền: nền sáng thì chữ navy, nền tối hoặc ảnh thì chữ trắng */
function mauChuTheoNen(tc: TuyChonOg): { chinh: string; phu: string } {
  if (tc.nenKieu === 'anh' && tc.anhNen) return { chinh: '#FFFFFF', phu: 'rgba(255,255,255,0.82)' };
  const s = tc.nenKieu === 'mau' ? doSang(tc.mau1) : (doSang(tc.mau1) + doSang(tc.mau2)) / 2;
  return s > 0.45 ? { chinh: '#0E1430', phu: 'rgba(14,20,48,0.72)' } : { chinh: '#FFFFFF', phu: 'rgba(255,255,255,0.8)' };
}

function veLogo(ctx: CanvasRenderingContext2D, tc: TuyChonOg, x: number, y: number, canh: number, canGiua = false) {
  if (!tc.logo || !tc.logoRong) return 0;
  const tl = Math.min(canh / tc.logoRong, canh / tc.logoCao);
  const w = tc.logoRong * tl;
  const h = tc.logoCao * tl;
  ctx.drawImage(tc.logo, canGiua ? x - w / 2 : x, y + (canh - h) / 2, w, h);
  return w;
}

function veNhan(ctx: CanvasRenderingContext2D, tc: TuyChonOg, x: number, y: number, mau: string, canh: 'left' | 'center' = 'left') {
  if (!tc.nhan.trim()) return;
  ctx.font = `700 26px ${hoPhong(tc.phong)}`;
  ctx.fillStyle = mau;
  ctx.textAlign = canh;
  ctx.textBaseline = 'middle';
  ctx.fillText(tc.nhan.trim().slice(0, 60), x, y);
}

function veKhoiChu(
  ctx: CanvasRenderingContext2D,
  tc: TuyChonOg,
  x: number,
  y: number,
  rong: number,
  mau: { chinh: string; phu: string },
  canh: 'left' | 'center' = 'left',
  coMax = 72,
  soDong = 3,
  soDongMoTa = 2,
): number {
  ctx.textAlign = canh;
  ctx.textBaseline = 'alphabetic';
  const td = vuaCo(ctx, tc.tieuDe || 'Tiêu đề trang của bạn', 800, tc.phong, rong, soDong, coMax, 40);
  ctx.font = `800 ${td.co}px ${hoPhong(tc.phong)}`;
  ctx.fillStyle = mau.chinh;
  const caoDong = td.co * 1.16;
  td.dong.forEach((d, i) => ctx.fillText(d, x, y + td.co + i * caoDong));
  let cuoi = y + td.co + (td.dong.length - 1) * caoDong;
  if (tc.moTa.trim()) {
    ctx.font = `500 30px ${hoPhong(tc.phong)}`;
    ctx.fillStyle = mau.phu;
    const md = ngatDong(ctx, tc.moTa, rong, soDongMoTa);
    md.forEach((d, i) => ctx.fillText(d, x, cuoi + 70 + i * 42));
    cuoi += 70 + (md.length - 1) * 42;
  }
  return cuoi;
}

export function veOg(ctx: CanvasRenderingContext2D, tc: TuyChonOg) {
  const W = OG_RONG;
  const H = OG_CAO;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'left';
  switch (tc.boCuc) {
    case 'giua': {
      toNen(ctx, tc);
      if (tc.nenKieu === 'anh' && tc.anhNen) {
        ctx.fillStyle = 'rgba(14,20,48,0.55)';
        ctx.fillRect(0, 0, W, H);
      }
      const mau = mauChuTheoNen(tc);
      const coLogo = Boolean(tc.logo);
      if (coLogo) veLogo(ctx, tc, W / 2, 70, 96, true);
      veKhoiChu(ctx, tc, W / 2, coLogo ? 210 : 160, 980, mau, 'center', 70, 3);
      ctx.fillStyle = tc.mauNhan;
      ctx.fillRect(W / 2 - 40, H - 92, 80, 6);
      veNhan(ctx, tc, W / 2, H - 52, mau.phu, 'center');
      break;
    }
    case 'anh-phai': {
      const tach = 660;
      ctx.fillStyle = tc.nenKieu === 'mau' ? tc.mau1 : '#0E1430';
      ctx.fillRect(0, 0, tach, H);
      if (tc.anhNen) phuAnh(ctx, tc.anhNen, tc.anhNenRong, tc.anhNenCao, tach, 0, W - tach, H);
      else {
        const g = ctx.createLinearGradient(tach, 0, W, H);
        g.addColorStop(0, tc.mau1);
        g.addColorStop(1, tc.mau2);
        ctx.fillStyle = g;
        ctx.fillRect(tach, 0, W - tach, H);
        if (tc.logo) veLogo(ctx, tc, tach + (W - tach) / 2, H / 2 - 110, 220, true);
      }
      const nenTrai = tc.nenKieu === 'mau' ? tc.mau1 : '#0E1430';
      const mau = doSang(nenTrai) > 0.45 ? { chinh: '#0E1430', phu: 'rgba(14,20,48,0.72)' } : { chinh: '#FFFFFF', phu: 'rgba(255,255,255,0.8)' };
      ctx.fillStyle = tc.mauNhan;
      ctx.fillRect(tach - 8, 0, 8, H);
      if (tc.logo && tc.anhNen) veLogo(ctx, tc, 64, 56, 64);
      veNhan(ctx, tc, tc.logo && tc.anhNen ? 144 : 64, 88, mau.phu);
      veKhoiChu(ctx, tc, 64, 140, tach - 128, mau, 'left', 56, 4, 3);
      break;
    }
    case 'the': {
      toNen(ctx, tc);
      const p = 56;
      ctx.shadowColor = 'rgba(14,20,48,0.35)';
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 20;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(p, p, W - p * 2, H - p * 2, 32);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = tc.mauNhan;
      ctx.fillRect(p + 64, p + 56, 72, 8);
      const mau = { chinh: '#0E1430', phu: '#4A5170' };
      veKhoiChu(ctx, tc, p + 64, p + 92, W - p * 2 - 128 - (tc.logo ? 150 : 0), mau, 'left', 64, 3);
      if (tc.logo) veLogo(ctx, tc, W - p - 64 - 120, p + 56, 120);
      ctx.fillStyle = '#E1E4F0';
      ctx.fillRect(p + 64, H - p - 92, W - p * 2 - 128, 2);
      veNhan(ctx, tc, p + 64, H - p - 50, '#4A5170');
      break;
    }
    case 'tap-chi': {
      toNen(ctx, tc);
      const g = ctx.createLinearGradient(0, H * 0.2, 0, H);
      g.addColorStop(0, 'rgba(14,20,48,0)');
      g.addColorStop(1, 'rgba(14,20,48,0.92)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const mau = { chinh: '#FFFFFF', phu: 'rgba(255,255,255,0.82)' };
      // nhãn dạng viên thuốc ở góc trên
      if (tc.nhan.trim()) {
        ctx.font = `700 24px ${hoPhong(tc.phong)}`;
        const r = ctx.measureText(tc.nhan.trim().slice(0, 60)).width + 48;
        ctx.fillStyle = tc.mauNhan;
        ctx.beginPath();
        ctx.roundRect(64, 56, r, 52, 26);
        ctx.fill();
        ctx.fillStyle = doSang(tc.mauNhan) > 0.45 ? '#0E1430' : '#FFFFFF';
        ctx.textBaseline = 'middle';
        ctx.fillText(tc.nhan.trim().slice(0, 60), 88, 83);
      }
      if (tc.logo) veLogo(ctx, tc, W - 64 - 84, 48, 84);
      ctx.font = `800 64px ${hoPhong(tc.phong)}`;
      const td = vuaCo(ctx, tc.tieuDe || 'Tiêu đề trang của bạn', 800, tc.phong, W - 128, 2, 66, 40);
      const moTaDong = tc.moTa.trim() ? 1 : 0;
      const yDau = H - 64 - moTaDong * 50 - (td.dong.length - 1) * td.co * 1.14 - 8;
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = mau.chinh;
      ctx.font = `800 ${td.co}px ${hoPhong(tc.phong)}`;
      td.dong.forEach((d, i) => ctx.fillText(d, 64, yDau + i * td.co * 1.14));
      if (moTaDong) {
        ctx.font = `500 28px ${hoPhong(tc.phong)}`;
        ctx.fillStyle = mau.phu;
        ctx.fillText(ngatDong(ctx, tc.moTa, W - 128, 1)[0], 64, H - 64);
      }
      break;
    }
    case 'toi-gian': {
      ctx.fillStyle = tc.nenKieu === 'mau' ? tc.mau1 : '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, tc.mau1 === '#FFFFFF' || tc.nenKieu === 'mau' ? tc.mauNhan : tc.mau1);
      g.addColorStop(1, tc.mau2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 20, H);
      const nen = tc.nenKieu === 'mau' ? tc.mau1 : '#FFFFFF';
      const mau = doSang(nen) > 0.45 ? { chinh: '#0E1430', phu: '#4A5170' } : { chinh: '#FFFFFF', phu: 'rgba(255,255,255,0.8)' };
      veNhan(ctx, tc, 96, 96, doSang(tc.mauNhan) > 0.5 && doSang(nen) > 0.45 ? mau.chinh : tc.mauNhan);
      veKhoiChu(ctx, tc, 96, 150, W - 192 - 40, mau, 'left', 68, 3);
      if (tc.logo) veLogo(ctx, tc, W - 96 - 96, H - 96 - 96, 96);
      break;
    }
    default: {
      // trai: chữ bên trái, vòng trang trí bên phải
      toNen(ctx, tc);
      if (tc.nenKieu === 'anh' && tc.anhNen) {
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, 'rgba(14,20,48,0.9)');
        g.addColorStop(1, 'rgba(14,20,48,0.2)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = tc.mauNhan;
        ctx.beginPath();
        ctx.arc(W - 120, 120, 300, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.1;
        ctx.beginPath();
        ctx.arc(W - 40, H + 40, 260, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      const mau = mauChuTheoNen(tc);
      const rongLogo = veLogo(ctx, tc, 72, 64, 72);
      veNhan(ctx, tc, rongLogo ? 72 + rongLogo + 20 : 72, 100, mau.chinh);
      ctx.fillStyle = tc.mauNhan;
      ctx.fillRect(72, 190, 64, 8);
      veKhoiChu(ctx, tc, 72, 216, 900, mau, 'left', 72, 3);
    }
  }
  ctx.restore();
}

const thoat = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function taoMetaOg(o: { url: string; anh: string; tieuDe: string; moTa: string; tenTrang: string; alt: string }): string {
  const d: string[] = [];
  const m = (thuocTinh: string, ten: string, gt: string) => gt.trim() && d.push(`<meta ${thuocTinh}="${ten}" content="${thoat(gt.trim())}">`);
  m('property', 'og:type', 'website');
  m('property', 'og:url', o.url);
  m('property', 'og:title', o.tieuDe);
  m('property', 'og:description', o.moTa);
  m('property', 'og:image', o.anh);
  m('property', 'og:image:width', '1200');
  m('property', 'og:image:height', '630');
  m('property', 'og:image:alt', o.alt || o.tieuDe);
  m('property', 'og:site_name', o.tenTrang);
  m('property', 'og:locale', 'vi_VN');
  m('name', 'twitter:card', 'summary_large_image');
  m('name', 'twitter:title', o.tieuDe);
  m('name', 'twitter:description', o.moTa);
  m('name', 'twitter:image', o.anh);
  return d.join('\n');
}
