/**
 * Localized EN / JA versions of the synthetic demo Markdown documents (Alex @alex)
 * used strictly in static interactive Demo Sandbox mode (`IS_DEMO_MODE`).
 */
import type { HudLang } from './i18n';

interface LocalizedDoc {
  title: string;
  content: string;
}

const DEMO_DOCS_EN: Record<string, LocalizedDoc> = {
  'journal/2026/2026-12-15.md': {
    title: '2026-12-15 Tue',
    content: `# 2026-12-15 Tue

Logged a morning weigh-in as an objective baseline for year-end physical rebuilding (72.5 kg).

Over the past two weeks I switched from "packing every hour of my calendar" to "finishing one truly high-leverage thing per day" and closing my laptop on time at night. Surprisingly, output actually went up compared to late-night grinding.`,
  },
  'journal/2026/2026-12-18.md': {
    title: '2026-12-18 Fri',
    content: `# 2026-12-18 Fri

During the afternoon architecture review, I was unexpectedly asked why we stick with plain-text Markdown + JSONL instead of introducing an external database.

Paused for two seconds and answered with "conclusion first + two concrete anchors":
1. Personal data spans decades — plain text + Git means zero vendor lock-in and native readability by any AI agent;
2. Single-user event volume is tiny — in-memory parsing takes milliseconds, letting all saved ops energy go back to real life and main quests.

The room went thoughtfully quiet right after. Much cleaner than dumping details all at once.`,
  },
  'journal/2026/2026-12-19.md': {
    title: '2026-12-19 Sat',
    content: `# 2026-12-19 Sat

Gave myself a genuine "output-free afternoon": grabbed headphones, walked two laps around the city park lake, found a quiet indie café for an Ethiopian pour-over, and didn't check a single work chat.

Energy bounced right back. I used to feel guilty whenever I wasn't producing; now it's crystal clear that unscheduled margin is the precondition for sustainable high output.`,
  },
  'journal/2026/2026-12-25.md': {
    title: '2026-12-25 Fri',
    content: `# 2026-12-25 Fri

Had a warm hotpot dinner with two old friends tonight and swapped our favorite books and hard-won lessons of the year.

Biggest takeaway: don't wait until "this busy sprint is over" to reach out to people who matter. Even a brief check-in immediately brings everyone back onto the same wavelength.`,
  },
  'journal/2026/2026-12-26.md': {
    title: '2026-12-26 Sat',
    content: `# 2026-12-26 Sat

Woke up naturally after a full 8 hours of sleep. Caught the afternoon sun for an easy-pace 5 km jog — heart rate stayed smoothly in the aerobic zone with zero burnout afterward.

Also added offline ambient white noise and a procedural rain overlay to VICE FM so I can drop into deep flow even on flights or in an offline study.`,
  },
  'journal/2026/2026-12-28.md': {
    title: '2026-12-28 Mon',
    content: `# 2026-12-28 Mon

Verified dual-repo optimistic concurrency protection and zero-overflow 360px mobile layout in the morning, then packaged a completely sanitized open-source starter template in the afternoon.

Daily vitals note: hydration and stand breaks are now one-tap buttons taking half a second. The lower the friction, the longer a system survives in real life.`,
  },
  'growth/milestones.md': {
    title: 'Life Milestones',
    content: `# Life Milestones

> Append-only record of inflection points that genuinely shifted long-term trajectory.

| Date | Milestone | Meaning |
| --- | --- | --- |
| 2026-12-28 | Released VICE LIFE HUD Open-Source Starter Template | Productized personal Life-OS and shared it with builders who value long-term compounding |
| 2026-12-20 | Launched Cloudflare Pages Private Edge-Auth PWA | Secure mobile read/write to dual private repos with zero always-on server maintenance |
| 2026-12-01 | Completed Dual-Repo Financial Runway Audit | Established a 12-month defensive liquidity baseline, replacing anxiety with clear numbers |
| 2026-10-18 | Launched Plain-Text Life Archive & Transparent XP Engine | Left streak-anxiety apps behind — evidence-backed six-axis long-term growth |
| 2026-06-15 | Led Core System Architecture Refactor to Smooth Launch | Validated end-to-end ownership from system design to zero-incident rollout |`,
  },
  'values/原则.md': {
    title: 'Core Principles (Starter Template)',
    content: `# Core Principles (Starter Template)

> A clean baseline of operating principles you can freely rewrite in your own voice.

1. **Facts before narrative**: Record what objectively happened first, then separate emotions, ideas, plans, and external advice.
2. **Sustainable compounding over sprints**: Prefer a 70-point rhythm sustainable for ten years over a 100-point sprint that collapses in three days.
3. **No penalty for missing logs**: Tools serve the human — never fabricate entries just to keep a heatmap pretty.
4. **Physiology is the floor of cognition**: When momentum dips, inspect sleep, hydration, posture, and exercise before questioning your ability.
5. **Margin is productivity**: Protect unmonetized pure leisure and real relationship time every single week.`,
  },
  'decisions/2026-10-用纯文本Git仓库管理长期目标与复盘.md': {
    title: 'Manage Long-Term Memory & Reviews in Plain-Text Git',
    content: `# Manage Long-Term Memory & Reviews in Plain-Text Git

- Date: 2026-10-18
- Status: In Progress

## Context

Tried several closed-source note and task apps: data ended up fragmented, migration was painful, and AI assistants couldn't reliably track long-term goals and decision retrospectives while respecting factual boundaries.

## Options Considered

1. Stay on a closed-source cloud all-in-one note suite;
2. Build a plain-text Markdown + append-only JSONL + local/edge-cloud dual-mode HUD.

## Decision & Rationale

Chose Option 2:
- All files live inside my own Git repository with zero vendor lock-in;
- Real-time todos stay in calendar/task apps; this repo distills facts, thinking, and metrics worth rereading years later;
- Static frontend is completely decoupled from private data, while mobile accesses it via encrypted edge auth.

## Actual Outcome

(Scheduled for 2027-04 backfill)

## What I Would Do Differently

(Scheduled for 2027-04 backfill)`,
  },
  'decisions/2026-12-把财务明细拆进独立私有仓库.md': {
    title: 'Isolate Raw Finance Data in a Separate Private Repo',
    content: `# Isolate Raw Finance Data in a Separate Private Repo

- Date: 2026-12-01
- Status: Executed

## Context

Personal net-worth snapshots, investment holdings, and monthly budgets benefit greatly from living alongside daily habits — yet raw financial plaintext is far more sensitive than journals and shouldn't sit in the same repo.

## Decision & Rationale

Adopted physical dual-repo isolation:
- Main repo keeps only schema notes, configuration, and anonymized behavioral events;
- Raw financial logs live in a separate private repo (\`personal-finance\`) as append-only CSVs with native currency + \`fx\`;
- Local and cloud HUDs aggregate both repos live via scoped tokens — zero raw numbers ever touch static bundles.

## Actual Outcome

2026-12-28 Running smoothly for nearly a month: local and Cloudflare Pages edge numbers match 100%, and the main HUD template can be open-sourced safely.

## What I Would Do Differently

Define the boundary between "reusable code template" and "private personal data" on day one — it makes sharing and migrating effortless.`,
  },
  'thoughts/AI建议台账.md': {
    title: 'AI Advice Ledger',
    content: `# AI Advice Ledger

> Log only AI advice that could influence long-term behavior; advice never equals adoption. Update only Status and Outcome with dates — never rewrite original advice. Run \`python3 tools/check_advice.py\` to surface entries pending over 14 days.

| Date | Advice | Source | Status | Outcome |
| --- | --- | --- | --- | --- |
| 2026-11-12 | Move raw finance logs to a separate private repo; keep only schema & redacted events in main repo | Architecture Review | Adopted | 2026-12-01 Completed dual-repo isolation with zero sensitive plaintext in static bundle |
| 2026-12-05 | Set a monthly leisure hard cap + 24h cooling-off rule to turn impulse restraint into measurable wins | Finance Review | Adopted | 2026-12-24 Triggered 24h cooling-off brake in practice, saving ¥328 |
| 2026-12-16 | Block a meeting-free 45-min slot every Wednesday for moderate-intensity training | Energy Review | Pending | 2026-12-23 Completed first trial session; observing for 2 more weeks |
| 2026-12-20 | Add a streak-reset penalty for missing daily writing | Habit Design | Declined | 2026-12-20 Declined: missing logs never penalize — avoid fake-streak anxiety |`,
  },
  'thoughts/如何建立可持续的运动与精力节律.md': {
    title: 'Building a Sustainable Workout & Energy Rhythm',
    content: `# Building a Sustainable Workout & Energy Rhythm

2026-12-21

Every time I resolved to "run 10 km every single day", overtime or rain broke the streak by day three — kicking off an exhausting guilt spiral.

Approaching it like a systems engineer made everything dramatically simpler:
1. **Set a low-friction baseline**: ≥7h sleep, 3 moderate workouts per week, and one-tap buttons for hydration & stand breaks.
2. **Missing logs never penalize**: A blank day is simply a data gap, not a moral failure.
3. **Treat physiology as cognitive leverage**: When focus stalls, check last night's sleep and desk hours first instead of doubting your capability.`,
  },
  'thoughts/用纯文本打造二十年不过时的个人记忆库.md': {
    title: 'Building a 20-Year Future-Proof Plain-Text Memory Vault',
    content: `# Building a 20-Year Future-Proof Plain-Text Memory Vault

2026-12-12

Most note apps and habit trackers suffer from two fatal flaws: data trapped in proprietary cloud databases, and UIs obsessed with unbroken streaks where missing two days makes you abandon the whole tool.

Switching to **Markdown + append-only JSONL + Git** solves both:

- **Readable across decades and platforms**: Any plain-text editor twenty years from now can open your archive effortlessly.
- **AI-agent native collaboration**: Local or IDE agents can give grounded, evidence-backed reflections from your real history instead of generic platitudes.
- **Append-only history**: Journals, decision reasoning, and behavioral events preserve what you actually knew at the time — making future retrospectives genuinely valuable.`,
  },
  'work/README.md': {
    title: 'Career & Project Resume (Demo Profile)',
    content: `# Career & Project Resume (Demo Profile)

> Synthetic demo profile showcasing the \`ARCHIVE / CODEX\` and \`WORK\` parser structure. Replace with your own real background when using privately.

## Education

| Period | Institution | Program | Notes |
| --- | --- | --- | --- |
| 2022–2025 | Example Institute of Technology | Computer Science (M.S.) | Distributed Systems & HCI |
| 2018–2022 | Example University | Software Engineering (B.E.) | Honors Graduate |

## Experience

| Period | Organization | Focus & Impact |
| --- | --- | --- |
| 2025–Present | Independent Systems Studio | Leading full-stack developer tools, edge apps & AI agent workflows |
| 2024.06–2024.11 | Cloud Native Lab (Demo) | Optimized low-latency observability pipelines, cutting P99 latency by 42% |

## Publications

| Title | Role | Status |
| --- | --- | --- |
| Local-First Personal Knowledge Systems with Transparent Behavioral Telemetry | First Author | Demo Preprint 2026 |

## Honors & Awards

- 2025 Open Source Builders Hackathon · Best Local-First App (Demo)
- 2024 Systems Engineering Best Practice Award (Demo)

## Tech Stack

- Python (Stdlib / FastAPI) · TypeScript / React / Vite
- Cloudflare Workers & Pages Functions · Docker · Git-based Local-First Storage
- AI Agent Workflows · Observability & Web Audio API`,
  },
};

