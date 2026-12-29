/**
 * In-memory interactive Demo Sandbox API for static GitHub Pages builds (`VITE_DEMO_MODE=1`).
 * Loads synthetic `demo-bundle.json` once and handles live client-side mutations
 * (Daily Vitals +1 Cup / +1 Stand, Quick Actions, Missions, Runway Simulator, Finance Forms, Codex Docs)
 * without requiring any backend server.
 */

import type { AuthSession, PostEventPayload } from './api';
import type { HudState, ToastPayload } from './types';

interface DemoBundle {
  demo: boolean;
  state: HudState;
  docs: Record<string, { path: string; title: string; words: number; content: string }>;
}

let initialBundle: DemoBundle | null = null;
let liveState: HudState | null = null;
let liveDocs: Record<string, { path: string; title: string; words: number; content: string }> = {};

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function levelFromXp(xp: number, step = 100): { level: number; current: number; next: number; pct: number } {
  let lvl = 1;
  let rem = Math.max(0, Math.round(xp));
  let need = step;
  while (rem >= need) {
    rem -= need;
    lvl += 1;
    need = Math.round(step * (1 + (lvl - 1) * 0.25));
  }
  return { level: lvl, current: rem, next: need, pct: Math.min(100, Math.round((rem / Math.max(1, need)) * 100)) };
}

async function ensureBundle(): Promise<void> {
  if (liveState && initialBundle) return;
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  const res = await fetch(`${baseUrl}demo-bundle.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load demo bundle (${res.status})`);
  const parsed: DemoBundle = await res.json();
  initialBundle = deepClone(parsed);
  liveState = deepClone(parsed.state);
  liveDocs = parsed.docs || {};
}

export function resetDemoSandbox(): HudState | null {
  if (!initialBundle) return liveState;
  liveState = deepClone(initialBundle.state);
  return deepClone(liveState);
}

function bumpAttributeXp(
  st: HudState,
  dimId: string,
  xpGain: number
): Array<{ dim: string; code: string; zh: string; level: number }> {
  const levelUps: Array<{ dim: string; code: string; zh: string; level: number }> = [];
  if (xpGain <= 0) return levelUps;

  st.profile.total_xp += xpGain;
  const overall = levelFromXp(st.profile.total_xp, 300);
  st.profile.level = overall.level;
  st.profile.current_level_xp = overall.current;
  st.profile.next_level_xp = overall.next;
  st.profile.progress_pct = overall.pct;

  const attr = st.attributes.find((a) => a.id === dimId);
  if (attr) {
    const oldLvl = attr.level;
    attr.total_xp += xpGain;
    attr.recent_30d_xp += xpGain;
    const next = levelFromXp(attr.total_xp, 100);
    attr.level = next.level;
    attr.current_level_xp = next.current;
    attr.next_level_xp = next.next;
    attr.progress_pct = next.pct;
    if (attr.level > oldLvl) {
      levelUps.push({ dim: attr.id, code: attr.code, zh: attr.zh, level: attr.level });
    }
  }
  return levelUps;
}

function inferXp(payload: PostEventPayload): { dim: string; xp: number; title: string; meta: string } {
  const t = payload.type;
  const val = payload.value ?? payload.delta ?? 0;
  switch (t) {
    case 'water':
      return { dim: 'physique', xp: 5, title: `Hydration +${val} ml`, meta: `${val}ml` };
    case 'stand':
      return { dim: 'physique', xp: 5, title: `Stand break +${val}`, meta: `${val}x` };
    case 'steps':
      return { dim: 'physique', xp: 5, title: `Steps ${Number(val).toLocaleString()}`, meta: `${val}steps` };
    case 'workout':
      return { dim: 'physique', xp: 20, title: payload.note || `Workout ${val || 40} min`, meta: `${val || 40}min` };
    case 'sleep':
      return { dim: 'physique', xp: 8, title: payload.note || `Sleep ${val || 7.5}h`, meta: `${val || 7.5}h` };
    case 'body_measure':
      return { dim: 'physique', xp: 5, title: payload.note || `Weigh-in ${val} kg`, meta: `${val}kg` };
    case 'cooldown_saved':
      return { dim: 'discipline', xp: 25, title: payload.note || `24h Cooling-Off Saved ¥${val}`, meta: `¥${val}` };
    case 'freeroam_exp':
      return { dim: 'bonds', xp: 15, title: payload.note || 'Pure Leisure Experience', meta: 'Free Roam' };
    case 'comms_impromptu':
      return { dim: 'comms', xp: 20, title: payload.note || 'Structured Presentation Rep', meta: 'Comms' };
    case 'bonds_moment':
      return { dim: 'bonds', xp: 20, title: payload.note || 'Quality Time / Appreciation', meta: 'Bonds' };
    case 'deep_work':
      return { dim: 'craft', xp: 25, title: payload.note || `Deep Work ${val || 25} min`, meta: `${val || 25}min` };
    case 'finance_dca':
      return { dim: 'discipline', xp: 25, title: payload.note || 'Disciplined Index DCA', meta: 'DCA' };
    default:
      return { dim: payload.dim || 'craft', xp: 10, title: payload.note || t, meta: val ? `${val}` : '' };
  }
}

