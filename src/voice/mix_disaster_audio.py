#!/usr/bin/env python3
"""
Trộn âm thanh 3 lớp chuẩn tâm lý cho từng chapter (để render song song theo Matrix):
  - Lớp 1: Giọng đọc Gemini TTS (Charon/Fenrir), tự đo thời lượng bằng ffprobe.
  - Lớp 2: BGM tự tổng hợp đổi mood theo từng cảnh (eerie / tense / somber).
  - Lớp 3: SFX tâm lý (tim đập, hơi thở, nhiễu bộ đàm, đồng hồ tích tắc,
           tiếng vỏ thép rên, sonar ping, khoảng lặng đột ngột).
  - Audio Ducking tự động: khi cảnh audio_waveform phát băng ghi âm thật,
    hạ BGM -20 dB (hệ số 0.1) và ngắt giọng dẫn trong đoạn băng ghi âm thật,
    đồng thời trích mảng biên độ sóng âm `wave_env` theo từng frame cho WaveformScene.
"""
from __future__ import annotations

import math
import random
import struct
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Any

from src.common.gemini_keys import GeminiKeyPool, discover_gemini_models
from src.voice.gemini_tts import synthesize_gemini_tts, write_silence_wav

ROOT = Path(__file__).resolve().parents[2]
AUDIO_PUBLIC_DIR = ROOT / "src" / "video" / "public" / "audio"
SR = 24000


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        text=True,
    ).strip()
    return float(out)


def audio_to_pcm_f32(path: Path) -> list[float]:
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"]
    )
    samples = struct.unpack(f"<{len(raw) // 2}h", raw)
    return [s / 32768.0 for s in samples]


def write_wav(path: Path, buf: list[float]) -> None:
    peak = max((abs(x) for x in buf), default=1.0)
    scale = 0.92 / peak if peak > 0.92 else 1.0
    pcm = bytearray()
    for x in buf:
        v = max(-1.0, min(1.0, x * scale))
        pcm += struct.pack("<h", int(v * 32767))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(pcm))


def add_buf(dst: list[float], start_sec: float, src: list[float], gain: float = 1.0) -> None:
    i0 = int(start_sec * SR)
    n = len(dst)
    for i, v in enumerate(src):
        idx = i0 + i
        if 0 <= idx < n:
            dst[idx] += v * gain


def _gen_bgm_segment(dur: float, mood: str) -> list[float]:
    """BGM tự tổng hợp không bản quyền, đổi hòa âm theo mood: eerie / tense / somber."""
    n = int(dur * SR)
    out = [0.0] * n
    if mood == "eerie":
        freqs = (55.0, 61.74, 110.0, 116.54)  # A1 + B1/Bb2 nghịch âm lạnh gáy
        amp = 0.085
    elif mood == "tense":
        freqs = (65.41, 98.0, 130.81, 155.56)  # C minor trầm căng
        amp = 0.105
    else:  # somber
        freqs = (58.27, 87.31, 116.54, 138.59)  # Bb minor trầm lắng
        amp = 0.075

    for i in range(n):
        t = i / SR
        pulse = 0.8 + 0.2 * math.sin(2 * math.pi * (0.45 if mood != "tense" else 1.2) * t)
        s = 0.0
        for idx, f in enumerate(freqs):
            det = 1.0 + 0.004 * math.sin(t * (0.35 + idx * 0.17))
            s += math.sin(2 * math.pi * f * det * t) * (0.5 / len(freqs))
        fade = min(1.0, t / 0.4) * min(1.0, max(0.0, (dur - t) / 0.5))
        out[i] = s * amp * pulse * fade
    return out


def _gen_tick(amp: float = 0.24) -> list[float]:
    n = int(0.08 * SR)
    return [math.sin(2 * math.pi * 1650.0 * (i / SR)) * math.exp(-(i / SR) * 65.0) * amp for i in range(n)]


def _gen_pop(amp: float = 0.26) -> list[float]:
    n = int(0.11 * SR)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        f = 420.0 + 380.0 * math.exp(-t * 28.0)
        out[i] = math.sin(2 * math.pi * f * t) * math.exp(-t * 36.0) * amp
    return out


