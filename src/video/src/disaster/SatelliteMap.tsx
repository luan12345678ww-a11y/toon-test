import React from "react";
import { AbsoluteFill, Easing, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { DisasterScene } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOutCubic = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Bản đồ vệ tinh Dark Mode (ESRI World Imagery, EPSG:4326):
 * - Sử dụng `padded_bounds` (+2 tile buffer cả 4 phía) + bọc vòng kinh tuyến +-180°
 *   và clamp chặt `tx, ty` để TUYỆT ĐỐI không bao giờ lộ khoảng đen ở mép.
 * - Chuyển động dùng `Easing.bezier(0.22, 1, 0.36, 1)` + `spring({ damping: 14, stiffness: 120 })`.
 * - Khóa z-index & safe-area: nhãn địa điểm tự lật hướng để không bao giờ đè lên hộp SATELLITE TELEMETRY.
 */
export const SatelliteMap: React.FC<{ scene: DisasterScene; u: number; t: number }> = ({ scene, u, t }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const mc = scene.map_config;
  if (!mc || !mc.points || mc.points.length === 0) {
    return <AbsoluteFill style={{ backgroundColor: "#040b14" }} />;
  }

  const b = mc.padded_bounds ?? mc.bounds;
  const imgW = mc.image_width ?? 2048;
  const imgH = mc.image_height ?? 1536;
  const lonMin = b.lon_min;
  const lonMax = b.lon_max < lonMin ? b.lon_max + 360 : b.lon_max;
  const lonSpan = Math.max(1e-6, lonMax - lonMin);
  const latSpan = Math.max(1e-6, b.lat_max - b.lat_min);

  const getLon = (lon: number, lonUnwrapped?: number): number => {
    if (typeof lonUnwrapped === "number") return lonUnwrapped;
    if (mc.antimeridian_wrapped && lon < 0) return lon + 360;
    return lon;
  };

  const toPx = (lat: number, lon: number, lonUnwrapped?: number): [number, number] => [
    ((getLon(lon, lonUnwrapped) - lonMin) / lonSpan) * imgW,
    ((b.lat_max - lat) / latSpan) * imgH,
  ];

  const pts = mc.points.map((p) => ({
    ...p,
    px: toPx(p.lat, p.lon, p.lon_unwrapped),
  }));

  const first = pts[0];
  const last = pts[pts.length - 1];
  const eased = easeOutCubic(clamp(u));

  const focusX = lerp(first.px[0], last.px[0], eased);
  const focusY = lerp(first.px[1], last.px[1], eased);

  // Đảm bảo zoom luôn >= minScale để ảnh phủ kín 100% viewport (không bao giờ hở mép đen)
  const minCoverScale = Math.max(width / imgW, height / imgH) * 1.04;
  const startZoom = Math.max(minCoverScale, minCoverScale * (mc.zoom_start ?? 1.08));
  const endZoom = Math.max(startZoom + 0.08, minCoverScale * (mc.zoom_end ?? 1.48));
  const zoom = lerp(startZoom, endZoom, eased);

  // Clamp chặt tọa độ dịch chuyển vào đúng biên ảnh overscan -> 0 pixel đen ở cả 4 mép
  const rawTx = width * 0.45 - focusX * zoom;
  const rawTy = height * 0.50 - focusY * zoom;
  const minTx = Math.min(0, width - imgW * zoom);
  const minTy = Math.min(0, height - imgH * zoom);
  const tx = clamp(rawTx, minTx, 0);
  const ty = clamp(rawTy, minTy, 0);

  const polyStr = pts.map((p) => `${p.px[0].toFixed(1)},${p.px[1].toFixed(1)}`).join(" ");
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].px[0] - pts[i - 1].px[0], pts[i].px[1] - pts[i - 1].px[1]);
  }
  const routeProg = easeOutCubic(clamp(u * 1.15));

  // Vùng cấm safe-area của hộp SATELLITE TELEMETRY (góc trên phải) & thanh phụ đề (đáy)
  const telemetrySafeLeft = width - 380;
  const telemetrySafeBottom = 185;
  const subtitleSafeTop = height - 150;
  const labelW = 248;
  const labelH = 54;

  const statSpring = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 14, stiffness: 120 } });
  const statVal = scene.stat_popup
    ? Math.round(scene.stat_popup.value * easeOutCubic(clamp(u * 1.6)))
    : null;

  return (
    <AbsoluteFill style={{ backgroundColor: "#040b14", overflow: "hidden" }}>
      {/* LỚP 1 (zIndex 1): Ảnh vệ tinh overscan + Lưới + Đường quỹ đạo stroke-dashoffset */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: imgW,
          height: imgH,
          zIndex: 1,
          transform: `translate(${tx}px, ${ty}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
      >
        {mc.image_public_path ? (
          <Img
            src={staticFile(mc.image_public_path)}
            style={{
              width: imgW,
              height: imgH,
              display: "block",
              filter: "brightness(0.48) contrast(1.24) saturate(0.82)",
            }}
          />
        ) : (
          <div style={{ width: imgW, height: imgH, background: "#071422" }} />
        )}

        <svg width={imgW} height={imgH} viewBox={`0 0 ${imgW} ${imgH}`} style={{ position: "absolute", inset: 0, zIndex: 2 }}>
          {[0.2, 0.4, 0.6, 0.8].map((r) => (
            <g key={r}>
              <line x1={imgW * r} y1={0} x2={imgW * r} y2={imgH} stroke="#38bdf8" strokeOpacity={0.16} strokeWidth={1.2 / zoom} />
              <line x1={0} y1={imgH * r} x2={imgW} y2={imgH * r} stroke="#38bdf8" strokeOpacity={0.16} strokeWidth={1.2 / zoom} />
            </g>
          ))}

          {pts.length >= 2 && (
            <>
              <polyline
                points={polyStr}
                fill="none"
                stroke="#f87171"
                strokeOpacity={0.3}
                strokeWidth={4 / zoom}
                strokeDasharray="10 8"
              />
              <polyline
                points={polyStr}
                fill="none"
                stroke="#ef4444"
                strokeWidth={6 / zoom}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={Math.max(1, totalLen)}
                strokeDashoffset={Math.max(1, totalLen) * (1 - routeProg)}
              />
            </>
          )}

          {pts.map((p, idx) => {
            const isTarget = idx === pts.length - 1;
            const pulse = 1 + 0.4 * Math.sin(t * 5.0 + idx);
            return (
              <g key={p.name}>
                <circle
                  cx={p.px[0]}
                  cy={p.px[1]}
                  r={(isTarget ? 22 * pulse : 14) / zoom}
                  fill="none"
                  stroke={p.color ?? (isTarget ? "#ef4444" : "#38bdf8")}
                  strokeOpacity={0.8}
                  strokeWidth={2.4 / zoom}
                />
                <circle
                  cx={p.px[0]}
                  cy={p.px[1]}
                  r={7 / zoom}
                  fill={isTarget ? "#fca5a5" : "#bae6fd"}
                  stroke="#040b14"
                  strokeWidth={2.2 / zoom}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* LỚP 2 (zIndex 10): Nhãn địa điểm tính theo tọa độ màn hình + né safe-area SATELLITE TELEMETRY */}
      <div style={{ position: "absolute", inset: 0, zIndex: 10, pointerEvents: "none" }}>
        {pts.map((p, idx) => {
          const isTarget = idx === pts.length - 1;
          const sx = tx + p.px[0] * zoom;
          const sy = ty + p.px[1] * zoom;
          if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) return null;

          const pinSpring = spring({
            frame: Math.max(0, frame - idx * 6),
            fps,
            config: { damping: 14, stiffness: 120 },
          });

          // Né vùng SATELLITE TELEMETRY (góc trên phải) & vùng phụ đề (đáy) & HUD trái trên
          let lx = sx + 18;
          let ly = sy - 26;
          if (lx + labelW > width - 24) lx = sx - labelW - 18;
          if (lx + labelW > telemetrySafeLeft && ly < telemetrySafeBottom) {
            lx = Math.min(lx, telemetrySafeLeft - labelW - 16);
            if (lx < 28) {
              lx = clamp(sx - labelW / 2, 28, width - labelW - 28);
              ly = telemetrySafeBottom + 12;
            }
          }
          if (ly < 92) ly = 96;
          if (ly + labelH > subtitleSafeTop) ly = subtitleSafeTop - labelH - 10;
          lx = clamp(lx, 24, width - labelW - 24);

          return (
            <div
              key={p.name}
              style={{
                position: "absolute",
                left: lx,
                top: ly,
                width: labelW,
                padding: "7px 12px",
                borderRadius: 8,
                background: "rgba(4, 11, 20, 0.90)",
                border: `2px solid ${p.color ?? (isTarget ? "#ef4444" : "#38bdf8")}`,
                boxShadow: "0 8px 20px rgba(0,0,0,0.5)",
                transform: `scale(${0.82 + 0.18 * pinSpring})`,
                opacity: pinSpring,
                fontFamily: "DejaVu Sans, sans-serif",
              }}
            >
              <div style={{ color: "#f8fafc", fontSize: 15, fontWeight: 800, lineHeight: 1.2 }}>{p.name}</div>
              {p.sub ? <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 600, marginTop: 2 }}>{p.sub}</div> : null}
            </div>
          );
        })}
      </div>

      {/* LỚP 3 (zIndex 20): Hộp SATELLITE TELEMETRY cố định góc trên phải + thẻ số liệu count-up */}
      <div
        style={{
          position: "absolute",
          right: 28,
          top: 24,
          width: 326,
          zIndex: 20,
          background: "rgba(4, 11, 20, 0.90)",
          border: "2px solid rgba(56, 189, 248, 0.65)",
          borderRadius: 10,
          padding: "12px 16px",
          color: "#e2e8f0",
          fontFamily: "DejaVu Sans, sans-serif",
          boxShadow: "0 10px 24px rgba(0,0,0,0.55)",
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 800, color: "#38bdf8", letterSpacing: 1.4 }}>
          SATELLITE TELEMETRY • LIVE
        </div>
        <div style={{ fontSize: 16, fontWeight: 800, color: "#f8fafc", marginTop: 4 }}>
          {scene.hud?.location ?? "ORBITAL TRACKING"}
        </div>
        {scene.hud?.warning_text ? (
          <div style={{ fontSize: 13, fontWeight: 800, color: "#f87171", marginTop: 4 }}>
            ▲ {scene.hud.warning_text}
          </div>
        ) : null}
        {scene.stat_popup && statVal !== null ? (
          <div
            style={{
              marginTop: 8,
              paddingTop: 8,
              borderTop: "1px solid rgba(148,163,184,0.28)",
              transform: `scale(${0.86 + 0.14 * statSpring})`,
              transformOrigin: "left center",
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>{scene.stat_popup.label}</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: "#facc15" }}>
              {statVal.toLocaleString("en-US")} {scene.stat_popup.unit ?? ""}
            </div>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
