# sample-finance（虚构示例财务数据）

> **声明**：本目录内的所有数字、账户、持仓与支出记录均为**完全虚构的演示数据**，仅用于让 `vice-life-hud` 开箱即展示完整的财务护城河、自由缓冲月数、资产走势与月度娱乐预算红线。

## 切到你自己的私有财务仓

**切勿将你的真实财务明文提交到公开仓库！**

1. 在同级目录创建一个**独立私有仓库** `../personal-finance`，按相同表头建立 `data/accounts.csv`、`data/investments.csv`、`data/expenses.csv`。
2. 修改 `metrics/config.json` 中的：
   ```json
   "repos": {
     "personal_finance_path": "../personal-finance"
   }
   ```
   或在启动前设置环境变量 `HUD_FINANCE_DIR=/绝对路径/personal-finance`。
3. 云端部署时，在 Cloudflare Pages / Vercel 加密环境变量中配置 `HUD_FINANCE_REPO=你的用户名/personal-finance` 即可完成双私有仓隔离联动。
