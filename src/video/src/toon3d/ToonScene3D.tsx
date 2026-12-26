import React, { useEffect, useRef } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import * as THREE from "three";
import type { DisasterScene } from "../disaster/types";
import type { ToonExpression } from "./toonCharacter";
import { buildToonWorld, pickWorldTheme, type ToonWorldRuntime } from "./toonWorld";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function moodToExpression(mood: string, sceneId: string): ToonExpression {
  const s = sceneId.toLowerCase();
  if (s.includes("twist") || s.includes("relight") || s.includes("return")) return "awe";
  if (mood === "tense") return "shock";
  if (mood === "eerie") return "panic";
  return "sad";
}

export const ToonScene3D: React.FC<{
  scene: DisasterScene;
  u: number;
  t: number;
  waveEnv?: number[];
  chapterFrame?: number;
}> = ({ scene, u, t, waveEnv, chapterFrame = 0 }) => {
  const { width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const worldRef = useRef<ToonWorldRuntime | null>(null);

  const theme = pickWorldTheme(scene.id, scene.pov_narration, scene.mood);
  const expression = moodToExpression(scene.mood, scene.id);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.08;

    const world = buildToonWorld(theme, width, height, expression);
    rendererRef.current = renderer;
    worldRef.current = world;

    world.camera.position.set(-1.6, 2.7, 10.6);
    world.camera.lookAt(0, 2.0, -3);
    renderer.render(world.scene, world.camera);

    return () => {
      world.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      renderer.dispose();
      rendererRef.current = null;
      worldRef.current = null;
    };
  }, [width, height, theme, expression]);

  useEffect(() => {
    const renderer = rendererRef.current;
    const world = worldRef.current;
    if (!renderer || !world) return;

    const p = clamp(u);
    const ease = p * p * p * (p * (p * 6 - 15) + 10);
    // Cận cảnh nhân vật kiểu @RicksClips3000 (nhân vật chiếm 45-60% chiều cao khung hình 16:9)
    const camX = lerp(-1.8, 1.6, ease);
    const camY = lerp(2.5, 3.0, ease) + Math.sin(t * 1.4) * 0.06;
    const camZ = lerp(10.8, 8.2, ease);
    world.camera.position.set(camX, camY, camZ);
    world.camera.lookAt(lerp(-0.3, 0.3, ease), 2.0, -2.0);
    world.camera.rotation.z += scene.mood === "tense" ? 0.032 * Math.sin(t * 0.9) : 0.01 * Math.sin(t * 0.6);

    // Nhịp nhún hoạt hình tự nhiên
    world.characters.forEach((sp, i) => {
      const baseH = sp.scale.y / 2;
      const bob = Math.abs(Math.sin(t * 4.5 + i * 1.6)) * 0.12;
      sp.position.y = baseH + bob;
    });

    world.clouds.forEach((cg, i) => {
      cg.position.x += Math.sin(t * 0.14 + i) * 0.014;
    });

    if (world.theme === "city_blackout") {
      const darkPhase = clamp((p - 0.35) * 2.5);
      world.sunLight.intensity = lerp(1.35, 0.45, darkPhase);
      world.lampMats.forEach((m) => m.color.set(darkPhase > 0.5 ? "#334155" : "#fef08a"));
    } else if (world.theme === "starry_relight") {
      const relight = clamp((p - 0.35) * 2.2);
      world.sunLight.intensity = lerp(0.85, 1.45, relight);
      world.lampMats.forEach((m) => m.color.set(relight > 0.4 ? "#fef08a" : "#334155"));
    }

    renderer.render(world.scene, world.camera);
  }, [u, t, scene.mood]);

  const isWaveform = scene.type === "audio_waveform";
  const envVal = waveEnv && waveEnv.length > 0 ? waveEnv[Math.min(waveEnv.length - 1, Math.max(0, chapterFrame))] : 0.35;

  return (
    <AbsoluteFill style={{ backgroundColor: "#1e293b" }}>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />

      {scene.hud && (
        <div
          style={{
            position: "absolute",
            right: 28,
            top: 24,
            background: "rgba(15, 23, 42, 0.85)",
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
          {scene.hud.temp_c !== undefined && <div>NHIỆT ĐỘ: {scene.hud.temp_c}°C</div>}
          {scene.hud.warning_text && (
            <div style={{ color: "#fca5a5", fontSize: Math.round(height * 0.016), marginTop: 2 }}>
              {scene.hud.warning_text}
            </div>
          )}
        </div>
      )}

      {isWaveform && scene.waveform_config && (
        <div
          style={{
            position: "absolute",
            left: 30,
            bottom: Math.round(height * 0.16),
            width: Math.round(width * 0.40),
            background: "rgba(15, 23, 42, 0.88)",
            border: "3px solid #14101c",
            borderRadius: 12,
            padding: "10px 16px",
            boxShadow: "5px 5px 0px #14101c",
            fontFamily: "DejaVu Sans, sans-serif",
          }}
        >
          <div style={{ color: "#38bdf8", fontSize: Math.round(height * 0.018), fontWeight: 800 }}>
            📻 {scene.waveform_config.speaker}
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 30, marginTop: 6 }}>
            {Array.from({ length: 22 }).map((_, i) => {
              const barH = 5 + Math.round(24 * clamp(envVal * (0.55 + 0.45 * Math.abs(Math.sin(t * 9 + i * 0.7)))));
              return (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: barH,
                    background: "#facc15",
                    borderRadius: 3,
                    border: "1px solid #14101c",
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
