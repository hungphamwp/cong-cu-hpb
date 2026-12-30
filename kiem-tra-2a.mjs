// Kiểm 4 công cụ đợt 2 (nhóm A): giọng đọc, tách nền, phụ đề, cắt video.
//   node kiem-tra-2a.mjs                 kiểm cả 4
//   node kiem-tra-2a.mjs tao-giong-doc   chỉ kiểm công cụ nêu tên
//   thêm --whisper: chép lại file giọng đọc bằng lệnh `phu-de` để chắc là tiếng Việt nghe được
// Tự bật bản preview ở cổng 4391 (cần npm run build trước), xong tự tắt. Đổi cổng: CONG_KIEM=4405 node kiem-tra-2a.mjs
// Các công cụ này tải mô hình từ kho công khai nên máy kiểm phải có mạng.
// File mẫu (video, âm thanh có tiếng nói) tự tạo bằng ffmpeg và lệnh `say` vào thư mục anh-kiem/mau-2a.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readFile, stat, mkdir, copyFile, open } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { batPhucVuHF } from './kiem-vieneu/phuc-vu-hf.mjs';

let hfHua = null;
const phucVuHF = () => (hfHua ??= batPhucVuHF());

// đặt CONG_KIEM=<cổng> để chạy song song nhiều worktree mà không giẫm cổng của nhau
const CONG = process.env.CONG_KIEM ?? '4391';
const GOC = `http://localhost:${CONG}`;
const THU_MUC = path.dirname(new URL(import.meta.url).pathname);
const MAU = path.join(THU_MUC, 'anh-kiem', 'mau-2a');
const thamSo = process.argv.slice(2);
const DUNG_WHISPER = thamSo.includes('--whisper');
const chiKiem = thamSo.filter((t) => !t.startsWith('--'));
/** tham số thêm vào địa chỉ cho từng khung, để đo cả 2 bản mô hình */
const TRUY_VAN = { 'tach-nen-anh': { 375: '?ban=nhe', 1280: '?ban=dep' }, 'tao-phu-de': { 375: '?thiet-bi=wasm' } };
const KHUNG = [
  { ten: '1280', width: 1280, height: 800 },
  { ten: '375', width: 375, height: 812 },
];
const ketQua = [];
const soDo = [];
const ghi = (trang, khung, viec, dat, ghiChu = '') => ketQua.push({ trang, khung, viec, dat, ghiChu });
const do_ = (ten, giaTri) => soDo.push(`${ten}: ${giaTri}`);
const giay = (ms) => `${(ms / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây`;

async function songChua() {
  try {
    return (await fetch(GOC + '/')).ok;
  } catch {
    return false;
  }
}

async function taiVe(page, bamVao, choToiDa = 60000) {
  const [tai] = await Promise.all([page.waitForEvent('download', { timeout: choToiDa }), page.click(bamVao)]);
  const duongDan = await tai.path();
  return { ten: tai.suggestedFilename(), duongDan, dungLuong: (await stat(duongDan)).size };
}

/** Chụp cả trang ở trạng thái đang có kết quả, để soi giao diện */
async function chup(page, slug, khung, ten = 'co-ket-qua') {
  const thuMuc = path.join(THU_MUC, 'anh-kiem', slug);
  await mkdir(thuMuc, { recursive: true });
  await page.screenshot({ path: path.join(thuMuc, `${ten}-${khung.ten}.png`), fullPage: false });
  const o = await page.$('[data-cong-cu]');
  await o?.screenshot({ path: path.join(thuMuc, `${ten}-khoi-${khung.ten}.png`) });
}

/** Đọc cỡ ảnh PNG từ phần đầu file */
async function coPng(duongDan) {
  const b = await readFile(duongDan);
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { rong: b.readUInt32BE(16), cao: b.readUInt32BE(20), coAlpha: b[25] === 6 || b[25] === 4 };
}

function ffprobe(duongDan) {
  const ra = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type,width,height,sample_rate', '-of', 'json', duongDan], { encoding: 'utf8' });
  const j = JSON.parse(ra);
  return { dai: Number(j.format?.duration ?? 0), luong: j.streams ?? [] };
}

/** Tạo file mẫu 1 lần: video 12 giây có hình chuyển động + tiếng nói tiếng Việt, và file âm thanh riêng */
async function taoMau() {
  await mkdir(MAU, { recursive: true });
  const noi = path.join(MAU, 'noi.wav');
  const video = path.join(MAU, 'video-mau.mp4');
  if (!existsSync(noi)) {
    const aiff = path.join(MAU, 'noi.aiff');
    execFileSync('say', ['-v', 'Linh', '-o', aiff, 'Xin chào các bạn. Hôm nay chúng ta học cách làm video bằng điện thoại. Cảm ơn các bạn đã theo dõi.']);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', aiff, '-ar', '44100', '-ac', '1', noi]);
  }
  if (!existsSync(video)) {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=12', '-i', noi,
      '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '25', '-c:a', 'aac', '-b:a', '96k', '-t', '12', video]);
  }
  const avi = path.join(MAU, 'video-mau.avi');
  if (!existsSync(avi)) {
    // định dạng trình duyệt không xem trước được, để kiểm nhánh hỏi độ dài bằng ffmpeg
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', video, '-c:v', 'mpeg4', '-q:v', '6', '-c:a', 'libmp3lame', '-b:a', '96k', avi]);
  }
  const lon = path.join(MAU, 'qua-lon.mp4');
  if (!existsSync(lon)) {
    // file rỗng 301 MB (không chiếm chỗ thật trên ổ) để kiểm giới hạn dung lượng
    const f = await open(lon, 'w');
    await f.truncate(301 * 1024 * 1024);
    await f.close();
  }
  const nhac = path.join(MAU, 'nhac-thu.mp3');
  if (!existsSync(nhac)) {
    // nhạc nền thử 6 giây (2 nốt), ngắn hơn bài đọc để kiểm việc tự lặp
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
      '-filter_complex', '[0][1]concat=n=2:v=0:a=1,volume=0.5', '-ac', '2', '-ar', '44100', '-b:a', '128k', nhac]);
  }
  return { noi, video, avi, lon, nhac };
}

