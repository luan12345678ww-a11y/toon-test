import * as THREE from "three";
import { makeToonBillboard, type ToonExpression } from "./toonCharacter";
import {
  makeControlScreenTexture,
  makePaintedGrassTexture,
  makePaintedRoadTexture,
  makePaintedWallTexture,
  makeSkyDome,
} from "./toonTextures";

export type ToonWorldTheme =
  | "city_blackout"
  | "control_room"
  | "countryside"
  | "overgrown_city"
  | "starry_relight";

const INK_MAT = new THREE.LineBasicMaterial({ color: "#14101c" });

function addTexturedBuilding(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  wallTex: THREE.CanvasTexture,
  roofColor: string,
  x: number,
  z: number
): void {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshLambertMaterial({ map: wallTex });
  const body = new THREE.Mesh(geo, mat);
  body.position.y = h / 2;
  body.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 22), INK_MAT));
  g.add(body);

  // Diềm mái nổi (cornice) & bồn nước inox / cục nóng mái nhà đặc trưng VN
  const corniceGeo = new THREE.BoxGeometry(w + 0.45, 0.42, d + 0.45);
  const cornice = new THREE.Mesh(corniceGeo, new THREE.MeshLambertMaterial({ color: roofColor }));
  cornice.position.y = h + 0.21;
  cornice.add(new THREE.LineSegments(new THREE.EdgesGeometry(corniceGeo, 20), INK_MAT));
  g.add(cornice);

  // Mái hiên kẻ sọc tầng trệt
  const awningGeo = new THREE.BoxGeometry(w * 0.72, 0.16, 1.15);
  const awning = new THREE.Mesh(awningGeo, new THREE.MeshLambertMaterial({ color: "#ef4444" }));
  awning.position.set(0, 2.35, d / 2 + 0.45);
  awning.rotation.x = 0.28;
  awning.add(new THREE.LineSegments(new THREE.EdgesGeometry(awningGeo, 20), INK_MAT));
  g.add(awning);

  g.position.set(x, 0, z);
  parent.add(g);
}

function addStreetLamp(parent: THREE.Object3D, x: number, z: number, lit: boolean): THREE.MeshBasicMaterial {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6),
    new THREE.MeshLambertMaterial({ color: "#334155" })
  );
  pole.position.y = 2.6;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: "#334155" }));
  arm.position.set(x < 0 ? 0.5 : -0.5, 5.1, 0);
  g.add(arm);

  const bulbMat = new THREE.MeshBasicMaterial({ color: lit ? "#fef08a" : "#475569" });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bulbMat);
  bulb.position.set(x < 0 ? 0.95 : -0.95, 4.95, 0);
  g.add(bulb);

  g.position.set(x, 0, z);
  parent.add(g);
  return bulbMat;
}

function addLushTree(parent: THREE.Object3D, x: number, z: number, scale = 1, leafHex = "#22c55e"): void {
  const g = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.8 * scale, 7);
  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshLambertMaterial({ color: "#78350f" }));
  trunk.position.y = 0.9 * scale;
  trunk.add(new THREE.LineSegments(new THREE.EdgesGeometry(trunkGeo, 25), INK_MAT));
  g.add(trunk);

  const offsets = [
    [0, 2.5, 0, 1.15],
    [-0.75, 2.1, 0.3, 0.85],
    [0.75, 2.15, -0.2, 0.9],
    [0.1, 3.25, 0.15, 0.8],
  ];
  const leafMat = new THREE.MeshLambertMaterial({ color: leafHex });
  for (const [ox, oy, oz, r] of offsets) {
    const cg = new THREE.IcosahedronGeometry(r * scale, 1);
    const cm = new THREE.Mesh(cg, leafMat);
    cm.position.set(ox * scale, oy * scale, oz * scale);
    cm.add(new THREE.LineSegments(new THREE.EdgesGeometry(cg, 32), INK_MAT));
    g.add(cm);
  }
  g.position.set(x, 0, z);
  parent.add(g);
}

