#!/usr/bin/env python3
"""启动 VICE LIFE HUD 本地实时服务器。

用法:
  python3 hud/run.py                 # 默认 127.0.0.1:8765 并打开浏览器
  python3 hud/run.py --port 8765 --no-open
"""
import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hud.server.app import run_server


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    ap = argparse.ArgumentParser(description="VICE LIFE HUD 实时人生控制台")
    ap.add_argument("--port", type=int, default=8765, help="监听端口（默认 8765）")
    ap.add_argument("--no-open", action="store_true", help="启动后不自动打开浏览器")
    args = ap.parse_args()
    run_server(ROOT, port=args.port, open_browser=not args.no_open)


if __name__ == "__main__":
    main()