export const demoApi = {
  getSession: async (): Promise<AuthSession> => ({
    mode: 'local',
    auth_required: false,
    authenticated: true,
    configured: true,
  }),
  login: async () => ({ ok: true, authenticated: true, mode: 'local' }),
  logout: async () => ({ ok: true, authenticated: true }),

  getState: async (_refresh = false): Promise<HudState> => {
    await ensureBundle();
    return deepClone(liveState!);
  },

  getDoc: async (path: string) => {
    await ensureBundle();
    const doc = liveDocs[path];
    if (!doc) {
      throw new Error(`Demo document not found: ${path}`);
    }
    return deepClone(doc);
  },

  postEvent: async (
    payload: PostEventPayload
  ): Promise<{
    ok: boolean;
    inserted: boolean;
    xp: number;
    message?: string;
    state: HudState;
    toast?: ToastPayload;
    level_ups?: Array<{ dim: string; code: string; zh: string; level: number }>;
  }> => {
    await ensureBundle();
    const st = liveState!;
    const nowIso = new Date().toISOString();
    let xpAwarded = 0;
    let toastHeadline = '';
    let toastDetail = '';
    let levelUps: Array<{ dim: string; code: string; zh: string; level: number }> = [];

    const habits = st.cores.daily_habits;
    if (habits && (payload.type === 'water' || payload.type === 'stand' || payload.type === 'steps' || payload.type === 'tea')) {
      if (payload.type === 'tea' && !habits.tea) {
        habits.tea = {
          value: null,
          target: st.baselines?.daily_tea_target ?? 1,
          unit: '次',
          hit: false,
          pct: 0,
          hits_7d: 0,
          logged_7d: 0,
        };
      }
      const bucket = habits[payload.type]!;
      const prevHit = bucket.hit;
      const cur = Number(bucket.value || 0);
      const nextVal =
        typeof payload.delta === 'number'
          ? Math.max(0, cur + payload.delta)
          : Math.max(0, Number(payload.value ?? cur));
      bucket.value = nextVal;
      bucket.pct = Math.min(100, Math.round((nextVal / Math.max(1, bucket.target)) * 1000) / 10);
      bucket.hit = nextVal >= bucket.target;
      if (!prevHit && bucket.hit) {
        bucket.hits_7d += 1;
        xpAwarded = 5;
        levelUps = bumpAttributeXp(st, 'physique', xpAwarded);
      } else if (prevHit && !bucket.hit && bucket.hits_7d > 0) {
        bucket.hits_7d -= 1;
      }
      toastHeadline =
        payload.type === 'water'
          ? `Hydration → ${nextVal} ml`
          : payload.type === 'stand'
          ? `Stand Breaks → ${nextVal}x`
          : payload.type === 'tea'
          ? nextVal >= bucket.target
            ? `Tea Break → Checked in`
            : `Tea Break → ${nextVal}x`
          : `Steps → ${nextVal.toLocaleString()}`;
      toastDetail = bucket.hit
        ? 'Daily target reached! (+5 XP · Sandbox memory)'
        : `${bucket.pct}% of daily target (Sandbox memory)`;
      st.live_feed.unshift({
        id: `demo-${Date.now()}`,
        date: payload.date || st.today,
        ts: nowIso,
        kind: payload.type,
        dim: 'physique',
        title: payload.note?.trim() || toastHeadline,
        source: 'demo_sandbox',
        meta: `${nextVal}${bucket.unit}`,
        xp: xpAwarded,
        evidence: '',
      });
    } else {
      const info = inferXp(payload);
      xpAwarded = info.xp;
      levelUps = bumpAttributeXp(st, info.dim, xpAwarded);
      if (payload.type === 'freeroam_exp') {
        st.cores.wanted.stars = Math.max(0, Number((st.cores.wanted.stars - 1).toFixed(1)));
        st.cores.freeroam.count_14d += 1;
        st.cores.freeroam.score = Math.min(100, st.cores.freeroam.score + 5);
      }
      if (payload.type === 'cooldown_saved' && payload.value) {
        st.finance.game_budget.cooldown_saved_total_cny += Number(payload.value);
        st.finance.game_budget.cooldown_count += 1;
      }
      if (payload.type === 'workout') {
        st.cores.stamina.workouts_7d += 1;
        st.cores.stamina.workout_mins_7d += Number(payload.value || 40);
        st.cores.stamina.workout_score = Math.min(100, st.cores.stamina.workout_score + 12);
      }
      st.profile.total_events += 1;
      toastHeadline = `+${xpAwarded} XP · ${info.title}`;
      toastDetail = 'Recorded in live browser sandbox (no repo modified)';
      st.live_feed.unshift({
        id: `demo-${Date.now()}`,
        date: payload.date || st.today,
        ts: nowIso,
        kind: payload.type,
        dim: info.dim,
        title: info.title,
        source: 'demo_sandbox',
        meta: info.meta,
        xp: xpAwarded,
        evidence: '',
      });
    }

    st.generated_at = nowIso;
    if (st.freshness) {
      st.freshness.content_updated_at = nowIso;
    }

    return {
      ok: true,
      inserted: true,
      xp: xpAwarded,
      state: deepClone(st),
      toast: { kind: 'xp', headline: toastHeadline, detail: toastDetail },
      level_ups: levelUps,
    };
  },

  postEventsBatch: async (events: Array<Record<string, any>>) => {
    await ensureBundle();
    return { ok: true, inserted: events.length, skipped: 0, state: deepClone(liveState!) };
  },

  toggleMissionStep: async (mission_id: string, step_id: string) => {
    await ensureBundle();
    const st = liveState!;
    const mission = st.missions.find((m) => m.id === mission_id);
    let done = false;
    if (mission) {
      const step = mission.steps.find((s) => s.id === step_id);
      if (step) {
        step.done = !step.done;
        done = step.done;
        mission.done_steps = mission.steps.filter((s) => s.done).length;
        mission.progress_pct = Math.round((mission.done_steps / Math.max(1, mission.total_steps)) * 100);
        mission.is_completed = mission.done_steps >= mission.total_steps;
        if (done) bumpAttributeXp(st, mission.dim || 'craft', 20);
      }
    }
    return {
      ok: true,
      done,
      state: deepClone(st),
      toast: {
        kind: done ? 'mission' : 'xp',
        headline: done ? 'Mission step completed (+20 XP)' : 'Mission step reopened',
        detail: 'Updated in live browser sandbox',
      } as ToastPayload,
    };
  },

  addMission: async (payload: Record<string, any>) => {
    await ensureBundle();
    const st = liveState!;
    const rawSteps: string[] = Array.isArray(payload.steps) ? payload.steps : ['Milestone 1'];
    const steps = rawSteps.map((label, idx) => ({ id: `s${idx + 1}`, label, done: false }));
    st.missions.unshift({
      id: `demo-m-${Date.now()}`,
      title: String(payload.title || 'New Demo Mission'),
      dim: String(payload.dim || 'craft'),
      priority: String(payload.priority || 'P1'),
      deadline: payload.deadline || null,
      days_left: 30,
      is_overdue: false,
      is_urgent: false,
      is_completed: false,
      done_steps: 0,
      total_steps: steps.length,
      progress_pct: 0,
      steps,
    } as any);
    return {
      ok: true,
      state: deepClone(st),
      toast: { kind: 'mission', headline: 'Mission added to sandbox', detail: String(payload.title || '') } as ToastPayload,
    };
  },

  updateAdvice: async (index: number, nextState: string, feedback: string) => {
    await ensureBundle();
    const st = liveState!;
    const row = st.advice_ledger.rows.find((r) => r.index === index);
    if (row) {
      row.state = nextState;
      row.result = feedback;
    }
    return { ok: true, state: deepClone(st) };
  },

  patchBaselines: async (payload: Record<string, any>) => {
    await ensureBundle();
    const st = liveState!;
    if (typeof payload.monthly_essential_expense_cny === 'number' && payload.monthly_essential_expense_cny > 0) {
      const exp = payload.monthly_essential_expense_cny;
      st.finance.runway.monthly_essential_expense_cny = exp;
      st.finance.runway.calibrated = true;
      st.finance.runway.months = Number((st.finance.defensive_liquid / exp).toFixed(1));
      st.finance.runway.strict_months = Number((st.finance.strict_cash / exp).toFixed(1));
    }
    return {
      ok: true,
      state: deepClone(st),
      toast: { kind: 'xp', headline: 'Runway baseline calibrated', detail: 'Updated in sandbox memory' } as ToastPayload,
    };
  },

  addFinanceExpense: async (payload: Record<string, any>) => {
    await ensureBundle();
    const st = liveState!;
    const amt = Math.max(0, Number(payload.amount || 0));
    const gb = st.finance.game_budget;
    if (payload.category === '游戏充值') {
      if (String(payload.date || st.today).startsWith(gb.month)) {
        gb.recorded_cny = Number(((gb.recorded_cny ?? gb.spent_cny ?? 0) + amt).toFixed(2));
        if (!st.finance.cashflow?.game_pending?.date.startsWith(gb.month)) {
          gb.spent_cny = gb.recorded_cny;
          gb.remaining_cny = Math.max(0, Number((gb.cap_cny - gb.spent_cny).toFixed(2)));
          gb.used_pct = Number(((gb.spent_cny / Math.max(1, gb.cap_cny)) * 100).toFixed(1));
          gb.status = gb.used_pct >= 90 ? 'danger' : gb.used_pct >= 70 ? 'warn' : 'safe';
        }
      }
      gb.entries.unshift({
        date: String(payload.date || st.today),
        item: String(payload.item || 'Demo Expense'),
        amount_cny: amt,
        note: String(payload.note || ''),
      } as any);
    }
    return {
      ok: true,
      state: deepClone(st),
      toast: { kind: 'xp', headline: `Logged ¥${amt} expense`, detail: 'Updated in sandbox memory' } as ToastPayload,
    };
  },

  addFinanceAccount: async (payload: Record<string, any>) => {
    await ensureBundle();
    const st = liveState!;
    const balCny = Number(payload.balance || 0) * (Number(payload.fx) || 1);
    st.finance.accounts.unshift({
      date: String(payload.date || st.today),
      category: String(payload.category || '银行存款'),
      institution: String(payload.institution || 'Demo Bank'),
      name: String(payload.account_name || 'Demo Account'),
      value: balCny,
      note: String(payload.note || ''),
    } as any);
    st.finance.total_assets += balCny;
    st.finance.defensive_liquid += balCny;
    st.finance.runway.months = Number(
      (st.finance.defensive_liquid / Math.max(1, st.finance.runway.monthly_essential_expense_cny)).toFixed(1)
    );
    return { ok: true, inserted: true, state: deepClone(st) };
  },

  addFinanceInvestment: async (payload: Record<string, any>) => {
    await ensureBundle();
    const st = liveState!;
    const valCny = Number(payload.market_value || 0) * (Number(payload.fx) || 1);
    st.finance.top_holdings.unshift({
      name: String(payload.name || 'Index ETF'),
      code: String(payload.code || 'QQQ'),
      category: String(payload.category || '基金'),
      institution: String(payload.institution || 'Demo Broker'),
      currency: String(payload.currency || 'CNY'),
      value: valCny,
      pnl: 0,
      pnl_pct: 0,
      is_us_index: true,
    } as any);
    st.finance.total_invest += valCny;
    st.finance.total_assets += valCny;
    if (payload.is_dca) {
      st.finance.discipline.dca_count += 1;
      bumpAttributeXp(st, 'discipline', 25);
    }
    return { ok: true, inserted: true, state: deepClone(st) };
  },

  importVivoExport: async () => ({
    ok: false,
    error: 'Wearable ZIP/CSV import runs locally via Python backend (`./tools/start_hud.sh`).',
  }),

  importKeepSync: async () => ({
    ok: false,
    error: 'Keep sync runs locally via Python backend (`./tools/start_hud.sh`).',
  }),

  getGitStatus: async () => ({ demo: true, branch: 'main', clean: true }),
};
