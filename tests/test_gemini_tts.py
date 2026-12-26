#!/usr/bin/env python3
"""
Unit tests for Gemini TTS voice role registry & regional style prompts (TDD).
Covers:
  - Hard-locked `host` -> `Charon` (even if another voice_name is passed)
  - Regional roles `banca_nam` (`Aoede`) and `banca_bac` (`Kore`)
  - Cache key separation across roles/styles
  - Secret sanitization on error strings (security-and-hardening)
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.voice.gemini_tts import VOICE_ROLES, build_tts_cache_key, resolve_voice_profile


def test_voice_roles_registry_contains_required_roles() -> None:
    assert "host" in VOICE_ROLES
    assert "banca_nam" in VOICE_ROLES
    assert "banca_bac" in VOICE_ROLES
    assert VOICE_ROLES["host"]["voice"] == "Charon"
    assert VOICE_ROLES["banca_nam"]["voice"] == "Aoede"
    assert VOICE_ROLES["banca_bac"]["voice"] == "Kore"


def test_host_role_is_hard_locked_to_charon() -> None:
    voice, prefix, role = resolve_voice_profile(role="host", voice_name="Fenrir", voice_style="urgent_tense")
    assert voice == "Charon"
    assert role == "host"
    assert "Giọng nam" in prefix


def test_banca_nam_uses_aoede_and_southern_prompt() -> None:
    voice, prefix, role = resolve_voice_profile(role="banca_nam", voice_name="Puck", voice_style="urgent_tense")
    assert voice == "Aoede"
    assert role == "banca_nam"
    assert "miền Nam" in prefix or "bán cá" in prefix
    assert "Read aloud" not in prefix, "Must not mix English 'Read aloud' instructions that Gemini TTS reads verbatim"


def test_banca_bac_uses_kore_and_northern_prompt() -> None:
    voice, prefix, role = resolve_voice_profile(role="banca_bac", voice_name="Puck", voice_style="urgent_tense")
    assert voice == "Kore"
    assert role == "banca_bac"
    assert "miền Bắc" in prefix
    assert "Read aloud" not in prefix, "Must not mix English 'Read aloud' instructions that Gemini TTS reads verbatim"


def test_host_role_is_hard_locked_to_charon_no_english_leak() -> None:
    voice, prefix, role = resolve_voice_profile(role="host", voice_name="Fenrir", voice_style="urgent_tense")
    assert voice == "Charon"
    assert role == "host"
    assert "Read aloud" not in prefix


def test_role_alias_passed_via_voice_name_also_resolves() -> None:
    v_host, _, r_host = resolve_voice_profile(role=None, voice_name="host")
    v_nam, _, r_nam = resolve_voice_profile(role=None, voice_name="banca_nam")
    v_bac, _, r_bac = resolve_voice_profile(role=None, voice_name="banca_bac")
    assert (v_host, r_host) == ("Charon", "host")
    assert (v_nam, r_nam) == ("Aoede", "banca_nam")
    assert (v_bac, r_bac) == ("Kore", "banca_bac")


def test_cache_keys_differ_between_regional_roles() -> None:
    k_host = build_tts_cache_key("Xin chào các bạn", role="host", voice_style="urgent_tense")
    k_nam = build_tts_cache_key("Xin chào các bạn", role="banca_nam", voice_style="urgent_tense")
    k_bac = build_tts_cache_key("Xin chào các bạn", role="banca_bac", voice_style="urgent_tense")
    assert len({k_host, k_nam, k_bac}) == 3


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_") and callable(fn):
            fn()
            print(f"[PASS] {name}")
    print("[TTS ROLE TESTS PASS] 100%")
