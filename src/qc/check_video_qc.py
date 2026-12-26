#!/usr/bin/env python3
"""
Bộ QC tự động cho video tài liệu POV sau khi ghép chapter:
  1. Kiểm tra đúng độ phân giải (1280x720 hoặc 1920x1080).
  2. Kiểm tra có audio stream và mean_volume > -55 dB (fail nếu im lặng).
  3. Kiểm tra không có đoạn đen kéo dài > 3 giây (blackdetect).
  4. Kiểm tra không có đoạn đứng hình kéo dài > 3 giây (freezedetect).
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("mp4", help="Đường dẫn tệp MP4 cần kiểm tra")
    parser.add_argument("--width", type=int, required=True)
    parser.add_argument("--height", type=int, required=True)
    parser.add_argument("--min-volume-db", type=float, default=-55.0)
    parser.add_argument("--max-black-sec", type=float, default=3.0)
    parser.add_argument("--max-freeze-sec", type=float, default=3.0)
    args = parser.parse_args()

    # 1. Kiểm tra video stream & độ phân giải
    vinfo = subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-of", "csv=p=0", args.mp4],
        text=True,
    ).strip()
    if not vinfo:
        print("[QC FAIL] Không tìm thấy video stream!", file=sys.stderr)
        return 1
    w, h = [int(x) for x in vinfo.split(",")[:2]]
    if (w, h) != (args.width, args.height):
        print(f"[QC FAIL] Sai độ phân giải: nhận {w}x{h}, yêu cầu {args.width}x{args.height}", file=sys.stderr)
        return 1

    # 2. Kiểm tra audio stream & âm lượng trung bình
    ainfo = subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "a:0",
         "-show_entries", "stream=codec_name,duration", "-of", "csv=p=0", args.mp4],
        text=True,
    ).strip()
    if not ainfo:
        print("[QC FAIL] MP4 không có luồng âm thanh!", file=sys.stderr)
        return 1

    vol_proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", args.mp4, "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    m_vol = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", vol_proc.stderr)
    if not m_vol:
        print("[QC FAIL] Không đo được mean_volume!", file=sys.stderr)
        return 1
    mean_db = float(m_vol.group(1))
    if mean_db < args.min_volume_db:
        print(f"[QC FAIL] Âm lượng quá nhỏ / im lặng: {mean_db} dB < {args.min_volume_db} dB", file=sys.stderr)
        return 1

    # 3 & 4. Kiểm tra khung đen > 3s và đứng hình > 3s
    vf_proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-i", args.mp4,
            "-vf", f"blackdetect=d={args.max_black_sec}:pix_th=0.05,freezedetect=n=0.0005:d={args.max_freeze_sec}",
            "-an", "-f", "null", "-",
        ],
        capture_output=True, text=True, check=True,
    )
    black_hits = re.findall(r"black_duration:\s*([\d.]+)", vf_proc.stderr)
    freeze_hits = re.findall(r"freeze_duration:\s*([\d.]+)", vf_proc.stderr)

    print(f"[QC INFO] res={w}x{h}, audio=({ainfo}), mean_volume={mean_db} dB, black_hits={black_hits}, freeze_hits={freeze_hits}")

    if any(float(d) > args.max_black_sec for d in black_hits):
        print(f"[QC FAIL] Phát hiện đoạn khung đen kéo dài > {args.max_black_sec}s: {black_hits}", file=sys.stderr)
        return 1
    if any(float(d) > args.max_freeze_sec for d in freeze_hits):
        print(f"[QC FAIL] Phát hiện đoạn đứng hình kéo dài > {args.max_freeze_sec}s: {freeze_hits}", file=sys.stderr)
        return 1

    print("[QC PASS] Video đạt đủ tất cả tiêu chuẩn kỹ thuật.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
