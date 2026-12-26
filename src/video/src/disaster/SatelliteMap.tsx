import React from "react";
import { AbsoluteFill, Img, staticFile, useVideoConfig } from "remotion";
import type { DisasterScene } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const sm = (k: number) => {
  const c = clamp(k);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Bản đồ vệ tinh Dark Mode (ESRI World Imagery, EPSG:4326),
 * vẽ quỹ đạo/tọa độ thật và phóng dần vào hiện trường.
 */
export const SatelliteMap: React.FC<{ scene: DisasterScene; u: number; t: number }> = ({ scene, u, t }) => {
  const { width, height } = useVideoConfig();
  const mc = scene.map_config;
  if (!mc || !mc.points || mc.points.length === 0) {
    return <AbsoluteFill style={{ backgroundColor: "#040b14" }} />;
  }

  const b = mc.bounds;
  const imgW = mc.image_width ?? 1280;
  const imgH = mc.image_height ?? 960;
  const lonSpan = Math.max(1e-6, b.lon_max - b.lon_min);
  const latSpan = Math.max(1e-6, b.lat_max - b.lat_min);
  const toPx = (lat: number, lon: number): [number, number] => [
    ((lon - b.lon_min) / lonSpan) * imgW,
    ((b.lat_max - lat) / latSpan) * imgH,
  ];

  const pts = mc.points.map((p) => ({ ...p, px: toPx(p.lat, p.lon) }));
  const first = pts[0];
  const last = pts[pts.length - 1];
  const ease = sm(u);

  const focusLat = lerp(first.lat, last.lat, ease);
  const focusLon = lerp(first.lon, last.lon, ease);
  const [fx, fy] = toPx(focusLat, focusLon);

  const baseScale = Math.max(width / imgW, height / imgH);
  const zoom = baseScale * lerp(mc.zoom_start ?? 1.05, mc.zoom_end ?? 1.55, ease);
  const tx = width * 0.46 - fx * zoom;
  const ty = height * 0.48 - fy * zoom;

  const polyStr = pts.map((p) => `${p.px[0].toFixed(1)},${p.px[1].toFixed(1)}`).join(" ");
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].px[0] - pts[i - 1].px[0], pts[i].px[1] - pts[i - 1].px[1]);
  }
  const routeProg = clamp(ease * 1.15);

  return (
    <AbsoluteFill style={{ backgroundColor: "#030a12", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: imgW,
          height: imgH,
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
              filter: "brightness(0.46) contrast(1.28) saturate(0.75) hue-rotate(8deg)",
            }}
          />
        ) : (
          <div style={{ width: imgW, height: imgH, background: "#071422" }} />
        )}

        <svg width={imgW} height={imgH} viewBox={`0 0 ${imgW} ${imgH}`} style={{ position: "absolute", inset: 0 }}>
          {/* Lưới kinh vĩ độ vệ tinh */}
          {[0.2, 0.4, 0.6, 0.8].map((r) => (
            <g key={r}>
              <line x1={imgW * r} y1={0} x2={imgW * r} y2={imgH} stroke="#38bdf8" strokeOpacity={0.18} strokeWidth={1.2 / zoom} />
              <line x1={0} y1={imgH * r} x2={imgW} y2={imgH * r} stroke="#38bdf8" strokeOpacity={0.18} strokeWidth={1.2 / zoom} />
            </g>
          ))}

          {/* Quỹ đạo đứt nét nền + đường phát sáng */}
          {pts.length >= 2 && (
            <>
              <polyline
                points={polyStr}
                fill="none"
                stroke="#f87171"
                strokeOpacity={0.28}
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

          {/* Các điểm tọa độ & radar pulse */}
          {pts.map((p, idx) => {
            const isTarget = idx === pts.length - 1;
            const pulse = 1 + 0.45 * Math.sin(t * 5.2 + idx);
            return (
              <g key={p.name}>
                <circle
                  cx={p.px[0]}
                  cy={p.px[1]}
                  r={(isTarget ? 22 * pulse : 14) / zoom}
                  fill="none"
                  stroke={isTarget ? "#ef4444" : "#38bdf8"}
                  strokeOpacity={0.75}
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
                <g transform={`translate(${p.px[0] + 16 / zoom}, ${p.px[1] - 8 / zoom})`}>
                  <rect
                    x={-6 / zoom}
                    y={-22 / zoom}
                    width={255 / zoom}
                    height={48 / zoom}
                    rx={6 / zoom}
                    fill="rgba(4, 11, 20, 0.88)"
                    stroke={isTarget ? "#ef4444" : "#38bdf8"}
                    strokeWidth={1.6 / zoom}
                  />
                  <text x={6 / zoom} y={-2 / zoom} fill="#f8fafc" fontSize={16 / zoom} fontWeight={800} fontFamily="DejaVu Sans, sans-serif">
                    {p.name}
                  </text>
                  {p.sub && (
                    <text x={6 / zoom} y={17 / zoom} fill="#94a3b8" fontSize={12 / zoom} fontWeight={600} fontFamily="DejaVu Sans, sans-serif">
                      {p.sub}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bảng tọa độ vệ tinh góc trên phải */}
      <div
        style={{
          position: "absolute",
          right: 34,
          top: 32,
          background: "rgba(4, 10, 18, 0.86)",
          border: "1px solid rgba(56, 189, 248, 0.45)",
          borderRadius: 8,
          padding: "12px 18px",
          color: "#e2e8f0",
          fontFamily: "DejaVu Sans Mono, monospace",
          fontSize: Math.round(height * 0.02),
          lineHeight: 1.5,
        }}
      >
        <div style={{ color: "#38bdf8", fontWeight: 700, fontSize: Math.round(height * 0.017) }}>
          SATELLITE TELEMETRY • DARK MODE
        </div>
        <div>LAT: {focusLat.toFixed(3)}°</div>
        <div>LON: {focusLon.toFixed(3)}°</div>
      </div>
    </AbsoluteFill>
  );
};
