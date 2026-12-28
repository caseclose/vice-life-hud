"""Vercel Python Serverless Function entrypoint for VICE LIFE HUD (/api/*)."""
from __future__ import annotations

import json
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

# Ensure repo root (containing hud/server/) is importable
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("HUD_CLOUD_MODE", "1")

from hud.server.cloud_app import handle_cloud_request  # noqa: E402


def _resolve_api_path_and_query(raw_path: str, headers) -> tuple[str, dict[str, list[str]]]:
    """Recover original /api/... route across Vercel rewrite parameter & headers."""
    parsed = urllib.parse.urlparse(raw_path)
    qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)

    # 1. Explicit rewrite query parameter ?__route=...
    route_vals = qs.pop("__route", None)
    if route_vals and route_vals[0]:
        sub = route_vals[0].lstrip("/")
        return (f"/api/{sub}" if not sub.startswith("api/") else f"/{sub}"), qs

    # 2. Direct path if Vercel preserved it
    if parsed.path and parsed.path not in ("/api/index", "/api/index.py"):
        return parsed.path, qs

    # 3. Fallback to Vercel forwarding headers
    for hdr in ("x-forwarded-uri", "x-rewrite-url", "x-vercel-original-url"):
        val = headers.get(hdr)
        if val:
            hp = urllib.parse.urlparse(val)
            if hp.path and hp.path not in ("/api/index", "/api/index.py"):
                return hp.path, qs

    return parsed.path, qs


class handler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        return

    def _dispatch(self, method: str) -> None:
        path, qs = _resolve_api_path_and_query(self.path, self.headers)
        length = int(self.headers.get("Content-Length") or 0)
        raw_body = self.rfile.read(length) if length > 0 else b""
        hdrs = {k: v for k, v in self.headers.items()}

        status, payload, extra_headers = handle_cloud_request(method, path, qs, hdrs, raw_body)
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store, private, max-age=0")
        self.send_header("Content-Length", str(len(data)))
        for k, v in extra_headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()
