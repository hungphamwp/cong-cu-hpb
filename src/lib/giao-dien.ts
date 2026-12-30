// Mấy hàm nhỏ dùng chung cho script của các công cụ.

export function lay<T extends HTMLElement = HTMLElement>(boChon: string, goc: ParentNode = document): T {
  const el = goc.querySelector<T>(boChon);
  if (!el) throw new Error(`Không thấy phần tử ${boChon}`);
  return el;
}

/** Cập nhật thanh tiến độ (component ThanhTienDo). phanTram = null để ẩn. */
export function datTienDo(el: HTMLElement, phanTram: number | null, nhan?: string): void {
  if (phanTram === null) {
    el.hidden = true;
    return;
  }
  const p = Math.max(0, Math.min(100, Math.round(phanTram)));
  el.hidden = false;
  const vach = el.querySelector<HTMLElement>('[data-tien-do-vach]');
  const soEl = el.querySelector<HTMLElement>('[data-tien-do-so]');
  const nhanEl = el.querySelector<HTMLElement>('[data-tien-do-nhan]');
  const thanh = el.querySelector<HTMLElement>('[role="progressbar"]');
  if (vach) vach.style.width = `${p}%`;
  if (soEl) soEl.textContent = `${p}%`;
  if (nhanEl && nhan !== undefined) nhanEl.textContent = nhan;
  thanh?.setAttribute('aria-valuenow', String(p));
}

/** Hiện / ẩn khối báo lỗi (phần tử có data-loi-noi-dung bên trong) */
export function baoLoi(el: HTMLElement, noiDung: string | null): void {
  if (!noiDung) {
    el.hidden = true;
    return;
  }
  const cho = el.querySelector<HTMLElement>('[data-loi-noi-dung]') ?? el;
  cho.textContent = noiDung;
  el.hidden = false;
}

/** Đổi chữ nút trong chốc lát để báo đã làm xong (ví dụ "Đã sao chép") */
export function nhayChu(nut: HTMLElement, chuMoi: string, ms = 1600): void {
  const cho = nut.querySelector<HTMLElement>('[data-chu]') ?? nut;
  const cu = cho.dataset.chuGoc ?? cho.textContent ?? '';
  cho.dataset.chuGoc = cu;
  cho.textContent = chuMoi;
  window.setTimeout(() => {
    cho.textContent = cu;
  }, ms);
}

export function nhuongLuot(): Promise<void> {
  return new Promise((xong) => requestAnimationFrame(() => setTimeout(xong, 0)));
}
