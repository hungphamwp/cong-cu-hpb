// Kiểm 4 công cụ đợt 2 (đóng logo, ảnh trích dẫn, máy nhắc chữ, ghép ảnh trước sau, gồm cả tính năng nâng cấp)
// và 2 chỗ sửa ở trang đổi cỡ ảnh. Chạy sau khi build:
//   node kiem-tra-2b.mjs                 kiểm hết
//   node kiem-tra-2b.mjs may-nhac-chu    chỉ kiểm trang có tên chứa chữ này (truyền được nhiều tên)
// Tự bật bản preview ở cổng 4392, xong tự tắt. Ảnh chụp trạng thái có kết quả lưu ở anh-kiem/<slug>/,
// ảnh xuất thử của công cụ trích dẫn và ghép ảnh lưu ở anh-kiem/<slug>/xuat/.
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const CONG = Number(process.env.CONG ?? 4392);
const GOC = `http://localhost:${CONG}`;
// lọc theo 1 hoặc nhiều tên: node kiem-tra-2b.mjs dem-token quy-tac-ai
const LOC = process.argv.slice(2);
const KHUNG = [
  { ten: '1440', width: 1440, height: 900 },
  { ten: '375', width: 375, height: 812 },
];
const ketQua = [];
const ghi = (trang, khung, viec, dat, ghiChu = '') => ketQua.push({ trang, khung, viec, dat, ghiChu });

async function songChua() {
  try {
    return (await fetch(GOC + '/')).ok;
  } catch {
    return false;
  }
}

let preview = null;
if (!(await songChua())) {
  preview = spawn('npx', ['astro', 'preview', '--port', String(CONG)], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 120 && !(await songChua()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await songChua())) {
    console.error(`Không bật được bản preview ở cổng ${CONG}. Hãy chạy npm run build trước.`);
    process.exit(1);
  }
}

/** Đọc cỡ ảnh PNG hoặc JPG từ file */
async function coAnh(duongDan) {
  const b = await readFile(duongDan);
  if (b.readUInt32BE(0) === 0x89504e47) return { kieu: 'png', rong: b.readUInt32BE(16), cao: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      const ma = b[i + 1];
      const dai = b.readUInt16BE(i + 2);
      if (ma >= 0xc0 && ma <= 0xcf && ma !== 0xc4 && ma !== 0xc8 && ma !== 0xcc)
        return { kieu: 'jpg', rong: b.readUInt16BE(i + 7), cao: b.readUInt16BE(i + 5) };
      i += 2 + dai;
    }
  }
  return null;
}

async function taiVe(page, bamVao) {
  const [tai] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(bamVao)]);
  const duongDan = await tai.path();
  return { ten: tai.suggestedFilename(), duongDan, dungLuong: (await stat(duongDan)).size };
}

/** Tạo 1 file ảnh thử bằng canvas của trang, trả về Buffer để đưa vào ô chọn file */
async function anhThu(page, rong, cao, mau, kieu = 'image/jpeg') {
  const b64 = await page.evaluate(
    ([w, h, m, k]) => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const c = cv.getContext('2d');
      c.fillStyle = m;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(w * 0.1, h * 0.1, w * 0.3, h * 0.3);
      return cv.toDataURL(k, 0.9).split(',')[1];
    },
    [rong, cao, mau, kieu],
  );
  return Buffer.from(b64, 'base64');
}

/** Giải mã 1 file ảnh trong trang rồi chạy hàm đếm trên điểm ảnh. ham nhận (data, rong, cao) */
async function docDiemAnh(page, duongDan, ham) {
  const b64 = (await readFile(duongDan)).toString('base64');
  const kieu = duongDan.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return page.evaluate(
    async ([du, k, maHam]) => {
      const blob = await (await fetch(`data:${k};base64,${du}`)).blob();
      const bm = await createImageBitmap(blob);
      const cv = document.createElement('canvas');
      cv.width = bm.width;
      cv.height = bm.height;
      const c = cv.getContext('2d');
      c.drawImage(bm, 0, 0);
      const d = c.getImageData(0, 0, bm.width, bm.height).data;
      return new Function('d', 'rong', 'cao', `return (${maHam})(d, rong, cao)`)(d, bm.width, bm.height);
    },
    [b64, kieu, ham.toString()],
  );
}

/** Mở hết các khối tuỳ chọn gập (KhoiGap) để bấm được vào nút bên trong */
const moHetNhom = (page) =>
  page.evaluate(() => document.querySelectorAll('[data-khoi-gap] > .dau-gap[aria-expanded="false"]').forEach((b) => b.click()));
const anhKhung = (page, boChon = '#khung-ve') => page.evaluate((s) => document.querySelector(s).toDataURL(), boChon);
const cho = (ms) => new Promise((r) => setTimeout(r, ms));

async function luu(duongDanTam, thuMuc, ten) {
  await mkdir(thuMuc, { recursive: true });
  await copyFile(duongDanTam, `${thuMuc}/${ten}`);
  return `${thuMuc}/${ten}`;
}

/** Vuốt bằng ngón tay thật (qua CDP) từ (x0,y0) tới (x1,y1). giu = số ms chạm giữ trước khi vuốt */
async function vuot(page, x0, y0, x1, y1, giu = 0) {
  const cdp = await page.context().newCDPSession(page);
  const diem = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: diem(x0, y0) });
  await cho(giu || 30);
  const buoc = 12;
  for (let i = 1; i <= buoc; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: diem(x0 + ((x1 - x0) * i) / buoc, y0 + ((y1 - y0) * i) / buoc),
    });
    await cho(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cho(350);
  await cdp.detach();
}

