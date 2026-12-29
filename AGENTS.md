# AGENTS.md — AI 协作入口（开源模板）

> 把这份文件放在你的私人 `my-life` 仓库根目录，任何支持 `AGENTS.md` 的 AI 编程助手（Cursor / Claude Code / Codex 等）都可以按统一边界与你协作维护长期个人档案。

## 1. 核心原则

- **只记有依据的事实**：分清用户想法、尚未执行的计划与 AI 建议。建议不等于采纳，提问不等于行动或认同。
- **只追加、不篡改历史**：日记（`journal/`）、决策原有推理（`decisions/`）、里程碑（`growth/milestones.md`）与行为事件流（`metrics/events-YYYY.jsonl`）只追加；纠错用注明日期的补记。未经明确授权，不重写 `values/`。
- **缺记录不扣分**：不以缺失记录断定用户未行动；不编造事件、不虚构回填结果。
- **隐私红线**：绝不将真实密钥、Token、银行卡号或第三方敏感隐私写入仓库；若用户说「不记录/只聊聊」，严格不落盘。

## 2. 双仓财务隔离规范

- 强烈建议把真实财务明细存放在**独立私有仓库** `../personal-finance`（`data/accounts.csv`、`data/investments.csv`、`data/expenses.csv`），并在本仓 `metrics/config.json` 中配置 `repos.personal_finance_path` 指向它。
- 所有财务 CSV 严格遵循：只追加、原币 + `fx` 汇率、幂等查重、不猜数字。
- 本仓开源演示默认指向 `./sample-finance`，切勿把个人真实财务数据提交到公开仓库。

## 3. 结构化行为事件流（`metrics/events-YYYY.jsonl`）

- 对话中出现真实可核验行动（运动、睡眠、体重、喝水、起立、步数、深度攻关、冷静刹车、纯体验、表达实战等）时，可顺手追加事实事件并标注 `source` 与 `evidence`。
- 喝水 / 起立 / 步数 / 下午茶按日幂等汇总（`{YYYY-MM-DD}:water_daily` / `stand_daily` / `steps_daily` / `tea_daily`），同一天更新为最新总数，不刷流水账。
- 给出可能影响长期行为的建议时，同步在 `thoughts/AI建议台账.md` 追加一行；复盘时用 `python3 tools/check_advice.py` 与 `python3 tools/check_backfill.py` 检查未闭环条目。

## 4. 启动与刷新 HUD

- 本地实时模式：`./tools/start_hud.sh --background`（自动按需构建前端并启动 `http://127.0.0.1:8765`）
- 静态离线兜底：`python3 tools/build_dashboard.py`（生成的 `dashboard/` 已忽略，不提交）
- 云端边缘模式：通过 Cloudflare Pages + Functions（`functions/api/[[path]].ts`）或 Vercel（`api/index.py`）+ 加密环境变量提供私有鉴权 PWA，静态前端零明文。
