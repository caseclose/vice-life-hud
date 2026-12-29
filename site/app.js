(() => {
  const I18N = {
    en: {
      page_title: 'VICE LIFE HUD — Local-First, Git-Backed, AI-Native Life OS',
      nav_preview: 'Preview',
      nav_features: 'Features',
      nav_radio: 'VICE FM',
      nav_arch: 'Architecture',
      nav_start: 'Quick Start',
      theme_study: 'Study',
      mode_system: 'System',
      mode_light: 'Light',
      mode_dark: 'Dark',
      mode_dark_short: 'Dark',
      mode_light_short: 'Light',
      cta_star_short: 'Star',
      cta_star_hero: 'Star on GitHub',
      cta_try_short: '▶ Live Demo',
      hero_kicker: 'OPEN SOURCE · MIT LICENSE · ZERO DATABASE · EN / 中文 / 日本語',
      crafted_by: 'Crafted by',
      hero_title:
        'Your Life OS in <span class="grad-text">Plain-Text Git</span>.<br />Played Like a Real-Time HUD.',
      hero_desc:
        'Local-first, AI-agent native personal console powered by Markdown journals, append-only JSONL events, and an isolated private finance repo. Built for sustainable compounding — never streak anxiety.',
      cta_sandbox: 'Launch Live Interactive Sandbox',
      cta_github: 'View on GitHub',
      btn_copy: 'Copy',
      btn_copied: 'Copied!',
      stat_db: 'Databases (100% Git)',
      stat_fm: 'Live HD FM Stations',
      stat_themes: 'Visual Themes',
      stat_langs: 'Languages (EN / 中 / 日)',
      stat_python: 'Pure Python Stdlib Server',
      show_eyebrow: 'LIVE PRODUCT GALLERY',
      show_title: 'Every Theme, Tab & Language — Ready Out of the Box',
      show_sub:
        'Switch between English, 中文, and 日本語 in the top bar — every screenshot below automatically switches to the matching real UI capture.',
      shot_vice: 'Vice Neon Dark',
      shot_study: 'Warm Study Light',
      shot_finance: 'Finance Pulse & Runway',
      shot_mobile: '360px Mobile · VICE FM',
      shot_menubar: 'Desktop Tray / Menu Bar',
      shot_open: 'Open Live ↗',
      shot_hint: 'Click image to zoom · Synthetic Alex demo data',
      cap_vice: 'Vice Neon Dark · Six-Axis RPG Attributes, Overload Wanted Stars, Core Rings & Daily Vitals (+1 Cup / +1x).',
      cap_study: 'Warm Study Light · Eye-friendly archival palette for calm daily journaling, mission review, and reading.',
      cap_finance: 'Finance Pulse · Interactive Freedom Runway Simulator, Asset Mix Donut, Net Worth Trend & Monthly Leisure Hard Cap.',
      cap_mobile: '360px Mobile PWA · VICE FM 98 curated live global stations, instant search, shuffle & offline procedural Rain Layer.',
      cap_menubar: 'Desktop Tray & Menu Bar Companion (macOS · Windows · Linux) · Sculpted XP-ring icon, one-tap Daily Vitals, Runway & Mission pulse, and background VICE FM.',
      feat_eyebrow: 'WHY VICE LIFE HUD',
      feat_title: 'Built for 20-Year Longevity, Not SaaS Lock-In',
      f1_title: 'Plain-Text Git Truth',
      f1_desc:
        'Markdown journals, append-only JSONL behavioral events, and append-only CSV snapshots. Readable in any editor, diffable in Git, portable forever.',
      f2_title: 'Anti-Burnout Gamification',
      f2_desc:
        'Missing logs never penalize you. Overload Wanted Stars detect sleep debt and stress signals to nudge recovery, while every XP bar reveals its exact formula and raw file evidence.',
      f3_title: 'Dual-Repo Financial Privacy',
      f3_desc:
        'Keep net-worth snapshots and expense logs in a separate private finance repo. Includes an interactive Freedom Runway Simulator, monthly leisure hard cap, and one-tap Boss Blur Mode.',
      f4_title: 'AI-Agent Native (AGENTS.md)',
      f4_desc:
        'Ships with structured rules for Cursor, Claude Code & Codex: appends real habits from chat, separates facts from plans, audits AI advice in a ledger, and reminds due decision retrospectives.',
      axis_title: 'Six-Axis RPG Attributes · Transparent Compounding',
      axis_sub: 'Customize XP weights, missions, and daily targets directly in metrics/config.json.',
      axis_try: 'Inspect Live Formulas ↗',
      ax_phy: 'Sleep · Workouts · Daily Vitals',
      ax_cra: 'Deep Work · Milestones · Shipping',
      ax_com: 'Talks · Writing · Structured Clarity',
      ax_dis: '24h Cooling-Off Brakes · Index DCA',
      ax_bon: 'Quality Time · Pure Leisure Roaming',
      ax_run: 'Defensive Liquidity · Freedom Buffer',
      rad_eyebrow: 'BUILT-IN COMPANION AUDIO',
      rad_title: 'VICE FM — 98 Live Global Stations + Offline Ambient Synth',
      rad_desc:
        'Stays alive as you switch across all 6 HUD tabs. Tune into curated ad-free streams from Seattle, New York, London, Paris, Berlin, and Tokyo — or layer procedural Web Audio rain over any channel with zero bandwidth.',
      reg_na: 'North America · 40',
      reg_eu: 'Europe · 30',
      reg_ap: 'Asia-Pacific · 14',
      reg_vc: 'Vice Synthwave · 14',
      reg_amb: '4 Offline Synths + Rain Layer',
      reg_foc: 'Focus Timer (+CRAFT XP)',
      rad_cta: '▶ Open Sandbox & Play VICE FM Live',
      arch_eyebrow: 'DUAL EXECUTION MODES',
      arch_title: 'Run Locally in Seconds — Or Deploy Your Private Cloud PWA',
      m1_badge: 'MODE A · LOCAL REAL-TIME',
      m1_title: 'Zero-Dependency Python Stdlib + SSE',
      m1_desc:
        'Binds strictly to 127.0.0.1:8765. Watches both your main repo and optional sibling ../personal-finance directory, pushing instant Server-Sent Events whenever you or your AI agent edits a file.',
      m1_l1: 'Zero pip install required (pure Python 3.10+ stdlib)',
      m1_l2: 'Instant millisecond live reload across all tabs',
      m1_l3: 'Desktop Tray / Menu Bar companion for macOS (native Swift), Windows & Linux + offline fallback',
      m2_badge: 'MODE B · CLOUD PRIVATE PWA',
      m2_title: 'Cloudflare Pages / Vercel / Render / Docker',
      m2_desc:
        'Zero personal data baked into the frontend bundle. Locks all APIs behind a passphrase + HMAC-SHA256 HttpOnly cookie, then reads/writes your private GitHub repos via Fine-Grained PAT with optimistic concurrency retry.',
      m2_l1: 'Zero-cold-start Cloudflare Pages Functions edge backend (TypeScript)',
      m2_l2: 'Installable 360px mobile PWA + macOS / Windows / Linux tray sync via Cloud URL',
      m2_l3: 'Works with single-repo or optional dual-repo HUD_FINANCE_REPO',
      qs_eyebrow: '1-MINUTE SETUP',
      qs_title: 'Clone, Build, Launch — Zero Config Required',
      qs_local_head: 'Local Quick Start (Includes Synthetic Demo Data)',
      qs_cloud_head: 'Cloudflare Pages / Vercel / Docker Secrets (.env.example)',
      priv_title: 'Privacy First Reminder:',
      priv_body:
        'All data in this public repository (Alex @alex, sample journals, and sample-finance/*.csv) is 100% synthetic. Before writing your own real records, always create a Private repository for your life log and a separate Private repository for finance.',
      footer_note:
        'Released under the MIT License · Local-first, Git-backed, AI-native Personal OS Template.',
      footer_demo: 'Live Sandbox',
      footer_home: 'Homepage',
    },
    zh: {
      page_title: 'VICE LIFE HUD — 本地优先、Git 驱动、AI 原生的实时人生控制台',
      nav_preview: '界面预览',
      nav_features: '核心特性',
      nav_radio: 'VICE FM',
      nav_arch: '双模式架构',
      nav_start: '快速开始',
      theme_study: '书房',
      mode_system: '跟随系统',
      mode_light: '浅色模式',
      mode_dark: '深色模式',
      mode_dark_short: '深色',
      mode_light_short: '浅色',
      cta_star_short: 'Star',
      cta_star_hero: '点个 Star 支持',
      cta_try_short: '▶ 在线体验',
      hero_kicker: 'MIT 开源 · 零数据库 · 本地 + 云端 PWA · 中 / EN / 日语',
      crafted_by: '作者',
      hero_title:
        '用<span class="grad-text">纯文本 Git</span> 打造个人操作系统，<br />像实时游戏 HUD 一样掌控人生。',
      hero_desc:
        '本地优先、AI Coding Agent 原生协作的实时人生控制台：Markdown 日记、只追加 JSONL 行为事件流与独立私有财务仓。专注长期可持续复利，拒绝打卡焦虑。',
      cta_sandbox: '进入在线可交互 HUD 沙盒',
      cta_github: '查看 GitHub 源码',
      btn_copy: '复制',
      btn_copied: '已复制',
      stat_db: '数据库（100% 纯文本 Git）',
      stat_fm: '实测高清全球直播 FM',
      stat_themes: '视觉主题（3风格×深/浅）',
      stat_langs: '界面语言（中 / EN / 日）',
      stat_python: '零 pip 依赖 Python 后端',
      show_eyebrow: '实机界面画廊',
      show_title: '6 套主题、财务护城河与移动端电台 — 开箱即用',
      show_sub: '在顶部一键切换 English / 中文 / 日本語 时，下方全部 5 张实机界面截图（含跨平台桌面状态栏/托盘看板）也会随语言自动联动切换。',
      shot_vice: 'Vice 霓虹深色',
      shot_study: '温润书房浅色',
      shot_finance: '财务护城河看板',
      shot_mobile: '360px 移动端 · VICE FM',
      shot_menubar: '桌面状态栏 / 托盘',
      shot_open: '打开在线沙盒 ↗',
      shot_hint: '点击大图缩放查看 · 全程采用虚构角色 Alex 示例数据',
      cap_vice: 'Vice 霓虹深色 · 六维 RPG 属性、过载警星、核心状态环与 Daily Vitals 一键 +1杯 / +1次。',
      cap_study: '温润书房浅色 · 护眼纸感书房配色，适合沉静复盘、日记阅读与主线任务整理。',
      cap_finance: '财务护城河看板 · 自由底气缓冲滑块模拟器、资产结构甜甜圈、净值走势与月度娱乐硬顶血条。',
      cap_mobile: '360px 移动端 PWA · VICE FM 98 台全球高清电台、关键词秒搜、随机切台与离线雨声叠底。',
      cap_menubar: '跨平台桌面状态栏 / 托盘看板（macOS · Windows · Linux）· 雕塑 XP 进度环图标、一键速打今日四项、财务与主线速览及后台 VICE FM。',
      feat_eyebrow: '为什么选择 VICE LIFE HUD',
      feat_title: '面向二十年的纯文本长期主义，拒绝 SaaS 锁死',
      f1_title: '纯文本 Git 唯一真相源',
      f1_desc: '日记是 Markdown，行为流水是只追加 JSONL，财务快照是只追加 CSV。任何编辑器可读、Git 可溯源、永久带得走。',
      f2_title: '反焦虑的游戏化机制',
      f2_desc: '缺记录绝不扣分；Overload Wanted 过载警星监测熬夜与高压信号提醒先恢复精力；每条属性均可点开透明计算公式与原始证据。',
      f3_title: '财务双仓物理隔离',
      f3_desc: '敏感资产快照与流水独立存放在私有财务仓，内置自由缓冲月数滑块、24h 冷静消费省钱统计与一键 Boss 隐私模糊。',
      f4_title: 'AI Agent 原生协作 (AGENTS.md)',
      f4_desc: '内置面向 Cursor / Claude Code / Codex 的协作规范：聊天顺手记习惯、严格区分事实与计划、台账跟踪 AI 建议与决策回填提醒。',
      axis_title: '六维角色属性 · 每一点复利都有原始文件证据',
      axis_sub: '在 metrics/config.json 中自由定制 XP 权重、主线任务与每日目标。',
      axis_try: '去沙盒点开实时公式 ↗',
      ax_phy: '睡眠 · 运动 · 喝水/起立/步数',
      ax_cra: '深度工作 · 里程碑 · 核心产出',
      ax_com: '技术分享 · 写作 · 结构化表达',
      ax_dis: '24h 冷静刹车 · 宽基指数定投',
      ax_bon: '高质量陪伴 · 纯体验漫游',
      ax_run: '防守流动性 · 自由缓冲月数',
      rad_eyebrow: '内置全局伴随电台',
      rad_title: 'VICE FM — 98 台实测高清全球 FM + 离线氛围合成',
      rad_desc: '切换全部 6 个看板页不中断播放：一键收听西雅图、纽约、伦敦、巴黎、柏林、东京精选无广告电台，或叠加零流量 Web Audio 离线雨声。',
      reg_na: '北美 · 40 台',
      reg_eu: '欧洲 · 30 台',
      reg_ap: '亚太 · 14 台',
      reg_vc: 'Vice 合成器波 · 14 台',
      reg_amb: '4 路离线白噪音 + 雨声叠底',
      reg_foc: '专注倒计时 (+CRAFT XP)',
      rad_cta: '▶ 打开沙盒实听 VICE FM 电台',
      arch_eyebrow: '本地实时 + 云端私有 PWA',
      arch_title: '1 分钟本机起飞，或零冷启动部署到 Cloudflare 边缘',
      m1_badge: '模式 A · 本地毫秒级实时',
      m1_title: '零依赖 Python 标准库 + SSE 推送',
      m1_desc: '严格监听 127.0.0.1:8765，同时监控主仓与同级 ../personal-finance 财务仓，你或 AI 改完任意文件即刻毫秒刷新页面。',
      m1_l1: '无需 pip install，纯 Python 3.10+ 标准库即可运行',
      m1_l2: 'SSE 实时推送状态变更与升级音效',
      m1_l3: '全平台桌面状态栏 / 托盘伴侣（macOS 原生 Swift + Windows / Linux 托盘）与离线单文件兜底',
      m2_badge: '模式 B · 云端私有加密 PWA',
      m2_title: 'Cloudflare Pages / Vercel / Render / Docker',
      m2_desc: '前端构建物不含任何个人明文，所有接口由访问口令 + HMAC-SHA256 HttpOnly Cookie 保护，通过 Fine-Grained Token 并发安全读写你的私有仓库。',
      m2_l1: '内置 Cloudflare Pages Functions 全球边缘 TypeScript 后端',
      m2_l2: '360px 移动端可安装 PWA + macOS / Windows / Linux 桌面托盘直连云端实时同步',
      m2_l3: '支持纯单仓运行，也可随时配置 HUD_FINANCE_REPO 启用双仓财务',
      qs_eyebrow: '1 分钟极速上手',
      qs_title: 'Clone、构建、启动 — 内置全套虚构 Demo 开箱即玩',
      qs_local_head: '本地一键启动（内置 Alex 模拟数据与财务 CSV）',
      qs_cloud_head: 'Cloudflare Pages / Vercel / Docker 加密环境变量 (.env.example)',
      priv_title: '隐私安全提示：',
      priv_body:
        '本开源仓库内置的所有角色（Alex @alex）、日记与 sample-finance/*.csv 均为 100% 虚构数据。在你录入任何真实生活或财务记录前，请务必先新建 Private（私有）仓库。',
      footer_note: '基于 MIT 协议开源 · 本地优先、Git 驱动、AI 原生协作的个人操作系统模板。',
      footer_demo: '在线沙盒',
      footer_home: '项目主页',
    },
    ja: {
      page_title: 'VICE LIFE HUD — ローカル優先・Git管理・AIネイティブ人生OS',
      nav_preview: 'プレビュー',
      nav_features: '特徴',
      nav_radio: 'VICE FM',
      nav_arch: '構成',
      nav_start: 'クイックスタート',
      theme_study: '書斎',
      mode_system: 'システム',
      mode_light: 'ライト',
      mode_dark: 'ダーク',
      mode_dark_short: 'ダーク',
      mode_light_short: 'ライト',
      cta_star_short: 'Star',
      cta_star_hero: 'GitHub で Star',
      cta_try_short: '▶ ライブデモ',
      hero_kicker: 'MIT オープンソース · DB不要 · ローカル + クラウド PWA · EN / 中文 / 日本語',
      crafted_by: '作者',
      hero_title:
        '<span class="grad-text">プレーンテキスト Git</span> で人生OSを構築。<br />リアルタイム HUD のようにプレイする。',
      hero_desc:
        'Markdown 日記、追記専用 JSONL 行動ログ、分離されたプライベート資産リポジトリで構成されるローカル優先・AI エージェント協働型パーソナルコンソール。燃え尽きない持続可能な複利成長のために設計。',
      cta_sandbox: 'オンライン対話サンドボックスを開く',
      cta_github: 'GitHub でソースを見る',
      btn_copy: 'コピー',
      btn_copied: 'コピー済',
      stat_db: 'データベース（100% Git）',
      stat_fm: '厳選グローバル FM 局',
      stat_themes: 'ビジュアルテーマ',
      stat_langs: '3言語対応（EN / 中 / 日）',
      stat_python: 'Python 標準ライブラリのみ',
      show_eyebrow: '実機インターフェースギャラリー',
      show_title: '6テーマ・資産ランウェイ・モバイル FM — すぐに使える',
      show_sub:
        '上部バーから English / 中文 / 日本語 を切り替えると、下の全5枚のスクリーンショット（デスクトップトレイ含む）も自動で該当言語に切り替わります。',
      shot_vice: 'Vice ネオン・ダーク',
      shot_study: '書斎・ウォームライト',
      shot_finance: '資産パルス & ランウェイ',
      shot_mobile: '360px モバイル · VICE FM',
      shot_menubar: 'デスクトップトレイ / バー',
      shot_open: 'ライブで開く ↗',
      shot_hint: 'クリックで拡大表示 · 架空キャラクター Alex のデモデータを使用',
      cap_vice: 'Vice ネオン・ダーク · 6軸 RPG ステータス、過負荷ウォンテッド星、コアリング＆今日の習慣ワンタップ記録。',
      cap_study: '書斎・ウォームライト · 目に優しい紙色パレットで、静かな内省・日記閲覧・ミッション整理に最適。',
      cap_finance: '資産パルス · 対話型フリーダム・ランウェイ試算、資産配分ドーナツ、純資産推移、月間娯楽上限バー。',
      cap_mobile: '360px モバイル PWA · VICE FM 98局の世界ライブ局、即座の検索・シャッフル＆オフライン雨音レイヤー。',
      cap_menubar: '全プラットフォーム対応トレイ / メニューバー（macOS・Windows・Linux）· 動的 XP リングアイコン、習慣1タップ記録、バックグラウンド FM。',
      feat_eyebrow: 'WHY VICE LIFE HUD',
      feat_title: 'SaaS ロックインではなく、20年残る純テキスト資産へ',
      f1_title: 'プレーンテキスト Git が唯一の真実',
      f1_desc: '日記は Markdown、行動イベントは追記専用 JSONL、資産は追記専用 CSV。どのエディタでも読め、Git で完全に追跡可能です。',
      f2_title: '燃え尽き防止のゲーミフィケーション',
      f2_desc: '記録が抜けても減点なし。過負荷スターが睡眠不足やストレスを検知して回復を促し、すべての XP は計算式と元ファイル証拠まで完全公開。',
      f3_title: '2リポジトリ構成の資産プライバシー',
      f3_desc: '資産スナップショットと支出明細を別個のプライベートリポに完全隔離。自由緩衝月数シミュレーターと Boss ぼかしモードを搭載。',
      f4_title: 'AI エージェント原生対応 (AGENTS.md)',
      f4_desc: 'Cursor / Claude Code / Codex 向けルールを同梱。会話から自然に習慣を追記し、事実と計画を分離、AI 提案台帳と意思決定の振り返りを支援。',
      axis_title: '6軸 RPG 属性 · 根拠ファイル付きの透明な複利成長',
      axis_sub: 'metrics/config.json で XP 配点・ミッション・1日の目標値を自由にカスタマイズ可能。',
      axis_try: 'サンドボックスで計算式を確認 ↗',
      ax_phy: '睡眠 · 運動 · 水分/スタンド/歩数',
      ax_cra: 'ディープワーク · マイルストーン · 成果',
      ax_com: '発表 · 執筆 · 構造化された説明力',
      ax_dis: '24時間冷却ブレーキ · 指数定額積立',
      ax_bon: '大切な人との時間 · 純粋な余暇体験',
      ax_run: '防衛的流動性 · 自由緩衝月数',
      rad_eyebrow: '内蔵コンパニオンオーディオ',
      rad_title: 'VICE FM — 98局の海外ライブ FM + オフライン環境音シンセ',
      rad_desc: '全6タブを切り替えても途切れないバックグラウンド再生。シアトル・NY・ロンドン・パリ・ベルリン・湘南の厳選局に加え、通信量ゼロの Web Audio 雨音を重ねられます。',
      reg_na: '北米 · 40局',
      reg_eu: '欧州 · 30局',
      reg_ap: 'アジア太平洋 · 14局',
      reg_vc: 'Vice シンセウェーブ · 14局',
      reg_amb: '4種のオフライン環境音 + 雨音重ね',
      reg_foc: '集中タイマー (+CRAFT XP)',
      rad_cta: '▶ サンドボックスで VICE FM を聴く',
      arch_eyebrow: 'ローカル即応 + クラウド PWA のデュアル構成',
      arch_title: '1分でローカル起動、または Cloudflare エッジへプライベート配備',
      m1_badge: 'MODE A · ローカル即時同期',
      m1_title: '依存ゼロ Python 標準ライブラリ + SSE',
      m1_desc: '127.0.0.1:8765 限定で待ち受け。メインリポと ../personal-finance を監視し、ファイル編集と同時に全タブをミリ秒更新します。',
      m1_l1: 'pip install 不要（純 Python 3.10+ 標準ライブラリで動作）',
      m1_l2: 'SSE による即時プッシュ更新＆レベルアップ効果音',
      m1_l3: 'macOS（ネイティブ Swift）・Windows・Linux デスクトップトレイ＆単体オフライン版付属',
      m2_badge: 'MODE B · クラウド専用暗号化 PWA',
      m2_title: 'Cloudflare Pages / Vercel / Render / Docker',
      m2_desc: '静的バンドルに個人データを一切埋め込まず、パスフレーズ + HMAC-SHA256 HttpOnly Cookie で保護した上で Fine-Grained Token 経由で GitHub プライベートリポを安全に読み書きします。',
      m2_l1: 'コールドスタートゼロの Cloudflare Pages Functions (TypeScript)',
      m2_l2: '360px モバイル PWA ＋ macOS / Windows / Linux トレイからクラウド URL 直結',
      m2_l3: '単一リポ構成にも、独立資産リポ HUD_FINANCE_REPO にも柔軟対応',
      qs_eyebrow: '1分でセットアップ完了',
      qs_title: 'Clone・ビルド・起動 — 設定不要ですぐ体験',
      qs_local_head: 'ローカル起動（架空 Alex デモデータ＆サンプル財務 CSV 同梱）',
      qs_cloud_head: 'Cloudflare Pages / Vercel / Docker 環境変数 (.env.example)',
      priv_title: 'プライバシーに関する注意：',
      priv_body:
        '本公開リポジトリの Alex (@alex)・サンプル日記・sample-finance/*.csv はすべて100%架空データです。ご自身の記録を始める前に、必ずライフログ用と資産用の Private リポジトリを作成してください。',
      footer_note: 'MIT ライセンス公開 · ローカル優先・Git管理・AI協働パーソナルOSテンプレート。',
      footer_demo: 'ライブデモ',
      footer_home: 'ホームページ',
    },
  };

  const SHOTS = {
    vice: { file: 'desktop-vice-dark.png', capKey: 'cap_vice', mobile: false },
    study: { file: 'desktop-study-light.png', capKey: 'cap_study', mobile: false },
    finance: { file: 'desktop-finance.png', capKey: 'cap_finance', mobile: false },
    mobile: { file: 'mobile-vice-fm.png', capKey: 'cap_mobile', mobile: true },
    menubar: { file: 'menubar-vice-dark.png', capKey: 'cap_menubar', mobile: true, query: 'surface=menubar' },
  };

  const SHORT_LANG = { en: 'EN', zh: '中文', ja: '日本語' };
  const ASSET_VER = '20261229-7';

  function detectInitialLang() {
    try {
      const q = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
      if (q === 'zh' || q === 'zh-cn') return { lang: 'zh', explicit: true };
      if (q === 'ja' || q === 'jp') return { lang: 'ja', explicit: true };
      if (q === 'en') return { lang: 'en', explicit: true };
    } catch {}
    try {
      const saved = localStorage.getItem('vice_site_lang');
      if (saved === 'en' || saved === 'zh' || saved === 'ja') {
        return { lang: saved, explicit: true };
      }
    } catch {}
    // Project homepage defaults strictly to English!
    return { lang: 'en', explicit: false };
  }

  const initLang = detectInitialLang();
  let lang = initLang.lang;
  let userPickedLang = initLang.explicit;
  let currentShot = 'vice';
  const modeMedia =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let systemMode = modeMedia && !modeMedia.matches ? 'light' : 'dark';
  let style = localStorage.getItem('vice_site_style') || 'vice';
  const savedMode = localStorage.getItem('vice_site_mode_v2');
  let mode = savedMode === 'system' || savedMode === 'dark' || savedMode === 'light' ? savedMode : 'system';

  const stageImg = document.getElementById('stageImg');
  const stageFrame = document.getElementById('stageFrame');
  const shotCaption = document.getElementById('shotCaption');
  const shotUrl = document.getElementById('shotUrl');
  const langMenuWrap = document.getElementById('langMenuWrap');
  const langToggle = document.getElementById('langToggle');
  const langPopover = document.getElementById('langPopover');
  const modeMenuWrap = document.getElementById('modeMenuWrap');
  const modeToggle = document.getElementById('modeToggle');
  const modeIcon = document.getElementById('modeIcon');
  const modeAutoDot = document.getElementById('modeAutoDot');
  const modePopover = document.getElementById('modePopover');
  const modeSystemSub = document.getElementById('modeSystemSub');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxClose = document.getElementById('lightboxClose');

  const MODE_ICONS = {
    system:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',
    light:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    dark:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  };

  function setModeMenuOpen(open) {
    if (!modePopover || !modeToggle) return;
    modePopover.hidden = !open;
    modeToggle.classList.toggle('mode-open', open);
    modeToggle.setAttribute('aria-expanded', String(open));
  }

  function setLangMenuOpen(open) {
    if (!langPopover || !langToggle) return;
    langPopover.hidden = !open;
    langToggle.classList.toggle('mode-open', open);
    langToggle.setAttribute('aria-expanded', String(open));
  }

  function buildDemoHref(extraQuery) {
    const params = [];
    if (extraQuery) params.push(extraQuery);
    if (userPickedLang) params.push(`lang=${lang}`);
    return params.length ? `./demo/?${params.join('&')}` : './demo/';
  }

  function buildDemoDisplayUrl(extraQuery) {
    const params = [];
    if (extraQuery) params.push(extraQuery);
    if (userPickedLang) params.push(`lang=${lang}`);
    return params.length
      ? `https://caseclose.github.io/vice-life-hud/demo/?${params.join('&')}`
      : 'https://caseclose.github.io/vice-life-hud/demo/';
  }

  function applyTheme() {
    const resolved = mode === 'system' ? systemMode : mode;
    document.documentElement.setAttribute('data-style', style);
    document.documentElement.setAttribute('data-mode', resolved);
    if (modeIcon) modeIcon.innerHTML = MODE_ICONS[mode] || MODE_ICONS.system;
    if (modeAutoDot) modeAutoDot.hidden = mode !== 'system';
    const dict = I18N[lang] || I18N.en;
    const resolvedText = resolved === 'dark' ? dict.mode_dark_short : dict.mode_light_short;
    if (modeSystemSub) modeSystemSub.textContent = resolvedText;
    if (modeToggle) {
      const label =
        mode === 'system'
          ? `${dict.mode_system} (${resolvedText})`
          : mode === 'dark'
          ? dict.mode_dark
          : dict.mode_light;
      modeToggle.title = label;
      modeToggle.setAttribute('aria-label', label);
    }
    document.querySelectorAll('[data-mode-opt]').forEach((btn) => {
      const active = btn.getAttribute('data-mode-opt') === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-btn') === style);
    });
    try {
      localStorage.setItem('vice_site_style', style);
      localStorage.setItem('vice_site_mode_v2', mode);
    } catch {}
  }

  if (modeMedia) {
    const onSystemChange = (e) => {
      systemMode = e.matches ? 'dark' : 'light';
      if (mode === 'system') applyTheme();
    };
    if (typeof modeMedia.addEventListener === 'function') {
      modeMedia.addEventListener('change', onSystemChange);
    } else if (typeof modeMedia.addListener === 'function') {
      modeMedia.addListener(onSystemChange);
    }
  }

  // Graceful fallback to English screenshot if a localized screenshot is unavailable
  stageImg.addEventListener('error', () => {
    const meta = SHOTS[currentShot] || SHOTS.vice;
    const fallback = `./screenshots/en/${meta.file}?v=${ASSET_VER}`;
    if (!stageImg.src.includes(`/en/${meta.file}`)) {
      stageImg.src = fallback;
    }
  });

  function renderShot() {
    const meta = SHOTS[currentShot] || SHOTS.vice;
    const dict = I18N[lang] || I18N.en;
    const src = `./screenshots/${lang}/${meta.file}?v=${ASSET_VER}`;
    stageImg.src = src;
    stageImg.alt = dict[meta.capKey];
    stageFrame.classList.toggle('is-mobile', Boolean(meta.mobile));
    shotCaption.textContent = dict[meta.capKey];
    shotUrl.textContent = buildDemoDisplayUrl(meta.query);
    const shotOpenLink = document.getElementById('shotOpenLink');
    if (shotOpenLink) shotOpenLink.setAttribute('href', buildDemoHref(meta.query));
    document.querySelectorAll('.gallery-tab').forEach((btn) => {
      const active = btn.getAttribute('data-shot') === currentShot;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function applyLang() {
    const dict = I18N[lang] || I18N.en;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    document.title = dict.page_title;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && dict[key] !== undefined) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key && dict[key] !== undefined) el.innerHTML = dict[key];
    });

    const codeEl = langToggle && langToggle.querySelector('.lang-code');
    if (codeEl) codeEl.textContent = SHORT_LANG[lang] || 'EN';
    document.querySelectorAll('[data-lang-opt]').forEach((btn) => {
      const active = btn.getAttribute('data-lang-opt') === lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    const demoHref = buildDemoHref('');
    document.querySelectorAll('.demo-link').forEach((a) => {
      if (a.id !== 'shotOpenLink') {
        a.setAttribute('href', demoHref);
      }
    });

    renderShot();
    applyTheme();
  }

  // Event bindings
  if (langToggle) {
    langToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setModeMenuOpen(false);
      setLangMenuOpen(langPopover ? langPopover.hidden : false);
    });
  }

  document.querySelectorAll('[data-lang-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-lang-opt');
      if (next === 'en' || next === 'zh' || next === 'ja') {
        lang = next;
        userPickedLang = true;
        try {
          localStorage.setItem('vice_site_lang', lang);
        } catch {}
        applyLang();
      }
      setLangMenuOpen(false);
    });
  });

  if (modeToggle) {
    modeToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setLangMenuOpen(false);
      setModeMenuOpen(modePopover ? modePopover.hidden : false);
    });
  }

  document.querySelectorAll('[data-mode-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-mode-opt');
      if (next === 'system' || next === 'light' || next === 'dark') {
        mode = next;
        applyTheme();
      }
      setModeMenuOpen(false);
    });
  });

  window.addEventListener('pointerdown', (e) => {
    if (modeMenuWrap && !modeMenuWrap.contains(e.target)) {
      setModeMenuOpen(false);
    }
    if (langMenuWrap && !langMenuWrap.contains(e.target)) {
      setLangMenuOpen(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setModeMenuOpen(false);
      setLangMenuOpen(false);
    }
  });

  document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      style = btn.getAttribute('data-theme-btn') || 'vice';
      if (mode !== 'system') {
        if (style === 'archive') mode = 'light';
        if (style === 'vice') mode = 'dark';
      }
      applyTheme();
    });
  });

  document.querySelectorAll('.gallery-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentShot = btn.getAttribute('data-shot') || 'vice';
      renderShot();
    });
  });

  // Lightbox zoom
  stageImg.addEventListener('click', () => {
    lightboxImg.src = stageImg.src;
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
  });

  const closeLightbox = () => {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  };
  lightbox.addEventListener('click', closeLightbox);
  lightboxClose.addEventListener('click', closeLightbox);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
  });

  // Copy helpers
  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = I18N[lang].btn_copy;
      btn.textContent = I18N[lang].btn_copied;
      setTimeout(() => {
        btn.textContent = I18N[lang].btn_copy || prev;
      }, 1600);
    } catch {}
  }

  const copyClone = document.getElementById('copyClone');
  const cloneCmd = document.getElementById('cloneCmd');
  if (copyClone && cloneCmd) {
    copyClone.addEventListener('click', () => copyText(cloneCmd.textContent || '', copyClone));
  }

  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-copy-target'));
      if (target) copyText(target.textContent || '', btn);
    });
  });

  applyTheme();
  applyLang();

  // Fetch live GitHub star count (gracefully skipped if rate-limited or offline)
  (async function loadStarCount() {
    const CACHE_KEY = 'vice_gh_stars_v1';
    const showCount = (n) => {
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return;
      const text = n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
      document.querySelectorAll('[data-star-count]').forEach((el) => {
        el.textContent = text;
        el.hidden = false;
      });
    };
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < 600_000) {
        showCount(cached.count);
        return;
      }
    } catch {}
    try {
      const res = await fetch('https://api.github.com/repos/caseclose/vice-life-hud', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.stargazers_count === 'number') {
        showCount(data.stargazers_count);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ count: data.stargazers_count, ts: Date.now() }));
        } catch {}
      }
    } catch {}
  })();
})();
