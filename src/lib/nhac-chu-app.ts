// Mã chạy trang máy nhắc chữ: tuỳ chọn, kịch bản đã lưu, màn nhắc cuộn theo thời gian hoặc giọng nói, quay video.
import { lay, baoLoi } from './giao-dien';
import { so } from './chu';
import { taiBlob, dinhDangDungLuong } from './tai-ve';
import { napTuyChon, luuTuyChon } from './luu-tuy-chon';
import { demTu, dungKichBan, doViTri, type TuKichBan } from './nhac-chu';

const APP = 'may-nhac-chu';
const KHOA_CU = 'hpb-may-nhac-chu';
const MAU = `Xin chào, mình là chủ một tiệm bánh nhỏ. [CƯỜI]

Hôm nay mình chia sẻ 3 điều mình ước được biết sớm hơn khi mới mở tiệm. [DỪNG]

---
Điều thứ nhất: đừng làm quá nhiều loại bánh. Hãy chọn [NHẤN] 1 món mình làm ngon nhất và làm thật đều tay.

Điều thứ hai: chụp ảnh bánh ngay cạnh cửa sổ. Ánh sáng tự nhiên làm bánh trông ngon hơn mọi loại đèn.

Điều thứ ba: trả lời tin nhắn của khách trong vòng 5 phút. [NHẤN] Khách hỏi nhanh thường là khách sắp mua.

---
Nếu bạn thấy có ích, hãy lưu video này lại và hẹn gặp bạn ở video sau. [CƯỜI]`;

const PHONG: Record<string, string> = {
  montserrat: '"Montserrat Variable", system-ui, sans-serif',
  'be-vietnam': '"Be Vietnam Pro", system-ui, sans-serif',
  lora: '"Lora Variable", Georgia, serif',
  merriweather: '"Merriweather Variable", Georgia, serif',
};

const MAC_DINH = {
  kichBan: '',
  tenKichBan: '',
  tocDo: 140,
  coChu: window.innerWidth < 500 ? 36 : 56,
  le: 8,
  gianDong: 1.45,
  phong: 'montserrat',
  mauChu: '#FFFFFF',
  mauNen: '#000000',
  latNgang: false,
  latDoc: false,
  vach: true,
  matCam: 'truoc',
  phanGiai: '720',
  theoGiong: false,
  mucPhut: '',
  mucGiay: '',
};
const tt = napTuyChon(APP, MAC_DINH);
// chuyển dữ liệu từ bản cũ (khoá riêng) sang module lưu dùng chung
try {
  const cu = localStorage.getItem(KHOA_CU);
  if (cu && !localStorage.getItem(`hpb-cong-cu:${APP}`)) {
    const d = JSON.parse(cu);
    for (const k of Object.keys(MAC_DINH) as (keyof typeof MAC_DINH)[])
      if (d && typeof d[k] === typeof MAC_DINH[k]) (tt as Record<string, unknown>)[k] = d[k];
    luuTuyChon(APP, tt);
  }
  if (cu) localStorage.removeItem(KHOA_CU);
} catch {
  /* bỏ qua */
}

interface KichBanLuu {
  id: string;
  ten: string;
  noiDung: string;
  luc: number;
}
const KHO = 'may-nhac-chu-kich-ban';
const kho = napTuyChon(KHO, { ds: [] as KichBanLuu[] });
if (!Array.isArray(kho.ds)) kho.ds = [];

/** camera không lưu lại: mỗi lần mở trang người dùng phải tự bấm bật */
let camera = false;

let henLuu = 0;
function luu() {
  window.clearTimeout(henLuu);
  henLuu = window.setTimeout(() => luuTuyChon(APP, tt), 300);
}

const oKichBan = lay<HTMLTextAreaElement>('#kich-ban');
const thongKe = lay('#thong-ke');
const loi = lay('#loi');
const baoCam = lay('#bao-cam');
const manNhac = lay('#man-nhac');
const cuon = lay('#cuon');
const lat = lay('#lat');
const vachDoc = lay('#vach-doc');
const demNguoc = lay('#dem-nguoc');
const cam = lay<HTMLVideoElement>('#cam');
const nutChay = lay<HTMLButtonElement>('#n-chay');

type HamNhanDang = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
const NhanDang = ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
  | HamNhanDang
  | undefined;
const coGiong = typeof NhanDang === 'function';

function thoiLuong(giay: number): string {
  const g = Math.max(0, Math.round(giay));
  if (g < 60) return `${g} giây`;
  const p = Math.floor(g / 60);
  return g % 60 ? `${p} phút ${g % 60} giây` : `${p} phút`;
}
const dongHo = (giay: number) => {
  const g = Math.max(0, Math.ceil(giay));
  return `${Math.floor(g / 60)}:${String(g % 60).padStart(2, '0')}`;
};

function chon(thuocTinh: string, giaTri: string) {
  document
    .querySelectorAll<HTMLElement>(`[data-${thuocTinh}]`)
    .forEach((b) => b.setAttribute('aria-checked', String(b.getAttribute(`data-${thuocTinh}`) === giaTri)));
}

