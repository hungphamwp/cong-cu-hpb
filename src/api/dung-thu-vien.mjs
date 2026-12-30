// Dựng bộ thư viện API giọng đọc vào dist/api/ (gọi từ astro.config.mjs sau khi build trang xong, cả 2 chế độ tên miền):
//   dist/api/v1/giong-doc.js      thư viện (ES module), tên cố định để nhúng lâu dài
//   dist/api/v1/may-doc-tho.js    luồng phụ chạy VieNeu (onnxruntime-web, sea-g2p)
//   dist/api/v1/chunk-*.js        phần dùng chung, MP3 nạp khi cần
//   dist/api/v1/giong-doc.d.ts    kiểu TypeScript kèm chú thích tiếng Việt
//   dist/api/giong-doc.js         trỏ tới bản mới nhất (hiện là v1)
// Chạy riêng: node src/api/dung-thu-vien.mjs [thư mục dist]
import { build } from 'vite';
import { copyFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const GOC = fileURLToPath(new URL('../../', import.meta.url));
export const BAN_MOI_NHAT = 'v1';

export async function dungThuVienApi(thuMucDist = path.join(GOC, 'dist')) {
  const ra = path.join(thuMucDist, 'api', BAN_MOI_NHAT);
  await mkdir(ra, { recursive: true });
  await build({
    configFile: false,
    root: GOC,
    publicDir: false,
    logLevel: 'warn',
    build: {
      outDir: ra,
      emptyOutDir: true,
      target: 'es2022',
      minify: true,
      sourcemap: false,
      modulePreload: false,
      reportCompressedSize: false,
      rollupOptions: {
        input: {
          'giong-doc': path.join(GOC, 'src/api/giong-doc.ts'),
          'may-doc-tho': path.join(GOC, 'src/lib/vieneu-tho.ts'),
        },
        preserveEntrySignatures: 'strict',
        output: {
          format: 'es',
          entryFileNames: '[name].js',
          chunkFileNames: 'chunk-[hash].js',
          assetFileNames: 'tep-[hash][extname]',
        },
      },
    },
  });
  await copyFile(path.join(GOC, 'src/api/kieu-giong-doc.d.ts'), path.join(ra, 'giong-doc.d.ts'));
  await writeFile(
    path.join(thuMucDist, 'api', 'giong-doc.js'),
    `// Bản mới nhất của thư viện giọng đọc HPB. Muốn cố định phiên bản thì nhúng /api/${BAN_MOI_NHAT}/giong-doc.js\nexport * from './${BAN_MOI_NHAT}/giong-doc.js';\nexport { default } from './${BAN_MOI_NHAT}/giong-doc.js';\n`,
  );
  await writeFile(path.join(thuMucDist, 'api', 'giong-doc.d.ts'), `export * from './${BAN_MOI_NHAT}/giong-doc.js';\nexport { default } from './${BAN_MOI_NHAT}/giong-doc.js';\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await dungThuVienApi(process.argv[2] ? path.resolve(process.argv[2]) : undefined);
}