function addPowerTower(parent: THREE.Object3D, x: number, z: number, height = 13): void {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: "#94a3b8" });
  const bodyGeo = new THREE.CylinderGeometry(0.18, 0.85, height, 4);
  const body = new THREE.Mesh(bodyGeo, steel);
  body.position.y = height / 2;
  body.add(new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeo, 15), INK_MAT));
  g.add(body);

  for (const frac of [0.65, 0.85]) {
    const armGeo = new THREE.BoxGeometry(5.2 * (1.4 - frac), 0.26, 0.35);
    const arm = new THREE.Mesh(armGeo, steel);
    arm.position.y = height * frac;
    arm.add(new THREE.LineSegments(new THREE.EdgesGeometry(armGeo, 15), INK_MAT));
    g.add(arm);
  }
  g.position.set(x, 0, z);
  parent.add(g);
}

export interface ToonWorldRuntime {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  characters: THREE.Sprite[];
  lampMats: THREE.MeshBasicMaterial[];
  clouds: THREE.Group[];
  sunLight: THREE.DirectionalLight;
  theme: ToonWorldTheme;
}

export function pickWorldTheme(sceneId: string, text: string, mood: string): ToonWorldTheme {
  const s = `${sceneId} ${text}`.toLowerCase();
  if (s.includes("500kv") || s.includes("điều độ") || s.includes("cầu dao") || s.includes("control") || s.includes("breaker")) {
    return "control_room";
  }
  if (s.includes("ngân hà") || s.includes("sao") || s.includes("năm thứ 10") || s.includes("relight") || s.includes("twist") || s.includes("silent")) {
    return "starry_relight";
  }
  if (s.includes("dây leo") || s.includes("overgrown") || s.includes("bỏ trống") || s.includes("thiên nhiên")) {
    return "overgrown_city";
  }
  if (s.includes("nông") || s.includes("lúa") || s.includes("di cư") || s.includes("thủy điện") || s.includes("mặt trời") || s.includes("chợ") || s.includes("xưởng")) {
    return "countryside";
  }
  return mood === "somber" ? "countryside" : "city_blackout";
}

