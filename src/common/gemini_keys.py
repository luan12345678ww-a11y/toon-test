#!/usr/bin/env python3
"""
Quản lý xoay vòng nhiều API key (Gemini & Groq), tự phát hiện model còn sống,
và ghi log chi tiết HTTP status code + tóm tắt lỗi (TUYỆT ĐỐI không in API key).
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from typing import Any

# Nhận diện chuỗi có thể giống API key / Bearer token để lọc sạch trước khi in log
_SECRET_RE = re.compile(
    r"(AIza[0-9A-Za-z_\-]{20,}|gsk_[0-9A-Za-z_\-]{20,}|key=[0-9A-Za-z_\-]{10,}|Bearer\s+[0-9A-Za-z_\-\.]{10,})",
    re.IGNORECASE,
)


def _sanitize_error(text: str, limit: int = 180) -> str:
    clean = _SECRET_RE.sub("***", str(text or "")).replace("\n", " ").replace("\r", " ")
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean[:limit] + ("..." if len(clean) > limit else "")


def _extract_keys_from_raw(raw: str, env_prefix: str = "") -> list[str]:
    if not raw:
        return []
    parts = re.split(r"[\s,;|\n\r]+", raw.strip())
    out: list[str] = []
    for p in parts:
        k = p.strip().strip('"').strip("'")
        if len(k) >= 16 and k not in out:
            out.append(k)
    return out


def load_env_api_keys(base_name: str, count: int = 10) -> list[str]:
    keys: list[str] = []
    for k in _extract_keys_from_raw(os.environ.get(base_name, ""), base_name):
        if k not in keys:
            keys.append(k)
    for i in range(1, count + 1):
        for k in _extract_keys_from_raw(os.environ.get(f"{base_name}_{i}", ""), f"{base_name}_{i}"):
            if k not in keys:
                keys.append(k)
    return keys


def load_gemini_api_keys() -> list[str]:
    return load_env_api_keys("GEMINI_API_KEY", 15)


def load_groq_api_keys() -> list[str]:
    return load_env_api_keys("GROQ_API_KEY", 10)


class ApiKeyPool:
    """Quản lý xoay vòng nhiều API key theo round-robin + cooldown 429 + loại bỏ key 401/403."""

    def __init__(self, keys: list[str] | None = None, *, label: str = "API"):
        self.label = label
        self.keys: list[str] = list(keys) if keys is not None else []
        self._cursor: int = 0
        self._cooldown_until: dict[int, float] = {}
        self._dead: set[int] = set()

    @property
    def total(self) -> int:
        return len(self.keys)

    @property
    def alive_count(self) -> int:
        return len(self.keys) - len(self._dead)

    def mark_dead(self, idx: int, reason: str = "") -> None:
        self._dead.add(idx)
        msg = f" ({_sanitize_error(reason, 120)})" if reason else ""
        print(f"[KeyPool:{self.label}] Loại key #{idx + 1} (còn {self.alive_count}/{self.total} key sống){msg}")

    def mark_rate_limited(self, idx: int, cooldown_sec: float = 35.0) -> None:
        self._cooldown_until[idx] = time.time() + cooldown_sec
        print(f"[KeyPool:{self.label}] Key #{idx + 1} bị 429, tạm nghỉ {cooldown_sec:.0f}s")

    def pick(self, *, allow_wait: bool = True) -> tuple[int, str] | tuple[None, None]:
        n = len(self.keys)
        if n == 0 or len(self._dead) >= n:
            return None, None

        now = time.time()
        for offset in range(n):
            idx = (self._cursor + offset) % n
            if idx in self._dead:
                continue
            if self._cooldown_until.get(idx, 0.0) <= now:
                self._cursor = (idx + 1) % n
                return idx, self.keys[idx]

        alive_indices = [i for i in range(n) if i not in self._dead]
        soonest_idx = min(alive_indices, key=lambda i: self._cooldown_until.get(i, 0.0))
        if not allow_wait:
            return None, None

        wait_sec = max(1.0, min(60.0, self._cooldown_until.get(soonest_idx, now) - now))
        print(f"[KeyPool:{self.label}] Cả {len(alive_indices)} key đang cooldown 429, chờ {wait_sec:.1f}s...")
        time.sleep(wait_sec)
        self._cursor = (soonest_idx + 1) % n
        return soonest_idx, self.keys[soonest_idx]


class GeminiKeyPool(ApiKeyPool):
    """Pool xoay vòng chuyên cho GEMINI_API_KEY."""

    def __init__(self, keys: list[str] | None = None):
        super().__init__(keys if keys is not None else load_gemini_api_keys(), label="Gemini")


class GroqKeyPool(ApiKeyPool):
    """Pool xoay vòng chuyên cho GROQ_API_KEY."""

    def __init__(self, keys: list[str] | None = None):
        super().__init__(keys if keys is not None else load_groq_api_keys(), label="Groq")


def http_json(
    url: str,
    *,
    payload: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = 35,
) -> tuple[int, dict[str, Any] | str]:
    """Gửi GET/POST JSON, luôn trả về (status_code, data_hoac_loi_da_loc_key)."""
    req_headers = {"User-Agent": "DisasterDocEngine/2.0", **(headers or {})}
    data_bytes = None
    method = "GET"
    if payload is not None:
        req_headers["Content-Type"] = "application/json"
        data_bytes = json.dumps(payload).encode("utf-8")
        method = "POST"

    req = urllib.request.Request(url, data=data_bytes, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        return e.code, _sanitize_error(body, 220)
    except Exception as e:
        return 0, _sanitize_error(str(e), 220)


def discover_gemini_models(pool: GeminiKeyPool, *, kind: str = "text") -> list[str]:
    """
    Tự gọi API /v1beta/models để tìm các model Gemini còn sống (tránh hard-code model đã chết).
    kind="text" ưu tiên flash; kind="tts" ưu tiên các model có 'tts' trong tên.
    """
    fallback_text = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
    fallback_tts = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"]

    if pool.alive_count == 0:
        return fallback_tts if kind == "tts" else fallback_text

    for _ in range(min(pool.total, 3)):
        idx, key = pool.pick(allow_wait=False)
        if key is None or idx is None:
            break
        code, data = http_json(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={key}&pageSize=100",
            timeout=20,
        )
        if code == 200 and isinstance(data, dict):
            names: list[str] = []
            for m in data.get("models", []):
                methods = m.get("supportedGenerationMethods", [])
                if "generateContent" not in methods:
                    continue
                short = str(m.get("name", "")).removeprefix("models/")
                if not short:
                    continue
                low = short.lower()
                if kind == "tts":
                    if "tts" in low:
                        names.append(short)
                else:
                    if (
                        "gemini" in low
                        and not any(bad in low for bad in ("tts", "image", "audio", "embedding", "imagen", "veo", "robotics", "computer-use", "live"))
                    ):
                        names.append(short)

            if kind == "tts":
                ranked = sorted(names, key=lambda n: (0 if "flash" in n else 1, n))
                result = ranked or fallback_tts
            else:
                def _rank_text(n: str) -> tuple[int, str]:
                    if "3.5-flash-lite" in n:
                        return (0, n)
                    if "3." in n and "flash" in n:
                        return (1, n)
                    if "2.5-flash-lite" in n:
                        return (2, n)
                    if "2.0-flash" in n:
                        return (3, n)
                    if "flash" in n:
                        return (4, n)
                    return (5, n)
                ranked = sorted(names, key=_rank_text)
                result = ranked[:6] or fallback_text
            print(f"[ModelDiscovery:Gemini:{kind}] Tìm thấy {len(names)} model sống -> chọn ưu tiên: {result[:4]}")
            return result

        print(f"[ModelDiscovery:Gemini:{kind}] Key #{idx + 1} HTTP {code}: {_sanitize_error(str(data))}")
        if code in (401, 403):
            pool.mark_dead(idx, f"HTTP {code}")
        elif code == 429:
            pool.mark_rate_limited(idx, 20.0)

    return fallback_tts if kind == "tts" else fallback_text


def discover_groq_models(pool: GroqKeyPool) -> list[str]:
    """Tự gọi /openai/v1/models để lấy danh sách model Groq còn sống."""
    fallback = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"]
    if pool.alive_count == 0:
        return fallback

    for _ in range(min(pool.total, 3)):
        idx, key = pool.pick(allow_wait=False)
        if key is None or idx is None:
            break
        code, data = http_json(
            "https://api.groq.com/openai/v1/models",
            headers={"Authorization": f"Bearer {key}"},
            timeout=20,
        )
        if code == 200 and isinstance(data, dict):
            ids = [str(m.get("id", "")) for m in data.get("data", []) if m.get("id")]
            chat_ids = [
                m for m in ids
                if not any(bad in m.lower() for bad in ("whisper", "tts", "guard", "vision", "playai", "orpheus", "allam", "gpt-oss", "compound"))
            ]
            def _rank(m: str) -> tuple[int, str]:
                if "llama-3.3-70b" in m:
                    return (0, m)
                if "llama-3.1-8b" in m:
                    return (1, m)
                if "llama" in m:
                    return (2, m)
                if "qwen" in m:
                    return (3, m)
                return (4, m)
            ranked = sorted(chat_ids, key=_rank)[:5] or fallback
            print(f"[ModelDiscovery:Groq] Tìm thấy {len(chat_ids)} model sống -> chọn ưu tiên: {ranked[:4]}")
            return ranked

        print(f"[ModelDiscovery:Groq] Key #{idx + 1} HTTP {code}: {_sanitize_error(str(data))}")
        if code in (401, 403):
            pool.mark_dead(idx, f"HTTP {code}")
        elif code == 429:
            pool.mark_rate_limited(idx, 20.0)

    return fallback


def call_llm_json(
    prompt: str,
    gemini_pool: GeminiKeyPool,
    groq_pool: GroqKeyPool,
    *,
    role: str = "LLM",
    gemini_models: list[str] | None = None,
    groq_models: list[str] | None = None,
    temperature: float = 0.4,
) -> str | None:
    """
    Gọi LLM trả JSON qua GeminiKeyPool rồi fallback GroqKeyPool.
    Mọi lỗi đều ghi rõ HTTP status code + tóm tắt lỗi (không bao giờ in key).
    """
    g_models = gemini_models or discover_gemini_models(gemini_pool, kind="text")
    if gemini_pool.alive_count > 0:
        rl_hits = 0
        for _ in range(max(1, gemini_pool.total)):
            idx, key = gemini_pool.pick(allow_wait=False)
            if key is None or idx is None:
                break
            for model in g_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
                code, data = http_json(
                    url,
                    payload={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": temperature, "responseMimeType": "application/json"},
                    },
                    timeout=45,
                )
                if code == 200 and isinstance(data, dict):
                    try:
                        txt = data["candidates"][0]["content"]["parts"][0]["text"]
                        print(f"[LLM:{role}] OK qua Gemini key #{idx + 1} ({model})")
                        return txt
                    except Exception as e:
                        print(f"[LLM:{role}] Gemini key #{idx + 1} ({model}) HTTP 200 nhưng parse lỗi: {_sanitize_error(str(e))}")
                        continue

                print(f"[LLM:{role}] Gemini key #{idx + 1} ({model}) HTTP {code}: {_sanitize_error(str(data))}")
                if code in (401, 403):
                    gemini_pool.mark_dead(idx, f"HTTP {code}")
                    break
                if code == 429:
                    rl_hits += 1
                    gemini_pool.mark_rate_limited(idx, 25.0)
                    if rl_hits >= 3:
                        print(f"[LLM:{role}] Dừng Gemini sau 3 lần lỗi 429 -> chuyển fallback.")
                        break
                    break
                if code in (404, 400):
                    continue
            if rl_hits >= 3:
                break

    q_models = groq_models or discover_groq_models(groq_pool)
    if groq_pool.alive_count > 0:
        for _ in range(min(groq_pool.total, 6)):
            idx, key = groq_pool.pick(allow_wait=False)
            if key is None or idx is None:
                break
            for model in q_models:
                code, data = http_json(
                    "https://api.groq.com/openai/v1/chat/completions",
                    payload={
                        "model": model,
                        "temperature": temperature,
                        "response_format": {"type": "json_object"},
                        "messages": [{"role": "user", "content": prompt}],
                    },
                    headers={"Authorization": f"Bearer {key}"},
                    timeout=45,
                )
                if code == 200 and isinstance(data, dict):
                    try:
                        txt = data["choices"][0]["message"]["content"]
                        print(f"[LLM:{role}] OK qua Groq key #{idx + 1} ({model})")
                        return txt
                    except Exception as e:
                        print(f"[LLM:{role}] Groq key #{idx + 1} ({model}) HTTP 200 nhưng parse lỗi: {_sanitize_error(str(e))}")
                        continue

                print(f"[LLM:{role}] Groq key #{idx + 1} ({model}) HTTP {code}: {_sanitize_error(str(data))}")
                if code in (401, 403):
                    groq_pool.mark_dead(idx, f"HTTP {code}")
                    break
                if code == 429:
                    groq_pool.mark_rate_limited(idx, 25.0)
                    break
                if code in (404, 400):
                    continue

    print(f"[LLM:{role}] CẢNH BÁO: Hết tất cả key/model Gemini & Groq khả dụng, phải dùng fallback.")
    return None
