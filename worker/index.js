// Cloudflare Worker: 1 bản build (dist/) phục vụ 13 tên miền.
// - congcu.hmarketing.vn: trang danh mục. Đường dẫn /<slug>/ (và trang con /<slug>/<con>/) chuyển 301 sang subdomain của công cụ.
// - <tenMien> của công cụ: "/" và mọi đường dẫn không phải file tĩnh trả nội dung trang /<slug>/;
//   trang con có trong ban-do.json (trangCon, ví dụ tài liệu API của giọng đọc) trả /<slug>/<con>/.
// - File tĩnh (/_astro/..., /logo/..., robots.txt, sitemap...) trả nguyên trên mọi tên miền.
// - Thư viện API giọng đọc (/api/...) và dữ liệu giọng (/giong-doc/...) cho phép nhúng từ tên miền khác (CORS).
// Bảng tên miền → slug nằm ở ban-do.json, do `npm run build` sinh từ src/data/cong-cu.ts.
import banDo from './ban-do.json' with { type: 'json' };

const slugSangTenMien = Object.fromEntries(Object.entries(banDo.tenMien).map(([tenMien, slug]) => [slug, tenMien]));

export function laFileTinh(duongDan) {
  if (duongDan.startsWith('/_astro/') || duongDan.startsWith('/logo/')) return true;
  const cuoi = duongDan.slice(duongDan.lastIndexOf('/') + 1);
  return /\.[a-z0-9]{2,5}$/i.test(cuoi);
}

/** file trang khác được nạp chéo tên miền: thư viện API, luồng phụ, danh sách và dữ liệu giọng, bộ phiên âm */
export function choNhungCheo(duongDan) {
  return duongDan.startsWith('/api/') || duongDan.startsWith('/giong-doc/');
}

/** thêm header CORS cho file nhúng chéo tên miền */
async function phucVuTinh(request, env, url) {
  if (request.method === 'OPTIONS' && choNhungCheo(url.pathname)) {
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Max-Age': '86400' } });
  }
  const tl = await env.ASSETS.fetch(request);
  if (!choNhungCheo(url.pathname)) return tl;
  const moi = new Response(tl.body, tl);
  moi.headers.set('Access-Control-Allow-Origin', '*');
  moi.headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return moi;
}

/** "/api/" hoặc "/api" → "api" nếu là trang con của công cụ */
function timTrangCon(slug, duongDan) {
  const khop = duongDan.match(/^\/([a-z0-9-]+)\/?(?:index\.html)?$/);
  return khop && banDo.trangCon?.[slug]?.includes(khop[1]) ? khop[1] : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    const slug = banDo.tenMien[host];

    // Subdomain của 1 công cụ
    if (slug) {
      if (laFileTinh(url.pathname)) return phucVuTinh(request, env, url);
      if (!banDo.sanSang.includes(slug)) {
        // công cụ chưa mở: đưa về danh mục, chuyển hướng tạm để sau này mở không bị nhớ đệm
        return Response.redirect(`https://${banDo.danhMuc}/`, 302);
      }
      const con = timTrangCon(slug, url.pathname);
      if (con && !url.pathname.endsWith('/')) return Response.redirect(`https://${host}/${con}/${url.search}`, 301);
      const trang = new URL(con ? `/${slug}/${con}/` : `/${slug}/`, url);
      return env.ASSETS.fetch(new Request(trang, request));
    }

    // Trang danh mục: /<slug>/ và /<slug>/<con>/ → subdomain tương ứng
    if (host === banDo.danhMuc) {
      const khop = url.pathname.match(/^\/([a-z0-9-]+)\/(?:([a-z0-9-]+)\/?)?(?:index\.html)?$/) ?? url.pathname.match(/^\/([a-z0-9-]+)$/);
      const tenMien = khop && slugSangTenMien[khop[1]];
      if (tenMien && banDo.sanSang.includes(khop[1])) {
        const con = khop[2];
        if (!con) return Response.redirect(`https://${tenMien}/${url.search}`, 301);
        if (banDo.trangCon?.[khop[1]]?.includes(con)) return Response.redirect(`https://${tenMien}/${con}/${url.search}`, 301);
      }
    }

    return phucVuTinh(request, env, url);
  },
};