def _gen_whoosh(dur: float = 0.42, amp: float = 0.22) -> list[float]:
    rng = random.Random(709)
    n = int(dur * SR)
    out = [0.0] * n
    y = 0.0
    for i in range(n):
        u = i / max(1, n - 1)
        y += (0.04 + 0.22 * math.sin(u * math.pi)) * (rng.uniform(-1.0, 1.0) - y)
        env = math.sin(u * math.pi) ** 1.6
        out[i] = y * env * amp
    return out


def _gen_riser(dur: float = 2.2, amp: float = 0.20) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        u = i / max(1, n - 1)
        freq = 110.0 + 520.0 * (u ** 2.2)
        phase += 2 * math.pi * freq / SR
        out[i] = math.sin(phase) * (u ** 1.8) * amp
    return out


def _gen_bass_drop(dur: float = 0.85, amp: float = 0.42) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SR
        freq = 125.0 * math.exp(-t * 3.8) + 36.0
        phase += 2 * math.pi * freq / SR
        out[i] = math.sin(phase) * math.exp(-t * 4.2) * amp
    return out


def _gen_heartbeat(dur: float, bpm: float = 74.0, amp: float = 0.26) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    period = 60.0 / bpm
    for i in range(n):
        t = (i / SR) % period
        lub = math.sin(2 * math.pi * 56 * t) * math.exp(-t * 24.0) if t < 0.2 else 0.0
        dub = math.sin(2 * math.pi * 46 * (t - 0.22)) * math.exp(-(t - 0.22) * 26.0) * 0.72 if 0.22 <= t < 0.45 else 0.0
        out[i] = (lub + dub) * amp
    return out


def _gen_breathing(dur: float, amp: float = 0.10) -> list[float]:
    rng = random.Random(301)
    n = int(dur * SR)
    out = [0.0] * n
    y = 0.0
    for i in range(n):
        t = i / SR
        y += 0.09 * (rng.uniform(-1.0, 1.0) - y)
        cycle = (t % 3.6) / 3.6
        env = math.sin(cycle * math.pi) ** 2 if cycle < 0.75 else 0.0
        out[i] = y * amp * env
    return out


def _gen_radio_static(dur: float, amp: float = 0.11) -> list[float]:
    rng = random.Random(404)
    n = int(dur * SR)
    out = [0.0] * n
    y1 = y2 = 0.0
    for i in range(n):
        t = i / SR
        x = rng.uniform(-1.0, 1.0)
        y1 += 0.22 * (x - y1)
        y2 += 0.04 * (y1 - y2)
        crackle = (y1 - y2) * (1.0 + 0.6 * math.sin(t * 27.0))
        carrier = math.sin(2 * math.pi * 920 * t) * 0.06
        out[i] = (crackle + carrier) * amp
    return out


def _gen_clock_tick(dur: float, amp: float = 0.16) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for i in range(n):
        t = (i / SR) % 1.0
        if t < 0.035:
            out[i] = math.sin(2 * math.pi * 1650 * t) * math.exp(-t * 140.0) * amp
    return out


def _gen_hull_creak(dur: float, amp: float = 0.14) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        cyc = t % 4.8
        if 1.0 < cyc < 2.2:
            lt = cyc - 1.0
            env = math.sin((lt / 1.2) * math.pi)
            f = 135.0 + 45.0 * math.sin(lt * 5.0)
            out[i] = (math.sin(2 * math.pi * f * lt) * 0.6 + math.sin(2 * math.pi * f * 1.49 * lt) * 0.4) * env * amp
    return out


def _gen_sonar_ping(dur: float, amp: float = 0.16) -> list[float]:
    n = int(dur * SR)
    out = [0.0] * n
    for i in range(n):
        t = (i / SR) % 3.2
        if t < 1.1:
            out[i] = math.sin(2 * math.pi * 1240 * t) * math.exp(-t * 4.2) * amp
    return out


