/**
 * Verbatim TypeScript port of hud/server/finance.py (matching personal-finance/scripts/build_readme.py).
 *
 * - 8 canonical categories
 * - forward-fill per account key across snapshot dates
 * - original currency + per-row fx conversion to CNY
 * - cost_total priority over units * cost_price
 * - strictly append-only CSV writes with idempotent duplicate checks
 */

export const CATS: Array<[string, string]> = [
  ['银行存款', '#3B5BDB'],
  ['支付宝', '#15AABF'],
  ['微信', '#2F9E44'],
  ['现金', '#868E96'],
  ['理财', '#F59F00'],
  ['基金', '#E8590C'],
  ['股票', '#AE3EC9'],
  ['其他', '#ADB5BD'],
];
const COLOR: Record<string, string> = Object.fromEntries(CATS);
export const CAT_ORDER = CATS.map(([c]) => c);
const STRICT_CASH_CATS = new Set(['银行存款', '支付宝', '微信', '现金']);
const DEFENSIVE_CATS = new Set(['银行存款', '支付宝', '微信', '现金', '理财']);
const RATES: Record<string, number> = { CNY: 1.0, USD: 6.72, HKD: 0.86 };

export const ACCOUNTS_HEADER = ['date', 'category', 'institution', 'account_name', 'balance', 'currency', 'fx', 'note'];
export const INVESTMENTS_HEADER = [
  'date', 'category', 'institution', 'name', 'code',
  'units', 'cost_price', 'cost_total', 'price', 'market_value',
  'currency', 'fx', 'note',
];
export const EXPENSES_HEADER = ['date', 'category', 'item', 'amount', 'currency', 'fx', 'note', 'ref_id'];

const US_BROAD_INDEX_RE =
  /(纳指|纳斯达克|标普|SP500|S&P|QQQ|QQQM|SPY|VOO|IVV|513100|513500|159941|159655|040046|050025|270042|016532)/i;

function roundN(val: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((val + Number.EPSILON) * f) / f;
}

