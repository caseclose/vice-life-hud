#!/usr/bin/env python3
"""Unified Cross-Platform System Tray / Menu Bar launcher for VICE LIFE HUD.

- macOS: Uses the ultra-lightweight native Swift menu bar app (hud/macos/) by default;
         pass --electron to run the cross-platform Electron tray shell instead.
- Windows & Linux: Auto-starts local HUD backend (unless --no-server or cloud --url),
                   installs hud/desktop dependencies on first run, and launches the
                   system tray floating HUD companion.

Usage:
  python3 tools/start_tray.py
  python3 tools/start_tray.py --url https://your-hud.pages.dev
  python3 tools/start_tray.py --foreground
  python3 tools/start_tray.py --electron     # Force Electron tray on macOS
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import List

ROOT = Path(__file__).resolve().parent.parent
DESKTOP_DIR = ROOT / "hud" / "desktop"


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
        "未检测到 npm / Node.js，请先安装 Node.js 18+ (https://nodejs.org) 后再启动托盘伴侣。"
    )


def _find_electron_bin() -> Path | None:
    bin_dir = DESKTOP_DIR / "node_modules" / ".bin"
    names = ["electron.cmd", "electron.exe", "electron"] if os.name == "nt" else ["electron"]
    for name in names:
        cand = bin_dir / name
        if cand.is_file():
            return cand
    return None


def _is_local_url(url: str | None) -> bool:
    if not url:
        return True
    low = url.strip().lower()
    return (
        low.startswith("http://127.0.0.1")
        or low.startswith("http://localhost")
        or low.startswith("http://[::1]")
    )


def main() -> int:
    _configure_stdio()
    ap = argparse.ArgumentParser(description="Launch VICE LIFE HUD System Tray / Menu Bar companion")
    ap.add_argument("--url", default="", help="Override HUD base URL (local or cloud PWA)")
    ap.add_argument("--port", type=int, default=int(os.environ.get("HUD_PORT", "8765")), help="Local HUD port")
    ap.add_argument("--no-server", action="store_true", help="Do not auto-start local Python HUD server")
    ap.add_argument("--foreground", action="store_true", help="Keep tray app attached to terminal")
    ap.add_argument("--electron", action="store_true", help="Use Electron tray even on macOS")
    ap.add_argument("--install", action="store_true", help="On macOS, install native app to /Applications")
    ap.add_argument("--rebuild", action="store_true", help="Rebuild native macOS app or reinstall desktop deps")
    args = ap.parse_args()

    # On macOS, prefer the ultra-light native Swift Menu Bar app unless --electron is passed
    if sys.platform == "darwin" and not args.electron:
        sh_script = ROOT / "tools" / "start_menubar.sh"
        if sh_script.is_file():
            cmd = ["bash", str(sh_script)]
            if args.install:
                cmd.append("--install")
            if args.rebuild:
                cmd.append("--rebuild")
            return subprocess.call(cmd, cwd=str(ROOT))

    # Ensure local HUD server is running when pointing to localhost
    if not args.no_server and _is_local_url(args.url):
        start_hud_cmd = [
            sys.executable,
            str(ROOT / "tools" / "start_hud.py"),
            "--background",
            "--no-open",
            "--port",
            str(args.port),
        ]
        subprocess.run(start_hud_cmd, cwd=str(ROOT), check=False)

    npm = _find_npm()
    electron_bin = _find_electron_bin()
    if args.rebuild or electron_bin is None:
        print("[tray] 正在安装 VICE LIFE HUD 跨平台托盘伴侣依赖 (Electron)...")
        subprocess.run([npm, "install"], cwd=str(DESKTOP_DIR), check=True)
        electron_bin = _find_electron_bin()

    if electron_bin is None:
        print("[tray] 未找到 Electron 可执行文件，请检查 hud/desktop/node_modules。", file=sys.stderr)
        return 1

    env = os.environ.copy()
    env["HUD_REPO_ROOT"] = str(ROOT)
    if args.url:
        env["VICE_HUD_URL"] = args.url.strip()
    elif args.port != 8765:
        env.setdefault("VICE_HUD_URL", f"http://127.0.0.1:{args.port}")

    cmd: List[str] = [str(electron_bin), str(DESKTOP_DIR)]
    if args.url:
        cmd.append(f"--url={args.url.strip()}")

    if args.foreground:
        print(f"[tray] 正在前台启动 VICE LIFE HUD 系统托盘看板 ({sys.platform})...")
        return subprocess.call(cmd, cwd=str(DESKTOP_DIR), env=env)

    popen_kwargs: dict = {
        "cwd": str(DESKTOP_DIR),
        "env": env,
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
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

    proc = subprocess.Popen(cmd, **popen_kwargs)
    print(f"[tray] VICE LIFE HUD 系统托盘看板已启动 (PID {proc.pid}) — 请查看任务栏/系统托盘 V 图标。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
