// Kéo bằng chuột hoặc ngón tay trên 1 phần tử (khung xem trước ảnh) mà không chặn cuộn trang.
// Chuột, bút: kéo như thường.
// Ngón tay: vuốt dọc vẫn cuộn trang. Chỉ coi là kéo khi vuốt ngang trước, hoặc sau khi chạm giữ.
// Phần tử cần CSS `touch-action: pan-y` để trình duyệt nhường cử chỉ ngang cho trang.

export interface TuyChonKeo {
  /** Gọi khi bắt đầu chạm. Trả false để bỏ qua lần này. x, y theo clientX/clientY */
  batDau?: (x: number, y: number) => boolean | void;
  /** dx, dy là quãng dời từ lần gọi trước, tính bằng điểm ảnh CSS */
  keo: (dx: number, dy: number, x: number, y: number) => void;
  ketThuc?: () => void;
  /** số mili giây chạm giữ để chuyển sang kéo tự do, mặc định 260 */
  giu?: number;
}

export function ganKeo(el: HTMLElement, tc: TuyChonKeo): void {
  // Chuột và bút
  let chuot: { id: number; x: number; y: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (tc.batDau?.(e.clientX, e.clientY) === false) return;
    chuot = { id: e.pointerId, x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!chuot || e.pointerId !== chuot.id) return;
    tc.keo(e.clientX - chuot.x, e.clientY - chuot.y, e.clientX, e.clientY);
    chuot.x = e.clientX;
    chuot.y = e.clientY;
  });
  const thaChuot = (e: PointerEvent) => {
    if (!chuot || e.pointerId !== chuot.id) return;
    chuot = null;
    tc.ketThuc?.();
  };
  el.addEventListener('pointerup', thaChuot);
  el.addEventListener('pointercancel', thaChuot);

  // Ngón tay
  let cham: { id: number; x: number; y: number; cheDo: 'cho' | 'keo' | 'cuon'; hen: number } | null = null;
  const timCham = (e: TouchEvent) => Array.from(e.changedTouches).find((t) => t.identifier === cham?.id);
  const thoi = () => {
    if (!cham) return;
    window.clearTimeout(cham.hen);
    const daKeo = cham.cheDo === 'keo';
    cham = null;
    delete el.dataset.dangGiu;
    if (daKeo) tc.ketThuc?.();
  };

  el.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) {
        thoi();
        return;
      }
      const t = e.touches[0];
      if (tc.batDau?.(t.clientX, t.clientY) === false) return;
      const hen = window.setTimeout(() => {
        if (cham?.cheDo !== 'cho') return;
        cham.cheDo = 'keo';
        el.dataset.dangGiu = '';
      }, tc.giu ?? 260);
      cham = { id: t.identifier, x: t.clientX, y: t.clientY, cheDo: 'cho', hen };
    },
    { passive: true },
  );
  el.addEventListener(
    'touchmove',
    (e) => {
      if (!cham) return;
      const t = timCham(e);
      if (!t) return;
      const dx = t.clientX - cham.x;
      const dy = t.clientY - cham.y;
      if (cham.cheDo === 'cho') {
        if (Math.hypot(dx, dy) < 4) return;
        window.clearTimeout(cham.hen);
        // vuốt ngang là kéo ảnh, vuốt dọc là cuộn trang
        cham.cheDo = Math.abs(dx) > Math.abs(dy) ? 'keo' : 'cuon';
      }
      if (cham.cheDo !== 'keo') return;
      if (e.cancelable) e.preventDefault();
      tc.keo(dx, dy, t.clientX, t.clientY);
      cham.x = t.clientX;
      cham.y = t.clientY;
    },
    { passive: false },
  );
  el.addEventListener('touchend', thoi);
  el.addEventListener('touchcancel', thoi);
  // chạm giữ không bật bảng chọn "Lưu ảnh"
  el.addEventListener('contextmenu', (e) => {
    if (cham) e.preventDefault();
  });
}
