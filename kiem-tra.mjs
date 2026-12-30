// Kiểm tra bản build: node kiem-tra.mjs
// Mở bản preview ở cổng 4388 (tự bật nếu chưa chạy, xong tự tắt), chạy hết luồng chính
// của trang chủ và từng công cụ ở 2 khung 1280 và 375, in bảng đạt/hỏng.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

// Cổng preview: mặc định 4388, đặt CONG_KIEM=xxxx khi chạy song song nhiều bản build
const CONG = process.env.CONG_KIEM ?? process.env.CONG ?? '4388';
const GOC = `http://localhost:${CONG}`;
const KHUNG = [
  { ten: '1280', width: 1280, height: 800 },
  { ten: '375', width: 375, height: 812 },
];
// số công cụ lấy từ bảng tên miền build sinh ra (theo src/data/cong-cu.ts), thêm công cụ mới không phải sửa bài kiểm
const BAN_DO_BUILD = JSON.parse(await readFile(new URL('./worker/ban-do.json', import.meta.url), 'utf8'));
const SO_CONG_CU = BAN_DO_BUILD.sanSang.length;
const SO_UNG_DUNG = SO_CONG_CU + 2; // cộng 2 app có tên miền riêng: video bản đồ, video chữ động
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
  preview = spawn('npx', ['astro', 'preview', '--port', CONG], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 40 && !(await songChua()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await songChua())) {
    console.error(`Không bật được bản preview ở cổng ${CONG}.`+' Hãy chạy npm run build trước.');
    process.exit(1);
  }
}

/** Đọc cỡ ảnh PNG từ phần đầu file */
async function coPng(duongDan) {
  const b = await readFile(duongDan);
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { rong: b.readUInt32BE(16), cao: b.readUInt32BE(20) };
}

async function taiVe(page, bamVao) {
  const [tai] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click(bamVao)]);
  const duongDan = await tai.path();
  return { ten: tai.suggestedFilename(), duongDan, dungLuong: (await stat(duongDan)).size };
}

