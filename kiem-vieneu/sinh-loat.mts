// Sinh hàng loạt câu bằng máy đọc JS trong Node để so fp32/int8 bằng whisper.
// node --experimental-transform-types kiem-vieneu/sinh-loat.mts <fp32|int8> <thư mục ra>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import * as ort from 'onnxruntime-web';
import { SeaG2p, giaiNenGzip } from '../src/lib/vieneu/g2p.ts';
import { MayDocVieNeu, TAN_SO } from '../src/lib/vieneu/may-doc.ts';

const dcx = process.argv[2] as 'fp32' | 'int8';
const ra = process.argv[3];
mkdirSync(ra, { recursive: true });
const goc = new URL('../', import.meta.url).pathname;
const HF = `${process.env.HOME}/.cache/huggingface/hub`;
const duongCache = (kho: string, duong: string) => {
  const d = `${HF}/models--${kho.replace('/', '--')}`;
  return `${d}/snapshots/${readFileSync(`${d}/refs/main`, 'utf8').trim()}/${duong}`;
};
let hat = 12345;
const ngauNhien = () => ((hat = (hat * 1103515245 + 12345) % 2147483648), hat / 2147483648);
const g2p = await SeaG2p.tao(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p.wasm'), await giaiNenGzip(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p_vi.gzbin')));
const may = await MayDocVieNeu.tao({ ort: ort as never, g2p, doChinhXac: dcx, ngauNhien, layTep: async (k, d) => new Uint8Array(readFileSync(duongCache(k, d))) });
// giong.json chỉ còn danh sách nhẹ; emb + codes mỗi giọng nằm ở du-lieu/<mã>.json
const giongDs = JSON.parse(readFileSync(goc + 'public/giong-doc/vieneu/giong.json', 'utf8')).ds.map((g: { ma: string }) => ({
  ...g,
  ...JSON.parse(readFileSync(goc + `public/giong-doc/vieneu/du-lieu/${g.ma}.json`, 'utf8')),
}));
const cau = JSON.parse(readFileSync(goc + 'kiem-vieneu/cau-whisper.json', 'utf8')) as string[];
const giong = (process.env.GIONG ?? 'Trúc Ly,Thái Sơn,Quang Sơn,Mai Anh,Hải Đăng').split(',');
const bang: unknown[] = [];
for (const ten of giong) {
  const gi = giongDs.find((x: { ten: string }) => x.ten === ten);
  for (let i = 0; i < cau.length; i++) {
    const t = performance.now();
    const w = await may.doc(cau[i], gi);
    const giay = (performance.now() - t) / 1000;
    const pcm = new Int16Array(w.length);
    for (let k = 0; k < w.length; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(w[k] * 32767)));
    const dau = Buffer.alloc(44);
    dau.write('RIFF', 0); dau.writeUInt32LE(36 + pcm.byteLength, 4); dau.write('WAVEfmt ', 8); dau.writeUInt32LE(16, 16); dau.writeUInt16LE(1, 20); dau.writeUInt16LE(1, 22);
    dau.writeUInt32LE(TAN_SO, 24); dau.writeUInt32LE(TAN_SO * 2, 28); dau.writeUInt16LE(2, 32); dau.writeUInt16LE(16, 34); dau.write('data', 36); dau.writeUInt32LE(pcm.byteLength, 40);
    const tep = `${ra}/${dcx}-${gi.ma}-${i}.wav`;
    writeFileSync(tep, Buffer.concat([dau, Buffer.from(pcm.buffer)]));
    bang.push({ tep, giong: ten, cau: cau[i], giayXuLy: giay, giayAm: w.length / TAN_SO });
    console.log(`${ten} câu ${i}: ${giay.toFixed(2)} giây / ${(w.length / TAN_SO).toFixed(2)} giây âm`);
  }
}
writeFileSync(`${ra}/${dcx}.json`, JSON.stringify(bang, null, 1));
