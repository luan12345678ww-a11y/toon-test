import React from "react";
import { AbsoluteFill, Audio, Series, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ParallaxCartoonScene, type DialogueTiming } from "../toon3d/ParallaxCartoonScene";
import { ToonScene3D } from "../toon3d/ToonScene3D";
import { ArchivalScene } from "./ArchivalScene";
import { SatelliteMap } from "./SatelliteMap";
import type { DisasterChapter, DisasterDocProps, DisasterScene } from "./types";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

const ChapterRenderer: React.FC<{ chapter: DisasterChapter }> = ({ chapter }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;

  if (!chapter.scenes || chapter.scenes.length === 0) {
    return <AbsoluteFill style={{ backgroundColor: "#1e293b" }} />;
  }
  let activeIdx = 0;
  for (let i = 0; i < chapter.scenes.length; i++) {
    if (t >= chapter.scenes[i].start) activeIdx = i;
  }
  const sc = chapter.scenes[activeIdx] as DisasterScene & {
    bg_image_public_path?: string;
    dialogue_timings?: DialogueTiming[];
  };
  const u = clamp((t - sc.start) / Math.max(0.1, sc.dur));

  let visual: React.ReactNode = null;
  if (sc.bg_image_public_path) {
    visual = <ParallaxCartoonScene scene={sc} u={u} t={t} />;
  } else if (sc.type === "satellite_map") {
    visual = <SatelliteMap scene={sc} u={u} t={t} />;
  } else if (sc.type === "archival" && sc.archival_asset?.available && sc.archival_asset.public_path) {
    visual = <ArchivalScene scene={sc} u={u} t={t} />;
  } else {
    visual = <ToonScene3D scene={sc} u={u} t={t} waveEnv={chapter.wave_env} chapterFrame={frame} />;
  }

  // Phụ đề ngắn gọn 4–6 chữ/nhịp theo đúng tiến độ giọng đọc (tuyệt đối không dồn nguyên đoạn dài)
  const chunkText = (fullText: string, progress01: number, maxWords = 5): string => {
    const words = fullText.trim().split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) return fullText.trim();
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += maxWords) {
      chunks.push(words.slice(i, i + maxWords).join(" "));
    }
    const idx = Math.min(chunks.length - 1, Math.max(0, Math.floor(clamp(progress01) * chunks.length)));
    return chunks[idx];
  };

  const relT = Math.max(0, t - sc.start);
  const timings = sc.dialogue_timings ?? [];
  const activeTurn = timings.find((dt) => relT >= dt.start_rel && relT <= dt.end_rel + 0.15) ?? null;
  let bottomSubtitle = "";
  if (timings.length > 0) {
    if (activeTurn && activeTurn.side === "narrator") {
      const turnProg = (relT - activeTurn.start_rel) / Math.max(0.2, activeTurn.end_rel - activeTurn.start_rel);
      bottomSubtitle = chunkText(activeTurn.text, turnProg, 5);
    }
  } else if (sc.pov_narration) {
    bottomSubtitle = chunkText(sc.pov_narration, u, 5);
  }

  return (
    <AbsoluteFill style={{ backgroundColor: "#1e293b" }}>
      {chapter.audio_public_path ? <Audio src={staticFile(chapter.audio_public_path)} /> : null}
      {visual}

      {/* Nhãn vị trí / chương phong cách thẻ cartoon viền mực đen góc trên trái */}
      <div
        style={{
          position: "absolute",
          left: 30,
          top: 26,
          background: "rgba(15, 23, 42, 0.88)",
          border: "3px solid #0b0a0c",
          borderLeft: "6px solid #38bdf8",
          padding: "7px 16px",
          borderRadius: 10,
          color: "#f8fafc",
          fontFamily: "DejaVu Sans, sans-serif",
          fontSize: Math.round(height * 0.021),
          fontWeight: 800,
          letterSpacing: 0.4,
          boxShadow: "4px 4px 0px #0b0a0c",
        }}
      >
        {sc.hud?.location ?? chapter.title}
      </div>

      {/* Thanh tiến độ mảnh trên cùng */}
      <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: 4, background: "rgba(0,0,0,0.25)" }}>
        <div style={{ width: `${clamp(t / Math.max(0.1, chapter.total_dur)) * 100}%`, height: "100%", background: "#facc15" }} />
      </div>

      {/* Phụ đề trắng viền đen sắc nét ở đáy (chỉ hiện khi Narrator nói; nhân vật có bong bóng thoại riêng) */}
      {bottomSubtitle ? (
        <div
          style={{
            position: "absolute",
            left: Math.round(width * 0.07),
            right: Math.round(width * 0.07),
            bottom: Math.round(height * 0.028),
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background: "rgba(11, 10, 12, 0.84)",
              border: "2px solid #0b0a0c",
              color: "#ffffff",
              padding: "10px 24px",
              borderRadius: 12,
              fontFamily: "DejaVu Sans, sans-serif",
              fontWeight: 800,
              fontSize: Math.round(height * 0.029),
              textAlign: "center",
              lineHeight: 1.32,
              maxWidth: Math.round(width * 0.84),
              textShadow: "0 2px 4px rgba(0,0,0,0.85)",
            }}
          >
            {bottomSubtitle}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const DisasterDoc: React.FC<DisasterDocProps> = ({ episode, chapterIndex }) => {
  const { fps } = useVideoConfig();
  if (typeof chapterIndex === "number" && episode.chapters[chapterIndex]) {
    return <ChapterRenderer chapter={episode.chapters[chapterIndex]} />;
  }
  return (
    <Series>
      {episode.chapters.map((ch) => (
        <Series.Sequence key={ch.id} durationInFrames={Math.max(1, Math.round(ch.total_dur * fps))}>
          <ChapterRenderer chapter={ch} />
        </Series.Sequence>
      ))}
    </Series>
  );
};
