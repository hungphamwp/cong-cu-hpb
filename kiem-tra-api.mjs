// Kiểm bộ thư viện API giọng đọc (dist/api/) và trang tài liệu, chạy CHÉO TÊN MIỀN như lúc dùng thật:
//   - máy A (http://127.0.0.1:4471) giả làm giongdoc.hmarketing.vn: mọi yêu cầu đi qua worker/index.js thật,
//     ASSETS đọc file trong dist/ (nên kiểm luôn header CORS và đường dẫn trang con /api/ của Worker)
//   - máy B (http://localhost:4472) là trang HTML thuần của "bên thứ 3", nhúng thư viện bằng URL tuyệt đối của máy A
//   - máy C (http://127.0.0.1:4473) phục vụ dist/ thô như astro preview (chế độ đường dẫn /tao-giong-doc/api/)
// Cách chạy (cần build trước):
//   npx astro build && node kiem-tra-api.mjs                        đủ bài, có tải mô hình, whisper
//   PUBLIC_CHE_DO_TEN_MIEN=subdomain npx astro build && node kiem-tra-api.mjs --subdomain    chỉ kiểm trang, link, Worker
// File mô hình lấy từ ~/.cache/huggingface qua kiem-vieneu/phuc-vu-hf.mjs; bộ chạy onnxruntime tải từ jsDelivr nên cần mạng.
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, writeFile, stat, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { batPhucVuHF } from './kiem-vieneu/phuc-vu-hf.mjs';

const THU_MUC = path.dirname(new URL(import.meta.url).pathname);
const DIST = path.join(THU_MUC, 'dist');
const ANH = path.join(THU_MUC, 'anh-kiem', 'api');
const SUBDOMAIN = process.argv.includes('--subdomain');
const CONG_A = Number(process.env.CONG_API_A ?? 4471);
const CONG_B = CONG_A + 1;
const CONG_C = CONG_A + 2;
const GOC_A = `http://127.0.0.1:${CONG_A}`;
const GOC_B = `http://localhost:${CONG_B}`;
const GOC_C = `http://127.0.0.1:${CONG_C}`;

const ketQua = [];
const soDo = [];
async function kt(ten, ham) {
  const t0 = Date.now();
  try {
    await ham();
    ketQua.push({ ten, dat: true });
    console.log(`  ĐẠT   ${ten} (${((Date.now() - t0) / 1000).toFixed(1)} giây)`);
  } catch (e) {
    ketQua.push({ ten, dat: false, loi: String(e?.message ?? e).slice(0, 600) });
    console.log(`  HỎNG  ${ten}\n        → ${String(e?.message ?? e).slice(0, 600)}`);
  }
}
const do_ = (ten, gt) => (soDo.push(`${ten}: ${gt}`), console.log(`        · ${ten}: ${gt}`));

// ---------- máy phục vụ ----------
const KIEU = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ts': 'text/plain', '.xml': 'application/xml', '.txt': 'text/plain', '.wav': 'audio/wav' };

/** ASSETS giả: đọc file trong dist như Cloudflare (thư mục → index.html, không có → 404.html) */
async function docTinh(duong) {
  let p = decodeURIComponent(duong);
  if (p.endsWith('/')) p += 'index.html';
  let f = path.join(DIST, p);
  if (!f.startsWith(DIST)) return new Response('cấm', { status: 403 });
  let tt = await stat(f).catch(() => null);
  if (tt?.isDirectory()) {
    f = path.join(f, 'index.html');
    tt = await stat(f).catch(() => null);
  }
  if (!tt) return new Response(await readFile(path.join(DIST, '404.html')).catch(() => 'không có'), { status: 404, headers: { 'Content-Type': KIEU['.html'] } });
  return new Response(await readFile(f), { headers: { 'Content-Type': KIEU[path.extname(f)] ?? 'application/octet-stream', 'Content-Length': String(tt.size) } });
}

async function guiTraLoi(tl, r) {
  const dau = Object.fromEntries(r.headers);
  const than = r.body ? Buffer.from(await r.arrayBuffer()) : null;
  tl.writeHead(r.status, dau);
  tl.end(than);
}

function batMay(cong, xuLy, host = '127.0.0.1') {
  const may = http.createServer(async (yc, tl) => {
    try {
      await guiTraLoi(tl, await xuLy(yc));
    } catch (e) {
      tl.writeHead(500);
      tl.end(String(e));
    }
  });
  return new Promise((x) => (host ? may.listen(cong, host, () => x(may)) : may.listen(cong, () => x(may))));
}

const { default: worker } = await import('./worker/index.js');
const envWorker = { ASSETS: { fetch: async (r) => docTinh(new URL(r.url).pathname) } };