function capNhatTrang() {
  const n = demTu(tt.kichBan);
  thongKe.textContent = n ? `${so(n)} từ, đọc hết khoảng ${thoiLuong((n / tt.tocDo) * 60)}` : 'Chưa có kịch bản';
  lay('#so-toc-do').textContent = `${tt.tocDo} từ/phút`;
  lay('#so-co-chu').textContent = `${tt.coChu} px`;
  lay('#so-le').textContent = `${tt.le}%`;
  lay('#so-gian-dong').textContent = tt.gianDong.toLocaleString('vi-VN', { minimumFractionDigits: 2 });
  lay('#lat-ngang').setAttribute('aria-pressed', String(tt.latNgang));
  lay('#lat-doc').setAttribute('aria-pressed', String(tt.latDoc));
  lay('#vach').setAttribute('aria-pressed', String(tt.vach));
  lay('#camera').setAttribute('aria-pressed', String(camera));
  lay('#theo-giong').setAttribute('aria-pressed', String(tt.theoGiong && coGiong));
  lay('#n-giong').setAttribute('aria-pressed', String(tt.theoGiong && coGiong));
  chon('phong', tt.phong);
  chon('mat-cam', tt.matCam);
  chon('phan-giai', tt.phanGiai);
}

function dongBoO() {
  oKichBan.value = tt.kichBan;
  lay<HTMLInputElement>('#ten-kich-ban').value = tt.tenKichBan;
  lay<HTMLInputElement>('#toc-do').value = String(tt.tocDo);
  lay<HTMLInputElement>('#co-chu').value = String(tt.coChu);
  lay<HTMLInputElement>('#le').value = String(tt.le);
  lay<HTMLInputElement>('#gian-dong').value = String(Math.round(tt.gianDong * 100));
  lay<HTMLInputElement>('#mau-chu').value = tt.mauChu;
  lay<HTMLInputElement>('#mau-nen').value = tt.mauNen;
  lay<HTMLInputElement>('#muc-phut').value = tt.mucPhut;
  lay<HTMLInputElement>('#muc-giay').value = tt.mucGiay;
  capNhatTrang();
}

// Trình duyệt không có nhận dạng giọng nói: ẩn nút, ghi rõ chỉ chạy trên Chrome, Edge
if (!coGiong) {
  lay('#theo-giong').hidden = true;
  lay('#n-giong').hidden = true;
  lay('#bao-giong').textContent = 'Cuộn theo giọng nói chỉ chạy trên Chrome/Edge. Trình duyệt này chưa hỗ trợ, chữ vẫn tự cuộn theo tốc độ bạn chọn.';
}

dongBoO();

function datKichBan(chu: string) {
  oKichBan.value = tt.kichBan = chu;
  baoLoi(loi, null);
  capNhatTrang();
  luu();
}
oKichBan.addEventListener('input', () => {
  tt.kichBan = oKichBan.value;
  baoLoi(loi, null);
  capNhatTrang();
  luu();
});
const noiThanh: [string, 'tocDo' | 'coChu' | 'le' | 'gianDong', number][] = [
  ['#toc-do', 'tocDo', 1],
  ['#co-chu', 'coChu', 1],
  ['#le', 'le', 1],
  ['#gian-dong', 'gianDong', 100],
];
for (const [boChon, khoa, chia] of noiThanh) {
  const o = lay<HTMLInputElement>(boChon);
  o.addEventListener('input', () => {
    tt[khoa] = Number(o.value) / chia;
    capNhatTrang();
    luu();
  });
}
const noiNut: [string, 'latNgang' | 'latDoc' | 'vach'][] = [
  ['#lat-ngang', 'latNgang'],
  ['#lat-doc', 'latDoc'],
  ['#vach', 'vach'],
];
for (const [boChon, khoa] of noiNut)
  lay(boChon).addEventListener('click', () => {
    tt[khoa] = !tt[khoa];
    capNhatTrang();
    luu();
  });
const nhomChon: [string, 'phong' | 'matCam' | 'phanGiai'][] = [
  ['phong', 'phong'],
  ['mat-cam', 'matCam'],
  ['phan-giai', 'phanGiai'],
];
for (const [thuocTinh, khoa] of nhomChon)
  document.querySelectorAll<HTMLButtonElement>(`[data-${thuocTinh}]`).forEach((b) =>
    b.addEventListener('click', () => {
      tt[khoa] = b.getAttribute(`data-${thuocTinh}`)!;
      capNhatTrang();
      luu();
    }),
  );
for (const [boChon, khoa] of [
  ['#mau-chu', 'mauChu'],
  ['#mau-nen', 'mauNen'],
] as const)
  lay<HTMLInputElement>(boChon).addEventListener('input', (e) => {
    tt[khoa] = (e.target as HTMLInputElement).value.toUpperCase();
    luu();
  });
document.querySelectorAll<HTMLButtonElement>('[data-bo-mau]').forEach((b) =>
  b.addEventListener('click', () => {
    [tt.mauChu, tt.mauNen] = b.dataset.boMau!.split(',');
    lay<HTMLInputElement>('#mau-chu').value = tt.mauChu;
    lay<HTMLInputElement>('#mau-nen').value = tt.mauNen;
    luu();
  }),
);
const doiGiong = () => {
  if (!coGiong) return;
  tt.theoGiong = !tt.theoGiong;
  capNhatTrang();
  luu();
};
lay('#theo-giong').addEventListener('click', doiGiong);

lay('#nut-mau').addEventListener('click', () => datKichBan(MAU));
lay('#nut-xoa').addEventListener('click', () => {
  datKichBan('');
  oKichBan.focus();
});