const LUONG = {
  'tao-giong-doc': async (page, kt, khung, mau) => {
    // File mô hình VieNeu (Hugging Face) lấy từ bản đã tải sẵn trong ~/.cache/huggingface, khỏi tải lại hơn 500 MB mỗi lần kiểm
    if (!page.context().__daGanHF) {
      page.context().__daGanHF = true;
      await (await phucVuHF()).gan(page.context());
    }
    // emb/codes của giọng VieNeu chỉ được nạp khi chọn giọng: ghi lại mọi lần trang tải file du-lieu/
    const napDuLieu = [];
    page.on('request', (r) => r.url().includes('/giong-doc/vieneu/du-lieu/') && napDuLieu.push(r.url().split('/').pop()));
    const doiDai = () => page.evaluate(() => new Promise((x) => {
      const a = document.querySelector('#may-phat');
      if (a.duration) x(a.duration); else a.addEventListener('loadedmetadata', () => x(a.duration), { once: true });
    }));
    const moNhom = async (id) => {
      if (!(await page.$eval(`#${id}`, (d) => d.open))) await page.click(`#${id} > summary`);
    };
    const dongNhom = async (id) => {
      if (await page.$eval(`#${id}`, (d) => d.open)) await page.click(`#${id} > summary`);
    };
    const taoXong = async (choToiDa = 300000) => {
      await page.click('#nut-tao');
      await page.waitForSelector('#khoi-xong', { state: 'hidden' });
      await page.waitForSelector('#khoi-xong:visible', { timeout: choToiDa });
      await page.waitForFunction(() => !document.querySelector('#nut-tao').hidden);
    };
    const docSrt = (chu) => chu.trim().split(/\n\s*\n/).map((k) => {
      const d = k.split('\n');
      const m = d[1]?.match(/^(\d{2}):(\d{2}):(\d{2}),(\d{3}) --> (\d{2}):(\d{2}):(\d{2}),(\d{3})$/);
      if (!/^\d+$/.test(d[0]) || !m) throw new Error(`khối SRT sai: ${JSON.stringify(k)}`);
      const g = (a, b, c, e) => +a * 3600 + +b * 60 + +c + +e / 1000;
      return { so: +d[0], dau: g(m[1], m[2], m[3], m[4]), cuoi: g(m[5], m[6], m[7], m[8]), chu: d.slice(2).join(' ') };
    });

    if (khung.ten === '1280') {
      await kt('Lúc mới mở: chỉ mở nhóm “Giọng và phong cách”, các nhóm khác gập', async () => {
        const mo = await page.$$eval('.nhom-cd', (ds) => ds.map((d) => `${d.id}:${d.open}`));
        if (mo.length < 5 || mo[0] !== 'nhom-giong:true' || mo.slice(1).some((m) => m.endsWith('true'))) throw new Error(mo.join(', '));
      });
    }
    await kt('Chưa nhập gì mà bấm tạo: báo lỗi dễ hiểu, không tải mô hình', async () => {
      await page.click('#nut-tao');
      await page.waitForSelector('#loi:visible');
      if (!(await page.innerText('#loi')).includes('chưa nhập')) throw new Error(await page.innerText('#loi'));
    });
    await kt('Dùng thử mẫu: đếm ký tự, ước tính thời lượng, xem trước cách đọc số, tiền, ngày, từ viết tắt', async () => {
      await page.click('#nut-mau');
      const n = Number((await page.innerText('#so-ky-tu')).replace(/\D/g, ''));
      await page.waitForSelector('#uoc-tinh:visible');
      const uoc = await page.innerText('#so-uoc-tinh');
      await page.click('#xem-doc summary');
      await page.waitForFunction(() => document.querySelector('#chu-se-doc')?.textContent?.length > 50);
      const doc = await page.innerText('#chu-se-doc');
      const can = ['phần trăm', 'đồng', 'Thành phố Hồ Chí Minh', 'ki lô gam', 'ki lô mét', 'tháng', 'giờ', 'phút', 'phẩy'];
      const thieu = can.filter((c) => !doc.includes(c));
      if (n < 100 || thieu.length || /\d/.test(doc) || !/^\d+:\d{2}$/.test(uoc) || uoc === '0:00') throw new Error(`${n} ký tự, ước tính ${uoc}, thiếu: ${thieu.join(', ')}, còn chữ số: ${/\d/.test(doc)}`);
      await page.click('#xem-doc summary');
    });
    await kt('Giọng đọc: có file nghe thử, bấm nghe thử thì phát, bấm lần nữa thì dừng', async () => {
      const ma = await page.$$eval('[data-nghe-thu]', (ds) => ds.map((d) => d.dataset.ngheThu));
      for (const m of ma) {
        const r = await fetch(`${GOC}/giong-mau/${m}.mp3`);
        if (!r.ok || Number(r.headers.get('content-length')) < 5000) throw new Error(`thiếu file nghe thử ${m}`);
      }
      if (!ma.includes('vi_VN-vais1000-medium')) throw new Error(`giọng: ${ma.join(', ')}`);
      const chuTrang = await page.innerText('body');
      if (/thử nghiệm|bản nhẹ|VIVOS|25hours/i.test(chuTrang)) throw new Error('trang còn nhắc giọng đã bỏ');
      await page.click(`[data-nghe-thu="${ma[0]}"]`);
      await page.waitForSelector(`[data-nghe-thu="${ma[0]}"][data-dang-phat]`);
      await page.click(`[data-nghe-thu="${ma[0]}"]`);
      await page.waitForSelector(`[data-nghe-thu="${ma[0]}"]:not([data-dang-phat])`);
    });
    await kt('Phong cách: bấm “Tin tức” đổi cả bộ thông số, chỉnh tay thì chuyển sang “Tuỳ chỉnh”', async () => {
      await page.click('[data-phong-cach="tin-tuc"]');
      await moNhom('nhom-toc-do');
      await moNhom('nhom-nghi');
      const gt = await page.evaluate(() => ['toc-do', 'bieu-cam', 'deu-nhip', 'nghi-cau'].map((id) => document.getElementById(id).value));
      if (gt.join('|') !== '1.1|0.45|0.55|380') throw new Error(`thông số Tin tức: ${gt.join('|')}`);
      if ((await page.innerText('#so-toc-do')) !== '1,1×') throw new Error(await page.innerText('#so-toc-do'));
      if (await page.isVisible('#chip-tuy-chinh')) throw new Error('chip Tuỳ chỉnh hiện sai lúc');
      await page.fill('#cao-do', '2');
      await page.waitForSelector('#chip-tuy-chinh:visible');
      if ((await page.$$('[data-phong-cach][aria-pressed="true"]')).length) throw new Error('vẫn còn phong cách được chọn');
      if ((await page.innerText('#so-cao-do')) !== '+2 bán cung') throw new Error(await page.innerText('#so-cao-do'));
      await page.click('[data-phong-cach="tu-nhien"]');
      const lai = await page.evaluate(() => ['toc-do', 'cao-do', 'nghi-cau'].map((id) => document.getElementById(id).value));
      if (lai.join('|') !== '1|0|500' || (await page.isVisible('#chip-tuy-chinh'))) throw new Error(`về Tự nhiên: ${lai.join('|')}`);
      await dongNhom('nhom-toc-do');
      await dongNhom('nhom-nghi');
    });
    let daiThuong = 0;
    await kt('Tạo giọng đọc: có thanh tiến độ, đọc xong 3 câu, hiện trình phát dạng sóng và danh sách câu', async () => {
      const t0 = Date.now();
      await page.click('#nut-tao');
      await page.waitForSelector('#tien-do:visible');
      const nhan = [];
      const hen = setInterval(async () => nhan.push(await page.innerText('#tien-do [data-tien-do-nhan]').catch(() => '')), 150);
      await page.waitForSelector('#khoi-xong:visible', { timeout: 300000 });
      clearInterval(hen);
      const tong = await page.innerText('#tong-ket');
      daiThuong = await doiDai();
      if (khung.ten === '1280') {
        do_('Giọng đọc: từ lúc bấm tới lúc xong (có tải mô hình lần đầu)', `${giay(Date.now() - t0)} cho ${daiThuong.toFixed(1)} giây âm thanh`);
        if (!nhan.some((n) => /Đang tải giọng đọc [\d,]+ MB, chỉ tải 1 lần/.test(n))) throw new Error(`không thấy dòng tải mô hình: ${[...new Set(nhan)].join(' | ')}`);
      } else do_('Giọng đọc: tạo lại khi mô hình đã lưu trong máy', `${giay(Date.now() - t0)} cho ${daiThuong.toFixed(1)} giây âm thanh`);
      const soCau = await page.locator('#ds-cau > li').count();
      const songRong = await page.$eval('#song', (c) => c.width);
      if (!tong.includes('3 câu') || daiThuong < 8 || soCau !== 3 || songRong < 100) throw new Error(`${tong} / ${daiThuong} / ${soCau} câu / sóng ${songRong}`);
      await chup(page, 'tao-giong-doc', khung);
    });
    await kt('Trình phát: bấm giữa dạng sóng thì tua tới giữa bài, nút phát/tạm dừng chạy', async () => {
      const hop = await page.$eval('#song', (c) => { const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await page.mouse.click(hop.x, hop.y);
      const t = await page.$eval('#may-phat', (a) => a.currentTime);
      if (Math.abs(t - daiThuong / 2) > daiThuong * 0.06) throw new Error(`tua tới ${t}, mong ${daiThuong / 2}`);
      await page.click('#nut-phat');
      await page.waitForFunction(() => !document.querySelector('#may-phat').paused);
      await page.click('#nut-phat');
      await page.waitForFunction(() => document.querySelector('#may-phat').paused);
      if (!/^\d+:\d{2}$/.test(await page.innerText('#tg-tong'))) throw new Error(await page.innerText('#tg-tong'));
    });
    await kt('Danh sách câu: bấm câu 2 thì phát từ đúng thời điểm câu đó', async () => {
      await page.click('[data-nghe-cau="1"]');
      await page.waitForFunction(() => !document.querySelector('#may-phat').paused);
      const t = await page.$eval('#may-phat', (a) => a.currentTime);
      const moc = await page.innerText('#ds-cau > li:nth-child(2) .moc-cau');
      const [p, g] = moc.split(':').map(Number);
      await page.click('#nut-phat');
      if (Math.abs(t - (p * 60 + g)) > 1.5) throw new Error(`đang ở ${t}, mốc câu ${moc}`);
    });
    await kt('Tải WAV: đúng định dạng 22.050 Hz, 16 bit, 1 kênh, tên file lấy từ chữ đầu bỏ dấu', async () => {
      const t = await taiVe(page, '#nut-wav');
      const b = await readFile(t.duongDan);
      if (b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt32LE(24) !== 22050 || b.readUInt16LE(22) !== 1 || t.dungLuong < 200000) throw new Error(JSON.stringify(t));
      if (t.ten !== 'xin-chao-cac-ban-hom-nay.wav') throw new Error(`tên file ${t.ten}`);
      await mkdir(path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc'), { recursive: true });
      const dich = path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc', 'giong-doc-mau.wav');
      await copyFile(t.duongDan, dich);
      if (DUNG_WHISPER && khung.ten === '1280') {
        execFileSync('phu-de', [dich], { stdio: 'ignore' });
        const chep = (await readFile(dich.replace(/\.wav$/, '.srt'), 'utf8')).split('\n').filter((d) => d && !/^\d+$|-->/.test(d)).join(' ');
        do_('Giọng đọc: whisper chép lại', chep);
        const can = ['nhiệt', 'cửa hàng', '12 giờ', '20%', '10km', 'thành phố'];
        const thieu = can.filter((c) => !chep.toLowerCase().replaceAll('phần trăm', '%').replaceAll(' ', '').includes(c.replaceAll(' ', '')));
        if (thieu.length) throw new Error(`whisper không nghe ra: ${thieu.join(', ')} | ${chep}`);
      }
    });
    await kt('Tải MP3 192 kbps: file MP3 hợp lệ, dài bằng bản WAV', async () => {
      const t = await taiVe(page, '#nut-mp3');
      const p = ffprobe(t.duongDan);
      const kbps = (t.dungLuong * 8) / p.dai / 1000;
      if (p.luong[0]?.codec_name !== 'mp3' || Math.abs(p.dai - daiThuong) > 0.5 || kbps < 170 || kbps > 215) throw new Error(`${JSON.stringify(p)} ${kbps} kbps`);
    });
    await kt('Tải phụ đề SRT: đúng định dạng, 3 câu, mốc tăng dần, nằm trong thời lượng, chữ giữ nguyên như gõ', async () => {
      const t = await taiVe(page, '#nut-srt');
      const chu = await readFile(t.duongDan, 'utf8');
      const ds = docSrt(chu);
      if (ds.length !== 3 || !t.ten.endsWith('.srt')) throw new Error(`${ds.length} khối, tên ${t.ten}`);
      ds.forEach((k, i) => {
        if (k.so !== i + 1 || k.cuoi <= k.dau || (i && k.dau < ds[i - 1].cuoi) || k.cuoi > daiThuong + 0.05) throw new Error(`khối ${i + 1}: ${JSON.stringify(k)}`);
      });
      if (!ds[1].chu.includes('350.000đ') || !ds[2].chu.includes('TP.HCM')) throw new Error(`chữ phụ đề: ${ds.map((k) => k.chu).join(' | ')}`);
    });
    if (khung.ten === '1280') {
      await kt('Tạo lại 1 câu: sửa chữ câu 3, chỉ đọc lại câu đó, bản cuối đổi theo', async () => {
        const truoc = await doiDai();
        await page.click('[data-sua-cau="2"]');
        await page.fill('#sua-cau-2', 'Cửa hàng mở cửa mỗi ngày.');
        await page.click('[data-tao-lai="2"]');
        await page.waitForFunction(() => document.querySelector('#ds-cau > li:nth-child(3) .chu-cau')?.textContent === 'Cửa hàng mở cửa mỗi ngày.', null, { timeout: 60000 });
        await page.waitForFunction((t) => Math.abs(document.querySelector('#may-phat').duration - t) > 0.5, truoc, { timeout: 20000 });
        const sau = await doiDai();
        await page.evaluate(() => document.querySelector('#may-phat').pause());
        do_('Giọng đọc: tạo lại câu 3', `dài ${truoc.toFixed(2)} → ${sau.toFixed(2)} giây`);
        if (!(sau < truoc - 1)) throw new Error(`${truoc} → ${sau}`);
        daiThuong = sau;
      });
    }
    // Tốc độ do mô hình tự đọc nhanh/chậm (length_scale) rồi bù phần lệch bằng kéo giãn; khoảng nghỉ giữ đúng số ms.
    // Nên đo phần tiếng nói: đặt khoảng nghỉ về 0, so tổng thời lượng các câu trong phụ đề.
    const doNoi = async () => {
      const ds = docSrt(await readFile((await taiVe(page, '#nut-srt')).duongDan, 'utf8'));
      return ds.reduce((t, k) => t + k.cuoi - k.dau, 0);
    };
    let noiThuong = 0;
    for (const [tocDo, nhan] of [[1, '1×'], [1.3, '1,3×'], [0.5, '0,5×'], [2, '2×']]) {
      if (khung.ten === '375' && tocDo !== 1 && tocDo !== 1.3) continue;
      await kt(tocDo === 1 ? 'Đo phần tiếng nói ở tốc độ 1×, khoảng nghỉ 0 ms' : `Tốc độ ${nhan}: phần tiếng nói ngắn/dài đúng tỉ lệ, lệch không quá 6%`, async () => {
        await moNhom('nhom-toc-do');
        await moNhom('nhom-nghi');
        for (const id of ['nghi-phay', 'nghi-cau', 'nghi-doan']) await page.fill(`#${id}`, '0');
        await page.fill('#toc-do', String(tocDo));
        if ((await page.innerText('#so-toc-do')) !== nhan) throw new Error(await page.innerText('#so-toc-do'));
        await taoXong(180000);
        const noi = await doNoi();
        if (tocDo === 1) {
          noiThuong = noi;
          do_(`Giọng đọc @${khung.ten}: phần tiếng nói 1×`, `${noi.toFixed(2)} giây`);
          if (noi < 5) throw new Error(`${noi}`);
          return;
        }
        const mong = noiThuong / tocDo;
        do_(`Giọng đọc @${khung.ten}: tốc độ ${nhan}`, `tiếng nói ${noi.toFixed(2)} giây, bản 1× ${noiThuong.toFixed(2)} giây, tỉ lệ thật ${(noiThuong / noi).toFixed(3)}`);
        if (Math.abs(noi - mong) / mong > 0.06) throw new Error(`${nhan} dài ${noi}, mong ${mong}`);
        if (khung.ten === '1280') {
          const t = await taiVe(page, '#nut-wav');
          await copyFile(t.duongDan, path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc', `giong-doc-${String(tocDo).replace('.', '-')}.wav`));
        }
      });
    }
    await page.click('[data-phong-cach="tu-nhien"]');
    await dongNhom('nhom-toc-do');
    await dongNhom('nhom-nghi');

    await kt('Từ điển phát âm: thêm mục, áp vào chữ sẽ đọc, lưu lại sau khi tải lại trang, xoá được', async () => {
      await moNhom('nhom-tu-dien');
      await page.fill('#tu-viet', 'ABCD');
      await page.fill('#tu-doc', 'a bê xê đê');
      await page.click('#nut-them-tu');
      await page.fill('#o-chu', 'Thương hiệu ABCD và HPB, ABCDE giữ nguyên.');
      await page.click('#xem-doc summary');
      await page.waitForFunction(() => document.querySelector('#chu-se-doc')?.textContent?.includes('a bê xê đê'));
      const doc = await page.innerText('#chu-se-doc');
      if (!doc.includes('hát pê bê') || !doc.includes('ABCDE')) throw new Error(doc);
      await page.reload({ waitUntil: 'networkidle' });
      await moNhom('nhom-tu-dien');
      const viet = await page.$$eval('#ds-tu-dien input[data-o="viet"]', (ds) => ds.map((d) => d.value));
      if (!viet.includes('ABCD') || !viet.includes('HPB')) throw new Error(viet.join(', '));
      const i = viet.indexOf('ABCD');
      await page.click(`#ds-tu-dien li:nth-child(${i + 1}) button`);
      const conLai = await page.$$eval('#ds-tu-dien input[data-o="viet"]', (ds) => ds.map((d) => d.value));
      if (conLai.includes('ABCD')) throw new Error('chưa xoá');
      await dongNhom('nhom-tu-dien');
    });
    await kt('Lịch sử: bản vừa tạo còn sau khi tải lại trang, nghe lại được, nạp lại chữ và thông số', async () => {
      await page.waitForSelector('#lich-su:visible');
      if (await page.isVisible('#nut-them-lich-su')) await page.click('#nut-them-lich-su');
      await page.waitForSelector('#nut-them-lich-su', { state: 'hidden' });
      const n = await page.locator('#ds-lich-su > li').count();
      if (n < 2) throw new Error(`chỉ có ${n} bản`);
      await page.click('#ds-lich-su > li:first-child [data-ls="nghe"]');
      await page.waitForFunction(() => !document.querySelector('#phat-lich-su').paused);
      await page.click('#ds-lich-su > li:first-child [data-ls="nghe"]');
      await page.fill('#o-chu', '');
      await page.click('#ds-lich-su > li:first-child [data-ls="nap"]');
      await page.waitForFunction(() => document.querySelector('#o-chu').value !== '', null, { timeout: 5000 }).catch(() => {});
      const chu = await page.inputValue('#o-chu');
      const tocDo = await page.$eval('#toc-do', (o) => o.value);
      if (!chu.includes('Xin chào') || !['2', '0.5', '1.3'].includes(tocDo)) throw new Error(`${chu.slice(0, 40)} / tốc độ ${tocDo}`);
      const t = await taiVe(page, '#ds-lich-su > li:first-child [data-ls="srt"]');
      docSrt(await readFile(t.duongDan, 'utf8'));
      await page.click('#ds-lich-su > li:last-child [data-ls="xoa"]');
      await page.waitForFunction((n) => document.querySelectorAll('#ds-lich-su > li').length === n - 1, n);
      await page.click('[data-phong-cach="tu-nhien"]');
    });
    await kt('Nhập file .txt và chèn khoảng nghỉ vào vị trí con trỏ', async () => {
      const txt = path.join(MAU, 'noi-dung.txt');
      const { writeFile } = await import('node:fs/promises');
      await writeFile(txt, 'Chào mừng bạn đến với cửa hàng.\nHôm nay giá chỉ 99.000đ.');
      await page.setInputFiles('#o-file-txt', txt);
      await page.waitForFunction(() => document.querySelector('#o-chu').value.startsWith('Chào mừng'));
      await page.evaluate(() => {
        const o = document.querySelector('#o-chu');
        const vt = o.value.indexOf('\n');
        o.focus();
        o.setSelectionRange(vt, vt);
      });
      await page.selectOption('#chon-nghi', '1');
      await page.click('#nut-chen-nghi');
      const v = await page.inputValue('#o-chu');
      if (v !== 'Chào mừng bạn đến với cửa hàng. [nghỉ 1s]\nHôm nay giá chỉ 99.000đ.') throw new Error(JSON.stringify(v));
    });
    await kt('Đủ bộ: số tiền, ngày, thẻ [nghỉ 1s], cao độ +3, tốc độ 1,3×, nhạc nền; tải MP3 + SRT đúng thời lượng', async () => {
      await page.fill('#o-chu', 'Giá ưu đãi chỉ 1.250.000đ đến ngày 20/12/2026. [nghỉ 1s] Đặt hàng ngay hôm nay để nhận quà.');
      await moNhom('nhom-toc-do');
      await page.fill('#toc-do', '1.3');
      await page.fill('#cao-do', '3');
      await moNhom('nhom-nhac');
      await page.setInputFiles('#o-file-nhac', mau.nhac);
      await page.waitForSelector('#nut-bo-nhac:visible');
      await page.fill('#nhac-dao', '2');
      await page.fill('#nhac-cuoi', '2');
      await taoXong(180000);
      const tong = await page.innerText('#tong-ket');
      const dai = await doiDai();
      const ds = docSrt(await readFile((await taiVe(page, '#nut-srt')).duongDan, 'utf8'));
      const mp3 = await taiVe(page, '#nut-mp3');
      const p = ffprobe(mp3.duongDan);
      const am = p.luong.find((l) => l.codec_type === 'audio');
      do_(`Giọng đọc @${khung.ten}: bản đủ bộ`, `${p.dai.toFixed(2)} giây, ${am?.sample_rate} Hz, ${ds.length} câu phụ đề, câu 1 từ ${ds[0]?.dau} giây, nghỉ giữa câu 1 và 2 là ${(ds[1]?.dau - ds[0]?.cuoi).toFixed(2)} giây`);
      if (!tong.includes('có nhạc nền') || ds.length !== 2) throw new Error(`${tong} / ${ds.length} câu`);
      if (Math.abs(ds[0].dau - 2) > 0.15) throw new Error(`câu 1 bắt đầu ${ds[0].dau}, mong khoảng 2 giây nhạc dạo`);
      const nghi = ds[1].dau - ds[0].cuoi;
      if (nghi < 0.98 || nghi > 1.02) throw new Error(`khoảng nghỉ ${nghi}`);
      if (Math.abs(p.dai - dai) > 0.15 || Math.abs(p.dai - (ds[1].cuoi + 0.3 + 2)) > 0.2 || am?.sample_rate !== '44100') throw new Error(`mp3 ${p.dai}, trình phát ${dai}, cuối phụ đề ${ds[1].cuoi}, ${am?.sample_rate}`);
      if (khung.ten === '1280') {
        await copyFile(mp3.duongDan, path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc', 'giong-doc-du-bo.mp3'));
        await chup(page, 'tao-giong-doc', khung, 'du-bo');
      }
      await page.click('#nut-bo-nhac');
      await page.click('[data-phong-cach="tu-nhien"]');
      await dongNhom('nhom-toc-do');
      await dongNhom('nhom-nhac');
    });
    await kt('Chữ dài: nghe được phần đã xong, bấm Dừng thì giữ phần đã đọc', async () => {
      const cau = 'Đây là câu thử số 1 để kiểm việc đọc bài dài. ';
      await page.fill('#o-chu', cau.repeat(30));
      await page.click('#nut-tao');
      await page.waitForSelector('#nut-nghe-dan:visible', { timeout: 120000 });
      await page.click('#nut-nghe-dan');
      await page.waitForFunction(() => document.querySelector('#chu-nghe-dan')?.textContent?.startsWith('Đang phát câu'));
      await page.click('#nut-dung');
      await page.waitForSelector('#khoi-xong:visible');
      const tong = await page.innerText('#tong-ket');
      if (!tong.startsWith('Đã dừng') || (await page.isVisible('#nut-dung'))) throw new Error(tong);
    });
    if (khung.ten === '1280') {
      await kt('Văn bản dài trên 6.000 ký tự: hiện cảnh báo, giới hạn 20.000 ký tự', async () => {
        await page.fill('#o-chu', 'Câu thử để kiểm giới hạn ký tự. '.repeat(200));
        await page.waitForSelector('#canh-bao-dai:visible');
        const max = await page.getAttribute('#o-chu', 'maxlength');
        if (max !== '20000') throw new Error(`maxlength ${max}`);
      });
    }
    // ---------- giọng VieNeu-TTS: thư viện giọng, đọc thật, nhân bản ----------
    const dsVN = JSON.parse(await readFile(path.join(THU_MUC, 'public', 'giong-doc', 'vieneu', 'giong.json'), 'utf8')).ds;
    const hienRa = () => page.$$eval('[data-the-giong]:not([hidden])', (ds) => ds.map((d) => ({ ma: d.querySelector('[data-giong]').dataset.giong, gioi: d.dataset.gioi, mien: d.dataset.mien, tuoi: d.dataset.tuoi })));
    const boDauKT = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
    const giongMoi = dsVN.filter((g) => g.nguon);
    await kt(`Thư viện giọng: ${dsVN.length} giọng VieNeu (${giongMoi.length} giọng mới) + giọng Piper, lọc giới tính, độ tuổi, miền (có Khác), tìm theo tên đúng`, async () => {
      const vn = await page.$$eval('[data-the-giong][data-may="vieneu"]:not([data-toi])', (ds) => ds.length);
      // textContent: thẻ nằm ngoài khung cuộn được content-visibility bỏ qua vẽ nên innerText rỗng
      const piper = await page.$$eval('[data-the-giong][data-may="piper"]', (ds) => ds.map((d) => d.textContent.replace(/\s+/g, ' ')));
      if (vn !== dsVN.length || giongMoi.length < 100 || piper.length !== 1 || !/Nhẹ, tải nhanh \((63 MB|đã lưu trong máy)\)/.test(piper[0])) throw new Error(`${vn} giọng VieNeu, ${giongMoi.length} giọng mới, Piper: ${piper.join('|')}`);
      if ((await page.innerText('#dem-giong')).trim() !== `${dsVN.length + 1} giọng`) throw new Error(`đếm giọng: ${await page.innerText('#dem-giong')}`);
      // danh sách nhẹ: không còn emb/codes trong giong.json, mỗi giọng có file du-lieu riêng
      if (dsVN.some((g) => g.emb || g.codes)) throw new Error('giong.json vẫn chứa emb/codes');
      for (const g of dsVN.filter((_, i) => i % 9 === 0)) {
        const r = await fetch(`${GOC}/giong-doc/vieneu/du-lieu/${g.ma}.json`);
        const d = r.ok ? await r.json() : {};
        if (d.emb?.length !== 192 || !d.codes?.length || d.codes.length % 16) throw new Error(`du-lieu ${g.ma}: ${r.status}`);
      }
      await page.click('[data-loc-gioi="nu"]');
      let h = await hienRa();
      if (h.some((x) => x.gioi !== 'nu' && x.gioi !== 'toi') || h.filter((x) => x.gioi === 'nu').length !== dsVN.filter((g) => g.gioi === 'nu').length + 1) throw new Error(`lọc Nữ: ${h.map((x) => x.ma).join(',')}`);
      await page.click('[data-loc-gioi="nam"]');
      await page.click('[data-loc-mien="nam"]');
      h = (await hienRa()).filter((x) => x.gioi !== 'toi');
      const mong = dsVN.filter((g) => g.gioi === 'nam' && g.mien === 'nam').map((g) => `vn:${g.ma}`).sort();
      if (h.map((x) => x.ma).sort().join() !== mong.join()) throw new Error(`Nam + miền Nam: ${h.map((x) => x.ma).join(',')} / mong ${mong.join(',')}`);
      await page.click('[data-loc-mien="trung"]');
      h = (await hienRa()).filter((x) => x.gioi !== 'toi');
      const mongTrung = dsVN.filter((g) => g.gioi === 'nam' && g.mien === 'trung').map((g) => `vn:${g.ma}`).sort();
      if (!mongTrung.includes('vn:quang-son') || h.map((x) => x.ma).sort().join() !== mongTrung.join()) throw new Error(`Nam + Trung: ${h.map((x) => x.ma).join(',')}`);
      await page.click('[data-loc-gioi=""]');
      // miền Khác (giọng chưa rõ vùng miền) và độ tuổi
      await page.click('[data-loc-mien="khac"]');
      h = (await hienRa()).filter((x) => x.gioi !== 'toi');
      const mongKhac = dsVN.filter((g) => g.mien === 'khac').map((g) => `vn:${g.ma}`).sort();
      if (!mongKhac.length || h.map((x) => x.ma).sort().join() !== mongKhac.join()) throw new Error(`miền Khác: ${h.length}/${mongKhac.length}`);
      await page.click('[data-loc-mien=""]');
      for (const tuoi of ['tre', 'trung-nien', 'lon-tuoi']) {
        await page.click(`[data-loc-tuoi="${tuoi}"]`);
        h = (await hienRa()).filter((x) => x.gioi !== 'toi' && x.ma.startsWith('vn:'));
        const mong = dsVN.filter((g) => g.tuoi === tuoi).map((g) => `vn:${g.ma}`).sort();
        if (!mong.length || h.some((x) => x.tuoi !== tuoi) || h.map((x) => x.ma).sort().join() !== mong.join()) throw new Error(`tuổi ${tuoi}: ${h.length}/${mong.length}`);
      }
      await page.click('[data-loc-tuoi=""]');
      await page.fill('#tim-giong', 'truc');
      h = await hienRa();
      const mongTim = dsVN.filter((g) => boDauKT(g.ten).includes('truc')).map((g) => `vn:${g.ma}`).sort();
      if (!h.some((x) => x.ma === 'vn:truc-ly') || h.map((x) => x.ma).sort().join() !== mongTim.join()) throw new Error(`tìm "truc": ${h.map((x) => x.ma).join(',')}`);
      await page.fill('#tim-giong', 'zzz');
      await page.waitForSelector('#khong-thay-giong:visible');
      await page.fill('#tim-giong', '');
      if ((await hienRa()).length < 26) throw new Error('bỏ lọc chưa hiện lại đủ');
      // mẫu nghe thử tĩnh của giọng VieNeu: phát được, đủ file cho mọi giọng; chân dung đủ
      for (const g of dsVN) {
        const r = await fetch(`${GOC}/giong-mau/vieneu/${g.ma}.mp3`);
        if (!r.ok || (await r.arrayBuffer()).byteLength < 5000) throw new Error(`thiếu mẫu ${g.ma}`);
      }
      // chân dung: giọng có ảnh thì thẻ gọi đúng ảnh; chưa có ảnh thì không gọi ảnh thiếu, hiện chữ đầu tên trên nền màu
      const anhThe = await page.$$eval('[data-the-giong][data-may="vieneu"]:not([data-toi])', (ds) => ds.map((d) => ({
        ma: d.querySelector('[data-giong]').dataset.giong.slice(3), img: d.querySelector('.anh-giong img')?.getAttribute('src') ?? '',
        chu: d.querySelector('.chu-du-phong')?.textContent.trim() ?? '', nen: getComputedStyle(d.querySelector('.chu-du-phong')).backgroundImage })));
      let coAnh = 0;
      for (const t of anhThe) {
        const co = existsSync(path.join(THU_MUC, 'public', 'giong-doc', 'vieneu', 'anh', `${t.ma}.webp`));
        if (co) coAnh++;
        if (co ? t.img !== `/giong-doc/vieneu/anh/${t.ma}.webp` : t.img || !t.chu || !t.nen.includes('gradient')) throw new Error(`thẻ ${t.ma}: ảnh ${t.img}, chữ ${t.chu}`);
      }
      do_('Thư viện giọng: chân dung', `${coAnh}/${anhThe.length} giọng có ảnh, còn lại hiện chữ đầu tên trên nền màu`);
      await page.click('[data-nghe-thu="vieneu/truc-ly"]');
      await page.waitForSelector('[data-nghe-thu="vieneu/truc-ly"][data-dang-phat]');
      await page.waitForSelector('[data-nghe-thu="vieneu/truc-ly"]:not([data-dang-phat])', { timeout: 15000 });
      // chọn giọng VieNeu: chỉ lúc này mới nạp emb/codes của đúng giọng đó; hiện thông tin tải, làm mờ thanh chỉ áp cho Piper
      if (napDuLieu.length) throw new Error(`chưa chọn giọng VieNeu mà đã nạp ${napDuLieu.join(',')}`);
      await page.click('[data-giong="vn:truc-ly"]');
      await page.waitForTimeout(800);
      if (napDuLieu.join() !== 'truc-ly.json') throw new Error(`nạp lười sai: ${napDuLieu.join(',')}`);
      await page.waitForSelector('#thong-tin-vieneu:visible');
      if (!(await page.$eval('#bieu-cam', (o) => o.disabled))) throw new Error('thanh độ biểu cảm chưa khoá với VieNeu');
      const anh = path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc');
      await mkdir(anh, { recursive: true });
      const chupThuVien = async (ten) => (await page.waitForTimeout(400), await page.$('#nhom-giong')).screenshot({ path: path.join(anh, `thu-vien-giong-${ten}.png`) });
      if (khung.ten === '1280') {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(300);
        await chupThuVien('1440');
        await page.screenshot({ path: path.join(anh, 'thu-vien-giong-trang-1440.png') });
        await page.setViewportSize({ width: khung.width, height: khung.height });
      } else await chupThuVien(khung.ten);
      await page.click(`[data-giong="${'vi_VN-vais1000-medium'}"]`);
    });

    /** đếm chữ khớp giữa câu gốc và bản whisper chép lại (dãy con chung dài nhất), theo % số chữ của câu gốc */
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
    /** đọc 1 câu bằng giọng đang chọn, tải WAV, kiểm thời lượng và whisper */
    const docVaNghe = async (maGiong, cau, tenFile, choToiDa) => {
      await page.click(`[data-giong="${maGiong}"]`);
      await page.fill('#o-chu', cau);
      const t0 = Date.now();
      await taoXong(choToiDa);
      const tg = (Date.now() - t0) / 1000;
      const tong = await page.innerText('#tong-ket');
      const t = await taiVe(page, '#nut-wav');
      const b = await readFile(t.duongDan);
      const tanSo = b.readUInt32LE(24);
      const p = ffprobe(t.duongDan);
      const dich = path.join(THU_MUC, 'anh-kiem', 'tao-giong-doc', tenFile);
      await copyFile(t.duongDan, dich);
      const chep = nghe(dich);
      const khop = khopChu(cau, chep);
      await page.waitForFunction(() => document.documentElement.dataset.thongKeVieneu, null, { timeout: 10000 }).catch(() => {});
      const tk = JSON.parse((await page.evaluate(() => document.documentElement.dataset.thongKeVieneu)) || '{}');
      const amTieng = cau.split(/\s+/).length;
      do_(`VieNeu ${maGiong}`, `${tg.toFixed(1)} giây từ lúc bấm, âm ${p.dai.toFixed(2)} giây, máy đọc xử lý ${tk.xuLy?.toFixed?.(2)} giây cho ${tk.amThanh?.toFixed?.(2)} giây âm (${tk.xuLy && tk.amThanh ? (tk.xuLy / tk.amThanh).toFixed(2) : '?'}x), whisper khớp ${khop.toFixed(0)}%: ${chep}`);
      if (!tong.includes('1 câu') || tanSo !== 48000) throw new Error(`${tong} / ${tanSo} Hz`);
      if (p.dai < amTieng * 0.12 || p.dai > amTieng * 0.6 + 1) throw new Error(`thời lượng ${p.dai} giây cho ${amTieng} tiếng`);
      if (khop < 80) throw new Error(`whisper chỉ khớp ${khop.toFixed(0)}%: ${chep}`);
    };
    if (khung.ten === '1280') {
      await kt('VieNeu: giọng nam miền Nam (Thái Sơn) đọc 1 câu, WAV 48 kHz, whisper khớp ≥ 80% số chữ', async () => {
        await page.click('[data-phong-cach="tu-nhien"]');
        const dong = [];
        const hen = setInterval(async () => dong.push(await page.innerText('#tien-do [data-tien-do-nhan]').catch(() => '')), 250);
        try {
          await docVaNghe('vn:thai-son', 'Hôm nay trời đẹp, chúng tôi đi dạo trong công viên gần nhà.', 'vieneu-thai-son.wav', 1_200_000);
        } finally {
          clearInterval(hen);
        }
        do_('VieNeu: file mô hình phục vụ từ bộ nhớ đệm Hugging Face', `${(await phucVuHF()).soTep()} file`);
        if (!dong.some((n) => /Đang tải giọng đọc [\d,]+ MB, chỉ tải 1 lần/.test(n))) throw new Error(`không thấy dòng tải mô hình: ${[...new Set(dong)].join(' | ')}`);
      });
      await kt('VieNeu: giọng nữ miền Bắc (Trúc Ly) đọc 1 câu, whisper khớp ≥ 80% số chữ', async () => {
        await docVaNghe('vn:truc-ly', 'Cảm ơn các bạn đã lắng nghe, hẹn gặp lại vào tuần sau.', 'vieneu-truc-ly.wav', 600_000);
      });
      // 1 giọng mới nhân bản từ Common Voice (giọng nổi bật đầu tiên trong nhóm giọng mới): nạp emb/codes lười rồi đọc đúng
      const gm = giongMoi.find((g) => g.noiBat) ?? giongMoi[0];
      await kt(`VieNeu: giọng mới ${gm.ten} (${gm.gioi === 'nu' ? 'nữ' : 'nam'}) đọc 1 câu, whisper khớp ≥ 80% số chữ`, async () => {
        await docVaNghe(`vn:${gm.ma}`, 'Chúng tôi xin gửi tới quý khách bản tin buổi sáng ngày hôm nay.', 'vieneu-giong-moi.wav', 600_000);
        if (!napDuLieu.includes(`${gm.ma}.json`)) throw new Error(`không thấy nạp du-lieu/${gm.ma}.json`);
      });
      await kt('VieNeu: xem chữ sẽ đọc dùng bộ chuẩn hoá sea-g2p (số thành chữ)', async () => {
        await page.fill('#o-chu', 'Giá 25.000đ, giảm 10%.');
        if (!(await page.$eval('#xem-doc', (d) => d.open))) await page.click('#xem-doc summary');
        await page.waitForFunction(() => !/\d/.test(document.querySelector('#chu-se-doc')?.textContent ?? '1'), null, { timeout: 30000 });
        await page.click('#xem-doc summary');
      });
      await kt('Nhân bản giọng: tải file mẫu 6 giây lên, có ghi chú đồng ý, tạo được Giọng của tôi, đọc được, lưu trong IndexedDB, xoá được', async () => {
        await page.click('#nut-mo-nhan-ban');
        await page.waitForSelector('#khoi-nhan-ban:visible');
        if (!/chính bạn hoặc của người đã đồng ý/.test(await page.innerText('#khoi-nhan-ban'))) throw new Error('thiếu ghi chú đồng ý');
        await page.setInputFiles('#o-file-mau', path.join(THU_MUC, 'kiem-vieneu', 'giong-mau-doan.wav'));
        await page.waitForSelector('#mau-da-chon:visible');
        if (!(await page.$eval('#nut-tao-giong-moi', (b) => b.disabled))) throw new Error('chưa xác nhận đồng ý mà đã bấm được');
        await page.fill('#ten-giong-moi', 'Giọng thử nhân bản');
        await page.check('#dong-y-nhan-ban');
        const t0 = Date.now();
        await page.click('#nut-tao-giong-moi');
        await page.waitForSelector('[data-giong^="toi:"][aria-checked="true"]', { timeout: 600_000 });
        do_('Nhân bản giọng: từ lúc bấm tới lúc xong (có tải bộ nhân bản lần đầu)', giay(Date.now() - t0));
        const ma = await page.$eval('[data-giong^="toi:"][aria-checked="true"]', (b) => b.dataset.giong);
        await docVaNghe(ma, 'Xin chào, đây là giọng đọc được nhân bản ngay trên trình duyệt.', 'vieneu-nhan-ban.wav', 600_000);
        // đã lưu bền trong IndexedDB (mở lại trang vẫn còn)
        const luu = await page.evaluate((id) => new Promise((x) => {
          const yc = indexedDB.open('hpb-giong-cua-toi');
          yc.onsuccess = () => {
            const g = yc.result.transaction('giong').objectStore('giong').get(id);
            g.onsuccess = () => x(g.result ? { ten: g.result.ten, emb: g.result.emb.length, codes: g.result.codes.length } : null);
          };
        }), ma.slice(4));
        if (!luu || luu.emb !== 192 || luu.codes < 160) throw new Error(`IndexedDB: ${JSON.stringify(luu)}`);
        page.once('dialog', (d) => d.accept());
        await page.click(`[data-xoa-giong="${ma.slice(4)}"]`);
        await page.waitForSelector(`[data-giong="${ma}"]`, { state: 'detached' });
      });
    }
    await kt('Làm bài khác: về trạng thái rỗng', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#ket-qua', { state: 'hidden' });
      if ((await page.inputValue('#o-chu')) !== '') throw new Error('ô nhập chưa xoá');
    });
  },
  'tach-nen-anh': async (page, kt, khung) => {
    const diem = (x, y) =>
      page.evaluate(([x, y]) => {
        const c = document.querySelector('#khung-ve');
        return [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data];
      }, [x, y]);
    /** mở 1 khối gập bên phải nếu đang đóng */
    const moNhom = (id) => page.evaluate((id) => (document.querySelector(id).open = true), id);
    /** chọn định dạng xuất trong khối xuất dùng chung */
    const chonXuat = (kieu) => page.click(`#xuat label:has(input[value="${kieu}"])`);
    /** tô 1 nét ngang qua điểm (x, y) tính theo tỉ lệ khung vẽ; khung 375 giả lập ngón tay bằng sự kiện chạm */
    const toNet = async (x, y) => {
      const r = await page.evaluate(() => {
        const b = document.querySelector('#khung-ve').getBoundingClientRect();
        return { left: b.left, top: b.top, width: b.width, height: b.height };
      });
      const px = r.left + r.width * x;
      const py = r.top + r.height * y;
      if (khung.width >= 500) {
        await page.mouse.move(px - r.width * 0.06, py);
        await page.mouse.down();
        for (let i = 0; i <= 8; i++) await page.mouse.move(px - r.width * 0.06 + (r.width * 0.12 * i) / 8, py);
        await page.mouse.up();
      } else {
        await page.evaluate(([px, py, dai]) => {
          const san = document.querySelector('#san');
          const ban = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0, buttons: 1 };
          san.dispatchEvent(new PointerEvent('pointerdown', { ...ban, clientX: px - dai, clientY: py }));
          for (let i = 0; i <= 8; i++) san.dispatchEvent(new PointerEvent('pointermove', { ...ban, clientX: px - dai + (dai * 2 * i) / 8, clientY: py }));
          san.dispatchEvent(new PointerEvent('pointerup', { ...ban, buttons: 0, clientX: px + dai, clientY: py }));
        }, [px, py, r.width * 0.06]);
      }
    };
    let pngDau = '';
    await kt('Có nút chọn bản mô hình Đẹp / Nhẹ, đúng theo ?ban= trên địa chỉ', async () => {
      const ban = await page.evaluate(() => document.querySelector('input[name="ban"]:checked')?.value);
      const mong = khung.ten === '375' ? 'nhe' : 'dep';
      if (ban !== mong || (await page.locator('input[name="ban"]').count()) !== 2) throw new Error(`đang chọn ${ban}, mong ${mong}`);
    });
    await kt('Dùng thử mẫu: có thanh tiến độ tải mô hình, tách xong ảnh', async () => {
      const t0 = Date.now();
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible');
      const nhan = [];
      const hen = setInterval(async () => nhan.push(await page.innerText('#tien-do [data-tien-do-nhan]').catch(() => '')), 150);
      await page.waitForSelector('#nut-tai:not([disabled])', { timeout: 420000 });
      clearInterval(hen);
      const ban = (khung.ten === '375' ? 'ormbg bản nhẹ q8' : 'ormbg bản đẹp fp16') + ', chạy ' + (await page.evaluate(() => document.documentElement.dataset.thietBiTachNen));
      do_(`Tách nền @${khung.ten} (${ban}, ảnh 1200 × 900): từ lúc bấm tới lúc xong, có tải mô hình`, giay(Date.now() - t0));
      const dong = nhan.find((n) => /Đang tải mô hình [\d,]+ MB, chỉ tải 1 lần/.test(n));
      if (!dong) throw new Error(`không thấy dòng tải mô hình: ${[...new Set(nhan)].join(' | ')}`);
      do_(`Tách nền @${khung.ten}: dòng tiến độ`, dong);
    });
    await kt('Kết quả: góc ảnh trong suốt, chiếc cốc ở giữa còn nguyên', async () => {
      const goc = await diem(0.03, 0.05);
      const giua = await diem(0.5, 0.6);
      if (goc[3] > 20 || giua[3] < 235) throw new Error(`alpha góc ${goc[3]}, alpha giữa ${giua[3]}`);
    });
    await kt('Kéo thanh so sánh trước và sau', async () => {
      await page.fill('#so-sanh', '20');
      const trai = await page.evaluate(() => document.querySelector('#vach').style.left);
      const cat = await page.evaluate(() => document.querySelector('#anh-truoc').style.clipPath);
      if (trai !== '20%' || !cat.includes('80%')) throw new Error(`${trai} / ${cat}`);
      await chup(page, 'tach-nen-anh', khung);
    });
    await kt('Tải PNG trong suốt đúng cỡ ảnh gốc 1200 × 900', async () => {
      const t = await taiVe(page, '#nut-tai');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 1200 || co.cao !== 900 || !co.coAlpha || !t.ten.endsWith('-tach-nen.png')) throw new Error(JSON.stringify({ ten: t.ten, co }));
      pngDau = path.join(THU_MUC, 'anh-kiem', 'tach-nen-anh', `ket-qua-${khung.ten}.png`);
      await copyFile(t.duongDan, pngDau);
    });
    await kt('Cọ xoá hạ alpha giữa chiếc cốc, hoàn tác trả lại, làm lại xoá tiếp' + (khung.width < 500 ? ' (bằng cảm ứng)' : ''), async () => {
      await page.click('[data-che-do="xoa"]');
      await page.fill('#co-co', '60');
      await toNet(0.5, 0.6);
      await page.click('[data-che-do="soSanh"]');
      await page.waitForFunction(() => {
        const c = document.querySelector('#khung-ve');
        return c.getContext('2d').getImageData(Math.round(c.width * 0.5), Math.round(c.height * 0.6), 1, 1).data[3] < 30;
      }, null, { timeout: 5000 }).catch(() => {});
      const daXoa = (await diem(0.5, 0.6))[3];
      await page.click('#hoan-tac');
      const traLai = (await diem(0.5, 0.6))[3];
      await page.click('#lam-lai-buoc');
      const xoaTiep = (await diem(0.5, 0.6))[3];
      await page.click('#hoan-tac');
      if (daXoa > 30 || traLai < 235 || xoaTiep > 30) throw new Error(`alpha sau xoá ${daXoa}, sau hoàn tác ${traLai}, sau làm lại ${xoaTiep}`);
    });
    await kt('Cọ khôi phục lấy lại nền ở góc ảnh', async () => {
      await page.click('[data-che-do="khoiPhuc"]');
      await toNet(0.15, 0.1);
      await page.click('[data-che-do="soSanh"]');
      await page.waitForTimeout(400);
      const a = (await diem(0.15, 0.1))[3];
      await page.click('#hoan-tac');
      const b = (await diem(0.15, 0.1))[3];
      if (a < 235 || b > 20) throw new Error(`alpha sau khôi phục ${a}, sau hoàn tác ${b}`);
    });
    await kt('Làm mềm mép và co mép đổi kênh alpha ở mép cốc', async () => {
      await moNhom('#nhom-mep');
      const tong = () => page.evaluate(() => {
        const c = document.querySelector('#khung-ve');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let t = 0;
        for (let i = 3; i < d.length; i += 4) t += d[i];
        return t;
      });
      const truoc = await tong();
      await page.fill('#gian', '-10');
      await page.waitForTimeout(500);
      const co = await tong();
      await page.fill('#gian', '0');
      await page.fill('#mem', '8');
      await page.waitForTimeout(500);
      const mem = await tong();
      await page.fill('#mem', '0');
      await page.waitForTimeout(400);
      if (!(co < truoc * 0.97) || mem === truoc) throw new Error(`tổng alpha ${truoc} → co ${co}, mềm ${mem}`);
    });
    await kt('Cắt sát chủ thể, vuông 1:1, ảnh thẻ 3x4 xuất đúng tỉ lệ', async () => {
      await moNhom('#nhom-khung');
      await page.click('[data-khung="sat"]');
      const sat = await taiVe(page, '#nut-tai');
      const coSat = await coPng(sat.duongDan);
      await page.click('[data-khung="vuong"]');
      const vuong = await coPng((await taiVe(page, '#nut-tai')).duongDan);
      const tiLeXem = await page.evaluate(() => document.querySelector('#khung-ve').width / document.querySelector('#khung-ve').height);
      await page.click('[data-khung="the34"]');
      const the = await coPng((await taiVe(page, '#nut-tai')).duongDan);
      await chup(page, 'tach-nen-anh', khung, 'anh-the');
      await page.click('[data-khung="goc"]');
      if (!coSat || coSat.rong >= 1000 || coSat.cao >= 850) throw new Error(`cắt sát ${JSON.stringify(coSat)}`);
      if (!vuong || vuong.rong !== vuong.cao || Math.abs(tiLeXem - 1) > 0.02) throw new Error(`vuông ${JSON.stringify(vuong)}, xem trước ${tiLeXem}`);
      if (!the || the.rong !== 354 || the.cao !== 472) throw new Error(`ảnh thẻ ${JSON.stringify(the)}`);
    });
    await kt('Dời và phóng chủ thể trên nền mới', async () => {
      await page.click('[data-che-do="doi"]');
      const truoc = (await diem(0.5, 0.6))[3];
      const b = await page.evaluate(() => {
        const r = document.querySelector('#khung-ve').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
      });
      if (khung.width >= 500) {
        await page.mouse.move(b.x, b.y);
        await page.mouse.down();
        await page.mouse.move(b.x + b.w * 0.2, b.y, { steps: 6 });
        await page.mouse.up();
      } else {
        await page.evaluate(([x, y, d]) => {
          const san = document.querySelector('#san');
          const ban = { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true };
          san.dispatchEvent(new PointerEvent('pointerdown', { ...ban, clientX: x, clientY: y }));
          for (let i = 1; i <= 6; i++) san.dispatchEvent(new PointerEvent('pointermove', { ...ban, clientX: x + (d * i) / 6, clientY: y }));
          san.dispatchEvent(new PointerEvent('pointerup', { ...ban, clientX: x + d, clientY: y }));
        }, [b.x, b.y, b.w * 0.2]);
      }
      await page.waitForTimeout(150);
      const sau = (await diem(0.5, 0.6))[3];
      await page.fill('#phong-chu-the', '60');
      await page.waitForTimeout(150);
      await page.click('#ve-giua');
      await page.waitForTimeout(150);
      const veGiua = (await diem(0.5, 0.6))[3];
      await page.click('[data-che-do="soSanh"]');
      if (truoc < 235 || sau > 30 || veGiua < 235) throw new Error(`alpha giữa: trước ${truoc}, sau khi dời ${sau}, về giữa ${veGiua}`);
    });
    await kt('Thay nền màu, dải màu, nền mờ: góc ảnh đổi theo', async () => {
      await page.click('[data-nen="mau"]');
      await page.click('[data-mau="#2F55E6"]');
      const xanh = await diem(0.03, 0.05);
      if (xanh[0] !== 0x2f || xanh[1] !== 0x55 || xanh[2] !== 0xe6 || xanh[3] !== 255) throw new Error(`màu ${xanh}`);
      await page.fill('#mau-tu-do', '#ff0000');
      const doDo = await diem(0.03, 0.05);
      if (doDo[0] !== 255 || doDo[1] !== 0) throw new Error(`màu tự do ${doDo}`);
      await page.click('[data-nen="dai"]');
      await page.click('[data-dai="#2F55E6,#8A3FFC"]');
      const a = await diem(0.02, 0.02);
      const b = await diem(0.98, 0.98);
      if (a[3] !== 255 || Math.abs(a[0] - b[0]) < 40) throw new Error(`dải màu ${a} → ${b}`);
      await page.click('[data-nen="mo"]');
      const mo = await diem(0.03, 0.05);
      if (mo[3] < 250) throw new Error(`nền mờ ${mo}`);
    });
    await kt('Viền sticker: bật lên thì mép quanh cốc có màu viền', async () => {
      await page.click('[data-nen="trong"]');
      await moNhom('#nhom-vien');
      const dem = () => page.evaluate(() => {
        const c = document.querySelector('#khung-ve');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++;
        return n;
      });
      const truoc = await dem();
      await page.click('#nhom-vien label.cong-tac');
      await page.fill('#vien-mau', '#ff00ff');
      await page.waitForTimeout(200);
      const sau = await dem();
      await page.click('#nhom-vien label.cong-tac');
      if (!(sau > truoc * 1.04)) throw new Error(`số điểm chủ thể ${truoc} → ${sau}`);
    });
    await kt('Tải ảnh nền riêng, bật bóng đổ và chỉnh hướng bóng', async () => {
      await page.click('[data-nen="anh"]');
      await page.setInputFiles('#tha-nen input[type=file]', path.join(THU_MUC, 'public', 'og.png'));
      await page.waitForFunction(() => {
        const c = document.querySelector('#khung-ve');
        const d = c.getContext('2d').getImageData(4, 4, 1, 1).data;
        return d[3] === 255 && !(d[0] === 0xe1 && d[1] === 0xe4 && d[2] === 0xf0);
      });
      await moNhom('#nhom-bong');
      const anh = () => page.evaluate(() => document.querySelector('#khung-ve').toDataURL().length);
      const truoc = await anh();
      await page.click('#nhom-bong label.cong-tac');
      await page.waitForTimeout(150);
      const sau = await anh();
      await page.fill('#bong-huong', '0');
      await page.fill('#bong-xa', '50');
      await page.waitForTimeout(150);
      const huong = await anh();
      if (truoc === sau || huong === sau) throw new Error('bật hoặc chỉnh bóng đổ mà ảnh không đổi');
      await chup(page, 'tach-nen-anh', khung, 'thay-nen');
    });
    await kt('Tải JPG có nền, WebP, và mặt nạ đen trắng', async () => {
      await moNhom('#nhom-xuat');
      await chonXuat('image/jpeg');
      const t = await taiVe(page, '#nut-tai');
      const b = await readFile(t.duongDan);
      if (!t.ten.endsWith('-tach-nen.jpg') || b[0] !== 0xff || b[1] !== 0xd8 || t.dungLuong < 20000) throw new Error(JSON.stringify(t));
      await chonXuat('image/webp');
      const w = await taiVe(page, '#nut-tai');
      const bw = await readFile(w.duongDan);
      if (!w.ten.endsWith('-tach-nen.webp') || bw.toString('ascii', 0, 4) !== 'RIFF' || bw.toString('ascii', 8, 12) !== 'WEBP') throw new Error(JSON.stringify(w));
      const m = await taiVe(page, '#nut-mat-na');
      const co = await coPng(m.duongDan);
      if (!m.ten.endsWith('-mat-na.png') || co?.rong !== 1200 || co?.cao !== 900) throw new Error(JSON.stringify({ ten: m.ten, co }));
      await chonXuat('image/png');
    });
    await kt('Thêm ảnh thứ 2 và 1 file hỏng: tách lần lượt, báo bỏ qua, tải tất cả (zip)', async () => {
      const t0 = Date.now();
      await page.setInputFiles('#them-anh', [{ name: 'anh-thu-2.png', mimeType: 'image/png', buffer: await readFile(pngDau) }, { name: 'hong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('khong phai anh') }]);
      await page.waitForSelector('#nut-zip:not([disabled])', { timeout: 300000 });
      do_(`Tách nền @${khung.ten}: ảnh thứ 2 khi mô hình đã nạp`, giay(Date.now() - t0));
      const o = await page.locator('#danh-sach button.o-anh').count();
      const baoLoi = await page.innerText('#loi');
      if (o !== 2 || !baoLoi.includes('Bỏ qua 1 file')) throw new Error(`${o} ô ảnh, lỗi: ${baoLoi}`);
      const t = await taiVe(page, '#nut-zip');
      const b = await readFile(t.duongDan);
      if (t.ten !== 'anh-tach-nen.zip' || b.readUInt32LE(0) !== 0x04034b50 || t.dungLuong < 50000) throw new Error(JSON.stringify(t));
    });
    await kt('Làm ảnh khác: về trạng thái rỗng', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-sua', { state: 'hidden' });
      await page.waitForSelector('#nut-mau:visible');
    });
    await kt('Chỉ chọn file hỏng: báo lỗi dễ hiểu', async () => {
      await page.setInputFiles('#tha-anh input[type=file]', { name: 'hong.png', mimeType: 'image/png', buffer: Buffer.from('x') });
      await page.waitForSelector('#loi:visible');
      if (!(await page.innerText('#loi')).includes('Không đọc được')) throw new Error(await page.innerText('#loi'));
    });
    await kt('Tuỳ chọn còn sau khi tải lại trang, nút "Đặt lại mặc định" đưa về như cũ', async () => {
      await page.evaluate(() => {
        const bam = (s) => document.querySelector(s).click();
        bam('[data-khung="vuong"] input');
        const bong = document.querySelector('#bong-do');
        bong.checked = true;
        bong.dispatchEvent(new Event('change', { bubbles: true }));
        bam('#xuat label:has(input[value="image/webp"]) input');
        const mem = document.querySelector('#mem');
        mem.value = '5';
        mem.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.reload({ waitUntil: 'networkidle' });
      const doc = () => page.evaluate(() => ({
        khung: document.querySelector('input[name="khung"]:checked')?.value,
        bong: document.querySelector('#bong-do').checked,
        xuat: document.querySelector('#xuat input[data-xuat-kieu]:checked')?.value,
        mem: document.querySelector('#mem').value,
        nut: document.querySelector('#nut-tai').textContent.trim(),
      }));
      const sau = await doc();
      await page.evaluate(() => document.querySelector('#dat-lai').click());
      const datLai = await doc();
      if (sau.khung !== 'vuong' || !sau.bong || sau.xuat !== 'image/webp' || sau.mem !== '5' || !sau.nut.includes('WebP')) throw new Error(`sau tải lại: ${JSON.stringify(sau)}`);
      if (datLai.khung !== 'goc' || datLai.bong || datLai.xuat !== 'image/png' || datLai.mem !== '0') throw new Error(`sau đặt lại: ${JSON.stringify(datLai)}`);
    });
  },
  'tao-phu-de': async (page, kt, khung, mau) => {
    const chuBang = () => page.$$eval('#bang [data-chu]', (ds) => ds.map((d) => d.value).join(' '));
    const choXong = async (toiDa = 900000) => {
      await page.waitForSelector('#nut-dung:visible', { timeout: 30000 }).catch(() => {});
      await page.waitForSelector('#nut-tao:visible', { timeout: toiDa });
    };
    await kt('Dùng thử mẫu rồi bấm Tạo phụ đề: có dòng tải mô hình, chữ hiện ra trong bảng', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible');
      const t0 = Date.now();
      await page.click('#nut-tao');
      const nhan = [];
      const hen = setInterval(async () => nhan.push(await page.innerText('#tien-do [data-tien-do-nhan]').catch(() => '')), 150);
      await choXong();
      clearInterval(hen);
      const chu = await chuBang();
      const coGpu = await page.evaluate(() => navigator.gpu?.requestAdapter().then((a) => !!a).catch(() => false) ?? false);
      const cach = khung.ten === '375' ? 'ép chạy WASM' : coGpu ? 'chạy WebGPU' : 'chạy WASM vì trình duyệt kiểm không có WebGPU';
      do_(`Phụ đề @${khung.ten} (whisper-small, ${cach}, video mẫu 19 giây): từ lúc bấm tới lúc xong, có tải mô hình`, giay(Date.now() - t0));
      do_(`Phụ đề @${khung.ten}: whisper-small chép video mẫu`, chu);
      {
        const dong = nhan.find((n) => /Đang tải mô hình [\d,]+ MB, chỉ tải 1 lần/.test(n));
        if (!dong) throw new Error(`không thấy dòng tải mô hình: ${[...new Set(nhan)].join(' | ')}`);
        do_(`Phụ đề @${khung.ten}: dòng tiến độ`, dong);
        if (!nhan.some((n) => n.startsWith('Đang nhận giọng nói'))) throw new Error('không thấy dòng đang nhận giọng nói');
      }
      const can = ['xin chào', 'cửa hàng', 'giảm 20%', 'hồ chí minh'];
      const co = can.filter((c) => chu.toLowerCase().includes(c));
      if (co.length < 3) throw new Error(`chữ nhận được không giống tiếng Việt trong video: ${chu}`);
      await chup(page, 'tao-phu-de', khung);
    });
    await kt('Bấm phát 1 dòng: trình phát nhảy tới đúng mốc của dòng đó', async () => {
      const n = await page.locator('#bang .dong').count();
      const dong = page.locator('#bang .dong').nth(n - 1);
      const moc = await dong.locator('[data-bd]').inputValue();
      await dong.locator('[data-phat]').click();
      await page.waitForTimeout(400);
      const t = await page.evaluate(() => document.querySelector('#may-video').currentTime);
      await page.evaluate(() => document.querySelector('#may-video').pause());
      const [p, s] = moc.replace(',', '.').split(':').map(Number);
      if (Math.abs(t - (p * 60 + s)) > 1.5) throw new Error(`mốc ${moc}, trình phát ở ${t}`);
    });
    await kt('Sửa chữ và mốc thời gian, mốc sai thì báo đỏ', async () => {
      const dong = page.locator('#bang .dong').first();
      await dong.locator('[data-chu]').fill('Dòng đã sửa tay');
      await dong.locator('[data-kt]').fill('abc');
      await dong.locator('[data-kt]').blur();
      if ((await dong.locator('[data-kt]').getAttribute('aria-invalid')) !== 'true') throw new Error('mốc sai mà không báo');
      await dong.locator('[data-kt]').fill('00:03,5');
      await dong.locator('[data-kt]').blur();
      if ((await dong.locator('[data-kt]').getAttribute('aria-invalid')) !== 'false') throw new Error('mốc đúng mà vẫn báo sai');
    });
    await kt('Tải .srt, .vtt, .txt đúng định dạng, có chữ đã sửa', async () => {
      const srt = await readFile((await taiVe(page, '#nut-srt')).duongDan, 'utf8');
      const vtt = await readFile((await taiVe(page, '#nut-vtt')).duongDan, 'utf8');
      const txt = await taiVe(page, '#nut-txt');
      if (!/^1\n00:00:\d\d,\d{3} --> 00:00:03,500\nDòng đã sửa tay\n/.test(srt)) throw new Error(`srt: ${srt.slice(0, 90)}`);
      if (!/^WEBVTT\n\n00:00:\d\d\.\d{3} --> 00:00:03\.500\n/.test(vtt)) throw new Error(`vtt: ${vtt.slice(0, 90)}`);
      if (txt.ten !== 'video-mau.txt' || !(await readFile(txt.duongDan, 'utf8')).startsWith('Dòng đã sửa tay\n')) throw new Error(txt.ten);
    });
    await kt('Xoá 1 dòng', async () => {
      const truoc = await page.locator('#bang .dong').count();
      await page.locator('#bang .dong').first().locator('[data-xoa]').click();
      const sau = await page.locator('#bang .dong').count();
      if (sau !== truoc - 1) throw new Error(`${truoc} → ${sau}`);
    });
    await kt('Nhập file SRT có sẵn: đọc đủ dòng, giữ dấu tiếng Việt', async () => {
      const srt = '1\n00:00:00,500 --> 00:00:03,000\nXin chào các bạn, hôm nay trời đẹp\n\n2\n00:00:03,000 --> 00:00:06,000\nCửa hàng giảm giá 20% cuối tuần\n\n3\n00:00:06,200 --> 00:00:09,000\n<i>Thành phố Hồ Chí Minh</i>\n';
      await page.setInputFiles('#o-nhap-file', { name: 'thu.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(srt) });
      await page.waitForFunction(() => document.querySelectorAll('#bang .dong').length === 3 && document.querySelector('#bang [data-chu]').value.startsWith('Xin chào các bạn, hôm nay trời'));
      const chu = await chuBang();
      if (chu !== 'Xin chào các bạn, hôm nay trời đẹp Cửa hàng giảm giá 20% cuối tuần Thành phố Hồ Chí Minh') throw new Error(chu);
    });
    await kt('Phát video: phụ đề hiện chồng trên hình, dòng đang chạy được tô sáng', async () => {
      await page.evaluate(() => {
        const v = document.querySelector('#may-video');
        v.pause();
        v.currentTime = 4;
      });
      await page.waitForFunction(() => document.querySelector('#lop-chu')?.dataset.chu === 'Cửa hàng giảm giá 20% cuối tuần', null, { timeout: 5000 });
      const coChu = await page.evaluate(() => {
        const c = document.querySelector('#lop-chu');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
        return { n, hien: !c.hidden && c.getBoundingClientRect().width > 50 };
      });
      if (!coChu.hien || coChu.n < 200) throw new Error(JSON.stringify(coChu));
      const sang = await page.locator('#bang .dong[data-dang-phat]').count();
      const chuSang = await page.locator('#bang .dong[data-dang-phat] [data-chu]').inputValue();
      if (sang !== 1 || !chuSang.startsWith('Cửa hàng')) throw new Error(`${sang} dòng sáng: ${chuSang}`);
      await chup(page, 'tao-phu-de', khung, 'chu-chong-video');
    });
    await kt('Gộp 2 dòng rồi tách lại tại con trỏ', async () => {
      const dong = page.locator('#bang .dong');
      await dong.nth(0).locator('.menu-dong summary').click();
      await dong.nth(0).locator('[data-gop]').click();
      if ((await dong.count()) !== 2) throw new Error(`sau gộp còn ${await dong.count()} dòng`);
      const gop = await dong.nth(0).locator('[data-chu]').inputValue();
      if (gop !== 'Xin chào các bạn, hôm nay trời đẹp Cửa hàng giảm giá 20% cuối tuần') throw new Error(gop);
      if ((await dong.nth(0).locator('[data-kt]').inputValue()) !== '00:06,0') throw new Error('mốc cuối sau gộp sai');
      await dong.nth(0).locator('[data-chu]').evaluate((o) => {
        o.focus();
        o.setSelectionRange(35, 35);
      });
      await dong.nth(0).locator('.menu-dong summary').click();
      await dong.nth(0).locator('[data-tach]').click();
      if ((await dong.count()) !== 3) throw new Error(`sau tách có ${await dong.count()} dòng`);
      const a = await dong.nth(0).locator('[data-chu]').inputValue();
      const b = await dong.nth(1).locator('[data-chu]').inputValue();
      if (a !== 'Xin chào các bạn, hôm nay trời đẹp' || b !== 'Cửa hàng giảm giá 20% cuối tuần') throw new Error(`${a} | ${b}`);
    });
    await kt('Thêm dòng phía sau, dịch thời gian cả file +500 mili giây', async () => {
      const dong = page.locator('#bang .dong');
      await dong.nth(2).locator('.menu-dong summary').click();
      await dong.nth(2).locator('[data-them]').click();
      if ((await dong.count()) !== 4) throw new Error('không thêm được dòng');
      await dong.nth(3).locator('[data-xoa]').click();
      const truoc = await dong.nth(0).locator('[data-bd]').inputValue();
      if (!(await page.isVisible('#o-dich'))) await page.click('#nhom-dich summary');
      await page.fill('#o-dich', '500');
      await page.click('#nut-dich');
      const sau = await dong.nth(0).locator('[data-bd]').inputValue();
      const cuoi = await dong.nth(2).locator('[data-kt]').inputValue();
      if (truoc !== '00:00,5' || sau !== '00:01,0' || cuoi !== '00:09,5') throw new Error(`${truoc} → ${sau}, dòng cuối kết thúc ${cuoi}`);
      await page.fill('#o-dich', '-500');
      await page.click('#nut-dich');
      if ((await dong.nth(0).locator('[data-bd]').inputValue()) !== '00:00,5') throw new Error('dịch ngược sai');
    });
    await kt('Tìm và thay thế toàn bộ', async () => {
      if (!(await page.isVisible('#o-tim'))) await page.click('#nhom-tim summary');
      await page.fill('#o-tim', 'hồ chí minh');
      if ((await page.innerText('#bao-tim')) !== 'Thấy 1 chỗ') throw new Error(await page.innerText('#bao-tim'));
      await page.fill('#o-thay', 'Sài Gòn');
      await page.click('#nut-thay');
      const chu = await chuBang();
      if (!chu.endsWith('Thành phố Sài Gòn') || !(await page.innerText('#bao-tim')).includes('Đã thay 1 chỗ')) throw new Error(chu);
    });
    if (khung.ten === '1280') {
      await kt('Tải .ass (karaoke) và .json đúng định dạng', async () => {
        await page.click('#tab-kieu');
        await page.click('label:has(#k-karaoke)');
        const ass = await readFile((await taiVe(page, '#nut-ass')).duongDan, 'utf8');
        const json = JSON.parse(await readFile((await taiVe(page, '#nut-json')).duongDan, 'utf8'));
        if (!ass.includes('[V4+ Styles]') || !/Dialogue: 0,0:00:00\.50,0:00:0\d\.\d\d,Default,,0,0,0,,\{\\kf\d+\}Xin/.test(ass)) throw new Error(ass.slice(0, 400));
        if (json.length !== 3 || json[2].chu !== 'Thành phố Sài Gòn' || json[0].batDau !== 0.5) throw new Error(JSON.stringify(json[0]));
        await page.click('label:has(#k-karaoke)');
      });
      await kt('Xuất video phụ đề cứng: có file MP4, khung hình có chữ tiếng Việt', async () => {
        await page.click('#tab-kieu');
        await page.click('label:has(#k-co-nen)');
        await page.click('#tab-xuat');
        const t0 = Date.now();
        await page.click('#nut-xuat');
        await page.waitForSelector('#ket-qua-xuat:visible, #loi:visible', { timeout: 600000 });
        if (await page.isVisible('#loi')) throw new Error(await page.innerText('#loi'));
        const t = await taiVe(page, '#nut-tai-video');
        const p = ffprobe(t.duongDan);
        do_(`Phụ đề @${khung.ten}: xuất video phụ đề cứng 19 giây 640 × 360`, `${giay(Date.now() - t0)}, nặng ${Math.round(t.dungLuong / 1024)} KB`);
        const v = p.luong.find((l) => l.codec_type === 'video');
        if (t.dungLuong < 10000 || v?.codec_name !== 'h264' || v.width !== 640 || Math.abs(p.dai - 19.4) > 0.6) throw new Error(JSON.stringify(p));
        const thuMuc = path.join(THU_MUC, 'anh-kiem', 'tao-phu-de');
        await mkdir(thuMuc, { recursive: true });
        for (const [giayKhung, ten] of [[1.5, 'khung-phu-de-cung-1.png'], [4.5, 'khung-phu-de-cung-2.png'], [7.5, 'khung-phu-de-cung-3.png']])
          execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(giayKhung), '-i', t.duongDan, '-frames:v', '1', path.join(thuMuc, ten)]);
        await chup(page, 'tao-phu-de', khung, 'da-xuat-video');
        await page.click('#tab-kieu');
        await page.click('label:has(#k-co-nen)');
      });
      await kt('Tuỳ chọn còn sau khi tải lại trang, có bản nháp, nút đặt lại mặc định', async () => {
        await page.click('#tab-kieu');
        await page.selectOption('#k-phong', 'lora');
        await page.fill('#k-ky-tu', '30');
        await page.locator('#k-ky-tu').blur();
        await page.click('[data-vi-tri="tren"]');
        await page.waitForTimeout(900);
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('#bao-nhap:visible');
        if (!(await page.innerText('#bao-nhap')).includes('3 dòng')) throw new Error(await page.innerText('#bao-nhap'));
        await page.click('#nut-mo-nhap');
        await page.waitForSelector('#man-sua:visible');
        await page.click('#tab-kieu');
        const gt = [await page.inputValue('#k-phong'), await page.inputValue('#k-ky-tu'), await page.getAttribute('[data-vi-tri="tren"]', 'aria-checked')];
        if (gt.join('|') !== 'lora|30|true') throw new Error(gt.join('|'));
        if ((await page.locator('#bang .dong').count()) !== 3) throw new Error('bản nháp không đủ dòng');
        await page.click('#nut-dat-lai');
        const sau = [await page.inputValue('#k-phong'), await page.inputValue('#k-ky-tu'), await page.getAttribute('[data-vi-tri="duoi"]', 'aria-checked')];
        if (sau.join('|') !== 'be-vietnam|42|true') throw new Error(`sau đặt lại: ${sau.join('|')}`);
        await page.click('#tab-tao');
      });
    }
    if (khung.ten === '1280') {
      await kt('File tự chọn (video 12 giây, giọng đọc của máy Mac): bản Nhanh và bản Kỹ hơn đều ra chữ', async () => {
        await page.click('#nut-lam-lai');
        await page.setInputFiles('#tha-tep input[type=file]', mau.video);
        await page.waitForSelector('#man-sua:visible');
        for (const [ban, ten] of [['onnx-community/whisper-base', 'whisper-base'], ['onnx-community/whisper-small', 'whisper-small']]) {
          await page.click(`[data-ban="${ban}"]`);
          const t0 = Date.now();
          await page.click('#nut-tao');
          await choXong(1500000);
          const chu = await chuBang();
          do_(`Phụ đề: ${ten} chép video 12 giây (câu gốc: "Xin chào các bạn. Hôm nay chúng ta học cách làm video bằng điện thoại. Cảm ơn các bạn đã theo dõi.")`, `${giay(Date.now() - t0)} → ${chu}`);
          if (!chu.toLowerCase().includes('video') || (await page.isVisible('#loi'))) throw new Error(`${ten}: ${chu} | ${await page.innerText('#loi').catch(() => '')}`);
        }
      });
    }
    await kt('Làm file khác rồi chọn file hỏng: báo lỗi dễ hiểu', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-rong:visible');
      await page.setInputFiles('#tha-tep input[type=file]', { name: 'hong.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('khong phai am thanh') });
      await page.click('#nut-tao');
      await page.waitForSelector('#loi:visible', { timeout: 30000 });
      if (!(await page.innerText('#loi')).includes('không đọc được âm thanh')) throw new Error(await page.innerText('#loi'));
      await page.click('#nut-lam-lai');
    });
  },

  'cat-video': async (page, kt, khung, mau) => {
    const chay = async (toiDa = 600000) => {
      await page.click('#nut-chay');
      await page.waitForSelector('#ket-qua:visible, #loi:visible', { timeout: toiDa });
      if (await page.isVisible('#loi')) throw new Error(await page.innerText('#loi'));
      const t = await taiVe(page, '#nut-tai');
      return { ...t, ...ffprobe(t.duongDan), tong: await page.innerText('#tong-ket') };
    };
    const co = (p, loai) => p.luong.find((l) => l.codec_type === loai);
    await kt('Dùng thử mẫu: hiện video, chọn sẵn đoạn 6 giây', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible');
      await page.waitForFunction(() => document.querySelector('#dai-doan')?.textContent === 'Dài 6 giây');
      if ((await page.inputValue('#o-dau')) !== '00:02,0' || (await page.inputValue('#o-cuoi')) !== '00:08,0') throw new Error('mốc không đúng');
    });
    await kt('Cắt nhanh: có dòng tải bộ xử lý, ra MP4 có hình và tiếng, dài khoảng 6 giây', async () => {
      const t0 = Date.now();
      const nhan = [];
      const hen = setInterval(async () => nhan.push(await page.innerText('#tien-do [data-tien-do-nhan]').catch(() => '')), 100);
      const p = await chay();
      clearInterval(hen);
      do_(`Cắt video @${khung.ten}: cắt nhanh 6 giây${khung.ten === '1280' ? ', có tải bộ xử lý lần đầu' : ', bộ xử lý đã lưu'}`, `${giay(Date.now() - t0)} → ${p.tong}`);
      if (khung.ten === '1280') {
        const dong = nhan.find((n) => /Đang tải bộ xử lý video [\d,]+ MB, chỉ tải 1 lần/.test(n));
        if (!dong) throw new Error(`không thấy dòng tải bộ xử lý: ${[...new Set(nhan)].join(' | ')}`);
        do_('Cắt video: dòng tiến độ', dong);
      }
      if (!p.ten.endsWith('-da-cat.mp4') || !co(p, 'video') || !co(p, 'audio') || p.dai < 5.5 || p.dai > 7.3) throw new Error(JSON.stringify(p));
      await chup(page, 'cat-video', khung);
    });
    await kt('Gõ mốc thời gian: thanh kéo đi theo, gõ sai thì báo lỗi', async () => {
      await page.fill('#o-dau', '00:03,0');
      await page.locator('#o-dau').blur();
      if ((await page.inputValue('#keo-dau')) !== '3' || (await page.innerText('#dai-doan')) !== 'Dài 5 giây') throw new Error(await page.innerText('#dai-doan'));
      await page.fill('#o-cuoi', 'abc');
      await page.locator('#o-cuoi').blur();
      await page.waitForSelector('#loi:visible');
      await page.fill('#o-cuoi', '00:08,0');
      await page.locator('#o-cuoi').blur();
      await page.waitForSelector('#loi', { state: 'hidden' });
    });
    await kt('Kéo 2 đầu thanh thời gian bằng bàn phím', async () => {
      await page.focus('#keo-cuoi');
      for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft');
      if ((await page.inputValue('#o-cuoi')) !== '00:07,0') throw new Error(await page.inputValue('#o-cuoi'));
      for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    });
    await kt('Cắt chính xác từng khung hình: đúng 5 giây, nén lại H.264', async () => {
      await page.click('label.cong-tac');
      const t0 = Date.now();
      const p = await chay();
      do_(`Cắt video @${khung.ten}: cắt chính xác 5 giây video 640 × 360 (nén lại)`, giay(Date.now() - t0));
      if (co(p, 'video')?.codec_name !== 'h264' || Math.abs(p.dai - 5) > 0.25) throw new Error(JSON.stringify(p));
      await page.click('label.cong-tac');
    });
    await kt('Tách âm thanh: ra MP3 dài 5 giây', async () => {
      await page.click('#tab-am');
      await page.click('[data-mp3="128"]');
      const t0 = Date.now();
      const p = await chay();
      do_(`Cắt video @${khung.ten}: tách MP3 5 giây`, giay(Date.now() - t0));
      if (!p.ten.endsWith('-am-thanh.mp3') || p.luong[0]?.codec_name !== 'mp3' || Math.abs(p.dai - 5) > 0.3) throw new Error(JSON.stringify(p));
    });
    await kt('Đổi sang GIF rộng 320 px', async () => {
      await page.click('#tab-gif');
      await page.click('[data-rong="320"]');
      const t0 = Date.now();
      const p = await chay();
      do_(`Cắt video @${khung.ten}: GIF 5 giây rộng 320 px, 10 khung/giây`, `${giay(Date.now() - t0)}, nặng ${Math.round(p.dungLuong / 1024)} KB`);
      const b = await readFile(p.duongDan);
      if (b.toString('latin1', 0, 6) !== 'GIF89a' || co(p, 'video')?.width !== 320 || Math.abs(p.dai - 5) > 0.3) throw new Error(JSON.stringify(p));
      await chup(page, 'cat-video', khung, 'gif');
    });
    await kt('Đoạn dài hơn 15 giây: GIF chỉ lấy 15 giây đầu', async () => {
      await page.fill('#o-dau', '00:01,0');
      await page.locator('#o-dau').blur();
      await page.fill('#o-cuoi', '00:19,0');
      await page.locator('#o-cuoi').blur();
      if (!(await page.innerText('#ghi-chu-gif')).includes('chỉ lấy 15 giây đầu')) throw new Error(await page.innerText('#ghi-chu-gif'));
      const p = await chay();
      if (Math.abs(p.dai - 15) > 0.3) throw new Error(`GIF dài ${p.dai}`);
    });
    const datMoc = async (dau, cuoi) => {
      await page.fill('#o-dau', dau);
      await page.locator('#o-dau').blur();
      await page.fill('#o-cuoi', cuoi);
      await page.locator('#o-cuoi').blur();
      await page.fill('#o-dau', dau);
      await page.locator('#o-dau').blur();
    };
    const moGap = async (id) => {
      if (!(await page.getAttribute(id, 'open') !== null)) await page.click(`${id} summary`);
    };
    await kt('Dải ảnh thu nhỏ hiện trên thanh thời gian', async () => {
      await page.waitForSelector('#thanh-doi[data-co-anh]', { timeout: 20000 });
      const n = await page.locator('#dai-anh canvas').count();
      const sang = await page.evaluate(() => {
        const c = document.querySelector('#dai-anh canvas');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let tong = 0;
        for (let i = 0; i < d.length; i += 4) tong += d[i] + d[i + 1] + d[i + 2];
        return tong / (d.length / 4);
      });
      if (n < 4 || sang < 20) throw new Error(`${n} ảnh, độ sáng ${sang}`);
    });
    await kt('Phím tắt I, O đặt mốc tại vị trí đang xem', async () => {
      await page.click('#tab-cat');
      await page.evaluate(() => {
        const v = document.querySelector('#may');
        v.pause();
        v.currentTime = 3;
      });
      await page.waitForTimeout(300);
      await page.locator('#nhan-viec').click();
      await page.keyboard.press('i');
      await page.evaluate(() => (document.querySelector('#may').currentTime = 9));
      await page.waitForTimeout(300);
      await page.keyboard.press('o');
      const gt = `${await page.inputValue('#o-dau')} ${await page.inputValue('#o-cuoi')}`;
      if (gt !== '00:03,0 00:09,0') throw new Error(gt);
    });
    await kt('Cắt 2 đoạn rồi ghép: thời lượng bằng tổng 2 đoạn', async () => {
      await datMoc('00:02,0', '00:04,0');
      await page.evaluate(() => (document.querySelector('#may').currentTime = 10));
      await page.waitForTimeout(300);
      await page.click('#nut-them-doan');
      await datMoc('00:10,0', '00:13,0');
      if ((await page.locator('#ds-doan .the-doan').count()) !== 2) throw new Error('không thấy 2 đoạn');
      if ((await page.innerText('#dai-doan')) !== 'Dài 5 giây') throw new Error(await page.innerText('#dai-doan'));
      const t0 = Date.now();
      const p = await chay();
      do_(`Cắt video @${khung.ten}: ghép 2 đoạn (2 + 3 giây)`, giay(Date.now() - t0));
      if (!co(p, 'video') || !co(p, 'audio') || Math.abs(p.dai - 5) > 0.3) throw new Error(JSON.stringify(p));
      await chup(page, 'cat-video', khung, 'nhieu-doan');
    });
    await kt('Xoá đoạn giữa, giữ phần còn lại', async () => {
      await page.click('#nut-xoa-doan');
      await datMoc('00:05,0', '00:15,0');
      await page.click('[data-che-do="xoa"]');
      const p = await chay();
      const conLai = 19.38 - 10;
      if (Math.abs(p.dai - conLai) > 0.4) throw new Error(`dài ${p.dai}, cần khoảng ${conLai}`);
      await page.click('[data-che-do="giu"]');
    });
    await kt('Khung cắt 9:16 kéo được, video ra đúng tỉ lệ 9:16', async () => {
      await datMoc('00:02,0', '00:05,0');
      await moGap('#gap-khung');
      await page.click('[data-ti-le="9:16"]');
      await page.waitForSelector('#lop-khung:visible');
      await page.locator('#o-khung').scrollIntoViewIfNeeded();
      const truoc = await page.$eval('#o-khung', (e) => e.getBoundingClientRect());
      await page.mouse.move(truoc.x + truoc.width / 2, truoc.y + truoc.height / 2);
      await page.mouse.down();
      await page.mouse.move(truoc.x + truoc.width / 2 - 60, truoc.y + truoc.height / 2, { steps: 5 });
      await page.mouse.up();
      const sau = await page.$eval('#o-khung', (e) => e.getBoundingClientRect());
      if (sau.x > truoc.x - 30) throw new Error(`khung không dời: ${truoc.x} → ${sau.x}`);
      await page.waitForFunction(() => document.querySelector('#xem-truoc').width > 0);
      await chup(page, 'cat-video', khung, 'khung-9-16');
      const p = await chay();
      const v = co(p, 'video');
      if (!v || Math.abs(v.width / v.height - 9 / 16) > 0.02 || v.height !== 360) throw new Error(JSON.stringify(v));
    });
    await kt('Xoay phải 90 độ, lật ngang: khung ra đổi chiều', async () => {
      await page.click('[data-ti-le="goc"]');
      await page.click('#nut-xoay-phai');
      await page.click('#nut-lat-ngang');
      const p = await chay();
      const v = co(p, 'video');
      if (v?.width !== 360 || v?.height !== 640) throw new Error(JSON.stringify(v));
      await page.click('#nut-xoay-trai');
      await page.click('#nut-lat-ngang');
    });
    await kt('Đổi tốc độ 2×: thời lượng còn một nửa, có tiếng', async () => {
      await datMoc('00:02,0', '00:08,0');
      await moGap('#gap-toc-do');
      await page.click('[data-toc-do="2"]');
      if (!(await page.innerText('#dai-doan')).includes('ra 3 giây')) throw new Error(await page.innerText('#dai-doan'));
      const p = await chay();
      if (!co(p, 'audio') || Math.abs(p.dai - 3) > 0.25) throw new Error(JSON.stringify(p));
      await page.click('[data-toc-do="1"]');
    });
    await kt('Tắt tiếng, xuất WebM nén 480p', async () => {
      await page.click('label:has(#tat-tieng)');
      await page.click('[data-dinh-dang="webm"]');
      await moGap('#gap-nen');
      await page.click('[data-do-phan-giai="480"]');
      const t0 = Date.now();
      const p = await chay();
      do_(`Cắt video @${khung.ten}: WebM 6 giây tắt tiếng`, giay(Date.now() - t0));
      const v = co(p, 'video');
      if (!p.ten.endsWith('.webm') || v?.codec_name !== 'vp8' || co(p, 'audio') || v.height !== 360) throw new Error(JSON.stringify(p));
      await page.click('label:has(#tat-tieng)');
      await page.click('[data-dinh-dang="mov"]');
      await page.click('[data-do-phan-giai="0"]');
      await page.click('label:has(#nen)');
      const q = await chay();
      if (!q.ten.endsWith('.mov') || co(q, 'video')?.codec_name !== 'h264' || !co(q, 'audio')) throw new Error(JSON.stringify(q));
    });
    await kt('GIF boomerang: chạy xuôi rồi ngược, dài gấp đôi đoạn chọn', async () => {
      await datMoc('00:02,0', '00:04,0');
      await page.click('#tab-gif');
      await page.click('[data-kieu-gif="boomerang"]');
      const p = await chay();
      const b = await readFile(p.duongDan);
      if (b.toString('latin1', 0, 6) !== 'GIF89a' || Math.abs(p.dai - 4) > 0.4) throw new Error(JSON.stringify(p));
      await page.click('[data-kieu-gif="thuong"]');
    });
    await kt('Chụp khung hình ra PNG', async () => {
      const t = await taiVe(page, '#nut-chup', 15000);
      const anh = await coPng(t.duongDan);
      if (!t.ten.endsWith('.png') || anh?.rong !== 640 || anh?.cao !== 360) throw new Error(JSON.stringify({ ...t, anh }));
    });
    await kt('Tuỳ chọn còn sau khi tải lại trang, nút đặt lại mặc định', async () => {
      await page.click('#tab-cat');
      await page.click('[data-dinh-dang="webm"]');
      await page.click('#tab-am');
      await page.click('[data-mp3="320"]');
      await page.click('[data-toc-do="1.5"]');
      await page.click('#tab-gif');
      await page.reload({ waitUntil: 'networkidle' });
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible');
      const gt = await page.evaluate(() =>
        ['[data-mp3="320"]', '[data-toc-do="1.5"]', '[data-dinh-dang="webm"]', '#tab-gif'].map((k) => document.querySelector(k).getAttribute(k.startsWith('#') ? 'aria-selected' : 'aria-checked')),
      );
      if (gt.join() !== 'true,true,true,true') throw new Error(gt.join());
      await page.click('#nut-dat-lai');
      const sau = await page.evaluate(() => ['[data-mp3="192"]', '[data-toc-do="1"]', '[data-dinh-dang="goc"]'].map((k) => document.querySelector(k).getAttribute('aria-checked')));
      if (sau.join() !== 'true,true,true' || (await page.getAttribute('#tab-cat', 'aria-selected')) !== 'true') throw new Error(sau.join());
    });
    await kt('File AVI trình duyệt không xem trước được: vẫn đo được độ dài và tách được âm thanh', async () => {
      if (await page.isVisible('#nut-lam-lai')) await page.click('#nut-lam-lai');
      await page.setInputFiles('#tha-tep input[type=file]', mau.avi);
      await page.waitForSelector('#khong-xem-duoc:visible', { timeout: 15000 });
      await page.click('#tab-am');
      const p = await chay();
      // tiếng nói trong file mẫu chỉ dài hơn 7 giây, phần còn lại của 12 giây không có tiếng
      if (p.luong[0]?.codec_name !== 'mp3' || p.dai < 6.5 || p.dai > 12.5) throw new Error(JSON.stringify(p));
    });
    await kt('File 301 MB: báo rõ vượt giới hạn 300 MB', async () => {
      await page.click('#nut-lam-lai');
      await page.setInputFiles('#tha-tep input[type=file]', mau.lon);
      await page.waitForSelector('#loi:visible');
      const chu = await page.innerText('#loi');
      if (!chu.includes('301 MB') || !chu.includes('300 MB') || (await page.isVisible('#man-sua'))) throw new Error(chu);
    });
    await kt('File hỏng: báo lỗi dễ hiểu, không treo', async () => {
      await page.setInputFiles('#tha-tep input[type=file]', { name: 'hong.mp4', mimeType: 'video/mp4', buffer: Buffer.from('khong phai video') });
      await page.waitForSelector('#man-sua:visible');
      await page.click('#tab-cat');
      await page.click('#nut-chay');
      await page.waitForSelector('#loi:visible', { timeout: 60000 });
      if (!(await page.innerText('#loi')).includes('Không đọc được file')) throw new Error(await page.innerText('#loi'));
      await page.click('#nut-doi-tep');
      await page.waitForSelector('#man-rong:visible');
    });
  },
};

// ---------- chạy ----------
let preview = null;
if (!(await songChua())) {
  preview = spawn('npx', ['astro', 'preview', '--port', CONG], { stdio: 'ignore', detached: true, cwd: THU_MUC });
  for (let i = 0; i < 120 && !(await songChua()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await songChua())) {
    console.error(`Không bật được bản preview ở cổng ${CONG}. Hãy chạy npm run build trước.`);
    process.exit(1);
  }
}

const mau = await taoMau();
// Chromium đi kèm Playwright không có bộ giải mã H.264 và AAC nên không đọc được video MP4.
// Dùng Chrome cài trên máy; không có thì quay về Chromium (khi đó bài kiểm video MP4 sẽ hỏng).
const thamSoTrinhDuyet = ['--autoplay-policy=no-user-gesture-required'];
const moTrinhDuyet = () => chromium.launch({ channel: 'chrome', args: thamSoTrinhDuyet }).catch(() => chromium.launch({ args: thamSoTrinhDuyet }));
let browser = null;
try {
  for (const [slug, luong] of Object.entries(LUONG)) {
    if (chiKiem.length && !chiKiem.includes(slug)) continue;
    // Máy kiểm hay bị thiếu bộ nhớ khi nhiều việc chạy cùng lúc, hệ điều hành có thể tắt trình duyệt giữa chừng.
    // Khi đó bỏ kết quả dở của công cụ này và chạy lại từ đầu, tối đa 3 lần.
    for (let lan = 1; lan <= 3; lan++) {
    const moc = [ketQua.length, soDo.length];
    await browser?.close().catch(() => {});
    browser = await moTrinhDuyet();
    const duongDan = `/${slug}/`;
    // 1 context cho cả 2 khung để mô hình đã tải ở khung đầu được dùng lại ở khung sau, như người dùng quay lại trang
    const context = await browser.newContext({ acceptDownloads: true, viewport: KHUNG[0] });
    for (const khung of KHUNG) {
      const page = await context.newPage();
      await page.setViewportSize({ width: khung.width, height: khung.height });
      const loiConsole = [];
      const hong = [];
      const ngoaiLucMo = [];
      let daDung = false;
      let jsLucMo = 0;
      page.on('console', (m) => m.type() === 'error' && loiConsole.push(m.text()));
      page.on('pageerror', (e) => loiConsole.push(String(e)));
      page.on('crash', () => loiConsole.push('TRANG BỊ SẬP (thường do hết bộ nhớ)'));
      // trình phát âm thanh, video tự bỏ dở việc đọc blob khi đổi nguồn: không phải lỗi
      page.on('requestfailed', (r) => !r.url().startsWith('blob:') && hong.push(`${r.failure()?.errorText} ${r.url()}`));
      page.on('response', (r) => {
        if (r.status() >= 400) hong.push(`${r.status()} ${r.url()}`);
        if (!daDung && r.url().endsWith('.js')) r.body().then((b) => (jsLucMo += b.length)).catch(() => {});
      });
      page.on('request', (r) => {
        const u = r.url();
        if (!daDung && !u.startsWith(GOC) && !u.startsWith('data:') && !u.startsWith('blob:')) ngoaiLucMo.push(u);
      });

      const kt = async (viec, ham) => {
        try {
          await ham();
          ghi(duongDan, khung.ten, viec, true);
        } catch (e) {
          ghi(duongDan, khung.ten, viec, false, String(e.message ?? e).split('\n')[0].slice(0, 260));
        }
      };
      const khongCuonNgang = (luc) =>
        kt(`Không cuộn ngang (${luc})`, async () => {
          const rong = await page.evaluate(() => document.documentElement.scrollWidth);
          if (rong > khung.width) throw new Error(`scrollWidth ${rong} > ${khung.width}`);
        });

      await page.goto(GOC + duongDan + (TRUY_VAN[slug]?.[khung.ten] ?? ''), { waitUntil: 'networkidle' });
      await kt('Title ≤ 60, description ≤ 160, có canonical, lang="vi"', async () => {
        const t = await page.title();
        const d = await page.getAttribute('meta[name="description"]', 'content');
        const c = await page.getAttribute('link[rel="canonical"]', 'href');
        const lang = await page.getAttribute('html', 'lang');
        if (t.length > 60 || !d || d.length > 160 || !c?.endsWith(duongDan) || lang !== 'vi')
          throw new Error(`title ${t.length}, description ${d?.length}, canonical ${c}`);
      });
      await kt('Có JSON-LD FAQPage (5 câu) và SoftwareApplication giá 0, đủ 3 bước', async () => {
        const ds = await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)));
        const faq = ds.find((x) => x['@type'] === 'FAQPage');
        const app = ds.find((x) => x['@type'] === 'SoftwareApplication');
        if (faq?.mainEntity?.length !== 5 || app?.offers?.price !== '0') throw new Error('thiếu hoặc sai JSON-LD');
        if ((await page.locator('details.hoi-dap').count()) !== 5) throw new Error('không đủ 5 câu hỏi');
        if ((await page.locator('li.buoc').count()) !== 3) throw new Error('không đủ 3 bước');
      });
      await kt('Khối công cụ nằm trong màn hình đầu', async () => {
        const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top);
        if (y > khung.height * 0.5) throw new Error(`khối công cụ bắt đầu ở ${Math.round(y)}px`);
      });
      await kt('Lúc mới mở: không nạp gì từ tên miền ngoài, chưa nạp thư viện nặng', async () => {
        if (ngoaiLucMo.length) throw new Error(ngoaiLucMo.slice(0, 3).join(' | '));
        if (jsLucMo > 150_000) throw new Error(`JS lúc mới mở ${jsLucMo} byte`);
        if (khung.ten === '1280') do_(`${slug}: JS nạp lúc mới mở`, `${Math.round(jsLucMo / 1024)} KB`);
      });
      await khongCuonNgang('lúc mới mở');
      daDung = true;
      try {
        await luong(page, kt, khung, mau);
      } catch (e) {
        // trình duyệt bị tắt giữa chừng (máy thiếu bộ nhớ): thoát ra để vòng ngoài chạy lại công cụ này từ đầu
        if (!browser.isConnected()) break;
        ghi(duongDan, khung.ten, 'Chạy hết các bước', false, String(e.message ?? e).split('\n')[0].slice(0, 260));
      }
      await khongCuonNgang('sau khi dùng');
      if (khung.width < 500) {
        await kt('Nút và ô nhập cao ≥ 44px', async () => {
          const thap = await page.evaluate(() =>
            [...document.querySelectorAll('main button, main a.nut, main input:not([type=file]):not([type=range]):not([type=checkbox]):not(.sr-only), main select, main textarea, main summary, header a')]
              .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5)
              .map((e) => `${(e.textContent || e.id || e.tagName).trim().slice(0, 20)}=${Math.round(e.getBoundingClientRect().height)}`),
          );
          if (thap.length) throw new Error(thap.join(', '));
        });
      }
      await page.waitForTimeout(200).catch(() => {});
      await kt('Dưới khối công cụ có link tới trang ghi nguồn và giấy phép', async () => {
        const href = await page.getAttribute('[data-ghi-nguon]', 'href');
        if (!href?.endsWith('ghi-nguon/')) throw new Error(String(href));
      });
      await kt('Không có lỗi console', async () => {
        if (loiConsole.length) throw new Error(loiConsole.join(' | '));
      });
      await kt('Không có request hỏng hoặc 404', async () => {
        if (hong.length) throw new Error(hong.join(' | '));
      });
      await page.close().catch(() => {});
      if (!browser.isConnected()) break;
    }
    await context.close().catch(() => {});
    if (browser.isConnected()) break;
    ketQua.length = moc[0];
    soDo.length = moc[1];
    if (lan === 3) ghi(`/${slug}/`, '-', 'Chạy hết bài kiểm', false, 'trình duyệt bị tắt giữa chừng 3 lần liền, máy kiểm đang quá tải');
    else await new Promise((r) => setTimeout(r, 20000));
    }
  }
} finally {
  await browser?.close().catch(() => {});
  if (preview) {
    try {
      process.kill(-preview.pid);
    } catch {
      preview.kill();
    }
  }
}

let trangTruoc = '';
for (const k of ketQua) {
  const dau = `${k.trang} @${k.khung}`;
  if (dau !== trangTruoc) console.log(`\n${dau}`);
  trangTruoc = dau;
  console.log(`  ${k.dat ? 'ĐẠT ' : 'HỎNG'}  ${k.viec}${k.ghiChu ? `  →  ${k.ghiChu}` : ''}`);
}
if (soDo.length) console.log(`\nSố đo được:\n  ${soDo.join('\n  ')}`);
const soHong = ketQua.filter((k) => !k.dat).length;
console.log(`\nTổng: ${ketQua.length - soHong}/${ketQua.length} đạt${soHong ? `, ${soHong} hỏng` : ''}`);
process.exit(soHong ? 1 : 0);
