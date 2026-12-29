import { BudgetNote, Cashflow } from '../components/Cashflow';
import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { api, fmtMoney } from '../api';
import { fmtShortMoneyLang, localizeFinanceCat, localizeText, useLang } from '../i18n';
import { HudState } from '../types';

const CANONICAL_CATS = ['银行存款', '支付宝', '微信', '现金', '理财', '基金', '股票', '其他'];

interface Props {
  state: HudState;
  privacy: boolean;
  onUpdated: (state: HudState) => void;
}

export const FinanceTab: React.FC<Props> = ({ state, privacy, onUpdated }) => {
  const { lang, t } = useLang();
  const { finance, today } = state;
  const gb = finance.game_budget;
  const estimate = finance.cashflow?.estimate;

  const [simExpense, setSimExpense] = useState<number>(finance.runway.monthly_essential_expense_cny);
  const simMonths = simExpense > 0 ? (estimate?.amount_cny ?? finance.defensive_liquid) / simExpense : 0;
  const runwayText = privacy && estimate ? '••' : simMonths.toFixed(estimate ? 2 : 1);
  const simStrictMonths = simExpense > 0 ? finance.strict_cash / simExpense : 0;

  const [formTab, setFormTab] = useState<'expense' | 'account' | 'invest'>('expense');
  const [fDate, setFDate] = useState(today);
  const [expCat, setExpCat] = useState('游戏充值');
  const [expItem, setExpItem] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expNote, setExpNote] = useState('');

  const [accCat, setAccCat] = useState('银行存款');
  const [accInst, setAccInst] = useState('');
  const [accName, setAccName] = useState('');
  const [accBal, setAccBal] = useState('');
  const [accCur, setAccCur] = useState('CNY');
  const [accFx, setAccFx] = useState('1');
  const [accNote, setAccNote] = useState('');

  const [invCat, setInvCat] = useState('基金');
  const [invInst, setInvInst] = useState('');
  const [invName, setInvName] = useState('');
  const [invCode, setInvCode] = useState('');
  const [invVal, setInvVal] = useState('');
  const [invCost, setInvCost] = useState('');
  const [invCur, setInvCur] = useState('CNY');
  const [invFx, setInvFx] = useState('1');
  const [invDca, setInvDca] = useState(false);
  const [invNote, setInvNote] = useState('');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const catLabel = (c: string) => localizeFinanceCat(c, lang);

  const saveRunwayExpense = async () => {
    setBusy(true);
    try {
      const res = await api.patchBaselines({
        monthly_essential_expense_cny: simExpense,
        monthly_essential_expense_calibrated: true,
      });
      onUpdated(res.state);
      setMsg(
        t(
          `Calibrated monthly essential baseline to ¥${simExpense.toLocaleString()}/mo`,
          `已校准月度必要支出为 ¥${simExpense.toLocaleString()}/月`,
          `毎月の必要生活費を ¥${simExpense.toLocaleString()}/月 に保存しました`
        )
      );
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submitFinanceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      if (formTab === 'expense') {
        const res = await api.addFinanceExpense({
          date: fDate,
          category: expCat,
          item: expItem.trim() || expCat,
          amount: parseFloat(expAmt),
          currency: 'CNY',
          fx: 1,
          note: expNote.trim(),
        });
        onUpdated(res.state);
        setMsg(
          t(
            'Appended to expenses.csv & synced monthly leisure budget bar',
            '已写入 personal-finance/data/expenses.csv 并同步更新游戏预算血条',
            'expenses.csv に追記し、今月の娯楽上限バーを同期しました'
          )
        );
        setExpItem('');
        setExpAmt('');
        setExpNote('');
      } else if (formTab === 'account') {
        const res = await api.addFinanceAccount({
          date: fDate,
          category: accCat,
          institution: accInst.trim(),
          account_name: accName.trim(),
          balance: parseFloat(accBal),
          currency: accCur,
          fx: parseFloat(accFx) || 1,
          note: accNote.trim(),
        });
        onUpdated(res.state);
        setMsg(
          res.inserted
            ? t(
                'Appended to accounts.csv & updated dashboard',
                '已追加到 personal-finance/data/accounts.csv 并重生成财务看板',
                'accounts.csv に追記し、資産ダッシュボードを更新しました'
              )
            : res.message || t('Skipped duplicate row', '跳过重复行', '重複行をスキップしました')
        );
        if (res.inserted) {
          setAccBal('');
          setAccNote('');
        }
      } else {
        const res = await api.addFinanceInvestment({
          date: fDate,
          category: invCat,
          institution: invInst.trim(),
          name: invName.trim(),
          code: invCode.trim(),
          market_value: parseFloat(invVal),
          cost_total: invCost.trim() || '',
          currency: invCur,
          fx: parseFloat(invFx) || 1,
          is_dca: invDca,
          note: invNote.trim() || (invDca ? 'DCA' : ''),
        });
        onUpdated(res.state);
        setMsg(
          res.inserted
            ? t(
                'Appended to investments.csv & synced dashboard',
                '已追加到 personal-finance/data/investments.csv 并实时联动看板',
                'investments.csv に追記し、ダッシュボードと同期しました'
              )
            : res.message || t('Skipped duplicate row', '跳过重复行', '重複行をスキップしました')
        );
        if (res.inserted) {
          setInvVal('');
          setInvCost('');
          setInvNote('');
        }
      }
    } catch (ex: any) {
      setErr(ex.message || t('Write failed', '写入失败', '書き込みに失敗しました'));
    } finally {
      setBusy(false);
    }
  };

  const pnlColor =
    finance.total_pnl >= 0
      ? lang === 'en'
        ? 'var(--good)'
        : '#E03131'
      : lang === 'en'
      ? 'var(--danger)'
      : '#2F9E44';
  const gbColor = gb.status === 'danger' ? 'var(--danger)' : gb.status === 'warn' || gb.status === 'unknown' ? 'var(--gold)' : 'var(--good)';

  return (
    <div className="stack">
      {(estimate || !!finance.cashflow?.reminders.length) && (
        <section className="hud-card">
          <Cashflow finance={finance} privacy={privacy} />
          <div style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
            {t('Estimates and reminders are separate from account snapshots and spending.',
              '现金估算和提醒单独展示，不计入资产快照或实际收支。',
              '概算と予定は資産スナップショットや実際の収支には含みません。')}
          </div>
        </section>
      )}
      {/* Top 4 KPI Tiles */}
      <div className="grid-4">
        <div className="hud-card">
          <div className="kpi-label">
            {t(
              `Net Worth (${finance.latest_date || 'N/A'})`,
              `总资产 (${finance.latest_date || '无快照'})`,
              `総資産 (${finance.latest_date || 'スナップショットなし'})`
            )}
          </div>
          <div className="kpi-val" style={{ color: 'var(--primary)' }}>
            {privacy ? finance.tier || 'MASKED' : fmtMoney(finance.total_assets, false)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            {finance.connected
              ? t(
                  `Connected to finance repo (${finance.snapshot_dates.length} snapshots)`,
                  `已直连 personal-finance (${finance.snapshot_dates.length} 次快照)`,
                  `personal-finance 接続中 (${finance.snapshot_dates.length} 件のスナップショット)`
                )
              : t('Finance repo not connected', '未检测到 ../personal-finance', '資産リポジトリ未接続')}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">
            {estimate ? t('Available cash · estimate', '可用现金 · 估算', '手元資金 · 概算') : t(
              'Defensive Liquidity (Cash + T+0)',
              '防守流动性（现金 + T+0理财）',
              '防衛流動資金（現金 + 即日換金）'
            )}
          </div>
          <div className="kpi-val" style={{ color: estimate ? 'var(--gold)' : 'var(--good)' }}>
            {fmtMoney(estimate?.amount_cny ?? finance.defensive_liquid, privacy)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            {estimate ? estimate.date : <>{t('Strict cash', '纯现金/活期', '純現金・普通預金')} {fmtShortMoneyLang(finance.strict_cash, privacy, lang)}</>}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">
            {t('Investments / Total P&L', '投资市值 / 累计盈亏', '投資評価額 / 累計損益')} · {finance.latest_date}
          </div>
          <div className="kpi-val">{fmtMoney(finance.total_invest, privacy)}</div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: pnlColor,
              marginTop: 4,
              fontFamily: 'var(--font-mono)',
            }}
          >
            {privacy
              ? `${finance.total_pnl_pct >= 0 ? '+' : ''}${finance.total_pnl_pct}%`
              : `${finance.total_pnl >= 0 ? '+' : ''}${fmtMoney(finance.total_pnl, false)} (${
                  finance.total_pnl_pct >= 0 ? '+' : ''
                }${finance.total_pnl_pct}%)`}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">
            {t(
              'Freedom Runway (Zero-Income Buffer)',
              '自由缓冲月数（不上班可撑）',
              '生活防衛ランウェイ（無収入耐久）'
            )}
          </div>
          <div className="kpi-val" style={{ color: 'var(--gold)' }}>
            {runwayText} <span style={{ fontSize: 14 }}>{t('months', '个月', 'ヶ月')}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            {estimate ? t('Cash estimate only', '仅按可用现金估算', '手元資金の概算のみ') : t(
              `Strict cash: ${simStrictMonths.toFixed(1)} months`,
              `纯现金口径 ${simStrictMonths.toFixed(1)} 个月`,
              `純現金ベース ${simStrictMonths.toFixed(1)} ヶ月`
            )}
          </div>
        </div>
      </div>

      {/* Interactive Runway Simulator + Game Budget Blood Bar */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('RUNWAY SIMULATOR', 'RUNWAY SIMULATOR · 自由底气模拟器', 'RUNWAY SIMULATOR · 防衛期間試算')}
            </h3>
            <span className="pill pill-gold">
              {finance.runway.calibrated
                ? t('Calibrated', '已校准', '校正済み')
                : t('Estimated', '待校准估算', '暫定推定')}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-dim)', marginBottom: 10 }}>
            {estimate ? t('Estimated cash ÷ monthly essentials. Future income excluded.',
              '可用现金估算 ÷ 月度必要支出，未计入未来工资。', '手元資金の概算 ÷ 毎月の必要生活費。将来の給与は含みません。') : t(
              'Turn vague career anxiety into concrete numbers: Defensive Liquidity ÷ Monthly Essential Burn. Drag to simulate:',
              '把裁员或裸辞焦虑变成具体数字：防守流动资产 ÷ 月度必要生活支出。拖动下方滑块实时测算：',
              '漠然とした将来不安を具体数値に変換：防衛流動資金 ÷ 月間必要生活費。スライダーで試算できます：'
            )}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '4px 8px',
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>
              {t('Monthly Essential Burn', '假设月度必要支出', '想定・月間必要生活費')}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 800, color: 'var(--primary)' }}>
              {t(
                `¥${simExpense.toLocaleString()}/mo → ${runwayText} months`,
                `¥${simExpense.toLocaleString()} / 月 → 可撑 ${runwayText} 个月`,
                `¥${simExpense.toLocaleString()} / 月 → ${runwayText} ヶ月耐久`
              )}
            </span>
          </div>
          <input
            type="range"
            min={1500}
            max={15000}
            step={250}
            value={simExpense}
            onChange={(e) => setSimExpense(Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--primary)' }}
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 10,
            }}
          >
            <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              {t('Range ¥1,500 – ¥15,000', '范围 ¥1,500 ~ ¥15,000', '範囲 ¥1,500 〜 ¥15,000')}
            </span>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={saveRunwayExpense}>
              {t('Save Monthly Baseline', '保存为我的基准月支出', '基準生活費として保存')}
            </button>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t(
                `FOUR GATES · LEISURE HARD CAP (${gb.month})`,
                `FOUR GATES · 本月游戏充值血条 (${gb.month})`,
                `FOUR GATES · 今月の娯楽上限バー (${gb.month})`
              )}
            </h3>
            <span
              className={`pill ${
                gb.status === 'danger' ? 'pill-danger' : gb.status === 'warn' || gb.status === 'unknown' ? 'pill-gold' : 'pill-good'
              }`}
            >
              {gb.used_pct == null ? t('Incomplete', '流水不全', '記録不足') : t(`${gb.used_pct}% used`, `已用 ${gb.used_pct}%`, `使用 ${gb.used_pct}%`)}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '4px 8px',
              fontFamily: 'var(--font-mono)',
              fontSize: 13.5,
              fontWeight: 800,
              marginBottom: 8,
            }}
          >
            <span style={{ color: gbColor }}>{gb.spent_cny == null ? t('Unverified', '待核对', '未確認') : fmtMoney(gb.spent_cny, privacy)}</span>
            <span style={{ color: 'var(--ink-muted)' }}>
              {t(
                `Hard Cap ${fmtMoney(gb.cap_cny, privacy)}/mo (No rollover)`,
                `硬顶 ${fmtMoney(gb.cap_cny, privacy)} / 月（不滚存）`,
                `上限 ${fmtMoney(gb.cap_cny, privacy)} / 月（繰越なし）`
              )}
            </span>
          </div>
          <div hidden={gb.used_pct == null} className="bar-track" style={{ height: 14 }}>
            <div className="bar-fill" style={{ width: `${Math.min(100, gb.used_pct ?? 0)}%`, background: gbColor }} />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '4px 8px',
              fontSize: 12,
              color: 'var(--ink-dim)',
              marginTop: 10,
            }}
          >
            <span>
              <BudgetNote finance={finance} privacy={privacy} />
            </span>
            <span>
              {t(
                `24h cooling-off saved: ${fmtMoney(gb.cooldown_saved_total_cny, privacy)} (${gb.cooldown_count}x)`,
                `24h 冷静期累计省下：${fmtMoney(gb.cooldown_saved_total_cny, privacy)}（${gb.cooldown_count} 次）`,
                `24h冷却の累計節約：${fmtMoney(gb.cooldown_saved_total_cny, privacy)}（${gb.cooldown_count} 回）`
              )}
            </span>
          </div>
          {gb.entries.length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12, color: 'var(--ink-muted)' }}>
              {t('Recent:', '最近流水：', '直近の履歴：')}{' '}
              {gb.entries
                .slice(0, 3)
                .map((x) => `${x.date} ${localizeText(x.item, lang)} ${fmtMoney(x.amount_cny, privacy)}`)
                .join(' · ')}
            </div>
          )}
        </section>
      </div>

      {/* Allocation Donut + Net Worth Trend */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('ALLOCATION · ASSET MIX', 'ALLOCATION · 资产结构分布', 'ALLOCATION · 資産配分')}
            </h3>
            <span className="card-sub">
              {t('100% synced with finance CSVs', '与 personal-finance 口径 100% 一致', '資産 CSV と完全同期')}
            </span>
          </div>
          <div className="alloc-grid">
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={finance.allocation.filter((x) => x.value > 0).map((x) => ({ ...x, label: catLabel(x.category) }))}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={55}
                    outerRadius={86}
                    paddingAngle={2}
                    animationDuration={360}
                  >
                    {finance.allocation
                      .filter((x) => x.value > 0)
                      .map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: any) => (privacy ? '¥ ••••••' : fmtMoney(Number(v), false))}
                    contentStyle={{
                      background: 'var(--bg-elev)',
                      border: '1px solid var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              {finance.allocation.map((a) => (
                <div
                  key={a.category}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: a.color }} />
                    {catLabel(a.category)}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    <strong>{a.pct === 0 && a.value > 0 ? '<0.1%' : `${a.pct}%`}</strong>{' '}
                    <span style={{ color: 'var(--ink-muted)' }}>{fmtShortMoneyLang(a.value, privacy, lang)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('NET WORTH TREND', 'NET WORTH TREND · 总资产快照走势', 'NET WORTH TREND · 総資産推移')}
            </h3>
            <span className="card-sub">
              {t(
                'Forward-filled per account · zero drop-offs',
                '按账户前向填充，分批上传不掉数',
                '口座別に前方補完 · 分割記録でも欠損なし'
              )}
            </span>
          </div>
          {finance.trend.length <= 1 ? (
            <div className="muted-gap">
              {t(
                `Currently ${finance.trend.length} snapshot (${finance.latest_date || 'none'}). Append your next monthly snapshot below to render the trend curve.`,
                `目前有 ${finance.trend.length} 个快照日（${finance.latest_date || '无'}）。通过下方表单或在 personal-finance 追加下一次月度快照后，这里会自动绘出走势。`,
                `現在 ${finance.trend.length} 件のスナップショット（${finance.latest_date || 'なし'}）。下から次回の月次記録を追記すると推移グラフが描画されます。`
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <AreaChart data={finance.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <YAxis hide={privacy} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip
                    formatter={(v: any) => (privacy ? '¥ ••••••' : fmtMoney(Number(v), false))}
                    contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border-strong)' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name={t('Net Worth', '总资产', '総資産')}
                    stroke="var(--primary)"
                    fill="var(--primary)"
                    fillOpacity={0.22}
                    strokeWidth={2.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="invest"
                    name={t('Investments', '投资', '投資')}
                    stroke="var(--accent)"
                    fill="var(--accent)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Investment Discipline Box */}
          <div
            style={{
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 'var(--radius)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              fontSize: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '4px 8px',
                marginBottom: 4,
              }}
            >
              <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                {finance.discipline.non_index_count === 0 ? (
                  <CheckCircle2 size={14} style={{ color: 'var(--good)' }} />
                ) : (
                  <ShieldAlert size={14} style={{ color: 'var(--gold)' }} />
                )}
                {t(
                  'Investment Discipline Audit (Broad Index · DCA)',
                  '投资纪律核验（只买美股宽基 · 定投不择时）',
                  '投資規律チェック（広範インデックス · 定額積立）'
                )}
              </span>
              <span className="pill pill-primary">
                {t(
                  `Index Share ${finance.discipline.us_index_pct_of_invest}%`,
                  `美股宽基占投资 ${finance.discipline.us_index_pct_of_invest}%`,
                  `指数比率 ${finance.discipline.us_index_pct_of_invest}%`
                )}
              </span>
            </div>
            <div style={{ color: 'var(--ink-dim)' }}>
              {t(
                `Broad index ${fmtShortMoneyLang(finance.discipline.us_index_cny, privacy, lang)} · Non-index holdings ${finance.discipline.non_index_count} · DCA logged ${finance.discipline.dca_count}x`,
                `美股宽基市值 ${fmtShortMoneyLang(finance.discipline.us_index_cny, privacy, lang)} · 非宽基/历史留存标的 ${finance.discipline.non_index_count} 只 · 已记定投 ${finance.discipline.dca_count} 次`,
                `米国指数評価額 ${fmtShortMoneyLang(finance.discipline.us_index_cny, privacy, lang)} · 非指数銘柄 ${finance.discipline.non_index_count} 件 · 積立記録 ${finance.discipline.dca_count} 回`
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Dual-Repo Direct Append Form */}
      <section className="hud-card">
        <div className="card-head">
          <div>
            <h3 className="card-title">
              {t(
                'DUAL-REPO SYNC · APPEND TO FINANCE REPO',
                'DUAL-REPO SYNC · 直接记账写入 personal-finance',
                'DUAL-REPO SYNC · 資産リポジトリへ直接追記'
              )}
            </h3>
            <div className="card-sub">
              {t(
                'Append-only CSV with native currency + fx, idempotent deduplication, and zero raw amounts committed to your main life repo.',
                '遵守只追加、原币+fx、幂等查重红线，并实时刷新本看板，绝不将财务明文写入主仓。',
                '追記専用 CSV・原通貨+為替・重複排除を厳守し、メインリポに金額明文は一切残しません。'
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${formTab === 'expense' ? 'btn-primary' : ''}`}
              onClick={() => setFormTab('expense')}
            >
              {t('+ Leisure / Expense', '+ 游戏充值 / 支出', '+ 娯楽 / 支出')}
            </button>
            <button
              className={`btn btn-sm ${formTab === 'account' ? 'btn-primary' : ''}`}
              onClick={() => setFormTab('account')}
            >
              {t('+ Cash Account', '+ 追加现金账户', '+ 現金口座')}
            </button>
            <button
              className={`btn btn-sm ${formTab === 'invest' ? 'btn-primary' : ''}`}
              onClick={() => setFormTab('invest')}
            >
              {t('+ Investment', '+ 追加投资持仓', '+ 投資保有')}
            </button>
          </div>
        </div>

        <form onSubmit={submitFinanceForm} className="stack" style={{ gap: 10 }}>
          {formTab === 'expense' && (
            <div className="grid-4">
              <div>
                <label className="field-label">{t('Date', '日期', '日付')}</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">{t('Category', '类别', 'カテゴリ')}</label>
                <select className="select" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
                  <option value="游戏充值">
                    {t(
                      'Gaming / Leisure (Counts toward cap)',
                      '游戏充值（计入1000元硬顶）',
                      'ゲーム課金・娯楽（月間上限対象）'
                    )}
                  </option>
                  <option value="日常消费">{t('Daily Living', '日常消费', '日常支出')}</option>
                  <option value="体验与放松">{t('Pure Experience', '体验与放松', '純粋な体験')}</option>
                </select>
              </div>
              <div>
                <label className="field-label">{t('Item', '项目名', '項目名')}</label>
                <input
                  className="input"
                  value={expItem}
                  onChange={(e) => setExpItem(e.target.value)}
                  placeholder={t('e.g., Indie Game / Monthly Pass', '如：游戏月卡 / 买断制游戏', '例：月額パス / インディーゲーム')}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Amount (CNY)', '金额 (CNY)', '金額 (CNY)')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  value={expAmt}
                  onChange={(e) => setExpAmt(e.target.value)}
                  placeholder="68"
                  required
                />
              </div>
            </div>
          )}

          {formTab === 'account' && (
            <div className="grid-4">
              <div>
                <label className="field-label">{t('Snapshot Date', '快照日期', '記録日')}</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">{t('Category', '类别 (8类规范)', 'カテゴリ')}</label>
                <select className="select" value={accCat} onChange={(e) => setAccCat(e.target.value)}>
                  {CANONICAL_CATS.map((c) => (
                    <option key={c} value={c}>
                      {catLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">{t('Institution', '机构', '金融機関')}</label>
                <input
                  className="input"
                  value={accInst}
                  onChange={(e) => setAccInst(e.target.value)}
                  placeholder={t('Bank / Wallet', '招商银行 / 支付宝', '銀行 / ウォレット')}
                  required
                />
              </div>
              <div>
                <label className="field-label">
                  {t('Account (last 4 only)', '账户名（仅尾号）', '口座名（下4桁のみ）')}
                </label>
                <input
                  className="input"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder={t('Checking 0001', '储蓄卡 6688 / 余额宝', '普通預金 0001')}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Balance', '原币余额', '残高（原通貨）')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  value={accBal}
                  onChange={(e) => setAccBal(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Currency', '币种', '通貨')}</label>
                <select
                  className="select"
                  value={accCur}
                  onChange={(e) => {
                    setAccCur(e.target.value);
                    setAccFx(e.target.value === 'USD' ? '6.72' : e.target.value === 'HKD' ? '0.86' : '1');
                  }}
                >
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="HKD">HKD</option>
                  <option value="JPY">JPY</option>
                </select>
              </div>
              <div>
                <label className="field-label">{t('FX Rate', '汇率 fx', '為替レート fx')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.0001"
                  value={accFx}
                  onChange={(e) => setAccFx(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Note', '备注', 'メモ')}</label>
                <input
                  className="input"
                  value={accNote}
                  onChange={(e) => setAccNote(e.target.value)}
                  placeholder={t('Optional', '选填', '任意')}
                />
              </div>
            </div>
          )}

          {formTab === 'invest' && (
            <div className="grid-4">
              <div>
                <label className="field-label">{t('Snapshot Date', '快照日期', '記録日')}</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">{t('Category', '类别', 'カテゴリ')}</label>
                <select className="select" value={invCat} onChange={(e) => setInvCat(e.target.value)}>
                  <option value="基金">{catLabel('基金')}</option>
                  <option value="股票">{catLabel('股票')}</option>
                  <option value="理财">{catLabel('理财')}</option>
                </select>
              </div>
              <div>
                <label className="field-label">{t('Broker', '渠道 / 券商', '証券会社')}</label>
                <input
                  className="input"
                  value={invInst}
                  onChange={(e) => setInvInst(e.target.value)}
                  placeholder={t('Demo Broker', '支付宝 / 券商', 'デモ証券')}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Holding Name', '标的名称', '銘柄名')}</label>
                <input
                  className="input"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder={t('Nasdaq-100 ETF / QQQ', '纳斯达克100 ETF / QQQ', 'NASDAQ-100 ETF / QQQ')}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Ticker (optional)', '代码（选填）', 'ティッカー（任意）')}</label>
                <input
                  className="input"
                  value={invCode}
                  onChange={(e) => setInvCode(e.target.value)}
                  placeholder="QQQ / VOO"
                />
              </div>
              <div>
                <label className="field-label">{t('Market Value', '原币市值', '時価評価額')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  value={invVal}
                  onChange={(e) => setInvVal(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{t('Cost Basis (optional)', '原币总成本（可选）', '取得原価（任意）')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  value={invCost}
                  onChange={(e) => setInvCost(e.target.value)}
                />
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">{t('Currency', '币种', '通貨')}</label>
                  <select
                    className="select"
                    value={invCur}
                    onChange={(e) => {
                      setInvCur(e.target.value);
                      setInvFx(e.target.value === 'USD' ? '6.72' : e.target.value === 'HKD' ? '0.86' : '1');
                    }}
                  >
                    <option value="CNY">CNY</option>
                    <option value="USD">USD</option>
                    <option value="HKD">HKD</option>
                    <option value="JPY">JPY</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">fx</label>
                  <input
                    className="input"
                    type="number"
                    step="0.0001"
                    value={invFx}
                    onChange={(e) => setInvFx(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            {formTab === 'invest' ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                <input type="checkbox" checked={invDca} onChange={(e) => setInvDca(e.target.checked)} />
                {t(
                  'Also record as Disciplined DCA (Discipline +25 XP)',
                  '同时记为一次「按纪律定投」（Discipline +25 XP）',
                  '同時に規律積立として記録（Discipline +25 XP）'
                )}
              </label>
            ) : (
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {t(
                  'Writes strictly to your separate private finance repo — never exposes raw balances in your main life repo.',
                  '所有改动直接写回独立私有财务仓，不将金额明文写入主仓 git 历史',
                  '変更は独立した資産プライベートリポにのみ追記され、メインリポの履歴に金額は残りません。'
                )}
              </span>
            )}
            <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
              {busy
                ? t('Saving...', '写入并重算中...', '保存・再計算中...')
                : t('Append & Sync Live', '追加写入并实时更新', '追記して即時反映')}
            </button>
          </div>
          {msg && <div style={{ color: 'var(--good)', fontSize: 12.5, fontWeight: 600 }}>{msg}</div>}
          {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}
        </form>
      </section>

      {/* Holdings & Accounts Tables */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('TOP HOLDINGS', 'TOP HOLDINGS · 投资持仓明细', 'TOP HOLDINGS · 保有投資明細')}
            </h3>
            <span className="card-sub">
              {t(
                `${finance.top_holdings.length} positions`,
                `共 ${finance.top_holdings.length} 项`,
                `計 ${finance.top_holdings.length} 銘柄`
              )}
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table-clean">
              <thead>
                <tr>
                  <th>{t('Holding', '标的', '銘柄')}</th>
                  <th>{t('Broker', '渠道', '証券')}</th>
                  <th>{t('Value (CNY)', '折人民币', '評価額')}</th>
                  <th>{t('P&L', '盈亏', '損益')}</th>
                </tr>
              </thead>
              <tbody>
                {finance.top_holdings.map((h, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {localizeText(h.name, lang)}{' '}
                        {h.is_us_index && (
                          <span className="pill pill-primary">{t('US Index', '美股宽基', '米国指数')}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {h.code || catLabel(h.category)} · {h.currency}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--ink-dim)' }}>{localizeText(h.institution, lang)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{fmtMoney(h.value, privacy)}</td>
                    <td
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        color:
                          h.pnl == null
                            ? 'var(--ink-muted)'
                            : h.pnl >= 0
                            ? lang === 'en'
                              ? 'var(--good)'
                              : '#E03131'
                            : lang === 'en'
                            ? 'var(--danger)'
                            : '#2F9E44',
                      }}
                    >
                      {h.pnl_pct == null ? '—' : `${h.pnl_pct >= 0 ? '+' : ''}${h.pnl_pct}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('ACCOUNTS · CASH & LIQUID', 'ACCOUNTS · 现金与活期账户', 'ACCOUNTS · 現金・普通口座')}
              {estimate && t(' · historical snapshot', ' · 历史快照', ' · 過去の記録')}
            </h3>
            <span className="card-sub">
              {t(
                `${finance.accounts.length} accounts`,
                `共 ${finance.accounts.length} 个账户`,
                `計 ${finance.accounts.length} 口座`
              )}
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table-clean">
              <thead>
                <tr>
                  <th>{t('Institution / Account', '机构 / 账户', '機関 / 口座')}</th>
                  <th>{t('Category', '类别', 'カテゴリ')}</th>
                  <th>{t('Date', '日期', '日付')}</th>
                  <th>{t('Value (CNY)', '折人民币', '残高')}</th>
                </tr>
              </thead>
              <tbody>
                {finance.accounts.map((a, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {localizeText(a.institution, lang)} · {localizeText(a.name, lang)}
                      </div>
                      {a.note && (
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{localizeText(a.note, lang)}</div>
                      )}
                    </td>
                    <td>
                      <span className="pill pill-muted">{catLabel(a.category)}</span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{a.date}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{fmtMoney(a.value, privacy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
