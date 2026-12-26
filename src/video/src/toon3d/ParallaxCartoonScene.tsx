import React from "react";
import { AbsoluteFill, Easing, Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { CastMember, DialogueTiming, DisasterScene } from "../disaster/types";

export type { DialogueTiming };

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOutCubic = Easing.bezier(0.22, 1, 0.36, 1);

const slugify = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "character";

/**
 * Pure Zero-Hardcode 2.5D Compositor Scene:
 * - Đọc 100% ảnh nền 16:9 duy nhất (`scene.bg_image_public_path`) & sprite nhân vật bán thân
 *   trong suốt (`characterSprites`) từ JSON — KHÔNG chứa đường phố hay người que hardcode.
 * - Chiều sâu 2.5D Parallax (>= 2 lớp): nền trôi chậm 0.35x + nhân vật bust-up & thẻ số liệu trôi nhanh 1.0x.
 * - Cấm `linear`: toàn bộ chuyển động dùng `Easing.bezier(0.22, 1, 0.36, 1)` và `spring({ damping: 14, stiffness: 120 })`.
 * - Luật 3 giây: Ken Burns mượt + lip-sync theo sóng âm `waveEnv` + pop-up số liệu `count-up` + đổi biểu cảm spring.
 */
export const ParallaxCartoonScene: React.FC<{
  scene: DisasterScene;
  u: number;
  t: number;
  cast?: CastMember[];
  characterSprites?: Record<string, Record<string, string>>;
  waveAmp?: number;
}> = ({ scene, u, t, cast = [], characterSprites = {}, waveAmp = 0 }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  const relT = Math.max(0, u * Math.max(0.1, scene.dur));
  const timings = scene.dialogue_timings ?? [];
  const activeTurn = timings.find((dt) => relT >= dt.start_rel && relT <= dt.end_rel + 0.12) ?? null;

  const eased = easeOutCubic(clamp(u));
  const entrySpring = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  // Lớp 1 (Nền 2.5D): Ken Burns bezier zoom + trôi chậm 0.35x (overscan 1.12x để không hở viền)
  const bgScale = lerp(1.06, 1.15, eased);
  const bgPanX = lerp(-width * 0.022, width * 0.022, eased) * 0.35;
  const bgPanY = lerp(height * 0.012, -height * 0.012, eased) * 0.35;

  // Tìm nhân vật xuất hiện bên trái / phải từ cast hoặc dialogue
  const leftTurn = timings.find((dt) => dt.side === "left");
  const rightTurn = timings.find((dt) => dt.side === "right");
  const leftCast = cast.find((c) => c.side === "left");
  const rightCast = cast.find((c) => c.side === "right");

  const resolveSprite = (
    side: "left" | "right",
    turnForSide: DialogueTiming | undefined,
    castForSide: CastMember | undefined,
    isSpeaking: boolean,
  ): { src: string | null; speakerName: string; emotion: string } => {
    const speakerName = castForSide?.name ?? turnForSide?.speaker ?? "";
    const cid = castForSide?.id ?? (speakerName ? slugify(speakerName) : "");
    const emo = isSpeaking
      ? activeTurn?.emotion ?? (scene.mood === "tense" ? "warn" : "explain")
      : "neutral";
    const bucket = cid ? characterSprites[cid] : undefined;
    const src = bucket?.[emo] ?? bucket?.neutral ?? (bucket ? Object.values(bucket)[0] : null) ?? null;
    return { src, speakerName, emotion: emo };
  };

  const leftSpeaking = activeTurn?.side === "left";
  const rightSpeaking = activeTurn?.side === "right";
  const leftChar = resolveSprite("left", leftTurn, leftCast, leftSpeaking);
  const rightChar = resolveSprite("right", rightTurn, rightCast, rightSpeaking);

  // Lớp 2 (Nhân vật bust-up 2.5D): Parallax nhanh hơn nền 1.0x + spring đổi biểu cảm + lip-sync theo waveAmp
  const fgParallaxX = lerp(width * 0.024, -width * 0.024, eased);
  const turnLocalFrame = activeTurn ? Math.max(0, Math.round((relT - activeTurn.start_rel) * fps)) : 0;
  const speakPop = spring({ frame: turnLocalFrame, fps, config: { damping: 14, stiffness: 120 } });
  const lipBounce = Math.min(1, waveAmp * 1.4);

  // Thẻ số liệu count-up (Luật 3 giây)
  const statSpring = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 14, stiffness: 120 } });
  const statVal = scene.stat_popup
    ? Math.round(scene.stat_popup.value * easeOutCubic(clamp(u * 1.55)))
    : null;

  const renderBustUp = (
    side: "left" | "right",
    info: { src: string | null; speakerName: string; emotion: string },
    speaking: boolean,
  ) => {
    if (!info.src) return null;
    const charH = Math.round(height * 0.54);
    const activeScale = speaking ? 1.0 + 0.07 * speakPop : 0.94;
    const bounceY = speaking ? -(lipBounce * 10 + Math.abs(Math.sin(t * 7.5)) * 3) : Math.sin(t * 2.2) * 2.5;
    const flipX = side === "right" ? -1 : 1;

    return (
      <div
        style={{
          position: "absolute",
          bottom: -6,
          left: side === "left" ? Math.round(width * 0.035) : undefined,
          right: side === "right" ? Math.round(width * 0.035) : undefined,
          height: charH,
          width: Math.round(charH * 0.88),
          zIndex: speaking ? 14 : 11,
          transform: `translate(${fgParallaxX * (side === "left" ? 1 : -1)}px, ${bounceY}px) scale(${activeScale * (0.88 + 0.12 * entrySpring)})`,
          transformOrigin: "bottom center",
          filter: speaking
            ? "drop-shadow(0 16px 26px rgba(0,0,0,0.62))"
            : "brightness(0.78) drop-shadow(0 8px 14px rgba(0,0,0,0.42))",
        }}
      >
        <Img
          src={staticFile(info.src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            objectPosition: "bottom center",
            transform: `scaleX(${flipX})`,
          }}
        />
        {speaking && info.speakerName ? (
          <div
            style={{
              position: "absolute",
              bottom: Math.round(height * 0.025),
              left: "50%",
              transform: "translateX(-50%)",
              background: "rgba(15, 23, 42, 0.92)",
              border: "2px solid #facc15",
              color: "#f8fafc",
              padding: "4px 12px",
              borderRadius: 999,
              fontFamily: "DejaVu Sans, sans-serif",
              fontSize: Math.round(height * 0.02),
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            {info.speakerName}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#0f172a", overflow: "hidden" }}>
      {/* LỚP 1 (zIndex 1): Ảnh nền 16:9 riêng từng cảnh với Ken Burns Bezier */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
          transform: `translate(${bgPanX}px, ${bgPanY}px) scale(${bgScale})`,
          transformOrigin: "center center",
        }}
      >
        {scene.bg_image_public_path ? (
          <Img
            src={staticFile(scene.bg_image_public_path)}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            }}
          />
        )}
      </div>

      {/* Vignette nhẹ tăng độ nổi cho lớp nhân vật & chữ */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 3,
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(2,6,23,0.52) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* LỚP 2 (zIndex 11..14): Sprite nhân vật bán thân (bust-up) nền trong suốt neo sát mép dưới */}
      {renderBustUp("left", leftChar, leftSpeaking)}
      {renderBustUp("right", rightChar, rightSpeaking)}

      {/* LỚP 3 (zIndex 18): Thẻ số liệu count-up pop-up (Luật 3 giây) */}
      {scene.stat_popup && statVal !== null ? (
        <div
          style={{
            position: "absolute",
            right: 32,
            top: 28,
            zIndex: 18,
            background: "rgba(15, 23, 42, 0.90)",
            border: "2px solid #facc15",
            borderRadius: 12,
            padding: "12px 20px",
            boxShadow: "0 12px 28px rgba(0,0,0,0.48)",
            transform: `translateX(${fgParallaxX * 0.4}px) scale(${0.75 + 0.25 * statSpring})`,
            opacity: statSpring,
            fontFamily: "DejaVu Sans, sans-serif",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 800, color: "#94a3b8", letterSpacing: 1 }}>
            {scene.stat_popup.label}
          </div>
          <div style={{ fontSize: Math.round(height * 0.048), fontWeight: 900, color: "#facc15", lineHeight: 1.1 }}>
            {statVal.toLocaleString("en-US")} {scene.stat_popup.unit ?? ""}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