def build_chapter_audio(
    chapter: dict[str, Any],
    voice_cfg: dict[str, Any],
    archival_manifest: dict[str, dict[str, Any]],
    fps: int,
    gemini_pool: GeminiKeyPool,
    tts_models: list[str] | None = None,
) -> dict[str, Any]:
    """
    Sinh giọng Gemini TTS + trộn âm thanh 3 lớp cho 1 chapter.
    Trả về bản copy của chapter đã điền `audio_public_path`, `total_dur`, và từng scene có
    `start`, `dur`, `wave_env` (biên độ sóng âm theo từng frame).
    """
    AUDIO_PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    ch_id = chapter["id"]
    voice_name = str(voice_cfg.get("voice_name", "Charon"))
    models = tts_models or discover_gemini_models(gemini_pool, kind="tts")

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        prepared_scenes: list[dict[str, Any]] = []
        scene_voice_pcms: list[list[float]] = []
        scene_real_audio_pcms: list[tuple[float, list[float]] | None] = []

        cursor = 0.0
        tts_fail_count = 0
        for sc in chapter["scenes"]:
            sc_copy = dict(sc)
            wav_voice = tmp / f"{sc['id']}_voice.wav"
            dialogue = sc.get("dialogue")
            if isinstance(dialogue, list) and len(dialogue) > 0:
                # Chế độ nhiều nhân vật đối thoại (Narrator + Nhân vật trái/phải với giọng Gemini TTS khác nhau)
                turn_pcms: list[list[float]] = []
                turn_timings: list[dict[str, Any]] = []
                turn_cursor = 0.0
                any_ok = False
                for ti, turn in enumerate(dialogue):
                    t_wav = tmp / f"{sc['id']}_t{ti:02d}.wav"
                    t_side = str(turn.get("side") or "narrator")
                    t_role = str(turn.get("role") or ("host" if t_side == "narrator" else "")).strip() or None
                    t_voice = str(turn.get("voice") or voice_name)
                    t_style = str(turn.get("style") or sc.get("voice_style", "urgent_tense"))
                    t_text = str(turn.get("text") or "").strip()
                    if not t_text:
                        continue
                    t_ok = synthesize_gemini_tts(
                        t_text,
                        t_wav,
                        gemini_pool,
                        voice_name=t_voice,
                        voice_style=t_style,
                        role=t_role,
                        tts_models=models,
                    )
                    if t_ok:
                        any_ok = True
                        t_pcm = audio_to_pcm_f32(t_wav)
                        t_dur = len(t_pcm) / SR
                    else:
                        t_dur = max(2.2, len(t_text.split()) / 3.2)
                        t_pcm = [0.0] * int(t_dur * SR)
                    turn_timings.append({
                        "speaker": str(turn.get("speaker") or "Narrator"),
                        "side": t_side,
                        "role": t_role or "custom",
                        "emotion": str(turn.get("emotion") or "explain"),
                        "text": t_text,
                        "start_rel": round(turn_cursor + 0.12, 3),
                        "end_rel": round(turn_cursor + 0.12 + t_dur, 3),
                    })
                    turn_pcms.append(t_pcm)
                    turn_pcms.append([0.0] * int(0.14 * SR))
                    turn_cursor += t_dur + 0.14
                if not any_ok and gemini_pool.total > 0:
                    tts_fail_count += 1
                    if tts_fail_count > max(1, len(chapter["scenes"]) // 2):
                        raise RuntimeError(f"[Audio:{ch_id}] Lỗi Gemini TTS ở cảnh đối thoại {sc['id']}")
                voice_pcm = [s for part in turn_pcms for s in part] or [0.0] * int(float(sc["duration"]) * SR)
                voice_dur = len(voice_pcm) / SR
                sc_copy["dialogue_timings"] = turn_timings
            else:
                ok = synthesize_gemini_tts(
                    sc["pov_narration"],
                    wav_voice,
                    gemini_pool,
                    voice_name=voice_name,
                    voice_style=sc.get("voice_style", "chilling_slow"),
                    role="host",
                    tts_models=models,
                )
                if not ok:
                    tts_fail_count += 1
                    if gemini_pool.total > 0 and tts_fail_count > max(1, len(chapter["scenes"]) // 2):
                        raise RuntimeError(
                            f"[Audio:{ch_id}] Quá nửa số cảnh ({tts_fail_count}/{len(chapter['scenes'])}) "
                            f"lỗi Gemini TTS -> dừng sớm job prepare để tránh render video câm."
                        )
                    print(f"[Audio:{ch_id}] Cảnh {sc['id']} không gọi được Gemini TTS -> tạo đệm im lặng {sc['duration']}s.")
                    write_silence_wav(wav_voice, float(sc["duration"]))

                voice_dur = probe_duration(wav_voice)
                voice_pcm = audio_to_pcm_f32(wav_voice)

            # Kiểm tra nếu cảnh audio_waveform có băng ghi âm thật để phát nối tiếp & ducking
            real_audio_entry: tuple[float, list[float]] | None = None
            extra_real_dur = 0.0
            if sc["type"] == "audio_waveform":
                cid = sc.get("waveform_config", {}).get("clip_id", "")
                arch = archival_manifest.get(cid)
                if arch and arch.get("available") and arch.get("media_type") == "audio":
                    real_pcm = audio_to_pcm_f32(Path(arch["local_path"]))
                    real_dur = len(real_pcm) / SR
                    # Bắt đầu phát băng ghi âm thật ngay sau khi giọng dẫn kết thúc (+0.25s)
                    real_audio_entry = (voice_dur + 0.25, real_pcm)
                    extra_real_dur = real_dur + 0.4
                    sc_copy["has_real_recording"] = True
                else:
                    sc_copy["has_real_recording"] = False

            # Audio-First: tính chính xác duration từ voice_dur thật (không chèn khoảng trống dài gây mất thoại)
            dur = round(max(4.0, voice_dur + 0.45 + extra_real_dur), 3)
            sc_copy["start"] = round(cursor, 3)
            sc_copy["dur"] = dur
            prepared_scenes.append(sc_copy)
            scene_voice_pcms.append(voice_pcm)
            scene_real_audio_pcms.append(real_audio_entry)
            cursor += dur

        total_dur = round(cursor, 3)
        total_samples = int(math.ceil(total_dur * SR))

        voice_track = [0.0] * total_samples
        real_rec_track = [0.0] * total_samples
        bgm_track = [0.0] * total_samples
        sfx_track = [0.0] * total_samples
        duck_mask = [False] * total_samples
        bgm_cut_mask = [False] * total_samples
        silence_mask = [False] * total_samples

        for idx, sc in enumerate(prepared_scenes):
            st = sc["start"]
            dur = sc["dur"]
            add_buf(voice_track, st + 0.12, scene_voice_pcms[idx], 1.0)
            add_buf(bgm_track, st, _gen_bgm_segment(dur, sc.get("mood", "eerie")), 1.0)
            # Tiếng tick nhẹ mỗi khi sang cảnh mới khớp HUD chớp sáng
            add_buf(sfx_track, st + 0.02, _gen_tick(0.20), 1.0)

            for sfx_name in sc.get("sfx", []):
                if sfx_name == "heartbeat":
                    add_buf(sfx_track, st, _gen_heartbeat(dur), 1.0)
                elif sfx_name == "breathing":
                    add_buf(sfx_track, st, _gen_breathing(dur), 1.0)
                elif sfx_name == "radio_static":
                    add_buf(sfx_track, st, _gen_radio_static(dur), 1.0)
                elif sfx_name == "clock_tick":
                    add_buf(sfx_track, st, _gen_clock_tick(dur), 1.0)
                elif sfx_name == "hull_creak":
                    add_buf(sfx_track, st, _gen_hull_creak(dur), 1.0)
                elif sfx_name in ("sonar_ping", "radar_ping"):
                    add_buf(sfx_track, st, _gen_sonar_ping(dur), 1.0)
                elif sfx_name == "tick":
                    add_buf(sfx_track, st + 0.05, _gen_tick(), 1.0)
                elif sfx_name in ("pop", "click"):
                    add_buf(sfx_track, st + min(1.2, dur * 0.25), _gen_pop(), 1.0)
                elif sfx_name == "whoosh":
                    add_buf(sfx_track, st + 0.08, _gen_whoosh(), 1.0)
                elif sfx_name == "riser":
                    r_dur = min(2.4, max(0.8, dur * 0.35))
                    add_buf(sfx_track, st + max(0.2, dur - r_dur - 1.4), _gen_riser(r_dur), 1.0)
                elif sfx_name in ("bass_drop", "thud"):
                    add_buf(sfx_track, st + max(0.4, dur - 1.6), _gen_bass_drop(), 1.0)
                elif sfx_name == "sudden_silence":
                    s0 = int((st + max(0.5, dur - 1.5)) * SR)
                    s1 = min(total_samples, int((st + max(0.5, dur - 0.3)) * SR))
                    for k in range(s0, s1):
                        silence_mask[k] = True

            # Cắt phụt BGM 1.5-2.0s + Bass Drop trước câu chốt (yêu cầu mục 3)
            bgm_drop_cfg = sc.get("bgm_drop") or {}
            if isinstance(bgm_drop_cfg, dict) and bgm_drop_cfg.get("enabled"):
                cut_sec = max(1.5, min(2.0, float(bgm_drop_cfg.get("silence_sec", 1.8))))
                cut_start = st + max(0.4, dur - cut_sec - 0.25)
                c0 = max(0, int(cut_start * SR))
                c1 = min(total_samples, int((cut_start + cut_sec) * SR))
                for k in range(c0, c1):
                    bgm_cut_mask[k] = True
                add_buf(sfx_track, cut_start + 0.05, _gen_bass_drop(), 1.0)

            real_entry = scene_real_audio_pcms[idx]
            if real_entry is not None:
                rel_start, real_pcm = real_entry
                abs_start = st + rel_start
                add_buf(real_rec_track, abs_start, real_pcm, 1.0)
                d0 = max(0, int(abs_start * SR))
                d1 = min(total_samples, d0 + len(real_pcm))
                for k in range(d0, d1):
                    duck_mask[k] = True

        # Trộn 3 lớp + Audio Ducking mượt (envelope follower tránh rè/chattering, fade 30ms chống pop)
        mixed = [0.0] * total_samples
        voice_env = 0.0
        duck_gain = 0.0      # 0 = bình thường, 1 = đang phát băng ghi âm thật (hạ BGM -20dB, ngắt giọng dẫn)
        silence_gain = 1.0   # 1 = có tiếng, 0 = khoảng lặng đột ngột
        ramp_step = 1.0 / (0.03 * SR)  # fade 30ms mượt
        for i in range(total_samples):
            v = voice_track[i]
            # Envelope follower cho giọng dẫn (attack nhanh, release ~180ms mượt)
            av = abs(v)
            voice_env = av if av > voice_env else voice_env * 0.9994

            target_duck = 1.0 if duck_mask[i] else 0.0
            if duck_gain < target_duck:
                duck_gain = min(1.0, duck_gain + ramp_step)
            elif duck_gain > target_duck:
                duck_gain = max(0.0, duck_gain - ramp_step)

            target_sil = 0.0 if silence_mask[i] else 1.0
            if silence_gain < target_sil:
                silence_gain = min(1.0, silence_gain + ramp_step)
            elif silence_gain > target_sil:
                silence_gain = max(0.0, silence_gain - ramp_step)

            # Ducking BGM tự động (-18dB đến -22dB -> hệ số 0.10..0.14 khi có giọng nói) + cắt phụt BGM khi bgm_cut_mask
            speech_bgm_gain = 1.0 - 0.86 * min(1.0, voice_env * 14.0)
            if bgm_cut_mask[i]:
                speech_bgm_gain = 0.0
            v_gain = 0.96 * (1.0 - duck_gain)
            b_gain = speech_bgm_gain * (1.0 - duck_gain) + 0.10 * duck_gain
            s_gain = 0.30 * (1.0 - duck_gain) + 0.18 * duck_gain
            sample = v * v_gain + real_rec_track[i] * (0.96 * duck_gain) + bgm_track[i] * b_gain + sfx_track[i] * s_gain
            mixed[i] = sample * silence_gain

        # Tính biên độ sóng âm `wave_env` theo từng frame cho WaveformScene (lấy từ băng ghi âm thật + giọng)
        n_frames = int(math.ceil(total_dur * fps))
        wave_env: list[float] = []
        spf = SR / fps
        for fr in range(n_frames):
            a = int(fr * spf)
            b = min(total_samples, int((fr + 1) * spf))
            if b <= a:
                wave_env.append(0.0)
                continue
            rms = math.sqrt(sum((real_rec_track[k] + voice_track[k]) ** 2 for k in range(a, b)) / (b - a))
            wave_env.append(min(1.0, round(rms * 5.8, 3)))

        out_mp3 = AUDIO_PUBLIC_DIR / f"{ch_id}.mp3"
        wav_mix = tmp / f"{ch_id}_mix.wav"
        write_wav(wav_mix, mixed)
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error", "-i", str(wav_mix),
            "-codec:a", "libmp3lame", "-b:a", "192k", str(out_mp3),
        ])

        print(f"[Audio:{ch_id}] Trộn 3 lớp xong -> audio/{ch_id}.mp3 ({total_dur}s, {out_mp3.stat().st_size} bytes)")
        return {
            "id": ch_id,
            "title": chapter["title"],
            "audio_public_path": f"audio/{ch_id}.mp3",
            "total_dur": total_dur,
            "wave_env": wave_env,
            "scenes": prepared_scenes,
        }
