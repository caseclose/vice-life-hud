#!/usr/bin/env python3
"""Standalone Cloud HTTP Server for VICE LIFE HUD (Render / Zeabur / Docker / Fly).

Pure Python standard library. Serves the built PWA frontend from hud/web/dist and
routes /api/* through hud.server.cloud_app (Cookie auth + GitHub API direct read/write).
"""
from __future__ import annotations

import json
import mimetypes
import os
import sys
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("HUD_CLOUD_MODE", "1")

from hud.server.cloud_app import handle_cloud_request  # noqa: E402

WEB_DIST = (ROOT / "hud" / "web" / "dist").resolve()


class CloudHudHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        return

    def _security_headers(self) -> None:
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Robots-Tag", "noindex, nofollow")

    def _dispatch_api(self, method: str) -> None:
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)
        length = int(self.headers.get("Content-Length") or 0)
        raw_body = self.rfile.read(length) if length > 0 else b""
        hdrs = {k: v for k, v in self.headers.items()}

        status, payload, extra_headers = handle_cloud_request(method, parsed.path, qs, hdrs, raw_body)
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")

        self.send_response(status)
        self._security_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store, private, max-age=0")
        self.send_header("Content-Length", str(len(data)))
        for k, v in extra_headers:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _serve_static(self, req_path: str) -> None:
        if not WEB_DIST.exists():
            msg = b"VICE LIFE HUD dist not built."
            self.send_response(HTTPStatus.SERVICE_UNAVAILABLE)
            self._security_headers()
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return

        rel = req_path.lstrip("/") or "index.html"
        candidate = (WEB_DIST / rel).resolve()
        if WEB_DIST not in candidate.parents and candidate != WEB_DIST:
            candidate = WEB_DIST / "index.html"
        if not candidate.is_file():
            candidate = WEB_DIST / "index.html"

        ctype, _ = mimetypes.guess_type(str(candidate))
        is_text = (ctype or "").startswith(("text/", "application/javascript", "application/json", "image/svg"))
        content_type = (ctype or "application/octet-stream") + ("; charset=utf-8" if is_text else "")
        data = candidate.read_bytes()

        self.send_response(HTTPStatus.OK)
        self._security_headers()
        self.send_header("Content-Type", content_type)
        if candidate.name == "index.html":
            self.send_header("Cache-Control", "no-cache")
        elif "/assets/" in str(candidate):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "public, max-age=3600")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        path = urllib.parse.urlparse(self.path).path
        if path == "/healthz":
            body = b'{"ok":true}'
            self.send_response(HTTPStatus.OK)
            self._security_headers()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path.startswith("/api/"):
            self._dispatch_api("GET")
            return
        self._serve_static(path)

    def do_POST(self) -> None:
        if urllib.parse.urlparse(self.path).path.startswith("/api/"):
            self._dispatch_api("POST")
        else:
            self.send_error(HTTPStatus.NOT_FOUND)

    def do_PATCH(self) -> None:
        if urllib.parse.urlparse(self.path).path.startswith("/api/"):
            self._dispatch_api("PATCH")
        else:
            self.send_error(HTTPStatus.NOT_FOUND)

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Content-Length", "0")
        self.end_headers()


def main() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer((host, port), CloudHudHandler)
    server.daemon_threads = True
    print(f"[vice-hud-cloud] listening on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
