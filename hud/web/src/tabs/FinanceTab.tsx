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
import { api, fmtMoney, fmtShortMoney } from '../api';
import { HudState } from '../types';

const CANONICAL_CATS = ['银行存款', '支付宝', '微信', '现金', '理财', '基金', '股票', '其他'];

interface Props {
  state: HudState;
  privacy: boolean;
  onUpdated: (state: HudState) => void;
}

export const FinanceTab: React.FC<Props> = ({ state, privacy, onUpdated }) => {
  const { finance, today } = state;
  const gb = finance.game_budget;

  // Interactive Runway Simulator
  const [simExpense, setSimExpense] = useState<number>(finance.runway.monthly_essential_expense_cny);
  const simMonths = simExpense > 0 ? finance.defensive_liquid / simExpense : 0;
  const simStrictMonths = simExpense > 0 ? finance.strict_cash / simExpense : 0;

  // Direct Append Forms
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

  const saveRunwayExpense = async () => {
    setBusy(true);
    try {
      const res = await api.patchBaselines({
        monthly_essential_expense_cny: simExpense,
        monthly_essential_expense_calibrated: true,
      });
      onUpdated(res.state);
      setMsg(`已校准月度必要支出为 ¥${simExpense.toLocaleString()}/月`);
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
        setMsg('已写入 personal-finance/data/expenses.csv 并同步更新游戏预算血条');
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
        setMsg(res.inserted ? '已追加到 personal-finance/data/accounts.csv 并重生成财务看板' : res.message || '跳过重复行');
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
          note: invNote.trim() || (invDca ? '定投' : ''),
        });
        onUpdated(res.state);
        setMsg(res.inserted ? '已追加到 personal-finance/data/investments.csv 并实时联动看板' : res.message || '跳过重复行');
        if (res.inserted) {
          setInvVal('');
          setInvCost('');
          setInvNote('');
        }
      }
    } catch (ex: any) {
      setErr(ex.message || '写入失败');
    } finally {
      setBusy(false);
    }
  };

  const pnlColor = finance.total_pnl >= 0 ? '#E03131' : '#2F9E44';
  const gbColor = gb.status === 'danger' ? 'var(--danger)' : gb.status === 'warn' ? 'var(--gold)' : 'var(--good)';

  return (
    <div className="stack">
      {/* Top 4 KPI Tiles */}
      <div className="grid-4">
        <div className="hud-card">
          <div className="kpi-label">总资产 ({finance.latest_date || '无快照'})</div>
          <div className="kpi-val" style={{ color: 'var(--primary)' }}>
            {privacy ? finance.tier || 'MASKED' : fmtMoney(finance.total_assets, false)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            {finance.connected ? `已直连 personal-finance (${finance.snapshot_dates.length} 次快照)` : '未检测到 ../personal-finance'}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">防守流动性（现金 + T+0理财）</div>
          <div className="kpi-val" style={{ color: 'var(--good)' }}>
            {fmtMoney(finance.defensive_liquid, privacy)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            纯现金/活期 {fmtShortMoney(finance.strict_cash, privacy)}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">投资市值 / 累计盈亏</div>
          <div className="kpi-val">{fmtMoney(finance.total_invest, privacy)}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: pnlColor, marginTop: 4, fontFamily: 'var(--font-mono)' }}>
            {privacy
              ? `${finance.total_pnl_pct >= 0 ? '+' : ''}${finance.total_pnl_pct}%`
              : `${finance.total_pnl >= 0 ? '+' : ''}${fmtMoney(finance.total_pnl, false)} (${finance.total_pnl_pct >= 0 ? '+' : ''}${finance.total_pnl_pct}%)`}
          </div>
        </div>

        <div className="hud-card">
          <div className="kpi-label">自由缓冲月数（不上班可撑）</div>
          <div className="kpi-val" style={{ color: 'var(--gold)' }}>
            {simMonths.toFixed(1)} <span style={{ fontSize: 14 }}>个月</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
            纯现金口径 {simStrictMonths.toFixed(1)} 个月
          </div>
        </div>
      </div>

      {/* Interactive Runway Simulator + Game Budget Blood Bar */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">RUNWAY SIMULATOR · 自由底气模拟器</h3>
            <span className="pill pill-gold">{finance.runway.calibrated ? '已校准' : '待校准估算'}</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-dim)', marginBottom: 10 }}>
            把裁员或裸辞焦虑变成具体数字：防守流动资产 ÷ 月度必要生活支出。拖动下方滑块实时测算：
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', marginBottom: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700 }}>假设月度必要支出</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 800, color: 'var(--primary)' }}>
              ¥{simExpense.toLocaleString()} / 月 → 可撑 {simMonths.toFixed(1)} 个月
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>范围 ¥1,500 ~ ¥15,000</span>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={saveRunwayExpense}>
              保存为我的基准月支出
            </button>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">FOUR GATES · 本月游戏充值血条 ({gb.month})</h3>
            <span className={`pill ${gb.status === 'danger' ? 'pill-danger' : gb.status === 'warn' ? 'pill-gold' : 'pill-good'}`}>
              已用 {gb.used_pct}%
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', fontFamily: 'var(--font-mono)', fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
            <span style={{ color: gbColor }}>{fmtMoney(gb.spent_cny, privacy)}</span>
            <span style={{ color: 'var(--ink-muted)' }}>硬顶 ¥{gb.cap_cny.toLocaleString()} / 月（不滚存）</span>
          </div>
          <div className="bar-track" style={{ height: 14 }}>
            <div className="bar-fill" style={{ width: `${Math.min(100, gb.used_pct)}%`, background: gbColor }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 8px', fontSize: 12, color: 'var(--ink-dim)', marginTop: 10 }}>
            <span>本月剩余额度：{fmtMoney(gb.remaining_cny, privacy)}</span>
            <span>24h 冷静期累计省下：{fmtMoney(gb.cooldown_saved_total_cny, privacy)}（{gb.cooldown_count} 次）</span>
          </div>
          {gb.entries.length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12, color: 'var(--ink-muted)' }}>
              最近流水：{gb.entries.slice(0, 3).map((x) => `${x.date} ${x.item} ${fmtMoney(x.amount_cny, privacy)}`).join(' · ')}
            </div>
          )}
        </section>
      </div>

      {/* Allocation Donut + Net Worth Trend */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">ALLOCATION · 资产结构分布</h3>
            <span className="card-sub">与 personal-finance 口径 100% 一致</span>
          </div>
          <div className="alloc-grid">
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={finance.allocation.filter((x) => x.value > 0)}
                    dataKey="value"
                    nameKey="category"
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
                    contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border-strong)', color: 'var(--ink)' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              {finance.allocation.map((a) => (
                <div key={a.category} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: a.color }} />
                    {a.category}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    <strong>{a.pct === 0 && a.value > 0 ? '<0.1%' : `${a.pct}%`}</strong>{' '}
                    <span style={{ color: 'var(--ink-muted)' }}>{fmtShortMoney(a.value, privacy)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">NET WORTH TREND · 总资产快照走势</h3>
            <span className="card-sub">按账户前向填充，分批上传不掉数</span>
          </div>
          {finance.trend.length <= 1 ? (
            <div className="muted-gap">
              目前有 {finance.trend.length} 个快照日（{finance.latest_date || '无'}）。通过下方表单或在 personal-finance 追加下一次月度快照后，这里会自动绘出总资产 / 现金 / 投资三线走势。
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
                  <Area type="monotone" dataKey="total" name="总资产" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.22} strokeWidth={2.5} />
                  <Area type="monotone" dataKey="invest" name="投资" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.14} strokeWidth={2} />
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', marginBottom: 4 }}>
              <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                {finance.discipline.non_index_count === 0 ? (
                  <CheckCircle2 size={14} style={{ color: 'var(--good)' }} />
                ) : (
                  <ShieldAlert size={14} style={{ color: 'var(--gold)' }} />
                )}
                投资纪律核验（只买美股宽基 · 定投不择时）
              </span>
              <span className="pill pill-primary">美股宽基占投资 {finance.discipline.us_index_pct_of_invest}%</span>
            </div>
            <div style={{ color: 'var(--ink-dim)' }}>
              美股宽基市值 {fmtShortMoney(finance.discipline.us_index_cny, privacy)} · 非宽基/历史留存标的 {finance.discipline.non_index_count} 只 · 已记定投 {finance.discipline.dca_count} 次
            </div>
          </div>
        </section>
      </div>

      {/* Dual-Repo Direct Append Form */}
      <section className="hud-card">
        <div className="card-head">
          <div>
            <h3 className="card-title">DUAL-REPO SYNC · 直接记账写入 personal-finance</h3>
            <div className="card-sub">
              遵守 personal-finance/AGENTS.md 红线（只追加、原币+fx、幂等查重、自动重生成 README 与 SVG 图表，并实时刷新本看板）
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className={`btn btn-sm ${formTab === 'expense' ? 'btn-primary' : ''}`} onClick={() => setFormTab('expense')}>
              + 游戏充值 / 支出
            </button>
            <button className={`btn btn-sm ${formTab === 'account' ? 'btn-primary' : ''}`} onClick={() => setFormTab('account')}>
              + 追加现金账户
            </button>
            <button className={`btn btn-sm ${formTab === 'invest' ? 'btn-primary' : ''}`} onClick={() => setFormTab('invest')}>
              + 追加投资持仓
            </button>
          </div>
        </div>

        <form onSubmit={submitFinanceForm} className="stack" style={{ gap: 10 }}>
          {formTab === 'expense' && (
            <div className="grid-4">
              <div>
                <label className="field-label">日期</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">类别</label>
                <select className="select" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
                  <option value="游戏充值">游戏充值（计入1000元硬顶）</option>
                  <option value="日常消费">日常消费</option>
                  <option value="体验与放松">体验与放松</option>
                </select>
              </div>
              <div>
                <label className="field-label">项目名</label>
                <input className="input" value={expItem} onChange={(e) => setExpItem(e.target.value)} placeholder="如：游戏月卡 / 买断制游戏" required />
              </div>
              <div>
                <label className="field-label">金额 (CNY)</label>
                <input className="input" type="number" step="0.01" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder="68" required />
              </div>
            </div>
          )}

          {formTab === 'account' && (
            <div className="grid-4">
              <div>
                <label className="field-label">快照日期</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">类别 (8类规范)</label>
                <select className="select" value={accCat} onChange={(e) => setAccCat(e.target.value)}>
                  {CANONICAL_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">机构</label>
                <input className="input" value={accInst} onChange={(e) => setAccInst(e.target.value)} placeholder="招商银行 / 支付宝" required />
              </div>
              <div>
                <label className="field-label">账户名（仅尾号）</label>
                <input className="input" value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="储蓄卡 6688 / 余额宝" required />
              </div>
              <div>
                <label className="field-label">原币余额</label>
                <input className="input" type="number" step="0.01" value={accBal} onChange={(e) => setAccBal(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">币种</label>
                <select className="select" value={accCur} onChange={(e) => { setAccCur(e.target.value); setAccFx(e.target.value === 'USD' ? '6.72' : e.target.value === 'HKD' ? '0.86' : '1'); }}>
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="HKD">HKD</option>
                </select>
              </div>
              <div>
                <label className="field-label">汇率 fx (1外币=?人民币)</label>
                <input className="input" type="number" step="0.0001" value={accFx} onChange={(e) => setAccFx(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">备注</label>
                <input className="input" value={accNote} onChange={(e) => setAccNote(e.target.value)} placeholder="选填" />
              </div>
            </div>
          )}

          {formTab === 'invest' && (
            <div className="grid-4">
              <div>
                <label className="field-label">快照日期</label>
                <input className="input" type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">类别</label>
                <select className="select" value={invCat} onChange={(e) => setInvCat(e.target.value)}>
                  <option value="基金">基金</option>
                  <option value="股票">股票</option>
                  <option value="理财">理财</option>
                </select>
              </div>
              <div>
                <label className="field-label">渠道 / 券商</label>
                <input className="input" value={invInst} onChange={(e) => setInvInst(e.target.value)} placeholder="支付宝 / 平安证券" required />
              </div>
              <div>
                <label className="field-label">标的名称</label>
                <input className="input" value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="纳斯达克100 ETF / QQQ" required />
              </div>
              <div>
                <label className="field-label">代码（选填）</label>
                <input className="input" value={invCode} onChange={(e) => setInvCode(e.target.value)} placeholder="QQQ / 513100" />
              </div>
              <div>
                <label className="field-label">原币市值</label>
                <input className="input" type="number" step="0.01" value={invVal} onChange={(e) => setInvVal(e.target.value)} required />
              </div>
              <div>
                <label className="field-label">原币总成本（可选）</label>
                <input className="input" type="number" step="0.01" value={invCost} onChange={(e) => setInvCost(e.target.value)} placeholder="市值 - 持有收益" />
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">币种</label>
                  <select className="select" value={invCur} onChange={(e) => { setInvCur(e.target.value); setInvFx(e.target.value === 'USD' ? '6.72' : e.target.value === 'HKD' ? '0.86' : '1'); }}>
                    <option value="CNY">CNY</option>
                    <option value="USD">USD</option>
                    <option value="HKD">HKD</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">fx</label>
                  <input className="input" type="number" step="0.0001" value={invFx} onChange={(e) => setInvFx(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            {formTab === 'invest' ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                <input type="checkbox" checked={invDca} onChange={(e) => setInvDca(e.target.checked)} />
                同时记为一次「按纪律定投」（Discipline +25 XP）
              </label>
            ) : (
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                所有改动直接写回同级私有仓 personal-finance，不将金额明文写入 my-life git 历史
              </span>
            )}
            <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
              {busy ? '写入并重算中...' : '追加写入并实时更新'}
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
            <h3 className="card-title">TOP HOLDINGS · 投资持仓明细</h3>
            <span className="card-sub">共 {finance.top_holdings.length} 项</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table-clean">
              <thead>
                <tr>
                  <th>标的</th>
                  <th>渠道</th>
                  <th>折人民币</th>
                  <th>盈亏</th>
                </tr>
              </thead>
              <tbody>
                {finance.top_holdings.map((h, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {h.name} {h.is_us_index && <span className="pill pill-primary">美股宽基</span>}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {h.code || h.category} · {h.currency}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--ink-dim)' }}>{h.institution}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{fmtMoney(h.value, privacy)}</td>
                    <td
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        color: h.pnl == null ? 'var(--ink-muted)' : h.pnl >= 0 ? '#E03131' : '#2F9E44',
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
            <h3 className="card-title">ACCOUNTS · 现金与活期账户</h3>
            <span className="card-sub">共 {finance.accounts.length} 个账户</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table-clean">
              <thead>
                <tr>
                  <th>机构 / 账户</th>
                  <th>类别</th>
                  <th>日期</th>
                  <th>折人民币</th>
                </tr>
              </thead>
              <tbody>
                {finance.accounts.map((a, i) => (
                  <tr key={i}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {a.institution} · {a.name}
                      </div>
                      {a.note && <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{a.note}</div>}
                    </td>
                    <td>
                      <span className="pill pill-muted">{a.category}</span>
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
