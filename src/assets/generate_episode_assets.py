#!/usr/bin/env python3
"""
Zero-Hardcode Per-Episode Asset Generator (`src/assets/generate_episode_assets.py`).

Đọc `episode.json` và tự sinh toàn bộ tài nguyên riêng cho từng tập vào:
  `src/video/public/assets/<episode_id>/`
Gồm:
  1. Ảnh nền 16:9 duy nhất cho từng cảnh (`bg_<scene_id>.jpg`) đúng `visual_prompt`
     và góc máy riêng biệt (cấm tuyệt đối tái sử dụng 1 ảnh cho 2 cảnh).
  2. Bộ sprite nhân vật bán thân (bust-up) nền trong suốt (`char_<cast_id>_<emotion>.png`)
     đủ 4 biểu cảm (`neutral`, `explain`, `warn`, `shock`) đúng `cast` của chủ đề.
  3. Dùng Gemini Image API (qua GeminiKeyPool) và fallback Pollinations AI miễn phí,
     có cache theo SHA-256 ở `cache/assets/` để không tốn quota khi render lại.
"""
from __future__ import annotations

import base64
import hashlib
import re
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from src.common.gemini_keys import GeminiKeyPool, http_json

ROOT = Path(__file__).resolve().parents[2]
PUBLIC_ASSETS_ROOT = ROOT / "src" / "video" / "public" / "assets"
ASSET_CACHE_DIR = ROOT / "cache" / "assets"

DEFAULT_CAST_EMOTIONS: tuple[str, ...] = ("neutral", "explain", "warn", "shock")

_CAMERA_ANGLES: tuple[str, ...] = (
    "wide establishing low-angle shot, strong foreground depth",
    "three-quarter elevated editorial angle, clean leading lines",
    "dramatic side-profile medium-wide framing, cinematic rule of thirds",
    "high-angle overview looking slightly down, rich atmospheric depth",
    "intimate over-the-shoulder perspective, uncluttered lower corners",
    "wide panoramic horizon framing, bold architectural/natural silhouettes",
    "dynamic diagonal Dutch-tilt wide framing, energetic composition",
    "symmetrical one-point perspective shot, deep background layers",
    "close-foreground silhouette framing looking into sunlit/dramatic expanse",
    "pull-back wide sunset/twilight vista, calm reflective horizon",
)

_EMOTION_DIRECTIONS: dict[str, str] = {
    "neutral": "calm attentive expression, slight friendly smile, relaxed posture",
    "explain": "animated expressive talking face, one hand gesturing while explaining clearly",
    "warn": "serious urgent warning expression, furrowed eyebrows, raised cautionary finger",
    "shock": "wide-eyed astonished expression, open mouth in surprise, raised shoulders",
}


def _safe_slug(raw: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(raw or "episode").strip()).strip("_")
    return slug or "episode"


def compute_episode_asset_dir(episode_id: str) -> Path:
    return PUBLIC_ASSETS_ROOT / _safe_slug(episode_id)


def build_scene_bg_prompt(scene: dict[str, Any], episode_title: str, *, scene_index: int = 0) -> str:
    """Tạo prompt nền 16:9 phẳng/tài liệu duy nhất cho từng cảnh (có góc máy riêng chống lặp)."""
    angle = _CAMERA_ANGLES[scene_index % len(_CAMERA_ANGLES)]
    mood = str(scene.get("mood") or "tense")
    mood_palette = {
        "tense": "dramatic high-contrast editorial lighting, amber and deep slate shadows",
        "eerie": "moody cool teal and twilight atmospheric lighting, soft rim glow",
        "somber": "warm golden-hour documentary lighting, rich calm horizon",
    }.get(mood, "crisp modern editorial documentary lighting")

    custom = str(scene.get("visual_prompt") or "").strip()
    if custom:
        subject = custom
    else:
        loc = str((scene.get("hud") or {}).get("location") or episode_title)
        narr = str(scene.get("pov_narration") or "")[:140]
        subject = f"location: {loc}, scene context: {narr}"

    return (
        f"Flat modern editorial documentary illustration background (Kurzgesagt meets Vox explainer style), "
        f"widescreen 16:9, scene #{scene_index + 1}, {angle}, {subject}, {mood_palette}, "
        f"clean layered vector-painted depth, uncluttered bottom-left and bottom-right corners for overlays, "
        f"NO people, NO characters, NO faces, NO text, NO logos, NO watermarks."
    )


def build_character_sprite_prompt(cast_member: dict[str, Any], emotion: str) -> str:
    name = str(cast_member.get("name") or cast_member.get("id") or "Character")
    desc = str(cast_member.get("appearance") or cast_member.get("description") or "modern Vietnamese storyteller")
    emo_dir = _EMOTION_DIRECTIONS.get(emotion, _EMOTION_DIRECTIONS["neutral"])
    return (
        f"Bust-up portrait (waist-up only, centered, never full body) of a 2D flat editorial documentary cartoon character: "
        f"{name}, {desc}, {emo_dir}. Bold clean ink outlines, crisp flat cel-shading, "
        f"isolated on a PURE SOLID BRIGHT CHROMA-KEY GREEN background (#00FF00), "
        f"no props on background, no shadows on background, no text, no watermark."
    )


