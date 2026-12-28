"""Stateless HMAC cookie authentication for VICE LIFE HUD cloud deployments.

Zero external dependencies (stdlib hashlib, hmac, time, os, http.cookies).
Fail-closed: in cloud mode, refuses all data access unless HUD_PASSWORD (or
HUD_PASSWORD_SHA256) and HUD_GITHUB_TOKEN are configured.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import threading
import time
from http.cookies import SimpleCookie
from typing import Dict, Optional, Tuple

COOKIE_NAME = "vice_hud_session"
SESSION_TTL_REMEMBER = 30 * 24 * 3600  # 30 days
SESSION_TTL_SHORT = 12 * 3600          # 12 hours

# Per-instance brute-force throttle (best-effort defense in depth)
_FAIL_LOCK = threading.Lock()
_FAIL_STATE: Dict[str, Tuple[int, float]] = {}
MAX_FAILS = 6
LOCKOUT_SECONDS = 300


def is_cloud_mode() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("HUD_CLOUD_MODE") == "1")


def _expected_password_digest() -> Optional[str]:
    raw_sha = (os.environ.get("HUD_PASSWORD_SHA256") or "").strip().lower()
    if len(raw_sha) == 64:
        return raw_sha
    plain = os.environ.get("HUD_PASSWORD") or ""
    if plain:
        return hashlib.sha256(plain.encode("utf-8")).hexdigest()
    return None


def _session_secret() -> Optional[bytes]:
    explicit = (os.environ.get("HUD_SESSION_SECRET") or "").strip()
    if explicit:
        return hashlib.sha256(explicit.encode("utf-8")).digest()
    pwd_hash = _expected_password_digest()
    gh_tok = (os.environ.get("HUD_GITHUB_TOKEN") or "").strip()
    if not pwd_hash:
        return None
    return hashlib.sha256(f"vice-hud:{pwd_hash}:{gh_tok}".encode("utf-8")).digest()


def cloud_config_status() -> Tuple[bool, str]:
    """Return (configured, missing_reason)."""
    missing = []
    if not (os.environ.get("HUD_GITHUB_TOKEN") or "").strip():
        missing.append("HUD_GITHUB_TOKEN")
    if not (os.environ.get("HUD_MYLIFE_REPO") or "").strip():
        missing.append("HUD_MYLIFE_REPO (如 owner/my-life)")
    if _expected_password_digest() is None:
        missing.append("HUD_PASSWORD (或 HUD_PASSWORD_SHA256)")
    if missing:
        return False, "云端环境变量未配置：" + "、".join(missing)
    return True, ""


def verify_password(candidate: str, client_key: str = "default") -> Tuple[bool, Optional[str]]:
    """Verify passphrase in constant time with basic failure throttling."""
    now = time.time()
    with _FAIL_LOCK:
        fails, until = _FAIL_STATE.get(client_key, (0, 0.0))
        if until > now:
            wait = int(until - now) + 1
            return False, f"尝试次数过多，请 {wait} 秒后再试"

    expected = _expected_password_digest()
    if not expected:
        return False, "服务端未配置访问密码"

    cand_digest = hashlib.sha256((candidate or "").encode("utf-8")).hexdigest()
    if hmac.compare_digest(cand_digest, expected):
        with _FAIL_LOCK:
            _FAIL_STATE.pop(client_key, None)
        return True, None

    # Small constant penalty + escalating lockout
    time.sleep(0.35)
    with _FAIL_LOCK:
        fails, _ = _FAIL_STATE.get(client_key, (0, 0.0))
        fails += 1
        until = now + LOCKOUT_SECONDS if fails >= MAX_FAILS else 0.0
        _FAIL_STATE[client_key] = (fails, until)
        left = max(0, MAX_FAILS - fails)
    if left == 0:
        return False, f"密码错误次数过多，已锁定 {LOCKOUT_SECONDS // 60} 分钟"
    return False, f"口令不正确（还可尝试 {left} 次）"


def mint_session_cookie(remember: bool = True, secure: bool = True) -> str:
    secret = _session_secret()
    if not secret:
        raise RuntimeError("未配置会话密钥")
    ttl = SESSION_TTL_REMEMBER if remember else SESSION_TTL_SHORT
    exp = int(time.time()) + ttl
    payload = f"v1.{exp}"
    sig = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    token = f"{payload}.{sig}"
    parts = [
        f"{COOKIE_NAME}={token}",
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
    ]
    if secure:
        parts.append("Secure")
    if remember:
        parts.append(f"Max-Age={ttl}")
    return "; ".join(parts)


def clear_session_cookie(secure: bool = True) -> str:
    parts = [
        f"{COOKIE_NAME}=",
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
        "Max-Age=0",
    ]
    if secure:
        parts.append("Secure")
    return "; ".join(parts)


def is_authenticated(cookie_header: Optional[str]) -> bool:
    if not cookie_header:
        return False
    secret = _session_secret()
    if not secret:
        return False
    jar = SimpleCookie()
    try:
        jar.load(cookie_header)
    except Exception:
        return False
    morsel = jar.get(COOKIE_NAME)
    if not morsel or not morsel.value:
        return False
    parts = morsel.value.split(".")
    if len(parts) != 3 or parts[0] != "v1":
        return False
    try:
        exp = int(parts[1])
    except ValueError:
        return False
    if exp < int(time.time()):
        return False
    payload = f"{parts[0]}.{parts[1]}"
    expected_sig = hmac.new(secret, payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(parts[2], expected_sig)
