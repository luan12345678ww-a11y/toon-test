import React from "react";
import { AbsoluteFill, Img, staticFile, useVideoConfig } from "remotion";
import type { DisasterScene } from "../disaster/types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export interface DialogueTiming {
  speaker: string;
  side: "left" | "right" | "narrator";
  text: string;
  start_rel: number;
  end_rel: number;
}

const AnimatedCartoonChar: React.FC<{
  side: "left" | "right";
  shirtColor: string;
  hat: "cap" | "nonla" | "hardhat" | "hair";
  speaking: boolean;
  tense: boolean;
  t: number;
  height: number;
}> = ({ side, shirtColor, hat, speaking, tense, t, height }) => {
  const scale = speaking ? 1.12 : 0.94;
  const bob = speaking ? Math.abs(Math.sin(t * 10.5)) * 12 : Math.sin(t * 2.4 + (side === "left" ? 0 : 1.5)) * 3;
  const headTilt = speaking ? Math.sin(t * 8.2) * 7 : Math.sin(t * 1.4) * 2;
  const armWave = speaking ? Math.sin(t * 12.5) * 32 : tense ? Math.sin(t * 5.0) * 10 : Math.sin(t * 2.0) * 4;
  const blink = (t * 0.7 + (side === "left" ? 0 : 1.1)) % 3.2 > 3.05;
  const mouthOpen = speaking ? 9 + Math.abs(Math.sin(t * 17.0)) * 15 : tense ? 5 : 2;
  const flip = side === "right" ? -1 : 1;
  const charH = Math.round(height * 0.58);
  const charW = Math.round(charH * 0.68);

  return (
    <div
      style={{
        position: "absolute",
        bottom: Math.round(height * 0.06) + bob,
        left: side === "left" ? Math.round(height * 0.14) : undefined,
        right: side === "right" ? Math.round(height * 0.14) : undefined,
        width: charW,
        height: charH,
        transform: `scale(${scale}) scaleX(${flip})`,
        transformOrigin: "bottom center",
        filter: speaking
          ? "drop-shadow(0 14px 20px rgba(0,0,0,0.55))"
          : "brightness(0.84) drop-shadow(0 8px 12px rgba(0,0,0,0.35))",
      }}
    >
      <svg viewBox="0 0 260 380" width="100%" height="100%">
        <ellipse cx="130" cy="368" rx="68" ry="12" fill="rgba(15,10,25,0.45)" />
        <path d="M108 265 L98 358 M152 265 L162 358" stroke="#241726" strokeWidth="11" strokeLinecap="round" />
        <ellipse cx="94" cy="360" rx="22" ry="9" fill="#1e293b" stroke="#241726" strokeWidth="6" />
        <ellipse cx="166" cy="360" rx="22" ry="9" fill="#1e293b" stroke="#241726" strokeWidth="6" />

        <path
          d={`M86 185 Q ${52 - armWave * 0.5} ${215 - armWave} ${46 - armWave * 0.45} ${168 - armWave}`}
          fill="none"
          stroke="#241726"
          strokeWidth="10"
          strokeLinecap="round"
        />

        <rect x="82" y="160" width="96" height="118" rx="34" fill={shirtColor} stroke="#241726" strokeWidth="10" />
        <path d="M138 166 Q172 170 172 215 L172 268 Q154 272 138 272 Z" fill="rgba(24,16,42,0.18)" />
        <polygon points="112,163 130,192 148,163" fill="#ffffff" stroke="#241726" strokeWidth="5" />
        <circle cx="130" cy="212" r="4" fill="#241726" />
        <circle cx="130" cy="236" r="4" fill="#241726" />

        <path
          d={`M174 185 Q ${212 + armWave * 0.6} ${202 - armWave} ${220 + armWave * 0.55} ${154 - armWave * 1.15}`}
          fill="none"
          stroke="#241726"
          strokeWidth="10"
          strokeLinecap="round"
        />

        <g transform={`rotate(${headTilt} 130 105)`}>
          <ellipse cx="130" cy="96" rx="68" ry="62" fill="#fbf7f0" stroke="#241726" strokeWidth="10" />
          <ellipse cx="144" cy="104" rx="50" ry="44" fill="rgba(42,30,65,0.08)" />

          {blink ? (
            <path d="M98 90 L118 90 M142 90 L162 90" stroke="#241726" strokeWidth="7" strokeLinecap="round" />
          ) : (
            <>
              <circle cx="108" cy="88" r={tense ? 12.5 : 11} fill="#ffffff" stroke="#241726" strokeWidth="5" />
              <circle cx="111" cy="88" r={tense ? 4 : 4.8} fill="#241726" />
              <circle cx="152" cy="88" r={tense ? 12.5 : 11} fill="#ffffff" stroke="#241726" strokeWidth="5" />
              <circle cx="155" cy="88" r={tense ? 4 : 4.8} fill="#241726" />
            </>
          )}

          <path
            d={
              tense
                ? "M92 64 L120 74 M168 64 L140 74"
                : speaking
                  ? "M94 68 Q108 58 122 68 M138 68 Q152 58 166 68"
                  : "M96 72 L120 70 M140 70 L164 72"
            }
            fill="none"
            stroke="#241726"
            strokeWidth="6.5"
            strokeLinecap="round"
          />

          {/* Giọt mồ hôi căng thẳng */}
          {tense && (
            <path
              d="M178 58 Q188 76 178 82 Q168 76 178 58 Z"
              fill="#38bdf8"
              stroke="#241726"
              strokeWidth="4"
            />
          )}

          {speaking ? (
            <g>
              <ellipse cx="132" cy="126" rx="17" ry={mouthOpen} fill="#241726" />
              <rect x="121" y={126 - mouthOpen + 2} width="22" height="5" rx="2" fill="#ffffff" />
            </g>
          ) : (
            <path d="M118 126 Q132 132 146 126" fill="none" stroke="#241726" strokeWidth="6" strokeLinecap="round" />
          )}

          {hat === "cap" && (
            <g>
              <path d="M68 72 A64 56 0 0 1 192 72 Z" fill="#2563eb" stroke="#241726" strokeWidth="8" />
              <path d="M68 72 L212 74" stroke="#241726" strokeWidth="10" strokeLinecap="round" />
            </g>
          )}
          {hat === "nonla" && (
            <polygon points="130,2 34,74 226,74" fill="#f5deb3" stroke="#241726" strokeWidth="8" strokeLinejoin="round" />
          )}
          {hat === "hardhat" && (
            <g>
              <path d="M68 72 A64 56 0 0 1 192 72 Z" fill="#facc15" stroke="#241726" strokeWidth="8" />
              <rect x="58" y="64" width="144" height="16" rx="8" fill="#facc15" stroke="#241726" strokeWidth="7" />
            </g>
          )}
          {hat === "hair" && (
            <path
              d="M64 82 A68 58 0 0 1 196 82 Q165 56 130 64 Q95 52 64 82 Z"
              fill="#3b2314"
              stroke="#241726"
              strokeWidth="7"
            />
          )}
        </g>
      </svg>
    </div>
  );
};