function num(v: any, fallback = 0): number {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(String(v).replace(/,/g, '').replace(/¥/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}

function numOrNull(v: any): number | null {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(String(v).replace(/,/g, '').replace(/¥/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

function normCat(c: string): string {
  const s = (c || '').trim();
  return s in COLOR ? s : '其他';
}

function fxOf(row: Record<string, any>): [string, number] {
  const cur = String(row.currency || 'CNY').trim().toUpperCase() || 'CNY';
  const parsed = Number(row.fx || 0);
  const fx = Number.isFinite(parsed) && parsed > 0 ? parsed : (RATES[cur] ?? 1.0);
  return [cur, fx];
}

export function parseCsv(text: string | undefined): Array<Record<string, string>> {
  if (!text) return [];
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (!cells.some((c) => c.trim())) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = (cells[c] ?? '').trim();
    }
    out.push(obj);
  }
  return out;
}

function csvCell(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function appendCsvLine(existing: string | undefined, header: string[], cells: string[]): string {
  const line = cells.map(csvCell).join(',');
  if (!existing || !existing.trim()) {
    return `${header.join(',')}\n${line}\n`;
  }
  const base = existing.endsWith('\n') ? existing : `${existing}\n`;
  return `${base}${line}\n`;
}

// Non-posting observations and reminders. Last row per ref_id wins.
function cashflow(csv: string | undefined, today: string) {
  const latest = new Map<string, Record<string, string>>();
  for (const r of parseCsv(csv)) {
    if (r.ref_id && r.date && r.date <= today) latest.set(r.ref_id, r);
  }
  let estimate: { date: string; amount_cny: number } | null = null;
  let pending: { date: string; label: string } | null = null;
  const reminders = [];
  for (const r of latest.values()) {
    if (r.status !== 'open') continue;
    if (r.kind === 'game_pending') {
      if (!pending || r.date >= pending.date) pending = { date: r.date, label: r.label || '' };
      continue;
    }
    const amount = numOrNull(r.amount), fx = num(r.fx);
    const value = r.currency && amount !== null && amount >= 0 && fx > 0 && Number.isFinite(amount * fx)
      ? roundN(amount * fx) : null;
    if (r.kind === 'cash_estimate' && value !== null && (!estimate || r.date >= estimate.date)) {
      estimate = { date: r.date, amount_cny: value };
    } else if (['payday', 'bill'].includes(r.kind) && r.due_date) {
      if (r.kind === 'payday' && r.due_date < today) continue;
      reminders.push({ kind: r.kind, date: r.due_date, label: r.label || '', amount_cny: value });
    }
  }
  reminders.sort((a, b) => a.date.localeCompare(b.date));
  return { estimate, game_pending: pending, reminders };
}

export function loadFinanceState(
  pfFiles: Map<string, string>,
  pfConnected: boolean,
  repoLabel: string | null,
  config: Record<string, any>,
  mylifeEvents: Array<Record<string, any>>,
  todayIso: string
): Record<string, any> {
  const baselines = config.baselines || {};
  const monthlyExpense = Number(baselines.monthly_essential_expense_cny || 5000);
  const monthlyExpenseCalibrated = Boolean(baselines.monthly_essential_expense_calibrated);
  const gameCap = Number(baselines.game_monthly_cap_cny || 1000);
  const curMonth = todayIso.slice(0, 7);

  const gameEntries: Array<Record<string, any>> = [];
  const seenRefs = new Set<string>();

  if (pfConnected) {
    for (const r of parseCsv(pfFiles.get('data/expenses.csv'))) {
      const d = r.date || '';
      const cat = r.category || '';
      const [, fx] = fxOf(r);
      const amtCny = num(r.amount) * fx;
      const refId = r.ref_id || `pf:${d}:${cat}:${r.item || ''}:${amtCny.toFixed(2)}`;
      if (cat.includes('游戏')) {
        seenRefs.add(refId);
        gameEntries.push({
          id: refId,
          date: d,
          item: r.item || '游戏充值',
          amount_cny: roundN(amtCny, 2),
          note: r.note || '',
          source: 'personal-finance',
        });
      }
    }
  }

  let cooldownSavedMonth = 0;
  let cooldownSavedTotal = 0;
  let cooldownCount = 0;
  const dcaEvents: Array<Record<string, any>> = [];

  for (const ev of mylifeEvents) {
    const etype = String(ev.type || '');
    const d = String(ev.date || '').slice(0, 10);
    if (etype === 'game_topup') {
      const refId = String(ev.meta?.ref_id || ev.id || '');
      if (refId && seenRefs.has(refId)) continue;
      const amt = num(ev.value);
      if (refId) seenRefs.add(refId);
      gameEntries.push({
        id: refId || `ml:${d}:${amt}`,
        date: d,
        item: ev.note || '游戏充值',
        amount_cny: roundN(amt, 2),
        note: ev.note || '',
        source: 'my-life',
      });
    } else if (etype === 'cooldown_saved') {
      const amt = num(ev.value);
      cooldownCount += 1;
      cooldownSavedTotal += amt;
      if (d.startsWith(curMonth)) cooldownSavedMonth += amt;
    } else if (etype === 'finance_dca') {
      dcaEvents.push(ev);
    }
  }

  gameEntries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const gameSpentMonth = roundN(
    gameEntries.filter((x) => String(x.date).startsWith(curMonth)).reduce((s, x) => s + x.amount_cny, 0),
    2
  );
  const gameRemaining = roundN(Math.max(0, gameCap - gameSpentMonth), 2);
  const gameUsedPct = roundN(gameCap > 0 ? (gameSpentMonth / gameCap) * 100 : 0, 1);

  const flow = cashflow(pfConnected ? pfFiles.get('data/cashflow.csv') : undefined, todayIso);
  const complete = !flow.game_pending?.date.startsWith(curMonth) && gameEntries.some(x => x.date.startsWith(curMonth));
  const budgetStatus = complete ? (gameUsedPct >= 90 ? 'danger' : gameUsedPct >= 70 ? 'warn' : 'safe') : 'unknown';

  if (!pfConnected) {
    return {
      connected: false,
      repo_path: null,
      latest_date: null,
      snapshot_dates: [],
      total_assets: 0,
      total_cash: 0,
      strict_cash: 0,
      defensive_liquid: 0,
      total_invest: 0,
      total_cost: 0,
      total_pnl: 0,
      total_pnl_pct: 0,
      delta_cny: 0,
      delta_pct: 0,
      allocation: [],
      trend: [],
      top_holdings: [],
      accounts: [],
      runway: {
        months: 0,
        strict_months: 0,
        monthly_essential_expense_cny: monthlyExpense,
        calibrated: monthlyExpenseCalibrated,
      },
      discipline: {
        us_index_cny: 0,
        us_index_pct_of_invest: 0,
        non_index_count: 0,
        non_index_items: [],
        dca_count: dcaEvents.length,
        dca_months: Array.from(new Set(dcaEvents.map((e) => String(e.date || '').slice(0, 7)).filter(Boolean))).sort(),
      },
      cashflow: flow,
      game_budget: {
        recorded_cny: gameSpentMonth,
        month: curMonth,
        cap_cny: gameCap,
        spent_cny: complete ? gameSpentMonth : null,
        remaining_cny: complete ? gameRemaining : null,
        used_pct: complete ? gameUsedPct : null,
        status: budgetStatus,
        entries: gameEntries.slice(0, 20),
        cooldown_count: cooldownCount,
        cooldown_saved_month_cny: roundN(cooldownSavedMonth, 2),
        cooldown_saved_total_cny: roundN(cooldownSavedTotal, 2),
      },
    };
  }

  const rows: Array<Record<string, any>> = [];
  for (const r of parseCsv(pfFiles.get('data/accounts.csv'))) {
    const d = r.date || '';
    if (!d) continue;
    const category = normCat(r.category || '');
    const [cur, fx] = fxOf(r);
    const native = num(r.balance);
    rows.push({
      date: d,
      kind: 'cash',
      category,
      institution: r.institution || category,
      name: r.account_name || '—',
      code: '',
      native,
      currency: cur,
      fx,
      value: native * fx,
      cost: null,
      key: `cash|${category}|${r.institution || ''}|${r.account_name || ''}`,
      note: r.note || '',
    });
  }

  for (const r of parseCsv(pfFiles.get('data/investments.csv'))) {
    const d = r.date || '';
    if (!d) continue;
    const category = normCat(r.category || '');
    const [cur, fx] = fxOf(r);
    const units = num(r.units);
    const costPrice = num(r.cost_price);
    const costTotal = num(r.cost_total);
    let native = num(r.market_value);
    if (native === 0 && units && num(r.price)) {
      native = units * num(r.price);
    }
    const costNative = costTotal || (costPrice ? units * costPrice : 0);
    rows.push({
      date: d,
      kind: 'invest',
      category,
      institution: r.institution || '',
      name: r.name || '—',
      code: r.code || '',
      native,
      currency: cur,
      fx,
      value: native * fx,
      units,
      cost: costNative > 0 ? costNative * fx : null,
      cost_native: costNative,
      key: `invest|${category}|${r.institution || ''}|${r.code || r.name || ''}`,
      note: r.note || '',
    });
  }

  // Stable sort by date ascending
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const latest = new Map<string, Record<string, any>>();
  for (const r of rows) latest.set(r.key, r);

  const dates = Array.from(new Set(rows.map((r) => r.date))).sort();
  const perDate = dates.map((d) => {
    const seen = new Map<string, Record<string, any>>();
    for (const r of rows) {
      if (r.date <= d) seen.set(r.key, r);
    }
    const vals = Array.from(seen.values());
    return {
      date: d,
      total: roundN(vals.reduce((s, x) => s + x.value, 0), 2),
      invest: roundN(vals.filter((x) => x.kind === 'invest').reduce((s, x) => s + x.value, 0), 2),
      cash: roundN(vals.filter((x) => x.kind === 'cash').reduce((s, x) => s + x.value, 0), 2),
    };
  });

  const positions = Array.from(latest.values());
  const totalAssets = roundN(positions.reduce((s, p) => s + p.value, 0), 2);
  const totalCash = roundN(positions.filter((p) => p.kind === 'cash').reduce((s, p) => s + p.value, 0), 2);
  const totalInvest = roundN(positions.filter((p) => p.kind === 'invest').reduce((s, p) => s + p.value, 0), 2);
  const strictCash = roundN(positions.filter((p) => STRICT_CASH_CATS.has(p.category)).reduce((s, p) => s + p.value, 0), 2);
  const defensiveLiquid = roundN(positions.filter((p) => DEFENSIVE_CATS.has(p.category)).reduce((s, p) => s + p.value, 0), 2);

  const costed = positions.filter((p) => p.cost !== null);
  const totalCost = roundN(costed.reduce((s, p) => s + p.cost, 0), 2);
  const costedVal = roundN(costed.reduce((s, p) => s + p.value, 0), 2);
  const totalPnl = roundN(costedVal - totalCost, 2);
  const totalPnlPct = roundN(totalCost > 0 ? (totalPnl / totalCost) * 100 : 0, 2);

  let deltaCny = 0;
  let deltaPct = 0;
  if (perDate.length >= 2) {
    const prevTotal = perDate[perDate.length - 2].total;
    deltaCny = roundN(totalAssets - prevTotal, 2);
    deltaPct = roundN(prevTotal > 0 ? (deltaCny / prevTotal) * 100 : 0, 2);
  }

  const catSums: Record<string, number> = {};
  for (const p of positions) {
    catSums[p.category] = (catSums[p.category] || 0) + p.value;
  }
  const allocation = CAT_ORDER.map((cat) => {
    const val = roundN(catSums[cat] || 0, 2);
    return {
      category: cat,
      color: COLOR[cat],
      value: val,
      pct: roundN(totalAssets > 0 ? (val / totalAssets) * 100 : 0, 1),
    };
  }).filter((a) => Math.abs(a.value) > 0.01);

  const investPositions = positions.filter((p) => p.kind === 'invest').sort((a, b) => b.value - a.value);
  const topHoldings: Array<Record<string, any>> = [];
  let usIndexCny = 0;
  const nonIndexItems: Array<Record<string, any>> = [];

  for (const p of investPositions) {
    const pnl = p.cost !== null ? roundN(p.value - p.cost, 2) : null;
    const pnlPct = pnl !== null && p.cost ? roundN((pnl / p.cost) * 100, 2) : null;
    const isUsIndex = US_BROAD_INDEX_RE.test(`${p.name} ${p.code} ${p.note}`);
    if (isUsIndex) {
      usIndexCny += p.value;
    } else if ((p.category === '基金' || p.category === '股票') && p.value > 0) {
      nonIndexItems.push({
        name: p.name,
        code: p.code,
        category: p.category,
        institution: p.institution,
        value: roundN(p.value, 2),
      });
    }
    topHoldings.push({
      date: p.date,
      category: p.category,
      institution: p.institution,
      name: p.name,
      code: p.code,
      currency: p.currency,
      native: roundN(p.native, 2),
      fx: p.fx,
      value: roundN(p.value, 2),
      cost: p.cost !== null ? roundN(p.cost, 2) : null,
      pnl,
      pnl_pct: pnlPct,
      is_us_index: isUsIndex,
      note: p.note,
    });
  }

  const cashAccounts = positions
    .filter((p) => p.kind === 'cash')
    .sort((a, b) => b.value - a.value)
    .map((p) => ({
      date: p.date,
      category: p.category,
      institution: p.institution,
      name: p.name,
      currency: p.currency,
      native: roundN(p.native, 2),
      fx: p.fx,
      value: roundN(p.value, 2),
      note: p.note,
    }));

  const latestCash = positions.filter(p => STRICT_CASH_CATS.has(p.category))
    .reduce((d, p) => p.date > d ? p.date : d, '');
  if (flow.estimate && latestCash >= flow.estimate.date) flow.estimate = null;
  const runwayMonths = monthlyExpense > 0 ? roundN((flow.estimate?.amount_cny ?? defensiveLiquid) / monthlyExpense, flow.estimate ? 2 : 1) : 0;
  const strictRunwayMonths = monthlyExpense > 0 ? roundN((flow.estimate?.amount_cny ?? strictCash) / monthlyExpense, flow.estimate ? 2 : 1) : 0;

  let tier = 'TIER 0';
  if (totalAssets >= 1_000_000) tier = 'TIER V · MILLION+';
  else if (totalAssets >= 500_000) tier = 'TIER IV · HALF-M';
  else if (totalAssets >= 200_000) tier = 'TIER III · FORTRESS';
  else if (totalAssets >= 100_000) tier = 'TIER II · BASELINE';
  else if (totalAssets > 0) tier = 'TIER I · STARTER';

  return {
    connected: true,
    repo_path: repoLabel || 'github:personal-finance',
    latest_date: dates.length ? dates[dates.length - 1] : null,
    snapshot_dates: dates,
    tier,
    total_assets: totalAssets,
    total_cash: totalCash,
    strict_cash: strictCash,
    defensive_liquid: defensiveLiquid,
    total_invest: totalInvest,
    total_cost: totalCost,
    total_pnl: totalPnl,
    total_pnl_pct: totalPnlPct,
    delta_cny: deltaCny,
    delta_pct: deltaPct,
    allocation,
    trend: perDate,
    top_holdings: topHoldings.slice(0, 15),
    accounts: cashAccounts,
    runway: {
      months: runwayMonths,
      strict_months: strictRunwayMonths,
      monthly_essential_expense_cny: monthlyExpense,
      calibrated: monthlyExpenseCalibrated,
    },
    discipline: {
      us_index_cny: roundN(usIndexCny, 2),
      us_index_pct_of_invest: roundN(totalInvest > 0 ? (usIndexCny / totalInvest) * 100 : 0, 1),
      non_index_count: nonIndexItems.length,
      non_index_items: nonIndexItems.slice(0, 10),
      dca_count: dcaEvents.length,
      dca_months: Array.from(new Set(dcaEvents.map((e) => String(e.date || '').slice(0, 7)).filter(Boolean))).sort(),
    },
    cashflow: flow,
    game_budget: {
      recorded_cny: gameSpentMonth,
      month: curMonth,
      cap_cny: gameCap,
      spent_cny: complete ? gameSpentMonth : null,
      remaining_cny: complete ? gameRemaining : null,
      used_pct: complete ? gameUsedPct : null,
      status: budgetStatus,
      entries: gameEntries.slice(0, 25),
      cooldown_count: cooldownCount,
      cooldown_saved_month_cny: roundN(cooldownSavedMonth, 2),
      cooldown_saved_total_cny: roundN(cooldownSavedTotal, 2),
    },
  };
}

export function appendAccountCsv(
  existingCsv: string | undefined,
  payload: Record<string, any>,
  todayIso: string
): { inserted: boolean; duplicate: boolean; message?: string; newCsv?: string; row?: Record<string, any> } {
  const d = String(payload.date || todayIso).slice(0, 10);
  const category = String(payload.category || '').trim();
  if (!(category in COLOR)) {
    throw new Error(`非法类别 '${category}'，必须是 ${CAT_ORDER.join('/')} 之一`);
  }
  const institution = String(payload.institution || '').trim();
  const accountName = String(payload.account_name || '').trim();
  if (!institution || !accountName) throw new Error('institution 与 account_name 不能为空');
  const balance = numOrNull(payload.balance);
  if (balance === null) throw new Error('balance 必须是有效数字');
  const [cur, fx] = fxOf(payload);
  const note = String(payload.note || '').trim();

  const existing = parseCsv(existingCsv);
  const forceAmend = Boolean(payload.allow_amend);
  if (
    !forceAmend &&
    existing.some(
      (r) =>
        r.date === d &&
        r.category === category &&
        r.institution === institution &&
        r.account_name === accountName
    )
  ) {
    return {
      inserted: false,
      duplicate: true,
      message: '同日同账户记录已存在（幂等跳过）；若需修正请勾选追加修正行',
    };
  }

  const newCsv = appendCsvLine(existingCsv, ACCOUNTS_HEADER, [
    d, category, institution, accountName, balance.toFixed(2), cur, String(fx), note,
  ]);
  return {
    inserted: true,
    duplicate: false,
    newCsv,
    row: { date: d, category, institution, account_name: accountName, balance, currency: cur, fx, note },
  };
}

export function appendInvestmentCsv(
  existingCsv: string | undefined,
  payload: Record<string, any>,
  todayIso: string
): { inserted: boolean; duplicate: boolean; message?: string; newCsv?: string; row?: Record<string, any> } {
  const d = String(payload.date || todayIso).slice(0, 10);
  const category = String(payload.category || '基金').trim();
  if (!(category in COLOR)) {
    throw new Error(`非法类别 '${category}'，必须是 ${CAT_ORDER.join('/')} 之一`);
  }
  const institution = String(payload.institution || '').trim();
  const name = String(payload.name || '').trim();
  const code = String(payload.code || '').trim();
  if (!institution || !name) throw new Error('institution 与 name 不能为空');
  const marketValue = numOrNull(payload.market_value);
  if (marketValue === null) throw new Error('market_value 必须是有效数字');
  const units = String(payload.units || '').trim();
  const costPrice = String(payload.cost_price || '').trim();
  const costTotal = String(payload.cost_total || '').trim();
  const price = String(payload.price || '').trim();
  const [cur, fx] = fxOf(payload);
  const note = String(payload.note || '').trim();

  const existing = parseCsv(existingCsv);
  const forceAmend = Boolean(payload.allow_amend);
  const ident = code || name;
  if (
    !forceAmend &&
    existing.some(
      (r) =>
        r.date === d &&
        r.category === category &&
        r.institution === institution &&
        (r.code || r.name) === ident
    )
  ) {
    return { inserted: false, duplicate: true, message: '同日同标的持仓已存在（幂等跳过）' };
  }

  const newCsv = appendCsvLine(existingCsv, INVESTMENTS_HEADER, [
    d, category, institution, name, code, units, costPrice, costTotal, price,
    marketValue.toFixed(2), cur, String(fx), note,
  ]);
  return {
    inserted: true,
    duplicate: false,
    newCsv,
    row: { date: d, category, institution, name, code, market_value: marketValue, currency: cur, fx, note },
  };
}

export function appendExpenseCsv(
  existingCsv: string | undefined,
  payload: Record<string, any>,
  todayIso: string,
  nowTag: string
): { inserted: boolean; duplicate: boolean; ref_id: string; amount_cny: number; newCsv?: string; row?: Record<string, any> } {
  const d = String(payload.date || todayIso).slice(0, 10);
  const category = String(payload.category || '游戏充值').trim();
  const item = String(payload.item || '游戏充值').trim();
  const amount = numOrNull(payload.amount);
  if (amount === null || amount <= 0) throw new Error('amount 必须是大于 0 的有效数字');
  const [cur, fx] = fxOf(payload);
  const note = String(payload.note || '').trim();
  const refId = String(payload.ref_id || `exp:${d}:${category}:${nowTag}`);

  const existing = parseCsv(existingCsv);
  const amountCny = roundN(amount * fx, 2);
  if (existing.some((r) => r.ref_id === refId)) {
    return { inserted: false, duplicate: true, ref_id: refId, amount_cny: amountCny };
  }

  const newCsv = appendCsvLine(existingCsv, EXPENSES_HEADER, [
    d, category, item, amount.toFixed(2), cur, String(fx), note, refId,
  ]);
  return {
    inserted: true,
    duplicate: false,
    ref_id: refId,
    amount_cny: amountCny,
    newCsv,
    row: { date: d, category, item, amount, currency: cur, fx, note, ref_id: refId },
  };
}