// Chèn đánh dấu tại con trỏ
document.querySelectorAll<HTMLButtonElement>('[data-chen]').forEach((b) =>
  b.addEventListener('click', () => {
    const chen = b.dataset.chen!;
    const dau = oKichBan.selectionStart ?? oKichBan.value.length;
    const cuoi = oKichBan.selectionEnd ?? dau;
    const truoc = oKichBan.value.slice(0, dau);
    const sau = oKichBan.value.slice(cuoi);
    const them =
      chen === '---' ? `${truoc && !truoc.endsWith('\n') ? '\n' : ''}---\n` : `${truoc && !/\s$/.test(truoc) ? ' ' : ''}${chen}${sau && !/^\s/.test(sau) ? ' ' : ''}`;
    oKichBan.value = truoc + them + sau;
    const viTri = (truoc + them).length;
    oKichBan.focus();
    oKichBan.setSelectionRange(viTri, viTri);
    oKichBan.dispatchEvent(new Event('input'));
  }),
);

// Nhập file .txt
lay<HTMLInputElement>('#o-txt').addEventListener('change', async (e) => {
  const o = e.target as HTMLInputElement;
  const tep = o.files?.[0];
  o.value = '';
  if (!tep) return;
  if (tep.size > 2_000_000) {
    baoLoi(loi, 'File quá lớn. Máy nhắc chữ nhận file .txt dưới 2 MB.');
    return;
  }
  try {
    const chu = (await tep.text()).replace(/\r\n?/g, '\n');
    datKichBan(chu);
    tt.tenKichBan = tep.name.replace(/\.txt$/i, '').slice(0, 60);
    lay<HTMLInputElement>('#ten-kich-ban').value = tt.tenKichBan;
    luu();
  } catch {
    baoLoi(loi, 'Không đọc được file này. Bạn dùng file chữ .txt lưu dạng UTF-8 nhé.');
  }
});

// Thời lượng mục tiêu → tốc độ
for (const ma of ['muc-phut', 'muc-giay'] as const)
  lay<HTMLInputElement>(`#${ma}`).addEventListener('input', (e) => {
    tt[ma === 'muc-phut' ? 'mucPhut' : 'mucGiay'] = (e.target as HTMLInputElement).value;
    luu();
  });
lay('#nut-tinh-toc-do').addEventListener('click', () => {
  const giay = (Number(tt.mucPhut) || 0) * 60 + (Number(tt.mucGiay) || 0);
  const n = demTu(tt.kichBan);
  const bao = lay('#bao-muc-tieu');
  if (!n) {
    bao.textContent = 'Dán kịch bản trước rồi bấm tính.';
    return;
  }
  if (giay < 5) {
    bao.textContent = 'Nhập thời lượng ít nhất 5 giây.';
    return;
  }
  const can = (n / giay) * 60;
  const dat = Math.max(60, Math.min(260, Math.round(can / 5) * 5));
  tt.tocDo = dat;
  lay<HTMLInputElement>('#toc-do').value = String(dat);
  capNhatTrang();
  luu();
  bao.textContent =
    can > 262
      ? `Cần ${Math.round(can)} từ/phút, quá nhanh. Đã đặt mức cao nhất 260 từ/phút, bạn nên rút gọn kịch bản.`
      : can < 58
        ? `Cần ${Math.round(can)} từ/phút, quá chậm. Đã đặt mức thấp nhất 60 từ/phút, bạn có thể thêm nội dung.`
        : `Đã đặt ${dat} từ/phút để đọc hết ${so(n)} từ trong ${thoiLuong(giay)}.`;
});

lay('#nut-mac-dinh').addEventListener('click', () => {
  const { kichBan, tenKichBan } = tt;
  Object.assign(tt, MAC_DINH, { kichBan, tenKichBan });
  luuTuyChon(APP, tt);
  dongBoO();
  lay('#bao-muc-tieu').textContent = '';
});

