import React from "react";
import { AbsoluteFill, Easing, Img, OffthreadVideo, staticFile, useVideoConfig } from "remotion";
import type { DisasterScene } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOutCubic = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Cảnh tư liệu thật (video/ảnh) + Ken Burns zoom/lia chậm + film grain + vignette + Lower Third.
 * Nếu chưa có tệp tư liệu thật (`available: false`), hiển thị khung placeholder sạch ghi rõ tên cảnh
 * để không bao giờ làm crash build.
 */
export const ArchivalScene: React.FC<{ scene: DisasterScene; u: number; t: number }> = ({ scene, u, t }) => {
  const { width, height } = useVideoConfig();
  const cfg = scene.archival_config;
  const asset = scene.archival_asset;

  const zStart = cfg?.ken_burns_zoom_start ?? 1.02;
  const zEnd = cfg?.ken_burns_zoom_end ?? 1.13;
  const eased = easeOutCubic(clamp(u));
  const scale = lerp(zStart, zEnd, eased);
  const panX = lerp(-14, 14, eased);
  const panY = lerp(-6, 6, eased);

  // Hạt film grain chuyển động nhẹ theo frame
  const grainOffsetX = ((Math.floor(t * 24) * 37) % 100) - 50;
  const grainOffsetY = ((Math.floor(t * 24) * 53) % 100) - 50;

  return (
    <AbsoluteFill style={{ backgroundColor: "#090c11", overflow: "hidden" }}>
      {asset?.available && asset.public_path ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            transform: `translate(${panX}px, ${panY}px) scale(${scale})`,
            transformOrigin: "center center",
            filter: "contrast(1.12) saturate(0.72) brightness(0.86)",
          }}
        >
          {asset.media_type === "image" ? (
            <Img src={staticFile(asset.public_path)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <OffthreadVideo
              src={staticFile(asset.public_path)}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          )}
        </div>
      ) : (
        /* Placeholder động (Ken Burns + lưới + đường quét) ghi rõ tên cảnh khi chưa gắn clip thật */
        <AbsoluteFill
          style={{
            background: "radial-gradient(circle at 50% 42%, #18263a 0%, #070a0f 78%)",
            justifyContent: "center",
            alignItems: "center",
            overflow: "hidden",
          }}
        >
          <svg
            width={width}
            height={height}
            style={{
              position: "absolute",
              inset: 0,
              transform: `translate(${panX * 1.4}px, ${panY * 1.4}px) scale(${scale})`,
              opacity: 0.25,
            }}
          >
            {Array.from({ length: 16 }).map((_, i) => (
              <line key={`v${i}`} x1={(width / 16) * i} y1={0} x2={(width / 16) * i} y2={height} stroke="#38bdf8" strokeWidth={1.2} />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <line key={`h${i}`} x1={0} y1={(height / 10) * i} x2={width} y2={(height / 10) * i} stroke="#38bdf8" strokeWidth={1.2} />
            ))}
            {/* Đường quét tư liệu chạy dọc mượt */}
            <rect x={0} y={((t * 140) % (height + 80)) - 40} width={width} height={48} fill="rgba(56,189,248,0.22)" />
          </svg>
          <div
            style={{
              width: Math.round(width * 0.72),
              padding: "36px 44px",
              border: "1px dashed rgba(148, 163, 184, 0.55)",
              borderRadius: 12,
              background: "rgba(9, 14, 22, 0.82)",
              textAlign: "center",
              fontFamily: "DejaVu Sans, sans-serif",
              transform: `scale(${lerp(0.98, 1.04, clamp(u))})`,
            }}
          >
            <div style={{ color: "#38bdf8", fontSize: Math.round(height * 0.022), fontWeight: 800, letterSpacing: 2 }}>
              ARCHIVAL FOOTAGE • {cfg?.clip_id ?? scene.id}
            </div>
            <div style={{ color: "#f1f5f9", fontSize: Math.round(height * 0.038), fontWeight: 800, marginTop: 14 }}>
              {cfg?.title ?? asset?.label ?? scene.id}
            </div>
            <div style={{ color: "#94a3b8", fontSize: Math.round(height * 0.022), marginTop: 12 }}>
              {cfg?.credit ?? asset?.source_credit ?? "Tư liệu lưu trữ"}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {/* Lớp film grain nhẹ */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          opacity: 0.14,
          backgroundImage:
            "repeating-radial-gradient(circle at 0 0, rgba(255,255,255,0.12) 0, rgba(0,0,0,0.08) 2px, transparent 4px)",
          backgroundPosition: `${grainOffsetX}px ${grainOffsetY}px`,
        }}
      />

      {/* Lower Third nguồn tư liệu */}
      <div
        style={{
          position: "absolute",
          left: 42,
          bottom: Math.round(height * 0.15),
          background: "rgba(5, 9, 15, 0.86)",
          borderLeft: "4px solid #f59e0b",
          padding: "10px 18px",
          borderRadius: "0 6px 6px 0",
          fontFamily: "DejaVu Sans, sans-serif",
          maxWidth: Math.round(width * 0.55),
        }}
      >
        <div style={{ color: "#fef3c7", fontSize: Math.round(height * 0.024), fontWeight: 800 }}>
          {cfg?.title ?? scene.id}
        </div>
        <div style={{ color: "#94a3b8", fontSize: Math.round(height * 0.018), marginTop: 3 }}>
          {cfg?.credit ?? "Tư liệu lưu trữ"}
        </div>
      </div>
    </AbsoluteFill>
  );
};
