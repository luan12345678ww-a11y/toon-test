#!/usr/bin/env python3
"""
Kiểm tra JSON kịch bản tài liệu POV theo schema/scene.schema.json.
Chạy được bằng cả:
  - pytest tests/test_scene_schema.py
  - python3 tests/test_scene_schema.py data/episode_titan_1min.json
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_PATH = ROOT / "schema" / "scene.schema.json"
DEFAULT_EPISODE = ROOT / "data" / "episode_ducks_1992_60s.json"

VALID_SCENE_TYPES = {"satellite_map", "pov_3d", "archival", "audio_waveform"}
VALID_MOODS = {"eerie", "tense", "somber"}
VALID_VOICE_STYLES = {"chilling_slow", "urgent_tense", "somber_calm"}
BANNED_GORE_TERMS = ("máu me", "xác chết", "thi thể", "ruột gan", "máu chảy lênh láng")


def validate_episode(data: dict) -> list[str]:
    errors: list[str] = []
    for field in ("episode_id", "episode_title", "mode", "fps", "width", "height", "voice", "chapters"):
        if field not in data:
            errors.append(f"Thiếu trường bắt buộc ở gốc: {field}")

    if data.get("fps") not in (24, 30):
        errors.append(f"fps phải là 24 hoặc 30 (nhận {data.get('fps')})")
    if (data.get("width"), data.get("height")) not in ((1280, 720), (1920, 1080)):
        errors.append(f"Độ phân giải phải là 1280x720 hoặc 1920x1080 (nhận {data.get('width')}x{data.get('height')})")

    voice = data.get("voice", {})
    if voice.get("provider") != "gemini_tts":
        errors.append(f"voice.provider phải là 'gemini_tts' (nhận {voice.get('provider')})")
    if voice.get("voice_name") not in ("Charon", "Fenrir"):
        errors.append(f"voice.voice_name phải là Charon hoặc Fenrir (nhận {voice.get('voice_name')})")

    chapters = data.get("chapters", [])
    if not isinstance(chapters, list) or len(chapters) < 1:
        errors.append("Phải có ít nhất 1 chapter để render song song.")
        return errors

    seen_types: set[str] = set()
    for ci, ch in enumerate(chapters):
        prefix = f"chapter[{ci}]({ch.get('id', '?')})"
        scenes = ch.get("scenes", [])
        if not isinstance(scenes, list) or len(scenes) < 1:
            errors.append(f"{prefix}: phải có ít nhất 1 scene")
            continue
        for si, sc in enumerate(scenes):
            sp = f"{prefix}.scene[{si}]({sc.get('id', '?')})"
            stype = sc.get("type")
            if stype not in VALID_SCENE_TYPES:
                errors.append(f"{sp}: type không hợp lệ '{stype}'")
            else:
                seen_types.add(stype)

            narr = str(sc.get("pov_narration", "")).strip()
            if len(narr) < 8:
                errors.append(f"{sp}: pov_narration quá ngắn")
            low_narr = narr.lower()
            for banned in BANNED_GORE_TERMS:
                if banned in low_narr:
                    errors.append(f"{sp}: vi phạm an toàn YouTube (chứa từ cấm '{banned}')")

            dur = sc.get("duration")
            if not isinstance(dur, (int, float)) or not (4 <= dur <= 30):
                errors.append(f"{sp}: duration phải trong khoảng 4..30s (nhận {dur})")

            if sc.get("mood") not in VALID_MOODS:
                errors.append(f"{sp}: mood không hợp lệ '{sc.get('mood')}'")
            if sc.get("voice_style") not in VALID_VOICE_STYLES:
                errors.append(f"{sp}: voice_style không hợp lệ '{sc.get('voice_style')}'")

            if stype == "satellite_map":
                mc = sc.get("map_config", {})
                if not mc.get("bounds") or not mc.get("points"):
                    errors.append(f"{sp}: satellite_map thiếu map_config.bounds hoặc points")
            elif stype == "archival":
                ac = sc.get("archival_config", {})
                if not ac.get("clip_id") or not ac.get("credit"):
                    errors.append(f"{sp}: archival thiếu archival_config.clip_id hoặc credit")
            elif stype == "audio_waveform":
                wc = sc.get("waveform_config", {})
                if not wc.get("clip_id") or not wc.get("transcript"):
                    errors.append(f"{sp}: audio_waveform thiếu waveform_config.clip_id hoặc transcript")

            sources = sc.get("sources", [])
            if not isinstance(sources, list) or len(sources) < 1:
                errors.append(f"{sp}: phải có ít nhất 1 nguồn kiểm chứng (sources)")

    return errors


def test_schema_file_valid_json() -> None:
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    assert schema["title"] == "DisasterPOVDocumentaryEpisode"
    scene_types = set(
        schema["properties"]["chapters"]["items"]["properties"]["scenes"]["items"]["properties"]["type"]["enum"]
    )
    assert scene_types == VALID_SCENE_TYPES


def test_default_titan_episode_passes_schema() -> None:
    data = json.loads(DEFAULT_EPISODE.read_text(encoding="utf-8"))
    errors = validate_episode(data)
    assert not errors, f"Schema errors: {errors}"
    # Đảm bảo kịch bản mẫu dùng đủ cả 4 loại cảnh chuẩn
    all_types = {sc["type"] for ch in data["chapters"] for sc in ch["scenes"]}
    assert all_types == VALID_SCENE_TYPES


def main() -> int:
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_EPISODE
    data = json.loads(target.read_text(encoding="utf-8"))
    errors = validate_episode(data)
    if errors:
        print(f"[SCHEMA FAIL] {target.name}:")
        for e in errors:
            print("  -", e)
        return 1
    n_chapters = len(data["chapters"])
    n_scenes = sum(len(ch["scenes"]) for ch in data["chapters"])
    print(f"[SCHEMA PASS] {target.name} hợp lệ 100% ({n_chapters} chapters, {n_scenes} scenes).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
