export type HudStyle = 'vice' | 'tactical' | 'archive';
export type HudMode = 'system' | 'dark' | 'light';
export type ResolvedHudMode = 'dark' | 'light';
export type TabId = 'status' | 'stats' | 'missions' | 'finance' | 'trophies' | 'codex';

export interface XpEvidenceItem {
  id: string;
  date: string;
  title: string;
  xp: number;
  dim: string;
  source: string;
  evidence: string;
  event_type: string;
}

export interface AttributeStat {
  id: string;
  code: string;
  zh: string;
  desc: string;
  level: number;
  total_xp: number;
  current_level_xp: number;
  next_level_xp: number;
  progress_pct: number;
  recent_30d_xp: number;
  recent_30d_count: number;
  trend: 'up' | 'steady' | 'idle';
  formula_lines: string[];
  evidence: XpEvidenceItem[];
}

export interface MissionStep {
  id: string;
  title: string;
  done: boolean;
  done_date?: string;
}

export interface Mission {
  id: string;
  title: string;
  kind: 'main' | 'side' | string;
  dim: string;
  deadline: string | null;
  status: string;
  notes: string;
  steps: MissionStep[];
  done_steps: number;
  total_steps: number;
  progress_pct: number;
  days_left: number | null;
  is_completed: boolean;
  is_urgent: boolean;
  is_overdue: boolean;
}

export interface DecisionItem {
  date: string;
  title: string;
  status: string;
  due: string | null;
  months_gap: number | null;
  backfill_state: 'overdue' | 'due_now' | 'pending' | 'done' | 'unknown' | 'abandoned';
  rethink_filled: boolean;
  excerpt: string;
  words: number;
  path: string;
}

export interface AdviceRow {
  index: number;
  line_no: number;
  date: string;
  advice: string;
  source: string;
  state: string;
  result: string;
  age_days: number;
  is_open: boolean;
  is_overdue: boolean;
}

export interface FinanceState {
  connected: boolean;
  repo_path: string | null;
  latest_date: string | null;
  snapshot_dates: string[];
  tier?: string;
  total_assets: number;
  total_cash: number;
  strict_cash: number;
  defensive_liquid: number;
  total_invest: number;
  total_cost: number;
  total_pnl: number;
  total_pnl_pct: number;
  delta_cny: number;
  delta_pct: number;
  allocation: Array<{ category: string; color: string; value: number; pct: number }>;
  trend: Array<{ date: string; total: number; invest: number; cash: number }>;
  top_holdings: Array<{
    date: string;
    category: string;
    institution: string;
    name: string;
    code: string;
    currency: string;
    native: number;
    fx: number;
    value: number;
    cost: number | null;
    pnl: number | null;
    pnl_pct: number | null;
    is_us_index: boolean;
    note: string;
  }>;
  accounts: Array<{
    date: string;
    category: string;
    institution: string;
    name: string;
    currency: string;
    native: number;
    fx: number;
    value: number;
    note: string;
  }>;
  runway: {
    months: number;
    strict_months: number;
    monthly_essential_expense_cny: number;
    calibrated: boolean;
  };
  discipline: {
    us_index_cny: number;
    us_index_pct_of_invest: number;
    non_index_count: number;
    non_index_items: Array<{ name: string; code: string; category: string; institution: string; value: number }>;
    dca_count: number;
    dca_months: string[];
  };
  cashflow?: {
    estimate: { date: string; amount_cny: number } | null;
    game_pending: { date: string; label: string } | null;
    reminders: Array<{ kind: 'payday' | 'bill'; date: string; label: string; amount_cny: number | null }>;
  };
  game_budget: {
    recorded_cny?: number;
    month: string;
    cap_cny: number;
    spent_cny: number | null;
    remaining_cny: number | null;
    used_pct: number | null;
    status: 'safe' | 'warn' | 'danger' | 'unknown';
    entries: Array<{ id: string; date: string; item: string; amount_cny: number; note: string; source: string }>;
    cooldown_count: number;
    cooldown_saved_month_cny: number;
    cooldown_saved_total_cny: number;
  };
}

export interface Achievement {
  id: string;
  title: string;
  zh: string;
  desc: string;
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  progress: number;
  target: number;
  unlocked: boolean;
  unlocked_date: string | null;
}

export interface ToastPayload {
  id?: string;
  kind: 'xp' | 'mission' | 'levelup' | 'sync' | 'clear' | 'warn' | 'info';
  headline: string;
  detail: string;
  dim?: string;
  xp?: number;
}

