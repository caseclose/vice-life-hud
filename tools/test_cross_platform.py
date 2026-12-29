#!/usr/bin/env python3
"""Cross-platform smoke test suite for VICE LIFE HUD (macOS / Windows / Linux).

Verifies backend state computation, POSIX path normalization, static dashboard
generation, MIME overrides, and live ephemeral HTTP server endpoints.
"""
from __future__ import annotations

import json
import subprocess
import sys
import threading
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hud.server.app import MIME_OVERRIDES, HudRuntime, make_handler
from hud.server.engine import compute_hud_state


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def _assert_no_backslash_paths(obj, where: str = "root") -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("path", "_file") and isinstance(v, str):
                assert "\\" not in v, f"Non-POSIX backslash path at {where}.{k}: {v!r}"
            else:
                _assert_no_backslash_paths(v, f"{where}.{k}")
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            _assert_no_backslash_paths(item, f"{where}[{idx}]")


def main() -> int:
    _configure_stdio()
    print(f"[test] platform={sys.platform} python={sys.version.split()[0]} root={ROOT}")

    # 1. MIME overrides critical for Windows registry safety
    assert MIME_OVERRIDES[".js"] == "application/javascript"
    assert MIME_OVERRIDES[".css"] == "text/css"
    assert MIME_OVERRIDES[".svg"] == "image/svg+xml"
    print("[test] OK MIME_OVERRIDES")

    # 2. Compute full HUD state & ensure all relative doc paths use POSIX '/'
    state = compute_hud_state(ROOT)
    assert isinstance(state.get("profile"), dict)
    assert isinstance(state["profile"].get("level"), int)
    assert isinstance(state.get("attributes"), list) and len(state["attributes"]) >= 4
    assert isinstance(state.get("cores"), dict)
    assert isinstance(state.get("finance"), dict)
    _assert_no_backslash_paths(state.get("docs", {}), "docs")
    print(
        f"[test] OK compute_hud_state (LV.{state['profile']['level']}, "
        f"XP={state['profile']['total_xp']})"
    )

    # 3. Static offline dashboard build
    proc = subprocess.run(
        [sys.executable, str(ROOT / "tools" / "build_dashboard.py")],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=True,
    )
    dash_html = ROOT / "dashboard" / "index.html"
    assert dash_html.is_file() and dash_html.stat().st_size > 10_000
    print(f"[test] OK build_dashboard.py ({dash_html.stat().st_size} bytes)")

    # 4. Ephemeral live HTTP server check
    web_dist = ROOT / "hud" / "web" / "dist"
    runtime = HudRuntime(ROOT, web_dist)
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(runtime))
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        for endpoint in ("/api/auth/session", "/api/state", "/api/git/status"):
            url = f"http://127.0.0.1:{port}{endpoint}"
            with urllib.request.urlopen(url, timeout=5) as resp:
                assert resp.status == 200, f"{endpoint} returned {resp.status}"
                payload = json.loads(resp.read().decode("utf-8"))
                assert isinstance(payload, dict)
        print(f"[test] OK live HTTP endpoints on 127.0.0.1:{port}")
    finally:
        runtime.stop()
        server.shutdown()
        server.server_close()

    print("[test] ALL CROSS-PLATFORM CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
