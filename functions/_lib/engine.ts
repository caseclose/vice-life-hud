/**
 * Verbatim TypeScript port of hud/server/parsers.py + hud/server/engine.py.
 * Runs cleanly on Cloudflare Pages Functions (zero Node/fs dependencies).
 */

import { loadFinanceState } from './finance';

export const DIM_META: Array<[string, string, string, string]> = [
  ['physique', 'PHYSIQUE', '体格精力', '睡眠、运动、喝水/起立/步数日常底盘与体态基线'],
  ['craft', 'CRAFT', '专业硬实力', '论文推进、多模态/RL 科研系统、深度思考与技术沉淀'],
  ['comms', 'COMMS', '表达协作', '临场结构化表达、向上成果翻译与边界前置对齐'],
  ['discipline', 'DISCIPLINE', '纪律自控', '充值四道闸门、24h 冷静刹车、定投纪律与决策闭环'],
  ['bonds', 'BONDS', '关系与体验', '重要关系经营、主动表达正向感受与纯体验生活'],
  ['runway', 'RUNWAY', '财务护城河', '自由缓冲月数、净资产增长、资产结构与预算血条'],
];
const DIM_IDS = DIM_META.map(([id]) => id);

const RANK_TITLES: Array<[number, string]> = [
  [1, 'ROOKIE · 初入赛道'],
  [3, 'HUSTLER · 稳步爬坡'],
  [6, 'OPERATOR · 系统成型'],
  [10, 'ARCHITECT · 掌控节奏'],
  [15, 'VICE ICON · 自由有底气'],
  [22, 'LEGEND · 长期主义大师'],
];

const PLACEHOLDER_RE = /^[（(][^）)]*回填[^）)]*[）)]$/;
const DUE_MARK_RE = /[（(]?\s*(\d{4})-(\d{1,2})\s*回填/;
const ADVICE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const OPEN_ADVICE_STATES = new Set(['待定', '待观察', '']);
const EXTERNAL_THOUGHT_PREFIXES = ['一份关于', '视频笔记', '播客笔记'];

function roundN(v: number, d = 1): number {
  const f = 10 ** d;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function roundNonNegInt(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n + 0.5));
}

function formatTzOffset(offsetHours = 8): string {
  const sign = offsetHours >= 0 ? '+' : '-';
  const absH = Math.floor(Math.abs(offsetHours));
  const absM = Math.round((Math.abs(offsetHours) - absH) * 60);
  return `${sign}${String(absH).padStart(2, '0')}:${String(absM).padStart(2, '0')}`;
}

const NAIVE_ISO_DT_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

export function parseIsoTimestampMs(isoStr: string | null | undefined, offsetHours = 8): number {
  if (!isoStr || typeof isoStr !== 'string') return NaN;
  const trimmed = isoStr.trim();
  if (!trimmed) return NaN;
  if (NAIVE_ISO_DT_RE.test(trimmed)) {
    const normalized = `${trimmed.replace(' ', 'T')}${formatTzOffset(offsetHours)}`;
    return Date.parse(normalized);
  }
  return Date.parse(trimmed);
}

export function isTsStrictlyAfter(aTs: string, bTs: string, tzOffsetHours = 8): boolean {
  if (!aTs || !bTs) return false;
  const aMs = parseIsoTimestampMs(aTs, tzOffsetHours);
  const bMs = parseIsoTimestampMs(bTs, tzOffsetHours);
  if (Number.isFinite(aMs) && Number.isFinite(bMs)) return aMs > bMs;
  return aTs > bTs;
}

export function computeStandTotalForDay(
  events: Array<Record<string, any>>,
  dayIso: string,
  tzOffsetHours = 8
): number | null {
  let latestDaily: Record<string, any> | null = null;
  const onceList: Array<Record<string, any>> = [];
  for (const e of events) {
    if (String(e.date || '').slice(0, 10) !== dayIso) continue;
    if ((e.type === 'stand_hit' || e.type === 'stand_log') && e.value != null) {
      latestDaily = e;
    } else if (e.type === 'stand_once') {
      onceList.push(e);
    }
  }
  if (latestDaily) {
    let total = Number(latestDaily.value);
    const dailyTs = String(latestDaily.ts || '').trim();
    for (const o of onceList) {
      const onceTs = String(o.ts || '').trim();
      if (isTsStrictlyAfter(onceTs, dailyTs, tzOffsetHours)) {
        total += o.value != null ? Number(o.value) : 1;
      }
    }
    return roundNonNegInt(total);
  }
  if (onceList.length) {
    const total = onceList.reduce((s, o) => s + (o.value != null ? Number(o.value) : 1), 0);
    return roundNonNegInt(total);
  }
  return null;
}

export function latestStandOnceTsForDay(
  events: Array<Record<string, any>>,
  dayIso: string,
  tzOffsetHours = 8
): string | null {
  let latest: string | null = null;
  for (const e of events) {
    if (e.type !== 'stand_once' || String(e.date || '').slice(0, 10) !== dayIso) continue;
    const ts = String(e.ts || '').trim();
    if (!ts) continue;
    if (!latest || isTsStrictlyAfter(ts, latest, tzOffsetHours)) {
      latest = ts;
    }
  }
  return latest;
}

export function computeWaterTotalForDay(
  events: Array<Record<string, any>>,
  dayIso: string
): number | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (
      (e.type === 'water_hit' || e.type === 'water_log') &&
      e.value != null &&
      String(e.date || '').slice(0, 10) === dayIso
    ) {
      return roundNonNegInt(Number(e.value));
    }
  }
  return null;
}

export function computeTeaTotalForDay(
  events: Array<Record<string, any>>,
  dayIso: string
): number | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (
      (e.type === 'tea_hit' || e.type === 'tea_log') &&
      e.value != null &&
      String(e.date || '').slice(0, 10) === dayIso
    ) {
      return roundNonNegInt(Number(e.value));
    }
  }
  return null;
}

export function getBeijingNow(offsetHours = 8): {
  iso: string;
  todayIso: string;
  timeTag: string;
  stampTag: string;
  year: number;
  month: number;
} {
  const offsetMs = offsetHours * 3600 * 1000;
  const shifted = new Date(Date.now() + offsetMs);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  const todayIso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const tzStr = formatTzOffset(offsetHours);
  return {
    iso: `${todayIso}T${hh}:${mm}:${ss}${tzStr}`,
    todayIso,
    timeTag: `${hh}${mm}${ss}`,
    stampTag: `${y}${String(m).padStart(2, '0')}${String(day).padStart(2, '0')}${hh}${mm}${ss}`,
    year: y,
    month: m,
  };
}

export function formatIsoInTz(isoStr: string | null | undefined, offsetHours = 8): string | null {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const ms = parseIsoTimestampMs(isoStr, offsetHours);
  if (!Number.isFinite(ms)) return null;
  const offsetMs = offsetHours * 3600 * 1000;
  const shifted = new Date(ms + offsetMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  const tzStr = formatTzOffset(offsetHours);
  return `${y}-${m}-${day}T${hh}:${mm}:${ss}${tzStr}`;
}

function parseIsoDateUtc(dStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dStr || '');
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function daysBetween(dStr: string, todayMs: number): number | null {
  const ms = parseIsoDateUtc(dStr);
  if (ms === null) return null;
  return Math.round((todayMs - ms) / 86_400_000);
}

function isoFromUtcMs(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function pyWeekday(ms: number): number {
  // JS getUTCDay(): 0=Sun..6=Sat -> Python weekday(): 0=Mon..6=Sun
  return (new Date(ms).getUTCDay() + 6) % 7;
}

export function countWords(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const alnum = (text.match(/[a-zA-Z0-9]+/g) || []).length;
  return cjk + alnum;
}

export function docTitle(text: string, fallback: string): string {
  const m = /^#\s+(.+)$/m.exec(text);
  return m ? m[1].trim() : fallback;
}

function cleanMdInline(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^>\s*/, '')
    .replace(/^[-*+]\s+(\[[ xX]\]\s*)?/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstExcerpt(text: string, maxLen = 120): string {
  let fallback = '';
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#') || s.startsWith('---') || s.startsWith('|') || s.startsWith('```')) continue;
    const cleaned = cleanMdInline(s);
    if (!cleaned) continue;
    if (!fallback) fallback = cleaned;
    if (/^[（(]\d{4}-\d{2}-\d{2}[^）)]*[）)]$/.test(cleaned)) continue;
    return cleaned.slice(0, maxLen) + (cleaned.length > maxLen ? '…' : '');
  }
  return fallback.slice(0, maxLen) + (fallback.length > maxLen ? '…' : '');
}

function parseH2Sections(text: string): Record<string, string> {
  const out: Record<string, string[]> = {};
  let cur: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      cur = m[1];
      out[cur] = [];
    } else if (cur !== null) {
      out[cur].push(line);
    }
  }
  const res: Record<string, string> = {};
  for (const [k, v] of Object.entries(out)) res[k] = v.join('\n').trim();
  return res;
}