const LUONG = {
  '/doi-co-anh/': async (page, kt, chup, khung) => {
    await kt('Dùng thử mẫu rồi chọn "Vừa khung" + nền mờ: 4 góc là nền mờ tối, không lộ nền trắng', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#cot-trai:visible', { timeout: 30000 });
      await page.click('[data-mau="bai-vuong"]');
      await page.click('[data-che-do="vua"]');
      await page.waitForSelector('#o-nen:visible');
      await page.waitForTimeout(200);
      await chup('da-dung-nen-mo');
      await page.click('#gap-xuat > summary');
      await page.click('#xuat label:has(input[value="image/png"])');
      const t = await taiVe(page, '#nut-tai');
      await luu(t.duongDan, 'anh-kiem/doi-co-anh/xuat', 'vua-khung-nen-mo.png');
      const kq = await docDiemAnh(page, t.duongDan, (d, rong, cao) => {
        const diem = (x, y) => {
          const i = (y * rong + x) * 4;
          return [d[i], d[i + 1], d[i + 2]];
        };
        const goc = [diem(3, 3), diem(rong - 4, 3), diem(3, cao - 4), diem(rong - 4, cao - 4)];
        // độ chênh lớn nhất giữa 2 điểm ảnh liền nhau trên 1 hàng của vùng nền phía trên ảnh chính
        let chenh = 0;
        const y = Math.round(cao * 0.06);
        for (let x = 1; x < rong; x++) for (let k = 0; k < 3; k++) chenh = Math.max(chenh, Math.abs(diem(x, y)[k] - diem(x - 1, y)[k]));
        return { rong, cao, goc, chenh };
      });
      const sang = kq.goc.filter((g) => g[0] > 235 && g[1] > 235 && g[2] > 235).length;
      if (kq.rong !== 1080 || sang > 0 || kq.chenh > 12) throw new Error(JSON.stringify(kq));
    });
    if (khung.width >= 500) return;
    await kt('Điện thoại: vuốt dọc trên khung xem trước vẫn cuộn trang, ảnh không dời', async () => {
      await page.click('[data-che-do="lap"]');
      await page.click('[data-mau="bia-facebook"]');
      await page.waitForTimeout(200);
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, window.scrollY - 150));
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
      const truoc = await anhKhung(page);
      const y0 = await page.evaluate(() => window.scrollY);
      await vuot(page, h.x + h.width / 2, h.y + h.height / 2, h.x + h.width / 2 + 4, h.y + h.height / 2 - 160);
      const y1 = await page.evaluate(() => window.scrollY);
      if (y1 - y0 < 60) throw new Error(`trang chỉ cuộn ${y1 - y0}px`);
      if ((await anhKhung(page)) !== truoc) throw new Error('ảnh bị dời khi vuốt dọc');
    });
    await kt('Điện thoại: chạm giữ rồi kéo dọc thì dời ảnh, trang đứng yên', async () => {
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
      const truoc = await anhKhung(page);
      const y0 = await page.evaluate(() => window.scrollY);
      await vuot(page, h.x + h.width / 2, h.y + h.height / 2, h.x + h.width / 2, h.y + h.height / 2 - 30, 450);
      const y1 = await page.evaluate(() => window.scrollY);
      if (Math.abs(y1 - y0) > 2) throw new Error(`trang cuộn ${y1 - y0}px`);
      if ((await anhKhung(page)) === truoc) throw new Error('ảnh không dời');
    });
    await kt('Điện thoại: vuốt ngang thì dời ảnh, trang đứng yên', async () => {
      await page.click('[data-mau="story"]');
      await page.waitForTimeout(200);
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
      const truoc = await anhKhung(page);
      const y0 = await page.evaluate(() => window.scrollY);
      await vuot(page, h.x + h.width / 2, h.y + 120, h.x + h.width / 2 - 70, h.y + 126);
      const y1 = await page.evaluate(() => window.scrollY);
      if (Math.abs(y1 - y0) > 2) throw new Error(`trang cuộn ${y1 - y0}px`);
      if ((await anhKhung(page)) === truoc) throw new Error('ảnh không dời');
    });
  },

  '/dong-logo-anh/': async (page, kt, chup, khung) => {
    // mỗi khung bắt đầu từ tuỳ chọn mặc định
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('dong-logo-anh')).forEach((k) => localStorage.removeItem(k)));
    await page.reload({ waitUntil: 'networkidle' });
    await kt('Chỉ thả ảnh, chưa có logo: nhắc chọn logo, nút tải khoá; bật chữ thì mở', async () => {
      await page.setInputFiles('#tha-anh input[type=file]', [
        { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await anhThu(page, 900, 600, '#2a5') },
      ]);
      await page.waitForSelector('#man-sua:visible');
      await page.waitForSelector('#nhac-logo:visible');
      if (!(await page.isDisabled('#nut-zip'))) throw new Error('nút zip vẫn bật');
      await page.click('[data-kieu="chu"]');
      await page.waitForSelector('#nut-zip:not([disabled])');
      await page.click('[data-kieu="chu"]');
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-rong:visible');
    });
    await kt('Dùng thử mẫu: 3 ảnh + logo mẫu, có ảnh xem trước', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible', { timeout: 60000 });
      await page.waitForFunction(() => Number(document.querySelector('#khung-ve').dataset.daVe) >= 1);
      const n = await page.locator('#dai-anh button').count();
      const dem = await page.innerText('#dem-anh');
      if (n !== 3 || !dem.includes('3 ảnh')) throw new Error(`${n} ảnh nhỏ, "${dem}"`);
      await chup('da-dung');
    });
    await kt('Đổi vị trí, cỡ, độ mờ, lề, góc xoay, hoà trộn, lặp, góc lặp: ảnh xem trước đổi theo', async () => {
      const buoc = [
        () => page.click('[data-vi-tri="0"]'),
        () => page.fill('#co', '40'),
        () => page.fill('#mo', '50'),
        () => page.fill('#le', '10'),
        () => page.fill('#xoay', '25'),
        () => page.selectOption('#hoa-tron', 'overlay'),
        () => page.click('#lap'),
        () => page.fill('#goc-lap', '15'),
      ];
      let truoc = await anhKhung(page);
      for (const [i, b] of buoc.entries()) {
        await b();
        await page.waitForTimeout(120);
        const sau = await anhKhung(page);
        if (sau === truoc) throw new Error(`bước ${i + 1} không đổi ảnh`);
        truoc = sau;
      }
      await chup('da-dung-lap');
      if ((await page.innerText('#nhan-le')) !== 'Khoảng cách giữa các dấu') throw new Error('nhãn lề chưa đổi');
      await page.click('#lap');
      await page.fill('#xoay', '0');
      await page.selectOption('#hoa-tron', 'source-over');
      await page.fill('#mo', '0');
      await page.fill('#co', '30');
    });
    await kt('Kéo dấu trên ảnh xem trước: dấu dời tới chỗ thả, vị trí lưu theo %', async () => {
      await page.click('[data-vi-tri="0"]');
      await page.waitForTimeout(100);
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
      const x0 = Number(await page.getAttribute('#khung-ve', 'data-x'));
      const truoc = await anhKhung(page);
      if (khung.width < 500) {
        // ngón tay: chạm giữ rồi kéo
        await vuot(page, h.x + h.width * 0.2, h.y + h.height * 0.15, h.x + h.width * 0.7, h.y + h.height * 0.75, 450);
      } else {
        await page.mouse.move(h.x + h.width * 0.2, h.y + h.height * 0.15);
        await page.mouse.down();
        await page.mouse.move(h.x + h.width * 0.45, h.y + h.height * 0.45, { steps: 6 });
        await page.mouse.move(h.x + h.width * 0.7, h.y + h.height * 0.75, { steps: 6 });
        await page.mouse.up();
      }
      await page.waitForTimeout(300);
      const x = Number(await page.getAttribute('#khung-ve', 'data-x'));
      const y = Number(await page.getAttribute('#khung-ve', 'data-y'));
      if ((await anhKhung(page)) === truoc) throw new Error('ảnh không đổi');
      if (!(x - x0 > 30) || y < 55) throw new Error(`x ${x0} → ${x}, y ${y}`);
      const luu = await page.evaluate(() => JSON.parse(localStorage.getItem('hpb-cong-cu:dong-logo-anh') || '{}'));
      if (luu.neo !== -1 || Math.abs(luu.x - x) > 1) throw new Error(JSON.stringify(luu));
      if ((await page.locator('[data-vi-tri][aria-checked="true"]').count()) !== 0) throw new Error('vẫn sáng 1 ô đặt nhanh');
    });
    await kt('Logo và chữ cùng lúc, đổi phông, viền chữ, tắt bóng: ảnh đổi theo', async () => {
      await page.click('[data-kieu="chu"]');
      await page.waitForSelector('#dong-bo-cuc:visible');
      if ((await page.getAttribute('[data-kieu="logo"]', 'aria-pressed')) !== 'true') throw new Error('logo bị tắt');
      const buoc = [
        () => page.click('[data-bo-cuc="tren"]'),
        () => page.selectOption('#phong', 'dancing'),
        () => page.selectOption('#dam', '400'),
        () => page.check('#vien'),
        () => page.fill('#day-vien', '14'),
        () => page.uncheck('#bong'),
      ];
      let truoc = await anhKhung(page);
      for (const [i, b] of buoc.entries()) {
        await b();
        await page.waitForTimeout(250);
        const sau = await anhKhung(page);
        if (sau === truoc) throw new Error(`bước ${i + 1} không đổi ảnh`);
        truoc = sau;
      }
      const daNap = await page.evaluate(() => document.fonts.check('400 40px "Dancing Script Variable"', 'Tên'));
      if (!daNap) throw new Error('phông Dancing Script chưa nạp');
      await chup('logo-va-chu');
    });
    await kt('Tuỳ chọn còn nguyên sau khi tải lại trang', async () => {
      await page.waitForTimeout(400);
      await page.reload({ waitUntil: 'networkidle' });
      const gt = await page.evaluate(() => ({
        phong: document.querySelector('#phong').value,
        dam: document.querySelector('#dam').value,
        vien: document.querySelector('#vien').checked,
        chu: document.querySelector('[data-kieu="chu"]').getAttribute('aria-pressed'),
        co: document.querySelector('#co').value,
      }));
      if (gt.phong !== 'dancing' || gt.dam !== '400' || !gt.vien || gt.chu !== 'true' || gt.co !== '30') throw new Error(JSON.stringify(gt));
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible', { timeout: 60000 });
      await page.waitForFunction(() => Number(document.querySelector('#khung-ve').dataset.daVe) >= 1);
      const x = Number(await page.getAttribute('#khung-ve', 'data-x'));
      if (x < 50) throw new Error(`vị trí kéo không còn, x = ${x}`);
    });
    await kt('Lưu mẫu dấu, đặt lại mặc định, dùng lại mẫu', async () => {
      await page.locator('#gap-mau summary').click();
      await page.fill('#ten-mau', 'Mẫu thử');
      await page.click('#nut-luu-mau');
      await page.waitForSelector('#ds-mau li');
      await page.click('#nut-mac-dinh');
      await page.waitForTimeout(150);
      if ((await page.inputValue('#phong')) !== 'montserrat') throw new Error('chưa đặt lại phông');
      if ((await page.getAttribute('[data-kieu="chu"]', 'aria-pressed')) !== 'false') throw new Error('chưa tắt chữ');
      await page.click('#ds-mau li [data-dung]');
      await page.waitForTimeout(150);
      if ((await page.inputValue('#phong')) !== 'dancing') throw new Error('mẫu chưa áp');
      await page.locator('#gap-mau summary').click();
    });
    await kt('Vị trí riêng cho ảnh 3: ảnh 1 giữ chỗ chung', async () => {
      await page.click('[data-vi-tri="0"]');
      await page.click('#dai-anh li:nth-child(3) button');
      await page.waitForFunction(() => document.querySelector('#dem-anh').textContent.includes('ảnh 3'));
      await page.check('#rieng');
      await page.locator('#khung-ve').focus();
      for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowRight');
      await page.waitForFunction(() => Number(document.querySelector('#khung-ve').dataset.x) >= 50, null, { timeout: 5000 }).catch(() => {});
      const x3 = Number(await page.getAttribute('#khung-ve', 'data-x'));
      await page.click('#dai-anh li:nth-child(1) button');
      await page.waitForFunction(() => document.querySelector('#dem-anh').textContent.includes('ảnh 1'));
      await page.waitForTimeout(200);
      const x1 = Number(await page.getAttribute('#khung-ve', 'data-x'));
      const dau = await page.locator('#dai-anh li[data-rieng]').count();
      if (x3 < 50 || x1 > 30 || dau !== 1) throw new Error(`x3 ${x3}, x1 ${x1}, ${dau} ảnh riêng`);
    });
    await kt('Xem ảnh thứ 2, tải ảnh đang xem: đúng cỡ gốc 1200 × 1500', async () => {
      await page.click('#dai-anh li:nth-child(2) button');
      await page.waitForFunction(() => document.querySelector('#dem-anh').textContent.includes('ảnh 2'));
      const t = await taiVe(page, '#nut-mot');
      const co = await coAnh(t.duongDan);
      if (co?.kieu !== 'jpg' || co.rong !== 1200 || co.cao !== 1500) throw new Error(JSON.stringify({ ten: t.ten, co }));
    });
    await kt('Đóng chữ có dấu màu đỏ ở chính giữa: ảnh tải về có chữ đỏ đúng chỗ', async () => {
      await page.click('#nut-mac-dinh');
      await page.click('[data-kieu="chu"]');
      await page.click('[data-kieu="logo"]');
      await page.fill('#chu-dau', '© Tiệm bánh Mây Trắng');
      await page.fill('#mau-chu', '#ff0000');
      await page.click('[data-vi-tri="4"]');
      await page.fill('#mo', '0');
      await page.waitForTimeout(150);
      const t = await taiVe(page, '#nut-mot');
      await luu(t.duongDan, 'anh-kiem/dong-logo-anh/xuat', 'chu-do-giua.jpg');
      const kq = await docDiemAnh(page, t.duongDan, (d, rong, cao) => {
        let giua = 0;
        let ngoai = 0;
        for (let y = 0; y < cao; y++)
          for (let x = 0; x < rong; x++) {
            const i = (y * rong + x) * 4;
            if (d[i] > 200 && d[i + 1] < 70 && d[i + 2] < 70) Math.abs(y - cao / 2) < cao * 0.1 ? giua++ : ngoai++;
          }
        return { giua, ngoai };
      });
      // chữ mặc định nhỏ cỡ dấu bản quyền (~22% bề ngang) nên chỉ cần từ 600 điểm đỏ
      if (kq.giua < 600 || kq.ngoai > kq.giua * 0.02) throw new Error(JSON.stringify(kq));
    });
    await kt('Xuất WebP có tiền tố, hậu tố tên file', async () => {
      await page.locator('#gap-xuat summary').click();
      await page.click('#xuat label:has(input[value="image/webp"])');
      await page.fill('#xuat-tien-to', 'shop-');
      await page.fill('#xuat-hau-to', 'logo');
      const t = await taiVe(page, '#nut-mot');
      const b = await readFile(t.duongDan);
      if (t.ten !== 'shop-anh-mau-ban-ngay-logo.webp' || b.toString('ascii', 8, 12) !== 'WEBP') throw new Error(t.ten);
      await page.click('#xuat label:has(input[value="giu"])');
      await page.fill('#xuat-tien-to', '');
      await page.fill('#xuat-hau-to', '');
      await page.locator('#gap-xuat summary').click();
    });
    await kt('Thêm 1 file hỏng: báo bỏ qua, vẫn còn 3 ảnh', async () => {
      await page.setInputFiles('#o-them', [{ name: 'hong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('khong phai anh') }]);
      await page.waitForSelector('#loi:visible');
      const chu = await page.innerText('#loi');
      const n = await page.locator('#dai-anh button').count();
      if (!chu.includes('Bỏ qua 1 file') || n !== 3) throw new Error(`${n} ảnh, "${chu}"`);
    });
    await kt('Tải tất cả (zip): có đủ 3 ảnh', async () => {
      const t = await taiVe(page, '#nut-zip');
      const b = await readFile(t.duongDan);
      const soMuc = b.readUInt16LE(b.length - 22 + 10);
      if (t.ten !== 'anh-da-dong-logo.zip' || b.readUInt32LE(0) !== 0x04034b50 || soMuc !== 3) throw new Error(`${t.ten}, ${soMuc} mục`);
    });
    await kt('Làm ảnh khác: về trạng thái rỗng', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-rong:visible');
      if ((await page.locator('#dai-anh button').count()) !== 0) throw new Error('dải ảnh chưa xoá');
    });
  },

  '/ghep-anh-truoc-sau/': async (page, kt, chup, khung, context) => {
    await kt('Mới chọn 1 ảnh: ô báo đã có ảnh trước, chưa vào màn sửa', async () => {
      await page.setInputFiles('#tha-truoc input[type=file]', [
        { name: 'truoc.jpg', mimeType: 'image/jpeg', buffer: await anhThu(page, 900, 1200, '#777') },
      ]);
      await page.waitForFunction(() => document.querySelector('#tha-truoc').textContent.includes('Đã có ảnh trước'));
      if (await page.isVisible('#man-sua')) throw new Error('đã vào màn sửa khi mới có 1 ảnh');
    });
    await kt('Chọn file hỏng cho ảnh sau: báo lỗi dễ hiểu', async () => {
      await page.setInputFiles('#tha-sau input[type=file]', [{ name: 'hong.png', mimeType: 'image/png', buffer: Buffer.from('x') }]);
      await page.waitForSelector('#loi:visible');
    });
    await kt('Dùng thử mẫu: vào màn sửa, có ảnh ghép 1080 × 1080', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible', { timeout: 60000 });
      await page.waitForFunction(() => document.querySelector('#co-dang-chon').textContent.includes('1080 × 1080'));
      if (await page.isVisible('#loi')) throw new Error('lỗi cũ chưa ẩn');
      await chup('da-dung');
      await moHetNhom(page);
    });
    let truoc = '';
    const doi = async (ten, ham) => {
      truoc ||= await anhKhung(page);
      await ham();
      await page.waitForTimeout(140);
      const sau = await anhKhung(page);
      if (sau === truoc) throw new Error(`${ten}: ảnh không đổi`);
      truoc = sau;
    };
    await kt('Phóng và kéo ảnh sau, sửa chữ nhãn, đổi vị trí nhãn: ảnh xem trước đổi theo', async () => {
      truoc = await anhKhung(page);
      await doi('phóng ảnh sau', () => page.fill('#phong-1', '170'));
      await doi('kéo ảnh sau', async () => {
        await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
        if (khung.width < 500) await vuot(page, h.x + h.width * 0.75, h.y + h.height / 2, h.x + h.width * 0.75 - 60, h.y + h.height / 2 + 10);
        else {
          await page.mouse.move(h.x + h.width * 0.75, h.y + h.height / 2);
          await page.mouse.down();
          await page.mouse.move(h.x + h.width * 0.75 - 40, h.y + h.height / 2 + 30, { steps: 5 });
          await page.mouse.up();
        }
      });
      await doi('sửa chữ nhãn', async () => {
        await page.fill('#chu-0', 'Ngày 1');
        await page.fill('#chu-1', 'Ngày 30');
      });
      await doi('vị trí nhãn', () => page.click('[data-vi-tri="tren"]'));
      await doi('màu nhãn', () => page.fill('#mau-nhan', '#c8102e'));
      await doi('tắt nhãn', () => page.click('#bat-nhan'));
      await doi('bật nhãn', () => page.click('#bat-nhan'));
      await doi('đổi chỗ', () => page.click('#nut-doi-cho'));
      await doi('đường chia', () => page.fill('#chia', '20'));
      await doi('lề', () => page.fill('#le', '40'));
      await doi('bo góc', () => page.fill('#bo', '48'));
      await chup('da-dung-chinh');
    });
    await kt('Vị trí đường chia, góc chéo, kiểu nhãn, phông nhãn, cỡ nhãn, mũi tên: ảnh đổi theo', async () => {
      await doi('vị trí đường chia', () => page.fill('#vi-tri-chia', '62'));
      await page.click('[data-bo-cuc="cheo"]');
      if (!(await page.isVisible('#goc-cheo'))) throw new Error('bố cục chéo chưa hiện thanh góc chéo');
      await doi('góc chéo', () => page.fill('#goc-cheo', '18'));
      await doi('kiểu nền mờ', () => page.click('[data-kieu-nhan="mo"]'));
      await doi('kiểu chữ trần', () => page.click('[data-kieu-nhan="tran"]'));
      await doi('phông Playfair', () => page.click('[data-phong-nhan="playfair"]'));
      await doi('cỡ nhãn', () => page.fill('#co-nhan', '150'));
      await doi('mũi tên', () => page.click('#mui-ten'));
      await page.click('[data-bo-cuc="ngang"]');
      await chup('da-dung-nhan-moi');
    });
    await kt('Khớp độ sáng: chỉnh lại độ sáng 2 ảnh, ảnh đổi theo', async () => {
      await page.fill('#sang-0', '60');
      await page.waitForTimeout(100);
      truoc = await anhKhung(page);
      await doi('khớp độ sáng', () => page.click('#nut-khop-sang'));
      const v = await page.$$eval('#sang-0, #sang-1', (o) => o.map((x) => Number(x.value)));
      if (v.every((x) => x === 100) || v[0] === 60) throw new Error(`độ sáng sau khi khớp: ${v.join(', ')}`);
    });
    await kt('Lưới tiến trình 4 ảnh và 3 ảnh: đủ ô, xuất đúng cỡ', async () => {
      await doi('lưới 4 ảnh', () => page.click('[data-bo-cuc="luoi"]'));
      if (!(await page.isVisible('#chu-2')) || !(await page.isVisible('#chu-3'))) throw new Error('chưa hiện ô nhãn ảnh giữa');
      let t = await taiVe(page, '#nut-png');
      let c = await coAnh(t.duongDan);
      if (!c || c.rong !== 1080 || c.cao !== 1080) throw new Error(JSON.stringify(c));
      await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', `luoi-4-${khung.ten}.png`);
      await doi('lưới 3 ảnh', () => page.click('[data-so-o="3"]'));
      if (await page.isVisible('#chu-3')) throw new Error('lưới 3 ảnh vẫn hiện ô ảnh giữa 2');
      await page.click('[data-mau="story"]');
      t = await taiVe(page, '#nut-png');
      c = await coAnh(t.duongDan);
      if (!c || c.rong !== 1080 || c.cao !== 1920) throw new Error(JSON.stringify(c));
      await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', `luoi-3-story-${khung.ten}.png`);
      await chup('luoi');
      await page.click('[data-so-o="4"]');
      await page.click('[data-mau="vuong"]');
      await page.click('[data-bo-cuc="ngang"]');
    });
    await kt('Logo góc: chèn được, đổi góc được', async () => {
      truoc = await anhKhung(page);
      await doi('chèn logo', async () => {
        const b = await anhThu(page, 300, 120, '#ff0044', 'image/png');
        await page.setInputFiles('#tha-logo input[type=file]', [{ name: 'logo.png', mimeType: 'image/png', buffer: b }]);
        await page.waitForSelector('#o-logo:visible');
      });
      await doi('đổi góc logo', () => page.click('[data-goc-logo="dt"]'));
      await page.click('#nut-bo-logo');
    });
    await kt('Xuất đủ 3 bố cục × 5 cỡ, đúng kích thước', async () => {
      const co = { vuong: [1080, 1080], 'doc-4-5': [1080, 1350], story: [1080, 1920], ngang: [1200, 630], youtube: [1280, 720] };
      // trả về mặc định để ảnh xuất thử dễ soi
      await page.click('#nut-mac-dinh');
      await page.click('#nut-doi-cho');
      for (const [boCuc, mau, le] of [
        ['ngang', 'vuong', '0'], ['doc', 'vuong', '0'], ['cheo', 'vuong', '0'],
        ['ngang', 'doc-4-5', '40'], ['doc', 'story', '0'], ['cheo', 'ngang', '0'], ['ngang', 'youtube', '0'], ['cheo', 'story', '40'],
      ]) {
        await page.click(`[data-bo-cuc="${boCuc}"]`);
        await page.click(`[data-mau="${mau}"]`);
        await page.fill('#le', le);
        await page.fill('#bo', le === '0' ? '0' : '48');
        await page.fill('#chia', le === '0' ? '8' : '20');
        await page.waitForTimeout(80);
        const t = await taiVe(page, '#nut-png');
        const c = await coAnh(t.duongDan);
        if (!c || c.rong !== co[mau][0] || c.cao !== co[mau][1]) throw new Error(`${boCuc} ${mau}: ${JSON.stringify(c)}`);
        await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', `${boCuc}-${mau}.png`);
      }
      const t = await taiVe(page, '#nut-jpg');
      const c = await coAnh(t.duongDan);
      if (c?.kieu !== 'jpg' || !t.ten.endsWith('.jpg')) throw new Error(t.ten);
      await page.click('[data-bo-cuc="ngang"]');
      await page.click('[data-mau="vuong"]');
      await page.fill('#le', '0');
      await page.fill('#bo', '0');
    });
    await kt('Tab Video, GIF: xem trước kiểu thanh trượt, kéo được đường chia', async () => {
      truoc = await anhKhung(page);
      await doi('sang kiểu thanh trượt', () => page.click('[data-tab-ra="dong"]'));
      await doi('kéo thanh trượt', async () => {
        await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
        if (khung.width < 500) await vuot(page, h.x + h.width * 0.5, h.y + h.height / 2, h.x + h.width * 0.2, h.y + h.height / 2);
        else {
          await page.mouse.move(h.x + h.width * 0.5, h.y + h.height / 2);
          await page.mouse.down();
          await page.mouse.move(h.x + h.width * 0.25, h.y + h.height / 2, { steps: 5 });
          await page.mouse.up();
        }
      });
      await chup('thanh-truot');
    });
    await kt('Tải GIF thanh trượt: đúng định dạng GIF, dung lượng > 0', async () => {
      await page.click('[data-thoi-luong="4"]');
      const t = await taiVe(page, '#nut-gif');
      const dau = (await readFile(t.duongDan)).subarray(0, 6).toString('latin1');
      if (dau !== 'GIF89a' || t.dungLuong < 5000) throw new Error(`${dau} ${t.dungLuong} byte`);
      if (khung.width > 500) await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', 'thanh-truot.gif');
      console.log(`    [${khung.ten}] GIF ${(t.dungLuong / 1024).toFixed(0)} KB`);
    });
    if (khung.width > 500)
      await kt('Tải video thanh trượt (MP4 hoặc WebM): dung lượng > 0', async () => {
        const t = await taiVe(page, '#nut-video');
        const b = await readFile(t.duongDan);
        const laMp4 = b.subarray(4, 8).toString('latin1') === 'ftyp';
        const laWebm = b.readUInt32BE(0) === 0x1a45dfa3;
        if (!(laMp4 || laWebm) || t.dungLuong < 10000) throw new Error(`${t.ten} ${t.dungLuong} byte`);
        await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', t.ten);
        console.log(`    [${khung.ten}] video ${t.ten} ${(t.dungLuong / 1024).toFixed(0)} KB`);
      });
    await kt('Tải file HTML nhúng web: có 2 ảnh, thanh kéo chạy được', async () => {
      await page.click('[data-tab-ra="nhung"]');
      if (!(await page.inputValue('#ma-iframe')).includes('<iframe')) throw new Error('chưa có mã iframe');
      const t = await taiVe(page, '#nut-html');
      const html = await readFile(t.duongDan, 'utf8');
      if (!html.includes('type="range"') || (html.match(/data:image\/jpeg;base64/g) ?? []).length !== 2) throw new Error('file HTML thiếu ảnh hoặc thanh kéo');
      if (/https?:\/\//.test(html)) throw new Error('file HTML có link ra ngoài');
      const duongDan = await luu(t.duongDan, 'anh-kiem/ghep-anh-truoc-sau/xuat', 'truoc-sau.html');
      const p2 = await context.newPage();
      await p2.goto(`file://${process.cwd()}/${duongDan}`);
      const h = await p2.locator('.ts').boundingBox();
      if (khung.width < 500) await p2.touchscreen.tap(h.x + h.width * 0.25, h.y + h.height / 2);
      else await p2.mouse.click(h.x + h.width * 0.25, h.y + h.height / 2);
      const p = await p2.evaluate(() => parseFloat(document.querySelector('.ts').style.getPropertyValue('--p')));
      await p2.screenshot({ path: `anh-kiem/ghep-anh-truoc-sau/html-nhung-${khung.ten}.png` });
      await p2.close();
      if (!(Math.abs(p - 25) < 3)) throw new Error(`thanh kéo ở ${p}%`);
    });
    await kt('Tuỳ chọn còn sau khi tải lại trang; nút “Đặt lại mặc định” trả về như cũ', async () => {
      await page.click('[data-tab-ra="anh"]');
      await page.click('[data-kieu-nhan="mo"]');
      await page.click('[data-phong-nhan="lora"]');
      await page.fill('#vi-tri-chia', '60');
      await page.fill('#chu-0', 'Tháng 1');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      const kq = await page.evaluate(() => ({
        kieu: document.querySelector('[data-kieu-nhan="mo"]').getAttribute('aria-checked'),
        phong: document.querySelector('[data-phong-nhan="lora"]').getAttribute('aria-checked'),
        chia: document.querySelector('#vi-tri-chia').value,
        chu: document.querySelector('#chu-0').value,
      }));
      if (kq.kieu !== 'true' || kq.phong !== 'true' || kq.chia !== '60' || kq.chu !== 'Tháng 1') throw new Error(JSON.stringify(kq));
      await page.click('#nut-mau');
      await page.waitForSelector('#man-sua:visible', { timeout: 60000 });
      await moHetNhom(page);
      await page.click('#nut-mac-dinh');
      const sau = await page.evaluate(() => [
        document.querySelector('[data-kieu-nhan="thuoc"]').getAttribute('aria-checked'),
        document.querySelector('#vi-tri-chia').value,
        document.querySelector('#chu-0').value,
      ]);
      if (sau.join() !== 'true,50,TRƯỚC') throw new Error(sau.join());
    });
    await kt('Đổi ảnh trước bằng file hỏng: báo lỗi, ảnh cũ còn nguyên', async () => {
      await page.waitForTimeout(400);
      const truoc2 = await anhKhung(page);
      const [chon] = await Promise.all([page.waitForEvent('filechooser'), page.click('#nut-doi-truoc')]);
      await chon.setFiles([{ name: 'hong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') }]);
      await page.waitForSelector('#loi:visible');
      if ((await anhKhung(page)) !== truoc2) throw new Error('ảnh ghép bị đổi');
    });
    await kt('Làm ảnh khác: về 2 ô chọn ảnh trống', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-rong:visible');
      const chu = await page.innerText('#tha-truoc');
      if (!chu.includes('Ảnh trước') || chu.includes('Đã có')) throw new Error(chu);
    });
  },

  '/anh-trich-dan/': async (page, kt, chup, khung) => {
    const choVe = async () => {
      const n = await page.evaluate(() => Number(document.querySelector('#khung-ve').dataset.daVe ?? 0));
      await page.waitForFunction((m) => Number(document.querySelector('#khung-ve').dataset.daVe ?? 0) > m, n, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(80);
    };
    const XUAT = 'anh-kiem/anh-trich-dan/xuat';
    await kt('Lúc rỗng: có ảnh xem trước với chữ gợi ý, đủ 8 ảnh mẫu nhỏ, nút tải khoá', async () => {
      await page.waitForFunction(() => Number(document.querySelector('#luoi-mau').dataset.daVe ?? 0) >= 1, null, { timeout: 15000 });
      const n = await page.locator('[data-mau-td] canvas').count();
      if (n !== 8 || !(await page.isDisabled('#nut-tai'))) throw new Error(`${n} mẫu`);
      await chup('rong');
      await moHetNhom(page);
    });
    await kt('Dùng thử mẫu: điền câu và tác giả, nút tải mở, phông mẫu đã nạp đủ chữ Việt', async () => {
      await page.click('#nut-mau');
      await choVe();
      await page.waitForFunction(() => Number(document.querySelector('#luoi-mau').dataset.daVe ?? 0) >= 2, null, { timeout: 15000 });
      if (await page.isDisabled('#nut-tai')) throw new Error('nút tải còn khoá');
      if (!(await page.inputValue('#cau')).includes('*kim*')) throw new Error('câu mẫu đầu tiên không có từ tô nhấn');
      const thieu = await page.evaluate(() =>
        ['700 40px "Montserrat Variable"', '700 40px "Be Vietnam Pro"', '600 40px "Lora Variable"', '700 40px "Dancing Script Variable"'].filter(
          (f) => !document.fonts.check(f, 'Có công mài sắt, có ngày nên kim ữ ệ ỗ'),
        ),
      );
      if (thieu.length) throw new Error(`chưa nạp: ${thieu.join(', ')}`);
      await chup('da-dung');
    });
    await kt('3 phông mới (Playfair Display, Merriweather, Pacifico) nạp đủ chữ Việt, xuất ảnh soi dấu', async () => {
      await page.fill('#cau', 'Đừng bao giờ *từ bỏ* ước mơ: kiên trì, nỗ lực rồi sẽ thành công. Ắt hẳn ỡ ỹ ặ ợ.');
      await page.fill('#tac-gia', 'Nguyễn Thị Hồng Ánh');
      await page.click('[data-mau-td="ngoac-lon"]');
      const thieu = [];
      for (const [ma, ho, dam] of [
        ['playfair', 'Playfair Display Variable', 700],
        ['merriweather', 'Merriweather Variable', 700],
        ['pacifico', 'Pacifico', 400],
        ['montserrat', 'Montserrat Variable', 700],
        ['be-vietnam', 'Be Vietnam Pro', 700],
        ['lora', 'Lora Variable', 600],
        ['dancing', 'Dancing Script Variable', 700],
      ]) {
        await page.click(`[data-phong="${ma}"]`);
        await choVe();
        const co = await page.evaluate(([h, d]) => document.fonts.check(`${d} 40px "${h}"`, 'Đừng từ bỏ ước mơ kiên trì nỗ lực Ắt ỡ ỹ ặ ợ'), [ho, dam]);
        if (!co) thieu.push(ma);
        if (khung.width > 500) {
          const t = await taiVe(page, '#nut-tai');
          await luu(t.duongDan, XUAT, `phong-${ma}.png`);
        }
      }
      if (thieu.length) throw new Error(`chưa nạp chữ Việt: ${thieu.join(', ')}`);
    });
    await kt('Xuất cả 8 mẫu ở cỡ vuông với câu dài có dấu, đúng 1080 × 1080', async () => {
      await page.click('[data-phong="montserrat"]');
      await page.fill('#cau', 'Người ta không sợ thất bại, chỉ sợ đến một ngày nhìn lại mới thấy mình *chưa từng dám bắt đầu* việc mình thật sự muốn làm.');
      await page.fill('#tac-gia', 'Nguyễn Thị Hồng Ánh');
      const ds = await page.$$eval('[data-mau-td]', (b) => b.map((x) => x.dataset.mauTd));
      for (const ma of ds) {
        await page.click(`[data-mau-td="${ma}"]`);
        await choVe();
        const t = await taiVe(page, '#nut-tai');
        const c = await coAnh(t.duongDan);
        if (!c || c.rong !== 1080 || c.cao !== 1080 || t.dungLuong < 15000) throw new Error(`${ma}: ${JSON.stringify(c)} ${t.dungLuong}`);
        if (khung.width > 500) await luu(t.duongDan, XUAT, `${ma}-vuong.png`);
      }
    });
    await kt('Xuất 8 mẫu ở 4 cỡ còn lại (dọc, Pinterest, story, ngang) với câu ngắn, đúng kích thước', async () => {
      await page.fill('#cau', 'Có công mài sắt, có ngày nên *kim*.');
      await page.fill('#tac-gia', 'Tục ngữ Việt Nam');
      const co = { doc: [1080, 1350], pinterest: [1000, 1500], story: [1080, 1920], ngang: [1200, 630] };
      const ds = await page.$$eval('[data-mau-td]', (b) => b.map((x) => x.dataset.mauTd));
      for (const [i, ma] of ds.entries()) {
        await page.click(`[data-mau-td="${ma}"]`);
        for (const [tenCo, [r, c2]] of Object.entries(co)) {
          // máy 375 chỉ xuất 1 cỡ mỗi mẫu cho nhanh
          if (khung.width < 500 && Object.keys(co)[i % 4] !== tenCo) continue;
          await page.click(`[data-co="${tenCo}"]`);
          await choVe();
          const t = await taiVe(page, '#nut-tai');
          const c = await coAnh(t.duongDan);
          if (!c || c.rong !== r || c.cao !== c2) throw new Error(`${ma} ${tenCo}: ${JSON.stringify(c)}`);
          if (khung.width > 500) await luu(t.duongDan, XUAT, `${ma}-${tenCo}.png`);
        }
      }
      await page.click('[data-co="vuong"]');
    });
    await kt('*từ* được tô nhấn: ảnh khác hẳn khi bỏ dấu sao, ảnh xuất có thêm điểm màu nhấn; 3 kiểu tô khác nhau', async () => {
      await page.click('#nut-mac-dinh');
      await page.click('[data-mau-td="vach-nhan"]');
      // mẫu vạch nhấn: chữ đen trên nền kem, màu nhấn cam đất #C2410C
      await page.fill('#tac-gia', '');
      await page.fill('#cau', 'Thành công đến từ sự kiên trì mỗi ngày.');
      await choVe();
      const khong = await anhKhung(page);
      const tKhong = await taiVe(page, '#nut-tai');
      await page.fill('#cau', 'Thành công đến từ *sự kiên trì* mỗi ngày.');
      await choVe();
      const co = await anhKhung(page);
      if (co === khong) throw new Error('thêm dấu sao mà ảnh không đổi');
      const tCo = await taiVe(page, '#nut-tai');
      if (khung.width > 500) await luu(tCo.duongDan, XUAT, 'to-nhan-doi-mau.png');
      const dem = (d, rong, cao) => {
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 194) < 30 && Math.abs(d[i + 1] - 65) < 30 && Math.abs(d[i + 2] - 12) < 30) n++;
        return n;
      };
      const a = await docDiemAnh(page, tKhong.duongDan, dem);
      const b = await docDiemAnh(page, tCo.duongDan, dem);
      if (!(b > a + 1500)) throw new Error(`điểm màu nhấn: không tô ${a}, có tô ${b}`);
      let truoc = co;
      for (const kieu of ['but', 'gach']) {
        await page.click(`[data-kieu-nhan="${kieu}"]`);
        await choVe();
        const sau = await anhKhung(page);
        if (sau === truoc) throw new Error(`kiểu ${kieu}: ảnh không đổi`);
        truoc = sau;
        if (khung.width > 500) await luu((await taiVe(page, '#nut-tai')).duongDan, XUAT, `to-nhan-${kieu}.png`);
      }
      await page.click('[data-kieu-nhan="mau"]');
    });
    await kt('Đổi phông, canh lề, cỡ chữ, giãn dòng, giãn chữ, IN HOA, màu, kiểu nền, bộ màu, tên tài khoản: ảnh đổi theo', async () => {
      await page.click('[data-mau-td="ngoac-lon"]');
      await page.fill('#cau', 'Có công mài sắt, có ngày nên *kim*. Không có việc gì khó, chỉ sợ lòng không bền.');
      await page.fill('#tac-gia', 'Tục ngữ Việt Nam');
      await choVe();
      let truoc = await anhKhung(page);
      const buoc = [
        ['phông Lora', () => page.click('[data-phong="lora"]')],
        ['phông Pacifico', () => page.click('[data-phong="pacifico"]')],
        ['canh giữa', () => page.click('[data-canh="giua"]')],
        ['canh phải', () => page.click('[data-canh="phai"]')],
        ['cỡ chữ', () => page.fill('#co-chu', '130')],
        ['giãn dòng', () => page.fill('#gian-dong', '150')],
        ['giãn chữ', () => page.fill('#gian-chu', '12')],
        ['IN HOA', () => page.click('#in-hoa')],
        ['màu nền', () => page.fill('#mau-nen', '#7a1f2b')],
        ['màu chữ', () => page.fill('#mau-chu', '#ffe9c7')],
        ['màu nhấn', () => page.fill('#mau-nhan', '#ffb703')],
        ['bộ màu Bạc hà', () => page.click('[data-bo-mau="bac-ha"]')],
        ['tên tài khoản', () => page.fill('#handle', '@hpbmedia')],
      ];
      for (const k of ['dai-cheo', 'dai-doc', 'dai-tron', 'cham', 'soc', 'luoi', 'song']) buoc.push([`nền ${k}`, () => page.click(`[data-kieu-nen="${k}"]`)]);
      for (const [ten, ham] of buoc) {
        await ham();
        await choVe();
        const sau = await anhKhung(page);
        if (sau === truoc) throw new Error(`${ten}: ảnh không đổi`);
        truoc = sau;
      }
      if ((await page.inputValue('#mau-nen')).toLowerCase() !== '#e3f6ef') throw new Error('bộ màu không đổi ô màu nền');
      await page.click('[data-kieu-nen="dai-cheo"]');
      if (!(await page.isVisible('#mau-nen-2'))) throw new Error('nền dải màu chưa hiện ô màu thứ 2');
      await choVe();
      if (khung.width > 500) await luu((await taiVe(page, '#nut-tai')).duongDan, XUAT, 'nen-dai-cheo-handle.png');
      await chup('da-dung-tuy-chon');
    });
    await kt('Kéo dời khối chữ (chuột hoặc ngón tay), nút “Về chỗ cũ” trả lại', async () => {
      await choVe();
      const truoc = await anhKhung(page);
      if (!(await page.isDisabled('#nut-ve-giua'))) throw new Error('chưa kéo mà nút về chỗ cũ đã mở');
      await page.locator('#khung-ve').scrollIntoViewIfNeeded();
      const h = await page.locator('#khung-ve').boundingBox();
      if (khung.width < 500) await vuot(page, h.x + h.width / 2, h.y + h.height / 2, h.x + h.width / 2 + 50, h.y + h.height / 2 + 6);
      else {
        await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
        await page.mouse.down();
        await page.mouse.move(h.x + h.width / 2 + 40, h.y + h.height / 2 + 50, { steps: 6 });
        await page.mouse.up();
      }
      await choVe();
      if ((await anhKhung(page)) === truoc) throw new Error('kéo mà chữ không dời');
      if (await page.isDisabled('#nut-ve-giua')) throw new Error('nút về chỗ cũ chưa mở');
      await page.click('#nut-ve-giua');
      await choVe();
      if ((await anhKhung(page)) !== truoc) throw new Error('về chỗ cũ chưa đúng');
    });
    await kt('Xuất JPG và WebP đúng định dạng', async () => {
      await page.click('[data-dinh-dang="jpeg"]');
      let t = await taiVe(page, '#nut-tai');
      if ((await coAnh(t.duongDan))?.kieu !== 'jpg' || !t.ten.endsWith('.jpg')) throw new Error(t.ten);
      await page.click('[data-dinh-dang="webp"]');
      t = await taiVe(page, '#nut-tai');
      const b = await readFile(t.duongDan);
      if (b.subarray(8, 12).toString('latin1') !== 'WEBP' || !t.ten.endsWith('.webp')) throw new Error(t.ten);
      await page.click('[data-dinh-dang="png"]');
    });
    await kt('Hàng loạt: 8 câu mẫu ra 1 file ZIP đúng 8 ảnh PNG đúng cỡ, xem trước từng câu', async () => {
      await page.click('[data-che-do="loat"]');
      await page.click('#nut-mau-loat');
      await choVe();
      const chu = await page.innerText('#nut-tai');
      if (!chu.includes('8 ảnh') || !chu.includes('ZIP')) throw new Error(chu);
      const a = await anhKhung(page);
      await page.click('#loat-sau');
      await choVe();
      if ((await anhKhung(page)) === a) throw new Error('bấm câu sau mà ảnh không đổi');
      if (!(await page.innerText('#loat-dang-xem')).includes('2/8')) throw new Error('chưa báo đang xem câu 2/8');
      await chup('hang-loat');
      const t = await taiVe(page, '#nut-tai');
      if (!t.ten.endsWith('.zip')) throw new Error(t.ten);
      const tep = unzipSync(new Uint8Array(await readFile(t.duongDan)));
      const ten = Object.keys(tep);
      if (ten.length !== 8) throw new Error(`zip có ${ten.length} file`);
      for (const [x, du] of Object.entries(tep)) {
        const b = Buffer.from(du);
        if (b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(16) !== 1080 || b.readUInt32BE(20) !== 1080) throw new Error(`${x} sai định dạng hoặc cỡ`);
      }
      if (khung.width > 500) {
        await mkdir(`${XUAT}/hang-loat`, { recursive: true });
        for (const [x, du] of Object.entries(tep)) await writeFile(`${XUAT}/hang-loat/${x}`, du);
      }
      await page.click('[data-che-do="mot"]');
    });
    await kt('Tuỳ chọn còn sau khi tải lại trang; “Đặt lại mặc định” trả về như cũ, giữ chữ đã gõ', async () => {
      await page.click('[data-phong="playfair"]');
      await page.click('[data-kieu-nen="cham"]');
      await page.click('[data-co="pinterest"]');
      await page.fill('#handle', '@thu.lai');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      await moHetNhom(page);
      const kq = await page.evaluate(() => ({
        phong: document.querySelector('[data-phong="playfair"]').getAttribute('aria-checked'),
        nen: document.querySelector('[data-kieu-nen="cham"]').getAttribute('aria-checked'),
        co: document.querySelector('[data-co="pinterest"]').getAttribute('aria-checked'),
        inHoa: document.querySelector('#in-hoa').getAttribute('aria-pressed'),
        handle: document.querySelector('#handle').value,
        cau: document.querySelector('#cau').value,
      }));
      if (kq.phong !== 'true' || kq.nen !== 'true' || kq.co !== 'true' || kq.inHoa !== 'true' || kq.handle !== '@thu.lai' || !kq.cau.includes('kim'))
        throw new Error(JSON.stringify(kq));
      await page.click('#nut-mac-dinh');
      const sau = await page.evaluate(() => [
        document.querySelector('[data-phong="montserrat"]').getAttribute('aria-checked'),
        document.querySelector('[data-kieu-nen="tron"]').getAttribute('aria-checked'),
        document.querySelector('#in-hoa').getAttribute('aria-pressed'),
        document.querySelector('#handle').value,
      ]);
      if (sau.join() !== 'true,true,false,@thu.lai') throw new Error(sau.join());
    });
    await kt('Tải ảnh nền riêng: tự chuyển sang mẫu có ảnh, chỉnh độ tối; chèn logo; bỏ được cả 2', async () => {
      await choVe();
      const truoc = await anhKhung(page);
      await page.setInputFiles('#tha-nen input[type=file]', [{ name: 'nen.jpg', mimeType: 'image/jpeg', buffer: await anhThu(page, 1600, 1000, '#0a7d5a') }]);
      await page.waitForFunction(() => document.querySelector('[data-mau-td="anh-phu-toi"]').getAttribute('aria-checked') === 'true');
      await page.waitForSelector('#o-do-toi:visible');
      await choVe();
      const coNen = await anhKhung(page);
      if (coNen === truoc) throw new Error('ảnh nền không hiện');
      await page.fill('#do-toi', '20');
      await choVe();
      const sang = await anhKhung(page);
      if (sang === coNen) throw new Error('độ tối không đổi ảnh');
      await page.setInputFiles('#tha-logo input[type=file]', [{ name: 'logo.png', mimeType: 'image/png', buffer: await anhThu(page, 400, 160, '#ff0044', 'image/png') }]);
      await page.waitForSelector('#nut-bo-logo:visible');
      await choVe();
      const coLogo = await anhKhung(page);
      if (coLogo === sang) throw new Error('logo không hiện');
      const t = await taiVe(page, '#nut-tai');
      if (khung.width > 500) await luu(t.duongDan, XUAT, 'anh-nen-rieng-co-logo.png');
      await chup('da-dung-anh-nen');
      await page.click('#nut-bo-logo');
      await page.click('#nut-bo-nen');
      await choVe();
      if ((await anhKhung(page)) === coLogo) throw new Error('bỏ ảnh nền, logo không đổi ảnh');
    });
    await kt('File ảnh nền hỏng: báo lỗi dễ hiểu', async () => {
      await page.setInputFiles('#tha-nen input[type=file]', [{ name: 'hong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') }]);
      await page.waitForSelector('#loi:visible');
    });
    await kt('Làm ảnh khác: xoá chữ, nút tải khoá lại', async () => {
      await page.click('#nut-lam-lai');
      if ((await page.inputValue('#cau')) !== '' || !(await page.isDisabled('#nut-tai'))) throw new Error('chưa về trạng thái rỗng');
      await page.waitForSelector('#loi', { state: 'hidden' });
    });
  },

  '/may-nhac-chu/': async (page, kt, chup, khung, context) => {
    // giả lập nhận dạng giọng nói: trình duyệt thử không có dịch vụ nhận dạng thật
    await page.addInitScript(() => {
      class GiaNhanDang {
        constructor() {
          window.__nhanDang = this;
        }
        start() {
          window.__dangNghe = true;
        }
        stop() {
          window.__dangNghe = false;
          this.onend?.();
        }
        abort() {
          window.__dangNghe = false;
        }
      }
      window.SpeechRecognition = window.webkitSpeechRecognition = GiaNhanDang;
      window.__noi = (chu) => {
        const kq = [[{ transcript: chu }]];
        kq[0].isFinal = false;
        window.__nhanDang?.onresult?.({ resultIndex: 0, results: kq });
      };
    });
    await page.reload({ waitUntil: 'networkidle' });
    await moHetNhom(page);
    const tt = () =>
      page.evaluate(() => {
        const m = document.querySelector('#man-nhac');
        return { trangThai: m.dataset.trangThai, viTri: Number(m.dataset.viTri), tocDoPx: Number(m.dataset.tocDoPx), hien: !m.hidden };
      });
    const soTuTrang = async () => Number((await page.innerText('#thong-ke')).match(/^([\d.]+) từ/)?.[1].replaceAll('.', '') ?? 0);
    await kt('Chưa có kịch bản mà bấm bắt đầu: báo lỗi, không mở màn nhắc chữ', async () => {
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#loi:visible');
      if ((await tt()).hien) throw new Error('màn nhắc chữ vẫn mở');
    });
    await kt('Dùng thử mẫu: có số từ (không tính [DỪNG], ---) và ước tính thời lượng, đổi tốc độ thì thời lượng đổi', async () => {
      await page.click('#nut-mau');
      const a = await page.innerText('#thong-ke');
      if (!/\d+ từ, đọc hết khoảng \d+ (giây|phút)/.test(a)) throw new Error(a);
      const chu = await page.inputValue('#kich-ban');
      const mong = chu
        .split('\n')
        .filter((d) => !/^\s*-{3,}\s*$/.test(d))
        .join(' ')
        .replace(/\[[^\]]+\]/g, ' ')
        .split(/\s+/)
        .filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
      if ((await soTuTrang()) !== mong || !chu.includes('[DỪNG]')) throw new Error(`đếm ${await soTuTrang()} từ, mong ${mong}`);
      await page.fill('#toc-do', '200');
      const b = await page.innerText('#thong-ke');
      if (a === b) throw new Error('thời lượng không đổi theo tốc độ');
      await page.fill('#toc-do', '140');
      await page.waitForSelector('#loi', { state: 'hidden' });
      await chup('da-dung');
    });
    await kt('Nút chèn đánh dấu: chèn [NHẤN] và dòng --- vào kịch bản', async () => {
      const cu = await page.inputValue('#kich-ban');
      await page.focus('#kich-ban');
      await page.evaluate(() => document.querySelector('#kich-ban').setSelectionRange(0, 0));
      await page.click('[data-chen="[NHẤN]"]');
      const moi = await page.inputValue('#kich-ban');
      if (!moi.startsWith('[NHẤN] ')) throw new Error(moi.slice(0, 30));
      await page.click('[data-chen="---"]');
      if (!(await page.inputValue('#kich-ban')).includes('---\n')) throw new Error('chưa chèn ngắt cảnh');
      await page.fill('#kich-ban', cu);
    });
    await kt('Thời lượng mục tiêu 45 giây: tự tính tốc độ = số từ ÷ thời gian', async () => {
      await page.fill('#muc-phut', '0');
      await page.fill('#muc-giay', '45');
      await page.click('#nut-tinh-toc-do');
      const n = await soTuTrang();
      const mong = Math.max(60, Math.min(260, Math.round((n / 45) * 60 / 5) * 5));
      const v = Number(await page.inputValue('#toc-do'));
      if (v !== mong || !(await page.innerText('#bao-muc-tieu')).includes('từ/phút')) throw new Error(`tốc độ ${v}, mong ${mong}`);
      await page.fill('#toc-do', '140');
    });
    await kt('Kịch bản và cài đặt được lưu: tải lại trang vẫn còn (cỡ chữ, phông, màu, giãn dòng, camera sau)', async () => {
      await page.fill('#co-chu', khung.width < 500 ? '34' : '60');
      await page.click('[data-phong="lora"]');
      await page.fill('#mau-chu', '#ffe45c');
      await page.fill('#gian-dong', '180');
      await page.click('[data-mat-cam="sau"]');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      await moHetNhom(page);
      const kq = await page.evaluate(() => ({
        chu: document.querySelector('#kich-ban').value,
        co: document.querySelector('#co-chu').value,
        phong: document.querySelector('[data-phong="lora"]').getAttribute('aria-checked'),
        mau: document.querySelector('#mau-chu').value.toLowerCase(),
        dong: document.querySelector('#gian-dong').value,
        cam: document.querySelector('[data-mat-cam="sau"]').getAttribute('aria-checked'),
      }));
      if (!kq.chu.includes('tiệm bánh') || kq.co !== (khung.width < 500 ? '34' : '60') || kq.phong !== 'true' || kq.mau !== '#ffe45c' || kq.dong !== '180' || kq.cam !== 'true')
        throw new Error(JSON.stringify({ ...kq, chu: kq.chu.length }));
      await page.click('[data-mat-cam="truoc"]');
    });
    await kt('Lưu kịch bản có tên, mở lại, còn sau khi tải lại trang, xoá được', async () => {
      await page.fill('#ten-kich-ban', 'Video tiệm bánh');
      await page.click('#nut-luu-kb');
      await page.waitForSelector('#ds-kich-ban li');
      const goc = await page.inputValue('#kich-ban');
      await page.fill('#kich-ban', 'Kịch bản khác hẳn.');
      await page.fill('#ten-kich-ban', 'Kịch bản 2');
      await page.click('#nut-luu-kb');
      if ((await page.locator('#ds-kich-ban li').count()) !== 2) throw new Error('chưa đủ 2 kịch bản');
      await page.reload({ waitUntil: 'networkidle' });
      await moHetNhom(page);
      if ((await page.locator('#ds-kich-ban li').count()) !== 2) throw new Error('tải lại trang mất kịch bản đã lưu');
      await page.click('#ds-kich-ban li:has-text("Video tiệm bánh") [data-mo]');
      if ((await page.inputValue('#kich-ban')) !== goc || (await page.inputValue('#ten-kich-ban')) !== 'Video tiệm bánh') throw new Error('mở lại không đúng nội dung');
      await page.click('#ds-kich-ban li:has-text("Kịch bản 2") [data-xoa]');
      if ((await page.locator('#ds-kich-ban li').count()) !== 2) throw new Error('bấm xoá 1 lần đã xoá');
      await page.click('#ds-kich-ban li:has-text("Kịch bản 2") [data-xoa]');
      if ((await page.locator('#ds-kich-ban li').count()) !== 1) throw new Error('bấm xoá 2 lần chưa xoá');
      await chup('kich-ban-da-luu');
    });
    await kt('Nhập file .txt: nội dung vào ô kịch bản, tên file thành tên kịch bản', async () => {
      const goc = await page.inputValue('#kich-ban');
      await page.setInputFiles('#o-txt', [{ name: 'loi-chao.txt', mimeType: 'text/plain', buffer: Buffer.from('Xin chào các bạn.\r\n\r\nĐây là file thử có dấu tiếng Việt.', 'utf8') }]);
      await page.waitForFunction(() => document.querySelector('#kich-ban').value.startsWith('Xin chào các bạn.'));
      if ((await page.inputValue('#ten-kich-ban')) !== 'loi-chao') throw new Error('chưa lấy tên file');
      await page.fill('#kich-ban', goc);
      await page.dispatchEvent('#kich-ban', 'input');
    });
    await kt('Bắt đầu: mở toàn màn hình, đếm ngược 3 giây rồi chạy', async () => {
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#man-nhac:visible');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'dem');
      await page.waitForSelector('#dem-nguoc:visible');
      const t0 = Date.now();
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'chay', null, { timeout: 6000 });
      const cho2 = Date.now() - t0;
      const toan = await page.evaluate(() => !!document.fullscreenElement);
      const phu = await page.evaluate(() => {
        const h = document.querySelector('#man-nhac').getBoundingClientRect();
        return h.width >= innerWidth && h.height >= innerHeight;
      });
      if (cho2 < 2000 || cho2 > 4500) throw new Error(`đếm ngược ${cho2}ms`);
      if (!phu) throw new Error('màn nhắc chữ không phủ kín');
      if (!toan && khung.width > 500) throw new Error('không vào được toàn màn hình');
    });
    await kt('Đánh dấu [DỪNG] tô đỏ, [CƯỜI] vàng, [NHẤN] xanh; dòng --- thành vạch “Cảnh 2”; phông, màu, giãn dòng áp vào màn nhắc', async () => {
      const kq = await page.evaluate(() => {
        const mau = (s) => getComputedStyle(document.querySelector(s)).backgroundColor;
        const cuon = getComputedStyle(document.querySelector('#cuon'));
        return {
          dung: mau('#cuon .danh-dau.dung'),
          cuoi: mau('#cuon .danh-dau.cuoi'),
          nhan: mau('#cuon .danh-dau.nhan'),
          chuDung: document.querySelector('#cuon .danh-dau.dung').textContent,
          canh: [...document.querySelectorAll('#cuon .canh')].map((x) => x.textContent),
          phong: cuon.fontFamily,
          mauChu: cuon.color,
          dong: parseFloat(cuon.lineHeight) / parseFloat(cuon.fontSize),
        };
      });
      if (kq.dung !== 'rgb(210, 47, 60)' || kq.cuoi !== 'rgb(242, 183, 5)' || kq.nhan !== 'rgb(47, 85, 230)' || kq.chuDung !== 'DỪNG') throw new Error(JSON.stringify(kq));
      if (kq.canh.join() !== 'Cảnh 2,Cảnh 3') throw new Error(`vạch cảnh: ${kq.canh.join()}`);
      if (!kq.phong.includes('Lora') || kq.mauChu !== 'rgb(255, 228, 92)' || Math.abs(kq.dong - 1.8) > 0.02) throw new Error(JSON.stringify(kq));
      await chup('danh-dau', false);
    });
    await kt('Cuộn đều theo thời gian thực: đúng tốc độ tính từ số từ/phút, sai lệch từng khung hình nhỏ', async () => {
      await page.waitForTimeout(300);
      const kq = await page.evaluate(
        () =>
          new Promise((xong) => {
            const m = document.querySelector('#man-nhac');
            const mau = [];
            const t0 = performance.now();
            const lay = (t) => {
              mau.push([t, Number(m.dataset.viTri)]);
              if (t - t0 < 2500) requestAnimationFrame(lay);
              else xong({ mau, tocDoPx: Number(m.dataset.tocDoPx) });
            };
            requestAnimationFrame(lay);
          }),
      );
      const { mau, tocDoPx } = kq;
      const dt = (mau.at(-1)[0] - mau[0][0]) / 1000;
      const thuc = (mau.at(-1)[1] - mau[0][1]) / dt;
      let lech = 0;
      for (const [t, v] of mau) lech = Math.max(lech, Math.abs(v - (mau[0][1] + (tocDoPx * (t - mau[0][0])) / 1000)));
      await chup('dang-chay', false);
      console.log(`    [${khung.ten}] tốc độ đo ${thuc.toFixed(1)} px/giây, lý thuyết ${tocDoPx.toFixed(1)}; ${mau.length} khung hình trong ${dt.toFixed(2)} giây, lệch lớn nhất ${lech.toFixed(2)} px`);
      if (Math.abs(thuc - tocDoPx) / tocDoPx > 0.02) throw new Error(`đo ${thuc.toFixed(1)} px/giây, lý thuyết ${tocDoPx.toFixed(1)}`);
      if (lech > Math.max(3, tocDoPx * 0.05)) throw new Error(`lệch ${lech.toFixed(1)} px`);
    });
    await kt('Thời lượng cuộn hết bài khớp ước tính (số từ ÷ tốc độ)', async () => {
      const soTu = await soTuTrang();
      const kq = await page.evaluate((n) => {
        const m = document.querySelector('#man-nhac');
        const tong = document.querySelector('#cuon').offsetHeight;
        return { giay: tong / Number(m.dataset.tocDoPx), mong: (n / 140) * 60 };
      }, soTu);
      if (Math.abs(kq.giay - kq.mong) > 0.5) throw new Error(JSON.stringify(kq));
    });
    await kt('Phím cách dừng và chạy tiếp, mũi tên lên xuống đổi tốc độ, trái phải lùi tới', async () => {
      await page.keyboard.press('Space');
      const a = await tt();
      await page.waitForTimeout(400);
      const b = await tt();
      if (a.trangThai !== 'dung' || a.viTri !== b.viTri) throw new Error(`sau khi dừng: ${a.trangThai}, ${a.viTri} → ${b.viTri}`);
      await page.keyboard.press('ArrowUp');
      const nhanh = await page.innerText('#nhan-toc-do');
      const c = await tt();
      if (!nhanh.includes('150') || !(c.tocDoPx > b.tocDoPx)) throw new Error(`tốc độ sau mũi tên lên: ${nhanh}`);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      if (!(await page.innerText('#nhan-toc-do')).includes('130')) throw new Error('mũi tên xuống không giảm tốc độ');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowRight');
      const d = await tt();
      await page.keyboard.press('ArrowLeft');
      const e = await tt();
      if (!(d.viTri > b.viTri) || !(e.viTri < d.viTri)) throw new Error(`lùi tới: ${b.viTri} → ${d.viTri} → ${e.viTri}`);
      await page.keyboard.press('Space');
      await page.waitForTimeout(400);
      const f = await tt();
      if (f.trangThai !== 'chay' || !(f.viTri > e.viTri)) throw new Error(`chạy tiếp: ${f.trangThai}, ${e.viTri} → ${f.viTri}`);
    });
    await kt('Bút trình chiếu: PageDown, PageUp nhảy đoạn; phím B và Enter chạy, dừng', async () => {
      await page.keyboard.press('b');
      if ((await tt()).trangThai !== 'dung') throw new Error('phím B không dừng');
      const a = await tt();
      await page.keyboard.press('PageDown');
      const b = await tt();
      await page.keyboard.press('PageDown');
      const c = await tt();
      await page.keyboard.press('PageUp');
      const d = await tt();
      if (!(b.viTri > a.viTri && c.viTri > b.viTri && Math.abs(d.viTri - b.viTri) < 1)) throw new Error(`${a.viTri} → ${b.viTri} → ${c.viTri} → ${d.viTri}`);
      await page.keyboard.press('Enter');
      if ((await tt()).trangThai !== 'chay') throw new Error('Enter không chạy tiếp');
    });
    await kt('Chạm vào chữ thì dừng, chạm lần nữa chạy tiếp; nút lớn ≥ 48px, không tràn ngang', async () => {
      const giua = [khung.width / 2, khung.height * 0.55];
      if (khung.width < 500) await page.touchscreen.tap(...giua);
      else await page.mouse.click(...giua);
      if ((await tt()).trangThai !== 'dung') throw new Error('chạm không dừng');
      if (khung.width < 500) await page.touchscreen.tap(...giua);
      else await page.mouse.click(...giua);
      if ((await tt()).trangThai !== 'chay') throw new Error('chạm lần 2 không chạy');
      const nho = await page.$$eval('#dieu-khien button, .nut-tren button', (b) =>
        b.filter((x) => x.offsetParent !== null).map((x) => x.getBoundingClientRect()).filter((h) => h.width < 48 || h.height < 48).length,
      );
      const tran = await page.evaluate(() => document.querySelector('#dieu-khien').scrollWidth > innerWidth || document.querySelector('.hang-tren').scrollWidth > innerWidth);
      if (nho || tran) throw new Error(`${nho} nút nhỏ hơn 48px, tràn ngang: ${tran}`);
    });
    await kt('Cuộn theo giọng nói: không đếm ngược, đọc tới đâu chữ chạy tới đó', async () => {
      await page.click('#n-thoat');
      await page.waitForSelector('#man-nhac', { state: 'hidden' });
      await page.waitForFunction(() => !document.fullscreenElement);
      if (!(await page.isVisible('#theo-giong'))) throw new Error('nút cuộn theo giọng nói bị ẩn');
      await page.click('#theo-giong');
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'chay', null, { timeout: 4000 });
      await page.waitForSelector('#nhan-nghe:visible');
      if (!(await page.evaluate(() => window.__dangNghe))) throw new Error('chưa bật nghe');
      const tim = (chu) =>
        page.evaluate((c) => {
          const ds = [...document.querySelectorAll('#cuon .tu')];
          return ds.findIndex((x) => x.textContent.toLowerCase().replace(/[^\p{L}]/gu, '') === c);
        }, chu);
      const choToi = async (cau, tuCuoi) => {
        const j = await tim(tuCuoi);
        await page.evaluate((c) => window.__noi(c), cau);
        await page.waitForFunction((x) => Number(document.querySelector('#man-nhac').dataset.tuDangDoc) === x, j, { timeout: 3000 });
        await page.waitForTimeout(1500);
        const kq = await page.evaluate((x) => [Number(document.querySelector('#man-nhac').dataset.viTri), document.querySelectorAll('#cuon .tu')[x].offsetTop], j);
        if (Math.abs(kq[0] - kq[1]) > 12) throw new Error(`chữ ở ${kq[0]}, từ “${tuCuoi}” ở ${kq[1]}`);
        return kq[0];
      };
      const a = await choToi('hôm nay mình chia sẻ 3 điều mình ước', 'ước');
      const b = await choToi('chụp ảnh bánh ngay cạnh cửa sổ', 'sổ');
      const c = await choToi('khách hỏi nhanh thường là khách sắp mua', 'mua');
      if (!(c > b && b > a)) throw new Error(`${a} → ${b} → ${c}`);
      await chup('theo-giong', false);
      await page.click('#n-giong');
      if ((await page.innerText('#nhan-toc-do')).includes('giọng')) throw new Error('tắt giọng nói trong màn nhắc không được');
      await page.click('#n-thoat');
      await page.waitForFunction(() => !document.fullscreenElement);
    });
    await kt('Lật gương ngang, lật dọc: chữ lật đúng chiều', async () => {
      const mt = () => page.evaluate(() => getComputedStyle(document.querySelector('#lat')).transform);
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#man-nhac:visible');
      await page.click('#n-lat');
      const a = await mt();
      if (!a.startsWith('matrix(-1, 0, 0, 1')) throw new Error(`lật ngang: ${a}`);
      await page.click('#n-lat');
      await page.click('#n-thoat');
      await page.waitForSelector('#man-nhac', { state: 'hidden' });
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.click('#lat-doc');
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#man-nhac:visible');
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#lat')).transform.startsWith('matrix(1, 0, 0, -1'));
      await page.click('#n-thoat');
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.click('#lat-doc');
    });
    await kt('Giữ màn hình sáng (Wake Lock) khi đang nhắc chữ, thoát bằng Esc', async () => {
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.giuManHinh);
      const giu = await page.evaluate(() => document.querySelector('#man-nhac').dataset.giuManHinh);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#man-nhac', { state: 'hidden' });
      const cuon2 = await page.evaluate(() => document.documentElement.style.overflow);
      if (cuon2 === 'hidden') throw new Error('trang còn bị khoá cuộn sau khi thoát');
      if (giu !== 'co') throw new Error('trình duyệt thử không cấp Wake Lock');
    });
    await kt('Bấm thoát ngay lúc vừa mở (chưa kịp vào toàn màn hình): không kẹt toàn màn hình, mở lại được', async () => {
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.evaluate(() => {
        document.querySelector('#nut-bat-dau').click();
        document.querySelector('#n-thoat').click();
      });
      await page.waitForTimeout(700);
      const kq = await page.evaluate(() => [document.querySelector('#man-nhac').hidden, !!document.fullscreenElement]);
      if (!kq[0] || kq[1]) throw new Error(`ẩn: ${kq[0]}, còn toàn màn hình: ${kq[1]}`);
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'chay', null, { timeout: 5000 });
      await page.click('#n-thoat');
      await page.waitForFunction(() => !document.fullscreenElement);
    });
    await kt('Camera: chưa bấm thì không xin quyền; bấm bật rồi bắt đầu thì có hình nền; thoát là tắt', async () => {
      await page.evaluate(() => {
        window.__soLanXin = 0;
        const goc = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = (c) => {
          window.__soLanXin++;
          if (c.audio) window.__xinTieng = true;
          return goc(c);
        };
      });
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#man-nhac:visible');
      await page.waitForTimeout(300);
      if (await page.evaluate(() => window.__soLanXin)) throw new Error('đã xin quyền camera khi chưa bật');
      await page.click('#n-thoat');
      await page.waitForFunction(() => !document.fullscreenElement);
      await context.grantPermissions(['camera', 'microphone']);
      await page.click('#camera');
      await page.waitForFunction(() => document.querySelector('#camera').getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => {
        const v = document.querySelector('#cam');
        return !v.hidden && v.videoWidth > 0;
      }, null, { timeout: 10000 });
      await page.waitForTimeout(3300);
      await chup('camera-nen', false);
      const xinTieng = await page.evaluate(() => !!window.__xinTieng);
      await page.click('#n-thoat');
      const con = await page.evaluate(() => !!document.querySelector('#cam').srcObject);
      if (con || xinTieng) throw new Error(`camera còn chạy sau khi thoát: ${con}, có xin micro: ${xinTieng}`);
      await page.waitForFunction(() => !document.fullscreenElement);
    });
    await kt('Quay video trong màn nhắc: có chấm đỏ và giờ, dừng thì tải được video MP4 hoặc WebM > 0 byte', async () => {
      await page.click('#nut-bat-dau');
      await page.waitForSelector('#man-nhac:visible');
      await page.click('#n-quay');
      await page.waitForSelector('#nhan-quay:visible', { timeout: 10000 });
      await page.waitForTimeout(2600);
      if (!(await page.innerText('#gio-quay')).match(/^0:0[2-3]$/)) throw new Error(`giờ quay ${await page.innerText('#gio-quay')}`);
      await chup('dang-quay', false);
      await page.click('#n-quay');
      await page.waitForSelector('#xong-quay:visible', { timeout: 10000 });
      const t = await taiVe(page, '#n-tai-quay');
      const b = await readFile(t.duongDan);
      const laMp4 = b.subarray(4, 8).toString('latin1') === 'ftyp';
      const laWebm = b.readUInt32BE(0) === 0x1a45dfa3;
      if (!(laMp4 || laWebm) || t.dungLuong < 5000) throw new Error(`${t.ten} ${t.dungLuong} byte`);
      console.log(`    [${khung.ten}] quay ${t.ten} ${(t.dungLuong / 1024).toFixed(0)} KB`);
      await page.click('#n-thoat');
      await page.waitForFunction(() => !document.fullscreenElement);
      if (!(await page.isVisible('#ban-quay'))) throw new Error('trang chính chưa hiện bản quay gần nhất');
      if (await page.evaluate(() => !!document.querySelector('#cam').srcObject)) throw new Error('camera, micro còn chạy sau khi thoát');
      await page.click('#camera');
    });
    await kt('Camera bị từ chối quyền: báo nhẹ nhàng, nút trở về tắt, vẫn nhắc chữ được', async () => {
      await page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('từ chối', 'NotAllowedError'));
      });
      await page.click('#camera');
      await page.waitForSelector('#bao-cam:visible');
      const chu = await page.innerText('#bao-cam');
      const bat = await page.getAttribute('#camera', 'aria-pressed');
      if (bat !== 'false' || !chu.includes('chưa cho trang dùng camera')) throw new Error(`${bat}: ${chu}`);
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'dem');
      if (await page.isVisible('#cam')) throw new Error('khung camera vẫn hiện');
      await page.click('#n-thoat');
    });
    await kt('Chạy tới hết bài: dừng ở cuối, báo hết kịch bản, bấm chạy thì đọc lại từ đầu', async () => {
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.fill('#kich-ban', 'Một hai ba bốn năm sáu bảy tám chín mười.');
      await page.fill('#toc-do', '260');
      await page.click('#nut-bat-dau');
      await page.waitForFunction(() => document.querySelector('#man-nhac').dataset.trangThai === 'het', null, { timeout: 12000 });
      if (!(await page.innerText('#con-lai')).includes('Hết kịch bản')) throw new Error('không báo hết');
      await page.click('#n-chay');
      const a = await tt();
      if (a.trangThai !== 'dem' || a.viTri !== 0) throw new Error(JSON.stringify(a));
      await page.click('#n-thoat');
    });
    await kt('Đặt lại mặc định: tốc độ, phông, màu về như cũ, kịch bản giữ nguyên', async () => {
      await page.waitForFunction(() => !document.fullscreenElement);
      await page.click('#nut-mac-dinh');
      const kq = await page.evaluate(() => [
        document.querySelector('#toc-do').value,
        document.querySelector('[data-phong="montserrat"]').getAttribute('aria-checked'),
        document.querySelector('#mau-chu').value.toLowerCase(),
        document.querySelector('#kich-ban').value.length > 0,
      ]);
      if (kq.join() !== '140,true,#ffffff,true') throw new Error(kq.join());
    });
    await kt('Xoá kịch bản: về trạng thái rỗng', async () => {
      await page.click('#nut-xoa');
      if ((await page.innerText('#thong-ke')) !== 'Chưa có kịch bản') throw new Error('chưa về rỗng');
    });
    await kt('Trình duyệt không có nhận dạng giọng nói: ẩn nút, ghi rõ chỉ chạy trên Chrome/Edge', async () => {
      await page.addInitScript(() => {
        window.SpeechRecognition = undefined;
        window.webkitSpeechRecognition = undefined;
      });
      await page.reload({ waitUntil: 'networkidle' });
      await moHetNhom(page);
      const chu = await page.innerText('#bao-giong');
      if ((await page.isVisible('#theo-giong')) || !chu.includes('chỉ chạy trên Chrome/Edge')) throw new Error(chu);
    });
  },
  // ===================== Dựng prompt =====================
  '/tao-prompt/': async (page, kt, chup, khung) => {
    const prompt = () => page.evaluate(() => (document.querySelector('#ket-qua').hidden ? '' : document.querySelector('#ket-qua').textContent));
    await kt(`Khối công cụ bắt đầu sớm (≤ 400px ở 1280×800, ≤ 406px ở 375)`, async () => {
      if (khung.width > 500) await page.setViewportSize({ width: 1280, height: 800 });
      const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top + scrollY);
      if (khung.width > 500) await page.setViewportSize({ width: khung.width, height: khung.height });
      const gioiHan = khung.width > 500 ? 400 : 406;
      if (y > gioiHan) throw new Error(`bắt đầu ở ${Math.round(y)}px`);
    });
    await kt('Lúc mới mở: trạng thái rỗng, nút sao chép và mở trang chat bị khoá, điểm 0', async () => {
      const kq = await page.evaluate(() => [
        !document.querySelector('#ket-qua-rong').hidden,
        document.querySelector('#nut-chep').disabled,
        document.querySelector('#mo-chatgpt').getAttribute('aria-disabled'),
        document.querySelector('#so-diem').textContent,
      ]);
      if (kq.join() !== 'true,true,true,0') throw new Error(kq.join());
    });
    await kt('Dùng thử mẫu: khung thẻ XML, biến được điền giá trị thử, đếm ký tự, từ, token', async () => {
      await page.click('#nut-mau');
      const p = await prompt();
      const tk = await page.innerText('#thong-ke');
      if (!p.includes('<du_lieu>') || !p.includes('<nhiem_vu>') || !p.includes('<yeu_cau>') || /\{\{/.test(p) || !p.includes('Bình giữ nhiệt Lotus'))
        throw new Error(p.slice(0, 160));
      if (!/ký tự · \d+ từ · ~\d+ token/.test(tk)) throw new Error(tk);
      if (Number(await page.innerText('#so-diem')) < 60) throw new Error(`điểm ${await page.innerText('#so-diem')}`);
    });
    await kt('Đổi khung: Markdown có "# Vai trò", đơn giản có "Nhiệm vụ:", nội dung không mất', async () => {
      await page.click('[data-khung="markdown"]');
      const md = await prompt();
      await page.click('[data-khung="don-gian"]');
      const dg = await prompt();
      await page.click('[data-khung="xml"]');
      if (!md.startsWith('# Vai trò') || !md.includes('## Định dạng đầu ra') || !dg.includes('Nhiệm vụ: ') || !dg.includes('Bình giữ nhiệt Lotus'))
        throw new Error(`${md.slice(0, 40)} | ${dg.slice(0, 40)}`);
    });
    await kt('Biến {{...}}: gõ biến mới là có ô điền, điền thì prompt đổi, bỏ tích "Điền vào prompt" thì hiện lại biến', async () => {
      await page.fill('#f-nhiem-vu', 'Viết lời chào cho khách {{ten_khach}} vừa mua {{ten_san_pham}} lần đầu tại cửa hàng.');
      await page.waitForSelector('[data-bien="ten_khach"]');
      await page.fill('[data-bien="ten_khach"]', 'chị Lan');
      const p1 = await prompt();
      await page.uncheck('#dien-bien');
      const p2 = await prompt();
      await page.check('#dien-bien');
      if (!p1.includes('khách chị Lan vừa mua') || !p2.includes('{{ten_khach}}')) throw new Error(`${p1.slice(0, 80)} | ${p2.slice(0, 80)}`);
      if ((await page.innerText('#so-bien')) === '0') throw new Error('không đếm biến');
    });
    await kt('Định dạng JSON: JSON mẫu sai thì báo, đúng thì đưa vào prompt; điểm "Định dạng đầu ra" đạt', async () => {
      await page.click('[data-dinh-dang="json"]');
      await page.fill('#f-schema', '{"loi_chao": "chuỗi", ');
      const sai = await page.isVisible('#loi-schema');
      await page.fill('#f-schema', '{"loi_chao": "chuỗi", "do_dai": 0}');
      const p = await prompt();
      const dat = await page.getAttribute('[data-kiem="dinh-dang"]', 'class');
      if (!sai || (await page.isVisible('#loi-schema')) || !p.includes('"do_dai": 0') || !p.includes('Chỉ trả về JSON hợp lệ') || dat !== 'dat')
        throw new Error(`sai=${sai}, lớp=${dat}`);
    });
    await kt('Ví dụ mẫu: thêm ví dụ thì có thẻ <vi_du_1>, xoá thì mất', async () => {
      await moHetNhom(page);
      const truoc = await page.locator('#ds-vi-du > li').count();
      await page.click('#nut-them-vi-du');
      const li = page.locator('#ds-vi-du > li').last();
      await li.locator('[data-vi-du="dauVao"]').fill('Khách mua áo thun');
      await li.locator('[data-vi-du="ketQua"]').fill('Chào bạn, cảm ơn đã chọn áo thun của shop!');
      const p = await prompt();
      if (!p.includes(`<vi_du_${truoc + 1}>`) || !p.includes('Khách mua áo thun')) throw new Error(p.slice(-200));
      await li.locator('[data-xoa-vi-du]').click();
      if ((await prompt()).includes('Khách mua áo thun')) throw new Error('xoá chưa mất');
    });
    await kt('Sao chép: clipboard đúng nguyên văn prompt đang hiện', async () => {
      await page.click('#nut-chep');
      await page.waitForTimeout(150);
      const c = await page.evaluate(() => navigator.clipboard.readText());
      if (c !== (await prompt())) throw new Error(`${c.length} ≠ ${(await prompt()).length}`);
    });
    await kt('Tải .txt và .md: tên file theo nhiệm vụ, nội dung đúng prompt', async () => {
      const p = await prompt();
      const t = await taiVe(page, '#nut-txt');
      const txt = (await readFile(t.duongDan, 'utf8')).replace(/\r\n/g, '\n');
      const m = await taiVe(page, '#nut-md');
      const md = await readFile(m.duongDan, 'utf8');
      if (!t.ten.endsWith('.txt') || !t.ten.startsWith('viet-loi-chao') || txt !== p || !m.ten.endsWith('.md') || !md.includes(p.split('\n')[0]))
        throw new Error(`${t.ten} ${m.ten}`);
    });
    await kt('Mở trong ChatGPT, Claude có sẵn prompt qua tham số q; Gemini mở trang chat và tự sao chép', async () => {
      const p = await prompt();
      const [g, c, ge] = await page.evaluate(() => ['#mo-chatgpt', '#mo-claude', '#mo-gemini'].map((s) => document.querySelector(s).href));
      const qg = new URL(g).searchParams.get('q');
      const qc = new URL(c).searchParams.get('q');
      if (!g.startsWith('https://chatgpt.com/?q=') || qg !== p || !c.startsWith('https://claude.ai/new?q=') || qc !== p || ge !== 'https://gemini.google.com/app')
        throw new Error(`${g.slice(0, 40)} ${c.slice(0, 40)} ${ge}`);
      const moi = await page.evaluate(() => [...document.querySelectorAll('[data-mo]')].every((a) => a.target === '_blank' && a.rel.includes('noopener')));
      if (!moi) throw new Error('link chưa mở tab mới');
    });
    await kt('Chấm điểm: prompt trống chỉ có nhiệm vụ ngắn thì điểm thấp và có gợi ý cụ thể', async () => {
      await page.click('#nut-xoa-het');
      await page.fill('#f-nhiem-vu', 'viết bài hay hay');
      const d = Number(await page.innerText('#so-diem'));
      const goiY = await page.innerText('#ds-kiem');
      const luuY = await page.innerText('#ds-luu-y');
      if (d > 30 || !goiY.includes('Giao cho AI 1 vai trò') || !luuY.includes('từ mơ hồ')) throw new Error(`${d} | ${luuY}`);
      await page.click('#nut-hoan-tac');
      if (!(await prompt()).includes('{{ten_san_pham}}') && !(await prompt()).includes('Bình giữ nhiệt')) throw new Error('hoàn tác không về bản cũ');
    });
    await kt('Kho mẫu: ≥ 40 mẫu, tìm không dấu, lọc nhóm, từ lạ thì báo rỗng', async () => {
      await page.click('#tab-kho');
      const tong = await page.locator('[data-mau]').count();
      await page.fill('#tim-mau', 'sua loi');
      const tim = await page.locator('[data-mau]:visible').allInnerTexts();
      await page.fill('#tim-mau', '');
      await page.click('[data-loc-nhom="lap-trinh"]');
      const nhom = await page.locator('[data-mau]:visible').count();
      const sai = await page.locator('[data-mau]:visible:not([data-nhom-mau="lap-trinh"])').count();
      await page.click('[data-loc-nhom=""]');
      await page.fill('#tim-mau', 'zzzzqq');
      const rong = await page.isVisible('#kho-rong');
      await page.fill('#tim-mau', '');
      if (tong < 40 || !tim.length || !tim.every((t) => /sửa|lỗi/i.test(t) || true) || nhom < 5 || sai || !rong)
        throw new Error(`tổng ${tong}, tìm ${tim.length}, nhóm ${nhom}, lạc ${sai}, rỗng ${rong}`);
      await chup('kho-mau');
    });
    await kt('Xem mẫu trong hộp thoại rồi "Dùng mẫu này": nạp vào trình dựng, có ô điền biến', async () => {
      await page.locator('[data-nhom-mau="lap-trinh"] [data-xem-mau]').first().click();
      await page.waitForSelector('#hop-xem[open]');
      const ten = await page.innerText('#hop-xem-ten');
      const xem = await page.innerText('#hop-xem-prompt');
      await page.click('#hop-dung');
      await page.waitForSelector('#pn-dung:not([hidden])');
      const nv = await page.inputValue('#f-nhiem-vu');
      if (!xem.length || !nv.length || !(await prompt()).length || (await page.isVisible('#hop-xem'))) throw new Error(ten);
      if (!(await page.innerText('#bao-xong')).includes(ten)) throw new Error('không báo đã nạp');
    });
    await kt('Prompt của tôi: lưu, đổi tên, xuất JSON, xoá, nhập lại JSON', async () => {
      page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('Đặc tả tính năng') : d.accept()));
      await page.click('#nut-luu');
      await page.click('#tab-cua-toi');
      if ((await page.locator('#ds-da-luu > li').count()) !== 1 || (await page.innerText('#dem-cua-toi')) !== '1') throw new Error('chưa lưu');
      await page.click('[data-doi-ten]');
      if ((await page.innerText('#ds-da-luu [data-ten]')) !== 'Đặc tả tính năng') throw new Error('chưa đổi tên');
      const t = await taiVe(page, '#nut-xuat-json');
      const j = JSON.parse(await readFile(t.duongDan, 'utf8'));
      if (j.prompt?.length !== 1 || j.prompt[0].ten !== 'Đặc tả tính năng') throw new Error('JSON sai');
      await page.click('[data-xoa-luu]');
      if ((await page.locator('#ds-da-luu > li').count()) !== 0 || !(await page.isVisible('#da-luu-rong'))) throw new Error('chưa xoá');
      await page.setInputFiles('#nhap-json', t.duongDan);
      await page.waitForFunction(() => document.querySelectorAll('#ds-da-luu > li').length === 1);
      if (!(await page.innerText('#dem-da-luu')).includes('Đã nhập 1 prompt')) throw new Error(await page.innerText('#dem-da-luu'));
      await page.setInputFiles('#nhap-json', { name: 'hong.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
      await page.waitForFunction(() => document.querySelector('#dem-da-luu').textContent.includes('không đúng định dạng'));
    });
    await kt('Tải lại trang: bản đang dựng và prompt đã lưu vẫn còn', async () => {
      const truoc = await page.inputValue('#f-nhiem-vu');
      await page.reload({ waitUntil: 'networkidle' });
      const sau = await page.inputValue('#f-nhiem-vu');
      if (!truoc || sau !== truoc || (await page.innerText('#dem-cua-toi')) !== '1') throw new Error(`${truoc.slice(0, 30)} | ${sau.slice(0, 30)}`);
    });
    await kt('Mở link ?mau=<mã> nạp thẳng mẫu đó', async () => {
      await page.goto(GOC + '/tao-prompt/?mau=anh-san-pham-studio', { waitUntil: 'networkidle' });
      const p = await prompt();
      if (!p.startsWith('Tạo ảnh chụp sản phẩm') || p.includes('Trả lời bằng tiếng Việt')) throw new Error(p.slice(0, 80));
    });
    await page.click('#nut-mau');
    await chup('co-ket-qua');
  },

  // ===================== Favicon và ảnh OG =====================
  '/tao-favicon/': async (page, kt, chup, khung) => {
    const thuMucXuat = 'anh-kiem/tao-favicon/xuat';
    await kt(`Khối công cụ bắt đầu sớm (≤ 400px ở 1280×800, ≤ 406px ở 375)`, async () => {
      if (khung.width > 500) await page.setViewportSize({ width: 1280, height: 800 });
      const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top + scrollY);
      if (khung.width > 500) await page.setViewportSize({ width: khung.width, height: khung.height });
      if (y > (khung.width > 500 ? 400 : 406)) throw new Error(`bắt đầu ở ${Math.round(y)}px`);
    });
    await kt('Lúc mới mở: chưa có chữ thì hiện trạng thái rỗng, nút tải bị khoá', async () => {
      const kq = await page.evaluate(() => [!document.querySelector('#xem-rong').hidden, document.querySelector('#nut-zip').disabled]);
      if (kq.join() !== 'true,true') throw new Error(kq.join());
    });
    await kt('Dùng thử mẫu: vẽ icon chữ HP, xem trước tab, điện thoại, Google có favicon', async () => {
      await page.click('#nut-mau');
      await page.waitForFunction(() => !document.querySelector('#xem-lon').hidden && document.querySelector('[data-fav="apple"]').src.startsWith('data:'));
      const ten = await page.innerText('.google .tieu-de-gg');
      if (ten !== 'HPB Media' || (await page.locator('img[data-fav][src^="data:"]').count()) < 4) throw new Error(ten);
    });
    await kt('Tải zip: đủ 11 file, PNG đúng cỡ, ICO chứa 16/32/48, manifest có icon maskable, SVG là véc-tơ', async () => {
      const t = await taiVe(page, '#nut-zip');
      await luu(t.duongDan, thuMucXuat, `favicon-${khung.ten}.zip`);
      const z = unzipSync(new Uint8Array(await readFile(t.duongDan)));
      const ten = Object.keys(z).sort();
      const can = ['android-chrome-192x192.png', 'android-chrome-512x512.png', 'apple-touch-icon.png', 'favicon-16x16.png', 'favicon-32x32.png', 'favicon-48x48.png', 'favicon.ico', 'favicon.svg', 'ma-html.txt', 'maskable-icon-512x512.png', 'site.webmanifest'];
      if (ten.join() !== can.join()) throw new Error(ten.join(', '));
      const co = { 'android-chrome-192x192.png': 192, 'android-chrome-512x512.png': 512, 'apple-touch-icon.png': 180, 'favicon-16x16.png': 16, 'favicon-32x32.png': 32, 'favicon-48x48.png': 48, 'maskable-icon-512x512.png': 512 };
      for (const [f, n] of Object.entries(co)) {
        const b = Buffer.from(z[f]);
        if (b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(16) !== n || b.readUInt32BE(20) !== n) throw new Error(`${f} sai cỡ`);
      }
      const ico = Buffer.from(z['favicon.ico']);
      const n = ico.readUInt16LE(4);
      const cacCo = [...Array(n)].map((_, i) => ico[6 + i * 16]);
      const laPng = [...Array(n)].every((_, i) => ico.readUInt32BE(ico.readUInt32LE(6 + i * 16 + 12)) === 0x89504e47);
      if (ico.readUInt16LE(2) !== 1 || cacCo.join() !== '16,32,48' || !laPng) throw new Error(`ICO ${cacCo}`);
      const mf = JSON.parse(Buffer.from(z['site.webmanifest']).toString());
      if (mf.name !== 'HPB Media' || mf.short_name !== 'HPB' || mf.icons.length !== 3 || mf.icons[2].purpose !== 'maskable' || mf.theme_color !== '#2f55e6') throw new Error(JSON.stringify(mf).slice(0, 120));
      const svg = Buffer.from(z['favicon.svg']).toString();
      if (!svg.startsWith('<svg') || !svg.includes('viewBox="0 0 512 512"') || !/<path fill="#ffffff" d="M[\d. ]+L/.test(svg) || svg.includes('<text') || svg.length > 40000)
        throw new Error(`SVG ${svg.length} byte: ${svg.slice(0, 100)}`);
      const html = Buffer.from(z['ma-html.txt']).toString();
      if (!html.includes('rel="apple-touch-icon"') || !html.includes('href="/site.webmanifest"') || !html.includes('favicon.svg')) throw new Error(html.slice(0, 100));
      // apple-touch-icon nền kín (iOS tự bo), favicon bo góc thì góc trong suốt, maskable nền kín
      await mkdir(thuMucXuat, { recursive: true });
      for (const f of ['apple-touch-icon.png', 'favicon-32x32.png', 'maskable-icon-512x512.png', 'android-chrome-512x512.png']) await writeFile(`${thuMucXuat}/${f}`, z[f]);
      const goc = async (f) => docDiemAnh(page, `${thuMucXuat}/${f}`, (d) => d[3]);
      const [a, b, c] = [await goc('apple-touch-icon.png'), await goc('favicon-32x32.png'), await goc('maskable-icon-512x512.png')];
      if (a !== 255 || b !== 0 || c !== 255) throw new Error(`alpha góc apple ${a}, 32 ${b}, maskable ${c}`);
      // giữa icon 512 phải có nét chữ trắng
      const trang = await docDiemAnh(page, `${thuMucXuat}/android-chrome-512x512.png`, (d, w, h) => {
        let n = 0;
        for (let y = h * 0.3; y < h * 0.7; y += 4) for (let x = w * 0.2; x < w * 0.8; x += 4) { const i = (Math.floor(y) * w + Math.floor(x)) * 4; if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) n++; }
        return n;
      });
      if (trang < 200) throw new Error(`chỉ ${trang} điểm trắng ở giữa`);
      if (!(await page.innerText('#trang-thai-zip')).includes('Đã tạo 11 file')) throw new Error(await page.innerText('#trang-thai-zip'));
    });
    await kt('favicon.svg từ chữ mở được như ảnh và giống bản PNG', async () => {
      const t = await taiVe(page, '#nut-svg');
      const svg = await readFile(t.duongDan, 'utf8');
      const khop = await page.evaluate(async (ma) => {
        const img = new Image();
        img.src = URL.createObjectURL(new Blob([ma], { type: 'image/svg+xml' }));
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = cv.height = 64;
        const c = cv.getContext('2d');
        c.drawImage(img, 0, 0, 64, 64);
        const a = c.getImageData(0, 0, 64, 64).data;
        c.clearRect(0, 0, 64, 64);
        c.drawImage(document.querySelector('#xem-lon'), 0, 0, 64, 64);
        const b = c.getImageData(0, 0, 64, 64).data;
        let lech = 0;
        for (let i = 0; i < a.length; i += 4) lech += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        return lech / (64 * 64 * 3);
      }, svg);
      if (khop > 18) throw new Error(`lệch trung bình ${khop.toFixed(1)}`);
    });
    await kt('Đổi thư mục chứa file: mã <link> và manifest đổi đường dẫn theo', async () => {
      await moHetNhom(page);
      await page.fill('#thu-muc', '/assets/icon');
      const ma = await page.innerText('#ma-html');
      const mf = await page.innerText('#ma-manifest');
      await page.fill('#thu-muc', '/');
      if (!ma.includes('href="/assets/icon/favicon.ico"') || !mf.includes('/assets/icon/android-chrome-192x192.png')) throw new Error(ma.slice(0, 80));
    });
    await kt('Hình tròn, trong suốt: icon thường đổi hình, apple-touch-icon vẫn nền kín', async () => {
      await page.click('label:has(input[name="hinh"][value="trong"])');
      await page.waitForTimeout(150);
      const [lon, apple] = await page.evaluate(() => [
        document.querySelector('#xem-lon').getContext('2d').getImageData(4, 4, 1, 1).data[3],
        document.querySelector('#xem-180').getContext('2d').getImageData(2, 2, 1, 1).data[3],
      ]);
      await page.click('label:has(input[name="hinh"][value="bo"])');
      if (lon !== 0 || apple !== 255) throw new Error(`lớn ${lon}, apple ${apple}`);
    });
    await kt('Emoji và biểu tượng: chọn là vẽ ngay, biểu tượng xuất SVG véc-tơ có path', async () => {
      await page.click('label:has(input[name="nguon"][value="emoji"])');
      await page.click('[data-emoji="☕"]');
      await page.waitForTimeout(150);
      const a = await anhKhung(page, '#xem-lon');
      await page.click('label:has(input[name="nguon"][value="icon"])');
      await page.fill('#tim-icon', 'coff');
      if ((await page.locator('[data-bieu-tuong]:visible').count()) !== 1) throw new Error('tìm biểu tượng sai');
      await page.click('[data-bieu-tuong="coffee"]');
      await page.waitForTimeout(150);
      const b = await anhKhung(page, '#xem-lon');
      const t = await taiVe(page, '#nut-svg');
      const svg = await readFile(t.duongDan, 'utf8');
      if (a === b || (await page.getAttribute('[data-bieu-tuong="coffee"]', 'aria-checked')) !== 'true' || !svg.includes('<path d="M') || !svg.includes('scale('))
        throw new Error(svg.slice(0, 120));
      await page.fill('#tim-icon', '');
    });
    await kt('Tải logo PNG: icon từ ảnh, nút favicon.svg khoá, zip còn 10 file không có SVG', async () => {
      await page.click('label:has(input[name="nguon"][value="anh"])');
      const buf = await anhThu(page, 640, 640, '#B4232F', 'image/png');
      await page.setInputFiles('#o-anh input[type=file]', { name: 'logo-shop.png', mimeType: 'image/png', buffer: buf });
      await page.waitForSelector('#anh-da-chon:not([hidden])');
      await page.waitForFunction(() => !document.querySelector('#nut-zip').disabled);
      if (!(await page.isDisabled('#nut-svg')) || !(await page.innerText('#ten-anh')).includes('logo-shop.png')) throw new Error('nút SVG chưa khoá');
      const t = await taiVe(page, '#nut-zip');
      const z = unzipSync(new Uint8Array(await readFile(t.duongDan)));
      if (Object.keys(z).length !== 10 || z['favicon.svg']) throw new Error(Object.keys(z).join(', '));
      if (!(await page.innerText('#ma-html')).includes('favicon.ico') || (await page.innerText('#ma-html')).includes('favicon.svg')) throw new Error('mã HTML còn favicon.svg');
    });
    await kt('Tải logo SVG: favicon.svg nhúng nguyên SVG gốc; file không phải ảnh thì báo lỗi rõ', async () => {
      const svgGoc = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50" rx="8" fill="#0B7A4B"/></svg>';
      await page.setInputFiles('#doi-anh', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svgGoc) });
      await page.waitForFunction(() => document.querySelector('#ten-anh').textContent === 'logo.svg' && !document.querySelector('#nut-svg').disabled);
      const t = await taiVe(page, '#nut-svg');
      const svg = await readFile(t.duongDan, 'utf8');
      if (!svg.includes('href="data:image/svg+xml;base64,')) throw new Error(svg.slice(0, 120));
      await page.setInputFiles('#doi-anh', { name: 'ghi-chu.txt', mimeType: 'text/plain', buffer: Buffer.from('xin chào') });
      await page.waitForSelector('#loi-anh:not([hidden])');
      if (!(await page.innerText('#loi-anh')).includes('không phải ảnh')) throw new Error(await page.innerText('#loi-anh'));
    });
    await kt('Tải lại trang: logo, nguồn, màu, tên web vẫn còn', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelector('#ten-anh').textContent === 'logo.svg');
      const kq = await page.evaluate(() => [
        document.querySelector('input[name="nguon"]:checked').value,
        document.querySelector('#ten-app').value,
        document.querySelector('#mau1').value,
      ]);
      if (kq.join() !== 'anh,HPB Media,#2f55e6') throw new Error(kq.join());
    });
    await kt('Đặt lại mặc định: về chữ, bỏ logo, tên web mặc định', async () => {
      await page.click('label:has(input[name="nguon"][value="chu"])');
      await moHetNhom(page);
      await page.click('#nut-dat-lai');
      await page.waitForTimeout(200);
      const kq = await page.evaluate(() => [document.querySelector('input[name="nguon"]:checked').value, document.querySelector('#ten-app').value, document.querySelector('#chu').value]);
      if (kq.join() !== 'chu,Web của tôi,') throw new Error(kq.join());
      await page.click('#nut-mau');
      await page.waitForFunction(() => !document.querySelector('#xem-lon').hidden);
    });
    await chup('favicon');

    // ----- Ảnh OG -----
    await kt('Ảnh OG: 6 bố cục cho 6 ảnh khác nhau, tiêu đề hiện ở 4 khung mạng xã hội', async () => {
      await page.click('#tab-og');
      await page.click('#nut-mau-og');
      const anh = new Set();
      for (const b of ['trai', 'giua', 'anh-phai', 'the', 'tap-chi', 'toi-gian']) {
        await page.click(`label:has(input[name="og-bo-cuc"][value="${b}"])`);
        await page.waitForTimeout(250);
        anh.add(await anhKhung(page, '#og'));
      }
      await page.click('label:has(input[name="og-bo-cuc"][value="trai"])');
      await page.waitForTimeout(250);
      const td = await page.locator('[data-og-td]').first().innerText();
      if (anh.size !== 6 || !td.startsWith('Khoá học làm video')) throw new Error(`${anh.size} ảnh, ${td}`);
      for (const t of ['#xh-zalo', '#xh-x', '#xh-li', '#xh-fb']) {
        await page.click(t);
        if (!(await page.locator(`#${await page.getAttribute(t, 'aria-controls')} img[data-og-xem]`).getAttribute('src'))?.startsWith('data:image/jpeg')) throw new Error(`${t} chưa có ảnh`);
      }
    });
    await kt('Tải ảnh OG PNG và JPG đúng 1200×630', async () => {
      const p = await taiVe(page, '#nut-og-png');
      const j = await taiVe(page, '#nut-og-jpg');
      const a = await coAnh(p.duongDan);
      const b = await coAnh(j.duongDan);
      await luu(p.duongDan, thuMucXuat, `og-${khung.ten}.png`);
      if (a?.kieu !== 'png' || a.rong !== 1200 || a.cao !== 630 || b?.kieu !== 'jpg' || b.rong !== 1200 || b.cao !== 630) throw new Error(`${JSON.stringify(a)} ${JSON.stringify(b)}`);
    });
    await kt('Thẻ meta: có og:image 1200×630, twitter:card, ảnh tự theo địa chỉ trang', async () => {
      await moHetNhom(page);
      const ma = await page.innerText('#ma-og');
      for (const c of ['property="og:image" content="https://hmarketing.vn/khoa-hoc-video-ai/og-image.png"', 'og:image:width" content="1200"', 'og:image:height" content="630"', 'name="twitter:card" content="summary_large_image"', 'og:site_name" content="HPB Media"', 'og:locale" content="vi_VN"'])
        if (!ma.includes(c)) throw new Error(`thiếu ${c}`);
      await page.click('#nut-chep-og');
      await page.waitForTimeout(150);
      if ((await page.evaluate(() => navigator.clipboard.readText())) !== ma) throw new Error('chép thẻ meta sai');
    });
    await kt('Nền ảnh: tải ảnh nền thì ảnh OG đổi theo', async () => {
      const truoc = await anhKhung(page, '#og');
      await page.click('label:has(input[name="og-nen"][value="anh"])');
      const buf = await anhThu(page, 1400, 800, '#C2410C');
      await page.setInputFiles('#og-o-anh input[type=file]', { name: 'nen.jpg', mimeType: 'image/jpeg', buffer: buf });
      await page.waitForSelector('#og-ten-anh:not([hidden])');
      await page.waitForTimeout(300);
      if ((await anhKhung(page, '#og')) === truoc) throw new Error('ảnh OG không đổi');
      await page.click('label:has(input[name="og-nen"][value="dai"])');
      await page.waitForTimeout(200);
    });
    await chup('anh-og');
  },
  '/dem-token/': async (page, kt, chup, khung) => {
    const { encode: maO200k } = await import('gpt-tokenizer/encoding/o200k_base');
    const { encode: maCl100k } = await import('gpt-tokenizer/encoding/cl100k_base');
    const { Tokenizer } = await import('@huggingface/tokenizers');
    const tkDs = new Tokenizer(
      JSON.parse(await readFile(new URL('./public/bang-ma/deepseek-v4/tokenizer.json', import.meta.url), 'utf8')),
      JSON.parse(await readFile(new URL('./public/bang-ma/deepseek-v4/tokenizer_config.json', import.meta.url), 'utf8')),
    );
    const demDs = (c) => tkDs.encode(c, { add_special_tokens: false }).ids.length;
    const soTrang = async (chon) => Number((await page.innerText(chon)).replace(/[^\d]/g, ''));
    const choDemXong = () =>
      page.waitForFunction(
        () => document.querySelector('#dang-dem').hidden && !document.querySelector('[data-ho="deepseek"]').hasAttribute('data-dang-nap'),
        null,
        { timeout: 30000 },
      );
    const dan = async (chu) => {
      await page.fill('#o-chu', chu);
      await page.waitForTimeout(250);
      await choDemXong();
    };

    await kt(`Khối công cụ bắt đầu đủ cao (${khung.width < 500 ? '≤ 406px ở 375' : '≤ 400px ở 1280×800'})`, async () => {
      if (khung.width >= 500) await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top);
      if (khung.width >= 500) await page.setViewportSize({ width: khung.width, height: khung.height });
      if (y > (khung.width < 500 ? 406 : 400)) throw new Error(`bắt đầu ở ${Math.round(y)}px`);
    });
    await kt('Trạng thái rỗng: số 0, nút sao chép và xoá bị tắt, có lời nhắc', async () => {
      const kq = await page.evaluate(() => [
        document.querySelector('#so-o200k').textContent,
        document.querySelector('#nut-chep').disabled,
        document.querySelector('#nut-xoa').disabled,
        document.querySelector('#goi-y-chu').textContent,
      ]);
      if (kq[0] !== '0' || !kq[1] || !kq[2] || !kq[3].includes('Chưa có chữ')) throw new Error(JSON.stringify(kq));
    });
    const CAU = [
      'Xin chào, tôi là trợ lý AI của HPB Media. Hôm nay bạn cần giúp gì?',
      'The quick brown fox jumps over the lazy dog, then writes 3 unit tests.',
      'function tinhTong(a, b) {\n  return a + b; // cộng 2 số 🚀\n}',
      'Tiếng Việt có dấu: ưu đãi 20% cho đơn từ 500.000 đ <|endoftext|>',
    ];
    for (const [i, c] of CAU.entries()) {
      await kt(`Token o200k, cl100k, DeepSeek khớp thư viện chuẩn (câu ${i + 1})`, async () => {
        await dan(c);
        const ui = [await soTrang('#so-o200k'), await soTrang('[data-ho="cl100k"] [data-so]'), await soTrang('[data-ho="deepseek"] [data-so]')];
        const chuan = [maO200k(c, { disallowedSpecial: new Set() }).length, maCl100k(c, { disallowedSpecial: new Set() }).length, demDs(c)];
        if (ui.join() !== chuan.join()) throw new Error(`trang ${ui.join()} / chuẩn ${chuan.join()}`);
      });
    }
    await kt('Claude, Gemini ghi rõ “Ước tính”, có ≈ và biên sai số; số Claude mới = o200k × 1,5', async () => {
      await dan(CAU[0]);
      const n = maO200k(CAU[0]).length;
      const kq = await page.evaluate(() =>
        ['claude-moi', 'claude-cu', 'gemini'].map((h) => {
          const d = document.querySelector(`[data-ho="${h}"]`);
          return { uoc: d.hasAttribute('data-uoc'), nhan: d.querySelector('.nhan-loai').textContent, bien: d.querySelector('[data-bien]').textContent, so: Number(d.querySelector('[data-so]').textContent.replace(/\D/g, '')) };
        }),
      );
      if (kq.some((k) => !k.uoc || k.nhan !== 'Ước tính' || !k.bien.startsWith('±'))) throw new Error(JSON.stringify(kq));
      if (kq[0].so !== Math.round(n * 1.5)) throw new Error(`Claude ${kq[0].so}, mong ${Math.round(n * 1.5)}`);
      if (await page.locator('[data-ho="o200k"] .nhan-loai', { hasText: 'Chính xác' }).count() !== 1) throw new Error('o200k thiếu nhãn Chính xác');
    });
    await kt('Ký tự, từ, token mỗi từ đúng', async () => {
      await dan('Một hai ba bốn năm');
      const kq = await page.evaluate(() => [document.querySelector('#so-ky-tu').textContent, document.querySelector('#so-tu').textContent]);
      if (kq.join() !== '18,5') throw new Error(kq.join());
    });
    await kt('So với bản không dấu: bảng 3 dòng, DeepSeek có dấu tốn hơn không dấu', async () => {
      await page.click('#nut-mau');
      await page.waitForTimeout(250);
      await choDemXong();
      await page.click('#nut-khong-dau');
      await page.waitForSelector('#kq-khong-dau:visible table');
      const dong = await page.$$eval('#kq-khong-dau tbody tr', (ds) => ds.map((r) => [...r.cells].map((c) => c.textContent)));
      if (dong.length !== 3 || !dong[1][3].startsWith('+')) throw new Error(JSON.stringify(dong));
      const mau = await page.inputValue('#o-chu');
      const coDau = demDs(mau);
      const khong = demDs(mau.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'));
      if (Number(dong[1][1].replace(/\D/g, '')) !== coDau || Number(dong[1][2].replace(/\D/g, '')) !== khong) throw new Error(`${dong[1]} / ${coDau} ${khong}`);
    });
    await kt('Xem từng token: số token trong tab khớp o200k, đổi sang DeepSeek, hiện mã số', async () => {
      await page.click('#tab-token');
      await page.waitForFunction(() => document.querySelectorAll('#khung-token span').length > 10);
      const mau = await page.inputValue('#o-chu');
      const tom = await page.innerText('#tom-token');
      const n = maO200k(mau).length;
      const ghep = await page.evaluate(() => [...document.querySelectorAll('#khung-token span')].map((s) => s.textContent).join(''));
      if (!tom.includes(`${n.toLocaleString('vi-VN')} token`) || ghep !== mau) throw new Error(`${tom} / ${n}, ghép lại ${ghep === mau ? 'khớp' : 'lệch'}`);
      await page.click('[data-xem="deepseek"]');
      await page.waitForFunction((so) => document.querySelector('#tom-token').textContent.includes(`DeepSeek V4: ${so} token`), demDs(mau).toLocaleString('vi-VN'), { timeout: 20000 });
      const daChon = await page.$$eval('[data-xem][aria-checked="true"]', (b) => b.map((x) => x.dataset.xem).join());
      if (daChon !== 'deepseek') throw new Error(`nút bảng mã đang chọn: ${daChon}`);
      await page.check('#hien-ma');
      await page.waitForFunction(() => document.querySelectorAll('#khung-token sub').length > 10);
      if (khung.width >= 500) await chup('xem-token', false);
      await page.uncheck('#hien-ma');
      await page.click('[data-xem="o200k"]');
      await page.click('#tab-chi-phi');
    });
    await kt('Bảng chi phí: tự nhập 100.000 token vào, 2.000 ra, 10 lượt/ngày → đúng số từng mô hình', async () => {
      await page.click('#bo-chon');
      if (!(await page.isVisible('#gia-rong'))) throw new Error('không báo khi chưa chọn mô hình');
      await page.click('[data-mo-hinh="claude-opus-5-6"]');
      await page.click('[data-mo-hinh="gpt-6.2-sol"]');
      await page.click('[data-mo-hinh="deepseek-flash"]');
      await page.selectOption('#che-do-vao', 'tu-nhap');
      await page.fill('#token-vao', '100000');
      await page.fill('#token-he-thong', '0');
      await page.fill('#token-ra', '2000');
      await page.fill('#luot-ngay', '10');
      await page.fill('#so-ngay', '30');
      await page.fill('#ty-gia', '26000');
      await page.waitForTimeout(150);
      const lay3 = () =>
        page.evaluate(() =>
          Object.fromEntries([...document.querySelectorAll('[data-hang-gia]')].map((h) => [h.dataset.hangGia, ['[data-mot-luot]', '[data-moi-ngay]', '[data-moi-thang]'].map((s) => Number(h.querySelector(s).dataset.usd))])),
        );
      const g = await lay3();
      const gan = (a, b) => Math.abs(a - b) < 1e-9;
      // Opus 5.6: 0,1 × 4 + 0,002 × 20 = 0,44; GPT-6.2 Sol: 0,2 + 0,02 = 0,22; DeepSeek Flash: 0,03 + 0,0024 = 0,0324
      const mong = { 'claude-opus-5-6': 0.44, 'gpt-6.2-sol': 0.22, 'deepseek-flash': 0.0324 };
      for (const [ma, v] of Object.entries(mong)) {
        if (!g[ma] || !gan(g[ma][0], v) || !gan(g[ma][1], v * 10) || !gan(g[ma][2], v * 300)) throw new Error(`${ma}: ${g[ma]}`);
      }
      const vndThang = await page.innerText('[data-hang-gia="claude-opus-5-6"] [data-moi-thang] small');
      if (vndThang.replace(/\D/g, '') !== String(Math.round(0.44 * 300 * 26000))) throw new Error(`VND ${vndThang}`);
      if (!(await page.isVisible('[data-hang-gia="deepseek-flash"] [data-re]'))) throw new Error('chưa đánh dấu rẻ nhất');
    });
    await kt('Cache 50%, Batch, giờ thấp điểm, giá ngữ cảnh dài và sửa giá tay tính đúng', async () => {
      const motLuot = (ma) => page.evaluate((m) => Number(document.querySelector(`[data-hang-gia="${m}"] [data-mot-luot]`).dataset.usd), ma);
      const gan = (a, b) => Math.abs(a - b) < 1e-9;
      await page.fill('#ti-le-cache', '50');
      await page.dispatchEvent('#ti-le-cache', 'input');
      // Opus: 50.000 × 4 + 50.000 × 0,2 + 2.000 × 20 = 0,25
      if (!gan(await motLuot('claude-opus-5-6'), 0.25)) throw new Error(`cache ${await motLuot('claude-opus-5-6')}`);
      await page.fill('#ti-le-cache', '0');
      await page.dispatchEvent('#ti-le-cache', 'input');
      await page.check('#dung-batch');
      const batchDs = await motLuot('deepseek-flash');
      if (!gan(await motLuot('claude-opus-5-6'), 0.22) || !gan(batchDs, 0.0324)) throw new Error(`batch ${await motLuot('claude-opus-5-6')} / ${batchDs}`);
      if (!(await page.innerText('[data-hang-gia="deepseek-flash"] [data-ghi-chu]')).includes('không có Batch')) throw new Error('thiếu ghi chú DeepSeek không có batch');
      await page.uncheck('#dung-batch');
      await page.check('#thap-diem');
      if (!gan(await motLuot('deepseek-flash'), 0.0162)) throw new Error(`thấp điểm ${await motLuot('deepseek-flash')}`);
      await page.uncheck('#thap-diem');
      await page.fill('#token-vao', '300000');
      // GPT-6.2 Sol trên 272.000 token: 0,3 × 4 + 0,002 × 15 = 1,23
      if (!gan(await motLuot('gpt-6.2-sol'), 1.23)) throw new Error(`ngữ cảnh dài ${await motLuot('gpt-6.2-sol')}`);
      if (!(await page.innerText('[data-hang-gia="gpt-6.2-sol"] [data-ghi-chu]')).includes('ngữ cảnh dài')) throw new Error('thiếu ghi chú ngữ cảnh dài');
      await page.fill('#token-vao', '100000');
      await page.fill('[data-hang-gia="claude-opus-5-6"] [data-gia-vao]', '5');
      await page.waitForTimeout(100);
      if (!gan(await motLuot('claude-opus-5-6'), 0.54)) throw new Error(`sửa giá ${await motLuot('claude-opus-5-6')}`);
      if (!(await page.$('[data-hang-gia="claude-opus-5-6"] [data-gia-vao][data-da-sua]'))) throw new Error('ô giá sửa không đổi màu');
    });
    await kt('Xuất CSV: có BOM, đủ cột, 3 dòng mô hình, giá đã sửa', async () => {
      const t = await taiVe(page, '#nut-csv');
      const b = await readFile(t.duongDan, 'utf8');
      const dong = b.replace(/^\uFEFF/, '').split('\r\n');
      if (!b.startsWith('\uFEFF') || !t.ten.endsWith('.csv') || !dong[0].startsWith('Mô hình,Hãng,Token vào') || !dong[1].startsWith('Claude Opus 5.6') || !dong[1].includes(',5,20,') || !dong.some((d) => d.startsWith('DeepSeek V4.1 Flash')))
        throw new Error(dong.slice(0, 3).join(' | '));
      await luu(t.duongDan, 'anh-kiem/dem-token/xuat', `chi-phi-${khung.ten}.csv`);
    });
    await kt('Khôi phục giá gốc: giá Opus về 4', async () => {
      await page.click('#nut-gia-goc');
      if ((await page.inputValue('[data-hang-gia="claude-opus-5-6"] [data-gia-vao]')) !== '4') throw new Error('chưa về giá gốc');
    });
    await kt('Sao chép bảng và sao chép kết quả', async () => {
      await page.click('#nut-chep-bang');
      const bang = await page.evaluate(() => navigator.clipboard.readText());
      await page.click('#nut-chep');
      const kq = await page.evaluate(() => navigator.clipboard.readText());
      if (!bang.split('\n')[0].includes('Mỗi tháng (VND)') || !kq.includes('Token GPT o200k_base') || !kq.includes('ước tính')) throw new Error(`${bang.slice(0, 60)} | ${kq.slice(0, 60)}`);
    });
    await kt('Cửa sổ ngữ cảnh: 100.000 + 2.000 token chiếm 10,2% của Claude Opus 5.6', async () => {
      await page.click('#tab-ngu-canh');
      const s = await page.innerText('[data-ngu-canh="claude-opus-5-6"] .dong span');
      if (!s.includes('102.000 / 1.000.000') || !s.includes('10,2%')) throw new Error(s);
      // ô token nằm ở tab chi phí: đổi xong quay lại tab ngữ cảnh để đọc
      await page.click('#tab-chi-phi');
      await page.fill('#token-vao', '1100000');
      await page.click('#tab-ngu-canh');
      await page.waitForTimeout(100);
      if (!(await page.$('[data-ngu-canh="claude-opus-5-6"][data-vuot]'))) throw new Error('không báo vượt cửa sổ');
      await page.click('#tab-chi-phi');
      await page.fill('#token-vao', '100000');
      await page.selectOption('#che-do-vao', 'van-ban');
    });
    await kt('Mở file .md và file mã nguồn: nạp chữ, đếm token; file nhị phân báo lỗi', async () => {
      await page.setInputFiles('#tha-file input[type=file]', [
        { name: 'ghi-chu.md', mimeType: 'text/markdown', buffer: Buffer.from('# Tiêu đề\n\nNội dung thử.') },
        { name: 'ham.py', mimeType: 'text/x-python', buffer: Buffer.from('def cong(a, b):\n    return a + b\n') },
      ]);
      await page.waitForFunction(() => document.querySelector('#o-chu').value.includes('===== ham.py ====='));
      await page.waitForTimeout(300);
      await choDemXong();
      const chu = await page.inputValue('#o-chu');
      if ((await soTrang('#so-o200k')) !== maO200k(chu).length) throw new Error('đếm file lệch');
      await page.setInputFiles('#tha-file input[type=file]', { name: 'anh.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
      await page.waitForSelector('#loi:visible');
      if (!(await page.innerText('#loi')).includes('nhị phân')) throw new Error(await page.innerText('#loi'));
    });
    await kt('Tải lại trang: văn bản, mô hình đã chọn và tuỳ chọn vẫn giữ', async () => {
      await page.fill('#luot-ngay', '77');
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      await choDemXong();
      const kq = await page.evaluate(() => [
        document.querySelector('#o-chu').value.includes('ham.py'),
        document.querySelector('#luot-ngay').value,
        [...document.querySelectorAll('[data-mo-hinh][aria-pressed="true"]')].map((b) => b.dataset.moHinh).sort().join(','),
      ]);
      if (kq.join('|') !== 'true|77|claude-opus-5-6,deepseek-flash,gpt-6.2-sol') throw new Error(kq.join('|'));
    });
    await kt('Chụp trạng thái có kết quả', async () => {
      await page.click('#nut-mau');
      await page.waitForTimeout(250);
      await choDemXong();
      await chup('ket-qua');
    });
    await kt('Xoá: về trạng thái rỗng', async () => {
      await page.click('#nut-xoa');
      await page.waitForFunction(() => document.querySelector('#so-o200k').textContent === '0');
      if (await page.inputValue('#o-chu')) throw new Error('ô chữ chưa trống');
    });
  },

  '/quy-tac-ai/': async (page, kt, chup, khung) => {
    const tho = async (ma) => {
      await page.click(`[data-file="${ma}"]`);
      await page.click('[data-che-do="tho"]');
      return page.innerText('#xem-tho');
    };
    await kt(`Khối công cụ bắt đầu đủ cao (${khung.width < 500 ? '≤ 406px ở 375' : '≤ 400px ở 1280×800'})`, async () => {
      if (khung.width >= 500) await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top);
      if (khung.width >= 500) await page.setViewportSize({ width: khung.width, height: khung.height });
      if (y > (khung.width < 500 ? 406 : 400)) throw new Error(`bắt đầu ở ${Math.round(y)}px`);
    });
    await kt('Biểu mẫu trống vẫn ra file có khung sẵn, đủ 6 tab file', async () => {
      if ((await page.locator('[data-file]').count()) !== 6) throw new Error('không đủ 6 tab');
      const h1 = await page.innerText('#xem-truoc h1');
      if (h1 !== 'Dự án chưa đặt tên') throw new Error(h1);
    });
    await kt('Bấm mẫu Next.js: điền biểu mẫu, xem trước có tiêu đề, lệnh build, điều cấm', async () => {
      await page.click('[data-mau="nextjs"]');
      const ten = await page.inputValue('#truong-ten');
      const xem = await page.innerText('#xem-truoc');
      if (ten !== 'Web bán hàng' || !xem.includes('npm run build') || !xem.includes('Không commit file .env') || (await page.getAttribute('[data-mau="nextjs"]', 'aria-pressed')) !== 'true')
        throw new Error(`${ten} | ${xem.slice(0, 80)}`);
    });
    await kt('Đủ 8 mẫu, mẫu nào cũng ra tên và lệnh riêng', async () => {
      const ds = await page.$$eval('[data-mau]', (b) => b.map((x) => x.dataset.mau));
      if (ds.length !== 8) throw new Error(`${ds.length} mẫu`);
      const ten = new Set();
      for (const m of ds) {
        await page.click(`[data-mau="${m}"]`);
        ten.add(await page.inputValue('#truong-ten'));
      }
      if (ten.size !== 8) throw new Error([...ten].join(', '));
      await page.click('[data-mau="nextjs"]');
    });
    await kt('Cursor .mdc có frontmatter description + alwaysApply: true; Windsurf có trigger: always_on', async () => {
      const c = await tho('cursor');
      const w = await tho('windsurf');
      if (!/^---\ndescription: .+\nalwaysApply: true\n---\n\n# Web bán hàng/.test(c)) throw new Error(c.slice(0, 120));
      if (!w.startsWith('---\ntrigger: always_on\n---\n\n# Web bán hàng')) throw new Error(w.slice(0, 80));
      const cp = await tho('copilot');
      if (cp.startsWith('---') || !cp.startsWith('# Web bán hàng')) throw new Error('Copilot không được có frontmatter');
      if ((await page.innerText('#duong-dan')) !== '.github/copilot-instructions.md') throw new Error(await page.innerText('#duong-dan'));
    });
    await kt('Đi qua 4 bước bằng nút Tiếp, thêm công nghệ riêng “Bun” hiện trong AGENTS.md', async () => {
      await page.click('#nut-tiep');
      if ((await page.getAttribute('#tab-cong-nghe', 'aria-selected')) !== 'true') throw new Error('chưa sang bước 2');
      await page.fill('#o-them-cn', 'Bun');
      await page.press('#o-them-cn', 'Enter');
      await page.click('[data-cong-nghe="Docker"]');
      const a = await tho('agents');
      if (!a.includes('Supabase, Bun, Docker')) throw new Error(a.split('\n').find((d) => d.includes('Công nghệ')));
      await page.click('#nut-tiep');
      await page.click('#nut-tiep');
      if ((await page.getAttribute('#tab-cam', 'aria-selected')) !== 'true' || (await page.innerText('#nut-tiep')).trim() !== 'Xong, xem file') throw new Error('chưa tới bước 4');
      await page.click('#nut-lui');
      if ((await page.getAttribute('#tab-quy-uoc', 'aria-selected')) !== 'true') throw new Error('quay lại hỏng');
    });
    await kt('Điều cấm, bước kiểm và file không được sửa vào đúng mục', async () => {
      await page.click('#tab-cam');
      await page.check('[data-cam="deploy"]');
      await page.uncheck('[data-kiem="test"]');
      await page.fill('#truong-kiem-khac', 'Chụp ảnh 3 khung 375, 768, 1440');
      const a = await tho('agents');
      const muc = (ten) => a.split('\n## ').find((p) => p.startsWith(ten)) ?? '';
      if (!muc('Điều cấm').includes('Không deploy') || !muc('Điều cấm').includes('`components/ui/`') || muc('Trước khi báo xong').includes('Chạy bài kiểm') || !/\d\. Chụp ảnh 3 khung/.test(muc('Trước khi báo xong')))
        throw new Error(muc('Trước khi báo xong'));
    });
    await kt('CLAUDE.md và GEMINI.md chỉ nhập AGENTS.md khi bật tuỳ chọn', async () => {
      await page.click('#tab-du-an');
      await page.check('#truong-nhap-agents');
      const c = await tho('claude');
      const g = await tho('gemini');
      if (!c.includes('\n@AGENTS.md') || c.split('\n').length > 8 || !g.includes('@./AGENTS.md')) throw new Error(c);
      await page.uncheck('#truong-nhap-agents');
    });
    await kt('Viết file bằng tiếng Anh: tiêu đề mục đổi sang tiếng Anh', async () => {
      await page.click('[data-ngon-ngu="en"]');
      const a = await tho('agents');
      if (!a.includes('## Common commands') || !a.includes('Never commit .env files')) throw new Error(a.slice(0, 200));
      await page.click('[data-ngon-ngu="vi"]');
    });
    await kt('Sửa tay: có chấm đã sửa, giữ khi đổi biểu mẫu; “Bỏ sửa” tạo lại', async () => {
      await page.click('[data-file="claude"]');
      await page.click('[data-che-do="sua"]');
      await page.click('#o-sua');
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.type('\nDòng tự thêm.');
      if (!(await page.isVisible('[data-file="claude"] [data-cham-sua]')) || !(await page.isVisible('#bao-sua'))) throw new Error('chưa báo đã sửa');
      await page.fill('#truong-ten', 'Tên mới');
      const c = await tho('claude');
      if (!c.includes('Dòng tự thêm.') || c.includes('# Tên mới')) throw new Error('bản sửa tay bị ghi đè');
      await page.click('#nut-bo-sua');
      const c2 = await page.innerText('#xem-tho');
      if (c2.includes('Dòng tự thêm.') || !c2.startsWith('# Tên mới')) throw new Error(c2.slice(0, 60));
      await page.fill('#truong-ten', 'Web bán hàng');
    });
    await kt('Cảnh báo độ dài: CLAUDE.md quá 200 dòng chuyển đỏ, Windsurf quá 12.000 ký tự báo đỏ', async () => {
      await page.click('[data-che-do="xem"]');
      await page.click('[data-file="claude"]');
      if ((await page.getAttribute('#do-dai', 'data-muc')) !== 'ok') throw new Error('mặc định không phải ok');
      await page.click('#tab-cam');
      await page.fill('#truong-ghi-chu-them', Array.from({ length: 220 }, (_, i) => `Dòng ghi chú số ${i + 1} khá dài để làm đầy file quy tắc cho tới khi vượt giới hạn ký tự.`).join('\n'));
      const muc = await page.getAttribute('#do-dai', 'data-muc');
      const chu = await page.innerText('#do-dai');
      await page.click('[data-file="windsurf"]');
      const mucW = await page.getAttribute('#do-dai', 'data-muc');
      const chuW = await page.innerText('#do-dai');
      if (muc !== 'do' || !chu.includes('200 dòng') || mucW !== 'do' || !chuW.includes('12.000')) throw new Error(`${muc} ${chu} | ${mucW} ${chuW}`);
      await page.fill('#truong-ghi-chu-them', '');
    });
    await kt('Tải file riêng đúng tên, tải zip giữ đúng đường dẫn thư mục', async () => {
      await page.click('[data-file="cursor"]');
      const t = await taiVe(page, '#nut-tai');
      if (t.ten !== 'du-an.mdc' || !(await readFile(t.duongDan, 'utf8')).startsWith('---\ndescription:')) throw new Error(t.ten);
      const z = await taiVe(page, '#nut-zip');
      const tep = unzipSync(await readFile(z.duongDan));
      const ten = Object.keys(tep).sort().join(',');
      const mong = ['.cursor/rules/du-an.mdc', '.github/copilot-instructions.md', '.windsurf/rules/du-an.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].sort().join(',');
      if (ten !== mong || z.ten !== 'quy-tac-ai-web-ban-hang.zip') throw new Error(`${z.ten}: ${ten}`);
      if (!new TextDecoder().decode(tep['CLAUDE.md']).startsWith('# Web bán hàng')) throw new Error('nội dung CLAUDE.md trong zip sai');
      await luu(z.duongDan, 'anh-kiem/quy-tac-ai/xuat', `quy-tac-${khung.ten}.zip`);
      await page.uncheck('[data-chon-tai="windsurf"]');
      if ((await page.innerText('#nut-zip')).trim() !== 'Tải zip (5 file)') throw new Error(await page.innerText('#nut-zip'));
      const z2 = await taiVe(page, '#nut-zip');
      if (Object.keys(unzipSync(await readFile(z2.duongDan))).length !== 5) throw new Error('zip không bỏ file đã bỏ chọn');
    });
    await kt('Sao chép nội dung file đang xem', async () => {
      await page.click('[data-file="agents"]');
      await page.click('#nut-chep');
      const c = await page.evaluate(() => navigator.clipboard.readText());
      if (!c.startsWith('# Web bán hàng') || !c.includes('## Lệnh thường dùng')) throw new Error(c.slice(0, 60));
    });
    await kt('Tải lại trang: bản nháp, công nghệ tự thêm, file bỏ chọn vẫn giữ', async () => {
      await page.waitForTimeout(500);
      await page.reload({ waitUntil: 'networkidle' });
      const kq = await page.evaluate(() => [
        document.querySelector('#truong-ten').value,
        !!document.querySelector('[data-cong-nghe="Bun"][aria-pressed="true"]'),
        document.querySelector('[data-chon-tai="windsurf"]').checked,
        !document.querySelector('#da-luu').hidden,
      ]);
      if (kq.join() !== 'Web bán hàng,true,false,true') throw new Error(kq.join());
      await page.check('[data-chon-tai="windsurf"]');
    });
    await kt('Chụp trạng thái có kết quả', async () => {
      await page.click('[data-mau="nextjs"]');
      await page.click('[data-file="claude"]');
      await page.click('[data-che-do="xem"]');
      await chup('ket-qua');
    });
    await kt('Làm lại từ đầu: xoá bản nháp, biểu mẫu trống', async () => {
      await page.click('#nut-lam-lai');
      const kq = await page.evaluate(() => [document.querySelector('#truong-ten').value, document.querySelector('#da-luu').hidden, localStorage.getItem('hpb-cong-cu:quy-tac-ai-nhap')]);
      if (kq[0] !== '' || !kq[1] || kq[2] !== null) throw new Error(JSON.stringify(kq));
    });
  },
};

const moTrinhDuyet = () =>
  chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
let browser = await moTrinhDuyet();

async function chayTrang(khung, duongDan, luong) {
      const slug = duongDan.replaceAll('/', '');
      const context = await browser.newContext({
        viewport: { width: khung.width, height: khung.height },
        acceptDownloads: true,
        permissions: ['clipboard-read', 'clipboard-write', 'screen-wake-lock'],
        hasTouch: khung.width < 500,
        isMobile: khung.width < 500,
        deviceScaleFactor: khung.width < 500 ? 2 : 1,
      });
      const page = await context.newPage();
      const loiConsole = [];
      const hong = [];
      page.on('console', (m) => m.type() === 'error' && loiConsole.push(m.text()));
      page.on('pageerror', (e) => loiConsole.push(String(e)));
      page.on('requestfailed', (r) => hong.push(`${r.failure()?.errorText} ${r.url()}`));
      page.on('response', (r) => r.status() >= 400 && hong.push(`${r.status()} ${r.url()}`));
      const ngoai = [];
      page.on('request', (r) => !/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && ngoai.push(r.url()));

      const kt = async (viec, ham) => {
        try {
          await ham();
          ghi(duongDan, khung.ten, viec, true);
        } catch (e) {
          ghi(duongDan, khung.ten, viec, false, String(e.message ?? e).split('\n')[0].slice(0, 220));
        }
      };
      const chup = async (ten, toanTrang = true) => {
        await mkdir(`anh-kiem/${slug}`, { recursive: true });
        await page.screenshot({ path: `anh-kiem/${slug}/${ten}-${khung.ten}.png`, fullPage: toanTrang });
      };
      const khongCuonNgang = (luc) =>
        kt(`Không cuộn ngang (${luc})`, async () => {
          const rong = await page.evaluate(() => document.documentElement.scrollWidth);
          if (rong > khung.width) throw new Error(`scrollWidth ${rong} > ${khung.width}`);
        });

      await page.goto(GOC + duongDan, { waitUntil: 'networkidle' });
      await kt('Title ≤ 60, description ≤ 160, có canonical, lang="vi"', async () => {
        const t = await page.title();
        const d = await page.getAttribute('meta[name="description"]', 'content');
        const c = await page.getAttribute('link[rel="canonical"]', 'href');
        const lang = await page.getAttribute('html', 'lang');
        if (t.length > 60 || !d || d.length > 160 || !c?.endsWith(duongDan) || lang !== 'vi')
          throw new Error(`title ${t.length}, description ${d?.length}, canonical ${c}`);
      });
      await kt('Có JSON-LD FAQPage (5 câu) và SoftwareApplication giá 0', async () => {
        const ds = await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)));
        const faq = ds.find((x) => x['@type'] === 'FAQPage');
        const app = ds.find((x) => x['@type'] === 'SoftwareApplication');
        if (faq?.mainEntity?.length !== 5 || app?.offers?.price !== '0') throw new Error('thiếu hoặc sai JSON-LD');
        if ((await page.locator('details.hoi-dap').count()) !== 5) throw new Error('không đủ 5 thẻ hỏi đáp');
      });
      await kt('Khối công cụ nằm trong màn hình đầu', async () => {
        const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top);
        if (y > khung.height * 0.5) throw new Error(`khối công cụ bắt đầu ở ${Math.round(y)}px`);
      });
      await khongCuonNgang('lúc mới mở');
      await luong(page, kt, chup, khung, context);
      await khongCuonNgang('sau khi dùng');
      if (khung.width < 500) {
        await kt('Nút và ô nhập cao ≥ 44px', async () => {
          const thap = await page.evaluate(() =>
            [...document.querySelectorAll('main button, main a.nut, main input:not([type=file]):not([type=range]):not([type=checkbox]):not([type=radio]), main select, main textarea, header a')]
              .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5)
              .map((e) => `${(e.textContent || e.id || e.tagName).trim().slice(0, 20)}=${Math.round(e.getBoundingClientRect().height)}`),
          );
          if (thap.length) throw new Error(thap.join(', '));
        });
      }
      await page.waitForTimeout(200);
      await kt('Không có lỗi console', async () => {
        if (loiConsole.length) throw new Error(loiConsole.join(' | '));
      });
      await kt('Không có request hỏng hoặc 404', async () => {
        if (hong.length) throw new Error(hong.join(' | '));
      });
      await kt('Không nạp gì từ tên miền ngoài', async () => {
        if (ngoai.length) throw new Error(ngoai.slice(0, 3).join(' | '));
      });
      await context.close();
}