// A: giả giongdoc.hmarketing.vn qua worker thật
const mayA = await batMay(CONG_A, async (yc) => {
  const url = new URL(yc.url, 'https://giongdoc.hmarketing.vn');
  const r = await worker.fetch(new Request(url, { method: yc.method, redirect: 'manual' }), envWorker);
  // chuyển hướng tuyệt đối về giongdoc thì đổi lại thành máy A
  const loc = r.headers.get('location');
  if (loc?.startsWith('https://giongdoc.hmarketing.vn')) {
    const h = new Headers(r.headers);
    h.set('location', loc.replace('https://giongdoc.hmarketing.vn', GOC_A));
    return new Response(null, { status: r.status, headers: h });
  }
  return r;
});

// B: trang bên thứ 3 nhúng thư viện từ máy A
const TRANG_B = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Bên thứ 3</title></head><body>
<h1>Trang của bên thứ 3</h1>
<script type="module">
  import * as giongDoc from '${GOC_A}/api/giong-doc.js';
  window.giongDoc = giongDoc;
  window.sanSang = true;
</script></body></html>`;
const mayB = await batMay(CONG_B, async (yc) => {
  const p = new URL(yc.url, GOC_B).pathname;
  if (p === '/') return new Response(TRANG_B, { headers: { 'Content-Type': KIEU['.html'] } });
  if (p === '/giong-mau.wav') return new Response(await readFile(path.join(THU_MUC, 'kiem-vieneu', 'giong-mau-doan.wav')), { headers: { 'Content-Type': 'audio/wav' } });
  return new Response('không có', { status: 404 });
}, null); // nghe mọi địa chỉ (cả IPv6) vì trang mở bằng tên "localhost", khác hẳn tên miền với máy A
// C: dist thô (chế độ đường dẫn, như astro preview)
const mayC = await batMay(CONG_C, async (yc) => docTinh(new URL(yc.url, GOC_C).pathname));

// ---------- whisper ----------
const khopChu = (goc, chep) => {
  const tach = (x) => x.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const a = tach(goc);
  const b = tach(chep);
  const f = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) f[i][j] = a[i - 1] === b[j - 1] ? f[i - 1][j - 1] + 1 : Math.max(f[i - 1][j], f[i][j - 1]);
  return (f[a.length][b.length] / a.length) * 100;
};
const nghe = (wav) => {
  const w16 = wav.replace(/\.wav$/, '-16k.wav');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-ar', '16000', '-ac', '1', w16]);
  return execFileSync('whisper-cli', ['-m', path.join(os.homedir(), 'websites', 'whisper-models', 'ggml-small.bin'), '-l', 'vi', '-nt', '-np', '-f', w16], { encoding: 'utf8' }).replace(/\s+/g, ' ').trim();
};

await mkdir(ANH, { recursive: true });
const browser = await chromium.launch();
browser.on('disconnected', () => console.log('        ! trình duyệt mất kết nối (sập hoặc bị hộ vệ tắt)'));
const hf = await batPhucVuHF();

try {
  console.log(`\nWorker và header (${SUBDOMAIN ? 'bản build subdomain' : 'bản build đường dẫn'})`);
  await kt('Worker: thư viện, luồng phụ, dữ liệu giọng, bộ phiên âm trả CORS * và CORP cross-origin', async () => {
    const thu = await (await fetch(`${GOC_A}/api/v1/giong-doc.js`)).text();
    const tho = thu.match(/may-doc-tho\.js/);
    if (!tho) throw new Error('thư viện không nhắc tới may-doc-tho.js');
    for (const p of ['/api/giong-doc.js', '/api/v1/giong-doc.js', '/api/v1/may-doc-tho.js', '/api/v1/giong-doc.d.ts', '/giong-doc/vieneu/giong.json', '/giong-doc/vieneu/du-lieu/truc-ly.json', '/giong-doc/vieneu/sea_g2p.wasm', '/giong-doc/vieneu/sea_g2p_vi.gzbin']) {
      const r = await fetch(GOC_A + p, { method: 'HEAD' });
      if (r.status !== 200 || r.headers.get('access-control-allow-origin') !== '*' || r.headers.get('cross-origin-resource-policy') !== 'cross-origin')
        throw new Error(`${p}: ${r.status} ${r.headers.get('access-control-allow-origin')} ${r.headers.get('cross-origin-resource-policy')}`);
    }
    const trang = await fetch(`${GOC_A}/`, { method: 'HEAD' });
    if (trang.headers.get('access-control-allow-origin')) throw new Error('trang thường không cần CORS');
  });
  await kt('Worker: giongdoc/api/ trả trang tài liệu, /api chuyển 301 sang /api/, congcu/tao-giong-doc/api/ chuyển sang giongdoc/api/', async () => {
    const env = { ASSETS: { fetch: async (r) => new Response(new URL(r.url).pathname) } };
    const goi = async (u) => {
      const r = await worker.fetch(new Request(u, { redirect: 'manual' }), env);
      return `${r.status} ${r.status < 300 ? await r.text() : r.headers.get('location')}`;
    };
    const mong = { 'https://giongdoc.hmarketing.vn/api/': '200 /tao-giong-doc/api/', 'https://giongdoc.hmarketing.vn/api': '301 https://giongdoc.hmarketing.vn/api/', 'https://giongdoc.hmarketing.vn/': '200 /tao-giong-doc/', 'https://giongdoc.hmarketing.vn/khac/': '200 /tao-giong-doc/', 'https://congcu.hmarketing.vn/tao-giong-doc/api/': '301 https://giongdoc.hmarketing.vn/api/', 'https://congcu.hmarketing.vn/tao-giong-doc/': '301 https://giongdoc.hmarketing.vn/', 'https://giongdoc.hmarketing.vn/api/giong-doc.js': '200 /api/giong-doc.js', 'https://congcu.hmarketing.vn/ghi-nguon/': '200 /ghi-nguon/' };
    for (const [u, m] of Object.entries(mong)) {
      const r = await goi(u);
      if (r !== m) throw new Error(`${u} → ${r}, mong ${m}`);
    }
    const banDo = JSON.parse(await readFile(path.join(THU_MUC, 'worker', 'ban-do.json'), 'utf8'));
    if (!banDo.trangCon?.['tao-giong-doc']?.includes('api')) throw new Error(`ban-do.json thiếu trangCon: ${JSON.stringify(banDo.trangCon)}`);
  });
  await kt('REST API thật: GET /v1/suc-khoe trả 200, POST /v1/doc không khoá trả 401 thieu_khoa (không dùng khoá thật)', async () => {
    const sk = await fetch('https://apigiong.hmarketing.vn/v1/suc-khoe');
    const j = await sk.json();
    do_('GET /v1/suc-khoe', `${sk.status} ${JSON.stringify(j)}`);
    if (sk.status !== 200 || j.trang_thai !== 'tot' || j.so_giong !== 157) throw new Error(`${sk.status} ${JSON.stringify(j)}`);
    const d = await fetch('https://apigiong.hmarketing.vn/v1/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chu: 'Xin chào.' }) });
    const jd = await d.json();
    do_('POST /v1/doc không khoá', `${d.status} ${JSON.stringify(jd)}`);
    if (d.status !== 401 || jd.loi !== 'thieu_khoa') throw new Error(`${d.status} ${JSON.stringify(jd)}`);
  });
  await kt('Dung lượng thư viện', async () => {
    const tep = ['giong-doc.js', 'may-doc-tho.js'];
    for (const t of tep) do_(`dist/api/v1/${t}`, `${((await stat(path.join(DIST, 'api', 'v1', t))).size / 1024).toFixed(1)} KB`);
    const { readdir } = await import('node:fs/promises');
    let tong = 0;
    for (const t of await readdir(path.join(DIST, 'api', 'v1'))) tong += (await stat(path.join(DIST, 'api', 'v1', t))).size;
    do_('Cả thư mục dist/api/v1', `${(tong / 1024).toFixed(1)} KB`);
  });

  // ---------- trang tài liệu ----------
  const moTrang = async (url, rong) => {
    const ctx = await browser.newContext({ viewport: { width: rong, height: 900 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    await hf.gan(ctx);
    const page = await ctx.newPage();
    const loi = [];
    page.on('console', (m) => m.type() === 'error' && loi.push(m.text()));
    page.on('pageerror', (e) => loi.push(String(e)));
    await page.goto(url, { waitUntil: 'networkidle' });
    return { ctx, page, loi };
  };

  console.log('\nTrang tài liệu API');
  const urlTaiLieu = `${GOC_A}/api/`;
  await kt(`Trang tài liệu ở giongdoc/api/ (qua Worker) mở được, không lỗi console, đủ mục`, async () => {
    const { ctx, page, loi } = await moTrang(urlTaiLieu, 1440);
    const h1 = await page.innerText('h1');
    if (!/Giọng đọc tiếng Việt/.test(h1)) throw new Error(`h1: ${h1}`);
    for (const id of ['hai-cach', 'rest', 'bat-dau', 'thu-vien', 'chay-thu', 'vi-du', 'ham', 'nhan-ban', 'ma-giong', 'may-chu', 'giay-phep']) if (!(await page.$(`#${id}`))) throw new Error(`thiếu mục #${id}`);
    const chu = await page.innerText('main, body');
    for (const can of ['REST API có khoá', 'https://apigiong.hmarketing.vn', 'Nhận khoá miễn phí', '10.000 ký tự mỗi ngày', '10 lượt mỗi phút', '3.000 ký tự', 'thieu_khoa', 'het_han_muc_ngay', 'X-Han-Muc-Con-Lai', 'Miễn phí, không cần khoá, không giới hạn lượt', '2 GB', 'Apache-2.0', 'Common Voice', 'pip install vieneu']) if (!chu.includes(can)) throw new Error(`thiếu chữ “${can}”`);
    // REST API có khoá đứng trước thư viện JS; nút xin khoá trỏ trang liên hệ; không có khoá thật trên trang
    const thuTu = await page.evaluate(() => [...document.querySelectorAll('#rest, #thu-vien')].map((e) => e.id).join(','));
    if (thuTu !== 'rest,thu-vien') throw new Error(`thứ tự mục: ${thuTu}`);
    const lienHe = await page.$$eval('[data-lien-he-khoa]', (ds) => ds.map((a) => a.getAttribute('href')));
    if (!lienHe.length || lienHe.some((h) => h !== 'https://hmarketing.vn/lien-he/')) throw new Error(`nút liên hệ: ${lienHe}`);
    if (/hpb_gd_[a-z0-9]{32}/i.test(await page.content())) throw new Error('trang có chuỗi giống khoá thật');
    const soHang = await page.locator('#ds-ma-giong tr').count();
    if (soHang !== 157) throw new Error(`bảng mã giọng có ${soHang} dòng`);
    const canonical = await page.getAttribute('link[rel=canonical]', 'href');
    const linkApp = await page.getAttribute('nav[aria-label="Đường dẫn"] a', 'href');
    do_('canonical', canonical);
    do_('link về app', linkApp);
    if (SUBDOMAIN ? canonical !== 'https://giongdoc.hmarketing.vn/api/' || linkApp !== 'https://giongdoc.hmarketing.vn/' : canonical !== 'https://congcu.hmarketing.vn/tao-giong-doc/api/' || linkApp !== '/tao-giong-doc/')
      throw new Error(`canonical ${canonical}, link app ${linkApp}`);
    if (loi.length) throw new Error(`lỗi console: ${loi.join(' | ')}`);
    await ctx.close();
  });
  await kt('Trang tài liệu: nút Chép đưa đúng mã vào bộ nhớ tạm, tab React/Vue đổi được, ô tìm lọc mã giọng', async () => {
    const { ctx, page, loi } = await moTrang(urlTaiLieu, 1280);
    await page.click('#ma-nhanh [data-chep]');
    await page.waitForSelector('#ma-nhanh [data-chep][data-da-chep]');
    const chep = await page.evaluate(() => navigator.clipboard.readText());
    if (!chep.includes("import { taoMayDoc } from 'https://giongdoc.hmarketing.vn/api/giong-doc.js'") || chep.includes('<span')) throw new Error(`đã chép: ${chep.slice(0, 120)}`);
    if ((await page.innerText('#ma-nhanh [data-chep-chu]')) !== 'Đã chép') throw new Error('nút chưa đổi chữ');
    await page.click('#tab-python');
    if (!(await page.isVisible('#rest-python')) || (await page.isVisible('#rest-curl'))) throw new Error('tab Python của REST chưa hiện');
    await page.click('#rest-python [data-chep]');
    if (!(await page.evaluate(() => navigator.clipboard.readText())).includes('requests.post')) throw new Error('chép mã Python sai');
    await page.click('#tab-react');
    if (!(await page.isVisible('#vd-react')) || (await page.isVisible('#vd-html'))) throw new Error('tab React chưa hiện');
    await page.click('#vd-react [data-chep]');
    const chepReact = await page.evaluate(() => navigator.clipboard.readText());
    if (!chepReact.includes('useEffect')) throw new Error('chép mã React sai');
    await page.click('#tab-vue');
    if (!(await page.isVisible('#vd-vue'))) throw new Error('tab Vue chưa hiện');
    // chạy thử bằng khoá sai: gọi REST API thật, hiện đúng thông báo lỗi tiếng Việt của máy chủ
    await page.fill('#thu-khoa', 'hpb_gd_khoa-thu-khong-dung');
    if (await page.isVisible('#khoi-chat-luong')) throw new Error('có khoá mà vẫn hiện chọn chất lượng thư viện');
    await page.click('#thu-nut-doc');
    await page.waitForSelector('#thu-loi:visible', { timeout: 30000 });
    const baoLoiKhoa = await page.innerText('#thu-loi');
    do_('Chạy thử với khoá sai', baoLoiKhoa);
    if (!/401/.test(baoLoiKhoa) || !/sai_khoa/.test(baoLoiKhoa)) throw new Error(baoLoiKhoa);
    await page.fill('#thu-khoa', '');
    await page.fill('#tim-giong', 'thai-son');
    const hien = await page.locator('#ds-ma-giong tr:visible').count();
    if (hien !== 1 || !/1 giọng/.test(await page.innerText('#so-giong'))) throw new Error(`tìm thai-son ra ${hien} dòng`);
    await page.fill('#tim-giong', 'nữ trung');
    const nuTrung = await page.locator('#ds-ma-giong tr:visible').count();
    do_('Tìm “nữ trung”', `${nuTrung} giọng`);
    if (!nuTrung) throw new Error('tìm “nữ trung” không ra giọng nào');
    await page.fill('#tim-giong', 'zzzz');
    if (!(await page.isVisible('#khong-thay-giong'))) throw new Error('không hiện báo không thấy');
    // trình duyệt tự ghi 1 dòng lỗi mạng cho phản hồi 401 của lần thử khoá sai, đó là điều mong đợi
    const loiKhac = loi.filter((x) => !/status of 401/.test(x));
    if (loiKhac.length) throw new Error(`lỗi console: ${loiKhac.join(' | ')}`);
    await ctx.close();
  });
  await kt('Khối “Nhận khoá miễn phí” (route giả, không gọi thật): ca thành công hiện khoá 1 lần, chép được, điền sẵn vào Chạy thử; ca lỗi hiện thong_bao; email sai báo ngay', async () => {
    const { ctx, page, loi } = await moTrang(urlTaiLieu, 1280);
    const KHOA_GIA = 'hpb_gd_' + 'kiemthu'.repeat(4) + 'abcd';
    let lan = 0;
    const daGui = [];
    await page.route('https://apigiong.hmarketing.vn/v1/dang-ky', async (r) => {
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      daGui.push(r.request().postDataJSON());
      lan++;
      if (lan === 1) return r.fulfill({ status: 409, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ loi: 'email_da_co_khoa', thong_bao: 'Email này đã nhận khoá rồi. Bạn tìm lại khoá trong ghi chú đã lưu hoặc liên hệ HPB.' }) });
      if (lan === 2) return r.fulfill({ status: 429, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ loi: 'qua_so_khoa_ngay', thong_bao: 'Hôm nay đã tạo quá 3 khoá, bạn thử lại vào ngày mai nhé.' }) });
      return r.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ khoa: KHOA_GIA, han_muc_ngay: 10000, ten: 'Bài kiểm' }) });
    });
    // email sai: báo ngay, không gọi máy chủ
    await page.fill('#nk-email', 'khong-phai-email');
    await page.click('#nk-nut');
    await page.waitForSelector('#nk-loi:visible');
    if (!/Email chưa đúng/.test(await page.innerText('#nk-loi')) || daGui.length) throw new Error('email sai chưa báo đúng');
    await page.fill('#nk-email', 'kiem@vi-du.vn');
    await page.fill('#nk-ten', 'Bài kiểm');
    for (const mong of ['đã nhận khoá rồi', 'quá 3 khoá']) {
      await page.click('#nk-nut');
      await page.waitForFunction((m) => document.querySelector('#nk-loi')?.textContent.includes(m) && !document.querySelector('#nk-loi').hidden, mong, { timeout: 10000 });
    }
    await page.click('#nk-nut');
    await page.waitForSelector('#nk-xong:visible', { timeout: 10000 });
    if ((await page.innerText('#nk-khoa')) !== KHOA_GIA) throw new Error('không hiện khoá');
    if (!/Khoá chỉ hiện 1 lần, hãy lưu lại/.test(await page.innerText('#nk-xong'))) throw new Error('thiếu dòng nhắc lưu khoá');
    if (!/10\.000 ký tự/.test(await page.innerText('#nk-xong'))) throw new Error('thiếu hạn mức');
    if (await page.isVisible('#nk-loi')) throw new Error('lỗi cũ chưa ẩn');
    if ((await page.inputValue('#thu-khoa')) !== KHOA_GIA) throw new Error('chưa điền khoá vào Chạy thử');
    await page.click('#nk-chep');
    if ((await page.evaluate(() => navigator.clipboard.readText())) !== KHOA_GIA) throw new Error('chép khoá sai');
    if (JSON.stringify(daGui.at(-1)) !== JSON.stringify({ email: 'kiem@vi-du.vn', ten: 'Bài kiểm' })) throw new Error(`thân gửi: ${JSON.stringify(daGui)}`);
    await (await page.$('#nhan-khoa')).screenshot({ path: path.join(ANH, 'nhan-khoa-xong.png') });
    const loiKhac = loi.filter((x) => !/status of (409|429)/.test(x));
    if (loiKhac.length) throw new Error(`lỗi console: ${loiKhac.join(' | ')}`);
    await ctx.close();
  });
  for (const rong of [375, 1440]) {
    await kt(`Chụp trang tài liệu khung ${rong}, không tràn ngang`, async () => {
      const { ctx, page, loi } = await moTrang(urlTaiLieu, rong);
      const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.screenshot({ path: path.join(ANH, `tai-lieu-${SUBDOMAIN ? 'subdomain-' : ''}${rong}.png`), fullPage: true });
      await page.screenshot({ path: path.join(ANH, `tai-lieu-dau-${SUBDOMAIN ? 'subdomain-' : ''}${rong}.png`) });
      if (tran > 0) throw new Error(`tràn ngang ${tran}px`);
      // khối bị cắt khuất (cha overflow hidden) cũng tính là tràn: mép phải không được vượt bề rộng màn hình
      const loMep = await page.evaluate(() =>
        [...document.querySelectorAll('h1, h2, p, li, .khoi-ma, .bang-cuon, .chay-thu, .hero-the')]
          .filter((e) => e.offsetParent && !e.closest('pre, .bang-cuon > table'))
          .map((e) => ({ e: e.tagName + '.' + e.className.split(' ')[0], r: Math.round(e.getBoundingClientRect().right) }))
          .filter((x) => x.r > innerWidth + 1),
      );
      if (loMep.length) throw new Error(`lố mép phải: ${JSON.stringify(loMep.slice(0, 4))}`);
      if (loi.length) throw new Error(`lỗi console: ${loi.join(' | ')}`);
      await ctx.close();
    });
  }
  await kt('App Tạo giọng đọc có khối “API cho lập trình viên” dẫn đúng trang tài liệu, hỏi đáp có nhắc API', async () => {
    const { ctx, page } = await moTrang(`${GOC_A}/`, 1280);
    const href = await page.getAttribute('#link-api', 'href');
    if (href !== (SUBDOMAIN ? 'https://giongdoc.hmarketing.vn/api/' : '/tao-giong-doc/api/')) throw new Error(`href ${href}`);
    const hd = await page.locator('details.hoi-dap').allInnerTexts();
    if (!hd.some((t) => /giongdoc\.hmarketing\.vn\/api/.test(t)) && !(await page.content()).includes('giongdoc.hmarketing.vn/api/')) throw new Error('hỏi đáp chưa nhắc API');
    if (!(await page.innerText('body')).includes('API cho lập trình viên')) throw new Error('thiếu chữ API cho lập trình viên');
    await ctx.close();
  });
  await kt(`Chế độ đường dẫn: /tao-giong-doc/api/ mở được trên dist thô (như astro preview)`, async () => {
    const { ctx, page, loi } = await moTrang(`${GOC_C}/tao-giong-doc/api/`, 1280);
    if (!/Giọng đọc tiếng Việt/.test(await page.innerText('h1'))) throw new Error('không ra trang tài liệu');
    if (loi.length) throw new Error(`lỗi console: ${loi.join(' | ')}`);
    await ctx.close();
  });
  if (!SUBDOMAIN) {
    await kt('Sitemap có trang tài liệu API', async () => {
      const xml = await readFile(path.join(DIST, 'sitemap-0.xml'), 'utf8');
      if (!xml.includes('https://congcu.hmarketing.vn/tao-giong-doc/api/')) throw new Error('thiếu');
    });
  } else {
    await kt('Sitemap (subdomain) ghi https://giongdoc.hmarketing.vn/api/', async () => {
      const xml = await readFile(path.join(DIST, 'sitemap-0.xml'), 'utf8');
      if (!xml.includes('<loc>https://giongdoc.hmarketing.vn/api/</loc>')) throw new Error('thiếu');
    });
  }

  if (!SUBDOMAIN) {
    // ---------- thư viện chạy chéo tên miền ----------
    console.log(`\nThư viện nhúng từ trang bên thứ 3 (${GOC_B}) gọi sang ${GOC_A}`);
    const ctx = await browser.newContext();
    await hf.gan(ctx);
    const page = await ctx.newPage();
    const loi = [];
    page.on('console', (m) => m.type() === 'error' && loi.push(m.text()));
    page.on('pageerror', (e) => loi.push(String(e)));
    await page.goto(GOC_B + '/');
    await page.waitForFunction(() => window.sanSang, null, { timeout: 30000 });
    const luu = async (b64, ten) => {
      const f = path.join(ANH, ten);
      await writeFile(f, Buffer.from(b64, 'base64'));
      return f;
    };
    // đọc trong trang, trả WAV dạng base64 để lưu ra đĩa
    const docTrongTrang = (chu, tc) =>
      page.evaluate(
        async ([chu, tc]) => {
          const kq = await window.may.doc(chu, tc);
          const b = new Uint8Array(await kq.wav.arrayBuffer());
          let s = '';
          for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
          const mp3 = kq.mp3 ? new Uint8Array(await kq.mp3.slice(0, 4).arrayBuffer()) : null;
          return { wav: btoa(s), tanSo: kq.tanSo, thoiLuong: kq.thoiLuong, soMau: kq.amThanh.length, phuDe: kq.phuDe, srt: kq.srt, mp3: kq.mp3 ? { co: kq.mp3.size, dau: [...mp3] } : null };
        },
        [chu, tc],
      );
    const docVaNghe = async (chu, tc, ten) => {
      const t0 = Date.now();
      const kq = await docTrongTrang(chu, tc);
      const f = await luu(kq.wav, ten);
      const chep = nghe(f);
      const khop = khopChu(chu, chep);
      do_(`doc() giọng ${tc.giong}`, `${((Date.now() - t0) / 1000).toFixed(1)} giây, âm ${kq.thoiLuong.toFixed(2)} giây, whisper khớp ${khop.toFixed(0)}%: ${chep}`);
      if (kq.tanSo !== 48000 || kq.soMau !== Math.round(kq.thoiLuong * 48000)) throw new Error(`tần số ${kq.tanSo}, ${kq.soMau} mẫu`);
      if (khop < 80) throw new Error(`whisper chỉ khớp ${khop.toFixed(0)}%: ${chep}`);
      return kq;
    };

    await kt('Nhúng thư viện từ tên miền khác: import thành công, có taoMayDoc, LoiGiongDoc, PHIEN_BAN', async () => {
      const ds = await page.evaluate(() => Object.keys(window.giongDoc).sort().join(','));
      if (!/LoiGiongDoc/.test(ds) || !/taoMayDoc/.test(ds) || !/PHIEN_BAN/.test(ds)) throw new Error(ds);
      do_('Hàm xuất ra', ds);
    });
    await kt('taoMayDoc({ chatLuong: "tiet-kiem" }) chạy chéo tên miền, báo tiến độ phần trăm và MB', async () => {
      const t0 = Date.now();
      const td = await page.evaluate(async () => {
        const td = [];
        window.may = await window.giongDoc.taoMayDoc({ chatLuong: 'tiet-kiem', onTienDo: (t) => td.push(t) });
        return td;
      });
      const tai = td.filter((t) => t.giai === 'tai');
      do_('Khởi động máy đọc (có tải mô hình qua bộ nhớ đệm HF)', `${((Date.now() - t0) / 1000).toFixed(1)} giây, ${td.length} lần báo tiến độ, tổng ${tai.at(-1)?.tongMB} MB`);
      if (!tai.length || !(tai.at(-1).tongMB > 200 && tai.at(-1).tongMB < 260) || !td.some((t) => t.giai === 'khoi-dong')) throw new Error(JSON.stringify(td.slice(-3)));
      const cl = await page.evaluate(() => window.may.chatLuong);
      if (cl !== 'tiet-kiem') throw new Error(cl);
    });
    await kt('dsGiong() ra 157 giọng VieNeu, đủ mã, tên, giới tính, miền, tuổi, phong cách', async () => {
      const ds = await page.evaluate(() => window.may.dsGiong());
      const coSan = ds.filter((g) => !g.rieng);
      if (coSan.length !== 157) throw new Error(`${coSan.length} giọng`);
      const g = coSan.find((x) => x.ma === 'thai-son');
      if (!g || g.gioiTinh !== 'nam' || g.mien !== 'nam' || !g.ten || !g.tuoi || !g.phongCach) throw new Error(JSON.stringify(g));
    });
    await kt('doc() 1 câu bằng giọng Trúc Ly, WAV 48 kHz, whisper khớp ≥ 80%', async () => {
      const kq = await docVaNghe('Cảm ơn các bạn đã lắng nghe, hẹn gặp lại vào tuần sau.', { giong: 'truc-ly' }, 'api-truc-ly.wav');
      if (kq.phuDe.length !== 1 || kq.phuDe[0].batDau !== 0 || !(kq.phuDe[0].ketThuc > 1)) throw new Error(JSON.stringify(kq.phuDe));
    });
    await kt('doc() 2 câu bằng giọng Thái Sơn, phong cách tin tức, có MP3, phụ đề 2 dòng, SRT, whisper khớp ≥ 80%', async () => {
      const kq = await docVaNghe('Hôm nay trời đẹp, chúng tôi đi dạo trong công viên. Buổi chiều cả nhà cùng ăn cơm.', { giong: 'thai-son', phongCach: 'tin-tuc', mp3: true }, 'api-thai-son.wav');
      if (kq.phuDe.length !== 2 || !(kq.phuDe[1].batDau > kq.phuDe[0].ketThuc) || !kq.srt.includes('-->') || !kq.srt.startsWith('1\n')) throw new Error(JSON.stringify(kq.phuDe) + kq.srt);
      const dauMp3 = kq.mp3?.dau ?? [];
      if (!kq.mp3 || kq.mp3.co < 2000 || !((dauMp3[0] === 0xff && (dauMp3[1] & 0xe0) === 0xe0) || String.fromCharCode(...dauMp3.slice(0, 3)) === 'ID3')) throw new Error(`mp3 ${JSON.stringify(kq.mp3)}`);
      do_('Phụ đề', JSON.stringify(kq.phuDe));
    });
    await kt('Lỗi trả về tiếng Việt: chữ rỗng (ma "chu"), giọng không có (ma "giong")', async () => {
      const l = await page.evaluate(async () => {
        const bat = async (f) => {
          try {
            await f();
            return null;
          } catch (e) {
            return { la: e instanceof window.giongDoc.LoiGiongDoc, ma: e.ma, msg: e.message };
          }
        };
        return [await bat(() => window.may.doc('   ')), await bat(() => window.may.doc('Xin chào.', { giong: 'khong-co' }))];
      });
      do_('Lỗi', l.map((x) => `${x?.ma}: ${x?.msg}`).join(' | '));
      if (!l[0]?.la || l[0].ma !== 'chu' || !/Chưa có chữ/.test(l[0].msg) || l[1]?.ma !== 'giong' || !/Không có giọng/.test(l[1].msg)) throw new Error(JSON.stringify(l));
    });
    await kt('nhanBan() từ 1 file mẫu 6 giây, lưu IndexedDB của trang bên thứ 3, đọc được (whisper ≥ 80%), xoá được', async () => {
      const t0 = Date.now();
      const g = await page.evaluate(async () => {
        const blob = await (await fetch('/giong-mau.wav')).blob();
        return window.may.nhanBan(blob, { ten: 'Giọng thử API' });
      });
      do_('Nhân bản (có tải bộ nhân bản lần đầu)', `${((Date.now() - t0) / 1000).toFixed(1)} giây, ${JSON.stringify(g)}`);
      if (!g.ma.startsWith('toi:') || g.ten !== 'Giọng thử API' || !(g.giay > 3)) throw new Error(JSON.stringify(g));
      const ds = await page.evaluate(() => window.may.dsGiong());
      if (!ds.some((x) => x.ma === g.ma && x.rieng)) throw new Error('dsGiong chưa có giọng nhân bản');
      const idb = await page.evaluate(
        (id) =>
          new Promise((x) => {
            const yc = indexedDB.open('hpb-giong-cua-toi');
            yc.onsuccess = () => {
              const r = yc.result.transaction('giong').objectStore('giong').get(id);
              r.onsuccess = () => x(r.result ? { emb: r.result.emb.length, codes: r.result.codes.length, goc: location.origin } : null);
            };
          }),
        g.ma.slice(4),
      );
      if (!idb || idb.emb !== 192 || idb.codes < 160 || idb.goc !== GOC_B) throw new Error(`IndexedDB ${JSON.stringify(idb)}`);
      await docVaNghe('Xin chào, đây là giọng đọc được nhân bản ngay trên trình duyệt.', { giong: g.ma }, 'api-nhan-ban.wav');
      await page.evaluate((ma) => window.may.xoaGiong(ma), g.ma);
      const conLai = await page.evaluate(() => window.may.dsGiong());
      if (conLai.some((x) => x.rieng)) throw new Error('xoá chưa được');
    });
    await kt('huy() giải phóng, gọi tiếp báo lỗi "da-giai-phong" tiếng Việt; không lỗi console suốt quá trình', async () => {
      const l = await page.evaluate(async () => {
        window.may.huy();
        try {
          await window.may.doc('Xin chào.');
          return null;
        } catch (e) {
          return { ma: e.ma, msg: e.message };
        }
      });
      if (l?.ma !== 'da-giai-phong') throw new Error(JSON.stringify(l));
      if (loi.length) throw new Error(`lỗi console: ${loi.join(' | ')}`);
    });
    do_('File mô hình phục vụ từ bộ nhớ đệm Hugging Face', `${hf.soTep()} file`);
    await ctx.close();

    await kt('Khối “Chạy thử ngay” trên trang tài liệu đọc được câu mẫu, hiện trình phát, phụ đề, không lỗi console', async () => {
      const { ctx, page, loi } = await moTrang(urlTaiLieu, 1280);
      await page.selectOption('#thu-giong', 'truc-ly');
      await page.click('#thu-nut-doc');
      await page.waitForFunction(() => document.documentElement.dataset.thuXong === '1', null, { timeout: 900_000 });
      const src = await page.getAttribute('#thu-phat', 'src');
      const pd = await page.locator('#thu-phu-de li').count();
      const tt = await page.innerText('#thu-tom-tat');
      do_('Chạy thử', tt);
      if (!src?.startsWith('blob:') || pd < 1 || !(await page.isVisible('#thu-tai-wav'))) throw new Error(`src ${src}, ${pd} dòng phụ đề`);
      await page.screenshot({ path: path.join(ANH, 'tai-lieu-chay-thu-1280.png') });
      await (await page.$('[data-chay-thu]')).screenshot({ path: path.join(ANH, 'tai-lieu-khoi-chay-thu.png') });
      if (loi.length) throw new Error(`lỗi console: ${loi.join(' | ')}`);
      await ctx.close();
    });
  }
} finally {
  await browser.close();
  hf.dong();
  for (const m of [mayA, mayB, mayC]) m.close();
}

const hong = ketQua.filter((k) => !k.dat);
console.log(`\n${ketQua.length - hong.length}/${ketQua.length} đạt`);
if (hong.length) {
  for (const h of hong) console.log(`HỎNG: ${h.ten} → ${h.loi}`);
  process.exitCode = 1;
}
