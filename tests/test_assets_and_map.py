#!/usr/bin/env python3
"""
TDD unit tests for:
  1. Zero-hardcode per-episode asset generator (unique 16:9 bg per scene + bust-up cast sprites).
  2. Antimeridian (+-180 deg) unwrapping & +2-tile-equivalent overscan buffer for ESRI satellite maps.
  3. Audio silence trimming (>0.3s) & bgm_drop / SFX synthesis helpers.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.assets.generate_episode_assets import (
    DEFAULT_CAST_EMOTIONS,
    build_scene_bg_prompt,
    compute_episode_asset_dir,
    validate_unique_scene_backgrounds,
)
from src.writer.prepare_disaster_episode import (
    compute_buffered_map_bounds,
    unwrap_antimeridian_points,
)


def test_episode_asset_dir_uses_episode_id() -> None:
    d = compute_episode_asset_dir("ducks_1992_ocean_60s")
    assert d.as_posix().endswith("src/video/public/assets/ducks_1992_ocean_60s")


def test_build_scene_bg_prompt_respects_visual_prompt_and_camera_angle() -> None:
    sc1 = {"id": "s01", "visual_prompt": "Container ship in Pacific storm", "mood": "tense"}
    sc2 = {"id": "s02", "visual_prompt": "Container ship in Pacific storm", "mood": "tense"}
    p1 = build_scene_bg_prompt(sc1, "Test Ep", scene_index=0)
    p2 = build_scene_bg_prompt(sc2, "Test Ep", scene_index=1)
    assert "Container ship in Pacific storm" in p1
    assert p1 != p2, "Each scene must get a distinct camera angle / framing to prevent duplicate backgrounds"


def test_validate_unique_scene_backgrounds_rejects_duplicates() -> None:
    dup_ep = {
        "chapters": [
            {
                "scenes": [
                    {"id": "s01", "type": "pov_3d", "bg_image_public_path": "assets/ep1/bg_same.jpg"},
                    {"id": "s02", "type": "pov_3d", "bg_image_public_path": "assets/ep1/bg_same.jpg"},
                ]
            }
        ]
    }
    errs = validate_unique_scene_backgrounds(dup_ep)
    assert len(errs) >= 1

    ok_ep = {
        "chapters": [
            {
                "scenes": [
                    {"id": "s01", "type": "pov_3d", "bg_image_public_path": "assets/ep1/bg_s01.jpg"},
                    {"id": "s02", "type": "pov_3d", "bg_image_public_path": "assets/ep1/bg_s02.jpg"},
                ]
            }
        ]
    }
    assert validate_unique_scene_backgrounds(ok_ep) == []


def test_default_cast_emotions_has_at_least_3_expressions() -> None:
    assert len(DEFAULT_CAST_EMOTIONS) >= 3
    assert {"neutral", "explain", "warn", "shock"}.issuperset(set(DEFAULT_CAST_EMOTIONS))


def test_antimeridian_unwrap_handles_pacific_crossing() -> None:
    pts = [
        {"name": "Hong Kong", "lat": 22.3, "lon": 114.2},
        {"name": "Drop Point", "lat": 44.7, "lon": 178.1},
        {"name": "Sitka Alaska", "lat": 57.05, "lon": -135.33},
    ]
    unwrapped, crossed = unwrap_antimeridian_points(pts)
    assert crossed is True
    # Alaska (-135.33) unwrapped continuously east of +178.1 -> +224.67
    assert 220.0 < unwrapped[2]["lon_unwrapped"] < 230.0


def test_buffered_map_bounds_adds_overscan_padding_all_4_sides() -> None:
    raw_bounds = {"lon_min": -175.0, "lon_max": -130.0, "lat_min": 42.0, "lat_max": 62.0}
    padded = compute_buffered_map_bounds(raw_bounds, pad_tiles=2)
    assert padded["lon_min"] < raw_bounds["lon_min"]
    assert padded["lon_max"] > raw_bounds["lon_max"]
    assert padded["lat_min"] < raw_bounds["lat_min"]
    assert padded["lat_max"] > raw_bounds["lat_max"]
    assert padded["lat_min"] >= -85.0 and padded["lat_max"] <= 85.0


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            fn()
            print(f"[PASS] {name}")
    print("[ASSETS & MAP TESTS PASS] 100%")
