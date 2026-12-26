import * as THREE from "three";

export type ToonExpression = "calm" | "shock" | "panic" | "think" | "sad" | "happy" | "awe";
export type ToonRole = "citizen" | "engineer" | "farmer" | "child" | "announcer";
export type ToonProp = "none" | "phone" | "flashlight" | "clipboard" | "lantern";

export interface ToonCharSpec {
  role: ToonRole;
  expression: ToonExpression;
  shirtColor: string;
  hat?: "hardhat" | "nonla" | "cap" | "none";
  prop?: ToonProp;
  scale?: number;
  facing?: 1 | -1;
}

const INK = "#241726";

/**
 * Nhân vật 2D bean-head chuẩn chất lượng @RicksClips3000:
 * - Đường nét mực tím đậm có độ dày-mảnh tự nhiên, cổ áo/cúc áo/túi áo chi tiết
 * - Biểu cảm khuôn mặt rõ nét (mắt to, lông mày dày, giọt mồ hôi, miệng nói)
 * - Cầm đạo cụ thực tế trên tay (điện thoại phát sáng, đèn pin, bảng kẹp, đèn lồng)
 */
export function createToonCharacterTexture(spec: ToonCharSpec, blink = false, talkOpen = 0): THREE.CanvasTexture {
  const W = 640;
  const H = 960;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);

  if (spec.facing === -1) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }

  const isChild = spec.role === "child";
  const cx = W / 2;
  const soleY = H - 30;
  const legH = isChild ? 185 : 265;
  const torsoH = isChild ? 180 : 250;
  const hipY = soleY - legH;
  const shoulderY = hipY - torsoH;
  const headR = isChild ? 118 : 138;
  const headY = shoulderY - headR * 0.88;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Bóng tiếp đất mềm
  ctx.fillStyle = "rgba(18, 12, 28, 0.34)";
  ctx.beginPath();
  ctx.ellipse(cx + 8, soleY + 4, 108, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Chân & giày có chi tiết đế
  ctx.strokeStyle = INK;
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(cx - 38, hipY - 8);
  ctx.lineTo(cx - 52, soleY - 14);
  ctx.moveTo(cx + 38, hipY - 8);
  ctx.lineTo(cx + 52, soleY - 14);
  ctx.stroke();

  ctx.fillStyle = "#334155";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.ellipse(cx - 60, soleY - 12, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx + 60, soleY - 12, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  // 3. Thân áo chi tiết (cổ áo, hàng cúc, mảng sáng-tối 2 tông)
  const torsoW = isChild ? 124 : 156;
  ctx.fillStyle = spec.shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.roundRect(cx - torsoW / 2, shoulderY, torsoW, torsoH, 48);
  ctx.fill();
  // Bóng 2 tông mềm bên phải áo
  ctx.fillStyle = "rgba(24, 16, 42, 0.18)";
  ctx.beginPath();
  ctx.roundRect(cx + 12, shoulderY + 8, torsoW / 2 - 16, torsoH - 16, 32);
  ctx.fill();
  // Cổ áo chữ V trắng + cúc áo
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.moveTo(cx - 28, shoulderY + 4);
  ctx.lineTo(cx, shoulderY + 44);
  ctx.lineTo(cx + 28, shoulderY + 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.fillStyle = INK;
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    ctx.arc(cx, shoulderY + 76 + b * 44, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Viền ngoài thân áo
  ctx.strokeStyle = INK;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.roundRect(cx - torsoW / 2, shoulderY, torsoW, torsoH, 48);
  ctx.stroke();

  if (spec.role === "engineer") {
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(cx - torsoW / 2 + 12, shoulderY + torsoH * 0.56);
    ctx.lineTo(cx + torsoW / 2 - 12, shoulderY + torsoH * 0.56);
    ctx.moveTo(cx - torsoW / 2 + 12, shoulderY + torsoH * 0.78);
    ctx.lineTo(cx + torsoW / 2 - 12, shoulderY + torsoH * 0.78);
    ctx.stroke();
  }

  // 4. Tay & đạo cụ cầm tay
  ctx.strokeStyle = INK;
  ctx.lineWidth = 15;
  const prop = spec.prop ?? "none";
  const raised = spec.expression === "shock" || spec.expression === "panic";

  // Tay trái
  ctx.beginPath();
  if (raised && prop === "none") {
    ctx.moveTo(cx - torsoW / 2 + 4, shoulderY + 42);
    ctx.quadraticCurveTo(cx - torsoW - 36, shoulderY - 12, cx - torsoW - 8, shoulderY - 78);
  } else {
    ctx.moveTo(cx - torsoW / 2 + 4, shoulderY + 46);
    ctx.quadraticCurveTo(cx - torsoW * 0.92, shoulderY + 128, cx - torsoW * 0.74, hipY + 12);
  }
  ctx.stroke();

  // Tay phải (cầm đạo cụ nếu có)
  ctx.beginPath();
  if (prop !== "none") {
    ctx.moveTo(cx + torsoW / 2 - 4, shoulderY + 48);
    ctx.quadraticCurveTo(cx + torsoW * 0.95, shoulderY + 95, cx + torsoW * 1.05, shoulderY + 38);
  } else if (raised) {
    ctx.moveTo(cx + torsoW / 2 - 4, shoulderY + 42);
    ctx.quadraticCurveTo(cx + torsoW + 36, shoulderY - 12, cx + torsoW + 8, shoulderY - 78);
  } else {
    ctx.moveTo(cx + torsoW / 2 - 4, shoulderY + 46);
    ctx.quadraticCurveTo(cx + torsoW * 0.92, shoulderY + 128, cx + torsoW * 0.74, hipY + 12);
  }
  ctx.stroke();

  // Vẽ đạo cụ trên tay phải
  const hx = cx + torsoW * 1.08;
  const hy = shoulderY + 34;
  if (prop === "phone") {
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(hx - 22, hy - 44, 44, 72, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(hx - 15, hy - 34, 30, 50);
  } else if (prop === "flashlight") {
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(hx - 14, hy - 14, 62, 26, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(254, 240, 138, 0.45)";
    ctx.beginPath();
    ctx.moveTo(hx + 48, hy - 14);
    ctx.lineTo(hx + 145, hy - 54);
    ctx.lineTo(hx + 145, hy + 52);
    ctx.lineTo(hx + 48, hy + 12);
    ctx.closePath();
    ctx.fill();
  } else if (prop === "clipboard") {
    ctx.fillStyle = "#b45309";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(hx - 28, hy - 46, 58, 76, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(hx - 20, hy - 34, 42, 54);
  }

  // 5. Đầu hạt đậu (Bean head h/w ~0.94, có bóng mềm 2 tông)
  ctx.fillStyle = "#fbf7f0";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.ellipse(cx, headY, headR * 1.04, headR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(42, 30, 65, 0.09)";
  ctx.beginPath();
  ctx.ellipse(cx + 22, headY + 18, headR * 0.84, headR * 0.74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, headY, headR * 1.04, headR * 0.94, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 6. Mắt & lông mày biểu cảm sắc nét kiểu @RicksClips3000
  const eyeDX = headR * 0.38;
  const eyeY = headY - 8;
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 10;

  if (blink) {
    ctx.beginPath();
    ctx.moveTo(cx - eyeDX - 18, eyeY); ctx.lineTo(cx - eyeDX + 18, eyeY);
    ctx.moveTo(cx + eyeDX - 18, eyeY); ctx.lineTo(cx + eyeDX + 18, eyeY);
    ctx.stroke();
  } else if (spec.expression === "shock" || spec.expression === "panic" || spec.expression === "awe") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx - eyeDX, eyeY, 24, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + eyeDX, eyeY, 24, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx - eyeDX, eyeY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + eyeDX, eyeY, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx - eyeDX, eyeY, 12, 17, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + eyeDX, eyeY, 12, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lông mày dày biểu cảm
  ctx.lineWidth = 11;
  ctx.beginPath();
  if (spec.expression === "panic" || spec.expression === "sad") {
    ctx.moveTo(cx - eyeDX - 22, eyeY - 26); ctx.lineTo(cx - eyeDX + 18, eyeY - 42);
    ctx.moveTo(cx + eyeDX + 22, eyeY - 26); ctx.lineTo(cx + eyeDX - 18, eyeY - 42);
  } else if (spec.expression === "shock") {
    ctx.moveTo(cx - eyeDX - 20, eyeY - 42); ctx.quadraticCurveTo(cx - eyeDX, eyeY - 56, cx - eyeDX + 20, eyeY - 42);
    ctx.moveTo(cx + eyeDX - 20, eyeY - 42); ctx.quadraticCurveTo(cx + eyeDX, eyeY - 56, cx + eyeDX + 20, eyeY - 42);
  } else {
    ctx.moveTo(cx - eyeDX - 20, eyeY - 34); ctx.lineTo(cx - eyeDX + 18, eyeY - 34);
    ctx.moveTo(cx + eyeDX - 18, eyeY - 34); ctx.lineTo(cx + eyeDX + 20, eyeY - 34);
  }
  ctx.stroke();

  // Giọt mồ hôi khi hoảng/lo
  if (spec.expression === "panic" || spec.expression === "shock") {
    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx + headR * 0.78, headY - 54);
    ctx.quadraticCurveTo(cx + headR * 0.94, headY - 14, cx + headR * 0.78, headY - 8);
    ctx.quadraticCurveTo(cx + headR * 0.62, headY - 14, cx + headR * 0.78, headY - 54);
    ctx.fill(); ctx.stroke();
  }

  // 7. Miệng (có hàm răng trắng khi sốc/cười giống RicksClips)
  const mouthY = headY + 50;
  ctx.lineWidth = 10;
  ctx.beginPath();
  if (spec.expression === "shock" || spec.expression === "panic") {
    ctx.fillStyle = INK;
    ctx.ellipse(cx, mouthY + 4, 28, 32 + talkOpen * 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 18, mouthY - 18, 36, 12);
  } else if (spec.expression === "happy" || spec.expression === "awe") {
    ctx.fillStyle = "#ffffff";
    ctx.arc(cx, mouthY - 6, 32, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (spec.expression === "sad") {
    ctx.arc(cx, mouthY + 26, 28, 1.2 * Math.PI, 1.8 * Math.PI);
    ctx.stroke();
  } else {
    ctx.moveTo(cx - 26, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + (talkOpen > 0.3 ? 18 : 8), cx + 26, mouthY);
    ctx.stroke();
  }

  // 8. Tóc / Mũ đặc trưng
  const hat = spec.hat ?? (spec.role === "engineer" ? "hardhat" : spec.role === "farmer" ? "nonla" : "none");
  if (hat === "hardhat") {
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, headY - headR * 0.42, headR * 0.96, Math.PI, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(cx - headR * 1.15, headY - headR * 0.52, headR * 2.3, 28, 12);
    ctx.fill(); ctx.stroke();
  } else if (hat === "nonla") {
    ctx.fillStyle = "#f5deb3";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx, headY - headR * 1.65);
    ctx.lineTo(cx - headR * 1.62, headY - headR * 0.34);
    ctx.lineTo(cx + headR * 1.62, headY - headR * 0.34);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (hat === "cap") {
    ctx.fillStyle = "#2563eb";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.arc(cx, headY - headR * 0.44, headR * 0.93, Math.PI, 0);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - headR * 0.9, headY - headR * 0.44);
    ctx.lineTo(cx + headR * 1.4, headY - headR * 0.40);
    ctx.stroke();
  } else {
    // Mái tóc hoạt hình rõ nét kiểu RicksClips
    ctx.fillStyle = "#3b2314";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, headY - headR * 0.46, headR * 0.96, Math.PI * 1.06, Math.PI * 1.94);
    ctx.quadraticCurveTo(cx + 30, headY - headR * 0.78, cx - 10, headY - headR * 0.65);
    ctx.quadraticCurveTo(cx - 50, headY - headR * 0.82, cx - headR * 0.92, headY - headR * 0.52);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function makeToonBillboard(spec: ToonCharSpec, x: number, z: number): THREE.Sprite {
  const tex = createToonCharacterTexture(spec);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  const s = (spec.scale ?? 1.0) * (spec.role === "child" ? 1.8 : 2.55);
  sprite.scale.set(s * (640 / 960), s, 1);
  sprite.position.set(x, s / 2, z);
  return sprite;
}
