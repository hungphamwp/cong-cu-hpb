import { defineConfig } from 'astro/config';
import { mkdir, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import icon from 'astro-icon';
import { CONG_CU, TEN_MIEN_DANH_MUC } from './src/data/cong-cu.ts';
import { dungThuVienApi } from './src/api/dung-thu-vien.mjs';

// "subdomain" khi lên web thật (npm run build:web), mặc định "duong-dan" để kiểm ở localhost
const cheDoSubdomain = process.env.PUBLIC_CHE_DO_TEN_MIEN === 'subdomain';
const GOC = `https://${TEN_MIEN_DANH_MUC}`;

/** Ghi worker/ban-do.json (tên miền → slug) từ danh sách công cụ, để Worker và web chung 1 nguồn */
const banDoWorker = {
  name: 'ban-do-worker',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      // trang con của công cụ (ví dụ /tao-giong-doc/api/): trên subdomain phục vụ ở /<tên trang con>/
      const goc = fileURLToPath(dir);
      const trangCon = {};
      for (const c of CONG_CU) {
        const thuMuc = path.join(goc, c.slug);
        const con = [];
        for (const ten of await readdir(thuMuc).catch(() => [])) {
          if (await stat(path.join(thuMuc, ten, 'index.html')).catch(() => null)) con.push(ten);
        }
        if (con.length) trangCon[c.slug] = con.sort();
      }
      const banDo = {
        danhMuc: TEN_MIEN_DANH_MUC,
        tenMien: Object.fromEntries(CONG_CU.map((c) => [c.tenMien, c.slug])),
        sanSang: CONG_CU.filter((c) => c.sanSang).map((c) => c.slug),
        trangCon,
      };
      await mkdir(new URL('./worker/', import.meta.url), { recursive: true });
      await writeFile(new URL('./worker/ban-do.json', import.meta.url), JSON.stringify(banDo, null, 2) + '\n');
    },
  },
};

/** Bộ thư viện API giọng đọc (chạy trên trình duyệt của lập trình viên): dựng vào dist/api/ sau khi có trang */
const thuVienApi = {
  name: 'thu-vien-api-giong-doc',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await dungThuVienApi(fileURLToPath(dir));
    },
  },
};

/**
 * Cloudflare Workers không nhận file tĩnh quá 25 MiB. Vite tự chép bộ chạy onnxruntime (.wasm, 24 đến 27 MB)
 * vào dist dù lúc chạy thật trình duyệt nạp bộ chạy này từ jsDelivr (transformers.js và luồng giọng đọc
 * đều đặt wasmPaths về jsDelivr đúng phiên bản). Xoá các bản chép thừa đó và chặn build nếu còn file quá 20 MB.
 */
const GIOI_HAN_FILE = 20 * 1024 * 1024;
const gonFileLon = {
  name: 'gon-file-lon',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const goc = fileURLToPath(dir);
      const quaLon = [];
      for (const ten of await readdir(goc, { recursive: true })) {
        const duongDan = path.join(goc, ten);
        const tt = await stat(duongDan);
        if (!tt.isFile()) continue;
        if (/ort-wasm[^/]*\.wasm$/.test(ten)) await rm(duongDan);
        else if (tt.size > GIOI_HAN_FILE) quaLon.push(`${ten} (${(tt.size / 1024 / 1024).toFixed(1)} MB)`);
      }
      if (quaLon.length) throw new Error(`File trong dist vượt 20 MB, Cloudflare sẽ từ chối: ${quaLon.join(', ')}`);
    },
  },
};

export default defineConfig({
  site: GOC,
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      // chế độ subdomain: mỗi công cụ là địa chỉ gốc của subdomain riêng
      serialize(muc) {
        if (!cheDoSubdomain) return muc;
        // trang con /<slug>/<con>/ thành https://<tenMien>/<con>/
        const [slug, ...con] = new URL(muc.url).pathname.split('/').filter(Boolean);
        const c = CONG_CU.find((x) => x.slug === slug);
        return c ? { ...muc, url: `https://${c.tenMien}/${con.length ? `${con.join('/')}/` : ''}` } : muc;
      },
    }),
    icon(),
    banDoWorker,
    thuVienApi,
    gonFileLon,
  ],
  // worker dạng module để luồng phụ (giọng đọc, phụ đề) nạp được thư viện bằng import() động
  vite: { plugins: [tailwindcss()], worker: { format: 'es' } },
});