// ---------- Kịch bản đã lưu ----------
const dsKB = lay('#ds-kich-ban');
function veDanhSach() {
  const ds = [...kho.ds].sort((a, b) => b.luc - a.luc);
  dsKB.replaceChildren(
    ...ds.map((kb) => {
      const li = document.createElement('li');
      li.dataset.kichBan = kb.id;
      const ten = document.createElement('div');
      ten.className = 'ten-kb';
      const b = document.createElement('b');
      b.textContent = kb.ten;
      const phu = document.createElement('span');
      phu.textContent = `${so(demTu(kb.noiDung))} từ · ${new Date(kb.luc).toLocaleDateString('vi-VN')}`;
      ten.append(b, phu);
      const mo = document.createElement('button');
      mo.type = 'button';
      mo.className = 'nut nut-phu';
      mo.dataset.mo = kb.id;
      mo.textContent = 'Mở';
      const xoa = document.createElement('button');
      xoa.type = 'button';
      xoa.className = 'nut nut-ma';
      xoa.dataset.xoa = kb.id;
      xoa.textContent = 'Xoá';
      xoa.setAttribute('aria-label', `Xoá kịch bản ${kb.ten}`);
      li.append(ten, mo, xoa);
      return li;
    }),
  );
  lay('#ds-trong').hidden = ds.length > 0;
  const phu = document.querySelector<HTMLElement>('#nhom-luu [data-phu-gap]');
  if (phu) phu.textContent = `${ds.length} kịch bản`;
}
veDanhSach();
lay<HTMLInputElement>('#ten-kich-ban').addEventListener('input', (e) => {
  tt.tenKichBan = (e.target as HTMLInputElement).value;
  luu();
});
lay('#nut-luu-kb').addEventListener('click', () => {
  const bao = lay('#bao-luu');
  if (!tt.kichBan.trim()) {
    bao.textContent = 'Chưa có kịch bản để lưu.';
    return;
  }
  const ten = tt.tenKichBan.trim() || tt.kichBan.trim().split(/\s+/).slice(0, 6).join(' ');
  const trung = kho.ds.find((k) => k.ten.toLowerCase() === ten.toLowerCase());
  if (trung) Object.assign(trung, { noiDung: tt.kichBan, luc: Date.now() });
  else {
    if (kho.ds.length >= 30) {
      bao.textContent = 'Đã lưu đủ 30 kịch bản. Bạn xoá bớt kịch bản cũ rồi lưu lại nhé.';
      return;
    }
    kho.ds.push({ id: `kb${Date.now().toString(36)}`, ten, noiDung: tt.kichBan, luc: Date.now() });
  }
  luuTuyChon(KHO, kho);
  tt.tenKichBan = ten;
  lay<HTMLInputElement>('#ten-kich-ban').value = ten;
  luu();
  bao.textContent = trung ? `Đã cập nhật “${ten}”.` : `Đã lưu “${ten}”.`;
  veDanhSach();
});
let choXoa = '';
let henXoa = 0;
dsKB.addEventListener('click', (e) => {
  const nut = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!nut) return;
  const bao = lay('#bao-luu');
  if (nut.dataset.mo) {
    const kb = kho.ds.find((k) => k.id === nut.dataset.mo);
    if (!kb) return;
    datKichBan(kb.noiDung);
    tt.tenKichBan = kb.ten;
    lay<HTMLInputElement>('#ten-kich-ban').value = kb.ten;
    luu();
    bao.textContent = `Đã mở “${kb.ten}”.`;
    oKichBan.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } else if (nut.dataset.xoa) {
    // bấm 2 lần mới xoá để tránh lỡ tay
    if (choXoa !== nut.dataset.xoa) {
      choXoa = nut.dataset.xoa;
      nut.textContent = 'Bấm lần nữa';
      window.clearTimeout(henXoa);
      henXoa = window.setTimeout(() => {
        choXoa = '';
        veDanhSach();
      }, 3000);
      return;
    }
    const kb = kho.ds.find((k) => k.id === choXoa);
    kho.ds = kho.ds.filter((k) => k.id !== choXoa);
    choXoa = '';
    luuTuyChon(KHO, kho);
    bao.textContent = kb ? `Đã xoá “${kb.ten}”.` : '';
    veDanhSach();
  }
});

// ---------- Camera: chỉ hỏi quyền khi người dùng bấm ----------
let luong: MediaStream | null = null;
function tatCamera() {
  luong?.getTracks().forEach((t) => t.stop());
  luong = null;
  cam.srcObject = null;
  cam.hidden = true;
  lay('#lop-toi').hidden = true;
}
function nhanCam(noiDung: string | null) {
  baoCam.hidden = !noiDung;
  if (noiDung) lay('[data-noi-dung]', baoCam).textContent = noiDung;
}
const rangBuocHinh = (): MediaTrackConstraints => {
  const cao = tt.phanGiai === '1080' ? 1080 : 720;
  return { facingMode: tt.matCam === 'sau' ? 'environment' : 'user', width: { ideal: Math.round((cao * 16) / 9) }, height: { ideal: cao } };
};
function loiCamera(e: unknown, them = ''): string {
  const ten = (e as DOMException)?.name;
  return ten === 'NotAllowedError' || ten === 'SecurityError'
    ? `Trình duyệt chưa cho trang dùng camera${them}. Bạn bấm biểu tượng bên trái thanh địa chỉ, cho phép rồi bật lại. Máy nhắc chữ vẫn chạy bình thường.`
    : ten === 'NotFoundError' || ten === 'OverconstrainedError'
      ? `Không tìm thấy camera${them} trên máy này. Máy nhắc chữ vẫn chạy bình thường.`
      : `Không bật được camera${them}, có thể ứng dụng khác đang dùng. Máy nhắc chữ vẫn chạy bình thường.`;
}
async function moCamera(): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    nhanCam('Trình duyệt này không cho trang web bật camera. Máy nhắc chữ vẫn chạy bình thường với nền đen.');
    return null;
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ video: rangBuocHinh(), audio: false });
  } catch (e) {
    nhanCam(loiCamera(e));
    return null;
  }
}
function hienCamera(s: MediaStream) {
  cam.srcObject = s;
  cam.hidden = false;
  if (tt.matCam === 'sau') delete cam.dataset.guong;
  else cam.dataset.guong = '';
  lay('#lop-toi').hidden = false;
  cam.play().catch(() => {});
}
lay('#camera').addEventListener('click', async () => {
  if (camera) {
    camera = false;
    nhanCam(null);
    capNhatTrang();
    return;
  }
  const nut = lay<HTMLButtonElement>('#camera');
  nut.disabled = true;
  // xin quyền ngay lúc bấm để báo lỗi tại chỗ, rồi tắt luôn; camera chỉ chạy khi vào màn nhắc chữ
  const thu = await moCamera();
  nut.disabled = false;
  if (thu) {
    thu.getTracks().forEach((t) => t.stop());
    camera = true;
    nhanCam('Camera sẽ bật làm nền khi bạn bấm “Bắt đầu nhắc chữ”. Hình chỉ được ghi khi bạn bấm nút quay.');
  }
  capNhatTrang();
});

