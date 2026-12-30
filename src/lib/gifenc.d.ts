// Khai báo kiểu cho thư viện gifenc (giấy phép MIT), thư viện không kèm sẵn file kiểu.
declare module 'gifenc' {
  export type BangMau = number[][];
  export interface GifEncoder {
    writeFrame(
      chiSo: Uint8Array,
      rong: number,
      cao: number,
      tuyChon?: { palette?: BangMau; delay?: number; repeat?: number; transparent?: boolean; dispose?: number },
    ): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
  }
  export function GIFEncoder(tuyChon?: { auto?: boolean; initialCapacity?: number }): GifEncoder;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, soMau: number, tuyChon?: { format?: string }): BangMau;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, bang: BangMau, kieu?: string): Uint8Array;
}