def validate_unique_scene_backgrounds(episode: dict[str, Any]) -> list[str]:
    """Kiểm tra tuyệt đối không có 2 cảnh non-map nào dùng trùng 1 file ảnh nền."""
    errors: list[str] = []
    seen: dict[str, str] = {}
    for ch in episode.get("chapters", []):
        for sc in ch.get("scenes", []):
            if sc.get("type") == "satellite_map":
                continue
            bg = str(sc.get("bg_image_public_path") or "").strip()
            if not bg:
                errors.append(f"Cảnh {sc.get('id')} thiếu bg_image_public_path")
                continue
            if bg in seen:
                errors.append(f"Trùng ảnh nền '{bg}' giữa cảnh {seen[bg]} và {sc.get('id')}")
            else:
                seen[bg] = str(sc.get("id"))
    return errors


def _try_gemini_image(prompt: str, out_file: Path, pool: GeminiKeyPool) -> bool:
    if pool.alive_count == 0:
        return False
    models = ["gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"]
    for _ in range(min(pool.total, 3)):
        idx, key = pool.pick(allow_wait=False)
        if key is None or idx is None:
            break
        for model in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseModalities": ["IMAGE"]},
            }
            code, data = http_json(url, payload=payload, timeout=45)
            if code == 200 and isinstance(data, dict):
                try:
                    for part in data["candidates"][0]["content"]["parts"]:
                        if "inlineData" in part and part["inlineData"].get("data"):
                            raw = base64.b64decode(part["inlineData"]["data"])
                            if len(raw) > 8_000:
                                out_file.parent.mkdir(parents=True, exist_ok=True)
                                out_file.write_bytes(raw)
                                print(f"[Assets] Gemini Image OK ({model}) -> {out_file.name}")
                                return True
                except Exception:
                    pass
            elif code in (401, 403):
                pool.mark_dead(idx, f"HTTP {code}")
                break
            elif code == 429:
                pool.mark_rate_limited(idx, 20.0)
                break
    return False


def _try_pollinations_image(prompt: str, out_file: Path, width: int, height: int, seed: int) -> bool:
    encoded = urllib.parse.quote(prompt, safe="")
    url = f"https://image.pollinations.ai/prompt/{encoded}?width={width}&height={height}&nologo=true&seed={seed}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "ToonTestAssets/4.0"})
        with urllib.request.urlopen(req, timeout=35) as resp:
            data = resp.read()
            if len(data) > 10_000:
                out_file.parent.mkdir(parents=True, exist_ok=True)
                out_file.write_bytes(data)
                print(f"[Assets] Pollinations OK -> {out_file.name} ({len(data)} bytes)")
                return True
    except Exception as e:
        print(f"[Assets] Pollinations fallback lỗi: {e}")
    return False


def _convert_chroma_to_transparent_png(raw_img: Path, out_png: Path) -> bool:
    """Tách nền xanh lá (#00FF00) thành PNG trong suốt RGBA bằng FFmpeg colorkey + crop bán thân."""
    out_png.parent.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error", "-i", str(raw_img),
            "-vf", "format=rgba,colorkey=0x00FF00:0.28:0.12,scale=640:640:force_original_aspect_ratio=decrease",
            "-frames:v", "1", str(out_png),
        ])
        return out_png.is_file() and out_png.stat().st_size > 2_000
    except Exception as e:
        print(f"[Assets] Lỗi tách nền PNG {out_png.name}: {e}")
        return False


def _create_fallback_bg(out_jpg: Path, scene_index: int) -> None:
    """Fallback phẳng tài liệu khác màu theo scene_index khi mất mạng hoàn toàn."""
    palettes = ("#0f172a", "#1e293b", "#172554", "#134e4a", "#3b0764", "#451a03", "#1e1b4b", "#064e3b", "#3f1d2b", "#1c1917")
    color = palettes[scene_index % len(palettes)]
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-f", "lavfi",
        "-i", f"color=c={color}:s=1280x720", "-frames:v", "1", str(out_jpg),
    ])


def _infer_cast_from_episode(episode: dict[str, Any]) -> list[dict[str, Any]]:
    """Lấy danh sách cast từ episode['cast']; nếu chưa khai báo thì suy ra từ dialogue."""
    explicit = episode.get("cast")
    if isinstance(explicit, list) and len(explicit) > 0:
        return explicit

    inferred: dict[str, dict[str, Any]] = {}
    for ch in episode.get("chapters", []):
        for sc in ch.get("scenes", []):
            for turn in sc.get("dialogue", []) or []:
                side = str(turn.get("side") or "narrator")
                if side not in ("left", "right"):
                    continue
                speaker = str(turn.get("speaker") or side).strip()
                cid = _safe_slug(speaker.lower())
                if cid not in inferred:
                    role = str(turn.get("role") or "")
                    appearance = (
                        "Vietnamese woman fishmonger/local commentator in vibrant blouse, expressive face"
                        if role in ("banca_nam", "banca_bac")
                        else "Vietnamese documentary field character, neat casual shirt, expressive face"
                    )
                    inferred[cid] = {
                        "id": cid,
                        "name": speaker,
                        "side": side,
                        "role": role or ("banca_nam" if side == "right" else "custom"),
                        "appearance": appearance,
                    }
    return list(inferred.values())


