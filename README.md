<div align="center">

# VICE LIFE HUD

**A Local-First, Git-Backed, AI-Native Real-Time Life Console & Personal OS Template**

[![Live Website](https://img.shields.io/badge/Website-caseclose.github.io%2Fvice--life--hud-00f0ff.svg)](https://caseclose.github.io/vice-life-hud/)
[![Interactive Sandbox](https://img.shields.io/badge/Live%20Demo-Try%20Interactive%20HUD-ff2e93.svg)](https://caseclose.github.io/vice-life-hud/demo/)
[![Platforms](https://img.shields.io/badge/OS-macOS%20%7C%20Windows%20%7C%20Linux-38bdf8.svg)](#1-minute-local-quick-start)
[![Languages](https://img.shields.io/badge/i18n-EN%20%7C%20%E4%B8%AD%E6%96%87%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E-10b981.svg)](#key-features)
[![License: MIT](https://img.shields.io/badge/License-MIT-2ef2a4.svg)](./LICENSE)
[![Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages%20%7C%20Vercel%20%7C%20Docker-f59e0b.svg)](#cloud-private-pwa-deployment)
[![VICE FM](https://img.shields.io/badge/VICE%20FM-98%20Live%20Stations%20%2B%20Ambient-a855f7.svg)](#key-features)

**English** | [简体中文](./README.zh-CN.md) | [日本語](./README.ja.md)

[🌐 **Project Homepage**](https://caseclose.github.io/vice-life-hud/) · [▶ **Try Live Interactive Sandbox**](https://caseclose.github.io/vice-life-hud/demo/)

</div>

> **Privacy & Synthetic Data Notice**: All profiles (`Alex` / `@alex`), journal entries, decisions, behavioral events, and `sample-finance/` CSV snapshots included in this repository are **100% synthetic fictional demo data**. **Before recording any real personal or financial data, fork or clone into your own Private GitHub repository.**

<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/">
    <img src="./docs/screenshots/en/desktop-vice-dark.png" alt="VICE LIFE HUD - Vice Neon Dark Theme (English)" width="100%" />
  </a>
</p>

<details>
<summary><b>More Previews: Warm Study Light Theme / Finance Pulse / 360px Mobile VICE FM / Desktop Tray</b></summary>

#### Warm Study (Light Mode)
<p align="center">
  <img src="./docs/screenshots/en/desktop-study-light.png" alt="VICE LIFE HUD - Warm Study Light Theme (English)" width="100%" />
</p>

#### Finance Pulse & Runway Simulator
<p align="center">
  <img src="./docs/screenshots/en/desktop-finance.png" alt="VICE LIFE HUD - Finance Pulse (English)" width="100%" />
</p>

#### 360px Mobile PWA · VICE FM (98 Live Global Stations)
<p align="center">
  <img src="./docs/screenshots/en/mobile-vice-fm.png" alt="VICE LIFE HUD - Mobile VICE FM 360px (English)" width="360" />
</p>

#### Desktop System Tray & Menu Bar Companion (macOS · Windows · Linux)
<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/?surface=menubar">
    <img src="./docs/screenshots/en/menubar-vice-dark.png" alt="VICE LIFE HUD - Desktop Tray / Menu Bar Companion (English)" width="384" />
  </a>
</p>

</details>

---

## Philosophy

Most personal dashboards lock your life history inside proprietary SaaS databases or turn habit tracking into guilt-inducing streak anxiety. **VICE LIFE HUD** takes a different approach:

1. **Plain-Text Git as Single Source of Truth (Zero Database)**: Journals are Markdown, actions are append-only JSONL, and financial snapshots are append-only CSV. Edit with any text editor, sync via Git, and collaborate directly with AI coding agents (Cursor, Claude Code, Codex, etc.).
2. **Anti-Burnout Gamification**:
   - **Missing logs never penalize you** — only real actions earn XP;
   - **Overload Wanted Stars** detect consecutive sleep debt, stress signals, and lack of unhurried leisure, nudging you to recover rather than burn out;
   - Every attribute bar opens a **transparent formula & raw file evidence modal**.
3. **Dual Execution Modes (Local Real-Time + Cloud Private PWA)**:
   - Locally: Zero-dependency Python stdlib (`ThreadingHTTPServer` + SSE) watches your repo files and pushes live state updates in milliseconds (no `pip install` needed);
   - In the Cloud: Cloudflare Pages Functions (or Vercel / Docker) authenticates via **Passphrase + HMAC HttpOnly Cookie** and reads/writes your private repos over the GitHub API with optimistic concurrency protection.
4. **Dual-Repo Financial Isolation**: Keep sensitive net-worth snapshots and expense logs in a separate private `personal-finance` repository so your main life repo never holds raw account balances or card details.

---

## Key Features

- **Tri-Lingual UI (`English / 中文 / 日本語`)**: GitHub README & Project Homepage default to **English**; every HUD surface (Web HUD, Cloud Login Gate, macOS/Windows/Linux Tray, Offline Static Dashboard) **automatically follows your OS / browser language** and lets you switch anytime with persistent preference sync.
- **Six-Axis RPG Attributes**: `PHYSIQUE`, `CRAFT`, `COMMS`, `DISCIPLINE`, `BONDS`, and `RUNWAY`, fully configurable in `metrics/config.json`.
- **Daily Vitals & One-Tap Logging**: Hydration (`+1 Cup / +250 ml`), Standing breaks (`+1x`), Steps, Tea Break, Sleep, Workouts, Weight, 24-Hour Impulse Cooling-Off Brakes, Pure Leisure Experiences, Presentations, Social Bonds, plus wearable JSON/CSV import.
- **Finance Pulse (Optional Dual-Repo)**: Connects to your private finance repo (or `./sample-finance` out of the box) to compute Net Worth, Defensive Liquidity, interactive **Freedom Runway Simulator**, Monthly Leisure Hard Cap, Cooling-Off Savings, DCA discipline checks, and one-tap **Privacy / Boss Blur Mode**.
- **VICE FM Companion Radio**:
  - **98 curated HD live FM streams** (🇺🇸 North America 40, 🇪🇺 Europe 30, 🌏 APAC 14, 🌴 Vice 14) with bitrate badges, instant tri-lingual search, and shuffle;
  - **4 offline Web Audio API ambient generators** + independent **Rain Layer**;
  - Quick launchers for NetEase / QQ Music / Spotify / Apple Music playlists, local audio file playback, and a built-in Focus Timer.
- **6 Visual Themes + Auto System Mode**: 3 Palettes (`Vice Neon`, `Tactical HUD`, `Warm Study`) × `Follow System / Light / Dark`, tested down to `360px` mobile viewports with zero horizontal overflow.
- **Cross-Platform Desktop Tray / Menu Bar Companion (`macOS · Windows · Linux`)**:
  - **macOS**: Ultra-lightweight native Swift app (`hud/macos/`, ~180 KB binary, zero Electron runtime) in your top menu bar;
  - **Windows 10/11 & Linux (X11 / Wayland)**: Cross-platform System Tray companion (`hud/desktop/`) with live HiDPI sculpted XP-ring icon, taskbar-aware floating popover (`?surface=menubar`), one-tap Daily Vitals, background VICE FM, native `EN / 中文 / 日本語` menus, local or Cloud PWA URL switching, Launch at Login (Windows registry / Linux XDG autostart), and CI-built `.exe` (NSIS + Portable) / `.AppImage` / `.deb` installers. ([Preview popover online](https://caseclose.github.io/vice-life-hud/demo/?surface=menubar))
- **Real-Time Freshness Bar**: Displays the exact latest content update timestamp across both repos alongside the frontend build time.
- **AI Agent Native Workflow**: Ships with [`AGENTS.md`](./AGENTS.md), decision backfill checker (`tools/check_backfill.py`), AI advice ledger auditor (`tools/check_advice.py`), and an offline single-file HTML fallback builder (`tools/build_dashboard.py`).

---

## 1-Minute Local Quick Start

> Works on **macOS, Windows 10/11, and Linux**. Prerequisites: Python 3.9+, Node.js 18+ (only required for frontend build / Windows & Linux tray companion; zero `pip install` needed).

```bash
git clone https://github.com/caseclose/vice-life-hud.git
cd vice-life-hud

# macOS / Linux — auto-builds frontend on first run and starts http://127.0.0.1:8765
./tools/start_hud.sh

# Windows (PowerShell) — or cross-platform Python launcher on any OS
.\tools\start_hud.ps1
# (equivalent on macOS / Linux / Windows: python3 tools/start_hud.py)
```

Visit `http://127.0.0.1:8765` to explore the full interactive dashboard powered by fictional demo data (`Alex`) and `./sample-finance`.

### Desktop Tray / Menu Bar Companion & Utility CLI

```bash
# Desktop Tray / Menu Bar floating companion (auto-selects native Swift on macOS, Electron tray on Windows/Linux)
./tools/start_tray.sh                      # macOS & Linux
.\tools\start_tray.ps1                     # Windows PowerShell
python3 tools/start_tray.py --url https://your-hud.pages.dev  # Connect directly to your Cloud PWA

./tools/start_menubar.sh --install         # macOS: build & install native /Applications/VICE LIFE HUD.app
python3 tools/start_hud.py --background    # Run local server in background (all OS)
python3 tools/start_hud.py --rebuild --restart  # Rebuild frontend & restart (all OS)

python3 tools/check_advice.py              # Audit open entries in thoughts/AI建议台账.md
python3 tools/check_backfill.py            # Check due decision retrospectives in decisions/
python3 tools/build_dashboard.py           # Build offline static dashboard/index.html
```

> **Packaging Installers**: Run `cd hud/desktop && npm install && npm run build:win` (Windows `.exe` NSIS + Portable) or `npm run build:linux` (Linux `.AppImage` + `.deb`), or trigger the included `.github/workflows/desktop-release.yml` workflow to build all 3 platforms in CI.

---

## Making It Your Private Life OS

1. Create a **Private** GitHub repository (e.g., `<your-handle>/my-life`) and push this template to it.
2. Customize `metrics/config.json` (profile, missions, XP rules, monthly targets) and replace the sample files in `journal/`, `decisions/`, `thoughts/`, and `metrics/events-2026.jsonl`.
3. **(Recommended) Separate Your Finance Repo**:
   - Create a second **Private** repo `<your-handle>/personal-finance` using `sample-finance/` as your schema template;
   - Point `personal_finance_path` in `metrics/config.json` to `"../personal-finance"` (or set `HUD_FINANCE_DIR`), then remove `sample-finance/` from your main repo.

---

## Cloud Private PWA Deployment

No secrets or raw financial data are ever committed. Cloud deployments lock all `/api/*` endpoints behind a passphrase + HMAC-signed HttpOnly session cookie, then proxy reads/writes to your private GitHub repositories.

### Option A: Cloudflare Pages (Recommended · Zero Cold Start)

1. Connect your private repository in Cloudflare Pages:
   - **Build command**: `cd hud/web && npm ci && npm run build`
   - **Build output directory**: `hud/web/dist`
   - Cloudflare automatically deploys `functions/api/[[path]].ts`.
2. Add encrypted environment variables (see `.env.example`):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `HUD_GITHUB_TOKEN` | Yes | GitHub Fine-Grained PAT (`Contents: Read & Write` scoped strictly to your private repos) |
| `HUD_MYLIFE_REPO` | Yes | Private life repository (`owner/my-life`) |
| `HUD_FINANCE_REPO` | No | Optional private finance repository (`owner/personal-finance`); omit for single-repo mode |
| `HUD_PASSWORD` | Yes | Login passphrase (e.g., `openssl rand -base64 24`; or use `HUD_PASSWORD_SHA256`) |
| `HUD_SESSION_SECRET` | Recommended | HMAC-SHA256 session signing secret (e.g., `openssl rand -hex 32`) |
| `HUD_BRANCH` | No | Target branch (default: `main`) |
| `HUD_TZ_OFFSET_HOURS` | No | Timezone offset in hours (default: `8` for UTC+8) |

### Option B: Vercel / Render / Docker

- **Vercel**: Ready out of the box with `vercel.json` + `api/index.py` (zero-dependency Python stdlib serverless). Configure the same environment variables above.
- **Render / Docker**: Ready with `render.yaml` and `Dockerfile`:
  ```bash
  docker build -t vice-life-hud .
  docker run -p 8080:8080 --env-file .env vice-life-hud
  ```

---

## Architecture & Directory Layout

```text
vice-life-hud/
├── AGENTS.md                   # AI Agent collaboration protocol (append-only, fact-grounded)
├── site/                       # Official GitHub Pages landing page (EN default · ZH / JA)
├── metrics/
│   ├── config.json             # Profile, missions, XP rules, guardrails, finance path
│   └── events-2026.jsonl       # Append-only behavioral event stream
├── journal/YYYY/               # Daily Markdown reflections
├── decisions/                  # Decision logs with retrospective backfill dates
├── thoughts/                   # Essays & AI advice tracking ledger
├── growth/ & values/ & work/   # Milestones, principles, and career notes
├── sample-finance/             # Fictional CSV demo data (move to a private repo for real use)
├── hud/
│   ├── server/                 # Zero-dependency Python stdlib local backend (HTTP + SSE)
│   ├── web/                    # React 18 + TypeScript + Vite + Recharts PWA (EN/ZH/JA + Demo)
│   ├── macos/                  # Native Swift macOS Menu Bar app (EN/ZH/JA)
│   └── desktop/                # Cross-platform Windows / Linux System Tray companion (EN/ZH/JA)
├── functions/                  # Cloudflare Pages Functions edge backend (TypeScript)
├── api/                        # Vercel Python serverless entry
└── tools/                      # Cross-platform launchers, demo exporter & audit scripts
```

---

## Author & License

Crafted by [**@caseclose**](https://github.com/caseclose) · Released under the [MIT License](./LICENSE).

If you find this project helpful, consider giving it a **★ Star** on [GitHub](https://github.com/caseclose/vice-life-hud)! Fork it, adapt it, and build your own private Life OS.
