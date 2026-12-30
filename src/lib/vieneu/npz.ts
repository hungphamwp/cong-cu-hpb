// Đọc file .npz (zip chứa các mảng .npy của NumPy) mà không cần thư viện ngoài.
// Chỉ cần đúng phần VieNeu dùng: mảng float32 / int64, thứ tự C, file zip không nén (np.savez) hoặc nén deflate.

export interface MangNpy {
  kieu: string;
  hinh: number[];
  duLieu: Float32Array | Int32Array | BigInt64Array | Float64Array;
}

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

async function giaiDeflate(b: Uint8Array): Promise<Uint8Array> {
  const ds = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}

export function docNpy(b: Uint8Array): MangNpy {
  if (b[0] !== 0x93 || String.fromCharCode(...b.subarray(1, 6)) !== 'NUMPY') throw new Error('npy: sai định dạng');
  const ban = b[6];
  const daiDau = ban === 1 ? u16(b, 8) : u32(b, 8);
  const batDau = ban === 1 ? 10 : 12;
  const dau = new TextDecoder().decode(b.subarray(batDau, batDau + daiDau));
  const kieu = /'descr':\s*'([^']+)'/.exec(dau)?.[1] ?? '';
  if (/'fortran_order':\s*True/.test(dau)) throw new Error('npy: không hỗ trợ thứ tự Fortran');
  const hinh = (/'shape':\s*\(([^)]*)\)/.exec(dau)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);
  const vt = batDau + daiDau;
  const soPt = hinh.reduce((a, c) => a * c, 1);
  // chép ra vùng nhớ mới để chắc chắn căn lề 8 byte
  const tho = b.slice(vt, vt + soPt * (kieu.endsWith('8') ? 8 : 4)).buffer;
  let duLieu: MangNpy['duLieu'];
  if (kieu === '<f4') duLieu = new Float32Array(tho);
  else if (kieu === '<i4') duLieu = new Int32Array(tho);
  else if (kieu === '<i8') duLieu = new BigInt64Array(tho);
  else if (kieu === '<f8') duLieu = new Float64Array(tho);
  else throw new Error(`npy: chưa hỗ trợ kiểu ${kieu}`);
  return { kieu, hinh, duLieu };
}

/** Đọc mọi mảng trong file .npz → { tên (không đuôi .npy): mảng } */
export async function docNpz(b: Uint8Array): Promise<Record<string, MangNpy>> {
  // tìm bản ghi "end of central directory" ở cuối file
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (u32(b, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('npz: không phải file zip');
  const soMuc = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const kq: Record<string, MangNpy> = {};
  for (let k = 0; k < soMuc; k++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('npz: hỏng mục lục');
    const nen = u16(b, p + 10);
    let coNen = u32(b, p + 20);
    const daiTen = u16(b, p + 28);
    const daiThem = u16(b, p + 30);
    const daiGhiChu = u16(b, p + 32);
    let vtDau = u32(b, p + 42);
    const ten = new TextDecoder().decode(b.subarray(p + 46, p + 46 + daiTen));
    // zip64 (file > 4 GB) không cần tới ở đây; trường phụ zip64 chỉ có khi kích thước = 0xffffffff
    if (coNen === 0xffffffff || vtDau === 0xffffffff) {
      const them = b.subarray(p + 46 + daiTen, p + 46 + daiTen + daiThem);
      for (let q = 0; q + 4 <= them.length; ) {
        const id = u16(them, q);
        const sz = u16(them, q + 2);
        if (id === 0x0001) {
          let r = q + 4;
          const doc8 = () => {
            const v = u32(them, r) + u32(them, r + 4) * 2 ** 32;
            r += 8;
            return v;
          };
          if (u32(b, p + 24) === 0xffffffff) doc8();
          if (coNen === 0xffffffff) coNen = doc8();
          if (vtDau === 0xffffffff) vtDau = doc8();
        }
        q += 4 + sz;
      }
    }
    const daiTenL = u16(b, vtDau + 26);
    const daiThemL = u16(b, vtDau + 28);
    const batDau = vtDau + 30 + daiTenL + daiThemL;
    let duLieu = b.subarray(batDau, batDau + coNen);
    if (nen === 8) duLieu = await giaiDeflate(duLieu);
    else if (nen !== 0) throw new Error(`npz: kiểu nén ${nen} chưa hỗ trợ`);
    kq[ten.replace(/\.npy$/, '')] = docNpy(duLieu);
    p += 46 + daiTen + daiThem + daiGhiChu;
  }
  return kq;
}