function isBackfillBlank(body: string): boolean {
  const lines = body
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter(Boolean);
  if (!lines.length) return true;
  return lines.every((ln) => PLACEHOLDER_RE.test(ln.replace(/^[-*\s]+/, '').trim()));
}

function parseMdTable(text: string, headerContains?: string): string[][] {
  const rows: string[][] = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i].trim();
    if (ln.startsWith('|') && i + 1 < lines.length && /^\|[\s:\-|]+\|$/.test(lines[i + 1].trim())) {
      const header = ln.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (!headerContains || header.some((h) => h.includes(headerContains))) {
        let j = i + 2;
        while (j < lines.length && lines[j].trim().startsWith('|')) {
          const cells = lines[j].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
          if (cells.some(Boolean)) rows.push(cells);
          j++;
        }
        if (headerContains) return rows;
        i = j;
        continue;
      }
    }
    i++;
  }
  return rows;
}

function stemOf(relPath: string): string {
  const base = relPath.split('/').pop() || relPath;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(0, dot) : base;
}

export function loadConfigFromFiles(mlFiles: Map<string, string>): Record<string, any> {
  const raw = mlFiles.get('metrics/config.json');
  if (!raw) {
    return {
      profile: { name: 'Alex', handle: '@alex', subtitle: '', motto: '' },
      repos: { personal_finance_path: './sample-finance' },
      baselines: {
        sleep_target_hours: 7.0,
        sleep_ideal_hours: 7.5,
        weekly_workout_target: 3,
        weekly_workout_minutes_target: 100,
        game_monthly_cap_cny: 1000,
        monthly_essential_expense_cny: 5000,
        monthly_essential_expense_calibrated: false,
        weight_baseline_kg: null,
        weight_target_kg: null,
        waist_baseline_cm: null,
      },
      xp_rules: { level_base: 100, level_step: 25, events: {} },
      missions: [],
    };
  }
  return JSON.parse(raw);
}

export function loadEventsFromFiles(mlFiles: Map<string, string>): Array<Record<string, any>> {
  const events: Array<Record<string, any>> = [];
  const seenIds = new Map<string, number>();
  const paths = Array.from(mlFiles.keys())
    .filter((p) => /^metrics\/events-[^/]+\.jsonl$/.test(p))
    .sort();

  for (const p of paths) {
    const content = mlFiles.get(p) || '';
    const lines = content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx].trim();
      if (!line) continue;
      let ev: any;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (!ev || typeof ev !== 'object' || Array.isArray(ev)) continue;
      if (!ev._file) ev._file = p;
      if (!ev._line) ev._line = idx + 1;
      const evId = ev.id;
      if (evId) {
        if (seenIds.has(evId)) {
          events[seenIds.get(evId)!] = ev;
        } else {
          seenIds.set(evId, events.length);
          events.push(ev);
        }
      } else {
        events.push(ev);
      }
    }
  }
  events.sort((a, b) => {
    const ka = `${a.date || ''}\0${a.ts || ''}`;
    const kb = `${b.date || ''}\0${b.ts || ''}`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return events;
}

export function appendEventToFiles(
  mlFiles: Map<string, string>,
  event: Record<string, any>,
  nowInfo: ReturnType<typeof getBeijingNow>,
  allowUpdate = false
): { record: Record<string, any>; inserted: boolean; relPath: string; newContent: string } {
  const evDate = String(event.date || nowInfo.todayIso).slice(0, 10);
  const year = /^\d{4}$/.test(evDate.slice(0, 4)) ? evDate.slice(0, 4) : String(nowInfo.year);
  const relPath = `metrics/events-${year}.jsonl`;
  const randTail = String(Math.floor(Math.random() * 900) + 100);
  const evId = String(event.id || `${evDate}:${event.type || 'note'}:${nowInfo.timeTag}${randTail}`);

  const existing = loadEventsFromFiles(mlFiles);
  const dup = existing.find((e) => e.id === evId);
  if (dup) {
    if (!allowUpdate || (dup.type === event.type && dup.value === event.value)) {
      return { record: dup, inserted: false, relPath, newContent: mlFiles.get(relPath) || '' };
    }
  }

  const record: Record<string, any> = {
    id: evId,
    ts: String(event.ts || nowInfo.iso),
    date: evDate,
    dim: String(event.dim || 'physique'),
    type: String(event.type || 'workout_short'),
    value: event.value ?? null,
    unit: event.unit || '',
    note: String(event.note || '').trim(),
    tags: Array.isArray(event.tags) ? event.tags : [],
    source: String(event.source || 'hud_quick'),
    evidence: String(event.evidence || ''),
  };
  if (event.meta && typeof event.meta === 'object' && !Array.isArray(event.meta)) {
    record.meta = event.meta;
  }

  const cur = mlFiles.get(relPath) || '';
  const base = cur && !cur.endsWith('\n') ? `${cur}\n` : cur;
  const newContent = `${base}${JSON.stringify(record)}\n`;
  mlFiles.set(relPath, newContent);
  return { record, inserted: true, relPath, newContent };
}

export function updateAdviceLedgerText(
  text: string | undefined,
  index: number,
  newState: string,
  feedbackNote: string,
  todayIso: string
): { updated: Record<string, any>; newText: string } | null {
  const allowed = new Set(['待定', '已采纳', '未采纳', '已失效']);
  if (!allowed.has(newState)) {
    throw new Error(`非法状态: ${newState}，仅允许 待定/已采纳/未采纳/已失效`);
  }
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  // Trim trailing empty element caused by final newline so join matches cleanly
  if (lines.length && lines[lines.length - 1] === '') lines.pop();

  let curIdx = 0;
  let updatedItem: Record<string, any> | null = null;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s.startsWith('|')) continue;
    const cells = s.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 4 || !ADVICE_DATE_RE.test(cells[0])) continue;
    if (curIdx === index) {
      while (cells.length < 5) cells.push('');
      const oldResult = cells[4].trim();
      const cleanNote = feedbackNote.replace(/\|/g, '｜').replace(/\n/g, ' ').trim();
      if (cleanNote) {
        const dated = `${todayIso} ${cleanNote}`;
        cells[4] = oldResult ? `${oldResult}；${dated}` : dated;
      }
      cells[3] = newState;
      lines[i] = `| ${cells.slice(0, 5).join(' | ')} |`;
      updatedItem = {
        index,
        date: cells[0],
        advice: cells[1],
        source: cells[2],
        state: cells[3],
        result: cells[4],
      };
      break;
    }
    curIdx++;
  }
  if (!updatedItem) return null;
  return { updated: updatedItem, newText: `${lines.join('\n')}\n` };
}