export interface DailyHabitStat {
  value: number | null;
  target: number;
  unit: string;
  hit: boolean;
  pct: number;
  hits_7d: number;
  logged_7d: number;
}

export interface DailyHabits {
  date: string;
  water: DailyHabitStat;
  stand: DailyHabitStat;
  steps: DailyHabitStat;
  tea?: DailyHabitStat;
}

export interface HudState {
  generated_at: string;
  content_updated_at?: string;
  freshness?: {
    content_updated_at: string;
    my_life_updated_at: string | null;
    finance_updated_at: string | null;
    my_life_sha: string | null;
    finance_sha: string | null;
  };
  today: string;
  profile: {
    name: string;
    handle: string;
    subtitle: string;
    motto: string;
    level: number;
    rank_title: string;
    total_xp: number;
    current_level_xp: number;
    next_level_xp: number;
    progress_pct: number;
    total_journals: number;
    total_thoughts: number;
    total_decisions: number;
    total_milestones: number;
    total_events: number;
    total_words: number;
  };
  baselines: {
    sleep_target_hours: number;
    sleep_ideal_hours: number;
    weekly_workout_target: number;
    weekly_workout_minutes_target: number;
    daily_steps_target?: number;
    daily_stand_hours_target?: number;
    daily_water_target_ml?: number;
    daily_tea_target?: number;
    game_monthly_cap_cny: number;
    monthly_essential_expense_cny: number;
    monthly_essential_expense_calibrated: boolean;
    weight_baseline_kg: number | null;
    weight_target_kg: number | null;
    waist_baseline_cm: number | null;
  };
  xp_rules: {
    level_base: number;
    level_step: number;
    events: Record<string, { dim: string; xp: number; label: string }>;
  };
  repos: {
    my_life_path: string;
    personal_finance_connected: boolean;
    personal_finance_path: string | null;
  };
  cores: {
    stamina: {
      score: number;
      sleep_score: number | null;
      workout_score: number;
      energy_score: number;
      avg_sleep_7d: number | null;
      sleep_days_7d: number;
      workouts_7d: number;
      workout_mins_7d: number;
      data_gap: string | null;
    };
    wanted: {
      stars: number;
      raw: number;
      status: string;
      triggers: Array<{ delta: string; reason: string }>;
      clears: Array<{ delta: string; reason: string }>;
    };
    freeroam: {
      score: number;
      count_14d: number;
      days_since_last: number | null;
      data_gap: string | null;
    };
    daily_habits?: DailyHabits;
    buffs: Array<{ id: string; label: string; kind: 'buff' | 'debuff' | 'neutral'; desc: string }>;
  };
  attributes: AttributeStat[];
  missions: Mission[];
  decisions: DecisionItem[];
  advice_ledger: {
    total: number;
    open_count: number;
    overdue_count: number;
    closed_count: number;
    rows: AdviceRow[];
  };
  finance: FinanceState;
  trophies: {
    milestones: Array<{ date: string; event: string; meaning: string; path: string }>;
    achievements: Achievement[];
    unlocked_count: number;
    total_count: number;
  };
  stats_series: {
    daily_xp_30d: Array<Record<string, any>>;
    sleep_series: Array<{ date: string; hours: number; target: number }>;
    workout_series: Array<{ date: string; minutes: number }>;
    weight_series: Array<{ date: string; kg: number }>;
    water_series?: Array<{ date: string; ml: number; target: number }>;
    stand_series?: Array<{ date: string; hours: number; target: number }>;
    steps_series?: Array<{ date: string; steps: number; target: number }>;
    radar: Array<{ dim: string; code: string; score: number; level: number }>;
    heatmap: Array<{ date: string; weekday: number; words: number; events: number; level: number; journal_path: string | null }>;
  };
  work: {
    title: string;
    papers: Array<{ title: string; role: string; status: string }>;
    internships: Array<{ period: string; org: string; summary: string }>;
    education: Array<{ period: string; school: string; major: string; note: string }>;
    honors: string[];
    stack: string[];
    path: string;
  };
  live_feed: Array<{
    id: string;
    date: string;
    ts: string;
    kind: string;
    dim: string;
    xp: number;
    title: string;
    meta: string;
    source: string;
    evidence: string;
  }>;
  codex: Array<{
    kind: 'journal' | 'thought' | 'decision' | 'values' | 'work';
    title: string;
    date: string;
    words: number;
    excerpt: string;
    path: string;
    is_external?: boolean;
    backfill_state?: string;
    due?: string | null;
  }>;
}