// ---------- Màn nhắc chữ ----------
type TrangThai = 'dung' | 'dem' | 'chay' | 'het';
let trangThai: TrangThai = 'dung';
let dangMo = false;
/** quãng đã cuộn, tính bằng điểm ảnh, từ 0 tới tong */
let viTri = 0;
let tong = 1;
let soTu = 0;
let raf = 0;
let mocTruoc = 0;
let mocDem = 0;
let khoaManHinh: { release: () => Promise<void> } | null = null;
let henAnNut = 0;
let tuKB: TuKichBan[] = [];

/** Điểm ảnh mỗi giây: cuộn hết kịch bản trong đúng (số từ / tốc độ) phút, không phụ thuộc cỡ chữ hay cỡ màn hình */
const tocDoPx = () => (tong * tt.tocDo) / (Math.max(1, soTu) * 60);
const docTheoGiong = () => coGiong && tt.theoGiong;

function datTrangThai(moi: TrangThai) {
  trangThai = moi;
  manNhac.dataset.trangThai = moi;
  nutChay.setAttribute('aria-label', moi === 'chay' || moi === 'dem' ? 'Dừng' : moi === 'het' ? 'Đọc lại từ đầu' : 'Chạy');
  demNguoc.hidden = moi !== 'dem';
}

function apDung() {
  const mocVach = manNhac.clientHeight * 0.38;
  const nuaDong = tt.coChu * tt.gianDong * 0.5;
  cuon.style.transform = `translate3d(0, ${(mocVach - nuaDong - viTri).toFixed(2)}px, 0)`;
  manNhac.dataset.viTri = viTri.toFixed(2);
  lay('#da-doc').style.transform = `scaleX(${Math.min(1, viTri / tong).toFixed(4)})`;
  lay('#con-lai').textContent = trangThai === 'het' ? 'Hết kịch bản' : `Còn ${dongHo((tong - viTri) / tocDoPx())}`;
  lay('#nhan-toc-do').textContent = docTheoGiong() ? 'Theo giọng nói' : `${tt.tocDo} từ/phút`;
}

function doLai() {
  const tiLe = tong > 0 ? viTri / tong : 0;
  manNhac.style.setProperty('--co', `${tt.coChu}px`);
  manNhac.style.setProperty('--le', `${tt.le}%`);
  manNhac.style.setProperty('--dong', String(tt.gianDong));
  manNhac.style.setProperty('--phong', PHONG[tt.phong] ?? PHONG.montserrat);
  manNhac.style.setProperty('--mau-chu', tt.mauChu);
  manNhac.style.setProperty('--mau-nen', tt.mauNen);
  lat.style.transform = `scale(${tt.latNgang ? -1 : 1}, ${tt.latDoc ? -1 : 1})`;
  lay('#n-lat').setAttribute('aria-pressed', String(tt.latNgang));
  vachDoc.hidden = !tt.vach;
  tong = Math.max(1, cuon.offsetHeight);
  viTri = Math.min(tong, tiLe * tong);
  viTriDich = Math.min(tong, viTriDich);
  manNhac.dataset.tocDoPx = tocDoPx().toFixed(3);
  apDung();
}

// Vòng lặp theo thời gian thực: quãng cuộn = tốc độ × thời gian trôi qua giữa 2 khung hình,
// nên màn 60 Hz hay 120 Hz, máy nhanh hay chậm đều cuộn cùng tốc độ.
// Chế độ giọng nói: trượt êm tới vị trí từ vừa đọc.
function khung(luc: number) {
  raf = 0;
  if (!dangMo) return;
  const dt = Math.min(0.25, Math.max(0, (luc - mocTruoc) / 1000));
  mocTruoc = luc;
  if (trangThai === 'dem') {
    const con = 3 - Math.floor((luc - mocDem) / 1000);
    if (con <= 0) datTrangThai('chay');
    else demNguoc.textContent = String(con);
  } else if (trangThai === 'chay') {
    if (docTheoGiong()) viTri += (viTriDich - viTri) * Math.min(1, dt * 5);
    else viTri += tocDoPx() * dt;
    if (viTri >= tong - 0.5) {
      viTri = tong;
      datTrangThai('het');
      tatNghe();
      hienNut();
    }
    apDung();
  }
  if (trangThai === 'dem' || trangThai === 'chay') raf = requestAnimationFrame(khung);
}
function chayVong() {
  if (raf) return;
  mocTruoc = performance.now();
  raf = requestAnimationFrame(khung);
}

function hienNut() {
  delete manNhac.dataset.anNut;
  window.clearTimeout(henAnNut);
  if (trangThai === 'chay') henAnNut = window.setTimeout(() => (manNhac.dataset.anNut = ''), 2600);
}

function chay() {
  if (trangThai === 'het') {
    viTri = 0;
    viTriTu = 0;
    viTriDich = 0;
  }
  if (docTheoGiong()) {
    // đọc theo giọng: không đếm ngược, bắt đầu nghe ngay
    viTriDich = viTri;
    datTrangThai('chay');
    batNghe();
  } else if (viTri === 0) {
    mocDem = performance.now();
    demNguoc.textContent = '3';
    datTrangThai('dem');
  } else datTrangThai('chay');
  apDung();
  chayVong();
  hienNut();
}
function dung() {
  if (trangThai === 'chay' || trangThai === 'dem') datTrangThai('dung');
  tatNghe();
  hienNut();
}
const doiChay = () => (trangThai === 'chay' || trangThai === 'dem' ? dung() : chay());

