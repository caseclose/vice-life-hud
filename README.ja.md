<div align="center">

# VICE LIFE HUD

**ローカル優先・Git管理・AIエージェント原生協働のリアルタイム人生コンソール & パーソナルOSテンプレート**

[![公式サイト](https://img.shields.io/badge/Website-caseclose.github.io%2Fvice--life--hud-00f0ff.svg)](https://caseclose.github.io/vice-life-hud/?lang=ja)
[![ライブサンドボックス](https://img.shields.io/badge/Live%20Demo-%E3%83%A9%E3%82%A4%E3%83%96%E3%83%87%E3%83%A2%E3%82%92%E4%BD%93%E9%A8%93-ff2e93.svg)](https://caseclose.github.io/vice-life-hud/demo/?lang=ja)
[![対応OS](https://img.shields.io/badge/OS-macOS%20%7C%20Windows%20%7C%20Linux-38bdf8.svg)](#1分でローカル起動)
[![3言語対応](https://img.shields.io/badge/i18n-EN%20%7C%20%E4%B8%AD%E6%96%87%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E-10b981.svg)](#主な特徴)
[![License: MIT](https://img.shields.io/badge/License-MIT-2ef2a4.svg)](./LICENSE)
[![Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages%20%7C%20Vercel%20%7C%20Docker-f59e0b.svg)](#クラウドプライベート-pwa-配備)
[![VICE FM](https://img.shields.io/badge/VICE%20FM-98%20Live%20Stations%20%2B%20Ambient-a855f7.svg)](#主な特徴)

[English](./README.md) | [简体中文](./README.zh-CN.md) | **日本語**

[🌐 **プロジェクトホームページ（日本語）**](https://caseclose.github.io/vice-life-hud/?lang=ja) · [▶ **オンライン対話サンドボックスを開く**](https://caseclose.github.io/vice-life-hud/demo/?lang=ja)

</div>

> **プライバシーと架空データに関する注意**：本リポジトリに含まれるプロフィール（`Alex` / `@alex`）、日記、意思決定ログ、行動イベント、および `sample-finance/` の CSV スナップショットは **100% 架空のデモデータ**です。**ご自身の実際の記録や資産データを書き込む前に、必ず専用の Private（非公開）リポジトリを作成してください。**

<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/?lang=ja">
    <img src="./docs/screenshots/ja/desktop-vice-dark.png" alt="VICE LIFE HUD - Vice ネオン・ダーク（日本語）" width="100%" />
  </a>
</p>

<details>
<summary><b>その他のプレビュー：書斎ライトテーマ / 資産パルス / 360px モバイル VICE FM / デスクトップトレイ</b></summary>

#### 書斎（Warm Study · ライトモード）
<p align="center">
  <img src="./docs/screenshots/ja/desktop-study-light.png" alt="VICE LIFE HUD - 書斎ライトテーマ（日本語）" width="100%" />
</p>

#### Finance Pulse · 資産モート & フリーダム・ランウェイ試算
<p align="center">
  <img src="./docs/screenshots/ja/desktop-finance.png" alt="VICE LIFE HUD - 資産パルス（日本語）" width="100%" />
</p>

#### 360px モバイル PWA · VICE FM（世界98局のライブ FM）
<p align="center">
  <img src="./docs/screenshots/ja/mobile-vice-fm.png" alt="VICE LIFE HUD - モバイル VICE FM 360px（日本語）" width="360" />
</p>

#### 全プラットフォーム対応デスクトップトレイ / メニューバー（macOS・Windows・Linux）
<p align="center">
  <a href="https://caseclose.github.io/vice-life-hud/demo/?surface=menubar&lang=ja">
    <img src="./docs/screenshots/ja/menubar-vice-dark.png" alt="VICE LIFE HUD - デスクトップトレイ / メニューバー（日本語）" width="384" />
  </a>
</p>

</details>

---

## 設計思想

従来のライフログアプリはデータを SaaS の独自 DB に閉じ込めたり、連続記録の維持で燃え尽きを生みがちです。**VICE LIFE HUD** はまったく異なるアプローチを採ります：

1. **プレーンテキスト Git が唯一の真実（データベース不要）**：日記は Markdown、行動イベントは追記専用 JSONL、資産スナップショットは追記専用 CSV。どんなエディタでも閲覧・編集でき、Cursor / Claude Code / Codex などの AI コーディングエージェントともそのまま協働できます。
2. **燃え尽き防止のゲーミフィケーション（Anti-Burnout Gamification）**：
   - **未記録でも減点なし** — 実際に行ったポジティブな行動だけを加点；
   - **過負荷ウォンテッド星（Overload Wanted Stars）** が睡眠不足やストレス信号、純粋な余暇の欠如を検知し、無理せず回復を促します；
   - すべての属性バーから**透明な計算式と元ファイル根拠**をワンクリックで確認可能。
3. **ローカル即応 + クラウド専用 PWA のデュアル構成**：
   - ローカル：依存ゼロの Python 標準ライブラリ（HTTP + SSE）がリポジトリを監視し、ファイル更新をミリ秒で全タブへプッシュ（`pip install` 不要）；
   - クラウド：Cloudflare Pages Functions（または Vercel / Docker）が **パスフレーズ + HMAC HttpOnly Cookie** で保護し、Fine-Grained GitHub Token 経由でプライベートリポを楽観的ロック付きで安全に読み書き。
4. **2リポジトリ構成による資産プライバシー分離**：資産残高や支出明細は別個のプライベートリポ `personal-finance` に完全隔離し、メインリポには一切の口座詳細や明文残高を残しません。

---

## 主な特徴

- **3言語ネイティブ対応（`日本語 / English / 中文`）**：GitHub README とプロジェクトホームページは英語をデフォルトとし、Web HUD・クラウドログイン画面・macOS/Windows/Linux トレイ・オフライン静的ダッシュボードは**自動で OS / ブラウザのシステム言語に追従**しつつ、いつでも手動切替・永続保存が可能です。
- **6軸 RPG ステータス**：`PHYSIQUE`（体格・活力）、`CRAFT`（専門実力）、`COMMS`（発信・対話）、`DISCIPLINE`（自律・規律）、`BONDS`（つながり・余暇）、`RUNWAY`（資産ランウェイ）。配点は `metrics/config.json` で自在に調整できます。
- **今日の習慣 & ワンタップ記録**：水分（`+1杯 / +250ml`）、スタンド（`+1回`）、歩数、お茶休憩、睡眠、運動、体重、24時間冷却ブレーキ、純粋体験、発表実践、関係性ログ、さらにウェアラブル JSON/CSV 一括取込に対応。
- **Finance Pulse（資産モート）**：独立資産リポ（デモ時は `./sample-finance`）と連携し、純資産、防衛的流動性、対話型**フリーダム・ランウェイ試算スライダー**、月間娯楽上限バー、冷却節約実績、積立規律チェック、ワンタップ**プライバシーぼかし（Boss モード）**を提供。
- **VICE FM コンパニオンラジオ**：
  - **世界98局の厳選 HD ライブ FM**（🇺🇸 北米 40・🇪🇺 欧州 30・🌏 アジア太平洋 14・🌴 Vice 14）、ビットレート表示・3言語検索・シャッフル選局対応；
  - **4種の Web Audio API オフライン環境音シンセ** ＋ 独立した**雨音重ねレイヤー**；
  - Spotify / Apple Music / 網易雲 / QQ音楽プレイリスト連携、ローカル音声ファイル再生、集中タイマー（手動確認で CRAFT +25 XP）を内蔵。
- **6種のビジュアルテーマ + システム連動**：`Vice ネオン` / `Tactical HUD` / `書斎（Study）` × `システム連動 / ライト / ダーク`。`360px` モバイル PWA まで横スクロールゼロで最適化。
- **全プラットフォーム対応デスクトップトレイ / メニューバー（macOS・Windows・Linux）**：
  - **macOS**：超軽量ネイティブ Swift アプリ（`hud/macos/`、約180 KB・Electron 不使用）；
  - **Windows 10/11 & Linux（X11 / Wayland）**：クロスプラットフォームトレイ（`hud/desktop/`）。動的 XP リングアイコン、タスクバー位置自動追従ポップオーバー（`?surface=menubar`）、3言語ネイティブメニュー、ログイン時自動起動、CI 自動ビルドによる `.exe` / `.AppImage` / `.deb` 配布に対応。（[ポップオーバーをオンライン試用](https://caseclose.github.io/vice-life-hud/demo/?surface=menubar&lang=ja)）
- **リアルタイム鮮度テレメトリバー**：双リポジトリの最新データ更新時刻とフロントエンドビルド時刻を上部に明示。
- **AI エージェント協働ワークフロー**：[`AGENTS.md`](./AGENTS.md)、意思決定振り返りチェッカー（`tools/check_backfill.py`）、AI 提案台帳監査（`tools/check_advice.py`）、単一HTMLオフライン生成（`tools/build_dashboard.py`）を同梱。

---

## 1分でローカル起動

> **macOS・Windows 10/11・Linux** の全プラットフォームに対応。必要環境：Python 3.9+、Node.js 18+（`pip install` 不要）。

```bash
git clone https://github.com/caseclose/vice-life-hud.git
cd vice-life-hud

# macOS / Linux — 初回起動時に自動でフロントエンドをビルドし http://127.0.0.1:8765 を起動
./tools/start_hud.sh

# Windows (PowerShell) — または全OS共通 Python ランチャー
.\tools\start_hud.ps1
# （macOS / Linux / Windows 共通：python3 tools/start_hud.py）
```

ブラウザで `http://127.0.0.1:8765` を開くと、架空キャラクター `Alex` と `./sample-finance` によるフル機能ダッシュボードをすぐに体験できます。

### デスクトップトレイ & ユーティリティ CLI

```bash
# デスクトップ常駐トレイ / メニューバー起動（macOS はネイティブ Swift、Windows/Linux はトレイ伴侶）
./tools/start_tray.sh                      # macOS & Linux
.\tools\start_tray.ps1                     # Windows PowerShell
python3 tools/start_tray.py --url https://your-hud.pages.dev  # クラウド PWA に直接同期

./tools/start_menubar.sh --install         # macOS：/Applications/VICE LIFE HUD.app としてインストール
python3 tools/start_hud.py --background    # 全OS共通：バックグラウンド常駐
python3 tools/start_hud.py --rebuild --restart  # 全OS共通：再ビルド＆再起動

python3 tools/check_advice.py              # AI 提案台帳の未処理項目をチェック
python3 tools/check_backfill.py            # decisions/ の振り返り期限をチェック
python3 tools/build_dashboard.py           # 単体オフライン HTML (dashboard/index.html) を生成
```

> **インストーラーのビルド**：`hud/desktop` で `npm install && npm run build:win`（Windows `.exe` NSIS + Portable）または `npm run build:linux`（Linux `.AppImage` + `.deb`）を実行するか、内蔵の GitHub Actions ワークフロー（`.github/workflows/desktop-release.yml`）から3プラットフォーム分を一括生成できます。

---

## 自分専用のプライベート Life OS にする

1. GitHub で **Private** リポジトリ（例：`<your-handle>/my-life`）を作成し、このテンプレートをプッシュします。
2. `metrics/config.json`（プロフィール・ミッション・XP配点・目標値）を編集し、`journal/`・`decisions/`・`thoughts/`・`metrics/events-2026.jsonl` のサンプルを自分の記録に置き換えます。
3. **（推奨）資産リポジトリを分離**：
   - 2つ目の **Private** リポジトリ `<your-handle>/personal-finance` を作成し、`sample-finance/` の CSV 構造をコピー；
   - `metrics/config.json` の `personal_finance_path` を `"../personal-finance"` に設定（または環境変数 `HUD_FINANCE_DIR` を指定）し、メインリポの `sample-finance/` を削除します。

---

## クラウドプライベート PWA 配備

クラウド配備時もシークレットや資産データは一切リポジトリに含めません。すべての `/api/*` はパスフレーズ＋HMAC署名付き HttpOnly Cookie で保護され、認証後のみ Fine-Grained GitHub Token 経由でプライベートリポを読み書きします。

### 方式 A：Cloudflare Pages（推奨・コールドスタートなし）

1. Cloudflare Pages でプライベートリポジトリを接続：
   - **Build command**：`cd hud/web && npm ci && npm run build`
   - **Build output directory**：`hud/web/dist`
   - ルートの `functions/api/[[path]].ts` が自動配備されます。
2. 暗号化環境変数を設定（`.env.example` 参照）：

| 変数名 | 必須 | 説明 |
| :--- | :---: | :--- |
| `HUD_GITHUB_TOKEN` | 必須 | GitHub Fine-Grained PAT（対象プライベートリポの `Contents: Read & Write` のみ付与） |
| `HUD_MYLIFE_REPO` | 必須 | メインのプライベートリポ（`owner/my-life`） |
| `HUD_FINANCE_REPO` | 任意 | 独立した資産リポ（`owner/personal-finance`）。省略時は単一リポ構成 |
| `HUD_PASSWORD` | 必須 | ログインパスフレーズ（例：`openssl rand -base64 24`。`HUD_PASSWORD_SHA256` も可） |
| `HUD_SESSION_SECRET` | 推奨 | Cookie HMAC-SHA256 署名用シークレット（例：`openssl rand -hex 32`） |
| `HUD_BRANCH` | 任意 | 対象ブランチ（デフォルト：`main`） |
| `HUD_TZ_OFFSET_HOURS` | 任意 | タイムゾーン時差（例：JST は `9`、デフォルト：`8`） |

### 方式 B：Vercel / Render / Docker

- **Vercel**：`vercel.json` + `api/index.py` 同梱。上記と同じ環境変数を設定するだけで動作します。
- **Render / Docker**：`render.yaml` と `Dockerfile` 同梱：
  ```bash
  docker build -t vice-life-hud .
  docker run -p 8080:8080 --env-file .env vice-life-hud
  ```

---

## ディレクトリ構成

```text
vice-life-hud/
├── AGENTS.md                   # AI エージェント協働プロトコル（追記優先・事実分離）
├── site/                       # GitHub Pages 公式サイト（英語デフォルト・中文/日本語切替）
├── metrics/
│   ├── config.json             # プロフィール・ミッション・XP配点・上限・資産パス
│   └── events-2026.jsonl       # 追記専用の行動イベントストリーム
├── journal/YYYY/               # 日次 Markdown 日記
├── decisions/                  # 意思決定ログ（振り返り月管理）
├── thoughts/                   # エッセイ & AI 提案台帳
├── growth/ & values/ & work/   # マイルストーン・価値観・キャリア記録
├── sample-finance/             # デモ用架空 CSV（実運用時は Private リポへ分離）
├── hud/
│   ├── server/                 # Python 標準ライブラリのみのローカルサーバー (HTTP + SSE)
│   ├── web/                    # React 18 + TypeScript + Vite + Recharts PWA（3言語 + Demo）
│   ├── macos/                  # macOS ネイティブ Swift メニューバーアプリ（3言語）
│   └── desktop/                # Windows / Linux クロスプラットフォームトレイ（3言語）
├── functions/                  # Cloudflare Pages Functions エッジバックエンド (TypeScript)
├── api/                        # Vercel Serverless エントリ
└── tools/                      # 全OSランチャー・デモ生成・静的ビルド・監査ツール
```

---

## 作者 & ライセンス

[**@caseclose**](https://github.com/caseclose) によって設計・開発 · [MIT License](./LICENSE) のもとで公開。

役に立ったと感じたら、ぜひ [GitHub](https://github.com/caseclose/vice-life-hud) で **★ Star** を押して応援してください！Fork してあなた専用のプライベート Life OS を育ててみてください。