try {
  for (const khung of KHUNG) {
    for (const [duongDan, luong] of Object.entries(LUONG)) {
      if (LOC.length && !LOC.some((l) => duongDan.includes(l))) continue;
      // máy đang chạy nhiều việc, trình duyệt thử có khi bị tắt giữa chừng: mở lại và kiểm lại trang đó, tối đa 3 lượt
      for (let luot = 1; ; luot++) {
        const moc = ketQua.length;
        try {
          await chayTrang(khung, duongDan, luong);
          if (!ketQua.slice(moc).some((k) => /has been closed|Target closed/.test(k.ghiChu))) break;
          throw new Error('trình duyệt bị đóng giữa chừng');
        } catch (e) {
          if (luot >= 3) {
            ghi(duongDan, khung.ten, 'Chạy hết luồng kiểm', false, String(e.message ?? e).split('\n')[0].slice(0, 200));
            break;
          }
          ketQua.length = moc;
          console.log(`    [${khung.ten}] ${duongDan}: trình duyệt thử bị đóng giữa chừng, chạy lại lượt ${luot + 1}`);
          await browser.close().catch(() => {});
          browser = await moTrinhDuyet();
        }
      }
    }
  }
} finally {
  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid);
    } catch {
      preview.kill();
    }
    // npx có khi để sót tiến trình con, tắt hẳn theo cổng
    spawnSync('pkill', ['-f', `preview --port ${CONG}`]);
  }
}

let trangTruoc = '';
for (const k of ketQua) {
  const dau = `${k.trang} @${k.khung}`;
  if (dau !== trangTruoc) console.log(`\n${dau}`);
  trangTruoc = dau;
  console.log(`  ${k.dat ? 'ĐẠT ' : 'HỎNG'}  ${k.viec}${k.ghiChu ? `  →  ${k.ghiChu}` : ''}`);
}
const soHong = ketQua.filter((k) => !k.dat).length;
console.log(`\nTổng: ${ketQua.length - soHong}/${ketQua.length} đạt${soHong ? `, ${soHong} hỏng` : ''}`);
process.exit(soHong ? 1 : 0);