export function safeReadDoc(mlFiles: Map<string, string>, relPath: string): Record<string, any> | null {
  const clean = (relPath || '').replace(/^\/+/, '');
  if (!clean || clean.includes('..') || !clean.toLowerCase().endsWith('.md')) return null;
  const text = mlFiles.get(clean);
  if (text === undefined) return null;
  return {
    path: clean,
    title: docTitle(text, stemOf(clean)),
    words: countWords(text),
    content: text,
  };
}

export function levelFromXp(totalXp: number, base = 100, step = 25) {
  const xp = Math.max(0, Math.trunc(totalXp));
  let level = 1;
  let rem = xp;
  while (true) {
    const need = base + step * (level - 1);
    if (rem < need) {
      const pct = need > 0 ? roundN((rem / need) * 100, 1) : 0;
      return {
        level,
        total_xp: xp,
        current_level_xp: rem,
        next_level_xp: need,
        progress_pct: pct,
      };
    }
    rem -= need;
    level++;
  }
}

function rankTitleFor(level: number): string {
  let title = RANK_TITLES[0][1];
  for (const [minLv, label] of RANK_TITLES) {
    if (level >= minLv) title = label;
  }
  return title;
}

function eventXp(ev: Record<string, any>, xpRules: Record<string, any>): [string, number, string] {
  const evRules = xpRules.events || {};
  const etype = String(ev.type || '');
  const rule = evRules[etype];
  if (rule) {
    let dim = String(ev.dim || rule.dim || 'physique');
    if (!DIM_IDS.includes(dim)) dim = rule.dim || 'physique';
    return [dim, Number(rule.xp || 0), String(rule.label || etype)];
  }
  let dim = String(ev.dim || 'physique');
  if (!DIM_IDS.includes(dim)) dim = 'physique';
  return [dim, 0, etype];
}

