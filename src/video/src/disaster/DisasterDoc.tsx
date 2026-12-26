import React from "react";
import { AbsoluteFill, Audio, Series, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, springTiming } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { flip } from "@remotion/transitions/flip";
import { ParallaxCartoonScene } from "../toon3d/ParallaxCartoonScene";
import { ArchivalScene } from "./ArchivalScene";
import { SatelliteMap } from "./SatelliteMap";
import type { DisasterChapter, DisasterDocProps, DisasterEpisode, DisasterScene } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const TRANSITION_FRAMES = 10; // 8-12 frames mượt, 0 khung đen

/**
 * Rút trích từ khóa nổi bật (2-4 chữ) theo tiến độ giọng đọc (Edutainment Keyword Highlight).
 * Đảm bảo phụ đề chạy xuyên suốt cả cảnh bản đồ, không bị đứt giữa chừng và không che bản đồ.
 */
const extractKeywordChunk = (
  scene: DisasterScene,
  relT: number,
  u: number,
  maxWords = 4,
): string => {
  const timings = scene.dialogue_timings ?? [];
  const activeTurn = timings.find((dt) => relT >= dt.start_rel && relT <= dt.end_rel + 0.18) ?? null;

  let sourceText = "";
  let progress = u;
  if (activeTurn) {
    sourceText = activeTurn.text;
    progress = (relT - activeTurn.start_rel) / Math.max(0.2, activeTurn.end_rel - activeTurn.start_rel);
  } else if (timings.length > 0) {
    // Giữ nhịp liên tục giữa các lượt thoại (không đứt phụ đề giữa chừng)
    const nearest = timings.reduce((best, cur) =>
      Math.abs(cur.start_rel - relT) < Math.abs(best.start_rel - relT) ? cur : best,
    );
    sourceText = nearest.text;
    progress = clamp((relT - nearest.start_rel) / Math.max(0.2, nearest.end_rel - nearest.start_rel));
  } else {
    sourceText = scene.pov_narration || "";
  }

  const words = sourceText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length <= maxWords) return words.join(" ");

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    chunks.push(words.slice(i, i + maxWords).join(" "));
  }
  const idx = Math.min(chunks.length - 1, Math.max(0, Math.floor(clamp(progress) * chunks.length)));
  return chunks[idx];
};

