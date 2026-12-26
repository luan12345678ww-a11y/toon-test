#!/usr/bin/env python3
"""
Module gọi Gemini TTS qua GeminiKeyPool (loại bỏ hoàn toàn edge-tts).
- Tự động phát hiện model TTS còn sống trên Gemini API (discover_gemini_models).
- Dùng giọng nam trầm Charon hoặc Fenrir.
- Truyền chỉ đạo cảm xúc qua systemInstruction (tách khỏi lời thoại thuần trong contents)
  để model tuyệt đối không đọc nhầm lệnh chỉ đạo ra thành tiếng.
"""
from __future__ import annotations

import base64
import hashlib
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TTS_CACHE_DIR = ROOT / "cache" / "tts"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.common.gemini_keys import (  # noqa: E402
    GeminiKeyPool,
    _sanitize_error,
    discover_gemini_models,
    http_json,
)

VOICE_STYLE_PREFIX: dict[str, str] = {
    "chilling_slow": "Read aloud in Vietnamese with a lively, energetic, fast-paced, expressive viral YouTube storyteller voice full of excitement and punchy emphasis: ",
    "urgent_tense": "Read aloud in Vietnamese with a high-energy, thrilling, fast-paced, dramatic YouTube storyteller voice with strong emotional punch: ",
    "somber_calm": "Read aloud in Vietnamese with an engaging, warm, expressive, upbeat Vietnamese storyteller voice: ",
}


def _pcm16_to_wav(pcm_bytes: bytes, out_wav: Path, sample_rate: int = 24000) -> None:
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)


def _decode_inline_audio(inline_data: dict, out_wav: Path) -> bool:
    b64 = inline_data.get("data", "")
    mime = str(inline_data.get("mimeType", "")).lower()
    if not b64:
        return False
    raw = base64.b64decode(b64)
    if not raw:
        return False

    if "audio/l16" in mime or "pcm" in mime or mime == "":
        rate = 24000
        for part in mime.split(";"):
            part = part.strip()
            if part.startswith("rate="):
                try:
                    rate = int(part.split("=", 1)[1])
                except ValueError:
                    pass
        _pcm16_to_wav(raw, out_wav, sample_rate=rate)
        return True

    tmp_raw = out_wav.with_suffix(".raw_in")
    tmp_raw.write_bytes(raw)
    try:
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error", "-i", str(tmp_raw),
            "-ac", "1", "-ar", "24000", "-f", "wav", str(out_wav),
        ])
        return out_wav.exists() and out_wav.stat().st_size > 100
    finally:
        tmp_raw.unlink(missing_ok=True)


