// Phục vụ file mô hình Hugging Face từ ~/.cache/huggingface cho bài kiểm trình duyệt.
// Playwright route.fulfill mã hoá base64 cả file nên không gửi nổi file 415 MB: ở đây trả lời chuyển hướng 302
// sang 1 máy chủ nhỏ trên máy (đọc dần từ ổ đĩa), trình duyệt tự đi theo và vẫn lưu theo địa chỉ Hugging Face gốc.
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { createReadStream, existsSync, statSync } from 'node:fs';

const GOC_HF = path.join(os.homedir(), '.cache', 'huggingface', 'hub');
export const MAU_HF = /^https:\/\/huggingface\.co\/(pnnbao-ump\/VieNeu-TTS-v3-Turbo|OpenMOSS-Team\/MOSS-Audio-Tokenizer-Nano-ONNX)\/resolve\/([^/]+)\/(.+)$/;
const duongTep = (kho, ban, tep) => path.join(GOC_HF, `models--${kho.replace('/', '--')}`, 'snapshots', ban, decodeURIComponent(tep));

export async function batPhucVuHF() {
  let soTep = 0;
  const may = http.createServer((yc, tl) => {
    const [, kho, ban, ...tep] = decodeURIComponent(new URL(yc.url, 'http://x').pathname).split('/').slice(1).join('/').match(/^(.+?\/.+?)\/(.+?)\/(.+)$/) ?? [];
    const d = kho && duongTep(kho, ban, tep.join('/'));
    if (yc.method === 'OPTIONS') {
      tl.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      return tl.end();
    }
    if (!d || !existsSync(d)) {
      tl.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
      return tl.end();
    }
    soTep++;
    tl.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/octet-stream', 'Content-Length': statSync(d).size });
    createReadStream(d).pipe(tl);
  });
  await new Promise((x) => may.listen(0, '127.0.0.1', x));
  const cong = may.address().port;
  /** gắn vào context Playwright: chỉ chuyển hướng file có sẵn trong bộ nhớ đệm, còn lại đi mạng như thường */
  const gan = (ctx) =>
    ctx.route(MAU_HF, (r) => {
      const [, kho, ban, tep] = r.request().url().match(MAU_HF);
      if (!existsSync(duongTep(kho, ban, tep))) return r.continue();
      return r.fulfill({ status: 302, headers: { Location: `http://127.0.0.1:${cong}/${kho}/${ban}/${tep}`, 'Access-Control-Allow-Origin': '*' } });
    });
  return { gan, dong: () => may.close(), soTep: () => soTep };
}
