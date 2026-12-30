// Nơi lấy file mô hình VieNeu: dùng chung cho luồng phụ và trang (trang cần để biết giọng đã lưu trong máy chưa).
// Không import may-doc.ts để trang khỏi phải tải cả máy đọc.
const KHO_VIENEU = 'pnnbao-ump/VieNeu-TTS-v3-Turbo';
const KHO_MOSS = 'OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX';

/** tên kho lưu file mô hình trong trình duyệt (Cache Storage) */
export const TEN_KHO_VIENEU = 'hpb-giong-vieneu';
/** khoá phiên bản trên Hugging Face để file trong kho trình duyệt luôn khớp nhau */
export const BAN_HF: Record<string, string> = {
  [KHO_VIENEU]: 'b5daee790bf7f94da74232259b4d8388dd2b80a7',
  [KHO_MOSS]: 'ceff0d0749bfb3fa2d61149794ec6feef0d1e1ae',
};
/** kho rỗng: duong là địa chỉ đầy đủ (file của trang) */
export const urlTep = (kho: string, duong: string) => (kho ? `https://huggingface.co/${kho}/resolve/${BAN_HF[kho] ?? 'main'}/${duong}` : duong);

/** file lớn nhất của từng mức chính xác: có trong kho trình duyệt thì coi như đã lưu */
export const TEP_DAU_HIEU = {
  fp32: urlTep(KHO_VIENEU, 'onnx_update/vieneu_backbone_shared.data'),
  int8: urlTep(KHO_VIENEU, 'onnx_int8/vieneu_backbone_shared.data'),
} as const;
