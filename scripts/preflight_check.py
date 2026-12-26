#!/usr/bin/env python3
"""
Cổng kiểm tra bắt buộc trước khi render (Preflight Gate - Phần A.2):
  1. Kiểm tra cú pháp toàn bộ file Python trong src/ và tests/.
  2. Kiểm tra biên dịch TypeScript (`npm run typecheck`) trong src/video/.
  3. (Khi có --check-prepared) Kiểm tra đủ mọi file ảnh nền, bản đồ & âm thanh > 1KB.
Fail ngay lập tức nếu bất kỳ bước nào lỗi.
"""
from __future__ import annotations

import argparse
import json
import py_compile
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VIDEO_DIR = ROOT / "src" / "video"
PUBLIC_DIR = VIDEO_DIR / "public"
PREPARED_JSON = VIDEO_DIR / "src" / "disaster" / "episode_prepared.json"


def check_python_syntax() -> list[str]:
    errors: list[str] = []
    for folder in ("src", "tests", "scripts"):
        base = ROOT / folder
        if not base.is_dir():
            continue
        for py in sorted(base.rglob("*.py")):
            try:
                py_compile.compile(str(py), doraise=True)
            except Exception as e:
                errors.append(f"Python syntax lỗi tại {py.relative_to(ROOT)}: {e}")
    return errors


def check_typescript() -> list[str]:
    if not (VIDEO_DIR / "node_modules").is_dir():
        return ["Thiếu src/video/node_modules (chưa chạy npm ci / npm install)"]
    npm_cmd = shutil.which("npm.cmd") or shutil.which("npm") or "npm"
    res = subprocess.run(
        [npm_cmd, "run", "typecheck"],
        cwd=str(VIDEO_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        out = (res.stdout or "") + "\n" + (res.stderr or "")
        return [f"TypeScript check thất bại:\n{out.strip()[:1200]}"]
    return []


def check_prepared_assets() -> list[str]:
    errors: list[str] = []
    if not PREPARED_JSON.is_file():
        return [f"Thiếu file {PREPARED_JSON.relative_to(ROOT)}"]

    ep = json.loads(PREPARED_JSON.read_text(encoding="utf-8"))
    master_audio = ROOT / "out" / "master_audio.mp3"
    if not master_audio.is_file() or master_audio.stat().st_size < 1024:
        errors.append("Thiếu hoặc rỗng: out/master_audio.mp3")

    seen_bgs: dict[str, str] = {}
    for ch in ep.get("chapters", []):
        ap = ch.get("audio_public_path", "")
        if not ap or not (PUBLIC_DIR / ap).is_file() or (PUBLIC_DIR / ap).stat().st_size < 1024:
            errors.append(f"Thiếu audio chương {ch.get('id')}: public/{ap}")
        for sc in ch.get("scenes", []):
            if sc.get("type") == "satellite_map":
                img_rel = (sc.get("map_config") or {}).get("image_public_path", "")
                if not img_rel or not (PUBLIC_DIR / img_rel).is_file() or (PUBLIC_DIR / img_rel).stat().st_size < 1024:
                    errors.append(f"Thiếu ảnh bản đồ cảnh {sc.get('id')}: public/{img_rel}")
            else:
                bg_rel = sc.get("bg_image_public_path", "")
                if not bg_rel or not (PUBLIC_DIR / bg_rel).is_file() or (PUBLIC_DIR / bg_rel).stat().st_size < 1024:
                    errors.append(f"Thiếu ảnh nền cảnh {sc.get('id')}: public/{bg_rel}")
                elif bg_rel in seen_bgs:
                    errors.append(f"Trùng ảnh nền '{bg_rel}' giữa cảnh {seen_bgs[bg_rel]} và {sc.get('id')}")
                else:
                    seen_bgs[bg_rel] = str(sc.get("id"))

    for cid, emos in (ep.get("character_sprites") or {}).items():
        if isinstance(emos, dict):
            for emo, rel in emos.items():
                if not rel or not (PUBLIC_DIR / rel).is_file() or (PUBLIC_DIR / rel).stat().st_size < 1024:
                    errors.append(f"Thiếu sprite nhân vật {cid}/{emo}: public/{rel}")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check-prepared", action="store_true")
    parser.add_argument("--skip-ts", action="store_true")
    args = parser.parse_args()

    all_errors: list[str] = []
    all_errors.extend(check_python_syntax())
    if not args.skip_ts:
        all_errors.extend(check_typescript())
    if args.check_prepared:
        all_errors.extend(check_prepared_assets())

    if all_errors:
        print("[PREFLIGHT FAIL]")
        for e in all_errors:
            print("  -", e)
        return 1

    print("[PREFLIGHT PASS] Python syntax OK | TypeScript OK" + (" | Assets (ảnh + tiếng) OK" if args.check_prepared else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
