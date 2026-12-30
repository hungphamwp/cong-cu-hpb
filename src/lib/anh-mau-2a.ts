// Ảnh mẫu cho công cụ tách nền: 1 chiếc cốc sứ đặt trên bàn, phía sau là cảnh đồi núi.
// Vẽ bằng canvas để người dùng bấm thử mà không cần có ảnh.
import { veAnhMau } from './anh';

export function veAnhSanPham(rong = 1200, cao = 900, kieu = 0): HTMLCanvasElement {
  const cv = veAnhMau(rong, cao, kieu === 0 ? 1 : 0);
  const c = cv.getContext('2d')!;
  // che chữ "Ảnh mẫu HPB" của cảnh nền bằng mặt bàn
  const matBan = cao * 0.72;
  const gBan = c.createLinearGradient(0, matBan, 0, cao);
  gBan.addColorStop(0, kieu === 0 ? '#C9A27A' : '#8C6B52');
  gBan.addColorStop(1, kieu === 0 ? '#A67C52' : '#5E4636');
  c.fillStyle = gBan;
  c.fillRect(0, matBan, rong, cao - matBan);

  const mau = kieu === 0 ? { sang: '#FF8A5C', toi: '#D9482B', mieng: '#7A2A18' } : { sang: '#5C8DFF', toi: '#2B49D9', mieng: '#182A7A' };
  const tx = rong * 0.5;
  const r = Math.min(rong, cao) * 0.21;
  const dinh = cao * 0.3;
  const day = cao * 0.82;

  // bóng dưới đáy cốc
  c.fillStyle = 'rgba(40, 20, 10, 0.28)';
  c.beginPath();
  c.ellipse(tx + r * 0.15, day, r * 1.25, r * 0.2, 0, 0, Math.PI * 2);
  c.fill();

  // quai cốc
  c.strokeStyle = mau.toi;
  c.lineWidth = r * 0.24;
  c.beginPath();
  c.ellipse(tx + r * 1.02, (dinh + day) / 2, r * 0.5, r * 0.72, 0, -Math.PI / 2, Math.PI / 2);
  c.stroke();

  // thân cốc
  const gThan = c.createLinearGradient(tx - r, 0, tx + r, 0);
  gThan.addColorStop(0, mau.toi);
  gThan.addColorStop(0.3, mau.sang);
  gThan.addColorStop(1, mau.toi);
  c.fillStyle = gThan;
  c.beginPath();
  c.moveTo(tx - r, dinh);
  c.lineTo(tx - r * 0.86, day - r * 0.12);
  c.quadraticCurveTo(tx, day + r * 0.2, tx + r * 0.86, day - r * 0.12);
  c.lineTo(tx + r, dinh);
  c.closePath();
  c.fill();

  // miệng cốc
  c.fillStyle = mau.mieng;
  c.beginPath();
  c.ellipse(tx, dinh, r, r * 0.2, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#FFE9DC';
  c.lineWidth = r * 0.05;
  c.stroke();

  // vệt sáng trên thân
  c.fillStyle = 'rgba(255, 255, 255, 0.35)';
  c.beginPath();
  c.ellipse(tx - r * 0.52, (dinh + day) / 2, r * 0.09, r * 0.75, 0.04, 0, Math.PI * 2);
  c.fill();
  return cv;
}
