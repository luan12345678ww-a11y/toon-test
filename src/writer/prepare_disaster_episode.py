#!/usr/bin/env python3
"""
Job 1 (prepare) cho hệ thống video tài liệu Thảm họa & Sự cố có thật (POV):
  1. Đọc & kiểm tra kịch bản JSON theo schema/scene.schema.json.
  2. Khởi tạo GeminiKeyPool + GroqKeyPool, tự dò model sống (discover_*_models),
     chạy lượt Writer (tinh chỉnh POV ngôi thứ 2) + FactChecker (rà soát dữ kiện & an toàn YouTube).
  3. Tải ảnh bản đồ vệ tinh thật ESRI World Imagery (EPSG:4326) cho mọi cảnh `satellite_map`.
  4. Chạy fetch_archival.py cắt tư liệu thật (hoặc gắn placeholder an toàn).
  5. Chạy mix_disaster_audio.py sinh Gemini TTS + trộn 3 lớp có Audio Ducking cho từng chapter.
  6. Xuất `src/video/src/disaster/episode_prepared.json` và `out/chapters_matrix.json` cho GitHub Actions Matrix.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.common.gemini_keys import (  # noqa: E402
    GeminiKeyPool,
    GroqKeyPool,
    call_llm_json,
    discover_gemini_models,
    discover_groq_models,
)
from src.voice.mix_disaster_audio import build_chapter_audio  # noqa: E402
from src.writer.fetch_archival import fetch_archival_clips  # noqa: E402
from src.writer.fetch_scene_backgrounds import ensure_scene_backgrounds  # noqa: E402
from src.writer.generate_episode_from_topic import generate_episode_from_topic  # noqa: E402
from tests.test_scene_schema import validate_episode  # noqa: E402

AUDIO_DIR = ROOT / "src" / "video" / "public" / "audio"
MAPS_DIR = ROOT / "src" / "video" / "public" / "maps"
PREPARED_JSON = ROOT / "src" / "video" / "src" / "disaster" / "episode_prepared.json"
MATRIX_JSON = ROOT / "out" / "chapters_matrix.json"
GENERATED_JSON = ROOT / "out" / "generated_episode.json"


def fetch_esri_satellite_map(bounds: dict[str, float], out_jpg: Path, width: int = 1280, height: int = 960) -> str:
    """Tải ảnh vệ tinh ESRI World Imagery chuẩn EPSG:4326 khớp chính xác bounds."""
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    params = urllib.parse.urlencode({
        "bbox": f"{bounds['lon_min']},{bounds['lat_min']},{bounds['lon_max']},{bounds['lat_max']}",
        "bboxSR": "4326",
        "imageSR": "4326",
        "size": f"{width},{height}",
        "format": "jpg",
        "f": "image",
    })
    urls = [
        f"https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?{params}",
        f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?{params}",
    ]
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "DisasterDocEngine/2.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
                if len(data) > 25_000 and data[:2] == b"\xff\xd8":
                    out_jpg.write_bytes(data)
                    print(f"[SAT MAP] Tải ảnh vệ tinh ESRI thành công -> {out_jpg.name} ({len(data)} bytes)")
                    return "esri_world_imagery"
        except Exception as e:
            print(f"[SAT MAP] Lỗi nguồn {url.split('/')[2]}: {e}")

    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error", "-f", "lavfi",
        "-i", f"color=c=#081524:s={width}x{height}", "-frames:v", "1", str(out_jpg),
    ])
    print(f"[SAT MAP] Dùng nền tối fallback cho {out_jpg.name}")
    return "fallback_dark"


def refine_episode_with_llms(
    episode: dict[str, Any],
    g_pool: GeminiKeyPool,
    q_pool: GroqKeyPool,
) -> dict[str, Any]:
    """Dùng pool Gemini + Groq để trau chuốt lời bình POV ngôi thứ 2 và kiểm duyệt sự thật."""
    if g_pool.total == 0 and q_pool.total == 0:
        print("[LLM] Không có API key trong môi trường -> giữ nguyên kịch bản gốc đã kiểm chứng.")
        return episode

    g_models = discover_gemini_models(g_pool, kind="text")
    q_models = discover_groq_models(q_pool)

    flat_scenes = [
        {"id": sc["id"], "type": sc["type"], "pov_narration": sc["pov_narration"], "sources": sc["sources"]}
        for ch in episode["chapters"]
        for sc in ch["scenes"]
    ]

    writer_prompt = (
        "Bạn là biên kịch phim tài liệu YouTube 16:9 chủ đề Thảm họa & Sự cố có thật (nhập vai POV ngôi thứ 2 'bạn').\n"
        "Hãy tinh chỉnh lời bình tiếng Việt `pov_narration` cho các cảnh sau sao cho lạnh gáy, giàu giác quan "
        "(oxy, áp suất, bóng tối, hơi thở), giữ đúng ngôi 'bạn', độ dài mỗi câu tương đương bản gốc.\n"
        "TUYỆT ĐỐI CẤM: máu me, thi thể, xác chết, bịa thêm số liệu ngoài sources.\n"
        "Trả về JSON: {\"scenes\": [{\"id\": \"...\", \"pov_narration\": \"...\"}]}\n"
        f"Dữ liệu gốc: {json.dumps(flat_scenes, ensure_ascii=False)}"
    )
    raw = call_llm_json(writer_prompt, g_pool, q_pool, role="Writer", gemini_models=g_models, groq_models=q_models)
    if not raw:
        return episode

    try:
        parsed = json.loads(raw)
        cand_map = {
            str(item["id"]): str(item["pov_narration"]).strip()
            for item in parsed.get("scenes", [])
            if "id" in item and "pov_narration" in item
        }
        if not all(sc["id"] in cand_map and len(cand_map[sc["id"]]) >= 12 for sc in flat_scenes):
            print("[LLM:Writer] JSON trả về thiếu cảnh -> giữ bản gốc.")
            return episode
    except Exception as e:
        print(f"[LLM:Writer] Lỗi parse JSON: {e} -> giữ bản gốc.")
        return episode

    check_prompt = (
        "Bạn là biên tập viên kiểm duyệt sự thật & an toàn kiếm tiền YouTube.\n"
        "Kiểm tra các lời bình POV sau so với nguồn `sources`: có bịa số liệu hoặc chứa chi tiết máu me/thi thể không?\n"
        "Trả về JSON duy nhất: {\"ok\": true/false, \"reason\": \"...\"}\n"
        f"Lời bình mới: {json.dumps(cand_map, ensure_ascii=False)}\n"
        f"Nguồn kiểm chứng: {json.dumps([{'id': s['id'], 'sources': s['sources']} for s in flat_scenes], ensure_ascii=False)}"
    )
    chk_raw = call_llm_json(check_prompt, g_pool, q_pool, role="FactChecker", gemini_models=g_models, groq_models=q_models, temperature=0.1)
    if chk_raw:
        try:
            chk = json.loads(chk_raw)
            print(f"[LLM:FactChecker] ok={chk.get('ok')} reason={chk.get('reason', '')}")
            if not chk.get("ok", True):
                return episode
        except Exception:
            pass

    # Kiểm tra lại schema & bộ lọc an toàn kiếm tiền YouTube trước khi chấp nhận bản LLM viết
    backup = {sc["id"]: sc["pov_narration"] for ch in episode["chapters"] for sc in ch["scenes"]}
    for ch in episode["chapters"]:
        for sc in ch["scenes"]:
            sc["pov_narration"] = cand_map[sc["id"]]
    post_errors = validate_episode(episode)
    if post_errors:
        print(f"[LLM:SafetyGuard] Bản LLM vi phạm schema/từ cấm ({post_errors}) -> hoàn tác về bản gốc.")
        for ch in episode["chapters"]:
            for sc in ch["scenes"]:
                sc["pov_narration"] = backup[sc["id"]]
    return episode


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--episode", default="data/episode_titan_1min.json")
    parser.add_argument("--topic", default="", help="Nhập chủ đề tự do (vd từ Telegram) để AI tự viết toàn bộ kịch bản JSON")
    parser.add_argument("--duration-min", type=int, default=2, help="Thời lượng mục tiêu (phút) khi sinh kịch bản từ --topic")
    parser.add_argument("--quality", choices=["720p_test", "1080p_prod"], default="720p_test")
    parser.add_argument("--skip-llm", action="store_true")
    args = parser.parse_args()

    g_pool = GeminiKeyPool()
    q_pool = GroqKeyPool()
    print(f"[API POOL] Nạp được {g_pool.total} Gemini keys + {q_pool.total} Groq keys")

    topic_clean = str(args.topic or "").strip()
    if topic_clean:
        print(f"[TOPIC MODE] Tự động tạo kịch bản từ chủ đề: '{topic_clean}' (~{args.duration_min} phút)")
        episode = generate_episode_from_topic(
            topic_clean,
            duration_min=max(1, min(12, int(args.duration_min))),
            quality=args.quality,
            g_pool=g_pool,
            q_pool=q_pool,
        )
        GENERATED_JSON.parent.mkdir(parents=True, exist_ok=True)
        GENERATED_JSON.write_text(json.dumps(episode, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        ep_path = ROOT / args.episode
        episode = json.loads(ep_path.read_text(encoding="utf-8"))
        # Áp đặt độ phân giải theo quality input
        if args.quality == "1080p_prod":
            episode["width"], episode["height"] = 1920, 1080
        else:
            episode["width"], episode["height"] = 1280, 720

        errors = validate_episode(episode)
        if errors:
            print("[SCHEMA FAIL]", errors, file=sys.stderr)
            return 1

        if not args.skip_llm:
            episode = refine_episode_with_llms(episode, g_pool, q_pool)

    # Dọn sạch audio & bản đồ cũ để tránh trộn lẫn asset giữa các tập
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    MAPS_DIR.mkdir(parents=True, exist_ok=True)
    for stale in list(AUDIO_DIR.glob("*.mp3")) + list(MAPS_DIR.glob("*.jpg")):
        stale.unlink(missing_ok=True)

    # 1. Tải bản đồ vệ tinh thật ESRI cho mọi cảnh satellite_map
    for ch in episode["chapters"]:
        for sc in ch["scenes"]:
            if sc["type"] == "satellite_map":
                mc = sc["map_config"]
                map_file = MAPS_DIR / f"{sc['id']}.jpg"
                src_label = fetch_esri_satellite_map(mc["bounds"], map_file, width=1280, height=960)
                mc["image_public_path"] = f"maps/{sc['id']}.jpg"
                mc["image_width"] = 1280
                mc["image_height"] = 960
                mc["sat_source"] = src_label

    # 2. Tải & cắt tư liệu thật + tự sinh ảnh nền 3D vẽ tay riêng cho từng cảnh (cho video dài 8-10 phút)
    archival_manifest = fetch_archival_clips(episode)
    ensure_scene_backgrounds(episode, g_pool)

    # 3. Sinh Gemini TTS + trộn âm thanh 3 lớp cho từng chapter
    tts_models = discover_gemini_models(g_pool, kind="tts")
    prepared_chapters = []
    for ch in episode["chapters"]:
        pch = build_chapter_audio(
            ch,
            episode["voice"],
            archival_manifest,
            int(episode["fps"]),
            g_pool,
            tts_models=tts_models,
        )
        # Đính kèm trạng thái tư liệu vào từng cảnh archival/waveform
        for sc in pch["scenes"]:
            if sc["type"] == "archival":
                cid = sc.get("archival_config", {}).get("clip_id", "")
                sc["archival_asset"] = archival_manifest.get(cid, {"available": False, "media_type": "video", "label": sc.get("archival_config", {}).get("title", cid)})
            elif sc["type"] == "audio_waveform":
                cid = sc.get("waveform_config", {}).get("clip_id", "")
                sc["archival_asset"] = archival_manifest.get(cid, {"available": False, "media_type": "audio", "label": cid})
        prepared_chapters.append(pch)

    episode["chapters"] = prepared_chapters
    episode["total_dur"] = round(sum(c["total_dur"] for c in prepared_chapters), 3)

    PREPARED_JSON.parent.mkdir(parents=True, exist_ok=True)
    PREPARED_JSON.write_text(json.dumps(episode, ensure_ascii=False, indent=2), encoding="utf-8")

    MATRIX_JSON.parent.mkdir(parents=True, exist_ok=True)
    matrix = [{"index": i, "id": c["id"], "title": c["title"]} for i, c in enumerate(prepared_chapters)]
    MATRIX_JSON.write_text(json.dumps(matrix, ensure_ascii=False), encoding="utf-8")

    # Tạo ma trận chia theo từng cảnh (tối đa 20 job song song trên GitHub Actions, nhanh gấp 4 lần!)
    fps = int(episode["fps"])
    scenes_matrix = []
    global_idx = 0
    for ci, ch in enumerate(prepared_chapters):
        ch_total_frames = max(24, round(float(ch["total_dur"]) * fps))
        n_sc = len(ch["scenes"])
        for si, sc in enumerate(ch["scenes"]):
            sf = max(0, round(float(sc["start"]) * fps))
            if si == n_sc - 1:
                ef = ch_total_frames - 1
            else:
                ef = max(sf, round(float(ch["scenes"][si + 1]["start"]) * fps) - 1)
            ef = min(ch_total_frames - 1, ef)
            # Tự động chẻ nhỏ mọi cảnh dài > 350 frame thành từng mảnh <= 350 frame để không bao giờ bị chậm/timeout
            chunk_start = sf
            sub_idx = 0
            while chunk_start <= ef:
                chunk_end = min(ef, chunk_start + 349)
                sub_idx += 1
                scenes_matrix.append({
                    "index": global_idx,
                    "chapterIndex": ci,
                    "id": f"{sc['id']}_p{sub_idx}" if (ef - sf) >= 350 else sc["id"],
                    "startFrame": chunk_start,
                    "endFrame": chunk_end,
                })
                global_idx += 1
                chunk_start = chunk_end + 1
    (ROOT / "out" / "scenes_matrix.json").write_text(json.dumps(scenes_matrix, ensure_ascii=False), encoding="utf-8")

    # Ghép sẵn 1 file audio tổng mượt cho toàn tập để mux 1 lần ở merge_and_qc (không tách tiếng giữa các cảnh)
    audio_list_txt = ROOT / "out" / "audio_concat.txt"
    audio_lines = []
    for ch in prepared_chapters:
        ap = ROOT / "src" / "video" / "public" / ch["audio_public_path"]
        audio_lines.append(f"file '{ap.as_posix()}'")
    audio_list_txt.write_text("\n".join(audio_lines) + "\n", encoding="utf-8")
    subprocess.check_call([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", str(audio_list_txt),
        "-c:a", "libmp3lame", "-b:a", "192k", str(ROOT / "out" / "master_audio.mp3"),
    ])

    print(f"[PREPARE OK] {episode['episode_id']} ({episode['width']}x{episode['height']}@{episode['fps']}fps, {episode['total_dur']}s, {len(prepared_chapters)} chapters, {len(scenes_matrix)} parallel scenes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