function doiTocDo(them: number) {
  tt.tocDo = Math.max(60, Math.min(260, tt.tocDo + them));
  lay<HTMLInputElement>('#toc-do').value = String(tt.tocDo);
  manNhac.dataset.tocDoPx = tocDoPx().toFixed(3);
  capNhatTrang();
  apDung();
  luu();
  hienNut();
}
function doiViTri(px: number) {
  viTri = Math.max(0, Math.min(tong, viTri + px));
  viTriDich = viTri;
  if (trangThai === 'het' && viTri < tong) datTrangThai('dung');
  apDung();
}
/** Nhảy tới đầu đoạn sau (huong 1) hoặc đoạn trước (huong -1) */
function nhayDoan(huong: 1 | -1) {
  const moc = Array.from(cuon.children as HTMLCollectionOf<HTMLElement>).map((el) => el.offsetTop);
  const dich = huong > 0 ? moc.find((y) => y > viTri + 2) : [...moc].reverse().find((y) => y < viTri - 2);
  doiViTri((dich ?? (huong > 0 ? tong : 0)) - viTri);
  hienNut();
}

// ---------- Cuộn theo giọng nói ----------
let nhanDang: InstanceType<HamNhanDang> | null = null;
let dangNghe = false;
let viTriTu = 0;
let viTriDich = 0;
function baoNhac(chu: string | null, ms = 4500) {
  const el = lay('#bao-nhac');
  el.hidden = !chu;
  if (chu) {
    el.textContent = chu;
    window.setTimeout(() => {
      if (el.textContent === chu) el.hidden = true;
    }, ms);
  }
}
function batNghe() {
  if (!NhanDang || dangNghe) return;
  dangNghe = true;
  lay('#nhan-nghe').hidden = false;
  const r = new NhanDang();
  r.lang = 'vi-VN';
  r.continuous = true;
  r.interimResults = true;
  r.maxAlternatives = 1;
  r.onresult = (e) => {
    let chu = '';
    for (let i = e.resultIndex; i < e.results.length; i++) chu += ` ${e.results[i][0].transcript}`;
    const j = doViTri(tuKB, chu, viTriTu);
    if (j < 0) return;
    for (let k = viTriTu; k <= j; k++) tuKB[k]?.el.classList.add('da-doc');
    for (let k = j + 1; k < Math.min(tuKB.length, viTriTu + 50); k++) tuKB[k]?.el.classList.remove('da-doc');
    viTriTu = j;
    viTriDich = Math.min(tong, tuKB[j].el.offsetTop);
    manNhac.dataset.tuDangDoc = String(j);
  };
  r.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      baoNhac(
        e.error === 'audio-capture'
          ? 'Không tìm thấy micro. Chữ chuyển sang tự cuộn theo tốc độ.'
          : 'Trình duyệt chưa cho dùng micro. Bạn cho phép micro rồi bật lại. Chữ chuyển sang tự cuộn theo tốc độ.',
      );
      tt.theoGiong = false;
      capNhatTrang();
      tatNghe();
    } else if (e.error === 'network') baoNhac('Nhận dạng giọng nói cần mạng Internet. Kiểm tra kết nối rồi thử lại.');
  };
  // Chrome tự ngắt sau 1 lúc im lặng: còn đang đọc thì bật lại
  r.onend = () => {
    if (dangNghe && nhanDang === r)
      try {
        r.start();
      } catch {
        /* đang khởi động lại */
      }
  };
  nhanDang = r;
  try {
    r.start();
  } catch {
    tatNghe();
  }
}
function tatNghe() {
  dangNghe = false;
  lay('#nhan-nghe').hidden = true;
  const r = nhanDang;
  nhanDang = null;
  try {
    r?.abort();
  } catch {
    /* bỏ qua */
  }
}
function doiGiongTrongMan() {
  if (!coGiong) return;
  const dangChay = trangThai === 'chay' || trangThai === 'dem';
  if (dangChay) dung();
  doiGiong();
  apDung();
  if (dangChay) chay();
  hienNut();
}

