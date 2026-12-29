#!/usr/bin/env python3
"""Cross-platform VICE LIFE HUD local server launcher (macOS / Windows / Linux).

Usage:
  python3 tools/start_hud.py                  # Auto-build if needed & run in foreground
  python3 tools/start_hud.py --background     # Start detached daemon & open browser
  python3 tools/start_hud.py --rebuild --restart --background --no-open
  python  tools/start_hud.py --port 8765      # Windows / Linux / macOS
"""
from __future__ import annotations

import argparse
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path
from typing import List, Set

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "hud" / "web"
RUNTIME_DIR = ROOT / "hud" / ".runtime"


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def _find_npm() -> str:
    candidates = ["npm.cmd", "npm.exe", "npm"] if os.name == "nt" else ["npm"]
    for name in candidates:
        found = shutil.which(name)
        if found:
            return found
    raise RuntimeError(
        "未检测到 npm / Node.js，请先安装 Node.js 18+ (https://nodejs.org) 后重试。"
    )


def _needs_frontend_build(force_rebuild: bool) -> bool:
    dist_index = WEB_DIR / "dist" / "index.html"
    if force_rebuild or not dist_index.is_file():
        return True
    dist_mtime = dist_index.stat().st_mtime
    watch_targets = [
        WEB_DIR / "index.html",
        WEB_DIR / "package.json",
        WEB_DIR / "vite.config.ts",
    ]
    for f in watch_targets:
        if f.is_file() and f.stat().st_mtime > dist_mtime:
            return True
    src_dir = WEB_DIR / "src"
    if src_dir.is_dir():
        for p in src_dir.rglob("*"):
            if p.is_file() and p.stat().st_mtime > dist_mtime:
                return True
    return False


def _build_frontend() -> None:
    npm = _find_npm()
    print("[hud] 正在构建 VICE LIFE HUD 前端...")
    if not (WEB_DIR / "node_modules").is_dir():
        subprocess.run([npm, "install"], cwd=str(WEB_DIR), check=True)
    subprocess.run([npm, "run", "build"], cwd=str(WEB_DIR), check=True)


def _is_port_open(port: int, timeout: float = 0.4) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=timeout):
            return True
    except OSError:
        return False


def _is_hud_healthy(port: int, timeout: float = 1.0) -> bool:
    url = f"http://127.0.0.1:{port}/api/state"
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 500
    except Exception:
        return False


def _pid_file(port: int) -> Path:
    return RUNTIME_DIR / f"server-{port}.pid"