const LUONG = {
  '/': async (page, kt) => {
    await kt(`Có ${SO_UNG_DUNG} ứng dụng trong hệ sinh thái, cả ${SO_UNG_DUNG} bấm được`, async () => {
      const tong = await page.locator('[data-muc]').count();
      const bam = await page.locator('[data-muc] a[href]').count();
      if (tong !== SO_UNG_DUNG || bam !== SO_UNG_DUNG) throw new Error(`tổng ${tong}, bấm được ${bam}`);
    });
    await kt('Tìm "giam dung luong" (không dấu) ra đúng công cụ nén ảnh', async () => {
      await page.fill('#tim', 'giam dung luong');
      const thay = await page.locator('[data-muc]:visible').allInnerTexts();
      if (thay.length !== 1 || !thay[0].includes('Nén ảnh')) throw new Error(`thấy ${thay.length} thẻ`);
    });
    await kt('Tìm từ khoá "watermark" ra công cụ đóng logo', async () => {
      await page.fill('#tim', 'watermark');
      const thay = await page.locator('[data-muc]:visible').allInnerTexts();
      if (thay.length !== 1 || !thay[0].includes('Đóng logo')) throw new Error(`thấy ${thay.length} thẻ`);
    });
    await kt(`Tìm từ lạ thì hiện trạng thái rỗng, bấm xem lại thì đủ ${SO_UNG_DUNG} ứng dụng`, async () => {
      await page.fill('#tim', 'zzzz');
      await page.waitForSelector('#khong-thay:visible');
      await page.click('#xoa-tim');
      const n = await page.locator('[data-muc]:visible').count();
      if (n !== SO_UNG_DUNG) throw new Error(`còn ${n} thẻ`);
    });
  },

  '/dem-ky-tu/': async (page, kt) => {
    const datTruot = (id, gt) =>
      page.evaluate(([id, gt]) => {
        const o = document.getElementById(id);
        o.value = String(gt);
        o.dispatchEvent(new Event('input', { bubbles: true }));
        o.dispatchEvent(new Event('change', { bubbles: true }));
      }, [id, gt]);
    const giaTriO = () => page.inputValue('#o-chu');
    await kt('Dùng thử mẫu: ra số ký tự, số từ, thời gian đọc và nói', async () => {
      await page.click('#nut-mau');
      const kyTu = await page.innerText('#so-ky-tu');
      const tu = await page.innerText('#so-tu');
      const tg = await page.innerText('#thoi-gian');
      const tgDoc = await page.innerText('#thoi-gian-doc');
      if (kyTu === '0' || tu === '0' || !/giây|phút/.test(tg) || !/giây|phút/.test(tgDoc)) throw new Error(`${kyTu} / ${tu} / ${tg} / ${tgDoc}`);
    });
    await kt('Vượt giới hạn thì dòng đổi đỏ, có đủ 12 nền tảng (Facebook, Threads, LinkedIn, Zalo)', async () => {
      const vuot = await page.locator('[data-gioi-han][data-vuot]').count();
      const chu = await page.locator('[data-gioi-han="60"] [data-trang-thai]').innerText();
      const ds = await page.locator('#ds-gioi-han').innerText();
      const thieu = ['Facebook', 'Threads', 'LinkedIn', 'Zalo', 'meta title', 'meta description'].filter((t) => !ds.includes(t));
      if (vuot < 1 || !chu.startsWith('Vượt') || thieu.length || (await page.locator('[data-gioi-han]').count()) < 12)
        throw new Error(`${vuot} dòng vượt, chữ "${chu}", thiếu ${thieu.join(', ')}`);
    });
    await kt('Đếm đúng chữ có dấu: "Xin chào bạn." = 13 ký tự, 3 từ, 1 câu', async () => {
      await page.fill('#o-chu', 'Xin chào bạn.');
      const [a, b, c] = await Promise.all(['#so-ky-tu', '#so-tu', '#so-cau'].map((s) => page.innerText(s)));
      if (a !== '13' || b !== '3' || c !== '1') throw new Error(`${a} / ${b} / ${c}`);
    });
    await kt('Sao chép được chữ', async () => {
      await page.click('#nut-chep');
      await page.waitForFunction(() => document.querySelector('#nut-chep')?.textContent?.includes('Đã sao chép'));
    });
    await kt('Mật độ từ khoá: cụm 2 từ "mã qr" 4 lần đứng đầu, bỏ từ dừng', async () => {
      await page.fill('#o-chu', 'Mã QR miễn phí cho quán cà phê. Tạo mã QR miễn phí ngay hôm nay! Mã QR đẹp và mã QR dễ quét.');
      await page.click('#tab-mat-do');
      const doi = await page.locator('[data-mat-do="doi"] li').first().innerText();
      const ba = await page.locator('[data-mat-do="ba"] li').first().innerText();
      const don = await page.locator('[data-mat-do="don"]').innerText();
      // 4 lần × 2 từ / 24 từ = 33,3%
      if (!/mã qr\s+4 lần\s+33,3%/.test(doi) || !/mã qr miễn\s+2 lần/.test(ba) || /^(và|cho)\b/m.test(don.replace(/^\d+\s*/gm, '')))
        throw new Error(`đôi "${doi}" / ba "${ba}" / đơn "${don.slice(0, 80)}"`);
      await page.uncheck('#bo-tu-dung');
      const don2 = await page.locator('[data-mat-do="don"]').innerText();
      if (!/\bcho\b/.test(don2)) throw new Error('bỏ chọn “Bỏ từ dừng” mà vẫn không thấy từ “cho”');
      await page.check('#bo-tu-dung');
    });
    await kt('Đổi kiểu chữ: Viết Hoa Đầu Từ, slug, hoàn tác, đổi riêng phần bôi đen', async () => {
      await page.click('#tab-kieu');
      await page.fill('#o-chu', 'xin chào BẠN. đây là đà nẵng');
      await page.click('[data-kieu-chu="hoa-dau-tu"]');
      if ((await giaTriO()) !== 'Xin Chào Bạn. Đây Là Đà Nẵng') throw new Error(await giaTriO());
      await page.click('[data-kieu-chu="slug"]');
      if ((await giaTriO()) !== 'xin-chao-ban-day-la-da-nang') throw new Error(await giaTriO());
      await page.click('#nut-hoan-tac');
      if ((await giaTriO()) !== 'Xin Chào Bạn. Đây Là Đà Nẵng') throw new Error(`hoàn tác ra "${await giaTriO()}"`);
      await page.click('[data-kieu-chu="hoa-dau-cau"]');
      if ((await giaTriO()) !== 'Xin chào bạn. Đây là đà nẵng') throw new Error(await giaTriO());
      await page.evaluate(() => document.querySelector('#o-chu').setSelectionRange(0, 8));
      await page.click('[data-kieu-chu="hoa"]');
      if ((await giaTriO()) !== 'XIN CHÀO bạn. Đây là đà nẵng') throw new Error(await giaTriO());
      await page.click('[data-kieu-chu="bo-dau"]');
      if ((await giaTriO()) !== 'XIN CHAO bạn. Đây là đà nẵng') throw new Error(`bỏ dấu phần bôi đen ra "${await giaTriO()}"`);
    });
    await kt('Đếm riêng phần đang bôi đen', async () => {
      await page.fill('#o-chu', 'Một hai ba bốn năm');
      await page.focus('#o-chu');
      await page.evaluate(() => {
        const o = document.querySelector('#o-chu');
        o.setSelectionRange(0, 7);
        o.dispatchEvent(new Event('select'));
      });
      await page.waitForSelector('#dem-chon:visible');
      const [a, b] = await Promise.all([page.innerText('#chon-ky-tu'), page.innerText('#chon-tu')]);
      if (a !== '7' || b !== '2') throw new Error(`${a} ký tự, ${b} từ`);
    });
    await kt('Dọn khoảng trắng và dòng trống thừa', async () => {
      await page.click('#tab-don');
      await page.fill('#o-chu', '  Dòng   một  \n\n\n\n  Dòng\thai  ');
      await page.click('[data-don="tat-ca"]');
      const ra = await giaTriO();
      const bao = await page.innerText('#ket-qua-don');
      if (ra !== 'Dòng một\n\nDòng hai' || !bao.startsWith('Đã bớt')) throw new Error(JSON.stringify(ra) + ' ' + bao);
    });
    await kt('Tìm và thay: đếm chỗ khớp, phân biệt hoa thường, báo số chỗ đã thay', async () => {
      await page.click('#tab-tim');
      await page.fill('#o-chu', 'mèo đen, Mèo trắng, con mèo, mèoméo');
      await page.fill('#o-tim', 'mèo');
      if ((await page.innerText('#so-khop')) !== 'Tìm thấy 4 chỗ') throw new Error(await page.innerText('#so-khop'));
      await page.check('#tim-nguyen-tu');
      await page.check('#tim-hoa');
      if ((await page.innerText('#so-khop')) !== 'Tìm thấy 2 chỗ') throw new Error(await page.innerText('#so-khop'));
      await page.fill('#o-thay', 'chó');
      await page.click('#nut-thay');
      const bao = await page.innerText('#so-khop');
      if (bao !== 'Đã thay 2 chỗ' || (await giaTriO()) !== 'chó đen, Mèo trắng, con chó, mèoméo') throw new Error(`${bao} / ${await giaTriO()}`);
    });
    await kt('Tốc độ nói chỉnh được: 300 từ ở 100 từ/phút = 3 phút', async () => {
      await page.fill('#o-chu', Array(300).fill('chữ').join(' '));
      await datTruot('toc-do-noi', 100);
      await datTruot('toc-do-doc', 300);
      const [noi, doc] = await Promise.all([page.innerText('#thoi-gian'), page.innerText('#thoi-gian-doc')]);
      if (noi !== '3 phút' || doc !== '1 phút') throw new Error(`${noi} / ${doc}`);
    });
    await kt('Câu dài, hashtag, emoji, link', async () => {
      await page.fill('#o-chu', `Câu ngắn. ${Array(30).fill('từ').join(' ')}. #maqr #cafe 😀👍🏽 https://hmarketing.vn`);
      await page.click('#tab-cau');
      const qd = await page.innerText('#cau-qua-dai');
      const dai = await page.innerText('#cau-dai-nhat');
      const phu = await page.innerText('#so-phu');
      const ds = await page.locator('#ds-cau-dai li').count();
      if (qd !== '1' || dai !== '30 từ' || phu !== '2 · 2 · 1' || ds !== 1) throw new Error(`${qd} / ${dai} / ${phu} / ${ds}`);
    });
    await kt('Thêm giới hạn riêng', async () => {
      await page.click('#tab-gioi-han');
      await page.fill('#o-chu', Array(50).fill('chữ').join(' '));
      await page.fill('#ten-rieng', 'Tin SMS');
      await page.fill('#so-rieng', '160');
      await page.click('#nut-them-rieng');
      const chu = await page.locator('[data-rieng]').innerText();
      if (!chu.includes('Tin SMS') || !chu.includes('Vượt')) throw new Error(chu);
    });
    await kt('Tải .txt đúng nội dung', async () => {
      await page.fill('#o-chu', 'Bài viết thử tiếng Việt');
      const t = await taiVe(page, '#nut-txt');
      const chu = await readFile(t.duongDan, 'utf8');
      if (!t.ten.endsWith('.txt') || chu !== 'Bài viết thử tiếng Việt') throw new Error(`${t.ten}: ${chu}`);
    });
    await kt('Tải lại trang: còn chữ, tốc độ, ô tích, giới hạn riêng', async () => {
      await page.waitForTimeout(600);
      await page.reload({ waitUntil: 'networkidle' });
      const chu = await giaTriO();
      const toc = await page.inputValue('#toc-do-noi');
      const rieng = await page.locator('[data-rieng]').count();
      const hoa = await page.isChecked('#tim-hoa');
      if (chu !== 'Bài viết thử tiếng Việt' || toc !== '100' || rieng !== 1 || !hoa) throw new Error(`chữ "${chu}", tốc độ ${toc}, ${rieng} giới hạn riêng, phân biệt hoa ${hoa}`);
    });
    await kt('Đặt lại mặc định: tốc độ về 150 và 200, bỏ tích', async () => {
      await page.click('#nut-dat-lai');
      await page.reload({ waitUntil: 'networkidle' });
      const [noi, doc] = await Promise.all([page.inputValue('#toc-do-noi'), page.inputValue('#toc-do-doc')]);
      if (noi !== '150' || doc !== '200' || (await page.isChecked('#tim-hoa'))) throw new Error(`${noi} / ${doc}`);
      await page.click('[data-xoa-rieng]');
    });
    await kt('Xoá để làm bài khác', async () => {
      await page.click('#nut-xoa');
      if ((await page.innerText('#so-ky-tu')) !== '0') throw new Error('chưa về 0');
    });
  },

  '/tao-ma-qr/': async (page, kt) => {
    const duLieu = () => page.evaluate(() => document.querySelector('#du-lieu-ma').textContent);
    const choMa = () => page.waitForSelector('#ma:visible', { timeout: 10000 });
    const quetThu = async () => {
      await page.click('#nut-quet');
      await page.waitForFunction(() => {
        const t = document.querySelector('#ket-qua-quet')?.textContent ?? '';
        return t && !t.startsWith('Đang');
      }, null, { timeout: 15000 });
      const t = await page.innerText('#ket-qua-quet');
      if (!t.startsWith('Đọc tốt')) throw new Error(`quét thử: ${t}`);
    };
    const crc16 = (s) => {
      let c = 0xffff;
      for (const b of Buffer.from(s, 'utf8')) {
        c ^= b << 8;
        for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
      }
      return c.toString(16).toUpperCase().padStart(4, '0');
    };
    const tlv = (s) => {
      const ra = {};
      for (let i = 0; i < s.length; ) {
        const id = s.slice(i, i + 2);
        const n = Number(s.slice(i + 2, i + 4));
        ra[id] = s.slice(i + 4, i + 4 + n);
        i += 4 + n;
      }
      return ra;
    };

    await kt('Dùng thử mẫu: hiện mã có logo', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#ma[data-co-logo]:visible', { timeout: 10000 });
    });
    await kt('Tải PNG mặc định 1024px', async () => {
      const t = await taiVe(page, '#nut-png');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 1024 || co.cao !== 1024 || t.dungLuong < 3000) throw new Error(JSON.stringify({ ...t, co }));
    });
    await kt('Tải SVG', async () => {
      const t = await taiVe(page, '#nut-svg');
      const chu = await readFile(t.duongDan, 'utf8');
      if (!t.ten.endsWith('.svg') || !chu.includes('<svg')) throw new Error(t.ten);
    });
    await kt('Đổi sang Wi-Fi, số điện thoại, chữ vẫn ra mã', async () => {
      await page.click('[data-loai="wifi"]');
      await page.fill('#o-wifi-ten', 'Quan Ca Phe');
      await page.fill('#o-wifi-mk', 'matkhau123');
      await choMa();
      await page.click('[data-loai="sdt"]');
      await page.waitForSelector('#rong:visible');
      await page.fill('#o-sdt', '0900 000 000');
      await choMa();
      await page.click('[data-loai="chu"]');
      await page.fill('#o-chu', 'Chào bạn, đây là chữ có dấu');
      await choMa();
    });
    await kt('Chữ có dấu: quét thử đọc lại khớp từng chữ', quetThu);
    await kt('Đổi loại vCard: ra danh thiếp đúng chuẩn, quét lại khớp', async () => {
      await page.click('[data-loai="vcard"]');
      await page.click('#nut-mau');
      await choMa();
      const d = await duLieu();
      if (!d.startsWith('BEGIN:VCARD') || !d.includes('FN:Nguyễn Văn A') || !d.includes('N:Nguyễn Văn;A;;;') || !d.includes('TEL;TYPE=CELL:0900000000'))
        throw new Error(d.slice(0, 120));
      await quetThu();
    });
    await kt('VietQR: chuỗi EMVCo đúng tag, CRC16 đúng, công cụ tự đối chiếu, quét lại khớp', async () => {
      await page.click('[data-loai="vietqr"]');
      await page.selectOption('#vq-ngan-hang', '970436');
      await page.fill('#vq-so-tk', '0011001932418');
      await page.fill('#vq-so-tien', '79000');
      await page.fill('#vq-noi-dung', 'Thanh toán đơn 123');
      await choMa();
      await page.waitForFunction(() => document.querySelector('#du-lieu-ma').textContent.startsWith('000201'));
      const d = await duLieu();
      const t = tlv(d);
      const t38 = tlv(t['38'] ?? '');
      const t3801 = tlv(t38['01'] ?? '');
      const sai = [];
      if (t['00'] !== '01') sai.push('00');
      if (t['01'] !== '12') sai.push('01');
      if (t38['00'] !== 'A000000727' || t3801['00'] !== '970436' || t3801['01'] !== '0011001932418' || t38['02'] !== 'QRIBFTTA') sai.push('38');
      if (t['53'] !== '704' || t['54'] !== '79000' || t['58'] !== 'VN') sai.push('53/54/58');
      if (tlv(t['62'] ?? '')['08'] !== 'Thanh toan don 123') sai.push('62');
      if (!d.slice(-8, -4).startsWith('6304') || crc16(d.slice(0, -4)) !== d.slice(-4)) sai.push(`CRC ${d.slice(-4)} ≠ ${crc16(d.slice(0, -4))}`);
      if (sai.length) throw new Error(`sai ${sai.join(', ')}: ${d}`);
      const kiem = await page.innerText('#kiem-vietqr');
      if (!kiem.includes(`CRC ${d.slice(-4)} khớp`) || (await page.getAttribute('#kiem-vietqr', 'data-loi')) !== null) throw new Error(kiem);
      await quetThu();
      await page.fill('#vq-so-tk', '12');
      await page.waitForSelector('#kiem-vietqr[data-loi]');
      await page.fill('#vq-so-tk', '0011001932418');
      await choMa();
    });
    await kt('Email, SMS, Zalo, bản đồ, sự kiện ra đúng định dạng', async () => {
      const mong = { email: /^mailto:ten@example\.com\?subject=/, sms: /^SMSTO:0900000000:/, zalo: /^https:\/\/zalo\.me\/0900000000$/, 'su-kien': /BEGIN:VEVENT[\s\S]*DTSTART:\d{8}T\d{6}Z/ };
      for (const [l, re] of Object.entries(mong)) {
        await page.click(`[data-loai="${l}"]`);
        await page.click('#nut-mau');
        await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#du-lieu-ma').textContent), re.source, { timeout: 5000 }).catch(() => {});
        const d = await duLieu();
        if (!re.test(d)) throw new Error(`${l}: ${d.slice(0, 80)}`);
      }
      await page.click('[data-loai="ban-do"]');
      await page.fill('#bd-toa-do', 'https://www.google.com/maps/place/Ch%E1%BB%A3/@10.7725,106.6980,17z');
      await page.waitForFunction(() => document.querySelector('#du-lieu-ma').textContent.endsWith('query=10.7725,106.698'));
    });
    await kt('Màu nhạt thì có cảnh báo khó quét', async () => {
      await page.click('[data-loai="link"]');
      await page.click('#tab-tk-mau');
      await page.fill('#mau-ma', '#f5f5a0');
      await page.waitForSelector('#canh-bao:visible');
      await page.fill('#mau-ma', '#0e1430');
      await page.waitForSelector('#canh-bao', { state: 'hidden' });
    });
    await kt('Kiểu ô, mắt góc, dải màu, màu mắt riêng: mã vẽ lại và vẫn quét được', async () => {
      const truoc = await page.evaluate(() => document.querySelector('#ma').toDataURL().length);
      await page.click('[data-kieu-to="linear"]');
      await page.waitForSelector('#mau-ma-2:visible');
      await page.check('#mat-rieng');
      await page.click('#tab-tk-kieu');
      await page.click('[data-kieu-o="bo-tron"]');
      await page.click('[data-mat-khung="extra-rounded"]');
      await page.click('[data-mat-tam="dot"]');
      await page.waitForTimeout(500);
      const sau = await page.evaluate(() => document.querySelector('#ma').toDataURL().length);
      if (truoc === sau) throw new Error('ảnh xem trước không đổi');
      await quetThu();
    });
    await kt('Chọn cỡ 2048: PNG ra đúng 2048 × 2048', async () => {
      await page.selectOption('#co-anh', '2048');
      const t = await taiVe(page, '#nut-png');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 2048 || co.cao !== 2048) throw new Error(JSON.stringify(co));
    });
    await kt('Khung có nhãn chữ: PNG rộng 2048, cao hơn; JPG, WebP đúng định dạng; quét vẫn khớp', async () => {
      await page.click('#tab-tk-khung');
      await page.click('[data-khung="nhan"]');
      await page.fill('#chu-khung', 'Quét để xem menu');
      await page.waitForSelector('#ma[data-khung="nhan"]');
      const t = await taiVe(page, '#nut-png');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 2048 || co.cao <= 2048) throw new Error(JSON.stringify(co));
      const j = await readFile((await taiVe(page, '#nut-jpg')).duongDan);
      const w = await readFile((await taiVe(page, '#nut-webp')).duongDan);
      if (j[0] !== 0xff || j[1] !== 0xd8) throw new Error('JPG sai');
      if (w.toString('ascii', 0, 4) !== 'RIFF' || w.toString('ascii', 8, 12) !== 'WEBP') throw new Error('WebP sai');
      const svg = await readFile((await taiVe(page, '#nut-svg')).duongDan, 'utf8');
      if (!svg.includes('Quét để xem menu')) throw new Error('SVG thiếu dòng chữ khung');
      await quetThu();
    });
    await kt('Nâng cao: mức sửa lỗi H, nền trong suốt cho PNG có kênh alpha', async () => {
      await page.click('#tab-tk-nang-cao');
      await page.click('[data-sua-loi="H"]');
      await page.click('#tab-tk-mau');
      await page.check('#nen-trong');
      await page.waitForSelector('#khung-ma[data-trong-suot]');
      const b = await readFile((await taiVe(page, '#nut-png')).duongDan);
      if (b[25] !== 6) throw new Error(`PNG không có alpha (color type ${b[25]})`);
      await page.uncheck('#nen-trong');
    });
    await kt('Lưu mẫu thiết kế, đặt lại mặc định, áp lại mẫu', async () => {
      await page.click('#tab-tk-nang-cao');
      await page.fill('#ten-mau', 'Menu quán');
      await page.click('#nut-luu-mau');
      await page.waitForSelector('[data-ap-mau="Menu quán"]');
      await page.click('#nut-dat-lai');
      if (!(await page.isChecked('input[name="kieu-o"][value="vuong"]')) || (await page.inputValue('#co-anh')) !== '1024') throw new Error('đặt lại chưa về mặc định');
      await page.click('[data-ap-mau="Menu quán"]');
      if (!(await page.isChecked('input[name="kieu-o"][value="bo-tron"]')) || !(await page.isChecked('input[name="khung"][value="nhan"]'))) throw new Error('áp mẫu không đổi kiểu');
    });
    await kt('Tải lại trang: còn loại mã, thiết kế, cỡ ảnh, ngân hàng, mẫu đã lưu', async () => {
      await page.click('[data-loai="vietqr"]');
      await page.selectOption('#vq-ngan-hang', '970422');
      await page.selectOption('#co-anh', '3072');
      await page.waitForTimeout(300);
      await page.reload({ waitUntil: 'networkidle' });
      const sai = [];
      if ((await page.getAttribute('[data-loai="vietqr"]', 'aria-selected')) !== 'true') sai.push('loại');
      if (!(await page.isChecked('input[name="kieu-o"][value="bo-tron"]'))) sai.push('kiểu ô');
      if (!(await page.isChecked('input[name="khung"][value="nhan"]'))) sai.push('khung');
      if ((await page.inputValue('#co-anh')) !== '3072') sai.push('cỡ');
      if ((await page.inputValue('#vq-ngan-hang')) !== '970422') sai.push('ngân hàng');
      if (!(await page.locator('[data-ap-mau="Menu quán"]').count())) sai.push('mẫu');
      if (sai.length) throw new Error(`mất: ${sai.join(', ')}`);
    });
    await kt('Làm mã khác: về trạng thái rỗng', async () => {
      await page.fill('#vq-so-tk', '0123456789');
      await choMa();
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#rong:visible');
      if (!(await page.isDisabled('#nut-png'))) throw new Error('nút tải vẫn bật');
      await page.click('#nut-dat-lai');
    });
  },

  '/nen-anh/': async (page, kt) => {
    const choNenXong = async () => {
      await page.waitForFunction(() => document.querySelector('#tong-ket')?.textContent?.startsWith('Đang nén'), null, { timeout: 5000 }).catch(() => {});
      await page.waitForSelector('#nut-zip:not([disabled])', { timeout: 90000 });
    };
    const moNhom = async (id) => {
      if (!(await page.getAttribute(`#${id}`, 'open').then((v) => v !== null))) await page.click(`#${id} > summary`);
    };
    const taiDong = async (thuTu) => taiVe(page, `#danh-sach .dong:nth-child(${thuTu}) [data-tai]`);
    await kt('Dùng thử mẫu: nén xong 3 ảnh, có số "giảm %"', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#nut-zip:not([disabled])', { timeout: 60000 });
      const dong = await page.locator('#danh-sach .dong').count();
      const giam = await page.locator('#danh-sach [data-giam]:visible').allInnerTexts();
      const tong = await page.innerText('#tong-ket');
      if (dong !== 3 || giam.length < 2 || !/giảm \d+%/.test(tong)) throw new Error(`${dong} dòng, ${giam.join('|')}, "${tong}"`);
    });
    await kt('Khung so sánh trước/sau hiện cả 2 ảnh', async () => {
      await page.waitForSelector('#so-sanh:visible');
      await page.waitForFunction(() => document.querySelector('#xem-sau')?.naturalWidth > 0 && document.querySelector('#xem-goc')?.naturalWidth > 0, null, { timeout: 10000 });
    });
    await kt('Kéo thanh so sánh đổi vị trí chia, 100% phóng và kéo dời được ảnh', async () => {
      await page.locator('#xem').scrollIntoViewIfNeeded();
      const hop = await page.locator('#xem').boundingBox();
      await page.mouse.move(hop.x + hop.width / 2, hop.y + hop.height / 2);
      await page.mouse.down();
      await page.mouse.move(hop.x + hop.width * 0.2, hop.y + hop.height / 2, { steps: 5 });
      await page.mouse.up();
      const chia = await page.getAttribute('#num-chia', 'aria-valuenow');
      if (Math.abs(Number(chia) - 20) > 3) throw new Error(`thanh chia ở ${chia}%`);
      await page.click('button[data-phong="1"]');
      const truoc = await page.$eval('#xem-sau', (i) => ({ w: i.style.width, t: i.style.transform }));
      if (truoc.w !== '1920px') throw new Error(`100% mà rộng ${truoc.w}`);
      await page.mouse.move(hop.x + hop.width * 0.6, hop.y + hop.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(hop.x + hop.width * 0.6 + 120, hop.y + hop.height * 0.5 + 40, { steps: 5 });
      await page.mouse.up();
      const sau = await page.$eval('#xem-sau', (i) => i.style.transform);
      if (sau === truoc.t) throw new Error('kéo không dời ảnh');
      await page.click('button[data-phong="vua"]');
    });
    await kt('Tải 1 ảnh', async () => {
      const t = await taiDong(1);
      if (t.dungLuong < 1000 || !t.ten.endsWith('.jpg')) throw new Error(JSON.stringify(t));
    });
    await kt('Tải tất cả (zip)', async () => {
      const t = await taiVe(page, '#nut-zip');
      const b = await readFile(t.duongDan);
      if (t.ten !== 'anh-da-nen.zip' || b.readUInt32LE(0) !== 0x04034b50) throw new Error(JSON.stringify(t));
    });
    await kt('Đổi sang WebP + rộng 1600: tự nén lại, tên file đổi đuôi', async () => {
      await page.click('#xuat label:has(input[value="image/webp"])');
      await moNhom('gap-co');
      await page.click('[data-be-rong="1600"]');
      await choNenXong();
      const t = await taiDong(1);
      const ghiChu = await page.locator('#danh-sach .dong:first-child [data-trang-thai]').innerText();
      if (!t.ten.endsWith('.webp') || !ghiChu.includes('1600')) throw new Error(`${t.ten} / ${ghiChu}`);
    });
    await kt('Nhập cao tối đa 500: ảnh không cao quá 500 px', async () => {
      await page.fill('#cao-max', '500');
      await choNenXong();
      const ghiChu = await page.locator('#danh-sach .dong:first-child [data-trang-thai]').innerText();
      const m = ghiChu.match(/(\d+) × (\d+) px/);
      if (!m || Number(m[2]) > 500) throw new Error(ghiChu);
      await page.fill('#cao-max', '');
      await choNenXong();
    });
    await kt('Nén theo dung lượng đích 100 KB: cả 3 file ra dưới 100 KB', async () => {
      await moNhom('gap-dich');
      await page.click('[data-dich-nhanh="100"]');
      await choNenXong();
      for (let i = 1; i <= 3; i++) {
        const t = await taiDong(i);
        if (t.dungLuong > 100 * 1024) throw new Error(`${t.ten} nặng ${t.dungLuong} B`);
      }
      const ghiChu = await page.locator('#danh-sach .dong:first-child [data-trang-thai]').innerText();
      if (!ghiChu.includes('Dưới 100 KB')) throw new Error(ghiChu);
    });
    await kt('Tiền tố tên file "shop-" có trong tên file tải về', async () => {
      await moNhom('gap-ten');
      await page.fill('#tien-to', 'shop-');
      await choNenXong();
      const t = await taiDong(1);
      if (!t.ten.startsWith('shop-anh-mau')) throw new Error(t.ten);
    });
    await kt('Tuỳ chọn riêng ảnh thứ 2: xuất PNG, có nhãn "Tuỳ chọn riêng", ảnh khác không đổi', async () => {
      await page.click('#danh-sach .dong:nth-child(2) [data-xem]');
      await moNhom('gap-rieng');
      await page.check('#rieng-bat');
      await page.selectOption('#rieng-kieu', 'image/png');
      await page.waitForSelector('#danh-sach .dong:nth-child(2) [data-rieng]:visible');
      await page.waitForFunction(() => document.querySelector('#danh-sach .dong:nth-child(2) [data-trang-thai]')?.textContent !== 'Đang nén', null, { timeout: 60000 });
      await page.waitForTimeout(400);
      await page.waitForFunction(() => document.querySelector('#danh-sach .dong:nth-child(2) [data-trang-thai]')?.textContent !== 'Đang nén', null, { timeout: 60000 });
      const t2 = await taiDong(2);
      const t1 = await taiDong(1);
      if (!t2.ten.endsWith('.png') || !t1.ten.endsWith('.webp')) throw new Error(`${t2.ten} / ${t1.ten}`);
    });
    await kt('EXIF: mặc định xoá hết; chọn giữ ngày chụp thì JPG còn ngày chụp, không bao giờ còn GPS', async () => {
      // tự làm 1 ảnh JPG có ngày chụp + GPS từ ảnh đã tải
      await page.click('#xuat label:has(input[value="image/jpeg"])');
      await page.uncheck('#bat-dich');
      await choNenXong();
      const goc = await readFile((await taiDong(1)).duongDan);
      const tiff = Buffer.alloc(120);
      tiff.write('MM', 0, 'latin1');
      tiff.writeUInt16BE(42, 2);
      tiff.writeUInt32BE(8, 4);
      tiff.writeUInt16BE(2, 8); // IFD0: 2 mục
      tiff.writeUInt16BE(0x8769, 10); tiff.writeUInt16BE(4, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt32BE(38, 18);
      tiff.writeUInt16BE(0x8825, 22); tiff.writeUInt16BE(4, 24); tiff.writeUInt32BE(1, 26); tiff.writeUInt32BE(56, 30);
      tiff.writeUInt32BE(0, 34);
      tiff.writeUInt16BE(1, 38); // Exif IFD: ngày chụp
      tiff.writeUInt16BE(0x9003, 40); tiff.writeUInt16BE(2, 42); tiff.writeUInt32BE(20, 44); tiff.writeUInt32BE(74, 48);
      tiff.writeUInt32BE(0, 52);
      tiff.writeUInt16BE(1, 56); // GPS IFD
      tiff.writeUInt16BE(0x0000, 58); tiff.writeUInt16BE(1, 60); tiff.writeUInt32BE(4, 62); tiff.writeUInt32BE(0x02020000, 66);
      tiff.writeUInt32BE(0, 70);
      tiff.write('2024:05:01 08:30:00\0', 74, 'latin1');
      const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.alloc(2), Buffer.from('Exif\0\0', 'latin1'), tiff]);
      app1.writeUInt16BE(app1.length - 2, 2);
      const coExif = Buffer.concat([goc.subarray(0, 2), app1, goc.subarray(2)]);
      await page.click('#nut-lam-lai');
      await page.setInputFiles('#tha-anh input[type=file]', { name: 'co-gps.jpg', mimeType: 'image/jpeg', buffer: coExif });
      await page.waitForSelector('#nut-zip:not([disabled])', { timeout: 60000 });
      const xoa = await readFile((await taiDong(1)).duongDan);
      const trangThai = await page.locator('#danh-sach .dong:first-child [data-trang-thai]').innerText();
      if (xoa.includes('Exif') || xoa.includes('2024:05:01')) throw new Error('chế độ xoá hết vẫn còn EXIF');
      if (!trangThai.includes('GPS')) throw new Error(`không báo đã xoá GPS: ${trangThai}`);
      await moNhom('gap-exif');
      await page.click('#gap-exif label:has(input[value="giu"])');
      await choNenXong();
      const giu = await readFile((await taiDong(1)).duongDan);
      if (!giu.includes('2024:05:01 08:30:00')) throw new Error('chế độ giữ mà mất ngày chụp');
      const dauAnh = giu.indexOf(Buffer.from([0xff, 0xda]));
      if (giu.subarray(0, dauAnh).includes(Buffer.from([0x88, 0x25]))) throw new Error('còn thẻ GPS');
    });
    await kt('Tải lại trang: tuỳ chọn còn nguyên; bấm "Đặt lại mặc định" về như cũ', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      const tt = await page.evaluate(() => ({
        kieu: document.querySelector('#xuat input[data-xuat-kieu]:checked')?.value,
        rong: document.querySelector('#rong-max').value,
        tien: document.querySelector('#tien-to').value,
        exif: document.querySelector('input[name="exif"]:checked')?.value,
        dich: document.querySelector('#so-dich').value,
      }));
      if (tt.kieu !== 'image/jpeg' || tt.rong !== '1600' || tt.tien !== 'shop-' || tt.exif !== 'giu' || tt.dich !== '100') throw new Error(JSON.stringify(tt));
      await page.click('#nut-dat-lai');
      await page.waitForFunction(() => document.querySelector('#co-dang-chon')?.textContent?.includes('1200 × 630'), null, { timeout: 3000 }).catch(() => {});
      const sau = await page.evaluate(() => ({
        kieu: document.querySelector('#xuat input[data-xuat-kieu]:checked')?.value,
        rong: document.querySelector('#rong-max').value,
        luu: localStorage.getItem('hpb-cong-cu:nen-anh'),
      }));
      if (sau.kieu !== 'giu' || sau.rong !== '' || sau.luu) throw new Error(JSON.stringify(sau));
    });
    await kt('File hỏng và HEIC không đọc được: báo rõ, không treo', async () => {
      await page.setInputFiles('#tha-anh input[type=file]', [
        { name: 'hong.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('khong phai anh') },
        { name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('khong phai anh') },
      ]);
      await page.waitForFunction(() => document.querySelectorAll('#danh-sach .dong[data-loi]').length === 2, null, { timeout: 60000 });
      const loi = await page.locator('#danh-sach .dong[data-loi] [data-trang-thai]').allInnerTexts();
      if (loi.length !== 2 || !loi.some((l) => l.includes('HEIC'))) throw new Error(loi.join(' | '));
    });
    await kt('Làm ảnh khác: về trạng thái rỗng', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#ket-qua', { state: 'hidden' });
      await page.waitForSelector('#nut-mau:visible');
    });
  },

  '/doi-co-anh/': async (page, kt) => {
    const moGap = async (id) => {
      if (!(await page.getAttribute(id, 'open').then((v) => v !== null))) await page.click(`${id} > summary`);
    };
    const chonDinhDang = async (kieu) => {
      await moGap('#gap-xuat');
      await page.click(`#xuat label:has(input[value="${kieu}"])`);
    };
    const anhXemTruoc = () => page.evaluate(() => document.querySelector('#khung-ve').toDataURL());
    await kt('Dùng thử mẫu: hiện khung xem trước', async () => {
      await page.click('#nut-mau');
      await page.waitForSelector('#cot-trai:visible', { timeout: 30000 });
      const co = await page.innerText('#co-dang-chon');
      if (!co.includes('1200 × 630')) throw new Error(co);
    });
    await kt('Chọn mẫu Story, kéo ảnh, phóng to', async () => {
      await page.click('[data-mau="story"]');
      await page.waitForFunction(() => document.querySelector('#co-dang-chon')?.textContent?.includes('1080 × 1920'));
      const truoc = await page.evaluate(() => document.querySelector('#khung-ve').toDataURL().length);
      const h = await page.locator('#khung-ve').boundingBox();
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
      await page.mouse.down();
      await page.mouse.move(h.x + h.width / 2 - 60, h.y + h.height / 2, { steps: 5 });
      await page.mouse.up();
      await page.fill('#phong', '160');
      await page.waitForTimeout(150);
      const sau = await page.evaluate(() => document.querySelector('#khung-ve').toDataURL().length);
      if (truoc === sau) throw new Error('ảnh xem trước không đổi');
    });
    await kt('Tải PNG đúng cỡ 1080 × 1920', async () => {
      await chonDinhDang('image/png');
      const t = await taiVe(page, '#nut-tai');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 1080 || co.cao !== 1920 || !t.ten.endsWith('-1080x1920.png')) throw new Error(JSON.stringify({ ten: t.ten, co }));
    });
    await kt('Xoay phải, lật ngang, lật dọc đều đổi ảnh xem trước', async () => {
      for (const nut of ['#nut-xoay-phai', '#nut-lat-ngang', '#nut-lat-doc', '#nut-xoay-trai']) {
        const truoc = await anhXemTruoc();
        await page.click(nut);
        await page.waitForTimeout(120);
        if ((await anhXemTruoc()) === truoc) throw new Error(`${nut} không đổi ảnh`);
      }
      if ((await page.getAttribute('#nut-lat-ngang', 'aria-pressed')) !== 'true') throw new Error('nút lật ngang không bật');
    });
    await kt('Chế độ vừa khung + nền mờ, tải JPG', async () => {
      await chonDinhDang('image/jpeg');
      await page.click('[data-che-do="vua"]');
      await page.waitForSelector('#o-nen:visible');
      await page.click('[data-nen="mau"]');
      await page.click('[data-nen="mo"]');
      const t = await taiVe(page, '#nut-tai');
      const b = await readFile(t.duongDan);
      if (!t.ten.endsWith('1080x1920.jpg') || b[0] !== 0xff || b[1] !== 0xd8 || t.dungLuong < 5000) throw new Error(JSON.stringify(t));
    });
    await kt('Nền dải màu, viền, bo góc: góc khung trong suốt', async () => {
      await page.click('[data-nen="dai"]');
      await page.waitForSelector('#o-dai-mau:visible');
      await moGap('#gap-vien');
      await page.fill('#do-vien', '4');
      await page.fill('#bo-goc', '20');
      await page.waitForTimeout(150);
      const goc = await page.evaluate(() => document.querySelector('#khung-ve').getContext('2d').getImageData(1, 1, 1, 1).data[3]);
      if (goc !== 0) throw new Error(`alpha góc ${goc}`);
      await page.fill('#bo-goc', '0');
      await page.fill('#do-vien', '0');
    });
    await kt('Cỡ tuỳ chỉnh 1500 × 500, nhập sai thì báo lỗi', async () => {
      await page.click('[data-mau="tuy-chinh"]');
      await page.fill('#tc-rong', '1500');
      await page.fill('#tc-cao', '500');
      await chonDinhDang('image/png');
      const t = await taiVe(page, '#nut-tai');
      const co = await coPng(t.duongDan);
      if (!co || co.rong !== 1500 || co.cao !== 500) throw new Error(JSON.stringify(co));
      await page.fill('#tc-cao', '99999');
      await page.waitForSelector('#loi:visible');
      await page.fill('#tc-cao', '500');
      await page.waitForSelector('#loi', { state: 'hidden' });
    });
    await kt('Cỡ theo cm ở 300 dpi: 10 × 15 cm ra 1181 × 1772 px, file PNG ghi 300 dpi', async () => {
      await page.selectOption('#don-vi', 'cm');
      await page.selectOption('#dpi', '300');
      await page.fill('#tc-rong', '10');
      await page.fill('#tc-cao', '15');
      await page.waitForFunction(() => document.querySelector('#co-dang-chon')?.textContent?.includes('1181 × 1772'));
      const t = await taiVe(page, '#nut-tai');
      const b = await readFile(t.duongDan);
      const i = b.indexOf('pHYs');
      const ppm = i > 0 ? b.readUInt32BE(i + 4) : 0;
      if (b.readUInt32BE(16) !== 1181 || Math.abs(ppm - 11811) > 1) throw new Error(`rộng ${b.readUInt32BE(16)}, pHYs ${ppm}`);
      await page.selectOption('#don-vi', 'px');
      await page.fill('#tc-rong', '1500');
      await page.fill('#tc-cao', '500');
    });
    await kt('3 ảnh × 3 cỡ đã đánh dấu: zip đúng 9 file, tên có cỡ', async () => {
      const b64 = await page.evaluate(() =>
        ['#b04a5a', '#3a7a5c'].map((m, i) => {
          const cv = document.createElement('canvas');
          cv.width = 900 + i * 300;
          cv.height = 700;
          const c = cv.getContext('2d');
          c.fillStyle = m;
          c.fillRect(0, 0, cv.width, cv.height);
          return cv.toDataURL('image/jpeg', 0.9).split(',')[1];
        }),
      );
      await page.setInputFiles('#them-anh', b64.map((b, i) => ({ name: `thu-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b, 'base64') })));
      await page.waitForFunction(() => document.querySelectorAll('#dai-anh button').length === 3);
      await chonDinhDang('image/jpeg');
      for (const ma of ['bai-vuong', 'story', 'x-bia']) await page.check(`[data-chon-co="${ma}"]`);
      await page.waitForSelector('#chip-co button');
      const t = await taiVe(page, '#nut-zip');
      const { unzipSync } = await import('fflate');
      const ten = Object.keys(unzipSync(new Uint8Array(await readFile(t.duongDan))));
      const dungCo = ten.filter((x) => /-(1080x1080|1080x1920|1500x500)\.jpg$/.test(x)).length;
      if (t.ten !== 'anh-doi-co.zip' || ten.length !== 9 || dungCo !== 9) throw new Error(`${t.ten}: ${ten.join(', ')}`);
    });
    await kt('Tuỳ chọn còn sau khi tải lại trang, "Đặt lại mặc định" xoá hết', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      const tt = await page.evaluate(() => ({
        co: document.querySelectorAll('[data-chon-co]:checked').length,
        cheDo: document.querySelector('input[name="che-do"]:checked')?.value,
        nen: document.querySelector('input[name="nen"]:checked')?.value,
        kieu: document.querySelector('#xuat input[data-xuat-kieu]:checked')?.value,
        xem: document.querySelector('#co-xem').value,
      }));
      if (tt.co !== 3 || tt.cheDo !== 'vua' || tt.nen !== 'dai' || tt.kieu !== 'image/jpeg' || tt.xem !== 'tuy-chinh') throw new Error(JSON.stringify(tt));
      await page.click('#nut-mau');
      await page.waitForSelector('#cot-trai:visible', { timeout: 30000 });
      if (!(await page.innerText('#co-dang-chon')).includes('1500 × 500')) throw new Error('không nhớ cỡ đang xem');
      await page.click('#nut-dat-lai');
      await page.waitForFunction(() => document.querySelector('#co-dang-chon')?.textContent?.includes('1200 × 630'), null, { timeout: 3000 }).catch(() => {});
      const sau = await page.evaluate(() => ({
        co: document.querySelectorAll('[data-chon-co]:checked').length,
        cheDo: document.querySelector('input[name="che-do"]:checked')?.value,
        chu: document.querySelector('#co-dang-chon').textContent,
      }));
      if (sau.co !== 0 || sau.cheDo !== 'lap' || !sau.chu.includes('1200 × 630')) throw new Error(JSON.stringify(sau));
    });
    await kt('File hỏng: báo lỗi dễ hiểu', async () => {
      await page.click('#nut-lam-lai');
      await page.waitForSelector('#man-rong:visible');
      await page.setInputFiles('#tha-anh input[type=file]', { name: 'hong.png', mimeType: 'image/png', buffer: Buffer.from('x') });
      await page.waitForSelector('#loi:visible');
    });
  },
};

const browser = await chromium.launch();
try {
  for (const khung of KHUNG) {
    // CHI_KIEM=/dem-ky-tu/,/tao-ma-qr/ để chỉ chạy vài trang khi đang sửa
    for (const [duongDan, luong] of Object.entries(LUONG).filter(([d]) => !process.env.CHI_KIEM || process.env.CHI_KIEM.split(',').includes(d))) {
      const context = await browser.newContext({
        viewport: { width: khung.width, height: khung.height },
        acceptDownloads: true,
        permissions: ['clipboard-read', 'clipboard-write'],
        hasTouch: khung.width < 500,
        deviceScaleFactor: khung.width < 500 ? 2 : 1,
      });
      const page = await context.newPage();
      const loiConsole = [];
      const hong = [];
      page.on('console', (m) => m.type() === 'error' && loiConsole.push(m.text()));
      page.on('pageerror', (e) => loiConsole.push(String(e)));
      page.on('requestfailed', (r) => hong.push(`${r.failure()?.errorText} ${r.url()}`));
      page.on('response', (r) => r.status() >= 400 && hong.push(`${r.status()} ${r.url()}`));

      const kt = async (viec, ham) => {
        try {
          await ham();
          ghi(duongDan, khung.ten, viec, true);
        } catch (e) {
          ghi(duongDan, khung.ten, viec, false, String(e.message ?? e).split('\n')[0].slice(0, 160));
        }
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
      if (duongDan !== '/') {
        await kt('Có JSON-LD FAQPage (5 câu) và SoftwareApplication giá 0', async () => {
          const ds = await page.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)));
          const faq = ds.find((x) => x['@type'] === 'FAQPage');
          const app = ds.find((x) => x['@type'] === 'SoftwareApplication');
          if (faq?.mainEntity?.length !== 5 || app?.offers?.price !== '0') throw new Error('thiếu hoặc sai JSON-LD');
          if ((await page.locator('details.hoi-dap').count()) !== 5) throw new Error('không đủ 5 thẻ details');
        });
        await kt('Khối công cụ nằm trong màn hình đầu', async () => {
          const y = await page.evaluate(() => document.querySelector('[data-cong-cu]').getBoundingClientRect().top);
          if (y > khung.height * 0.5) throw new Error(`khối công cụ bắt đầu ở ${Math.round(y)}px`);
        });
      }
      await khongCuonNgang('lúc mới mở');
      const nutThap = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('main button, main a.nut, main input:not([type=file]):not([type=range]), main select, main textarea, header a')]
            // ô tích, nút chọn tròn: vùng bấm là nhãn bọc ngoài nên đo nhãn
            .map((e) => (e.matches('input[type=checkbox], input[type=radio]') ? (e.closest('label') ?? e) : e))
            .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5)
            .map((e) => `${(e.textContent || e.id || e.tagName).trim().slice(0, 20)}=${Math.round(e.getBoundingClientRect().height)}`),
        );
      await luong(page, kt);
      await khongCuonNgang('sau khi dùng');
      if (khung.width < 500) {
        await kt('Nút và ô nhập cao ≥ 44px', async () => {
          const thap = await nutThap();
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
      await context.close();
    }
  }

  // Trang 404 và các file tĩnh phải có
  const context = await browser.newContext();
  const page = await context.newPage();
  const kt = async (viec, ham) => {
    try {
      await ham();
      ghi('khác', '-', viec, true);
    } catch (e) {
      ghi('khác', '-', viec, false, String(e.message ?? e).slice(0, 160));
    }
  };
  await kt('Đường dẫn lạ trả trang 404 tiếng Việt', async () => {
    const r = await page.goto(GOC + '/khong-co-trang-nay/');
    const h1 = await page.innerText('h1');
    if (r.status() !== 404 || !h1.includes('Không tìm thấy')) throw new Error(`${r.status()} ${h1}`);
  });
  for (const f of ['/robots.txt', '/sitemap-index.xml', '/sitemap-0.xml', '/logo/icon-app-nen-navy.svg', '/og.png']) {
    await kt(`Có ${f}`, async () => {
      const r = await fetch(GOC + f);
      if (!r.ok) throw new Error(String(r.status));
    });
  }
  await kt('Trang ghi nguồn: mở được, đủ các nhóm, link nguồn mở tab mới, chân trang có link tới', async () => {
    const r = await page.goto(GOC + '/ghi-nguon/');
    const h1 = await page.innerText('h1');
    const link = await page.$$eval('main .bang a', (ds) => ds.map((a) => ({ href: a.href, moi: a.target === '_blank' })));
    const chu = await page.innerText('main');
    const thieu = ['Piper', 'VAIS-1000', 'CC BY 4.0', 'eSpeak NG', 'GPL-3.0', '@ffmpeg/core', 'GPL-2.0', 'lamejs', 'LGPL-3.0', 'Whisper', 'Transformers.js', 'ONNX Runtime Web', 'ORMBG', 'Montserrat', 'Phosphor Icons', 'qr-code-styling', 'fflate'].filter((c) => !chu.includes(c));
    const title = await page.title();
    const moTa = await page.getAttribute('meta[name="description"]', 'content');
    if (r.status() !== 200 || !h1.includes('Ghi nguồn') || link.length < 25 || link.some((l) => !l.href.startsWith('https://') || !l.moi) || thieu.length || title.length > 60 || moTa.length > 160)
      throw new Error(`${r.status()} ${h1}, ${link.length} link, thiếu: ${thieu.join(', ')}, title ${title.length}, mô tả ${moTa.length}`);
    if (/imgly|AGPL/i.test(chu)) throw new Error('còn nhắc thư viện AGPL đã gỡ');
    for (const rong of [375, 1280]) {
      await page.setViewportSize({ width: rong, height: 800 });
      const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (tran > 0) throw new Error(`cuộn ngang ${tran}px ở khung ${rong}`);
    }
    await page.goto(GOC + '/');
    const chan = await page.getAttribute('footer a[href$="ghi-nguon/"]', 'href');
    if (!chan) throw new Error('chân trang thiếu link ghi nguồn');
  });
  await kt('Không file nào trong dist nặng quá 20 MB (giới hạn của Cloudflare là 25 MiB mỗi file)', async () => {
    const goc = new URL('./dist/', import.meta.url).pathname;
    let lon = { ten: '', co: 0 };
    for (const ten of await readdir(goc, { recursive: true })) {
      const tt = await stat(path.join(goc, ten));
      if (tt.isFile() && tt.size > lon.co) lon = { ten, co: tt.size };
    }
    console.log(`File lớn nhất trong dist: ${lon.ten} (${(lon.co / 1024 / 1024).toFixed(2)} MB)`);
    if (lon.co > 20 * 1024 * 1024) throw new Error(`${lon.ten} nặng ${(lon.co / 1024 / 1024).toFixed(1)} MB`);
  });
  // trang con của công cụ (ví dụ tài liệu API giọng đọc) cũng có trong sitemap
  const SO_TRANG_CON = Object.values(BAN_DO_BUILD.trangCon ?? {}).flat().length;
  await kt(`Sitemap có đủ trang chủ + ${SO_CONG_CU} công cụ + ${SO_TRANG_CON} trang con + trang ghi nguồn`, async () => {
    const xml = await (await fetch(GOC + '/sitemap-0.xml')).text();
    const n = (xml.match(/<loc>/g) ?? []).length;
    if (n !== SO_CONG_CU + 2 + SO_TRANG_CON || !xml.includes('https://congcu.hmarketing.vn/nen-anh/') || !xml.includes('https://congcu.hmarketing.vn/ghi-nguon/')) throw new Error(`${n} đường dẫn`);
  });
  await kt('Không nạp gì từ tên miền ngoài (font, script)', async () => {
    const ngoai = [];
    page.on('request', (r) => !r.url().startsWith(GOC) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && ngoai.push(r.url()));
    for (const d of Object.keys(LUONG)) await page.goto(GOC + d, { waitUntil: 'networkidle' });
    if (ngoai.length) throw new Error(ngoai.slice(0, 3).join(' | '));
  });
  await context.close();

  // Worker chia subdomain: chạy thử bằng ASSETS giả, không cần wrangler
  const { default: worker } = await import('./worker/index.js');
  const banDo = JSON.parse(await readFile(new URL('./worker/ban-do.json', import.meta.url), 'utf8'));
  const env = { ASSETS: { fetch: async (r) => new Response(new URL(r.url).pathname) } };
  const goi = async (url) => {
    const r = await worker.fetch(new Request(url, { redirect: 'manual' }), env);
    return { ma: r.status, noiDung: r.status < 300 ? await r.text() : r.headers.get('location') };
  };
  const mong = async (url, ma, noiDung) => {
    const r = await goi(url);
    if (r.ma !== ma || r.noiDung !== noiDung) throw new Error(`${url} → ${r.ma} ${r.noiDung}, mong ${ma} ${noiDung}`);
  };
  await kt(`Bảng tên miền của Worker có đủ ${SO_CONG_CU} công cụ, khớp cong-cu.ts`, async () => {
    const n = Object.keys(banDo.tenMien).length;
    if (n !== SO_CONG_CU || banDo.tenMien['nenanh.hmarketing.vn'] !== 'nen-anh' || banDo.danhMuc !== 'congcu.hmarketing.vn')
      throw new Error(`${n} tên miền`);
  });
  await kt('Worker: "/" và đường dẫn thường trên subdomain trả trang của công cụ', async () => {
    await mong('https://nenanh.hmarketing.vn/', 200, '/nen-anh/');
    await mong('https://maqr.hmarketing.vn/?nguon=fb', 200, '/tao-ma-qr/');
    await mong('https://demchu.hmarketing.vn/bat-ky/', 200, '/dem-ky-tu/');
  });
  await kt('Worker: file tĩnh trả nguyên trên mọi tên miền', async () => {
    await mong('https://nenanh.hmarketing.vn/_astro/a.css', 200, '/_astro/a.css');
    await mong('https://coanh.hmarketing.vn/logo/logo-ngang-mau.svg', 200, '/logo/logo-ngang-mau.svg');
    await mong('https://coanh.hmarketing.vn/robots.txt', 200, '/robots.txt');
    await mong('https://congcu.hmarketing.vn/sitemap-index.xml', 200, '/sitemap-index.xml');
  });
  await kt('Worker: congcu.hmarketing.vn/<slug>/ chuyển 301 sang subdomain, trang chủ giữ nguyên', async () => {
    await mong('https://congcu.hmarketing.vn/nen-anh/', 301, 'https://nenanh.hmarketing.vn/');
    await mong('https://congcu.hmarketing.vn/doi-co-anh', 301, 'https://coanh.hmarketing.vn/');
    await mong('https://congcu.hmarketing.vn/', 200, '/');
    await mong('https://congcu.hmarketing.vn/khong-co/', 200, '/khong-co/');
  });
  await kt(`Worker: cả ${SO_CONG_CU} công cụ đã mở, subdomain nào cũng trả trang công cụ (không còn chuyển 302)`, async () => {
    if (banDo.sanSang.length !== SO_CONG_CU) throw new Error(`${banDo.sanSang.length} công cụ sẵn sàng`);
    for (const [tenMien, slug] of Object.entries(banDo.tenMien)) await mong(`https://${tenMien}/`, 200, `/${slug}/`);
  });
  await kt('Worker: trang ghi nguồn mở được trên congcu.hmarketing.vn, không bị chuyển hướng', async () => {
    await mong('https://congcu.hmarketing.vn/ghi-nguon/', 200, '/ghi-nguon/');
    await mong('https://congcu.hmarketing.vn/ghi-nguon', 200, '/ghi-nguon');
  });
} finally {
  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid);
    } catch {
      preview.kill();
    }
  }
}

// In bảng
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