export function buildToonWorld(theme: ToonWorldTheme, width: number, height: number, expression: ToonExpression): ToonWorldRuntime {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 220);

  // Bầu trời chuyển sắc (Sky Dome) + sương mù chân trời đúng chuẩn STYLE_BIBLE
  if (theme === "city_blackout") {
    scene.add(makeSkyDome("#1e3a8a", "#475569", "#f59e0b")); // Hoàng hôn chạng vạng 20:00 kịch tính
    scene.fog = new THREE.Fog("#947670", 26, 115);
  } else if (theme === "control_room") {
    scene.background = new THREE.Color("#1e293b");
    scene.fog = new THREE.Fog("#1e293b", 22, 70);
  } else if (theme === "countryside") {
    scene.add(makeSkyDome("#2563eb", "#60a5fa", "#dbeafe")); // Trời xanh rực rỡ có chân trời sáng
    scene.fog = new THREE.Fog("#c7e0f9", 30, 125);
  } else if (theme === "overgrown_city") {
    scene.add(makeSkyDome("#0284c7", "#38bdf8", "#e0f2fe"));
    scene.fog = new THREE.Fog("#bae6fd", 28, 120);
  } else {
    scene.add(makeSkyDome("#090d24", "#172554", "#312e81")); // Đêm Ngân Hà sâu thẳm
    scene.fog = new THREE.Fog("#1e254f", 28, 120);
  }

  // Ánh sáng 2 tông: Key nắng ấm + Fill bóng tím xanh mát
  scene.add(new THREE.HemisphereLight("#e0f2fe", "#3b2f63", 0.85));
  const sunLight = new THREE.DirectionalLight(
    theme === "city_blackout" ? "#ffbe76" : theme === "starry_relight" ? "#93c5fd" : "#fff7e6",
    theme === "starry_relight" ? 0.9 : 1.35
  );
  sunLight.position.set(18, 28, 16);
  scene.add(sunLight);

  const characters: THREE.Sprite[] = [];
  const lampMats: THREE.MeshBasicMaterial[] = [];
  const clouds: THREE.Group[] = [];

  // Mây trắng bồng bềnh có độ sâu
  if (theme !== "control_room") {
    for (let i = 0; i < 7; i++) {
      const cg = new THREE.Group();
      const cMat = new THREE.MeshLambertMaterial({ color: theme === "starry_relight" ? "#334155" : "#ffffff" });
      for (let k = 0; k < 4; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.7 - Math.abs(k - 1.5) * 0.35, 10, 8), cMat);
        puff.position.set((k - 1.5) * 1.4, k === 1 || k === 2 ? 0.45 : 0, (k % 2) * 0.3);
        cg.add(puff);
      }
      cg.position.set(-28 + i * 10, 15 + (i % 3) * 2.5, -34 - (i % 3) * 10);
      scene.add(cg);
      clouds.push(cg);
    }
  }

  if (theme === "city_blackout" || theme === "overgrown_city" || theme === "starry_relight") {
    const grassTex = makePaintedGrassTexture(theme !== "starry_relight");
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshLambertMaterial({ map: grassTex }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const roadTex = makePaintedRoadTexture();
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 110), new THREE.MeshLambertMaterial({ map: roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.03;
    scene.add(road);

    const palettes: [string, string, string][] = [
      ["#e07a5f", "#b5523b", "#7c2d12"],
      ["#f3d5a5", "#d4a373", "#92400e"],
      ["#84a98c", "#52796f", "#2f3e46"],
      ["#93c5fd", "#60a5fa", "#1e3a8a"],
      ["#f4a261", "#d97706", "#78350f"],
    ];
    const wallTextures = palettes.map(([a, b]) => makePaintedWallTexture(a, b, theme !== "overgrown_city"));

    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 5 - Math.floor(i / 2) * 9.5;
      const bw = 4.8 + (i % 3) * 1.1;
      const bh = 7.2 + (i % 4) * 3.4;
      const bd = 5.6;
      const bx = side * (6.2 + bw / 2);
      addTexturedBuilding(scene, bw, bh, bd, wallTextures[i % wallTextures.length], palettes[i % palettes.length][2], bx, z);

      if (i < 6) {
        lampMats.push(addStreetLamp(scene, side * 4.3, z + 3.2, theme !== "overgrown_city"));
      }
      if (theme === "overgrown_city" || i % 2 === 0) {
        addLushTree(scene, side * 4.9, z - 2.4, theme === "overgrown_city" ? 1.25 : 0.85, "#22c55e");
      }
    }

    // Cột điện 500kV ở cuối đường chân trời
    addPowerTower(scene, -9, -38, 16);
    addPowerTower(scene, 9, -42, 17);

    // Bầu trời đầy sao (dải Ngân Hà)
    if (theme === "starry_relight") {
      const starCount = 360;
      const pos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        pos[i * 3] = (((i * 79) % 140) - 70);
        pos[i * 3 + 1] = 8 + ((i * 43) % 44);
        pos[i * 3 + 2] = -32 - ((i * 31) % 55);
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(sGeo, new THREE.PointsMaterial({ color: "#fef9c3", size: 0.42 })));
    }

    // Nhân vật 2D cận cảnh rõ nét (cầm điện thoại / đèn pin, bố cục 1/3 điện ảnh)
    characters.push(
      makeToonBillboard(
        { role: "citizen", expression, shirtColor: "#ef4444", hat: "cap", prop: "phone", scale: 1.18 },
        -1.3,
        4.6
      )
    );
    characters.push(
      makeToonBillboard(
        { role: theme === "starry_relight" ? "child" : "citizen", expression: theme === "starry_relight" ? "awe" : expression, shirtColor: "#0ea5e9", hat: "none", scale: 1.12, facing: -1 },
        1.6,
        3.8
      )
    );
    characters.push(
      makeToonBillboard(
        { role: "engineer", expression: "panic", shirtColor: "#f97316", hat: "hardhat", prop: "flashlight", scale: 1.05 },
        -3.0,
        0.5
      )
    );
  } else if (theme === "control_room") {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: "#334155" }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Tường sau + Màn hình Mission Control 500kV vẽ chi tiết
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 10, 0.5), new THREE.MeshLambertMaterial({ color: "#1e293b" }));
    backWall.position.set(0, 5, -6.5);
    scene.add(backWall);

    const screenTex = makeControlScreenTexture("0.00 Hz", "500kV BLACKOUT • A0");
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 5.4), new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, 5.2, -6.15);
    scene.add(screen);

    // Bàn điều khiển 3D có viền mực
    const deskGeo = new THREE.BoxGeometry(9.5, 1.4, 2.0);
    const desk = new THREE.Mesh(deskGeo, new THREE.MeshLambertMaterial({ color: "#475569" }));
    desk.position.set(0, 0.7, -1.8);
    desk.add(new THREE.LineSegments(new THREE.EdgesGeometry(deskGeo, 20), INK_MAT));
    scene.add(desk);

    characters.push(makeToonBillboard({ role: "engineer", expression: "shock", shirtColor: "#f97316", hat: "hardhat", prop: "clipboard", scale: 1.22 }, -1.5, 1.8));
    characters.push(makeToonBillboard({ role: "engineer", expression: "panic", shirtColor: "#2563eb", hat: "hardhat", scale: 1.15, facing: -1 }, 1.8, 1.4));
  } else {
    // Nông thôn Việt Nam vẽ tay rực rỡ: cỏ vẽ tay, sông xanh, nhà mái ngói đỏ có khung cửa sổ, pin mặt trời & cây tán dày
    const grassTex = makePaintedGrassTexture(true);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshLambertMaterial({ map: grassTex }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const river = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 120), new THREE.MeshLambertMaterial({ color: "#38bdf8" }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(6.8, 0.04, -12);
    scene.add(river);

    // Nhà quê Việt Nam vẽ tay (tường vàng kem + mái ngói đỏ)
    const villageWall = makePaintedWallTexture("#fef3c7", "#fde68a", false);
    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 4.8), new THREE.MeshLambertMaterial({ map: villageWall }));
    houseBody.position.set(-5.8, 1.8, -3.5);
    houseBody.add(new THREE.LineSegments(new THREE.EdgesGeometry(houseBody.geometry, 20), INK_MAT));
    scene.add(houseBody);

    const roofGeo = new THREE.ConeGeometry(4.9, 2.4, 4);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: "#dc2626" }));
    roof.position.set(-5.8, 4.8, -3.5);
    roof.rotation.y = Math.PI / 4;
    roof.add(new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo, 20), INK_MAT));
    scene.add(roof);

    // Dàn pin mặt trời độc lập (Off-grid)
    for (let i = 0; i < 3; i++) {
      const pGeo = new THREE.BoxGeometry(2.2, 0.14, 1.5);
      const panel = new THREE.Mesh(pGeo, new THREE.MeshLambertMaterial({ color: "#1d4ed8" }));
      panel.position.set(-2.2 + i * 2.6, 1.25, -9.5);
      panel.rotation.x = 0.48;
      panel.add(new THREE.LineSegments(new THREE.EdgesGeometry(pGeo, 15), INK_MAT));
      scene.add(panel);
    }

    addLushTree(scene, -11.5, -1.5, 1.35, "#22c55e");
    addLushTree(scene, -9.5, -10.5, 1.45, "#16a34a");
    addLushTree(scene, 13.5, -6, 1.4, "#4ade80");
    addLushTree(scene, 12.0, -16, 1.55, "#22c55e");

    characters.push(makeToonBillboard({ role: "farmer", expression: "calm", shirtColor: "#eab308", hat: "nonla", scale: 1.22 }, -1.8, 4.2));
    characters.push(makeToonBillboard({ role: "citizen", expression: "happy", shirtColor: "#10b981", hat: "none", prop: "clipboard", scale: 1.15, facing: -1 }, 1.2, 3.6));
    characters.push(makeToonBillboard({ role: "child", expression: "happy", shirtColor: "#ec4899", hat: "none", scale: 1.1 }, -0.2, 5.0));
  }

  for (const ch of characters) {
    scene.add(ch);
  }

  return { scene, camera, characters, lampMats, clouds, sunLight, theme };
}
