// Link theo chế độ tên miền, chọn lúc build bằng biến PUBLIC_CHE_DO_TEN_MIEN:
// - "duong-dan" (mặc định): mọi công cụ nằm ở /<slug>/ trên cùng 1 tên miền, dùng để kiểm ở localhost.
// - "subdomain" (npm run build:web): mỗi công cụ ở https://<tenMien>/, danh mục ở https://congcu.hmarketing.vn/
import { TEN_MIEN_DANH_MUC, urlCongCu } from './cong-cu';

export const CHE_DO: 'subdomain' | 'duong-dan' =
  import.meta.env.PUBLIC_CHE_DO_TEN_MIEN === 'subdomain' ? 'subdomain' : 'duong-dan';

export const URL_DANH_MUC = `https://${TEN_MIEN_DANH_MUC}/`;

/** Link tới 1 công cụ (thẻ, đường dẫn, "Công cụ khác", chân trang) */
export const linkCongCu = (slug: string): string => (CHE_DO === 'subdomain' ? urlCongCu(slug) : `/${slug}/`);

/** Link về trang danh mục; neo ví dụ "#cong-cu" */
export const linkDanhMuc = (neo = ''): string => (CHE_DO === 'subdomain' ? URL_DANH_MUC : '/') + neo;

/** Địa chỉ chính tắc của 1 công cụ, dùng cho canonical, og:url, JSON-LD */
export const urlChinhTac = (slug: string): string =>
  CHE_DO === 'subdomain' ? urlCongCu(slug) : `${URL_DANH_MUC}${slug}/`;

/** Link tới trang con của 1 công cụ, ví dụ tài liệu API của giọng đọc: https://giongdoc.hmarketing.vn/api/ hoặc /tao-giong-doc/api/ */
export const linkTrangCon = (slug: string, con: string): string => (CHE_DO === 'subdomain' ? `${urlCongCu(slug)}${con}/` : `/${slug}/${con}/`);

/** Địa chỉ chính tắc của trang con */
export const urlChinhTacTrangCon = (slug: string, con: string): string =>
  CHE_DO === 'subdomain' ? `${urlCongCu(slug)}${con}/` : `${URL_DANH_MUC}${slug}/${con}/`;