def _find_listening_pids(port: int) -> List[int]:
    pids: Set[int] = set()
    pf = _pid_file(port)
    if pf.is_file():
        try:
            saved = int(pf.read_text(encoding="utf-8").strip())
            if saved > 0 and saved != os.getpid():
                pids.add(saved)
        except Exception:
            pass

    if os.name == "nt":
        try:
            proc = subprocess.run(
                ["netstat", "-ano", "-p", "tcp"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=3.0,
            )
            pattern = re.compile(rf"^\s*TCP\s+(?:127\.0\.0\.1|0\.0\.0\.0|\[::1\]):{port}\s+\S+\s+LISTENING\s+(\d+)\s*$", re.I)
            for line in proc.stdout.splitlines():
                m = pattern.match(line)
                if m:
                    pid = int(m.group(1))
                    if pid > 0 and pid != os.getpid():
                        pids.add(pid)
        except Exception:
            pass
    else:
        if shutil.which("lsof"):
            try:
                proc = subprocess.run(
                    ["lsof", f"-tiTCP:{port}", "-sTCP:LISTEN"],
                    capture_output=True,
                    text=True,
                    timeout=3.0,
                )
                for line in proc.stdout.splitlines():
                    line = line.strip()
                    if line.isdigit():
                        pids.add(int(line))
            except Exception:
                pass
        elif shutil.which("ss"):
            try:
                proc = subprocess.run(
                    ["ss", "-tlnp", f"sport = :{port}"],
                    capture_output=True,
                    text=True,
                    timeout=3.0,
                )
                for m in re.finditer(r"pid=(\d+)", proc.stdout):
                    pids.add(int(m.group(1)))
            except Exception:
                pass
        elif shutil.which("fuser"):
            try:
                proc = subprocess.run(
                    ["fuser", f"{port}/tcp"],
                    capture_output=True,
                    text=True,
                    timeout=3.0,
                )
                for tok in proc.stdout.split():
                    if tok.isdigit():
                        pids.add(int(tok))
            except Exception:
                pass

    pids.discard(os.getpid())
    return sorted(pids)


def _stop_pids(pids: List[int]) -> None:
    for pid in pids:
        try:
            if os.name == "nt":
                subprocess.run(
                    ["taskkill", "/PID", str(pid), "/T", "/F"],
                    capture_output=True,
                    timeout=3.0,
                )
            else:
                os.kill(pid, signal.SIGTERM)
        except Exception:
            pass


def _open_browser(url: str) -> None:
    try:
        webbrowser.open(url)
    except Exception:
        pass


def main() -> int:
    _configure_stdio()
    ap = argparse.ArgumentParser(description="Cross-platform VICE LIFE HUD launcher")
    ap.add_argument("--rebuild", action="store_true", help="Force rebuild frontend before start")
    ap.add_argument("--restart", action="store_true", help="Restart running instance if present")
    ap.add_argument("--background", "-bg", action="store_true", help="Run server detached in background")
    ap.add_argument("--no-open", action="store_true", help="Do not automatically open browser")
    ap.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("HUD_PORT", "8765")),
        help="Listen port (default: 8765 or HUD_PORT)",
    )
    args = ap.parse_args()

    url = f"http://127.0.0.1:{args.port}"
    need_build = _needs_frontend_build(args.rebuild)
    if need_build:
        _build_frontend()

    if _is_port_open(args.port):
        if args.restart or need_build:
            pids = _find_listening_pids(args.port)
            if pids:
                print(f"[hud] 正在平滑重启端口 {args.port} 上的旧实例 ({', '.join(map(str, pids))})...")
                _stop_pids(pids)
                for _ in range(15):
                    if not _is_port_open(args.port, timeout=0.25):
                        break
                    time.sleep(0.2)
        else:
            print(f"[hud] VICE LIFE HUD 已在 {url} 运行中（无需重复启动；加 --restart 可强制重启）。")
            if not args.no_open:
                _open_browser(url)
            return 0

    run_script = str(ROOT / "hud" / "run.py")
    if args.background:
        RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
        log_file = RUNTIME_DIR / "server.log"
        cmd = [sys.executable, run_script, "--port", str(args.port), "--no-open"]
        popen_kwargs: dict = {
            "cwd": str(ROOT),
            "stdin": subprocess.DEVNULL,
        }
        if os.name == "nt":
            flags = (
                getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
                | getattr(subprocess, "DETACHED_PROCESS", 0)
                | getattr(subprocess, "CREATE_NO_WINDOW", 0)
            )
            popen_kwargs["creationflags"] = flags
        else:
            popen_kwargs["start_new_session"] = True
            popen_kwargs["close_fds"] = True

        with open(log_file, "ab", buffering=0) as log:
            popen_kwargs["stdout"] = log
            popen_kwargs["stderr"] = log
            proc = subprocess.Popen(cmd, **popen_kwargs)

        try:
            _pid_file(args.port).write_text(str(proc.pid), encoding="utf-8")
        except Exception:
            pass

        for _ in range(24):
            if _is_hud_healthy(args.port, timeout=0.6):
                print(f"[hud] 已在后台启动 (PID {proc.pid}) → {url}")
                if not args.no_open:
                    _open_browser(url)
                return 0
            if proc.poll() is not None:
                break
            time.sleep(0.25)

        print(f"[hud] 启动超时，请查看日志: {log_file}", file=sys.stderr)
        return 1

    cmd = [sys.executable, run_script, "--port", str(args.port)]
    if args.no_open:
        cmd.append("--no-open")
    if os.name != "nt":
        os.execv(sys.executable, cmd)
    return subprocess.call(cmd, cwd=str(ROOT))


if __name__ == "__main__":
    sys.exit(main())
