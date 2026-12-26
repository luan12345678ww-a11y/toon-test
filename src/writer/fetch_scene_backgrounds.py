#!/usr/bin/env python3
"""
Tự động tạo ảnh nền 3D vẽ tay 16:9 riêng cho từng cảnh (cho video dài 8–10 phút có 20+ cảnh khác nhau)
bằng Gemini Image Generation (qua GeminiKeyPool) và fallback Pollinations AI miễn phí.
"""
from __future__ import annotations

import base64
import hashlib
import shutil
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from src.common.gemini_keys import GeminiKeyPool, http_json

ROOT = Path(__file__).resolve().parents[2]
SCENES_PUBLIC_DIR = ROOT / "src" / "video" / "public" / "scenes"
BG_CACHE_DIR = ROOT / "cache" / "bg"


def _build_bg_prompt(scene: dict[str, Any], episode_title: str) -> str:
    loc = str((scene.get("hud") or {}).get("location") or episode_title)
    mood = str(scene.get("mood") or "tense")
    mood_light = {
        "tense": "dramatic high-contrast sunset amber and deep indigo lighting, cinematic urgency",
        "eerie": "moody atmospheric night lighting, glowing streetlights, soft mist and rim light",
        "somber": "vivid golden hour sunlight, clear gradient sky, rich colors",
    }.get(mood, "vibrant cinematic lighting")
    narr = str(scene.get("pov_narration") or "")[:140]
    return (
        f"Stylized 3D painted animation background in vibrant Pixar-meets-RicksClips3000 aesthetic, "
        f"widescreen 16:9 composition, location: {loc}, context: {narr}, {mood_light}, "
        f"detailed 3D environment with soft depth-of-field background and clean empty foreground space, "
        f"NO characters, NO people, NO text, NO logos, NO watermarks."
    )


def _try_gemini_image(prompt: str, out_jpg: Path, pool: GeminiKeyPool) -> bool:
    if pool.alive_count == 0:
        return False
    models = ["gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"]
    for _ in range(min(pool.total, 4)):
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
                            if len(raw) > 10_000:
                                out_jpg.write_bytes(raw)
                                print(f"[SceneBG] Gemini OK ({model}) -> {out_jpg.name}")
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


def _try_pollinations_image(prompt: str, out_jpg: Path, seed: int) -> bool:
    encoded = urllib.parse.quote(prompt, safe="")
    url = f"https://image.pollinations.ai/prompt/{encoded}?width=1280&height=720&nologo=true&seed={seed}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "DisasterDocEngine/3.0"})
        with urllib.request.urlopen(req, timeout=35) as resp:
            data = resp.read()
            if len(data) > 15_000:
                out_jpg.write_bytes(data)
                print(f"[SceneBG] Pollinations OK -> {out_jpg.name} ({len(data)} bytes)")
                return True
    except Exception as e:
        print(f"[SceneBG] Pollinations fallback lỗi: {e}")
    return False


def ensure_scene_backgrounds(episode: dict[str, Any], g_pool: GeminiKeyPool) -> None:
    """Đảm bảo mọi cảnh không phải satellite_map đều có ảnh nền 3D vẽ tay riêng biệt (có cache theo hash)."""
    SCENES_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    BG_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    ep_title = str(episode.get("episode_title") or episode.get("episode_id") or "")
    seed_base = 1000
    for ch in episode.get("chapters", []):
        for sc in ch.get("scenes", []):
            seed_base += 17
            if sc.get("type") == "satellite_map":
                continue
            existing_rel = str(sc.get("bg_image_public_path") or "").strip()
            if existing_rel and (ROOT / "src" / "video" / "public" / existing_rel).is_file():
                continue
            out_name = f"auto_{sc['id']}.jpg"
            out_path = SCENES_PUBLIC_DIR / out_name
            prompt = _build_bg_prompt(sc, ep_title)
            cache_key = hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:20]
            cached_bg = BG_CACHE_DIR / f"{cache_key}.jpg"
            if cached_bg.is_file() and cached_bg.stat().st_size > 15_000:
                shutil.copy2(cached_bg, out_path)
                sc["bg_image_public_path"] = f"scenes/{out_name}"
                print(f"[SceneBG] CACHE HIT -> {out_name}")
                continue
            ok = _try_gemini_image(prompt, out_path, g_pool) or _try_pollinations_image(prompt, out_path, seed_base)
            if ok:
                shutil.copy2(out_path, cached_bg)
                sc["bg_image_public_path"] = f"scenes/{out_name}"