export function computeHudState(
  mlFiles: Map<string, string>,
  pfFiles: Map<string, string>,
  pfConnected: boolean,
  cloudMeta: Record<string, any>,
  tzOffsetHours = 8
): Record<string, any> {
  const nowInfo = getBeijingNow(tzOffsetHours);
  const todayIso = nowInfo.todayIso;
  const todayMs = parseIsoDateUtc(todayIso)!;
  const config = loadConfigFromFiles(mlFiles);
  const xpRules = config.xp_rules || {};
  const lvBase = Number(xpRules.level_base || 100);
  const lvStep = Number(xpRules.level_step || 25);
  const baselines = config.baselines || {};
  const events = loadEventsFromFiles(mlFiles);

  // --- Parse Journals ---
  const journals: Array<Record<string, any>> = [];
  for (const [p, text] of mlFiles.entries()) {
    if (!/^journal\/(.+\/)?\d{4}-\d{2}-\d{2}\.md$/.test(p)) continue;
    const dStr = stemOf(p);
    journals.push({
      date: dStr,
      title: docTitle(text, dStr),
      words: countWords(text),
      excerpt: firstExcerpt(text, 140),
      path: p,
      content: text,
    });
  }
  journals.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  // --- Parse Decisions ---
  const decisions: Array<Record<string, any>> = [];
  for (const [p, text] of mlFiles.entries()) {
    if (!p.startsWith('decisions/') || !p.endsWith('.md') || p.endsWith('/README.md')) continue;
    const sec = parseH2Sections(text);
    const mDate = /^-\s*日期：\s*(\d{4}-\d{2}-\d{2})/m.exec(text);
    const mStatus = /^-\s*状态：\s*(.+)$/m.exec(text);
    const base = p.split('/').pop() || p;
    const dStr = mDate ? mDate[1] : base.slice(0, 10);
    const status = mStatus ? mStatus[1].trim() : '';
    const resultBody = sec['实际结果'] || '';
    const rethinkBody = sec['如果重来'] || '';
    const mDue = DUE_MARK_RE.exec(resultBody);
    const due: [number, number] | null = mDue ? [Number(mDue[1]), Number(mDue[2])] : null;
    const dueStr = due ? `${due[0]}-${String(due[1]).padStart(2, '0')}` : null;
    const filled = !isBackfillBlank(resultBody);
    let backfillState: string;
    let monthsGap: number | null = null;
    if (status.includes('放弃')) {
      backfillState = 'abandoned';
    } else if (filled) {
      backfillState = 'done';
    } else if (!due) {
      backfillState = 'unknown';
    } else {
      monthsGap = (due[0] - nowInfo.year) * 12 + (due[1] - nowInfo.month);
      backfillState = monthsGap < 0 ? 'overdue' : monthsGap === 0 ? 'due_now' : 'pending';
    }
    decisions.push({
      date: dStr,
      title: docTitle(text, stemOf(p)),
      status,
      due: dueStr,
      months_gap: monthsGap,
      backfill_state: backfillState,
      rethink_filled: !isBackfillBlank(rethinkBody),
      excerpt: firstExcerpt(sec['选了哪个，为什么'] || sec['背景'] || text, 130),
      words: countWords(text),
      path: p,
      content: text,
    });
  }
  decisions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  // --- Parse Thoughts ---
  const thoughts: Array<Record<string, any>> = [];
  for (const [p, text] of mlFiles.entries()) {
    if (!/^thoughts\/[^/]+\.md$/.test(p)) continue;
    const base = p.split('/').pop()!;
    if (base === 'README.md' || base === 'AI建议台账.md') continue;
    const slug = stemOf(p);
    const isExternal = EXTERNAL_THOUGHT_PREFIXES.some((pre) => slug.startsWith(pre));
    const mDate = /(20\d{2}-\d{2}-\d{2})/.exec(text);
    thoughts.push({
      title: docTitle(text, slug),
      slug,
      is_external: isExternal,
      date: mDate ? mDate[1] : '',
      words: countWords(text),
      excerpt: firstExcerpt(text, 140),
      path: p,
      content: text,
    });
  }
  thoughts.sort((a, b) => {
    const da = a.date || '0000-00-00';
    const db = b.date || '0000-00-00';
    if (da !== db) return da < db ? 1 : -1;
    return a.slug < b.slug ? 1 : -1;
  });

  // --- Parse Advice Ledger ---
  const adviceRows: Array<Record<string, any>> = [];
  const ledgerText = mlFiles.get('thoughts/AI建议台账.md') || '';
  if (ledgerText) {
    let idx = 0;
    const lines = ledgerText.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line.startsWith('|')) continue;
      const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.length < 4 || !ADVICE_DATE_RE.test(cells[0])) continue;
      const dStr = cells[0];
      const age = daysBetween(dStr, todayMs) ?? 0;
      const st = cells[3];
      const isOpen = OPEN_ADVICE_STATES.has(st);
      adviceRows.push({
        index: idx,
        line_no: i + 1,
        date: dStr,
        advice: cells[1],
        source: cells[2] || '',
        state: st || '待定',
        result: cells[4] || '',
        age_days: age,
        is_open: isOpen,
        is_overdue: isOpen && age >= 14,
      });
      idx++;
    }
  }

  // --- Parse Milestones ---
  const milestones: Array<Record<string, any>> = [];
  const msText = mlFiles.get('growth/milestones.md');
  if (msText) {
    for (const cells of parseMdTable(msText, '事件')) {
      if (cells.length >= 3) {
        milestones.push({
          date: cells[0],
          event: cleanMdInline(cells[1]),
          meaning: cleanMdInline(cells[2]),
          path: 'growth/milestones.md',
        });
      }
    }
    milestones.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  // --- Parse Values ---
  const valuesDocs: Array<Record<string, any>> = [];
  for (const p of Array.from(mlFiles.keys()).filter((k) => /^values\/[^/]+\.md$/.test(k)).sort()) {
    const text = mlFiles.get(p)!;
    const slug = stemOf(p);
    valuesDocs.push({
      title: docTitle(text, slug),
      slug,
      words: countWords(text),
      excerpt: firstExcerpt(text, 140),
      path: p,
      content: text,
    });
  }

  // --- Parse Work ---
  const workText = mlFiles.get('work/README.md') || '';
  let workDoc: Record<string, any>;
  if (!workText) {
    workDoc = { papers: [], internships: [], education: [], honors: [], stack: [], path: 'work/README.md', content: '' };
  } else {
    const sec = parseH2Sections(workText);
    const papers = parseMdTable(sec['论文'] || '')
      .filter((c) => c.length >= 3)
      .map((c) => ({ title: cleanMdInline(c[0]), role: c[1], status: c[2] }));
    const internships = parseMdTable(sec['实习'] || '')
      .filter((c) => c.length >= 3)
      .map((c) => ({ period: c[0], org: c[1], summary: cleanMdInline(c[2]) }));
    const education = parseMdTable(sec['教育'] || '')
      .filter((c) => c.length >= 4)
      .map((c) => ({ period: c[0], school: c[1], major: c[2], note: c[3] }));
    const honors = (sec['竞赛与荣誉'] || '')
      .split(/\r?\n/)
      .filter((ln) => ln.trim().startsWith('-'))
      .map((ln) => cleanMdInline(ln));
    const stack = (sec['技术栈'] || '')
      .split(/\r?\n/)
      .filter((ln) => ln.trim().startsWith('-'))
      .map((ln) => cleanMdInline(ln));
    workDoc = {
      title: docTitle(workText, '职业与科研'),
      papers,
      internships,
      education,
      honors,
      stack,
      words: countWords(workText),
      path: 'work/README.md',
      content: workText,
    };
  }

  // --- Finance ---
  const finance = loadFinanceState(
    pfFiles,
    pfConnected,
    cloudMeta?.finance_repo || 'personal-finance',
    config,
    events,
    todayIso
  );

  // --- 1. Transparent XP Items ---
  const xpItems: Array<Record<string, any>> = [];
  for (const ev of events) {
    const [dim, xp, label] = eventXp(ev, xpRules);
    if (xp > 0) {
      xpItems.push({
        id: ev.id || '',
        date: String(ev.date || '').slice(0, 10),
        title: ev.note || label,
        xp,
        dim,
        source: ev.source || 'event',
        evidence: ev.evidence || ev._file || '',
        event_type: ev.type || '',
      });
    }
  }

  for (const m of milestones) {
    const tm = `${m.event} ${m.meaning}`;
    let dim = 'craft';
    let xp = 40;
    if (/(运动|爬坡|身体|减重)/.test(tm)) {
      dim = 'physique';
      xp = 40;
    } else if (/(财务|资产|看板)/.test(tm)) {
      dim = 'runway';
      xp = 50;
    } else if (/(my-life|记录|反思)/.test(tm)) {
      dim = 'discipline';
      xp = 40;
    }
    xpItems.push({
      id: `archive:milestone:${m.date}:${String(m.event).slice(0, 12)}`,
      date: m.date,
      title: `里程碑 · ${m.event}`,
      xp,
      dim,
      source: 'archive',
      evidence: m.path,
      event_type: 'milestone',
    });
  }

  for (const j of journals) {
    xpItems.push({
      id: `archive:journal:${j.date}`,
      date: j.date,
      title: `日记自省 · ${j.title}`,
      xp: 5,
      dim: 'discipline',
      source: 'archive',
      evidence: j.path,
      event_type: 'journal_reflection',
    });
  }

  for (const t of thoughts) {
    if (t.is_external) continue;
    const slug: string = t.slug;
    let dim = 'craft';
    let xp = 15;
    if (slug.includes('游戏充值')) {
      dim = 'discipline';
      xp = 25;
    } else if (slug.includes('体力') || slug.includes('减重')) {
      dim = 'physique';
      xp = 18;
    } else if (slug.includes('AI协作')) {
      dim = 'comms';
      xp = 20;
    }
    xpItems.push({
      id: `archive:thought:${slug}`,
      date: t.date || '2026-10-01',
      title: `思考沉淀 · ${t.title}`,
      xp,
      dim,
      source: 'archive',
      evidence: t.path,
      event_type: 'thought_essay',
    });
  }

  for (const d of decisions) {
    xpItems.push({
      id: `archive:decision:${d.path}`,
      date: d.date,
      title: `结构化决策 · ${d.title}`,
      xp: 15,
      dim: 'discipline',
      source: 'archive',
      evidence: d.path,
      event_type: 'decision_logged',
    });
    if (d.backfill_state === 'done') {
      xpItems.push({
        id: `archive:decision_done:${d.path}`,
        date: d.date,
        title: `决策回填闭环 · ${d.title}`,
        xp: 35,
        dim: 'discipline',
        source: 'archive',
        evidence: d.path,
        event_type: 'decision_backfill',
      });
    }
  }

  for (const a of adviceRows) {
    if (!a.is_open) {
      xpItems.push({
        id: `archive:advice:${a.index}`,
        date: a.date,
        title: `建议台账闭环（${a.state}）· ${String(a.advice).slice(0, 34)}`,
        xp: 15,
        dim: 'discipline',
        source: 'archive',
        evidence: 'thoughts/AI建议台账.md',
        event_type: 'advice_closed',
      });
    }
  }

  for (const paper of workDoc.papers || []) {
    const st = String(paper.status || '');
    const pxp = /(AAAI|CVPR|ICML|NeurIPS|ACL|ICLR|录用|Accepted)/.test(st) ? 120 : 45;
    xpItems.push({
      id: `archive:paper:${String(paper.title).slice(0, 20)}`,
      date: '2026-10-26',
      title: `论文成果 · ${paper.title}（${st || '进行中'}）`,
      xp: pxp,
      dim: 'craft',
      source: 'archive',
      evidence: 'work/README.md',
      event_type: 'paper_archive',
    });
  }
  for (const intern of workDoc.internships || []) {
    xpItems.push({
      id: `archive:intern:${String(intern.org).slice(0, 16)}`,
      date: '2026-08-01',
      title: `实习实战 · ${intern.org}`,
      xp: 50,
      dim: 'craft',
      source: 'archive',
      evidence: 'work/README.md',
      event_type: 'internship_archive',
    });
  }
  if ((workDoc.honors || []).length > 0) {
    xpItems.push({
      id: 'archive:honors',
      date: '2026-09-09',
      title: `奖学金与竞赛荣誉（${workDoc.honors.length} 项）`,
      xp: 40,
      dim: 'craft',
      source: 'archive',
      evidence: 'work/README.md',
      event_type: 'honors_archive',
    });
  }

  if (finance.connected) {
    for (const snapDate of finance.snapshot_dates || []) {
      xpItems.push({
        id: `archive:pf_snap:${snapDate}`,
        date: snapDate,
        title: `财务快照对账 · ${snapDate}`,
        xp: 30,
        dim: 'runway',
        source: 'personal-finance',
        evidence: 'finance/README.md',
        event_type: 'finance_snapshot',
      });
    }
    const runwayTiers = Math.floor((finance.runway?.months || 0) / 3);
    for (let tIdx = 1; tIdx <= Math.min(runwayTiers, 12); tIdx++) {
      xpItems.push({
        id: `archive:runway_tier:${tIdx * 3}m`,
        date: finance.latest_date || todayIso,
        title: `自由缓冲达成 ${tIdx * 3} 个月护城河`,
        xp: 35,
        dim: 'runway',
        source: 'personal-finance',
        evidence: 'finance/README.md',
        event_type: 'runway_milestone',
      });
    }
  }

  // --- 2. Six-Axis Attributes ---
  const dimFormulaLines: Record<string, string[]> = {
    physique: [
      '中等强度运动 20-44min = +15 XP，≥45min = +25 XP',
      '睡眠达标日 (≥7.0h) = +8 XP；体重/腰围测量 = +5 XP；饮食平稳 = +8 XP',
      '每日喝水 / 起立 / 步数达标 = 各 +5 XP（按日汇总更新，缺记录不扣分）',
      '主动脱离工作回血 = +15 XP（同时消除 1 颗过载警星）',
    ],
    craft: [
      '论文阶段推进 = +40 XP，完稿提交 = +80 XP，录用 = +200 XP',
      '科研/系统突破 = +25 XP，原创思考随笔 = +15~20 XP，主线节点 = +30 XP',
      '历史底座自动计入 work/README.md 的论文、实习与荣誉档案',
    ],
    comms: [
      '临场被追问稳住结构化表达 = +25 XP',
      '高质量向上同步 / 把技术成果翻译成指标 = +20 XP',
      '前置对齐边界、验收标准与止损点 = +25 XP',
    ],
    discipline: [
      '24h 冷静期成功刹车 = +30 XP；月底守住游戏硬顶 = +60 XP',
      '执行美股宽基定投 = +25 XP；决策到期回填 = +35 XP；建议台账闭环 = +15 XP',
      '日记自省 = +5 XP/天（固定权重，不按字数刷分）',
    ],
    bonds: [
      '与父母 / 伴侣 / 挚友高质量相处或主动表达正向感受 = +20 XP',
      '无产出目标纯体验 = +15 XP（同时提升自由漫游度并消星）',
      '关系雷达只做温暖提醒，不设负分惩罚',
    ],
    runway: [
      '直连 ../personal-finance 实时按原币×fx + 前向填充口径汇总',
      '自由缓冲月数 = 防守流动资产 ÷ 月度必要支出，每跨越 3 个月 +35 XP',
      '每次完成财务对账快照 = +30 XP；实时联动 1000 元/月游戏预算血条',
    ],
  };

  let totalAllXp = 0;
  const attributes = DIM_META.map(([dimId, codeName, zhName, desc]) => {
    const dItems = xpItems
      .filter((it) => it.dim === dimId)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const dTotal = dItems.reduce((s, it) => s + it.xp, 0);
    totalAllXp += dTotal;
    const lv = levelFromXp(dTotal, lvBase, lvStep);
    const recentItems = dItems.filter((it) => {
      const diff = daysBetween(it.date, todayMs);
      return diff !== null && diff >= 0 && diff <= 30;
    });
    const recentXp = recentItems.reduce((s, it) => s + it.xp, 0);
    const trend = recentXp >= 30 ? 'up' : recentXp > 0 ? 'steady' : 'idle';
    return {
      id: dimId,
      code: codeName,
      zh: zhName,
      desc,
      ...lv,
      recent_30d_xp: recentXp,
      recent_30d_count: recentItems.length,
      trend,
      formula_lines: dimFormulaLines[dimId],
      evidence: dItems.slice(0, 40),
    };
  });

  const overall = {
    ...levelFromXp(totalAllXp, 350, 75),
    rank_title: '',
  };
  overall.rank_title = rankTitleFor(overall.level);

  // --- 3. Missions ---
  const missionsOut: Array<Record<string, any>> = [];
  const imminentDdls: Array<Record<string, any>> = [];
  for (const m of config.missions || []) {
    const steps: Array<Record<string, any>> = m.steps || [];
    const doneCnt = steps.filter((s) => s.done).length;
    const pct = steps.length ? roundN((doneCnt / steps.length) * 100, 1) : 0;
    const ddl = m.deadline;
    let daysLeft: number | null = null;
    if (ddl) {
      const ddlMs = parseIsoDateUtc(ddl);
      if (ddlMs !== null) daysLeft = Math.round((ddlMs - todayMs) / 86_400_000);
    }
    const isCompleted = pct >= 100 || m.status === 'completed';
    const isUrgent = !isCompleted && daysLeft !== null && daysLeft >= 0 && daysLeft <= 5;
    const isOverdue = !isCompleted && daysLeft !== null && daysLeft < 0;
    const item = {
      ...m,
      done_steps: doneCnt,
      total_steps: steps.length,
      progress_pct: pct,
      days_left: daysLeft,
      is_completed: isCompleted,
      is_urgent: isUrgent,
      is_overdue: isOverdue,
    };
    missionsOut.push(item);
    if (!isCompleted && daysLeft !== null && daysLeft <= 3) imminentDdls.push(item);
  }

  // --- 4. Core HUD ---
  const sleepTarget = Number(baselines.sleep_target_hours || 7.0);
  const sleepIdeal = Number(baselines.sleep_ideal_hours || 7.5);
  const wkTarget = Number(baselines.weekly_workout_target || 3);
  const wkMinTarget = Number(baselines.weekly_workout_minutes_target || 100.0);
  const stepsTarget = Math.trunc(Number(baselines.daily_steps_target || 9000));
  const standTarget = Math.trunc(Number(baselines.daily_stand_hours_target || 10));
  const waterTarget = Math.trunc(Number(baselines.daily_water_target_ml || 2500));
  const teaTarget = Math.trunc(Number(baselines.daily_tea_target || 1));

  const inDays = (evD: string, win: number) => {
    const diff = daysBetween(evD, todayMs);
    return diff !== null && diff >= 0 && diff < win;
  };

  const sleep7d = events
    .filter((e) => (e.type === 'sleep_hit' || e.type === 'sleep_log') && e.value != null && inDays(String(e.date || ''), 7))
    .map((e) => Number(e.value));
  const sleep3d = events
    .filter((e) => (e.type === 'sleep_hit' || e.type === 'sleep_log') && e.value != null && inDays(String(e.date || ''), 3))
    .map((e) => Number(e.value));
  const workouts7d = events.filter(
    (e) => (e.type === 'workout_short' || e.type === 'workout_long') && inDays(String(e.date || ''), 7)
  );
  const workoutMins7d = roundN(workouts7d.reduce((s, e) => s + Number(e.value || 30), 0), 1);
  const recovery7d = events.filter(
    (e) => (e.type === 'rest_recovery' || e.type === 'diet_clean') && inDays(String(e.date || ''), 7)
  );
  const overload7d = events.filter(
    (e) => (e.type === 'overload_signal' || e.type === 'late_work') && inDays(String(e.date || ''), 7)
  );

  let sleepScore: number | null = null;
  let avgSleep7d: number | null = null;
  if (sleep7d.length) {
    const perDay = sleep7d.map((h) => {
      let sc = Math.min(100, (h / sleepIdeal) * 100);
      if (h < 6) sc = Math.max(0, sc - 15);
      return sc;
    });
    sleepScore = roundN(perDay.reduce((a, b) => a + b, 0) / perDay.length, 1);
    avgSleep7d = roundN(sleep7d.reduce((a, b) => a + b, 0) / sleep7d.length, 2);
  }

  const workoutScore = roundN(
    Math.min(100, Math.max(workouts7d.length / Math.max(1, wkTarget), workoutMins7d / Math.max(1, wkMinTarget)) * 100),
    1
  );
  const energyScore = Math.max(30, Math.min(100, 75 + recovery7d.length * 10 - overload7d.length * 15));

  let staminaScore: number;
  let staminaGap: string | null;
  if (sleepScore !== null) {
    staminaScore = Math.round(sleepScore * 0.55 + workoutScore * 0.3 + energyScore * 0.15);
    staminaGap = null;
  } else {
    staminaScore = Math.round(68 * 0.5 + workoutScore * 0.35 + energyScore * 0.15);
    staminaGap = '近 7 天暂无睡眠数据（不按 0 分扣减；可通过快捷按钮或 vivo 截图补录）';
  }

  const freeroam14d = events.filter(
    (e) => (e.type === 'freeroam_exp' || e.type === 'bonds_moment' || e.type === 'rest_recovery') && inDays(String(e.date || ''), 14)
  );
  const allFreeroam = events.filter(
    (e) => e.type === 'freeroam_exp' || e.type === 'bonds_moment' || e.type === 'rest_recovery'
  );
  let daysSinceFreeroam: number | null = null;
  if (allFreeroam.length) {
    const latestFr = allFreeroam.map((e) => String(e.date || '').slice(0, 10)).sort().pop()!;
    daysSinceFreeroam = daysBetween(latestFr, todayMs);
  }
  const freeroamScore = freeroam14d.length ? Math.min(100, 45 + freeroam14d.length * 25) : 40;
  const freeroamGap = freeroam14d.length ? null : '近 14 天尚未记录纯体验活动（有放松就随手点一次「+纯体验」）';

  let wantedRaw = 0;
  const wantedTriggers: Array<{ delta: string; reason: string }> = [];
  const wantedClears: Array<{ delta: string; reason: string }> = [];

  if (imminentDdls.length) {
    wantedRaw += 1.0;
    const names = imminentDdls.slice(0, 2).map((m) => m.title).join('、');
    wantedTriggers.push({ delta: '+1.0★', reason: `临近硬截止（≤3 天）：${names}` });
  }
  if (sleep3d.length && sleep3d.reduce((a, b) => a + b, 0) / sleep3d.length < 6.5) {
    wantedRaw += 1.2;
    const avg3 = sleep3d.reduce((a, b) => a + b, 0) / sleep3d.length;
    wantedTriggers.push({ delta: '+1.2★', reason: `近 3 天平均睡眠仅 ${avg3.toFixed(1)}h（低于 6.5h）` });
  }
  if (overload7d.length) {
    const add = Math.min(2.0, overload7d.length * 0.8);
    wantedRaw += add;
    wantedTriggers.push({ delta: `+${add.toFixed(1)}★`, reason: `近 7 天记录了 ${overload7d.length} 次熬夜/过载信号` });
  }
  const stressJournals = journals.filter((j) => {
    const diff = daysBetween(j.date, todayMs);
    return diff !== null && diff >= 0 && diff <= 14 && /(想离职|完蛋|喘粗气|头晕|熬夜|焦躁)/.test(j.content);
  });
  if (stressJournals.length) {
    wantedRaw += 0.8;
    wantedTriggers.push({
      delta: '+0.8★',
      reason: `近期日记存在压力信号（${stressJournals[0].date} · ${stressJournals[0].path}）`,
    });
  }
  if (!freeroam14d.length) {
    wantedRaw += 0.5;
    wantedTriggers.push({ delta: '+0.5★', reason: '近 14 天未记录无产出纯体验，注意保留自留地' });
  }

  const recentClears = events.filter(
    (e) => (e.type === 'freeroam_exp' || e.type === 'rest_recovery') && inDays(String(e.date || ''), 5)
  );
  for (const c of recentClears) {
    wantedRaw = Math.max(0, wantedRaw - 1.0);
    wantedClears.push({ delta: '-1.0★', reason: `消星成功：${c.note || c.type}（${c.date}）` });
  }
  wantedRaw = roundN(Math.max(0, Math.min(5, wantedRaw)), 1);
  // Match Python round(0.5) -> 0 banker's rounding cleanly for half-integers
  const wantedStars = Math.abs(wantedRaw % 1 - 0.5) < 1e-9
    ? (Math.floor(wantedRaw) % 2 === 0 ? Math.floor(wantedRaw) : Math.ceil(wantedRaw))
    : Math.round(wantedRaw);

  const dailyHabitSummary = (hitType: string, logType: string, target: number, unit: string) => {
    const matched = events.filter((e) => (e.type === hitType || e.type === logType) && e.value != null);
    let todayEv: Record<string, any> | undefined;
    for (let i = matched.length - 1; i >= 0; i--) {
      if (String(matched[i].date || '').slice(0, 10) === todayIso) {
        todayEv = matched[i];
        break;
      }
    }
    const recent7d = matched.filter((e) => inDays(String(e.date || ''), 7));
    const hits7d = recent7d.filter((e) => roundNonNegInt(Number(e.value)) >= target).length;
    const valToday = todayEv ? roundNonNegInt(Number(todayEv.value)) : null;
    return {
      value: valToday,
      target,
      unit,
      hit: valToday !== null && valToday >= target,
      pct: valToday !== null ? roundN(Math.min(100, (valToday / Math.max(1, target)) * 100), 1) : 0,
      hits_7d: hits7d,
      logged_7d: recent7d.length,
    };
  };

  const standByDay = new Map<string, number>();
  {
    const standDates = new Set<string>();
    for (const e of events) {
      if (e.type === 'stand_hit' || e.type === 'stand_log' || e.type === 'stand_once') {
        const d = String(e.date || '').slice(0, 10);
        if (d) standDates.add(d);
      }
    }
    for (const d of standDates) {
      const total = computeStandTotalForDay(events, d, tzOffsetHours);
      if (total !== null) standByDay.set(d, total);
    }
  }

  const standSummary = () => {
    const valToday = standByDay.has(todayIso) ? standByDay.get(todayIso)! : null;
    const recent7dVals = Array.from(standByDay.entries())
      .filter(([d]) => inDays(d, 7))
      .map(([, v]) => v);
    const hits7d = recent7dVals.filter((v) => v >= standTarget).length;
    return {
      value: valToday,
      target: standTarget,
      unit: '次',
      hit: valToday !== null && valToday >= standTarget,
      pct: valToday !== null ? roundN(Math.min(100, (valToday / Math.max(1, standTarget)) * 100), 1) : 0,
      hits_7d: hits7d,
      logged_7d: recent7dVals.length,
    };
  };

  const dailyHabits = {
    date: todayIso,
    water: dailyHabitSummary('water_hit', 'water_log', waterTarget, 'ml'),
    stand: standSummary(),
    steps: dailyHabitSummary('steps_hit', 'steps_log', stepsTarget, 'steps'),
    tea: dailyHabitSummary('tea_hit', 'tea_log', teaTarget, '次'),
  };

  const buffs: Array<{ id: string; label: string; kind: string; desc: string }> = [];
  if (dailyHabits.water.hit && dailyHabits.stand.hit && dailyHabits.steps.hit) {
    buffs.push({ id: 'daily_vitals_sweep', label: '今日底盘全满贯', kind: 'buff', desc: '喝水、起立与步数今日全部达标' });
  }
  if (staminaScore >= 80 && sleepScore !== null) {
    buffs.push({ id: 'full_tank', label: '满血运转', kind: 'buff', desc: '近 7 天睡眠与体能状态在线，脑力杠杆放大中' });
  }
  if (workouts7d.length >= wkTarget) {
    buffs.push({ id: 'iron_week', label: `本周运动达标 ×${workouts7d.length}`, kind: 'buff', desc: '固定日程中等强度运动已兑现' });
  }
  if (finance.connected && finance.runway.months >= 12) {
    buffs.push({ id: 'deep_runway', label: `缓冲 ${finance.runway.months} 月`, kind: 'buff', desc: '防守流动性充足，拥有说不的底气' });
  }
  if (finance.game_budget.cooldown_count > 0) {
    buffs.push({ id: 'cold_brake', label: `冷静刹车 ×${finance.game_budget.cooldown_count}`, kind: 'buff', desc: '成功靠 24h 规则打赢冲动机制' });
  }
  if (finance.game_budget.used_pct >= 80) {
    buffs.push({ id: 'game_cap_warn', label: `游戏预算 ${finance.game_budget.used_pct}%`, kind: 'debuff', desc: '逼近 1000 元/月硬顶，触发第 3/4 道闸门' });
  }
  if (sleep3d.length && sleep3d.reduce((a, b) => a + b, 0) / sleep3d.length < 6.5) {
    buffs.push({ id: 'sleep_debt', label: '睡眠债', kind: 'debuff', desc: '近 3 天睡眠不足，状态差先查身体别自我批判' });
  }
  if (wantedStars >= 3) {
    buffs.push({ id: 'overheat', label: '过载预警', kind: 'debuff', desc: '警星 ≥ 3，优先安排彻底脱离工作的回血' });
  }
  if (!buffs.length) {
    buffs.push({ id: 'steady_cruise', label: '巡航模式', kind: 'neutral', desc: '各项状态平稳，随时可接主线或自由漫游' });
  }

  // --- 5. Stats Series ---
  const dailyXp30d: Array<Record<string, any>> = [];
  for (let off = 29; off >= 0; off--) {
    const dCur = isoFromUtcMs(todayMs - off * 86_400_000);
    const row: Record<string, any> = { date: dCur.slice(5), full_date: dCur, total: 0 };
    for (const dimId of DIM_IDS) row[dimId] = 0;
    for (const it of xpItems) {
      if (it.date === dCur) {
        row[it.dim] += it.xp;
        row.total += it.xp;
      }
    }
    dailyXp30d.push(row);
  }

  const sleepSeries = events
    .filter((e) => (e.type === 'sleep_hit' || e.type === 'sleep_log') && e.value != null)
    .map((e) => ({ date: String(e.date || '').slice(0, 10), hours: Number(e.value), target: sleepTarget }))
    .slice(-30);

  const workoutByDay: Record<string, number> = {};
  for (const e of events) {
    if (e.type === 'workout_short' || e.type === 'workout_long') {
      const ds = String(e.date || '').slice(0, 10);
      workoutByDay[ds] = (workoutByDay[ds] || 0) + Number(e.value || 30);
    }
  }
  const workoutSeries = [];
  for (let off = 29; off >= 0; off--) {
    const ds = isoFromUtcMs(todayMs - off * 86_400_000);
    workoutSeries.push({ date: ds.slice(5), minutes: roundN(workoutByDay[ds] || 0, 1) });
  }

  const weightSeries = events
    .filter((e) => e.type === 'body_measure' && e.unit === 'kg' && e.value != null)
    .map((e) => ({ date: String(e.date || '').slice(0, 10), kg: Number(e.value) }))
    .slice(-30);

  const waterSeries = events
    .filter((e) => (e.type === 'water_hit' || e.type === 'water_log') && e.value != null)
    .map((e) => ({ date: String(e.date || '').slice(0, 10), ml: roundNonNegInt(Number(e.value)), target: waterTarget }))
    .slice(-30);

  const standSeries = Array.from(standByDay.entries())
    .sort(([da], [db]) => (da < db ? -1 : da > db ? 1 : 0))
    .map(([d, v]) => ({ date: d, hours: v, target: standTarget }))
    .slice(-30);

  const stepsSeries = events
    .filter((e) => (e.type === 'steps_hit' || e.type === 'steps_log') && e.value != null)
    .map((e) => ({ date: String(e.date || '').slice(0, 10), steps: roundNonNegInt(Number(e.value)), target: stepsTarget }))
    .slice(-30);

  const radar = attributes.map((a) => ({
    dim: a.zh,
    code: a.code,
    score: Math.min(100, Math.trunc(a.level * 12 + a.progress_pct * 0.12)),
    level: a.level,
  }));

  // Heatmap (182 days)
  const jMap = new Map(journals.map((j) => [j.date, j]));
  const evCounts: Record<string, number> = {};
  for (const e of events) {
    const d = String(e.date || '').slice(0, 10);
    if (d) evCounts[d] = (evCounts[d] || 0) + 1;
  }
  const heatmap = [];
  for (let off = 181; off >= 0; off--) {
    const curMs = todayMs - off * 86_400_000;
    const ds = isoFromUtcMs(curMs);
    const j = jMap.get(ds);
    const words = j ? j.words : 0;
    const ec = evCounts[ds] || 0;
    let level = 0;
    if (words >= 800 || ec >= 4) level = 4;
    else if (words >= 350 || ec >= 2) level = 3;
    else if (words >= 120 || ec >= 1) level = 2;
    else if (words > 0) level = 1;
    heatmap.push({
      date: ds,
      weekday: pyWeekday(curMs),
      words,
      events: ec,
      level,
      journal_path: j ? j.path : null,
    });
  }

  // --- 6. Trophies / Achievements ---
  const totalWorkouts = events.filter((e) => e.type === 'workout_short' || e.type === 'workout_long').length;
  const totalSleepHits = events.filter((e) => e.type === 'sleep_hit').length;
  const totalDailyVitalHits = events.filter((e) => e.type === 'water_hit' || e.type === 'stand_hit' || e.type === 'steps_hit' || e.type === 'tea_hit').length;
  const closedAdvice = adviceRows.filter((a) => !a.is_open).length;
  const backfilledDecisions = decisions.filter((d) => d.backfill_state === 'done').length;
  const totalFreeroam = allFreeroam.length;
  const totalComms = events.filter((e) => e.dim === 'comms').length;

  const achievements = [
    {
      id: 'ach_origin', title: 'ARCHITECT OF SELF', zh: '人生档案启动',
      desc: '创建 my-life 并持续写下 20 篇以上日记', rarity: 'RARE',
      progress: journals.length, target: 20, unlocked: journals.length >= 20,
      unlocked_date: journals.length >= 20 ? journals[journals.length - 20].date : null,
    },
    {
      id: 'ach_vault', title: 'EYES ON THE VAULT', zh: '家底首次收拢',
      desc: '打通 personal-finance 独立财务仓并完成首次全量盘点', rarity: 'RARE',
      progress: finance.snapshot_dates.length, target: 1,
      unlocked: finance.connected && finance.snapshot_dates.length >= 1,
      unlocked_date: finance.snapshot_dates[0] || null,
    },
    {
      id: 'ach_gates', title: 'FOUR GATES LOCKED', zh: '四道闸门已立',
      desc: '关闭免密支付并确立游戏充值月度硬顶规则', rarity: 'EPIC',
      progress: 2, target: 2, unlocked: true, unlocked_date: '2026-12-02',
    },
    {
      id: 'ach_paper_grinder', title: 'PAPER GRINDER', zh: '科研多线推进',
      desc: '在 work/README.md 沉淀 4 篇及以上核心研究工作', rarity: 'EPIC',
      progress: (workDoc.papers || []).length, target: 4,
      unlocked: (workDoc.papers || []).length >= 4, unlocked_date: '2026-12-07',
    },
    {
      id: 'ach_cold_brake', title: 'COLD BRAKE', zh: '冷静刹车大师',
      desc: '通过 24h 冷静期成功拦截 3 次冲动消费/充值', rarity: 'RARE',
      progress: finance.game_budget.cooldown_count, target: 3,
      unlocked: finance.game_budget.cooldown_count >= 3, unlocked_date: null,
    },
    {
      id: 'ach_iron_routine', title: 'IRON ROUTINE', zh: '体能重启 · 10 次实战',
      desc: '在事件流中累计记录 10 次中等强度及以上运动', rarity: 'RARE',
      progress: totalWorkouts, target: 10, unlocked: totalWorkouts >= 10, unlocked_date: null,
    },
    {
      id: 'ach_well_rested', title: 'FULL STAMINA', zh: '睡眠护城河',
      desc: '累计记录 7 个睡眠达标日（≥7.0h）', rarity: 'COMMON',
      progress: totalSleepHits, target: 7, unlocked: totalSleepHits >= 7, unlocked_date: null,
    },
    {
      id: 'ach_daily_vitals', title: 'HYDRATED & MOVING', zh: '日常底盘达人',
      desc: '累计达成 7 次每日喝水 / 起立 / 步数达标', rarity: 'COMMON',
      progress: totalDailyVitalHits, target: 7, unlocked: totalDailyVitalHits >= 7, unlocked_date: null,
    },
    {
      id: 'ach_smooth_talker', title: 'STEADY ON MIC', zh: '临场不慌',
      desc: '累计完成 5 次高质量临场汇报或向上指标翻译', rarity: 'RARE',
      progress: totalComms, target: 5, unlocked: totalComms >= 5, unlocked_date: null,
    },
    {
      id: 'ach_decision_closer', title: 'HEIST PAYOUT', zh: '决策回填闭环',
      desc: '完成至少 1 条决策日志的「实际结果」到期回填', rarity: 'EPIC',
      progress: backfilledDecisions, target: 1, unlocked: backfilledDecisions >= 1, unlocked_date: null,
    },
    {
      id: 'ach_advice_loop', title: 'SIGNAL OVER NOISE', zh: '反馈闭环者',
      desc: '在 AI 建议台账中验证并结案 10 条建议', rarity: 'RARE',
      progress: closedAdvice, target: 10, unlocked: closedAdvice >= 10, unlocked_date: null,
    },
    {
      id: 'ach_freeroam', title: 'FREE ROAM CITIZEN', zh: '不出售的生命时间',
      desc: '累计解锁 5 次不设产出目标的纯体验或关系陪伴', rarity: 'RARE',
      progress: totalFreeroam, target: 5, unlocked: totalFreeroam >= 5, unlocked_date: null,
    },
    {
      id: 'ach_fortress', title: '12-MONTH FORTRESS', zh: '一年底气护城河',
      desc: '防守流动性达到 ≥ 12 个月必要生活支出', rarity: 'LEGENDARY',
      progress: roundN(finance.runway.months, 1), target: 12,
      unlocked: finance.connected && finance.runway.months >= 12,
      unlocked_date: finance.connected && finance.runway.months >= 12 ? finance.latest_date : null,
    },
  ];

  // --- 7. Live Feed ---
  const liveFeed: Array<Record<string, any>> = [];
  for (const ev of [...events.slice(-25)].reverse()) {
    const [dim, xp, label] = eventXp(ev, xpRules);
    liveFeed.push({
      id: ev.id || '',
      date: String(ev.date || '').slice(0, 10),
      ts: ev.ts || '',
      kind: 'event',
      dim,
      xp,
      title: ev.note || label,
      meta: ev.value != null ? `${ev.value}${ev.unit || ''}` : '',
      source: ev.source || 'event',
      evidence: ev.evidence || '',
    });
  }
  for (const j of journals.slice(0, 8)) {
    liveFeed.push({
      id: `feed:journal:${j.date}`,
      date: j.date,
      ts: j.date,
      kind: 'journal',
      dim: 'discipline',
      xp: 5,
      title: `日记 · ${j.title}`,
      meta: `${j.words} 字`,
      source: 'journal',
      evidence: j.path,
    });
  }
  liveFeed.sort((a, b) => {
    const ka = `${a.date}\0${a.ts}`;
    const kb = `${b.date}\0${b.ts}`;
    return ka < kb ? 1 : ka > kb ? -1 : 0;
  });

  // --- 8. Codex ---
  const codexDocs: Array<Record<string, any>> = [];
  for (const j of journals) codexDocs.push({ kind: 'journal', title: j.title, date: j.date, words: j.words, excerpt: j.excerpt, path: j.path });
  for (const t of thoughts) codexDocs.push({ kind: 'thought', title: t.title, date: t.date, words: t.words, excerpt: t.excerpt, path: t.path, is_external: t.is_external });
  for (const d of decisions) codexDocs.push({ kind: 'decision', title: d.title, date: d.date, words: d.words, excerpt: d.excerpt, path: d.path, backfill_state: d.backfill_state, due: d.due });
  for (const v of valuesDocs) codexDocs.push({ kind: 'values', title: v.title, date: '', words: v.words, excerpt: v.excerpt, path: v.path });
  if (workDoc.content) {
    codexDocs.push({
      kind: 'work',
      title: workDoc.title,
      date: '',
      words: workDoc.words,
      excerpt: `${workDoc.papers.length} 篇论文 · ${workDoc.internships.length} 段核心实习`,
      path: workDoc.path,
    });
  }

  const totalWords =
    journals.reduce((s, j) => s + j.words, 0) +
    thoughts.reduce((s, t) => s + t.words, 0) +
    decisions.reduce((s, d) => s + d.words, 0);

  const { content: _wc, ...workPublic } = workDoc;

  const mlUpdated = formatIsoInTz(cloudMeta?.my_life_updated_at, tzOffsetHours);
  const pfUpdated = formatIsoInTz(cloudMeta?.finance_updated_at, tzOffsetHours);
  const tsCandidates = [mlUpdated, pfUpdated].filter((s): s is string => Boolean(s));
  let contentUpdatedAt = nowInfo.iso;
  if (tsCandidates.length) {
    tsCandidates.sort((a, b) => Date.parse(b) - Date.parse(a));
    contentUpdatedAt = tsCandidates[0];
  }

  return {
    generated_at: nowInfo.iso,
    content_updated_at: contentUpdatedAt,
    freshness: {
      content_updated_at: contentUpdatedAt,
      my_life_updated_at: mlUpdated,
      finance_updated_at: pfUpdated,
      my_life_sha: cloudMeta?.my_life_sha || null,
      finance_sha: cloudMeta?.finance_sha || null,
    },
    today: todayIso,
    cloud: cloudMeta,
    profile: {
      ...(config.profile || {}),
      ...overall,
      total_journals: journals.length,
      total_thoughts: thoughts.length,
      total_decisions: decisions.length,
      total_milestones: milestones.length,
      total_events: events.length,
      total_words: totalWords,
    },
    baselines,
    xp_rules: xpRules,
    repos: {
      my_life_path: cloudMeta?.my_life_repo || 'my-life',
      personal_finance_connected: finance.connected,
      personal_finance_path: finance.repo_path,
    },
    cores: {
      stamina: {
        score: staminaScore,
        sleep_score: sleepScore,
        workout_score: workoutScore,
        energy_score: roundN(energyScore, 1),
        avg_sleep_7d: avgSleep7d,
        sleep_days_7d: sleep7d.length,
        workouts_7d: workouts7d.length,
        workout_mins_7d: workoutMins7d,
        data_gap: staminaGap,
      },
      wanted: {
        stars: wantedStars,
        raw: wantedRaw,
        status:
          wantedStars >= 4
            ? 'CRITICAL · 立刻回血'
            : wantedStars >= 2
            ? 'ELEVATED · 注意消星'
            : wantedStars === 1
            ? 'LOW · 轻微压力'
            : 'CLEAR · 节奏从容',
        triggers: wantedTriggers,
        clears: wantedClears,
      },
      freeroam: {
        score: freeroamScore,
        count_14d: freeroam14d.length,
        days_since_last: daysSinceFreeroam,
        data_gap: freeroamGap,
      },
      daily_habits: dailyHabits,
      buffs,
    },
    attributes,
    missions: missionsOut,
    decisions: decisions.map(({ content: _dc, ...rest }) => rest),
    advice_ledger: {
      total: adviceRows.length,
      open_count: adviceRows.filter((a) => a.is_open).length,
      overdue_count: adviceRows.filter((a) => a.is_overdue).length,
      closed_count: closedAdvice,
      rows: adviceRows,
    },
    finance,
    trophies: {
      milestones,
      achievements,
      unlocked_count: achievements.filter((a) => a.unlocked).length,
      total_count: achievements.length,
    },
    stats_series: {
      daily_xp_30d: dailyXp30d,
      sleep_series: sleepSeries,
      workout_series: workoutSeries,
      weight_series: weightSeries,
      water_series: waterSeries,
      stand_series: standSeries,
      steps_series: stepsSeries,
      radar,
      heatmap,
    },
    work: workPublic,
    live_feed: liveFeed.slice(0, 30),
    codex: codexDocs,
  };
}
