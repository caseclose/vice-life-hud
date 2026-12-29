<div align="center">

# VICE LIFE HUD

**本地优先、Git 驱动、AI 原生协作的实时人生控制台与个人操作系统模板**

[![官方主页](https://img.shields.io/badge/Website-caseclose.github.io%2Fvice--life--hud-00f0ff.svg)](https://caseclose.github.io/vice-life-hud/?lang=zh)
[![在线交互沙盒](https://img.shields.io/badge/Live%20Demo-%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9%E5%AE%8C%E6%95%B4%20HUD-ff2e93.svg)](https://caseclose.github.io/vice-life-hud/demo/?lang=zh)
[![全平台支持](https://img.shields.io/badge/OS-macOS%20%7C%20Windows%20%7C%20Linux-38bdf8.svg)](#1-分钟本地极速体验)
[![三语支持](https://img.shields.io/badge/i18n-EN%20%7C%20%E4%B8%AD%E6%96%87%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E-10b981.svg)](#核心特性)
[![License: MIT](https://img.shields.io/badge/License-MIT-2ef2a4.svg)](./LICENSE)
[![Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages%20%7C%20Vercel%20%7C%20Docker-f59e0b.svg)](#云端私有-pwa-部署)
[![VICE FM](https://img.shields.io/badge/VICE%20FM-98%20Live%20Stations%20%2B%20Ambient-a855f7.svg)](#核心特性)

[English](./README.md) | **简体中文** | [日本語](./README.ja.md)

[🌐 **项目主页 (中文)**](https://caseclose.github.io/vice-life-hud/?lang=zh) · [▶ **进入在线可交互 HUD 沙盒**](https://caseclose.github.io/vice-life-hud/demo/?lang=zh)

</div>

> **脱敏与隐私声明**：本仓库内置的所有角色（`Alex` / `@alex`）、日记、决策、事件流与 `sample-finance/` 财务快照均为 **100% 虚构示例数据**，仅供开箱体验与二次定制。**在你写入任何真实个人记录前，请务必先新建或克隆到自己的 Private（私有）仓库。**

<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/?lang=zh">
    <img src="./docs/screenshots/zh/desktop-vice-dark.png" alt="VICE LIFE HUD - Vice 霓虹深色主题（中文）" width="100%" />
  </a>
</p>

<details>
<summary><b>查看更多界面预览：书房浅色主题 / 财务护城河看板 / 360px 移动端 VICE FM / 桌面状态栏</b></summary>

#### 书房（Warm Study · 浅色护眼）
<p align="center">
  <img src="./docs/screenshots/zh/desktop-study-light.png" alt="VICE LIFE HUD - 书房浅色主题（中文）" width="100%" />
</p>

#### Finance Pulse · 财务护城河与自由缓冲模拟器
<p align="center">
  <img src="./docs/screenshots/zh/desktop-finance.png" alt="VICE LIFE HUD - 财务护城河看板（中文）" width="100%" />
</p>

#### 360px 移动端 PWA · VICE FM 98 台全球伴随电台
<p align="center">
  <img src="./docs/screenshots/zh/mobile-vice-fm.png" alt="VICE LIFE HUD - 360px 移动端 VICE FM（中文）" width="360" />
</p>

#### 全平台桌面状态栏 / 系统托盘看板（macOS · Windows · Linux）
<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/?surface=menubar&lang=zh">
    <img src="./docs/screenshots/zh/menubar-vice-dark.png" alt="VICE LIFE HUD - 全平台桌面状态栏/托盘看板（中文）" width="384" />
  </a>
</p>

</details>

---

## 为什么做 VICE LIFE HUD？

市面上大多数个人管理系统要么锁死在专有云数据库里，要么把“打卡”做成令人焦虑的绩效考核。**VICE LIFE HUD** 反其道而行：

1. **纯文本 Git 作为唯一真相源（Zero Database）**：日记是 Markdown，行为流水是只追加的 JSONL，财务明细是只追加的 CSV。你可以用任何编辑器或 AI Coding Agent（Cursor / Claude Code / Codex 等）直接读写，永久带得走。
2. **反焦虑的游戏化设计（Anti-Burnout Gamification）**：
   - **缺记录绝不扣分**，只奖励真实发生过的正向行动；
   - 引入 **Overload Wanted（过载警星）** 监测连续熬夜、高压信号与缺乏纯体验，提醒你先恢复精力而不是硬卷；
   - 每一条属性分数都可以点击展开 **透明计算公式 + 原始证据路径**。
3. **本地实时 + 云端私有 PWA 双模式**：
   - 本地由**零依赖 Python 标准库（HTTP + SSE）**实时监听文件变动（毫秒推送，无需 `pip install`）；
   - 云端由 Cloudflare Pages Functions（或 Vercel / Docker）通过 **口令 + HttpOnly Cookie + Fine-Grained GitHub Token** 直接读写你的私有仓库，支持并发 CAS 防覆盖与手机端离线壳安装。
4. **财务双仓物理隔离**：人生记录与敏感财务明细可拆分为两个独立私有仓库，主仓绝不存放银行卡号、完整凭证或明文流水。

---

## 核心特性

- **原生三语支持（`中文 / English / 日本語`）**：GitHub README 与项目主页默认展示英文；Web HUD、云端登录门、macOS / Windows / Linux 桌面托盘与离线静态看板**默认自动跟随系统语言**，同时支持在各界面一键手动切换并持久化同步。
- **六维角色属性（Six-Axis Attributes）**：`PHYSIQUE`（体格精力）、`CRAFT`（专业硬实力）、`COMMS`（表达协作）、`DISCIPLINE`（纪律自控）、`BONDS`（关系与体验）、`RUNWAY`（财务护城河），XP 规则全部在 `metrics/config.json` 中自定义。
- **Daily Vitals + 一键涨条**：今日喝水（一键 `+1杯 / +250ml`）、起立（一键 `+1次`）、步数、下午茶、睡眠、运动、体重、24h 冷静消费刹车、纯体验、表达实战、关系互动，并支持穿戴设备 JSON/CSV 导入。
- **Finance Pulse 财务护城河**：自动对接独立财务仓（本地演示默认指向 `sample-finance/`），计算总资产、防守流动性、**自由缓冲月数（Runway Simulator 滑块试算）**、月度娱乐硬顶血条、24h 冷静省钱统计、投资纪律核验，并内置 **一键隐私模糊（Boss Mode）**。
- **VICE FM 全局伴随电台**：
  - 精选 **98 个实测高清直连 FM 直播流**（🇺🇸 北美 40 台 + 🇪🇺 欧洲 30 台 + 🌏 亚太 14 台 + 🌴 Vice 14 台），带码率徽章、三语关键词秒搜与随机切台；
  - 内置 **4 路纯 Web Audio API 离线氛围白噪音** + **独立雨声叠底**；
  - 支持网易云 / QQ 音乐 / Spotify / Apple Music 歌单直达与本地音频文件播放 + 专注倒计时。
- **6 套视觉主题引擎 + 跟随系统**：`Vice 霓虹` / `Tactical HUD` / `温润书房` × `跟随系统 / 浅色 / 深色` 一键切换，完整适配 360px 窄屏移动端 PWA。
- **全平台桌面状态栏 / 系统托盘看板（macOS · Windows · Linux）**：
  - **macOS**：纯原生 Swift（`hud/macos/`，仅 ~180 KB，零 Electron 负担）常驻顶部菜单栏；
  - **Windows 10/11 & Linux（X11 / Wayland）**：跨平台系统托盘伴侣（`hud/desktop/`），自带动态高分雕塑 XP 进度环图标、智能贴边浮层（`?surface=menubar`）、原生三语托盘菜单、一键喝水/起立/下午茶/记步数、后台 VICE FM、本地或云端 PWA 地址切换、开机自启（Windows 注册表 / Linux XDG autostart），并内置 GitHub Actions 一键构建 `.exe` / `.AppImage` / `.deb` 安装包。（[在线预览状态栏浮层](https://caseclose.github.io/vice-life-hud/demo/?surface=menubar&lang=zh)）
- **真实新鲜度遥测条**：顶部实时展示双仓最近一次真实内容更新时间与前端构建时间。
- **AI Agent 原生协作规范**：内置 `AGENTS.md`、决策回填检查（`tools/check_backfill.py`）、AI 建议台账核验（`tools/check_advice.py`）与静态离线看板兜底（`tools/build_dashboard.py`）。

---

## 1 分钟本地极速体验

> 完整支持 **macOS、Windows 10/11 与 Linux**。环境要求：Python 3.9+、Node.js 18+（无需 `pip install`）。

```bash
git clone https://github.com/caseclose/vice-life-hud.git
cd vice-life-hud

# macOS / Linux — 首次运行自动构建前端并启动 http://127.0.0.1:8765
./tools/start_hud.sh

# Windows (PowerShell) — 或任意系统通用 Python 启动器
.\tools\start_hud.ps1
# （macOS / Linux / Windows 全平台通用：python3 tools/start_hud.py）
```

打开 `http://127.0.0.1:8765`，即可直接体验包含虚构角色 `Alex`、全套模拟财务数据（`./sample-finance`）和 98 台 VICE FM 电台的完整看板。

### 桌面状态栏 / 系统托盘伴侣与常用脚本

```bash
# 一键启动桌面常驻托盘看板（macOS 自动使用轻量原生 Swift；Windows / Linux 自动启动跨平台托盘伴侣）
./tools/start_tray.sh                      # macOS & Linux
.\tools\start_tray.ps1                     # Windows PowerShell
python3 tools/start_tray.py --url https://your-hud.pages.dev  # 直连云端私有 PWA 实时同步

./tools/start_menubar.sh --install         # macOS：编译并安装到 /Applications/VICE LIFE HUD.app
python3 tools/start_hud.py --background    # 全平台后台常驻运行
python3 tools/start_hud.py --rebuild --restart  # 全平台重新构建前端并平滑重启

python3 tools/check_advice.py              # 检查 AI 建议台账是否有超期未复盘项
python3 tools/check_backfill.py            # 检查 decisions/ 决策是否到了回填月份
python3 tools/build_dashboard.py           # 生成单文件离线静态兜底页 dashboard/index.html
```

> **打包桌面安装包**：在 `hud/desktop` 下执行 `npm install && npm run build:win`（Windows NSIS 安装器 + Portable 便携版 `.exe`）或 `npm run build:linux`（Linux `.AppImage` + `.deb`），也可直接在 GitHub Actions 运行内置的 `Build Desktop Tray Companions` 工作流一次打出三端成品。

---

## 定制成你自己的私有 Life OS

**强烈建议不要直接公开推送你的真实生活数据！** 推荐按以下 3 步切到私有仓库：

1. 在 GitHub 上新建一个 **Private** 仓库（例如 `<your-handle>/my-life`），将本仓库推送过去。
2. 编辑 `metrics/config.json`：替换 `profile`（姓名、座右铭）、调整 `missions` 主线任务与 `xp_rules`，并清空/替换 `journal/`、`decisions/`、`thoughts/`、`metrics/events-2026.jsonl` 中的示例文件。
3. **（强烈推荐）拆分独立私有财务仓**：
   - 新建第二个 **Private** 仓库 `<your-handle>/personal-finance`，将 `sample-finance/` 目录结构拷贝过去并填入你的真实 CSV 快照；
   - 在 `metrics/config.json` 中将 `personal_finance_path` 改为 `"../personal-finance"`（或通过环境变量 `HUD_FINANCE_DIR=/path/to/personal-finance` 指定），删除主仓中的 `sample-finance/`。

---

## 云端私有 PWA 部署

云端模式下，前端与接口通过 **口令 + 签名 HttpOnly Cookie** 保护，后端仅在鉴权通过后使用你配置的 Fine-Grained GitHub Token 读写你的私有仓库。仓库本身**绝不存放任何密钥或明文财务数据**。

### 方案 A：Cloudflare Pages（推荐 · 零冷启动全球边缘）

1. 在 Cloudflare Dashboard 创建 Pages 项目并连接你的私有仓库：
   - **Build command**: `cd hud/web && npm ci && npm run build`
   - **Build output directory**: `hud/web/dist`
   - Cloudflare 会自动识别根目录 `functions/api/[[path]].ts`。
2. 在 **Settings → Environment variables** 配置加密变量（参考 `.env.example`）：

| 变量名 | 必填 | 说明 |
| :--- | :---: | :--- |
| `HUD_GITHUB_TOKEN` | 是 | GitHub Fine-Grained PAT（仅授权你的私有主仓 & 可选财务仓的 `Contents: Read & Write`） |
| `HUD_MYLIFE_REPO` | 是 | 你的私有主仓，格式 `owner/my-life` |
| `HUD_FINANCE_REPO` | 否 | 可选独立私有财务仓，格式 `owner/personal-finance`（留空则单仓纯生活模式运行） |
| `HUD_PASSWORD` | 是 | 登录口令（建议 `openssl rand -base64 24`；也可改用 `HUD_PASSWORD_SHA256` 存哈希） |
| `HUD_SESSION_SECRET` | 推荐 | Cookie HMAC-SHA256 签名密钥（建议 `openssl rand -hex 32`） |
| `HUD_BRANCH` | 否 | 目标分支，默认 `main` |
| `HUD_TZ_OFFSET_HOURS` | 否 | 时区偏移小时数，默认 `8`（UTC+8） |

### 方案 B：Vercel / Render / Docker

- **Vercel**：根目录已内置 `vercel.json` + `api/index.py`（纯标准库 Python Serverless），连接仓库后配置上述相同环境变量即可。
- **Render / Docker**：根目录已内置 `render.yaml` 与 `Dockerfile`，支持一键容器部署：
  ```bash
  docker build -t vice-life-hud .
  docker run -p 8080:8080 --env-file .env vice-life-hud
  ```

---

## 双仓隐私与本地优先架构

```text
vice-life-hud/                  # 你的私有主仓（或开源模板）
├── AGENTS.md                   # AI Coding Agent 协作协议（追加优先、事实分层、不编造）
├── site/                       # GitHub Pages 官方三语主页源码（默认英文，支持中文/日文）
├── metrics/
│   ├── config.json             # 角色档案、任务节点、XP 规则、预算红线与财务仓路径
│   └── events-2026.jsonl       # 结构化行为事件流（只追加、幂等日汇总 ID）
├── journal/YYYY/               # 每日复盘 Markdown
├── decisions/                  # 重大决策记录 + 回填日期（tools/check_backfill.py 自动提醒）
├── thoughts/                   # 长期思考 + AI建议台账.md（tools/check_advice.py 自动审计）
├── growth/ & values/ & work/   # 里程碑、个人原则与工作笔记
├── sample-finance/             # 开源演示用虚构 CSV（个人使用请迁移到独立 Private 财务仓）
├── hud/
│   ├── server/                 # Python 零依赖本地实时服务（ThreadingHTTPServer + SSE 文件监听）
│   ├── web/                    # React 18 + TypeScript + Vite + Recharts PWA（支持中/EN/日与沙盒）
│   ├── macos/                  # macOS 原生 Swift 状态栏常驻应用（三语）
│   └── desktop/                # Windows / Linux 跨平台系统托盘伴侣（三语）
├── functions/                  # Cloudflare Pages Functions (TypeScript 边缘双仓引擎)
├── api/                        # Vercel Serverless 入口
└── tools/                      # 全平台启动器 / 演示导出 / 离线构建 / 台账审计脚本
```

---

## 作者与协议

由 [**@caseclose**](https://github.com/caseclose) 设计与维护 · 基于 [MIT License](./LICENSE) 开源。

如果这个项目对你有启发，欢迎在 [GitHub](https://github.com/caseclose/vice-life-hud) 点个 **★ Star** 支持！欢迎 Fork、魔改并打造属于你自己的私有 Life OS。