def generate_episode_assets(episode: dict[str, Any], g_pool: GeminiKeyPool) -> dict[str, Any]:
    """
    Sinh toàn bộ ảnh nền 16:9 duy nhất theo cảnh + bộ sprite bust-up trong suốt theo cast
    vào `src/video/public/assets/<episode_id>/`.
    """
    ep_id = _safe_slug(str(episode.get("episode_id") or "episode"))
    ep_title = str(episode.get("episode_title") or ep_id)
    out_dir = compute_episode_asset_dir(ep_id)
    out_dir.mkdir(parents=True, exist_ok=True)
    ASSET_CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Sinh 1 ảnh nền 16:9 RIÊNG BIỆT cho mỗi cảnh non-map (10 cảnh = 10 file khác nhau)
    scene_idx = 0
    for ch in episode.get("chapters", []):
        for sc in ch.get("scenes", []):
            if sc.get("type") == "satellite_map":
                continue
            sc_id = _safe_slug(str(sc.get("id") or f"sc{scene_idx:02d}"))
            out_name = f"bg_{sc_id}.jpg"
            out_path = out_dir / out_name
            rel_path = f"assets/{ep_id}/{out_name}"

            prompt = build_scene_bg_prompt(sc, ep_title, scene_index=scene_idx)
            cache_key = hashlib.sha256(f"bg|{ep_id}|{sc_id}|{prompt}".encode("utf-8")).hexdigest()[:20]
            cached = ASSET_CACHE_DIR / f"bg_{cache_key}.jpg"

            if cached.is_file() and cached.stat().st_size > 10_000:
                shutil.copy2(cached, out_path)
                print(f"[Assets] BG CACHE HIT -> {rel_path}")
            else:
                ok = _try_gemini_image(prompt, out_path, g_pool) or _try_pollinations_image(
                    prompt, out_path, 1280, 720, seed=2000 + scene_idx * 37
                )
                if ok and out_path.is_file() and out_path.stat().st_size > 8_000:
                    shutil.copy2(out_path, cached)
                else:
                    _create_fallback_bg(out_path, scene_idx)
            sc["bg_image_public_path"] = rel_path
            scene_idx += 1

    # 2. Sinh sprite nhân vật bán thân (bust-up) nền trong suốt theo cast (3–4 biểu cảm)
    cast_list = _infer_cast_from_episode(episode)
    sprites_manifest: dict[str, dict[str, str]] = {}
    for ci, member in enumerate(cast_list):
        cid = _safe_slug(str(member.get("id") or member.get("name") or f"cast_{ci}"))
        emotions = tuple(member.get("emotions") or DEFAULT_CAST_EMOTIONS)
        sprites_manifest[cid] = {}
        for ei, emo in enumerate(emotions):
            emo_slug = _safe_slug(emo)
            out_name = f"char_{cid}_{emo_slug}.png"
            out_png = out_dir / out_name
            rel_path = f"assets/{ep_id}/{out_name}"
            prompt = build_character_sprite_prompt(member, emo_slug)
            cache_key = hashlib.sha256(f"sprite|{ep_id}|{cid}|{emo_slug}|{prompt}".encode("utf-8")).hexdigest()[:20]
            cached_png = ASSET_CACHE_DIR / f"sprite_{cache_key}.png"

            if cached_png.is_file() and cached_png.stat().st_size > 2_000:
                shutil.copy2(cached_png, out_png)
                sprites_manifest[cid][emo_slug] = rel_path
                continue

            raw_tmp = out_dir / f".raw_{cid}_{emo_slug}.jpg"
            ok = _try_gemini_image(prompt, raw_tmp, g_pool) or _try_pollinations_image(
                prompt, raw_tmp, 640, 640, seed=5000 + ci * 101 + ei * 19
            )
            if ok and _convert_chroma_to_transparent_png(raw_tmp, out_png):
                shutil.copy2(out_png, cached_png)
                sprites_manifest[cid][emo_slug] = rel_path
            raw_tmp.unlink(missing_ok=True)

    episode["cast"] = cast_list
    episode["character_sprites"] = sprites_manifest

    # Kiểm tra bắt buộc chống trùng ảnh nền
    dup_errors = validate_unique_scene_backgrounds(episode)
    if dup_errors:
        raise RuntimeError("[Assets] Vi phạm chống lặp cảnh: " + "; ".join(dup_errors))

    return episode
