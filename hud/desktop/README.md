# VICE LIFE HUD · Cross-Platform System Tray Companion (Windows / Linux / macOS)

A lightweight system tray companion wrapping `/?surface=menubar` for **Windows 10/11**, **Linux (X11 & Wayland)**, and **macOS** (while macOS continues to ship an ultra-light ~200 KB zero-dependency native Swift app in `hud/macos/`).

## Features
- **Live Sculpted V-Ring Tray Icon**: HiDPI circular XP progress arc + geometric `V` crest, automatically adapting to light/dark taskbars and glowing with a live green dot when VICE FM is playing.
- **Taskbar-Aware Floating Popover**: Anchors smoothly above the Windows taskbar or below the Linux/macOS top bar with dynamic height resizing and auto-hide on focus loss.
- **Local & Cloud Sync**: Connects to your local dual-repo server (`http://127.0.0.1:8765`, with automatic background start via `tools/start_hud.py`) OR any private Cloud PWA URL (Cloudflare Pages / Vercel) with persistent cookies.
- **Launch at Login**: Native startup registration on Windows & macOS, plus standard XDG `~/.config/autostart/vice-life-hud.desktop` on Linux.

## Quick Run
```bash
# Recommended unified launcher (Windows / Linux / macOS)
python3 tools/start_tray.py

# Windows PowerShell
.\tools\start_tray.ps1

# Linux / macOS shell
./tools/start_tray.sh
```

## Build Installers
```bash
cd hud/desktop
npm install
npm run build:win     # Windows NSIS installer + Portable .exe
npm run build:linux   # Linux AppImage + .deb
```