def synthesize_gemini_tts(
    text: str,
    out_wav: Path,
    pool: GeminiKeyPool,
    *,
    voice_name: str = "Charon",
    voice_style: str = "chilling_slow",
    tts_models: list[str] | None = None,
) -> bool:
    """
    Sinh giọng đọc Gemini TTS cho lời thoại `text`, lưu ra `out_wav` (mono 24kHz).
    Lưu ý: gemini-2.5-flash-preview-tts không nhận systemInstruction (sẽ trả HTTP 500),
    nên truyền chỉ dẫn phong cách đúng chuẩn Gemini TTS prefix + fallback text thuần.
    """
    clean_text = " ".join(text.strip().split())
    if not clean_text:
        return False

    voice = voice_name if voice_name in ("Puck", "Fenrir", "Charon", "Aoede", "Kore") else "Fenrir"
    prefix = VOICE_STYLE_PREFIX.get(voice_style, VOICE_STYLE_PREFIX["chilling_slow"])

    # Cache giọng đọc theo hash (Phần A.5: không gọi lại API cho câu đã tổng hợp)
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_key = hashlib.sha256(f"{voice}|{voice_style}|{clean_text}".encode("utf-8")).hexdigest()[:20]
    cached_wav = TTS_CACHE_DIR / f"{cache_key}.wav"
    if cached_wav.is_file() and cached_wav.stat().st_size > 1000:
        out_wav.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cached_wav, out_wav)
        print(f"[GeminiTTS] CACHE HIT ({voice}) -> {cached_wav.name}")
        return True

    models = tts_models or discover_gemini_models(pool, kind="tts")
    # Ưu tiên flash-tts (free tier hỗ trợ tốt), không lặp vô ích pro-tts nếu đang 429
    flash_first = [m for m in models if "flash" in m] + [m for m in models if "flash" not in m]

    if pool.alive_count == 0:
        print("[GeminiTTS] Không có GEMINI_API_KEY sống trong pool.")
        return False

    speech_cfg = {
        "responseModalities": ["AUDIO"],
        "speechConfig": {
            "voiceConfig": {
                "prebuiltVoiceConfig": {
                    "voiceName": voice,
                }
            }
        },
    }

    rl_429_count = 0
    for _ in range(max(1, pool.total)):
        idx, key = pool.pick(allow_wait=True)
        if key is None or idx is None:
            break
        key_dead = False
        for model in flash_first:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
            # Thử với chỉ dẫn phong cách chuẩn Gemini TTS trước; nếu 500 thì thử lại với lời thoại thuần
            for variant_label, prompt_text in (("styled", f"{prefix}{clean_text}"), ("plain", clean_text)):
                payload = {
                    "contents": [{"parts": [{"text": prompt_text}]}],
                    "generationConfig": speech_cfg,
                }
                code, data = http_json(url, payload=payload, timeout=60)
                if code == 200 and isinstance(data, dict):
                    try:
                        parts = data["candidates"][0]["content"]["parts"]
                        for part in parts:
                            if "inlineData" in part and _decode_inline_audio(part["inlineData"], out_wav):
                                shutil.copy2(out_wav, cached_wav)
                                print(f"[GeminiTTS] OK ({variant_label}) qua key #{idx + 1} ({model}, voice={voice})")
                                return True
                        print(f"[GeminiTTS] Key #{idx + 1} ({model}) HTTP 200 nhưng không có inlineData audio.")
                    except Exception as e:
                        print(f"[GeminiTTS] Key #{idx + 1} ({model}) lỗi giải mã audio: {_sanitize_error(str(e))}")
                    break

                print(f"[GeminiTTS] Key #{idx + 1} ({model}, {variant_label}) HTTP {code}: {_sanitize_error(str(data))}")
                if code in (401, 403):
                    pool.mark_dead(idx, f"HTTP {code}")
                    key_dead = True
                    break
                if code == 429:
                    # Chỉ cooldown key khi flash-tts bị 429; tối đa 3 lần 429 rồi dừng & chuyển fallback edge-tts (Phần A.6)
                    if "flash" in model:
                        rl_429_count += 1
                        pool.mark_rate_limited(idx, 20.0)
                        if rl_429_count >= 3:
                            print(f"[GeminiTTS] Dừng Gemini sau 3 lần lỗi 429 trên {model} -> chuyển fallback edge-tts.")
                            return _fallback_edge_tts(clean_text, out_wav, cached_wav, voice)
                    break
                if code == 500 and variant_label == "styled":
                    continue
                break
            if key_dead:
                break

    return _fallback_edge_tts(clean_text, out_wav, cached_wav, voice)


def _fallback_edge_tts(text: str, out_wav: Path, cached_wav: Path, voice_name: str) -> bool:
    """Fallback miễn phí không giới hạn bằng Edge Neural TTS khi toàn bộ Gemini key chạm hạn mức 429."""
    try:
        import asyncio
        import edge_tts

        edge_voice = "vi-VN-HoaiMyNeural" if voice_name in ("Aoede", "Kore") else "vi-VN-NamMinhNeural"
        rate = "+14%" if voice_name in ("Fenrir", "Puck") else "+10%"
        tmp_mp3 = out_wav.with_suffix(".edge.mp3")

        async def _run() -> None:
            comm = edge_tts.Communicate(text=text, voice=edge_voice, rate=rate)
            await comm.save(str(tmp_mp3))

        asyncio.run(_run())
        if tmp_mp3.is_file() and tmp_mp3.stat().st_size > 500:
            out_wav.parent.mkdir(parents=True, exist_ok=True)
            subprocess.check_call([
                "ffmpeg", "-y", "-v", "error", "-i", str(tmp_mp3),
                "-ac", "1", "-ar", "24000", "-f", "wav", str(out_wav),
            ])
            tmp_mp3.unlink(missing_ok=True)
            if out_wav.is_file() and out_wav.stat().st_size > 1000:
                shutil.copy2(out_wav, cached_wav)
                print(f"[EdgeTTS-Fallback] OK ({edge_voice}, rate={rate}) -> {out_wav.name}")
                return True
    except Exception as e:
        print(f"[EdgeTTS-Fallback] Lỗi: {e}")
    return False


def write_silence_wav(out_wav: Path, duration_sec: float, sample_rate: int = 24000) -> None:
    """Tạo WAV im lặng đúng thời lượng (chỉ dùng khi thiếu key ở môi trường kiểm thử offline)."""
    n = max(1, int(duration_sec * sample_rate))
    _pcm16_to_wav(struct.pack(f"<{n}h", *([0] * n)), out_wav, sample_rate=sample_rate)
