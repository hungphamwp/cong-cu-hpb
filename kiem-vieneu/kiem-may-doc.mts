// Chạy máy đọc VieNeu bản JS (onnxruntime-web WASM) trong Node, so mã khung tham lam với bản Python.
// node --experimental-transform-types kiem-vieneu/kiem-may-doc.mts [fp32|int8]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import * as ort from 'onnxruntime-web';
import { SeaG2p, giaiNenGzip } from '../src/lib/vieneu/g2p.ts';
import { MayDocVieNeu, LAY_MAU_MAC_DINH, TAN_SO } from '../src/lib/vieneu/may-doc.ts';

const dcx = (process.argv[2] ?? 'fp32') as 'fp32' | 'int8';
const goc = new URL('../', import.meta.url).pathname;
const HF = `${process.env.HOME}/.cache/huggingface/hub`;
function duongCache(kho: string, duong: string) {
  const d = `${HF}/models--${kho.replace('/', '--')}`;
  const ref = readFileSync(`${d}/refs/main`, 'utf8').trim();
  return `${d}/snapshots/${ref}/${duong}`;
}
ort.env.wasm.numThreads = 1;
const g2p = await SeaG2p.tao(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p.wasm'), await giaiNenGzip(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p_vi.gzbin')));
let t = performance.now();
const may = await MayDocVieNeu.tao({ ort: ort as never, g2p, doChinhXac: dcx, layTep: async (k, d) => new Uint8Array(readFileSync(duongCache(k, d))) });
console.log(`nạp mô hình ${dcx}: ${((performance.now() - t) / 1000).toFixed(1)} giây, RSS ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
// giong.json chỉ còn danh sách nhẹ; emb + codes mỗi giọng nằm ở du-lieu/<mã>.json
const giongDs = JSON.parse(readFileSync(goc + 'public/giong-doc/vieneu/giong.json', 'utf8')).ds.map((g: { ma: string }) => ({
  ...g,
  ...JSON.parse(readFileSync(goc + `public/giong-doc/vieneu/du-lieu/${g.ma}.json`, 'utf8')),
}));
const ref = JSON.parse(readFileSync(goc + `kiem-vieneu/tham-lam-${dcx}.json`, 'utf8'));
for (const r of ref) {
  const gi = giongDs.find((x: { ten: string }) => x.ten === r.giong);
  t = performance.now();
  const khung = await may.sinhKhung(r.ph, gi, { ...LAY_MAU_MAC_DINH, temperature: 0 }, 300);
  const tSinh = (performance.now() - t) / 1000;
  t = performance.now();
  const wav = await may.giaiMa(khung);
  const tMa = (performance.now() - t) / 1000;
  const a = khung.map((k) => Array.from(k));
  let giong = 0;
  for (let i = 0; i < Math.min(a.length, r.codes.length); i++) for (let c = 0; c < 16; c++) if (a[i][c] === r.codes[i][c]) giong++;
  const tong = Math.max(a.length, r.codes.length) * 16;
  let rms = 0;
  for (const v of wav) rms += v * v;
  rms = Math.sqrt(rms / wav.length);
  console.log(`${r.giong}: khung JS ${a.length} / Python ${r.codes.length}, mã trùng ${((100 * giong) / tong).toFixed(1)}%, RMS ${rms.toFixed(4)} / ${r.wav_rms.toFixed(4)}, sinh ${tSinh.toFixed(2)} giây + giải mã ${tMa.toFixed(2)} giây cho ${(wav.length / TAN_SO).toFixed(2)} giây âm`);
}
// đọc thật 1 câu có lấy mẫu, ghi wav để nghe/whisper
const gi = giongDs.find((x: { ten: string }) => x.ten === 'Thái Sơn');
t = performance.now();
const w = await may.doc('Xin chào, đây là giọng đọc thử của bộ công cụ làm nội dung miễn phí.', gi);
const tx = (performance.now() - t) / 1000;
console.log(`đọc có lấy mẫu: ${tx.toFixed(2)} giây xử lý / ${(w.length / TAN_SO).toFixed(2)} giây âm = ${(tx / (w.length / TAN_SO)).toFixed(2)}x`);
const pcm = new Int16Array(w.length);
for (let i = 0; i < w.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(w[i] * 32767)));
const dau = Buffer.alloc(44);
dau.write('RIFF', 0); dau.writeUInt32LE(36 + pcm.byteLength, 4); dau.write('WAVEfmt ', 8); dau.writeUInt32LE(16, 16); dau.writeUInt16LE(1, 20); dau.writeUInt16LE(1, 22);
dau.writeUInt32LE(TAN_SO, 24); dau.writeUInt32LE(TAN_SO * 2, 28); dau.writeUInt16LE(2, 32); dau.writeUInt16LE(16, 34); dau.write('data', 36); dau.writeUInt32LE(pcm.byteLength, 40);
writeFileSync(`/private/tmp/claude-501/s/063105791133/scratchpad/node-${dcx}.wav`, Buffer.concat([dau, Buffer.from(pcm.buffer)]));
await may.giaiPhong();
