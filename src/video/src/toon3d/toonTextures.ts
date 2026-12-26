import * as THREE from "three";

/**
 * Tạo texture vẽ tay Canvas2D sắc nét (gạch, mái ngói, đường nhựa, cỏ, màn hình lưới điện 500kV)
 * giúp thế giới 3D có chiều sâu & chất họa giống @RicksClips3000 thay vì khối màu phẳng.
 */

export function makePaintedWallTexture(baseHex: string, trimHex: string, windowLit: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  // Nền tường chuyển sắc nhẹ (sáng trên, trầm dưới tạo chiều sâu)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(1, trimHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Vệt gạch / vữa vẽ tay nhẹ
  ctx.strokeStyle = "rgba(25, 18, 35, 0.14)";
  ctx.lineWidth = 3;
  for (let y = 24; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    const off = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = off; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  // Chân đế tường (plinth) & diềm mái (cornice)
  ctx.fillStyle = "rgba(25, 18, 35, 0.22)";
  ctx.fillRect(0, 456, 512, 56);
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fillRect(0, 0, 512, 26);

  // Lưới cửa sổ có khung gỗ/sắt, song cửa & bệ cửa (sill)
  const cols = [58, 206, 354];
  const rows = [62, 204, 342];
  for (const wy of rows) {
    for (const wx of cols) {
      const ww = 96;
      const wh = 96;
      // Bóng hốc cửa
      ctx.fillStyle = "#1e1b2e";
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
      // Kính cửa sổ
      if (windowLit) {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, "#fffbeb");
        wg.addColorStop(1, "#fbbf24");
        ctx.fillStyle = wg;
      } else {
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, "#334155");
        wg.addColorStop(1, "#0f172a");
        ctx.fillStyle = wg;
      }
      ctx.fillRect(wx, wy, ww, wh);
      // Chéo phản chiếu kính nhẹ
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(wx + 8, wy);
      ctx.lineTo(wx + 34, wy);
      ctx.lineTo(wx, wy + 52);
      ctx.lineTo(wx, wy + 24);
      ctx.closePath();
      ctx.fill();
      // Song cửa hình chữ thập + viền mực
      ctx.strokeStyle = "#1f1628";
      ctx.lineWidth = 6;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // Bệ cửa sổ (sill)
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(wx - 10, wy + wh + 2, ww + 20, 12);
      ctx.strokeStyle = "#1f1628";
      ctx.lineWidth = 3;
      ctx.strokeRect(wx - 10, wy + wh + 2, ww + 20, 12);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makePaintedRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#3b4252";
  ctx.fillRect(0, 0, 512, 512);
  // Vỉa hè hai bên có vân gạch
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(0, 0, 74, 512);
  ctx.fillRect(438, 0, 74, 512);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(74, 0);
  ctx.lineTo(74, 512);
  ctx.moveTo(438, 0);
  ctx.lineTo(438, 512);
  ctx.stroke();

  // Vạch kẻ đường vàng đứt đoạn ở giữa
  ctx.fillStyle = "#facc15";
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(246, y, 20, 54);
  }
  // Hạt nhám nhẹ mặt đường
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  for (let i = 0; i < 240; i++) {
    const x = 80 + ((i * 67) % 350);
    const y = (i * 113) % 512;
    ctx.fillRect(x, y, 4, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 8);
  return tex;
}

export function makePaintedGrassTexture(day = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = day ? "#65a30d" : "#25442b";
  ctx.fillRect(0, 0, 512, 512);

  // Mảng cỏ sáng tối & vệt cỏ vẽ tay
  for (let i = 0; i < 180; i++) {
    const x = (i * 89) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? (day ? "#84cc16" : "#2e5735") : (day ? "#4d7c0f" : "#1c3320");
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + (i % 18), 10 + (i % 8), (i % 5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = day ? "#3f6212" : "#142618";
  ctx.lineWidth = 3;
  for (let i = 0; i < 140; i++) {
    const x = (i * 53) % 512;
    const y = (i * 97) % 512;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y - 14);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 5, y - 12);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  return tex;
}

export function makeControlScreenTexture(freqHz = "0.00 Hz", status = "500kV CASCADE TRIP"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, 1024, 512);
  // Lưới radar kỹ thuật
  ctx.strokeStyle = "rgba(56, 189, 248, 0.18)";
  ctx.lineWidth = 2;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }

  // Banner cảnh báo đỏ kiểu RicksClips Mission Control ("OFF COURSE" / "NO FLUSHING TONIGHT")
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(48, 36, 928, 108);
  ctx.strokeStyle = "#fef08a";
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 36, 928, 108);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 58px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(status, 512, 110);

  // Đồ thị tần số lao dốc từ 50Hz xuống 0Hz
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(80, 220);
  ctx.lineTo(360, 225);
  ctx.lineTo(520, 290);
  ctx.lineTo(740, 440);
  ctx.lineTo(940, 445);
  ctx.stroke();

  // Đồng hồ tần số lớn
  ctx.fillStyle = "#f87171";
  ctx.font = "900 84px monospace";
  ctx.textAlign = "right";
  ctx.fillText(freqHz, 940, 280);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tạo bầu trời chuyển sắc (Sky Dome) mượt mà thay cho nền 1 màu bẹt. */
export function makeSkyDome(topHex: string, midHex: string, horizonHex: string): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, topHex);
  g.addColorStop(0.45, midHex);
  g.addColorStop(0.55, horizonHex);
  g.addColorStop(1.0, horizonHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(140, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
}
