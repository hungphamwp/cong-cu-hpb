// Lưu và nạp lại tuỳ chọn của từng công cụ trong localStorage, dùng chung cho mọi app.
// Dùng:
//   const tc = napTuyChon('nen-anh', { chatLuong: 80, dinhDang: 'webp' });  // gộp với giá trị mặc định
//   luuTuyChon('nen-anh', { ...tc, chatLuong: 70 });
//   ganTuDongLuu('nen-anh', formHoacKhoi)  // tự lưu/nạp mọi input, select, textarea có thuộc tính data-luu
// Trình duyệt chặn localStorage (chế độ riêng tư, iframe) thì các hàm im lặng bỏ qua.

const TIEN_TO = 'hpb-cong-cu:';

export function napTuyChon<T extends Record<string, unknown>>(app: string, macDinh: T): T {
  try {
    const tho = localStorage.getItem(TIEN_TO + app);
    if (!tho) return { ...macDinh };
    const cu = JSON.parse(tho) as Partial<T>;
    const ra = { ...macDinh };
    // chỉ nhận khoá có trong mặc định và cùng kiểu dữ liệu, tránh dữ liệu cũ làm hỏng app
    for (const k of Object.keys(macDinh) as (keyof T)[]) {
      if (k in cu && typeof cu[k] === typeof macDinh[k]) ra[k] = cu[k] as T[keyof T];
    }
    return ra;
  } catch {
    return { ...macDinh };
  }
}

export function luuTuyChon(app: string, giaTri: Record<string, unknown>): void {
  try {
    localStorage.setItem(TIEN_TO + app, JSON.stringify(giaTri));
  } catch {
    /* hết chỗ hoặc bị chặn: bỏ qua */
  }
}

export function xoaTuyChon(app: string): void {
  try {
    localStorage.removeItem(TIEN_TO + app);
  } catch {
    /* bỏ qua */
  }
}

type O = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Tự lưu các ô có thuộc tính data-luu (giá trị của thuộc tính là tên khoá, bỏ trống thì lấy id).
 * Nạp lại giá trị đã lưu ngay khi gọi, rồi phát sự kiện input/change để app cập nhật giao diện.
 * Trả về hàm xoá để nút "Đặt lại mặc định" dùng.
 */
export function ganTuDongLuu(app: string, goc: ParentNode = document): () => void {
  const cacO = Array.from(goc.querySelectorAll<O>('[data-luu]'));
  const khoa = (o: O) => o.dataset.luu || o.id || o.name;
  const macDinh: Record<string, unknown> = {};
  for (const o of cacO) {
    const k = khoa(o);
    if (!k) continue;
    if (o instanceof HTMLInputElement && (o.type === 'checkbox' || o.type === 'radio')) {
      macDinh[k] = o.type === 'radio' ? (o.checked ? o.value : (macDinh[k] ?? '')) : o.checked;
    } else {
      macDinh[k] = o.value;
    }
  }
  const da = napTuyChon(app, macDinh);
  for (const o of cacO) {
    const k = khoa(o);
    if (!k || !(k in da)) continue;
    const v = da[k];
    if (o instanceof HTMLInputElement && o.type === 'checkbox') o.checked = Boolean(v);
    else if (o instanceof HTMLInputElement && o.type === 'radio') o.checked = o.value === v;
    else o.value = String(v);
    o.dispatchEvent(new Event('input', { bubbles: true }));
    o.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const luu = () => {
    const gt: Record<string, unknown> = {};
    for (const o of cacO) {
      const k = khoa(o);
      if (!k) continue;
      if (o instanceof HTMLInputElement && o.type === 'checkbox') gt[k] = o.checked;
      else if (o instanceof HTMLInputElement && o.type === 'radio') {
        if (o.checked) gt[k] = o.value;
      } else gt[k] = o.value;
    }
    luuTuyChon(app, gt);
  };
  for (const o of cacO) {
    o.addEventListener('change', luu);
    o.addEventListener('input', luu);
  }
  return () => xoaTuyChon(app);
}

/**
 * Đưa mọi ô có data-luu trong khối về giá trị mặc định viết trong HTML (defaultValue, defaultChecked),
 * phát input/change để app vẽ lại, rồi xoá bản đã lưu. Dùng cho nút "Đặt lại mặc định".
 */
export function datLaiMacDinh(app: string, goc: ParentNode = document): void {
  for (const o of Array.from(goc.querySelectorAll<O>('[data-luu]'))) {
    if (o instanceof HTMLInputElement && (o.type === 'checkbox' || o.type === 'radio')) o.checked = o.defaultChecked;
    else if (o instanceof HTMLSelectElement) {
      const chon = Array.from(o.options).find((x) => x.defaultSelected) ?? o.options[0];
      if (chon) o.value = chon.value;
    } else o.value = o.defaultValue;
  }
  for (const o of Array.from(goc.querySelectorAll<O>('[data-luu]'))) {
    o.dispatchEvent(new Event('input', { bubbles: true }));
    o.dispatchEvent(new Event('change', { bubbles: true }));
  }
  xoaTuyChon(app);
}