const DEMO_DOCS_JA: Record<string, LocalizedDoc> = {
  'journal/2026/2026-12-15.md': {
    title: '2026-12-15 (火)',
    content: `# 2026-12-15 (火)

年末の体力再構築に向けた客観ベースラインとして、朝の体重を測定した（72.5 kg）。

ここ2週間、「予定をぎっしり詰める」やり方をやめて「1日に本当に重要な1件だけをやり切る」方針に切り替え、夜は定時でPCを閉じるようにしたら、むしろ夜更かししていた頃より成果が上がった。`,
  },
  'journal/2026/2026-12-18.md': {
    title: '2026-12-18 (金)',
    content: `# 2026-12-18 (金)

午後の設計レビューで、外部データベースを導入せずプレーンテキストの Markdown + JSONL にこだわる理由を急遽質問された。

2秒間を置いて、「結論ファースト＋2つの根拠」で説明した：
1. 個人データの寿命は数十年単位。純テキスト＋Git ならベンダーロックインがなく、どの AI エージェントでも直接読み書きできる；
2. 個人イベントの件数は極小でメモリ解析は数ミリ秒。浮いた運用コストをすべて生活と重要ミッションに回せる。

話し終えると会議室が静かに納得した空気になった。詳細を一気に詰め込むよりはるかに伝わる。`,
  },
  'journal/2026/2026-12-19.md': {
    title: '2026-12-19 (土)',
    content: `# 2026-12-19 (土)

自分へのご褒美に完全な「成果を求めない午後」を確保した。ヘッドホンを持って公園の湖畔を2周歩き、静かな個人カフェでエチオピア産ハンドドリップ珈琲を堪能。仕事のチャットは一切開かなかった。

エネルギーがはっきり回復した。昔は何か生み出さないと時間を無駄にした気がしていたが、余白こそが長期的な高出力の前提だと実感している。`,
  },
  'journal/2026/2026-12-25.md': {
    title: '2026-12-25 (金)',
    content: `# 2026-12-25 (金)

夜は旧友2人と温かい鍋を囲み、今年の読書リストや実体験から得た学びを交換した。

一番の気づき：大切な人への連絡は「この忙しい山場を越えてから」と先送りしてはいけない。短い近況メッセージ一つでも、すぐ同じ周波数に戻れる。`,
  },
  'journal/2026/2026-12-26.md': {
    title: '2026-12-26 (土)',
    content: `# 2026-12-26 (土)

目覚ましなしで8時間ぐっすり自然起床。晴れた午後に5kmのイージーランに出かけ、心拍を有酸素ゾーンに保ったまま疲労感ゼロで気持ちよく完走できた。

ついでに VICE FM にオフライン環境音と雨音レイヤーも実装。新幹線やオフライン書斎でも即座に集中状態へ入れるようになった。`,
  },
  'journal/2026/2026-12-28.md': {
    title: '2026-12-28 (月)',
    content: `# 2026-12-28 (月)

午前中に2リポジトリ同期の楽観的競合保護と 360px モバイルの横溢れゼロ検証を完了し、午後に完全匿名化したオープンソース用スターターテンプレートを整理した。

今日のバイタル：水分補給とスタンド記録をワンタップ化し、記録にかかる時間は0.5秒。摩擦が低いほどシステムは長く続く。`,
  },
  'growth/milestones.md': {
    title: '人生のマイルストーン',
    content: `# 人生のマイルストーン

> 長期的な軌道を変えた本当の節目のみを追記する記録。

| 日付 | マイルストーン | 意義 |
| --- | --- | --- |
| 2026-12-28 | VICE LIFE HUD オープンソーステンプレートを公開 | 個人 Life-OS をプロダクト化し、長期主義を重視する開発者へ共有 |
| 2026-12-20 | Cloudflare Pages 認証付きエッジ PWA を稼働 | 常駐サーバー不要でスマホから2つのプライベートリポを安全に読み書き |
| 2026-12-01 | 2リポジトリ分離による資産防衛の棚卸し完了 | 12ヶ月分の防衛流動基準を確立し、不安を客観データへ置き換え |
| 2026-10-18 | プレーンテキスト人生記録と透明 XP システムを起動 | 連続記録ペナルティから脱却し、実記録ベースで6軸の長期成長を可視化 |
| 2026-06-15 | コアシステム全面刷新を主導し無障害リリース | 複雑システムの設計から本番稼働までの一貫した遂行力を実証 |`,
  },
  'values/原则.md': {
    title: 'コア原則（スターターテンプレート）',
    content: `# コア原則（スターターテンプレート）

> 自身の価値観に合わせて自由に書き換えられる原則の出発点です。

1. **物語より事実を優先**：まず客観的に起きたことを記録し、感情・アイデア・計画・助言を明確に分ける。
2. **短期スプリントより長期複利**：3日で燃え尽きる100点より、10年続けられる70点のリズムを選ぶ。
3. **未記録で減点しない**：ツールは人のためにある。ヒートマップを埋めるための嘘の記録は作らない。
4. **体力は知性の土台**：調子が落ちたら自分の能力を疑う前に、睡眠・水分・座りすぎ・運動を確認する。
5. **余白は生産性の一部**：成果を求めない純粋な体験と大切な人との時間を毎週必ず確保する。`,
  },
  'decisions/2026-10-用纯文本Git仓库管理长期目标与复盘.md': {
    title: 'プレーンテキスト Git で長期記憶と振り返りを管理',
    content: `# プレーンテキスト Git で長期記憶と振り返りを管理

- 日付：2026-10-18
- 状態：進行中

## 背景

クローズドなノート・タスクツールをいくつも試したが、データが分散し移行コストが高く、事実境界を守りながら AI に長期目標や意思決定の振り返りを支援させるのが難しかった。

## 検討した選択肢

1. クローズドなクラウド型オールインワンノートを使い続ける；
2. プレーンテキスト Markdown + 追記専用 JSONL + ローカル／エッジクラウド対応 HUD を自作する。

## 選択と理由

案2を採用：
- すべてのファイルを自分の Git リポジトリで管理でき、ベンダーロックインがゼロ；
- 日々の細かい ToDo はカレンダーやタスク管理に任せ、本リポは数年後も読み返す価値のある事実・思考・指標のみを蓄積；
- 静的フロントエンドと個人データを完全分離し、スマホからも暗号化エッジ認証で安全に読み書き可能。

## 実際の結果

（2027-04 振り返り予定）

## やり直すなら

（2027-04 振り返り予定）`,
  },
  'decisions/2026-12-把财务明细拆进独立私有仓库.md': {
    title: '資産明細を独立したプライベートリポジトリへ分離',
    content: `# 資産明細を独立したプライベートリポジトリへ分離

- 日付：2026-12-01
- 状態：実行済み

## 背景

純資産スナップショットや保有銘柄、月間予算は生活習慣と連動させると非常に有用だが、金額明文の機密性は日記よりも遥かに高く、同一リポジトリに混在させると誤公開リスクが生じる。

## 選択と理由

2リポジトリ物理分離を採用：
- メインリポにはルール説明・設定・匿名化された行動イベントのみ保持；
- 資産明細は独立プライベートリポ（\`personal-finance\`）へ原通貨＋\`fx\` の追記専用 CSV として格納；
- ローカル・クラウド HUD はスコープ限定トークンで両リポをライブ集計し、静的バンドルに金額明文は一切残さない。

## 実際の結果

2026-12-28 約1ヶ月間安定稼働。ローカルと Cloudflare Pages エッジで指標が完全一致し、メイン HUD コードを安全にオープンソース化できた。

## やり直すなら

最初から「汎用コードテンプレート」と「個人プライベートデータ」の境界を明確にしておけば、共有も移行もさらに楽になる。`,
  },
  'thoughts/AI建议台账.md': {
    title: 'AI 提案台帳',
    content: `# AI 提案台帳

> 長期行動に影響し得る AI 提案のみ記録（提案≠採用）。元の提案文は書き換えず、「状態」と「結果」列のみ日付付きで更新する。14日以上未解決の項目は \`python3 tools/check_advice.py\` で点検可能。

| 日付 | 提案内容 | 出典 | 状態 | 結果 |
| --- | --- | --- | --- | --- |
| 2026-11-12 | 資産明細を別個のプライベートリポへ分離し、メインリポは匿名化行動ログのみ保持 | アーキテクチャ振り返り | 採用済み | 2026-12-01 2リポジトリ分離完了。静的バンドルに資産明文ゼロを確認 |
| 2026-12-05 | 娯楽支出の月間上限＋24時間冷却ルールを設け、衝動抑制を定量的な成果に変換 | 資産振り返り | 採用済み | 2026-12-24 実践で24時間冷却ブレーキが発動し ¥328 節約 |
| 2026-12-16 | 毎週水曜に会議なしの45分枠を固定し、中強度トレーニングに充てる | コンディション振り返り | 保留中 | 2026-12-23 初回トライアル完了。引き続き2週間観察中 |
| 2026-12-20 | 毎日執筆の連続記録が途切れたらリセットする罰則を追加する | 習慣設計 | 不採用 | 2026-12-20 明確に不採用：未記録で減点せず、形だけの記録疲れを防ぐ |`,
  },
  'thoughts/如何建立可持续的运动与精力节律.md': {
    title: '持続可能な運動とエネルギーリズムの作り方',
    content: `# 持続可能な運動とエネルギーリズムの作り方

2026-12-21

以前は「毎日10km走る」と意気込むたびに、残業や雨で3日目に途切れ、自己嫌悪のループに陥っていた。

エンジニアリングの発想に切り替えてから驚くほどシンプルになった：
1. **極めて摩擦の低い下限ラインを設ける**：睡眠7時間以上、週3回の中強度運動、水分・スタンドはワンタップ記録。
2. **未記録でも減点しない**：記録がない日は単なるデータ欠損であり、道徳的敗北ではない。
3. **体力を知的生産のレバレッジと捉える**：不調な日は自分の能力を疑う前に、昨夜の睡眠時間と座りっぱなし時間を確認する。`,
  },
  'thoughts/用纯文本打造二十年不过时的个人记忆库.md': {
    title: '20年色褪せないプレーンテキスト個人記憶庫の構築',
    content: `# 20年色褪せないプレーンテキスト個人記憶庫の構築

2026-12-12

多くのノートアプリや習慣トラッカーには2つの致命的な弱点がある。1つは独自形式やクラウドDBへのロックイン、もう1つは「連続記録」を煽りすぎて2日抜けただけで一気に挫折してしまう設計だ。

**Markdown + 追記専用 JSONL + Git** に切り替えるとすべて解決する：

- **OS も時代も越える可読性**：20年後でも任意のテキストエディタでそのまま開ける。
- **AI エージェントネイティブ協働**：ローカルでも IDE でも、実履歴の証拠に基づいた的確な振り返りを AI と行える。
- **追記専用で過去を改ざんしない**：日記・意思決定の推論・行動ログが当時の認識のまま残るからこそ、将来の振り返りに本当の価値が生まれる。`,
  },
  'work/README.md': {
    title: 'キャリア・プロジェクト履歴（デモ）',
    content: `# キャリア・プロジェクト履歴（デモ）

> \`ARCHIVE / CODEX\` および \`WORK\` パネルの解析構造を示す架空デモプロフィールです。私的利用時はご自身の経歴に置き換えてください。

## 学歴

| 期間 | 学校 | 専攻 | 備考 |
| --- | --- | --- | --- |
| 2022–2025 | Example Institute of Technology | Computer Science (M.S.) | 分散システム・HCI 分野 |
| 2018–2022 | Example University | Software Engineering (B.E.) | 優秀卒業生 |

## 経歴・インターン

| 期間 | 組織 | 担当・成果 |
| --- | --- | --- |
| 2025–現在 | Independent Systems Studio | フルスタック開発ツール・エッジアプリ・AI エージェント基盤を主導 |
| 2024.06–2024.11 | Cloud Native Lab (Demo) | 低遅延オブザーバビリティ基盤を最適化し P99 レイテンシを 42% 削減 |

## 論文

| タイトル | 役割 | ステータス |
| --- | --- | --- |
| Local-First Personal Knowledge Systems with Transparent Behavioral Telemetry | 筆頭著者 | Demo Preprint 2026 |

## 受賞歴

- 2025 Open Source Builders Hackathon · Best Local-First App（デモ）
- 2024 システムエンジニアリング最優秀実践賞（デモ）

## 技術スタック

- Python (Stdlib / FastAPI) · TypeScript / React / Vite
- Cloudflare Workers & Pages Functions · Docker · Git ベース ローカル優先ストレージ
- AI Agent ワークフロー · オブザーバビリティ & Web Audio API`,
  },
};

export function getLocalizedDemoDoc(
  path: string,
  lang: HudLang
): { title: string; content: string; words: number } | null {
  if (lang === 'zh') return null;
  const map = lang === 'ja' ? DEMO_DOCS_JA : DEMO_DOCS_EN;
  const entry = map[path];
  if (!entry) return null;
  const words =
    lang === 'ja'
      ? entry.content.replace(/\s+/g, '').length
      : entry.content.trim().split(/\s+/).filter(Boolean).length;
  return { title: entry.title, content: entry.content, words };
}