// ---------- Quay video ----------
let quay: { rec: MediaRecorder; manh: Blob[]; bat: number; kieu: string; luongRieng: boolean } | null = null;
let banQuay: { blob: Blob; ten: string; giay: number } | null = null;
let henGio = 0;
function kieuQuay(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  return (
    [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ].find((k) => MediaRecorder.isTypeSupported(k)) ?? null
  );
}
async function batQuay() {
  const kieu = kieuQuay();
  if (!kieu || !navigator.mediaDevices?.getUserMedia) {
    baoNhac('Trình duyệt này chưa quay được video. Bạn dùng Chrome, Edge, Firefox hoặc Safari bản mới.');
    return;
  }
  lay('#xong-quay').hidden = true;
  const nut = lay<HTMLButtonElement>('#n-quay');
  nut.disabled = true;
  let s: MediaStream;
  try {
    s = await navigator.mediaDevices.getUserMedia({ video: rangBuocHinh(), audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    nut.disabled = false;
    baoNhac(loiCamera(e, ' và micro'), 7000);
    return;
  }
  nut.disabled = false;
  if (!dangMo) {
    s.getTracks().forEach((t) => t.stop());
    return;
  }
  // dùng luồng có tiếng làm nền thay cho luồng camera không tiếng
  luong?.getTracks().forEach((t) => t.stop());
  luong = s;
  hienCamera(s);
  const rec = new MediaRecorder(s, { mimeType: kieu, videoBitsPerSecond: tt.phanGiai === '1080' ? 8_000_000 : 5_000_000 });
  const manh: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && manh.push(e.data);
  quay = { rec, manh, bat: performance.now(), kieu, luongRieng: !camera };
  rec.onstop = () => xongQuay(rec, manh, kieu);
  rec.start(500);
  nut.setAttribute('aria-pressed', 'true');
  nut.setAttribute('aria-label', 'Dừng quay video');
  lay('#nhan-quay').hidden = false;
  lay('#gio-quay').textContent = '0:00';
  manNhac.dataset.dangQuay = '';
  window.clearInterval(henGio);
  henGio = window.setInterval(() => {
    if (quay) lay('#gio-quay').textContent = dongHo((performance.now() - quay.bat) / 1000);
  }, 500);
}
function dungQuay() {
  if (!quay) return;
  const q = quay;
  quay = null;
  window.clearInterval(henGio);
  if (q.rec.state !== 'inactive') q.rec.stop();
  lay('#n-quay').setAttribute('aria-pressed', 'false');
  lay('#n-quay').setAttribute('aria-label', 'Bắt đầu quay video');
  lay('#nhan-quay').hidden = true;
  delete manNhac.dataset.dangQuay;
  banQuay = { blob: new Blob(), ten: '', giay: (performance.now() - q.bat) / 1000 };
}
function xongQuay(rec: MediaRecorder, manh: Blob[], kieu: string) {
  const loai = kieu.split(';')[0];
  const duoi = loai === 'video/mp4' ? 'mp4' : 'webm';
  const blob = new Blob(manh, { type: loai });
  const giay = banQuay?.giay ?? 0;
  const luc = new Date();
  const ten = `quay-nhac-chu-${luc.getFullYear()}${String(luc.getMonth() + 1).padStart(2, '0')}${String(luc.getDate()).padStart(2, '0')}-${String(luc.getHours()).padStart(2, '0')}${String(luc.getMinutes()).padStart(2, '0')}.${duoi}`;
  banQuay = { blob, ten, giay };
  const moTa = `Đã quay ${dongHo(giay)}, ${duoi.toUpperCase()} ${dinhDangDungLuong(blob.size)}`;
  lay('#xong-quay-chu').textContent = moTa;
  lay('#ban-quay-chu').textContent = `Bản quay gần nhất: ${dongHo(giay)}, ${duoi.toUpperCase()} ${dinhDangDungLuong(blob.size)}`;
  lay('#ban-quay').hidden = false;
  if (dangMo) lay('#xong-quay').hidden = false;
  manNhac.dataset.daQuay = String(blob.size);
  // camera nền không bật thì tắt luồng sau khi quay; có bật thì giữ hình nhưng tắt micro
  if (rec.stream === luong) {
    if (!camera) tatCamera();
    else luong?.getAudioTracks().forEach((t) => t.stop());
  } else rec.stream.getTracks().forEach((t) => t.stop());
}
const taiBanQuay = () => banQuay?.blob.size && taiBlob(banQuay.blob, banQuay.ten);
lay('#n-tai-quay').addEventListener('click', () => {
  taiBanQuay();
  lay('#xong-quay').hidden = true;
});
lay('#n-dong-quay').addEventListener('click', () => (lay('#xong-quay').hidden = true));
lay('#nut-tai-quay').addEventListener('click', taiBanQuay);
const doiQuay = () => (quay ? dungQuay() : batQuay());
lay('#n-quay').addEventListener('click', () => {
  doiQuay();
  hienNut();
});

async function giuManHinh() {
  let khoa: { release: () => Promise<void> } | null = null;
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (k: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    khoa = wl ? await wl.request('screen') : null;
  } catch {
    khoa = null;
  }
  if (!dangMo) {
    khoa?.release().catch(() => {});
    return;
  }
  khoaManHinh?.release().catch(() => {});
  khoaManHinh = khoa;
  manNhac.dataset.giuManHinh = khoa ? 'co' : 'khong';
}

type PhanTuToanManHinh = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type TaiLieuToanManHinh = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const dangToanManHinh = () => !!(document.fullscreenElement ?? (document as TaiLieuToanManHinh).webkitFullscreenElement);

function roiToanManHinh() {
  if (!dangToanManHinh()) return;
  const d = document as TaiLieuToanManHinh;
  (d.exitFullscreen ? d.exitFullscreen() : Promise.resolve(d.webkitExitFullscreen?.()))?.catch?.(() => {});
}

async function mo() {
  if (dangMo) return;
  if (!tt.kichBan.trim()) {
    baoLoi(loi, 'Chưa có kịch bản. Bạn dán kịch bản vào ô hoặc bấm “Dùng thử mẫu” nhé.');
    oKichBan.focus();
    return;
  }
  baoLoi(loi, null);
  tuKB = dungKichBan(cuon, tt.kichBan);
  soTu = demTu(tt.kichBan);
  viTri = 0;
  viTriTu = 0;
  viTriDich = 0;
  dangMo = true;
  manNhac.hidden = false;
  lay('#xong-quay').hidden = true;
  document.documentElement.style.overflow = 'hidden';
  datTrangThai('dung');
  // iPhone không cho phần tử thường vào toàn màn hình: khi đó màn nhắc chữ vẫn phủ kín khung trình duyệt
  try {
    const el = manNhac as PhanTuToanManHinh;
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else await el.webkitRequestFullscreen?.();
  } catch {
    /* không vào được toàn màn hình thì dùng lớp phủ */
  }
  // người dùng có thể đã bấm thoát trong lúc chờ: khi đó trả lại màn hình thường và dừng hẳn
  if (!dangMo) {
    roiToanManHinh();
    return;
  }
  await document.fonts.load(`600 ${tt.coChu}px ${PHONG[tt.phong] ?? PHONG.montserrat}`, tt.kichBan.slice(0, 400)).catch(() => []);
  await document.fonts.ready;
  if (!dangMo) return;
  doLai();
  giuManHinh();
  if (camera) {
    luong = await moCamera();
    if (luong && dangMo) hienCamera(luong);
    else {
      tatCamera();
      if (!luong) camera = false;
      capNhatTrang();
    }
  }
  if (!dangMo) return;
  nutChay.focus();
  chay();
}

function thoat() {
  if (!dangMo) return;
  dangMo = false;
  // đang quay thì dừng và giữ bản quay để tải ở trang chính
  dungQuay();
  tatNghe();
  datTrangThai('dung');
  cancelAnimationFrame(raf);
  raf = 0;
  window.clearTimeout(henAnNut);
  if (!quay) tatCamera();
  khoaManHinh?.release().catch(() => {});
  khoaManHinh = null;
  manNhac.hidden = true;
  document.documentElement.style.overflow = '';
  delete manNhac.dataset.giuManHinh;
  roiToanManHinh();
  lay<HTMLButtonElement>('#nut-bat-dau').focus();
}

lay('#nut-bat-dau').addEventListener('click', mo);
nutChay.addEventListener('click', doiChay);
lay('#n-ve-dau').addEventListener('click', () => {
  viTri = 0;
  viTriTu = 0;
  viTriDich = 0;
  tuKB.forEach((t) => t.el.classList.remove('da-doc'));
  if (trangThai !== 'dung') datTrangThai('dung');
  tatNghe();
  apDung();
  hienNut();
});
lay('#n-cham').addEventListener('click', () => doiTocDo(-10));
lay('#n-nhanh').addEventListener('click', () => doiTocDo(10));
lay('#n-lat').addEventListener('click', () => {
  tt.latNgang = !tt.latNgang;
  capNhatTrang();
  doLai();
  luu();
  hienNut();
});
lay('#n-giong').addEventListener('click', doiGiongTrongMan);
lay('#n-thoat').addEventListener('click', thoat);

document.addEventListener('keydown', (e) => {
  if (!dangMo || e.ctrlKey || e.metaKey || e.altKey) return;
  const phim: Record<string, () => void> = {
    ' ': doiChay,
    Enter: doiChay,
    b: doiChay,
    B: doiChay,
    '.': doiChay,
    ArrowUp: () => doiTocDo(10),
    ArrowDown: () => doiTocDo(-10),
    ArrowLeft: () => doiViTri(-tocDoPx() * 5),
    ArrowRight: () => doiViTri(tocDoPx() * 5),
    PageDown: () => nhayDoan(1),
    PageUp: () => nhayDoan(-1),
    Home: () => doiViTri(-tong),
    r: doiQuay,
    R: doiQuay,
    g: doiGiongTrongMan,
    G: doiGiongTrongMan,
    Escape: thoat,
  };
  const viec = phim[e.key];
  if (!viec) return;
  // Enter và phím cách đang đứng ở 1 nút sẽ tự bấm nút đó, bỏ tiêu điểm để không chạy 2 lần
  const dangONut = (document.activeElement as HTMLElement | null)?.closest?.('button');
  if ((e.key === 'Enter' || e.key === ' ') && dangONut && dangONut !== nutChay && e.key === 'Enter') return;
  e.preventDefault();
  if (e.key === ' ' || e.key === 'Enter') (document.activeElement as HTMLElement | null)?.blur();
  viec();
});

// Ra vào toàn màn hình thì đo lại. Bấm Esc lần đầu trình duyệt chỉ thoát toàn màn hình,
// màn nhắc chữ vẫn phủ kín trang và chạy tiếp; bấm Esc lần nữa (hoặc nút thoát) mới đóng.
for (const sk of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(sk, () => dangMo && doLai());
window.addEventListener('resize', () => dangMo && doLai());
document.addEventListener('visibilitychange', () => {
  if (!dangMo) return;
  if (document.hidden && !quay) dung();
  else if (!document.hidden) giuManHinh();
});

// Chạm vào vùng chữ: chạm nhẹ là dừng / chạy, kéo dọc là tự cuộn. Lăn chuột cũng cuộn được.
const vung = lay('#vung-chu');
let cham: { id: number; y: number; daKeo: boolean } | null = null;
vung.addEventListener('pointerdown', (e) => {
  cham = { id: e.pointerId, y: e.clientY, daKeo: false };
  vung.setPointerCapture(e.pointerId);
});
vung.addEventListener('pointermove', (e) => {
  if (!cham || e.pointerId !== cham.id) {
    hienNut();
    return;
  }
  const dy = e.clientY - cham.y;
  if (!cham.daKeo && Math.abs(dy) < 8) return;
  cham.daKeo = true;
  cham.y = e.clientY;
  doiViTri(tt.latDoc ? dy : -dy);
});
vung.addEventListener('pointerup', (e) => {
  if (!cham || e.pointerId !== cham.id) return;
  const daKeo = cham.daKeo;
  cham = null;
  if (!daKeo) doiChay();
});
vung.addEventListener('pointercancel', () => (cham = null));
manNhac.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    doiViTri(e.deltaY);
    hienNut();
  },
  { passive: false },
);
