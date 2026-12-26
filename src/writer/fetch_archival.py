#!/usr/bin/env python3
"""
Tải và cắt các đoạn tư liệu thật (video/ảnh/băng ghi âm hộp đen, 911, bộ đàm)
theo cấu hình `archival_clips` trong JSON kịch bản bằng yt-dlp và ffmpeg.
Nếu chưa có URL thật hoặc tải thất bại, đánh dấu placeholder=True để Remotion
hiển thị khung tư liệu ghi rõ tên cảnh mà không làm crash build.
"""
from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
ARCHIVAL_DIR = ROOT / "src" / "video" / "public" / "archival"


def fetch_archival_clips(episode: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """
    Trả về bảng ánh xạ clip_id -> {available, public_path, media_type, label, source_credit, local_path}.
    """
    ARCHIVAL_DIR.mkdir(parents=True, exist_ok=True)
    clips = episode.get("archival_clips", [])
    manifest: dict[str, dict[str, Any]] = {}
    has_ytdlp = shutil.which("yt-dlp") is not None

    for clip in clips:
        cid = str(clip.get("id", "")).strip()
        if not cid:
            continue
        safe_cid = re.sub(r"[^A-Za-z0-9_\-]", "_", cid)
        mtype = str(clip.get("media_type", "video"))
        url = str(clip.get("url", "")).strip()
        start_sec = float(clip.get("start_sec", 0.0) or 0.0)
        end_sec = float(clip.get("end_sec", 0.0) or 0.0)
        ext = {"video": "mp4", "image": "jpg", "audio": "wav"}.get(mtype, "mp4")
        out_file = ARCHIVAL_DIR / f"{safe_cid}.{ext}"
        public_rel = f"archival/{safe_cid}.{ext}"

        entry = {
            "id": cid,
            "media_type": mtype,
            "label": clip.get("label", cid),
            "source_credit": clip.get("source_credit", "Tư liệu lưu trữ"),
            "available": False,
            "public_path": public_rel,
            "local_path": str(out_file),
        }

        # Nếu tệp tư liệu đã có sẵn trong src/video/public/archival/
        if out_file.exists() and out_file.stat().st_size > 1024:
            entry["available"] = True
            print(f"[Archival] Dùng tệp sẵn có: {public_rel}")
            manifest[cid] = entry
            continue

        if not url or not url.startswith(("http://", "https://")):
            print(f"[Archival] '{cid}' chưa có URL http(s) hợp lệ -> dùng placeholder an toàn.")
            manifest[cid] = entry
            continue

        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp = Path(tmpdir)
                raw_path = tmp / "downloaded"

                if mtype == "image":
                    subprocess.check_call(
                        ["curl", "-fsSL", "--max-time", "30", "-o", str(raw_path), "--", url]
                    )
                    subprocess.check_call([
                        "ffmpeg", "-y", "-v", "error", "-i", str(raw_path),
                        "-vf", "scale='min(1920,iw)':-2", "-q:v", "2", str(out_file),
                    ])
                else:
                    if has_ytdlp and any(h in url for h in ("youtube.com", "youtu.be", "archive.org", "vimeo.com")):
                        tpl = str(tmp / "dl.%(ext)s")
                        fmt = "bestaudio/best" if mtype == "audio" else "bestvideo[height<=1080]+bestaudio/best[height<=1080]/best"
                        subprocess.check_call(
                            ["yt-dlp", "-q", "--no-playlist", "-f", fmt, "-o", tpl, "--", url],
                            timeout=120,
                        )
                        downloaded = next(tmp.glob("dl.*"), None)
                        if not downloaded:
                            raise RuntimeError("yt-dlp không xuất được tệp")
                        raw_path = downloaded
                    else:
                        subprocess.check_call(
                            ["curl", "-fsSL", "--max-time", "60", "-o", str(raw_path), "--", url]
                        )

                    cmd = ["ffmpeg", "-y", "-v", "error"]
                    if start_sec > 0:
                        cmd += ["-ss", f"{start_sec:.3f}"]
                    cmd += ["-i", str(raw_path)]
                    if end_sec > start_sec:
                        cmd += ["-t", f"{end_sec - start_sec:.3f}"]
                    if mtype == "audio":
                        cmd += ["-ac", "1", "-ar", "24000", "-f", "wav", str(out_file)]
                    else:
                        cmd += ["-c:v", "libx264", "-crf", "23", "-an", "-pix_fmt", "yuv420p", str(out_file)]
                    subprocess.check_call(cmd, timeout=120)

                if out_file.exists() and out_file.stat().st_size > 1024:
                    entry["available"] = True
                    print(f"[Archival] Đã tải & cắt tư liệu '{cid}' -> {public_rel} ({out_file.stat().st_size} bytes)")
        except Exception as e:
            print(f"[Archival] Không tải được '{cid}' ({e}) -> dùng placeholder an toàn.")

        manifest[cid] = entry

    return manifest
