// So khớp bộ phiên âm sea-g2p (WASM) + chia đoạn + tokenizer của bản trình duyệt với bản Python.
// Chạy: node --experimental-transform-types kiem-vieneu/kiem-g2p.mts
import { readFileSync, writeFileSync } from 'node:fs';
import { SeaG2p, giaiNenGzip } from '../src/lib/vieneu/g2p.ts';
import { chiaDoanV3, phienAmDoan, tranKhung } from '../src/lib/vieneu/chia-doan.ts';
import { TokenizerBpe } from '../src/lib/vieneu/tokenizer.ts';

const goc = new URL('../', import.meta.url).pathname;
const t0 = performance.now();
const g = await SeaG2p.tao(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p.wasm'), await giaiNenGzip(readFileSync(goc + 'public/giong-doc/vieneu/sea_g2p_vi.gzbin')));
console.log(`nạp g2p: ${((performance.now() - t0) / 1000).toFixed(2)} giây`);
const tokTep = process.env.TOKENIZER ?? `${process.env.HOME}/.cache/huggingface/hub/models--pnnbao-ump--VieNeu-TTS-v3-Turbo/snapshots/b5daee790bf7f94da74232259b4d8388dd2b80a7/onnx_update/tokenizer.json`;
const tok = new TokenizerBpe(JSON.parse(readFileSync(tokTep, 'utf8')));
const mau = JSON.parse(readFileSync(goc + 'kiem-vieneu/mau-python.json', 'utf8'));
let khop = 0;
let lech = 0;
const dong: string[] = ['# So khớp sea-g2p bản trình duyệt (WASM) với bản Python 0.13.0', ''];
for (const c of mau.cau) {
  const n = g.chuanHoa(c.chu);
  const p = g.phienAm(c.chu, true);
  const ok = n === c.norm && p === c.ph;
  ok ? khop++ : lech++;
  dong.push(`${ok ? 'KHỚP' : 'LỆCH'} | ${c.chu}`);
  if (!ok) dong.push(`  python: ${c.norm} || ${c.ph}`, `  wasm  : ${n} || ${p}`);
}
let khopDai = 0;
let lechDai = 0;
for (const d of mau.dai) {
  const { doan, ngat } = chiaDoanV3(d.chu, g);
  const ph = doan.map((x) => phienAmDoan(x, g));
  const ids = ph.map((x) => tok.encode(x));
  const tran = ph.map((x) => tranKhung(x));
  const ok = JSON.stringify([doan, ngat, ph, ids, tran]) === JSON.stringify([d.doan, d.ngat, d.ph, d.ids, d.tran]);
  ok ? khopDai++ : lechDai++;
  if (!ok) {
    dong.push(`LỆCH ĐOẠN | ${d.chu.slice(0, 80)}`);
    dong.push(`  python: ${JSON.stringify([d.doan, d.ngat, d.tran])}`, `  ts    : ${JSON.stringify([doan, ngat, tran])}`);
    if (JSON.stringify(ph) !== JSON.stringify(d.ph)) dong.push(`  ph py: ${JSON.stringify(d.ph)}`, `  ph ts: ${JSON.stringify(ph)}`);
    else if (JSON.stringify(ids) !== JSON.stringify(d.ids)) dong.push(`  ids py: ${JSON.stringify(d.ids)}`, `  ids ts: ${JSON.stringify(ids)}`);
  }
}
const tom = `Câu (chuẩn hoá + phiên âm): ${khop}/${khop + lech} khớp. Chia đoạn + phiên âm đoạn + mã tokenizer + trần khung: ${khopDai}/${khopDai + lechDai} khớp.`;
dong.splice(2, 0, tom, '');
writeFileSync(goc + 'kiem-vieneu/ket-qua-so-khop-g2p.md', dong.join('\n') + '\n');
console.log(tom);
if (lech || lechDai) process.exit(1);
