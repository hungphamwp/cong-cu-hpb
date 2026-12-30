// So nhân bản giọng bản JS với bản Python: độ giống x-vector (cosine) và tỉ lệ mã giọng mẫu trùng.
import { readFileSync } from 'node:fs';
import * as ort from 'onnxruntime-web';
import { SeaG2p, giaiNenGzip } from '../src/lib/vieneu/g2p.ts';
import { MayDocVieNeu } from '../src/lib/vieneu/may-doc.ts';
import { catLangHaiDau } from '../src/lib/vieneu/xu-ly-am.ts';

const goc = new URL('../', import.meta.url).pathname;
const HF = `${process.env.HOME}/.cache/huggingface/hub`;
const duongCache = (kho: string, duong: string) => {
  const d = `${HF}/models--${kho.replace('/', '--')}`;
  return `${d}/snapshots/${readFileSync(`${d}/refs/main`, 'utf8').trim()}/${duong}`;
};
function docWav(b: Buffer): { x: Float32Array; sr: number } {
  let p = 12;
  let sr = 0;
  let kenh = 1;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4);
    const n = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      kenh = b.readUInt16LE(p + 10);
      sr = b.readUInt32LE(p + 12);
    }
    if (id === 'data') {
      const s = new Int16Array(b.buffer.slice(b.byteOffset + p + 8, b.byteOffset + p + 8 + n));
      const x = new Float32Array(s.length / kenh);
      for (let i = 0; i < x.length; i++) x[i] = s[i * kenh] / 32768;
      return { x, sr };
    }
    p += 8 + n;
  }
  throw new Error('wav hỏng');
}
const g2p = await SeaG2p.tao(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p.wasm'), await giaiNenGzip(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p_vi.gzbin')));
const may = await MayDocVieNeu.tao({ ort: ort as never, g2p, doChinhXac: 'fp32', layTep: async (k, d) => new Uint8Array(readFileSync(duongCache(k, d))) });
const { x, sr } = docWav(readFileSync(goc + 'kiem-vieneu/giong-mau-doan.wav'));
const ref = JSON.parse(readFileSync(goc + 'kiem-vieneu/nhan-ban-python.json', 'utf8'));
console.log(`cắt lặng: JS ${catLangHaiDau(x).length} mẫu / Python ${ref.cat[1]} mẫu (gốc ${ref.cat[0]})`);
for (const kn of [false, true]) {
  const t = performance.now();
  const r = await may.nhanBan(x, sr, kn);
  const p = ref[kn ? 'kn' : 'tho'];
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < 192; i++) {
    ab += r.emb[i] * p.emb[i];
    aa += r.emb[i] ** 2;
    bb += p.emb[i] ** 2;
  }
  const pc = p.codes.flat();
  let trung = 0;
  for (let i = 0; i < Math.min(pc.length, r.codes.length); i++) if (pc[i] === r.codes[i]) trung++;
  let trung0 = 0;
  for (let i = 0; i < Math.min(pc.length, r.codes.length); i += 16) if (pc[i] === r.codes[i]) trung0++;
  console.log(`${kn ? 'có khử nhiễu' : 'không khử nhiễu'}: cosine x-vector ${(ab / Math.sqrt(aa * bb)).toFixed(4)}, khung ${r.codes.length / 16}/${pc.length / 16}, mã trùng ${((100 * trung) / pc.length).toFixed(1)}%, mã kênh 0 trùng ${((100 * trung0 * 16) / pc.length).toFixed(1)}%, ${((performance.now() - t) / 1000).toFixed(1)} giây`);
}
