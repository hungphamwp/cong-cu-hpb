// Chạy lần lượt cả 3 bài kiểm trên bản build hiện có: npm run kiem
// (kiem-tra.mjs: trang chủ + 4 công cụ đợt 1 + SEO + Worker; kiem-tra-2a.mjs và kiem-tra-2b.mjs: 8 công cụ đợt 2)
// Tham số thêm (ví dụ --whisper) được chuyển cho kiem-tra-2a.mjs.
import { spawnSync } from 'node:child_process';

const BAI = ['kiem-tra.mjs', 'kiem-tra-2a.mjs', 'kiem-tra-2b.mjs'];
const tong = [];
for (const bai of BAI) {
  // bản preview của bài trước còn sót thì bài sau không bật được cổng của mình
  spawnSync('npx', ['astro', 'preview', 'stop'], { stdio: 'ignore' });
  console.log(`\n━━━━━━━━ ${bai} ━━━━━━━━`);
  const kq = spawnSync('node', [bai, ...(bai === 'kiem-tra-2a.mjs' ? process.argv.slice(2) : [])], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  process.stdout.write(kq.stdout ?? '');
  process.stderr.write(kq.stderr ?? '');
  const dong = (kq.stdout ?? '').split('\n').findLast((d) => d.startsWith('Tổng:')) ?? 'không chạy được';
  tong.push({ bai, dong, dat: kq.status === 0 });
}
spawnSync('npx', ['astro', 'preview', 'stop'], { stdio: 'ignore' });
console.log('\n━━━━━━━━ Tổng kết ━━━━━━━━');
for (const t of tong) console.log(`${t.dat ? 'ĐẠT ' : 'HỎNG'}  ${t.bai}: ${t.dong}`);
process.exit(tong.every((t) => t.dat) ? 0 : 1);