const SceneFrameView: React.FC<{
  scene: DisasterScene;
  sceneNumber: number;
  totalScenes: number;
  episode: DisasterEpisode;
  chapter: DisasterChapter;
  chapterStartOffsetFrames: number;
}> = ({ scene, sceneNumber, totalScenes, episode, chapter, chapterStartOffsetFrames }) => {
  const localFrame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const relT = localFrame / fps;
  const u = clamp(relT / Math.max(0.1, scene.dur));
  const t = scene.start + relT;

  const waveIdx = Math.max(0, Math.min((chapter.wave_env?.length ?? 1) - 1, chapterStartOffsetFrames + localFrame));
  const waveAmp = chapter.wave_env?.[waveIdx] ?? 0;

  let visual: React.ReactNode;
  if (scene.type === "satellite_map") {
    visual = <SatelliteMap scene={scene} u={u} t={t} />;
  } else if (scene.type === "archival" && scene.archival_asset?.available && scene.archival_asset.public_path) {
    visual = <ArchivalScene scene={scene} u={u} t={t} />;
  } else {
    visual = (
      <ParallaxCartoonScene
        scene={scene}
        u={u}
        t={t}
        cast={episode.cast}
        characterSprites={episode.character_sprites}
        waveAmp={waveAmp}
      />
    );
  }

  const keywordLine = extractKeywordChunk(scene, relT, u, 4);
  const hudPop = spring({ frame: localFrame, fps, config: { damping: 14, stiffness: 120 } });
  const hudFlash = localFrame < 10 ? 1 - localFrame / 10 : 0;
  const subPop = spring({ frame: localFrame % Math.max(1, Math.round(fps * 1.4)), fps, config: { damping: 14, stiffness: 120 } });

  const sceneLabel = `CẢNH ${String(sceneNumber).padStart(2, "0")}/${String(totalScenes).padStart(2, "0")}`;
  const locationText = scene.hud?.location ?? chapter.title;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0f172a" }}>
      {visual}

      {/* HUD Tiến trình Sunk Cost góc trên trái (zIndex 25), chớp sáng nhẹ khi sang cảnh mới */}
      <div
        style={{
          position: "absolute",
          left: 28,
          top: 24,
          zIndex: 25,
          background: hudFlash > 0.15 ? "rgba(250, 204, 21, 0.92)" : "rgba(15, 23, 42, 0.88)",
          border: "2px solid #0b0a0c",
          borderLeft: "6px solid #38bdf8",
          padding: "7px 16px",
          borderRadius: 10,
          color: hudFlash > 0.15 ? "#0b0a0c" : "#f8fafc",
          fontFamily: "DejaVu Sans, sans-serif",
          fontSize: Math.round(height * 0.021),
          fontWeight: 800,
          letterSpacing: 0.4,
          boxShadow: "0 6px 18px rgba(0,0,0,0.45)",
          transform: `scale(${0.92 + 0.08 * hudPop})`,
          transformOrigin: "left top",
        }}
      >
        <span style={{ color: hudFlash > 0.15 ? "#0b0a0c" : "#facc15", marginRight: 8 }}>{sceneLabel}</span>
        <span>| {locationText}</span>
      </div>

      {/* Phụ đề Highlight từ khóa chính (2-4 từ đậm, thoáng, zIndex 30 — không che bản đồ) */}
      {keywordLine ? (
        <div
          style={{
            position: "absolute",
            left: Math.round(width * 0.14),
            right: Math.round(width * 0.14),
            bottom: Math.round(height * 0.042),
            zIndex: 30,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              background: "rgba(9, 13, 24, 0.88)",
              border: "2px solid #facc15",
              color: "#ffffff",
              padding: "10px 26px",
              borderRadius: 12,
              fontFamily: "DejaVu Sans, sans-serif",
              fontWeight: 900,
              fontSize: Math.round(height * 0.036),
              textAlign: "center",
              lineHeight: 1.2,
              textTransform: "uppercase",
              letterSpacing: 0.6,
              textShadow: "0 2px 6px rgba(0,0,0,0.95)",
              boxShadow: "0 10px 24px rgba(0,0,0,0.55)",
              transform: `scale(${0.93 + 0.07 * subPop})`,
            }}
          >
            {keywordLine}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const getTransitionPresentation = (scene: DisasterScene, idx: number) => {
  const kind = scene.transition_out ?? (idx % 2 === 0 ? "whip_pan" : "paper_flip");
  if (kind === "paper_flip") {
    return flip({ direction: "from-left" });
  }
  if (kind === "slide_up" || kind === "map_zoom") {
    return slide({ direction: "from-bottom" });
  }
  return slide({ direction: "from-right" });
};

const ChapterRenderer: React.FC<{
  episode: DisasterEpisode;
  chapter: DisasterChapter;
  sceneOffset: number;
  totalScenes: number;
}> = ({ episode, chapter, sceneOffset, totalScenes }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!chapter.scenes || chapter.scenes.length === 0) {
    return <AbsoluteFill style={{ backgroundColor: "#0f172a" }} />;
  }

  const totalFrames = Math.max(24, Math.round(chapter.total_dur * fps));
  const transitionTiming = springTiming({
    config: { damping: 14, stiffness: 120 },
    durationInFrames: TRANSITION_FRAMES,
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "#0f172a" }}>
      {chapter.audio_public_path ? <Audio src={staticFile(chapter.audio_public_path)} /> : null}

      {/* Chuyển cảnh chuyên nghiệp bằng @remotion/transitions (10 frame, springTiming, 0 khung đen) */}
      <TransitionSeries>
        {chapter.scenes.map((sc, idx) => {
          const isLast = idx === chapter.scenes.length - 1;
          const baseFrames = Math.max(24, Math.round(sc.dur * fps));
          // Bù đúng TRANSITION_FRAMES cho cảnh có chuyển cảnh kế tiếp để giữ khớp 100% Audio-First
          const seqFrames = isLast ? baseFrames : baseFrames + TRANSITION_FRAMES;
          const startFrames = Math.max(0, Math.round(sc.start * fps));

          return (
            <React.Fragment key={sc.id}>
              <TransitionSeries.Sequence durationInFrames={seqFrames}>
                <SceneFrameView
                  scene={sc}
                  sceneNumber={sceneOffset + idx + 1}
                  totalScenes={totalScenes}
                  episode={episode}
                  chapter={chapter}
                  chapterStartOffsetFrames={startFrames}
                />
              </TransitionSeries.Sequence>
              {!isLast ? (
                <TransitionSeries.Transition
                  presentation={getTransitionPresentation(sc, idx)}
                  timing={transitionTiming}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </TransitionSeries>

      {/* Thanh tiến độ mảnh trên cùng (zIndex 40) */}
      <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: 4, zIndex: 40, background: "rgba(0,0,0,0.3)" }}>
        <div
          style={{
            width: `${clamp(frame / Math.max(1, totalFrames)) * 100}%`,
            height: "100%",
            background: "#facc15",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

export const DisasterDoc: React.FC<DisasterDocProps> = ({ episode, chapterIndex }) => {
  const { fps } = useVideoConfig();
  const totalScenes = episode.chapters.reduce((acc, ch) => acc + ch.scenes.length, 0);

  if (typeof chapterIndex === "number" && episode.chapters[chapterIndex]) {
    const offset = episode.chapters.slice(0, chapterIndex).reduce((acc, ch) => acc + ch.scenes.length, 0);
    return (
      <ChapterRenderer
        episode={episode}
        chapter={episode.chapters[chapterIndex]}
        sceneOffset={offset}
        totalScenes={totalScenes}
      />
    );
  }

  let runningOffset = 0;
  return (
    <Series>
      {episode.chapters.map((ch) => {
        const curOffset = runningOffset;
        runningOffset += ch.scenes.length;
        return (
          <Series.Sequence key={ch.id} durationInFrames={Math.max(24, Math.round(ch.total_dur * fps))}>
            <ChapterRenderer episode={episode} chapter={ch} sceneOffset={curOffset} totalScenes={totalScenes} />
          </Series.Sequence>
        );
      })}
    </Series>
  );
};