/**
 * Cảnh 2D-on-3D nâng cấp cho video dài 8–10 phút:
 * - Tự động cắt góc máy điện ảnh (Wide Establishing -> Cận mặt nhân vật nói -> Push-in kịch tính)
 * - Hiệu ứng cao trào: rung máy Impact Shake, chớp sáng chuyển cảnh, tia tốc độ Speed Lines, tàn lửa/mưa động
 * - Bong bóng thoại truyện tranh + 2 nhân vật cử động khớp tay chân, chớp mắt, nhép miệng theo thời gian thực.
 */
export const ParallaxCartoonScene: React.FC<{
  scene: DisasterScene & { bg_image_public_path?: string; dialogue_timings?: DialogueTiming[] };
  u: number;
  t: number;
}> = ({ scene, u, t }) => {
  const { width, height } = useVideoConfig();
  const relT = Math.max(0, t - scene.start);
  const timings = scene.dialogue_timings ?? [];
  const isTense = scene.mood === "tense" || scene.mood === "eerie";

  const activeTurn = timings.find((dt) => relT >= dt.start_rel && relT <= dt.end_rel + 0.15) ?? null;
  const leftSpeaking = activeTurn?.side === "left";
  const rightSpeaking = activeTurn?.side === "right";

  // 1. Tự động cắt góc máy (Wide -> Close-up nhân vật đang nói -> Punch-in cao trào)
  let stageScale = lerp(1.03, 1.14, clamp(u));
  let stageX = lerp(-16, 16, clamp(u));
  let stageY = lerp(-6, 6, clamp(u));
  let stageRot = isTense ? Math.sin(t * 1.1) * 0.9 : 0;

  if (leftSpeaking) {
    // Cắt cận mặt nhân vật bên trái!
    stageScale = 1.38 + Math.sin(relT * 2.5) * 0.02;
    stageX = width * 0.16;
    stageY = -height * 0.05;
    stageRot = -1.2;
  } else if (rightSpeaking) {
    // Cắt cận mặt nhân vật bên phải!
    stageScale = 1.38 + Math.sin(relT * 2.5) * 0.02;
    stageX = -width * 0.16;
    stageY = -height * 0.05;
    stageRot = 1.2;
  } else if (timings.length === 0) {
    // Cảnh không có hội thoại: tự đổi góc mỗi 4.5s (Wide -> Medium Left -> Medium Right -> Dramatic Push)
    const beatIdx = Math.floor(relT / 4.5) % 4;
    if (beatIdx === 1) {
      stageScale = 1.28;
      stageX = width * 0.11;
      stageY = -height * 0.03;
    } else if (beatIdx === 2) {
      stageScale = 1.28;
      stageX = -width * 0.11;
      stageY = -height * 0.03;
    } else if (beatIdx === 3) {
      stageScale = lerp(1.15, 1.32, clamp((relT % 4.5) / 4.5));
      stageRot = isTense ? 1.8 : 0.6;
    }
  }

  // 2. Impact Shake (rung mạnh 0.35s đầu cảnh hoặc khi nhân vật mới bật lời ở cảnh căng thẳng)
  const turnAge = activeTurn ? Math.max(0, relT - activeTurn.start_rel) : relT;
  const shakeDecay = isTense && turnAge < 0.35 ? (1 - turnAge / 0.35) : 0;
  const shakeX = shakeDecay * Math.sin(t * 68) * 14;
  const shakeY = shakeDecay * Math.cos(t * 59) * 10;

  // 3. Chớp trắng 4 frame đầu cảnh căng thẳng (giống FLASH_AT của RicksClips)
  const entryFlash = isTense && relT < 0.18 ? clamp(1 - relT / 0.18) * 0.72 : 0;

  const bgPath = scene.bg_image_public_path;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0f172a", overflow: "hidden" }}>
      {/* Khung sân khấu tổng (Nền 3D + Nhân vật 2D cùng zoom/lia theo góc máy cận cảnh) */}
      <AbsoluteFill
        style={{
          transform: `translate(${stageX + shakeX}px, ${stageY + shakeY}px) scale(${stageScale}) rotate(${stageRot}deg)`,
          transformOrigin: "center center",
        }}
      >
        {bgPath ? (
          <Img src={staticFile(bgPath)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : null}

        {/* Hạt lửa / bụi động bay ngang trong cảnh kịch tính */}
        {isTense && (
          <svg width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.55 }}>
            {Array.from({ length: 18 }).map((_, i) => {
              const px = ((i * 97 + t * (95 + (i % 5) * 28)) % (width + 80)) - 40;
              const py = ((i * 73 - t * (45 + (i % 4) * 18)) % height + height) % height;
              const r = 2 + (i % 3) * 1.4;
              return <circle key={i} cx={px} cy={py} r={r} fill={i % 2 === 0 ? "#fbbf24" : "#f97316"} />;
            })}
          </svg>
        )}

        <AnimatedCartoonChar
          side="left"
          shirtColor="#ef4444"
          hat="cap"
          speaking={leftSpeaking}
          tense={isTense}
          t={t}
          height={height}
        />
        <AnimatedCartoonChar
          side="right"
          shirtColor="#0ea5e9"
          hat="hair"
          speaking={rightSpeaking}
          tense={isTense}
          t={t}
          height={height}
        />
      </AbsoluteFill>

      {/* Tia tốc độ anime/comic (Speed Lines) khi nhân vật hét / cảnh cao trào */}
      {isTense && (leftSpeaking || rightSpeaking || turnAge < 1.2) && (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.28 }}>
          {Array.from({ length: 24 }).map((_, i) => {
            const ang = (i / 24) * Math.PI * 2 + Math.floor(t * 12) * 0.09;
            const r1 = Math.min(width, height) * 0.42;
            const r2 = Math.max(width, height) * 0.78;
            return (
              <line
                key={i}
                x1={width / 2 + Math.cos(ang) * r1}
                y1={height / 2 + Math.sin(ang) * r1}
                x2={width / 2 + Math.cos(ang) * r2}
                y2={height / 2 + Math.sin(ang) * r2}
                stroke="#ffffff"
                strokeWidth={i % 3 === 0 ? 4 : 2}
              />
            );
          })}
        </svg>
      )}

      {/* Viền đỏ cảnh báo nhấp nháy nhẹ ở cảnh cao trào */}
      {isTense && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            boxShadow: `inset 0 0 ${Math.round(55 + 25 * Math.sin(t * 7))}px rgba(220, 38, 38, 0.42)`,
          }}
        />
      )}

      {/* Bong bóng thoại truyện tranh bật lên khi nhân vật nói */}
      {activeTurn && activeTurn.side !== "narrator" && (
        <div
          style={{
            position: "absolute",
            top: Math.round(height * 0.12),
            left: activeTurn.side === "left" ? Math.round(width * 0.05) : undefined,
            right: activeTurn.side === "right" ? Math.round(width * 0.05) : undefined,
            maxWidth: Math.round(width * 0.46),
            background: "#ffffff",
            border: "4px solid #241726",
            borderRadius: 22,
            padding: "14px 22px",
            boxShadow: "6px 6px 0px #241726",
            fontFamily: "DejaVu Sans, sans-serif",
          }}
        >
          <div style={{ color: "#dc2626", fontSize: Math.round(height * 0.021), fontWeight: 900, marginBottom: 4 }}>
            💬 {activeTurn.speaker}
          </div>
          <div style={{ color: "#14101c", fontSize: Math.round(height * 0.029), fontWeight: 800, lineHeight: 1.28 }}>
            “{activeTurn.text}”
          </div>
        </div>
      )}

      {/* Nhãn thời gian / cảnh báo góc trên phải */}
      {scene.hud && (
        <div
          style={{
            position: "absolute",
            right: 28,
            top: 24,
            background: "rgba(15, 23, 42, 0.88)",
            border: "3px solid #14101c",
            borderLeft: "6px solid #facc15",
            borderRadius: 10,
            padding: "8px 16px",
            color: "#f8fafc",
            fontFamily: "DejaVu Sans, sans-serif",
            fontSize: Math.round(height * 0.021),
            fontWeight: 800,
            boxShadow: "4px 4px 0px #14101c",
          }}
        >
          {scene.hud.clock && <div style={{ color: "#facc15" }}>{scene.hud.clock}</div>}
          {scene.hud.warning_text && (
            <div style={{ color: "#fca5a5", fontSize: Math.round(height * 0.016), marginTop: 2 }}>
              {scene.hud.warning_text}
            </div>
          )}
        </div>
      )}

      {/* Chớp trắng đầu cảnh cao trào */}
      {entryFlash > 0 && (
        <AbsoluteFill style={{ backgroundColor: "#ffffff", opacity: entryFlash, pointerEvents: "none" }} />
      )}
    </AbsoluteFill>
  );
};
