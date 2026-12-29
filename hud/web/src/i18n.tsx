import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AmbientChannel, FmStation } from './radioEngine';
import type { Achievement } from './types';

export type HudLang = 'en' | 'zh' | 'ja';
export type HudLangPref = 'auto' | HudLang;

const LS_LANG_PREF_KEY = 'hud_lang_pref_v2';
const LEGACY_LS_LANG_KEY = 'hud_lang';

export function normalizeLangCode(raw: string | null | undefined): HudLang | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (s === 'zh' || s.startsWith('zh-') || s.startsWith('zh_')) return 'zh';
  if (s === 'ja' || s === 'jp' || s.startsWith('ja-') || s.startsWith('ja_')) return 'ja';
  if (s === 'en' || s.startsWith('en-') || s.startsWith('en_')) return 'en';
  return null;
}

export function detectSystemLang(): HudLang {
  if (typeof navigator !== 'undefined') {
    const candidates: string[] = [];
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages);
    }
    if (navigator.language) {
      candidates.push(navigator.language);
    }
    for (const c of candidates) {
      const norm = normalizeLangCode(c);
      if (norm) return norm;
    }
  }
  return 'en';
}

function detectInitialLangPref(): { pref: HudLangPref; queryOverride: HudLang | null } {
  if (typeof window !== 'undefined') {
    try {
      const q = new URLSearchParams(window.location.search).get('lang');
      if (q && q.trim().toLowerCase() === 'auto') {
        return { pref: 'auto', queryOverride: null };
      }
      const qNorm = normalizeLangCode(q);
      if (qNorm) {
        return { pref: qNorm, queryOverride: qNorm };
      }
    } catch {
      // ignore
    }
    try {
      const savedPref = localStorage.getItem(LS_LANG_PREF_KEY);
      if (savedPref === 'auto' || savedPref === 'en' || savedPref === 'zh' || savedPref === 'ja') {
        return { pref: savedPref, queryOverride: null };
      }
      // One-time migration from legacy key only if explicitly set
      const legacy = normalizeLangCode(localStorage.getItem(LEGACY_LS_LANG_KEY));
      if (legacy) {
        return { pref: legacy, queryOverride: null };
      }
    } catch {
      // ignore
    }
  }
  return { pref: 'auto', queryOverride: null };
}

interface LangContextValue {
  lang: HudLang;
  langPref: HudLangPref;
  systemLang: HudLang;
  setLang: (next: HudLang) => void;
  setLangPref: (next: HudLangPref) => void;
  toggleLang: () => void;
  t: (en: string, zh: string, ja?: string) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  langPref: 'auto',
  systemLang: 'en',
  setLang: () => {},
  setLangPref: () => {},
  toggleLang: () => {},
  t: (en) => en,
});

const LANG_ORDER: HudLang[] = ['zh', 'en', 'ja'];

export const LangProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [systemLang, setSystemLang] = useState<HudLang>(detectSystemLang);
  const [langPref, setLangPrefState] = useState<HudLangPref>(() => detectInitialLangPref().pref);

  const lang: HudLang = langPref === 'auto' ? systemLang : langPref;

  useEffect(() => {
    const onLangChange = () => setSystemLang(detectSystemLang());
    window.addEventListener('languagechange', onLangChange);
    return () => window.removeEventListener('languagechange', onLangChange);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang === 'ja' ? 'ja' : 'en';
    document.title =
      lang === 'zh'
        ? 'VICE LIFE HUD · 实时人生控制台'
        : lang === 'ja'
        ? 'VICE LIFE HUD · リアルタイム人生コンソール'
        : 'VICE LIFE HUD · Real-Time Life Console';
  }, [lang]);

  const setLangPref = useCallback((next: HudLangPref) => {
    setLangPrefState(next);
    try {
      localStorage.setItem(LS_LANG_PREF_KEY, next);
      if (next === 'auto') {
        localStorage.removeItem(LEGACY_LS_LANG_KEY);
      } else {
        localStorage.setItem(LEGACY_LS_LANG_KEY, next);
      }
    } catch {
      // ignore
    }
  }, []);

  const setLang = useCallback(
    (next: HudLang) => {
      setLangPref(next);
    },
    [setLangPref]
  );

  const toggleLang = useCallback(() => {
    const idx = LANG_ORDER.indexOf(lang);
    const next = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
    setLangPref(next);
  }, [lang, setLangPref]);

  const t = useCallback(
    (en: string, zh: string, ja?: string) => {
      if (lang === 'zh') return zh;
      if (lang === 'ja') return ja ?? en;
      return en;
    },
    [lang]
  );

  const value = useMemo(
    () => ({ lang, langPref, systemLang, setLang, setLangPref, toggleLang, t }),
    [lang, langPref, systemLang, setLang, setLangPref, toggleLang, t]
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
};

export function useLang(): LangContextValue {
  return useContext(LangContext);
}

// ---------------------------------------------------------------------------
// Attribute Labels, Descriptions, Formulas & Achievements (EN / JA)
// ---------------------------------------------------------------------------

export const ATTR_EN_LABELS: Record<string, string> = {
  physique: 'Vitality & Energy',
  craft: 'Core Craft',
  comms: 'Comms & Clarity',
  discipline: 'Self-Control',
  bonds: 'Bonds & Leisure',
  runway: 'Financial Runway',
};

export const ATTR_JA_LABELS: Record<string, string> = {
  physique: '体力・活力',
  craft: 'コア実力',
  comms: '発信・表現',
  discipline: '自己規律',
  bonds: 'つながり・余暇',
  runway: '資産防衛',
};

const ATTR_CODE_TO_ID: Record<string, string> = {
  PHYSIQUE: 'physique',
  CRAFT: 'craft',
  COMMS: 'comms',
  DISCIPLINE: 'discipline',
  BONDS: 'bonds',
  RUNWAY: 'runway',
  体格精力: 'physique',
  专业硬实力: 'craft',
  表达协作: 'comms',
  纪律自控: 'discipline',
  关系与体验: 'bonds',
  财务护城河: 'runway',
};

export function localizeAttrLabel(idOrCode: string, zhFallback: string, lang: HudLang): string {
  const id = ATTR_CODE_TO_ID[idOrCode] || ATTR_CODE_TO_ID[zhFallback] || idOrCode.toLowerCase();
  if (lang === 'en') return ATTR_EN_LABELS[id] || zhFallback;
  if (lang === 'ja') return ATTR_JA_LABELS[id] || zhFallback;
  return zhFallback;
}

const ATTR_DESC_EN: Record<string, string> = {
  physique: 'Sleep, workouts, daily water / stand / steps baseline & body metrics',
  craft: 'Deep research, systems engineering, original essays & milestone shipping',
  comms: 'Structured impromptu answers, outcome translation & upfront boundary alignment',
  discipline: 'Four spending gates, 24h cooling-off brakes, index DCA & decision retro loops',
  bonds: 'Quality time with close ones, positive expression & output-free pure leisure',
  runway: 'Freedom buffer months, net worth growth, asset allocation & leisure cap bar',
};

const ATTR_DESC_JA: Record<string, string> = {
  physique: '睡眠・運動・水分/スタンド/歩数の日次基盤と体格ベースライン',
  craft: '論文・システム開発・深い思考メモと主要マイルストーンの推進',
  comms: '即興の構造化説明、成果の指標翻訳、前提と境界の事前すり合わせ',
  discipline: '支出の4関門、24時間冷却ブレーキ、指数定額積立、意思決定の振り返り',
  bonds: '大切な人との時間、前向きな感謝の発信、生産性抜きの純粋な余暇',
  runway: '生活防衛月数、純資産推移、資産配分と月間娯楽上限バー',
};

export function localizeAttrDesc(id: string, zhFallback: string, lang: HudLang): string {
  if (lang === 'en') return ATTR_DESC_EN[id] || localizeText(zhFallback, 'en');
  if (lang === 'ja') return ATTR_DESC_JA[id] || localizeText(zhFallback, 'ja');
  return zhFallback;
}

const ATTR_FORMULAS_EN: Record<string, string[]> = {
  physique: [
    'Moderate workout 20–44 min = +15 XP; ≥45 min = +25 XP',
    'Sleep goal hit (≥7.0h) = +8 XP; weight/waist log = +5 XP; steady diet = +8 XP',
    'Daily water / stand / steps target hit = +5 XP each (idempotent daily summary, zero gap penalty)',
    'Unplugged active rest & recovery = +15 XP (also clears 1 Overload Wanted Star)',
  ],
  craft: [
    'Paper milestone = +40 XP, submission = +80 XP, acceptance = +200 XP',
    'Research / system breakthrough = +25 XP, original essay = +15–20 XP, mission step = +30 XP',
    'Historical baseline automatically counts papers, internships & honors in work/README.md',
  ],
  comms: [
    'Structured calm answer under impromptu questioning = +25 XP',
    'High-clarity upward sync / translating tech work into metrics = +20 XP',
    'Upfront alignment on scope boundaries, acceptance criteria & stop-loss = +25 XP',
  ],
  discipline: [
    '24h cooling-off impulse brake = +30 XP; clean month within leisure cap = +60 XP',
    'Broad-index DCA executed = +25 XP; decision backfill closed = +35 XP; advice ledger closed = +15 XP',
    'Daily journal reflection = +5 XP/day (flat weight, never scaled by word padding)',
  ],
  bonds: [
    'Quality time or warm appreciation with family / partner / close friends = +20 XP',
    'Pure output-free leisure experience = +15 XP (boosts Free Roam & clears 1 star)',
    'Relationship radar offers gentle nudges only — zero negative penalties',
  ],
  runway: [
    'Synced live from sibling finance repo using native currency × fx + forward-fill',
    'Freedom Runway = Defensive Liquid Assets ÷ Monthly Essential Burn (+35 XP per 3-month tier)',
    'Monthly finance reconciliation snapshot = +30 XP; linked live to monthly leisure cap bar',
  ],
};

const ATTR_FORMULAS_JA: Record<string, string[]> = {
  physique: [
    '中強度の運動 20〜44分 = +15 XP、45分以上 = +25 XP',
    '睡眠達成（7.0時間以上）= +8 XP、体重・ウエスト測定 = +5 XP、安定した食事 = +8 XP',
    '毎日の水分・スタンド・歩数達成 = 各 +5 XP（日次合算更新・未記録でも減点なし）',
    '仕事から完全に離れる積極休息 = +15 XP（過負荷スターも 1 つ解除）',
  ],
  craft: [
    '論文ステップ推進 = +40 XP、投稿完了 = +80 XP、採択 = +200 XP',
    '研究・システム突破 = +25 XP、オリジナル思考メモ = +15〜20 XP、主要任務ステップ = +30 XP',
    'work/README.md の論文・インターン・受賞歴を基礎経験値として自動反映',
  ],
  comms: [
    '急な追質問で落ち着いて構造化回答 = +25 XP',
    '質の高い進捗共有・技術成果の指標化 = +20 XP',
    '境界条件・完了基準・撤退ラインの事前合意 = +25 XP',
  ],
  discipline: [
    '24時間冷却ブレーキ成功 = +30 XP、月末に娯楽上限を厳守 = +60 XP',
    '広範インデックス定額積立 = +25 XP、意思決定の振り返り完了 = +35 XP、AI 提案台帳クローズ = +15 XP',
    '日記での内省 = +5 XP/日（固定配点・文字数稼ぎなし）',
  ],
  bonds: [
    '家族・パートナー・親友との質の高い時間や前向きな感謝の発信 = +20 XP',
    '成果を求めない純粋な余暇体験 = +15 XP（フリーローム向上＋過負荷スター解除）',
    '人間関係レーダーは温かなリマインドのみ・減点ペナルティなし',
  ],
  runway: [
    '別リポジトリの資産データを原通貨×為替レート＋前方補完でリアルタイム集計',
    '生活防衛月数 = 防衛流動資産 ÷ 月間必要生活費（3ヶ月突破ごとに +35 XP）',
    '月次資産スナップショット照合 = +30 XP、月間娯楽上限バーとリアルタイム連動',
  ],
};

export function localizeAttrFormulas(id: string, zhLines: string[], lang: HudLang): string[] {
  if (lang === 'en') return ATTR_FORMULAS_EN[id] || zhLines.map((l) => localizeText(l, 'en'));
  if (lang === 'ja') return ATTR_FORMULAS_JA[id] || zhLines.map((l) => localizeText(l, 'ja'));
  return zhLines;
}

const ACHIEVEMENTS_EN: Record<string, { sub: string; desc: string }> = {
  ach_origin: {
    sub: 'Life Archive Launched',
    desc: 'Created your plain-text life archive and wrote 20+ journal entries',
  },
  ach_vault: {
    sub: 'First Full Balance Sheet',
    desc: 'Linked the isolated private finance repo and completed your first full snapshot',
  },
  ach_gates: {
    sub: 'Four Spending Gates Set',
    desc: 'Disabled passwordless impulse checkout and established a monthly leisure hard cap',
  },
  ach_paper_grinder: {
    sub: 'Multi-Track Research Craft',
    desc: 'Documented 4 or more core research works in work/README.md',
  },
  ach_cold_brake: {
    sub: '24h Impulse Brake Master',
    desc: 'Successfully stopped 3 impulse purchases using the 24-hour cooling-off rule',
  },
  ach_iron_routine: {
    sub: 'Vitality Reboot · 10 Sessions',
    desc: 'Logged 10 moderate-or-higher intensity workouts in the event stream',
  },
  ach_well_rested: {
    sub: 'Sleep Moat Builder',
    desc: 'Logged 7 days hitting the sleep target (≥7.0h)',
  },
  ach_daily_vitals: {
    sub: 'Daily Vitals Regular',
    desc: 'Hit daily hydration, stand, or steps targets 7 times total',
  },
  ach_smooth_talker: {
    sub: 'Composed Under Q&A',
    desc: 'Completed 5 structured talks, reviews, or upward metric translations',
  },
  ach_decision_closer: {
    sub: 'Decision Loop Closed',
    desc: 'Backfilled actual outcomes on at least 1 due decision retrospective',
  },
  ach_advice_loop: {
    sub: 'Feedback Loop Closer',
    desc: 'Verified and closed 10 items in the AI Advice Ledger',
  },
  ach_freeroam: {
    sub: 'Unmonetized Life Time',
    desc: 'Unlocked 5 pure output-free leisure or meaningful bond moments',
  },
  ach_fortress: {
    sub: '1-Year Freedom Runway',
    desc: 'Defensive liquidity reached ≥ 12 months of essential living expenses',
  },
};

const ACHIEVEMENTS_JA: Record<string, { sub: string; desc: string }> = {
  ach_origin: {
    sub: '人生アーカイブ起動',
    desc: 'ライフログを作成し、20件以上の日記を継続記録する',
  },
  ach_vault: {
    sub: '初の全資産棚卸し',
    desc: '独立した資産リポジトリを接続し、初回スナップショットを完了する',
  },
  ach_gates: {
    sub: '支出の4関門を設置',
    desc: 'ワンクリック衝動決済を切り、月間娯楽上限ルールを確立する',
  },
  ach_paper_grinder: {
    sub: '研究マルチトラック推進',
    desc: 'work/README.md に4件以上のコア研究・成果を蓄積する',
  },
  ach_cold_brake: {
    sub: '冷却ブレーキの達人',
    desc: '24時間冷却ルールで衝動買い・課金を3回ブロックする',
  },
  ach_iron_routine: {
    sub: '体力再起動 · 10回実践',
    desc: 'イベント履歴に中強度以上の運動を累計10回記録する',
  },
  ach_well_rested: {
    sub: '睡眠の防波堤',
    desc: '睡眠目標（7.0時間以上）の達成日を累計7日記録する',
  },
  ach_daily_vitals: {
    sub: '日常バイタルの達人',
    desc: '毎日の水分・スタンド・歩数の目標達成を累計7回記録する',
  },
  ach_smooth_talker: {
    sub: '本番に強い発信力',
    desc: '構造化された発表や指標ベースの進捗共有を累計5回達成する',
  },
  ach_decision_closer: {
    sub: '意思決定ループ完結',
    desc: '意思決定ログの「実際の結果」振り返りを1件以上完了する',
  },
  ach_advice_loop: {
    sub: 'フィードバック完結者',
    desc: 'AI 提案台帳で10件の提案を検証・クローズする',
  },
  ach_freeroam: {
    sub: '売り渡さない人生時間',
    desc: '成果を求めない純粋な余暇や大切な人との時間を累計5回記録する',
  },
  ach_fortress: {
    sub: '1年分の自由防衛線',
    desc: '防衛流動資産が月間必要生活費の12ヶ月以上に到達する',
  },
};

export function localizeAchievement(
  ach: Achievement,
  lang: HudLang
): { subtitle: string; desc: string } {
  if (lang === 'en') {
    const m = ACHIEVEMENTS_EN[ach.id];
    if (m) return { subtitle: m.sub, desc: m.desc };
    return { subtitle: localizeText(ach.zh, 'en'), desc: localizeText(ach.desc, 'en') };
  }
  if (lang === 'ja') {
    const m = ACHIEVEMENTS_JA[ach.id];
    if (m) return { subtitle: m.sub, desc: m.desc };
    return { subtitle: localizeText(ach.zh, 'ja'), desc: localizeText(ach.desc, 'ja') };
  }
  return { subtitle: ach.zh, desc: ach.desc };
}

// ---------------------------------------------------------------------------
// Finance Categories & Dynamic / Demo Text Localization (EN / JA)
// ---------------------------------------------------------------------------

export const FINANCE_CAT_EN: Record<string, string> = {
  银行存款: 'Bank Savings',
  支付宝: 'Digital Wallet',
  微信: 'WeChat Wallet',
  现金: 'Cash',
  理财: 'Cash Yield',
  基金: 'Index ETFs',
  股票: 'Equities',
  其他: 'Other',
  游戏充值: 'Gaming / Leisure',
  日常消费: 'Daily Living',
  体验与放松: 'Pure Experience',
};

export const FINANCE_CAT_JA: Record<string, string> = {
  银行存款: '銀行預金',
  支付宝: 'Alipay',
  微信: 'WeChat Pay',
  现金: '現金',
  理财: '短期運用',
  基金: 'インデックス投信',
  股票: '株式',
  其他: 'その他',
  游戏充值: 'ゲーム課金・娯楽',
  日常消费: '日常支出',
  体验与放松: '純粋な体験',
};

export function localizeFinanceCat(cat: string, lang: HudLang): string {
  if (lang === 'en') return FINANCE_CAT_EN[cat] || cat;
  if (lang === 'ja') return FINANCE_CAT_JA[cat] || cat;
  return cat;
}

const WEEKDAY_EN: Record<string, string> = {
  一: 'Mon',
  二: 'Tue',
  三: 'Wed',
  四: 'Thu',
  五: 'Fri',
  六: 'Sat',
  日: 'Sun',
  天: 'Sun',
};

const WEEKDAY_JA: Record<string, string> = {
  一: '月',
  二: '火',
  三: '水',
  四: '木',
  五: '金',
  六: '土',
  日: '日',
  天: '日',
};

function localizeDateWeekday(raw: string, lang: HudLang): string {
  const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})\s*周([一二三四五六日天])$/);
  if (!m) return raw;
  if (lang === 'ja') return `${m[1]} (${WEEKDAY_JA[m[2]] || m[2]})`;
  return `${m[1]} ${WEEKDAY_EN[m[2]] || ''}`.trim();
}

const EXACT_EN_MAP: Record<string, string> = {
  // Profile & Rank (exact engine.py strings + aliases)
  'ROOKIE · 初入赛道': 'ROOKIE · First Lap',
  'ROOKIE · 刚起步': 'ROOKIE · Starting Out',
  'HUSTLER · 稳步爬坡': 'HUSTLER · Steady Climb',
  'OPERATOR · 系统成型': 'OPERATOR · System Built',
  'OPERATOR · 自驱成型': 'OPERATOR · Self-Driven',
  'ARCHITECT · 掌控节奏': 'ARCHITECT · In Control',
  'ARCHITECT · 系统复利': 'ARCHITECT · Compounding',
  'VICE ICON · 自由有底气': 'VICE ICON · Built Free',
  'LEGEND · 长期主义大师': 'LEGEND · Long-Term Mastery',
  'LEGEND · 长期主义': 'LEGEND · Long-Term Mastery',
  '目标推动向前，生活本身让我觉得值得': 'Goals move me forward; life itself makes it worth living',

  // Overload Wanted (exact engine.py strings + aliases)
  'CLEAR · 节奏从容': 'CLEAR · Steady Pace',
  'CALM · 节奏从容': 'CALM · Steady Pace',
  'LOW · 轻微压力': 'LOW · Mild Tension',
  'ELEVATED · 注意消星': 'ELEVATED · Time to Unwind',
  'ELEVATED · 警惕过载': 'ELEVATED · Watch Overload',
  'HIGH · 建议立即降压': 'HIGH · Recover Soon',
  'CRITICAL · 立刻回血': 'CRITICAL · Recover Now',
  'CRITICAL · 必须休整': 'CRITICAL · Rest Now',

  // Buff labels & descriptions (exact engine.py strings)
  今日底盘全满贯: 'Daily Vitals Sweep',
  '喝水、起立与步数今日全部达标': 'Water, stand breaks, and daily steps all hit target today',
  满血运转: 'Full Stamina',
  '近 7 天睡眠与体能状态在线，脑力杠杆放大中': '7-day sleep and vitality are strong — cognitive leverage active',
  '固定日程中等强度运动已兑现': 'Scheduled moderate-intensity weekly workouts fulfilled',
  '防守流动性充足，拥有说不的底气': 'Strong defensive liquidity — calm leverage to say no',
  '成功靠 24h 规则打赢冲动机制': 'Beat impulse spending with the 24-hour cooling-off rule',
  '逼近 1000 元/月硬顶，触发第 3/4 道闸门': 'Approaching monthly leisure hard cap — cooling-off gates active',
  睡眠债: 'Sleep Debt',
  睡眠欠债: 'Sleep Debt',
  '近 3 天睡眠不足，状态差先查身体别自我批判': 'Low sleep over last 3 days — check recovery before self-criticism',
  过载预警: 'Overload Warning',
  '警星 ≥ 3，优先安排彻底脱离工作的回血': 'Wanted stars ≥ 3 — prioritize full unplugged recovery',
  巡航模式: 'Steady Cruise',
  '各项状态平稳，随时可接主线或自由漫游': 'All vitals steady — ready for missions or free roam',
  精力平稳: 'Steady Energy',
  持续开练: 'Active Streak',
  冷静刹车: 'Cooling-Off',
  纯体验充能: 'Free Roam',

  // Advice & Decision states / sources
  已采纳: 'Adopted',
  未采纳: 'Declined',
  已失效: 'Obsolete',
  待定: 'Pending',
  已执行: 'Executed',
  进行中: 'In Progress',
  已放弃: 'Abandoned',
  待执行: 'Planned',
  架构复盘: 'Architecture Review',
  财务复盘: 'Finance Review',
  精力复盘: 'Energy Review',
  习惯讨论: 'Habit Design',

  // Demo Missions (titles, notes, steps)
  '发布开源个人操作系统模板 v1.0': 'Ship Open-Source Personal OS Template v1.0',
  '示例主线任务：打磨本地 + 边缘云端双模式架构与文档。':
    'Sample main quest: polish local + edge-cloud dual-mode architecture and docs.',
  '完成 Markdown + JSONL 透明指标引擎': 'Complete Markdown + JSONL transparent metrics engine',
  '落地 6 套视觉主题与移动端 360px 零溢出适配': 'Ship 6 visual themes and zero-overflow 360px mobile layout',
  '补充 VICE FM 全球电台与离线白噪音': 'Add VICE FM global radio stations & offline ambient synth',
  '撰写完整中英双语部署文档并发布 Release': 'Write multilingual deployment docs and publish Release',

  '建立每周 3 次运动 + 7h 睡眠体能底盘': 'Build 3x/Week Workout + 7h Sleep Baseline',
  '不靠激情打卡，把运动固定进每周日历。':
    'Skip hype streaks — lock workouts into fixed weekly calendar slots.',
  '记录首月体重与睡眠基线': 'Log first-month weight and sleep baseline',
  '连续 4 周达成每周 3 次中等强度训练': 'Hit 3 moderate workouts per week for 4 straight weeks',
  '完成首次 5 公里轻松配速跑': 'Complete first easy-pace 5 km run',

  '结构化技术分享与公开表达实战': 'Structured Tech Talks & Public Clarity Reps',
  '结论先行，用 3 个锚点在 5 分钟内讲清楚系统权衡。':
    'Lead with the conclusion — explain system trade-offs in 5 minutes using 3 anchors.',
  '沉淀个人汇报 3 句式结构模板': 'Build a reusable 3-part briefing template',
  '在团队内做一次 15 分钟架构复盘分享': 'Deliver a 15-minute team architecture retrospective talk',

  '财务护城河与 24h 冷静消费演练': 'Financial Runway & 24h Cooling-Off Practice',
  '示例支线：保持 12 个月防守流动性 + 娱乐消费月度硬顶。':
    'Sample side quest: sustain 12-month defensive liquidity + monthly leisure hard cap.',
  '拆分独立私有财务仓并跑通月度快照': 'Isolate private finance repo and verify monthly snapshots',
  '连续 3 个月严守月度娱乐预算红线': 'Stay under monthly leisure hard cap for 3 consecutive months',

  // Demo Decisions & Excerpts
  '把财务原始明细拆进独立私有仓库': 'Isolate Raw Finance Data in a Separate Private Repo',
  '采用双仓物理隔离：': 'Adopted physical dual-repo isolation for financial privacy.',
  '用纯文本 Git 仓库管理个人长期记忆与复盘': 'Manage Long-Term Memory & Reviews in Plain-Text Git',
  '选择方案 2：': 'Chose Option 2: plain-text Markdown + append-only JSONL + local/cloud HUD.',

  // Demo Advice Ledger Rows (full + 34-char evidence prefix)
  '把个人财务明细拆进独立私有仓库，主档案仓只保留口径与脱敏行为事件':
    'Move raw finance logs to a separate private repo; keep only schema & redacted events in main repo',
  '2026-12-01 完成双仓隔离，静态包零敏感明文':
    '2026-12-01 Completed dual-repo isolation with zero sensitive plaintext in static bundle',
  '把娱乐消费设置月度硬顶 + 24h 冷静期规则，把冲动变成可量化正反馈':
    'Set a monthly leisure hard cap + 24h cooling-off rule to turn impulse restraint into measurable wins',
  '把娱乐消费设置月度硬顶 + 24h 冷静期规则，把冲动变成可量化正反':
    'Set a monthly leisure hard cap + 24h cooling-off rule for measurable restraint',
  '2026-12-24 实战触发冷静刹车一次，省下 ¥328':
    '2026-12-24 Triggered 24h cooling-off brake in practice, saving ¥328',
  '每周三固定留 45 分钟不排会，专门做一次中等强度体能训练':
    'Block a meeting-free 45-min slot every Wednesday for moderate-intensity training',
  '2026-12-23 已试行一次，继续观察两周':
    '2026-12-23 Completed first trial session; observing for 2 more weeks',
  '给每日写作加连续断签清零惩罚机制':
    'Add a streak-reset penalty for missing daily writing',
  '2026-12-20 明确拒绝：缺记录不扣分，避免虚假打卡焦虑':
    '2026-12-20 Declined: missing logs never penalize — avoid fake-streak anxiety',

  // Demo Milestones (event & meaning)
  '发布 VICE LIFE HUD 开源脱敏模板': 'Released VICE LIFE HUD Open-Source Starter Template',
  '把个人 Life-OS 工程化并分享给同样重视长期主义的建造者':
    'Productized personal Life-OS and shared it with builders who value long-term compounding',
  '上线 Cloudflare Pages 私有边缘鉴权 PWA': 'Launched Cloudflare Pages Private Edge-Auth PWA',
  '手机端随时安全读写双私有仓，无需维护常驻服务器':
    'Secure mobile read/write to dual private repos with zero always-on server maintenance',
  '完成双仓隔离的财务护城河盘点': 'Completed Dual-Repo Financial Runway Audit',
  '建立 12 个月防守流动性基线，用客观数据替代焦虑':
    'Established a 12-month defensive liquidity baseline, replacing anxiety with clear numbers',
  '启动纯文本个人档案与透明 XP 指标系统': 'Launched Plain-Text Life Archive & Transparent XP Engine',
  '告别断签惩罚型打卡，用真实证据驱动六维长期成长':
    'Left streak-anxiety apps behind — evidence-backed six-axis long-term growth',
  '独立主导核心系统重构并平稳上线': 'Led Core System Architecture Refactor to Smooth Launch',
  '验证了复杂工程从设计到落地的完整闭环能力':
    'Validated end-to-end ownership from system design to zero-incident rollout',

  // Demo Events & Live Feed Notes
  '示例晨起体重测量 72.5 kg': 'Demo morning weigh-in 72.5 kg',
  '力量训练 30min + 椭圆机 20min': 'Strength training 30 min + elliptical 20 min',
  '架构评审被追问存储方案权衡，先给结论再分两点对比讲清楚了':
    'Architecture review Q&A on storage trade-offs — led with conclusion + 2 clear anchors',
  '周末下午去城市公园散步喝手冲，完全不看工作消息':
    'Weekend park walk & pour-over coffee — completely unplugged from work chat',
  '按月度纪律定投全球宽基指数 ETF（示例数据）': 'Disciplined monthly DCA into global broad-index ETF (Demo)',
  '23:55 入睡，精神充沛': 'Asleep by 23:55, woke up energized',
  '跑步机坡度快走 35 分钟': 'Incline treadmill brisk walk 35 min',
  '睡眠质量稳步提升': 'Sleep quality steadily improving',
  '看到促销忍住 24h 后发现并不刚需，成功冷静刹车':
    'Waited 24h on a flash sale, realized it was unnecessary — brake succeeded',
  '和老朋友聚餐聊近况，互换了年度书单': 'Hotpot dinner with old friends, swapped annual reading lists',
  '周末自然醒 8 小时满血回充': 'Woke up naturally after 8h weekend sleep — full recharge',
  '户外慢跑 5km + 核心拉伸': 'Outdoor easy 5 km jog + core stretch',
  '状态平稳': 'Energy steady & rested',
  '专注电台 45 分钟完成边缘同步并发冲突修复':
    '45-min Focus Radio session: fixed edge sync concurrency conflict',
  '周一满血起床': 'Woke up refreshed (Monday)',

  // Demo Codex Docs (titles & excerpts)
  '如何建立可持续的运动与精力节律': 'Building a Sustainable Workout & Energy Rhythm',
  '用纯文本打造二十年不过时的个人记忆库': 'Building a 20-Year Future-Proof Plain-Text Memory Vault',
  '核心原则（示例模板）': 'Core Principles (Starter Template)',
  '这是一份可按你自己的价值观完全改写的原则起点。':
    'A customizable baseline of operating principles you can rewrite in your own voice.',
  '职业与项目履历（示例档案）': 'Career & Project Resume (Demo Profile)',
  '上午把双仓同步的并发冲突保护和 360px 手机端零溢出全部跑通，下午顺手整理了一套完全脱敏的开源 starter 模板。':
    'Verified dual-repo concurrency guards and zero-overflow 360px mobile layout, then packaged a clean open-source starter template.',
  '睡到自然醒满 8 小时，下午趁着晴天出门跑了 5 公里轻松配速，心率全程压在有氧区，跑完完全不觉得透支。':
    'Woke up naturally after 8h sleep and ran an easy 5 km in sunny weather — aerobic zone throughout, zero burnout.',
  '晚上和两个老朋友吃了一顿暖和的火锅，互换了今年的书单和几个踩坑经验。':
    'Had a warm hotpot dinner with two old friends, trading favorite books and hard-won lessons from the year.',
  '给自己放了一个真正的“无产出下午”：背着耳机去城市公园沿着湖边走了两圈，找了家安静的独立咖啡馆喝了一杯埃塞手冲，全程不看任何工作群消息。':
    'Took a true output-free afternoon: walked twice around the park lake with headphones, drank an Ethiopian pour-over, zero work messages.',
  '下午架构评审被临时追问为什么不引入外部数据库、而坚持纯文本 Markdown + JSONL。':
    'Asked unexpectedly during architecture review why we stick with plain-text Markdown + JSONL instead of an external database.',
  '晨起量了一次体重作为年末体能重建的客观基线（72.5 kg）。':
    'Logged morning weigh-in (72.5 kg) as an objective baseline for year-end physical rebuild.',
  '以前每次下决心“每天跑 10 公里”，第三天就会因为加班或下雨中断，随后陷入自责循环。':
    'Every rigid "run 10 km daily" resolution broke by day three and triggered a guilt spiral — switching to low-friction baselines fixed it.',
  '大多数笔记软件和习惯打卡 App 都有两个致命问题：一是数据锁死在私有格式或云端数据库里，二是 UI 过度强调“连续打卡不断签”，一旦漏记两天就容易彻底弃坑。':
    'Most note & habit apps lock data into proprietary clouds and punish broken streaks — plain-text Markdown + JSONL + Git fixes both.',

  // Demo Finance Accounts / Holdings / Expenses (actual sample-finance CSV strings + aliases)
  示例银行: 'Demo Bank',
  示例银行A: 'Demo Bank A',
  示例活期: 'Demo Cash',
  示例理财: 'Demo Yield',
  示例券商: 'Demo Broker',
  低波动稳健理财: 'Low-Volatility Cash Yield',
  防守流动性池: 'Defensive liquidity pool',
  活期应急储备: 'Emergency Cash Reserve',
  年末应急池达标: 'Year-end emergency fund target met',
  余额宝日常零钱: 'Daily Liquid Wallet',
  日常周转: 'Daily operating cash',
  '储蓄卡 0001': 'Checking · 0001',
  零钱账户: 'Liquid Wallet',
  'T+0 货币基金': 'T+0 Money Market',
  '纳斯达克100 ETF': 'Nasdaq-100 ETF',
  '标普500 ETF': 'S&P 500 ETF',
  '纳斯达克100 ETF（示例）': 'Nasdaq-100 ETF (Demo)',
  '标普500 指数基金（示例）': 'S&P 500 Index Fund (Demo)',
  示例宽基定投: 'Demo broad-index DCA',
  示例应急备用金: 'Synthetic emergency reserve',
  示例日常流动资金: 'Synthetic daily cash',
  示例短期流动性配置: 'Synthetic short-term liquidity',
  示例月卡订阅: 'Demo Monthly Pass',
  示例买断制独立游戏: 'Demo Indie Game Purchase',
  示例娱乐预算演示: 'Demo leisure budget sample',
  '12月示例定投': 'Dec demo DCA',
  '11月示例定投': 'Nov demo DCA',
  '10月示例持仓': 'Oct demo holding',
  '示例：48小时冷静后决定购入': 'Demo: purchased after 48h cooling-off',
};

const EXACT_JA_MAP: Record<string, string> = {
  // Profile & Rank (exact engine.py strings + aliases)
  'ROOKIE · 初入赛道': 'ROOKIE · スタート期',
  'ROOKIE · 刚起步': 'ROOKIE · スタート期',
  'HUSTLER · 稳步爬坡': 'HUSTLER · 着実な成長',
  'OPERATOR · 系统成型': 'OPERATOR · システム稼働',
  'OPERATOR · 自驱成型': 'OPERATOR · 自律モード',
  'ARCHITECT · 掌控节奏': 'ARCHITECT · ペース掌握',
  'ARCHITECT · 系统复利': 'ARCHITECT · 複利システム',
  'VICE ICON · 自由有底气': 'VICE ICON · 自由の基盤',
  'LEGEND · 长期主义大师': 'LEGEND · 長期主義の極み',
  'LEGEND · 长期主义': 'LEGEND · 長期主義の極み',
  '目标推动向前，生活本身让我觉得值得': '目標が前へ押し出し、暮らしそのものが生きる価値をくれる',

  // Overload Wanted (exact engine.py strings + aliases)
  'CLEAR · 节奏从容': 'CLEAR · 余裕のペース',
  'CALM · 节奏从容': 'CALM · 余裕のペース',
  'LOW · 轻微压力': 'LOW · 軽度の負荷',
  'ELEVATED · 注意消星': 'ELEVATED · 過負荷に注意',
  'ELEVATED · 警惕过载': 'ELEVATED · 過負荷に注意',
  'HIGH · 建议立即降压': 'HIGH · 今すぐ減速を推奨',
  'CRITICAL · 立刻回血': 'CRITICAL · 今すぐ休息を',
  'CRITICAL · 必须休整': 'CRITICAL · 休息が必須',

  // Buff labels & descriptions
  今日底盘全满贯: '今日のバイタル全達成',
  '喝水、起立与步数今日全部达标': '水分・スタンド・歩数が本日すべて目標達成',
  满血运转: '体力満タン',
  '近 7 天睡眠与体能状态在线，脑力杠杆放大中': '直近7日の睡眠と体力が好調・思考レバレッジ発動中',
  '固定日程中等强度运动已兑现': '予定通りの中強度トレーニングを達成済み',
  '防守流动性充足，拥有说不的底气': '十分な防衛流動資産を確保し、冷静な選択余力あり',
  '成功靠 24h 规则打赢冲动机制': '24時間ルールで衝動買いをブロック成功',
  '逼近 1000 元/月硬顶，触发第 3/4 道闸门': '月間娯楽上限に接近中・冷却ゲート作動',
  睡眠债: '睡眠負債',
  睡眠欠债: '睡眠負債',
  '近 3 天睡眠不足，状态差先查身体别自我批判': '直近3日の睡眠が不足・不調時は自己批判より休息優先',
  过载预警: '過負荷警告',
  '警星 ≥ 3，优先安排彻底脱离工作的回血': '過負荷スター3以上・仕事から完全に離れて回復優先',
  巡航模式: '安定巡航',
  '各项状态平稳，随时可接主线或自由漫游': '各指標が安定・メイン任務も余暇も自在な状態',
  精力平稳: 'エネルギー安定',
  持续开练: '運動継続中',
  冷静刹车: '冷却ブレーキ',
  纯体验充能: '自由充電',

  // Advice & Decision states / sources
  已采纳: '採用済み',
  未采纳: '不採用',
  已失效: '失効',
  待定: '保留中',
  已执行: '実行済み',
  进行中: '進行中',
  已放弃: '中止済み',
  待执行: '計画中',
  架构复盘: 'アーキテクチャ振り返り',
  财务复盘: '資産振り返り',
  精力复盘: 'コンディション振り返り',
  习惯讨论: '習慣設計',

  // Demo Missions (titles, notes, steps)
  '发布开源个人操作系统模板 v1.0': 'オープンソース個人 OS テンプレート v1.0 を公開',
  '示例主线任务：打磨本地 + 边缘云端双模式架构与文档。':
    'デモメイン任務：ローカル＋エッジクラウド両対応構成とドキュメントを仕上げる。',
  '完成 Markdown + JSONL 透明指标引擎': 'Markdown + JSONL 透明指標エンジンを完成',
  '落地 6 套视觉主题与移动端 360px 零溢出适配': '6テーマと 360px モバイル最適化を実装',
  '补充 VICE FM 全球电台与离线白噪音': 'VICE FM 世界ラジオとオフライン環境音を追加',
  '撰写完整中英双语部署文档并发布 Release': '多言語デプロイドキュメントを整備し Release を公開',

  '建立每周 3 次运动 + 7h 睡眠体能底盘': '週3回の運動 + 7時間睡眠の体力基盤を構築',
  '不靠激情打卡，把运动固定进每周日历。':
    '気合い任せにせず、毎週のカレンダーに運動枠を固定する。',
  '记录首月体重与睡眠基线': '初月の体重と睡眠ベースラインを記録',
  '连续 4 周达成每周 3 次中等强度训练': '4週連続で週3回の中強度トレーニングを達成',
  '完成首次 5 公里轻松配速跑': '初の 5km イージーペース走を完走',

  '结构化技术分享与公开表达实战': '構造化した技術発表・アウトプット実践',
  '结论先行，用 3 个锚点在 5 分钟内讲清楚系统权衡。':
    '結論ファーストで、3つの要点を使い5分で設計トレードオフを説明。',
  '沉淀个人汇报 3 句式结构模板': '3ステップ報告テンプレートを整備',
  '在团队内做一次 15 分钟架构复盘分享': 'チーム内で15分の設計振り返り発表を実施',

  '财务护城河与 24h 冷静消费演练': '資産防衛ランウェイと24時間冷却ブレーキ実践',
  '示例支线：保持 12 个月防守流动性 + 娱乐消费月度硬顶。':
    'デモサブ任務：12ヶ月分の防衛流動資産と月間娯楽上限を維持。',
  '拆分独立私有财务仓并跑通月度快照': '独立プライベート資産リポを分離し月次記録を確立',
  '连续 3 个月严守月度娱乐预算红线': '3ヶ月連続で月間娯楽上限を厳守',

  // Demo Decisions & Excerpts
  '把财务原始明细拆进独立私有仓库': '資産明細を独立したプライベートリポジトリへ分離',
  '采用双仓物理隔离：': '資産プライバシー保護のため2リポジトリ物理分離を採用。',
  '用纯文本 Git 仓库管理个人长期记忆与复盘': 'プレーンテキスト Git で長期記憶と振り返りを管理',
  '选择方案 2：': '案2を採用：Markdown + 追記専用 JSONL + ローカル/クラウド HUD。',

  // Demo Advice Ledger Rows
  '把个人财务明细拆进独立私有仓库，主档案仓只保留口径与脱敏行为事件':
    '資産明細を別個のプライベートリポへ分離し、メインリポは匿名化行動ログのみ保持',
  '2026-12-01 完成双仓隔离，静态包零敏感明文':
    '2026-12-01 2リポジトリ分離完了。静的バンドルに資産明文ゼロを確認',
  '把娱乐消费设置月度硬顶 + 24h 冷静期规则，把冲动变成可量化正反馈':
    '娯楽支出の月間上限＋24時間冷却ルールを設け、衝動抑制を定量的な成果に変換',
  '把娱乐消费设置月度硬顶 + 24h 冷静期规则，把冲动变成可量化正反':
    '娯楽支出の月間上限＋24時間冷却ルールで衝動抑制を定量化',
  '2026-12-24 实战触发冷静刹车一次，省下 ¥328':
    '2026-12-24 実践で24時間冷却ブレーキが発動し ¥328 節約',
  '每周三固定留 45 分钟不排会，专门做一次中等强度体能训练':
    '毎週水曜に会議なしの45分枠を固定し、中強度トレーニングに充てる',
  '2026-12-23 已试行一次，继续观察两周':
    '2026-12-23 初回トライアル完了。引き続き2週間観察中',
  '给每日写作加连续断签清零惩罚机制':
    '毎日執筆の連続記録が途切れたらリセットする罰則を追加する',
  '2026-12-20 明确拒绝：缺记录不扣分，避免虚假打卡焦虑':
    '2026-12-20 明確に不採用：未記録で減点せず、形だけの記録疲れを防ぐ',

  // Demo Milestones
  '发布 VICE LIFE HUD 开源脱敏模板': 'VICE LIFE HUD オープンソーステンプレートを公開',
  '把个人 Life-OS 工程化并分享给同样重视长期主义的建造者':
    '個人 Life-OS をプロダクト化し、長期主義を重視する開発者へ共有',
  '上线 Cloudflare Pages 私有边缘鉴权 PWA': 'Cloudflare Pages 認証付きエッジ PWA を稼働',
  '手机端随时安全读写双私有仓，无需维护常驻服务器':
    '常駐サーバー不要でスマホから2つのプライベートリポを安全に読み書き',
  '完成双仓隔离的财务护城河盘点': '2リポジトリ分離による資産防衛の棚卸し完了',
  '建立 12 个月防守流动性基线，用客观数据替代焦虑':
    '12ヶ月分の防衛流動基準を確立し、不安を客観データへ置き換え',
  '启动纯文本个人档案与透明 XP 指标系统': 'プレーンテキスト人生記録と透明 XP システムを起動',
  '告别断签惩罚型打卡，用真实证据驱动六维长期成长':
    '連続記録ペナルティから脱却し、実記録ベースで6軸の長期成長を可視化',
  '独立主导核心系统重构并平稳上线': 'コアシステム全面刷新を主導し無障害リリース',
  '验证了复杂工程从设计到落地的完整闭环能力':
    '複雑システムの設計から本番稼働までの一貫した遂行力を実証',

  // Demo Events & Live Feed Notes
  '示例晨起体重测量 72.5 kg': 'デモ朝の体重測定 72.5 kg',
  '力量训练 30min + 椭圆机 20min': '筋トレ 30分 + エリプティカル 20分',
  '架构评审被追问存储方案权衡，先给结论再分两点对比讲清楚了':
    '設計レビューの追質問に対し、結論ファースト＋2点の比較で明快に回答',
  '周末下午去城市公园散步喝手冲，完全不看工作消息':
    '週末の午後に公園散歩＆ハンドドリップ珈琲、仕事通知は完全オフ',
  '按月度纪律定投全球宽基指数 ETF（示例数据）': '規律に従い全世界指数 ETF を月次積立（デモ）',
  '23:55 入睡，精神充沛': '23:55 就寝、目覚め爽快',
  '跑步机坡度快走 35 分钟': 'トレッドミル傾斜ウォーキング 35分',
  '睡眠质量稳步提升': '睡眠の質が着実に向上',
  '看到促销忍住 24h 后发现并不刚需，成功冷静刹车':
    'セールを見て24時間待ち、不要と判断して冷却ブレーキ成功',
  '和老朋友聚餐聊近况，互换了年度书单': '旧友と鍋を囲んで近況共有、今年の読書リストを交換',
  '周末自然醒 8 小时满血回充': '週末に8時間ぐっすり自然起床で完全回復',
  '户外慢跑 5km + 核心拉伸': '屋外 5km ジョギング + 体幹ストレッチ',
  '状态平稳': 'コンディション安定',
  '专注电台 45 分钟完成边缘同步并发冲突修复':
    '集中タイマー 45分でエッジ同期の競合バグを修正',
  '周一满血起床': '月曜の朝、すっきり起床',

  // Demo Codex Docs (titles & excerpts)
  '如何建立可持续的运动与精力节律': '持続可能な運動とエネルギーリズムの作り方',
  '用纯文本打造二十年不过时的个人记忆库': '20年色褪せないプレーンテキスト個人記憶庫の構築',
  '核心原则（示例模板）': 'コア原則（スターターテンプレート）',
  '这是一份可按你自己的价值观完全改写的原则起点。':
    '自身の価値観に合わせて自由に書き換えられる原則の出発点です。',
  '职业与项目履历（示例档案）': 'キャリア・プロジェクト履歴（デモ）',
  '上午把双仓同步的并发冲突保护和 360px 手机端零溢出全部跑通，下午顺手整理了一套完全脱敏的开源 starter 模板。':
    '午前中に2リポ同期の競合保護と 360px モバイル最適化を検証し、午後に公開スターターテンプレートを整備。',
  '睡到自然醒满 8 小时，下午趁着晴天出门跑了 5 公里轻松配速，心率全程压在有氧区，跑完完全不觉得透支。':
    '8時間ぐっすり眠り、晴れた午後に 5km イージーラン。有酸素ゾーンを維持し疲労感ゼロで完走。',
  '晚上和两个老朋友吃了一顿暖和的火锅，互换了今年的书单和几个踩坑经验。':
    '旧友2人と温かい鍋を囲み、今年の読書リストや実体験の学びを交換した。',
  '给自己放了一个真正的“无产出下午”：背着耳机去城市公园沿着湖边走了两圈，找了家安静的独立咖啡馆喝了一杯埃塞手冲，全程不看任何工作群消息。':
    '完全なオフの午後を満喫。公園の湖畔を歩き、静かなカフェで手淹れコーヒーを飲み、仕事通知は一切見ず。',
  '下午架构评审被临时追问为什么不引入外部数据库、而坚持纯文本 Markdown + JSONL。':
    '午後の設計レビューで、外部DBを使わず Markdown + JSONL にこだわる理由を急遽質問された。',
  '晨起量了一次体重作为年末体能重建的客观基线（72.5 kg）。':
    '年末の体力再構築に向けた客観ベースラインとして朝の体重（72.5 kg）を記録。',
  '以前每次下决心“每天跑 10 公里”，第三天就会因为加班或下雨中断，随后陷入自责循环。':
    '「毎日10km走る」と意気込んでは3日で挫折していた悪循環を、低摩擦ベースライン設計で解消した記録。',
  '大多数笔记软件和习惯打卡 App 都有两个致命问题：一是数据锁死在私有格式或云端数据库里，二是 UI 过度强调“连续打卡不断签”，一旦漏记两天就容易彻底弃坑。':
    '独自クラウドへの囲い込みと連続記録ペナルティという2大課題を、Markdown + JSONL + Git で根本解決する設計論。',

  // Demo Finance Accounts / Holdings / Expenses
  示例银行: 'デモ銀行',
  示例银行A: 'デモ銀行A',
  示例活期: 'デモ普通口座',
  示例理财: 'デモ短期運用',
  示例券商: 'デモ証券',
  低波动稳健理财: '低変動安定運用',
  防守流动性池: '防衛流動資金プール',
  活期应急储备: '普通預金・緊急予備費',
  年末应急池达标: '年末の緊急資金目標を達成',
  余额宝日常零钱: '日常流動ウォレット',
  日常周转: '日常運転資金',
  '储蓄卡 0001': '普通預金 · 0001',
  零钱账户: '流動ウォレット',
  'T+0 货币基金': 'T+0 マネーマーケット',
  '纳斯达克100 ETF': 'NASDAQ-100 ETF',
  '标普500 ETF': 'S&P 500 ETF',
  '纳斯达克100 ETF（示例）': 'NASDAQ-100 ETF（デモ）',
  '标普500 指数基金（示例）': 'S&P 500 インデックス投信（デモ）',
  示例宽基定投: 'デモ広範指数積立',
  示例应急备用金: 'デモ緊急予備資金',
  示例日常流动资金: 'デモ日常運転資金',
  示例短期流动性配置: 'デモ短期流動資産',
  示例月卡订阅: 'デモ月額パス',
  示例买断制独立游戏: 'デモ買切りインディーゲーム',
  示例娱乐预算演示: 'デモ娯楽予算サンプル',
  '12月示例定投': '12月デモ積立',
  '11月示例定投': '11月デモ積立',
  '10月示例持仓': '10月デモ保有',
  '示例：48小时冷静后决定购入': 'デモ：48時間の冷却後に購入を決定',
};

export function localizeText(raw: string | null | undefined, lang: HudLang): string {
  if (!raw) return '';
  if (lang === 'zh') return raw;
  const trimmed = raw.trim();
  const exactMap = lang === 'ja' ? EXACT_JA_MAP : EXACT_EN_MAP;
  const catMap = lang === 'ja' ? FINANCE_CAT_JA : FINANCE_CAT_EN;

  if (exactMap[trimmed]) return exactMap[trimmed];
  if (catMap[trimmed]) return catMap[trimmed];

  // Standalone date + weekday (e.g. "2026-12-28 周一")
  if (/^\d{4}-\d{2}-\d{2}\s*周[一二三四五六日天]$/.test(trimmed)) {
    return localizeDateWeekday(trimmed, lang);
  }

  let s = trimmed;

  // Dynamic patterns — Buffs
  const bufRunway = s.match(/^缓冲\s*([\d.]+)\s*月$/);
  if (bufRunway) return lang === 'ja' ? `防衛 ${bufRunway[1]} ヶ月` : `Runway ${bufRunway[1]} mo`;

  const bufCool = s.match(/^冷静刹车\s*[×x](\d+)$/i);
  if (bufCool) return lang === 'ja' ? `24h冷却 ×${bufCool[1]}` : `24h Brake ×${bufCool[1]}`;

  const bufIron = s.match(/^本周运动达标\s*[×x](\d+)$/i);
  if (bufIron) return lang === 'ja' ? `週間運動達成 ×${bufIron[1]}` : `Weekly Workouts ×${bufIron[1]}`;

  const bufGameCap = s.match(/^游戏预算\s*([\d.]+)%$/);
  if (bufGameCap) return lang === 'ja' ? `娯楽上限 ${bufGameCap[1]}%` : `Leisure Cap ${bufGameCap[1]}%`;

  // Dynamic patterns — Overload Triggers, Clears & Data Gaps
  const trigDdl = s.match(/^临近硬截止（≤3 天）：(.+)$/);
  if (trigDdl) {
    const names = trigDdl[1]
      .split('、')
      .map((x) => localizeText(x, lang))
      .join(lang === 'ja' ? '・' : ', ');
    return lang === 'ja' ? `直近の締切（3日以内）：${names}` : `Imminent deadline (≤3d): ${names}`;
  }

  const trigSleep3 = s.match(/^近\s*3\s*天平均睡眠仅\s*([\d.]+)h（低于 6\.5h）$/);
  if (trigSleep3) {
    return lang === 'ja'
      ? `直近3日の平均睡眠が ${trigSleep3[1]}h（6.5h 未満）`
      : `3-day average sleep only ${trigSleep3[1]}h (<6.5h)`;
  }

  const trigOverload7 = s.match(/^近\s*7\s*天记录了\s*(\d+)\s*次熬夜\/过载信号$/);
  if (trigOverload7) {
    return lang === 'ja'
      ? `直近7日に夜更かし・過負荷シグナルが ${trigOverload7[1]} 件`
      : `${trigOverload7[1]} late-night / overload signal(s) in last 7d`;
  }

  const trigStress = s.match(/^近期日记存在压力信号（([^）]+)）$/);
  if (trigStress) {
    return lang === 'ja'
      ? `最近の日記にストレス兆候（${trigStress[1]}）`
      : `Recent journal stress signal (${trigStress[1]})`;
  }

  const trigSleep = s.match(/^近\s*7\s*天睡眠均值偏低（([\d.]+)h）$/);
  if (trigSleep) {
    return lang === 'ja'
      ? `直近7日の平均睡眠が不足（${trigSleep[1]}h）`
      : `Low 7-day average sleep (${trigSleep[1]}h)`;
  }

  if (/^近\s*14\s*天(?:未记录无产出纯体验|暂无纯体验记录)/.test(s)) {
    return lang === 'ja'
      ? '直近14日間に純粋な余暇体験の記録がありません（息抜き時間を確保しましょう）'
      : 'No pure leisure experience logged in the past 14 days — protect your free time';
  }

  const clearStar = s.match(/^消星成功：(.+)（([^）]+)）$/);
  if (clearStar) {
    const inner = localizeText(clearStar[1], lang);
    return lang === 'ja' ? `過負荷スター解除：${inner}（${clearStar[2]}）` : `Star cleared: ${inner} (${clearStar[2]})`;
  }

  if (/^近\s*7\s*天暂无睡眠数据/.test(s)) {
    return lang === 'ja'
      ? '直近7日間の睡眠ログがありません（0点減点なし・クイック記録またはウェアラブル取込で追加可能）'
      : 'No sleep data in the last 7 days (never penalized as 0; log via Quick Actions or wearable import)';
  }

  if (/^近\s*14\s*天尚未记录纯体验活动/.test(s)) {
    return lang === 'ja'
      ? '直近14日間の純粋な余暇記録がありません（息抜きしたら「+ 純粋体験」で記録）'
      : 'No pure leisure activities logged in the last 14 days (tap "+ Leisure" whenever you unwind)';
  }

  // Dynamic patterns — Archive Evidence Titles (engine.py)
  const evMilestone = s.match(/^里程碑\s*·\s*(.+)$/);
  if (evMilestone) {
    const inner = localizeText(evMilestone[1], lang);
    return lang === 'ja' ? `マイルストーン · ${inner}` : `Milestone · ${inner}`;
  }

  const evJournalRef = s.match(/^日记自省\s*·\s*(.+)$/);
  if (evJournalRef) {
    const inner = localizeDateWeekday(evJournalRef[1], lang);
    return lang === 'ja' ? `日記内省 · ${inner}` : `Journal Reflection · ${inner}`;
  }

  const evThought = s.match(/^思考沉淀\s*·\s*(.+)$/);
  if (evThought) {
    const inner = localizeText(evThought[1], lang);
    return lang === 'ja' ? `思考メモ · ${inner}` : `Thought Essay · ${inner}`;
  }

  const evDec = s.match(/^结构化决策\s*·\s*(.+)$/);
  if (evDec) {
    const inner = localizeText(evDec[1], lang);
    return lang === 'ja' ? `構造化意思決定 · ${inner}` : `Structured Decision · ${inner}`;
  }

  const evDecDone = s.match(/^决策回填闭环\s*·\s*(.+)$/);
  if (evDecDone) {
    const inner = localizeText(evDecDone[1], lang);
    return lang === 'ja' ? `意思決定振り返り完了 · ${inner}` : `Decision Backfill · ${inner}`;
  }

  const evAdvice = s.match(/^建议台账闭环（([^）]+)）\s*·\s*(.+)$/);
  if (evAdvice) {
    const st = localizeText(evAdvice[1], lang);
    const body = localizeText(evAdvice[2], lang);
    return lang === 'ja' ? `提案台帳クローズ（${st}）· ${body}` : `Advice Closed (${st}) · ${body}`;
  }

  const evPaper = s.match(/^论文成果\s*·\s*(.+?)（([^）]+)）$/);
  if (evPaper) {
    const st = localizeText(evPaper[2], lang);
    return lang === 'ja' ? `論文成果 · ${evPaper[1]}（${st}）` : `Paper · ${evPaper[1]} (${st})`;
  }

  const evIntern = s.match(/^实习实战\s*·\s*(.+)$/);
  if (evIntern) {
    return lang === 'ja' ? `インターン実績 · ${evIntern[1]}` : `Internship · ${evIntern[1]}`;
  }

  const evHonors = s.match(/^奖学金与竞赛荣誉（(\d+)\s*项）$/);
  if (evHonors) {
    return lang === 'ja' ? `奨学金・受賞歴（${evHonors[1]} 件）` : `Scholarships & Honors (${evHonors[1]})`;
  }

  const evPfSnap = s.match(/^财务快照对账\s*·\s*(.+)$/);
  if (evPfSnap) {
    return lang === 'ja' ? `資産スナップショット照合 · ${evPfSnap[1]}` : `Finance Snapshot Reconciled · ${evPfSnap[1]}`;
  }

  const evRunwayTier = s.match(/^自由缓冲达成\s*(\d+)\s*个月护城河$/);
  if (evRunwayTier) {
    return lang === 'ja'
      ? `生活防衛ランウェイ ${evRunwayTier[1]} ヶ月達成`
      : `Freedom Runway Milestone · ${evRunwayTier[1]} Months`;
  }

  const workExcerpt = s.match(/^(\d+)\s*篇论文\s*·\s*(\d+)\s*段核心实习$/);
  if (workExcerpt) {
    return lang === 'ja'
      ? `論文 ${workExcerpt[1]} 件 · コアインターン ${workExcerpt[2]} 件`
      : `${workExcerpt[1]} paper${workExcerpt[1] === '1' ? '' : 's'} · ${workExcerpt[2]} core internship${workExcerpt[2] === '1' ? '' : 's'}`;
  }

  // Dynamic patterns — Live Feed & Daily Vitals
  const feedWater = s.match(/^今日喝水\s*([\d,]+)\s*ml(?:（达标）)?$/);
  if (feedWater) {
    const hit = s.includes('达标');
    return lang === 'ja'
      ? `今日の水分 ${feedWater[1]} ml${hit ? '（達成）' : ''}`
      : `Hydration ${feedWater[1]} ml${hit ? ' (Goal hit)' : ''}`;
  }

  const feedStand = s.match(/^今日起立\s*(\d+)\s*次(?:（达标）)?$/);
  if (feedStand) {
    const hit = s.includes('达标');
    return lang === 'ja'
      ? `今日のスタンド ${feedStand[1]} 回${hit ? '（達成）' : ''}`
      : `Stand breaks ${feedStand[1]}x${hit ? ' (Goal hit)' : ''}`;
  }

  const feedSteps = s.match(/^今日步数\s*([\d,]+)\s*步(?:（达标）)?$/);
  if (feedSteps) {
    const hit = s.includes('达标');
    return lang === 'ja'
      ? `今日の歩数 ${feedSteps[1]} 歩${hit ? '（達成）' : ''}`
      : `Daily steps ${feedSteps[1]}${hit ? ' (Goal hit)' : ''}`;
  }

  const feedTea = s.match(/^今日下午茶\s*(\d+)\s*次(?:（达标）)?$/);
  if (feedTea) {
    const hit = s.includes('达标');
    return lang === 'ja'
      ? `今日のティーブレイク ${feedTea[1]} 回${hit ? '（記録済）' : ''}`
      : `Tea break ${feedTea[1]}x${hit ? ' (Checked in)' : ''}`;
  }

  const metaCount = s.match(/^(\d+)\s*次$/);
  if (metaCount) return lang === 'ja' ? `${metaCount[1]}回` : `${metaCount[1]}x`;

  const metaWords = s.match(/^(\d+)\s*字$/);
  if (metaWords) return lang === 'ja' ? `${metaWords[1]} 文字` : `${metaWords[1]} words`;

  const feedJournal = s.match(/^日记\s*·\s*(.+)$/);
  if (feedJournal) {
    const inner = localizeDateWeekday(feedJournal[1], lang);
    return lang === 'ja' ? `日記 · ${inner}` : `Journal · ${inner}`;
  }

  if (s.includes('示例体重')) {
    const m = s.match(/([\d.]+)\s*kg/);
    if (lang === 'ja') return m ? `デモ体重記録 ${m[1]} kg（安定推移）` : 'デモ体重記録';
    return m ? `Demo weigh-in ${m[1]} kg, steady downward trend` : 'Demo weigh-in logged';
  }
  if (s.includes('示例') && s.includes('运动')) {
    return lang === 'ja' ? 'デモ運動セッション完了' : 'Demo workout session completed';
  }

  // Fallback category & exact replacement inside compound strings
  for (const [zhKey, locVal] of Object.entries(catMap)) {
    if (s.includes(zhKey)) s = s.split(zhKey).join(locVal);
  }
  for (const [zhKey, locVal] of Object.entries(exactMap)) {
    if (s.includes(zhKey)) s = s.split(zhKey).join(locVal);
  }
  return s;
}

export function fmtShortMoneyLang(val: number, privacy: boolean, lang: HudLang): string {
  if (privacy) return '¥ •••';
  const sign = val < 0 ? '-' : '';
  const a = Math.abs(val);
  if (lang === 'en') {
    if (a >= 1e6) return `${sign}¥${(a / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `${sign}¥${(a / 1e3).toFixed(1)}k`;
    return `${sign}¥${a.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  if (lang === 'ja') {
    if (a >= 1e8) return `${sign}¥${(a / 1e8).toFixed(2)}億`;
    if (a >= 1e4) return `${sign}¥${(a / 1e4).toFixed(1)}万`;
    return `${sign}¥${a.toLocaleString('ja-JP', { maximumFractionDigits: 0 })}`;
  }
  if (a >= 1e8) return `${sign}¥${(a / 1e8).toFixed(2)}亿`;
  if (a >= 1e4) return `${sign}¥${(a / 1e4).toFixed(1)}万`;
  return `${sign}¥${a.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
}

// ---------------------------------------------------------------------------
// Complete English & Japanese Localization for all 98 VICE FM Stations + 4 Ambient Channels
// ---------------------------------------------------------------------------

const STATION_EN: Record<string, { city: string; tag: string; vibe: string }> = {
  kexp: { city: 'Seattle · USA', tag: 'US Indie', vibe: 'Indie Rock & Live Sessions' },
  kcrw: { city: 'Los Angeles · USA', tag: 'LA Eclectic', vibe: '24/7 Music Discovery · California' },
  rp_main: { city: 'California · USA', tag: '320K Hi-Fi', vibe: 'Ad-Free Eclectic Audiophile Mix' },
  radioparadise: { city: 'California · USA', tag: 'Mellow Mix', vibe: 'Ad-Free Chill Rock & Folk' },
  rp_rock: { city: 'California · USA', tag: '320K Rock', vibe: 'Ad-Free Classic & Alt Rock' },
  rp_global: { city: 'California · USA', tag: '320K Global', vibe: 'Ad-Free World Music Fusion' },
  wnyc: { city: 'New York · USA', tag: 'NYC Public', vibe: 'NY Public Radio · Culture & Talk' },
  npr: { city: 'Washington · USA', tag: 'US News', vibe: 'National Public Radio · Live News' },
  wqxr: { city: 'New York · USA', tag: 'NY Classical', vibe: 'New York Flagship Classical Radio' },
  kusc: { city: 'Los Angeles · USA', tag: 'LA Classical', vibe: 'Warm Classical Focus · USC' },
  wxpn: { city: 'Philadelphia · USA', tag: 'Penn Indie', vibe: 'Triple-A Folk & Alternative Rock' },
  thecurrent: { city: 'Minneapolis · USA', tag: 'Alt Discovery', vibe: 'Minnesota Indie & Emerging Artists' },
  groovesalad: { city: 'San Francisco · USA', tag: 'SF Chill', vibe: 'Classic Downtempo & Ambient Beats' },
  defcon: { city: 'San Francisco · USA', tag: 'Hacker Flow', vibe: 'Electronic Focus for Deep Hacking' },
  deepspace: { city: 'San Francisco · USA', tag: 'Deep Read', vibe: 'Space Ambient for Zero Distraction' },
  sonicuniverse: { city: 'San Francisco · USA', tag: 'Nu-Jazz', vibe: 'Avant-Garde & Modern Jazz Fusion' },
  somafm_lush: { city: 'San Francisco · USA', tag: 'Dream Pop', vibe: 'Sensuous Vocal Electronica' },
  secretagent: { city: 'San Francisco · USA', tag: 'Spy Lounge', vibe: 'Stylish 007 Lounge & Coding Jazz' },
  indiepop: { city: 'San Francisco · USA', tag: 'Indie Pop', vibe: 'Upbeat Indie Pop & Guitar Rock' },
  dronezone: { city: 'San Francisco · USA', tag: 'Minimal Zen', vibe: 'Beatless Atmospheric Deep Focus' },
  rp_beyond: { city: 'California · USA', tag: '320K Beyond', vibe: 'Ad-Free Eclectic Psychedelic & Experimental' },
  kcrw_live: { city: 'Los Angeles · USA', tag: 'LA Public', vibe: 'SoCal Flagship Music & Culture Broadcast' },
  kmhd: { city: 'Portland · USA', tag: '256K Jazz', vibe: 'Portland 256k Golden Jazz & Soul Discovery' },
  wwoz: { city: 'New Orleans · USA', tag: 'NOLA Jazz', vibe: 'Iconic Community Jazz, Blues & Funk Live' },
  wfmt: { city: 'Chicago · USA', tag: 'CHI Classic', vibe: 'Chicago Fine Arts & Symphony Classical' },
  wcpe: { city: 'North Carolina · USA', tag: 'Pure Classic', vibe: '24/7 Listener-Supported Commercial-Free Classical' },
  wbez: { city: 'Chicago · USA', tag: 'CHI Public', vibe: 'Chicago NPR News & Deep Storytelling' },
  wfmu: { city: 'New Jersey · USA', tag: 'Freeform', vibe: 'Legendary Independent Freeform Curations' },
  wfmu_rock: { city: 'New Jersey · USA', tag: 'Soul & Rock', vibe: 'Vintage Soul, Garage Rock & Vinyl Cuts' },
  cbcmusic: { city: 'Toronto · Canada', tag: 'CBC Canada', vibe: 'Canadian National Classical, Jazz & Indie' },
  ckua: { city: 'Alberta · Canada', tag: 'Canada Alt', vibe: 'Historic Public Radio · Folk, Blues & Roots' },
  wnxp: { city: 'Nashville · USA', tag: 'Music City', vibe: 'Nashville Indie Discovery & Live Sessions' },
  wkcr: { city: 'New York · Columbia', tag: 'Columbia FM', vibe: 'Columbia University Archival Jazz & Classical' },
  wmbr: { city: 'Cambridge · MIT', tag: 'MIT Radio', vibe: 'MIT Independent Electronic, Post-Rock & Alt' },
  kalx: { city: 'Berkeley · USA', tag: 'UC Berkeley', vibe: 'Bay Area Underground & College Indie Rock' },
  wprb: { city: 'Princeton · USA', tag: 'Princeton', vibe: 'Independent College Eclectic & Avant-Garde' },
  somafm_fluid: { city: 'San Francisco · USA', tag: 'Instr. Beats', vibe: 'Instrumental Hip-Hop & Liquid Study Beats' },
  somafm_seven: { city: 'San Francisco · USA', tag: 'Vinyl Soul', vibe: '160k Classic 45-RPM Vintage Soul & Motown' },
  somafm_beat: { city: 'San Francisco · USA', tag: 'Deep House', vibe: 'Late-Night Deep House & Downtempo Mix' },
  somafm_folk: { city: 'San Francisco · USA', tag: 'Indie Folk', vibe: 'Warm Acoustic Guitar · Modern & Classic Folk' },
  nts1: { city: 'London · UK', tag: 'London Alt', vibe: 'Underground Electronic, Jazz & Exp' },
  nts2: { city: 'London · UK', tag: 'London Alt 2', vibe: 'Global Artist-Curated Live Sets' },
  soho: { city: 'London · UK', tag: 'London 320K', vibe: 'Soho Independent Live Curations' },
  classicfm: { city: 'London · UK', tag: 'UK Classical', vibe: 'Timeless British Classical Selections' },
  bbcworld: { city: 'London · UK', tag: 'World News', vibe: 'BBC Global News & Documentaries' },
  tsfjazz: { city: 'Paris · France', tag: 'Paris Jazz', vibe: 'Iconic Parisian Golden Jazz' },
  radionova: { city: 'Paris · France', tag: 'Paris Groove', vibe: 'French Eclectic · Funk, Soul & Electro' },
  swissjazz: { city: 'Basel · Switzerland', tag: 'Swiss Jazz', vibe: 'Ad-Free Pure European Jazz' },
  swissclassic: { city: 'Basel · Switzerland', tag: 'Study Classic', vibe: 'Ad-Free Study & Chamber Classical' },
  swisspop: { city: 'Basel · Switzerland', tag: 'Swiss Pop', vibe: 'Ad-Free Curated Pop Essentials' },
  npoklassiek: { city: 'Hilversum · NL', tag: 'Dutch Classic', vibe: 'Dutch National Concert Classical' },
  veniceclassic: { city: 'Venice · Italy', tag: 'Venice Classic', vibe: 'Ad-Free Baroque & Romantic Works' },
  fluxfm: { city: 'Berlin · Germany', tag: 'Berlin 320K', vibe: 'Berlin Indie Rock & Avant Electro' },
  fluxjazz: { city: 'Berlin · Germany', tag: 'Berlin Jazz', vibe: 'Urban & Acid Jazz · 320k Stream' },
  lofi: { city: 'Berlin · Germany', tag: 'Study Lo-Fi', vibe: 'Chillhop & Lo-Fi Study Beats' },
  rinsefm: { city: 'London · UK', tag: 'London Bass', vibe: 'Iconic UK Underground Electronic & Garage' },
  jazzradio_fr: { city: 'Lyon · France', tag: 'French Jazz', vibe: '192k Smooth French Jazz, Blues & Soul' },
  radiomeuh: { city: 'French Alps · FR', tag: 'Alpine Groove', vibe: 'Ad-Free Independent Funk, Groove & Indie' },
  couleur3: { city: 'Lausanne · CH', tag: 'Swiss Alt', vibe: 'Swiss French-Speaking Indie, Rock & Electro' },
  oe1: { city: 'Vienna · Austria', tag: 'Vienna 192K', vibe: 'Austrian National Classical & Cultural Radio' },
  fm4: { city: 'Vienna · Austria', tag: 'Vienna Alt', vibe: 'Bilingual Indie Rock & Alternative Electronic' },
  dr_p8: { city: 'Copenhagen · DK', tag: 'Nordic Jazz', vibe: 'Danish Public Radio Pure Nordic Jazz & Blues' },
  yle_klass: { city: 'Helsinki · Finland', tag: 'Finnish Class', vibe: '24/7 Finnish National Minimal Classical' },
  concertz_jazz: { city: 'Utrecht · NL', tag: 'Dutch 256K', vibe: '256k Audiophile Deep Jazz & Improvisation' },
  npo_3fm: { city: 'Hilversum · NL', tag: 'Dutch Indie', vibe: 'Dutch National Public Pop & Alternative' },
  klara: { city: 'Brussels · Belgium', tag: 'Belgian Class', vibe: 'Flemish Public Classical, Jazz & World Arts' },
  rai_r3: { city: 'Rome · Italy', tag: 'Italian 256K', vibe: 'Italian National 256k Opera & Chamber Works' },
  br_klassik: { city: 'Munich · Germany', tag: 'Munich 256K', vibe: 'Bavarian Radio Symphony 256k Classical Hall' },
  wdr_cosmo: { city: 'Cologne · Germany', tag: 'Global Beats', vibe: 'Global Pop, Afrobeat & Cross-Border Grooves' },
  flux_chillhop: { city: 'Berlin · Germany', tag: '320K Focus', vibe: 'Berlin 320k Smooth Chillhop & Study Beats' },
  shonan: { city: 'Shonan · Japan', tag: 'Beach Jazz', vibe: 'Coastal Jazz, Bossa Nova & City Pop' },
  citypop: { city: 'Tokyo · Japan', tag: 'Tokyo 80s', vibe: '80s Tokyo Midnight City Pop' },
  listen_jpop: { city: 'Tokyo · Japan', tag: 'J-Pop Live', vibe: 'Low-Latency J-Pop, ACG & Indie' },
  jpop_power: { city: 'Tokyo · Japan', tag: 'Japan Hits', vibe: '24/7 Tokyo Chart-Toppers' },
  listen_kpop: { city: 'Seoul · Korea', tag: 'K-Pop 192K', vibe: 'Seoul K-Pop & Korean R&B' },
  rthk2: { city: 'Hong Kong', tag: 'Cantopop', vibe: 'RTHK Radio 2 · Cantopop & Culture' },
  rthk4: { city: 'Hong Kong', tag: 'HK Classical', vibe: 'RTHK Radio 4 · Fine Music & Classical' },
  ottava: { city: 'Tokyo · Japan', tag: 'Tokyo Classic', vibe: 'Japan 24/7 Curated Classical Study Radio' },
  jpop_sakura: { city: 'Tokyo · Japan', tag: '80s/90s J-Pop', vibe: 'Nostalgic 80s-90s Classic Japanese Hits' },
  classical_tw: { city: 'Taichung · Taiwan', tag: '192K Classic', vibe: '192k Warm Taiwanese Classical Study Radio' },
  bigb_cpop: { city: 'Asia-Pacific', tag: 'C-Pop Hits', vibe: '24/7 Mandopop, Cantopop & Chinese Indie' },
  fbi_syd: { city: 'Sydney · Australia', tag: 'Sydney Indie', vibe: 'Sydney Independent Music & Electronic Arts' },
  pbs_melb: { city: 'Melbourne · AU', tag: 'Melb Soul', vibe: 'Melbourne Community Jazz, Soul & Global' },
  bfm_nz: { city: 'Auckland · NZ', tag: 'NZ Alt', vibe: 'Auckland Independent Alt Rock & Electronic' },
  nightride: { city: 'Synthwave', tag: 'Vice Cruise', vibe: 'Miami Neon · 80s Outrun Synthwave' },
  chillsynth: { city: 'Synthwave', tag: 'Coding Flow', vibe: 'Late-Night Soft Chill Synth' },
  datawave: { city: 'Synthwave', tag: 'Cyber Sprint', vibe: '320k Cyber Datawave for Deep Dev' },
  spacesynth: { city: 'Synthwave', tag: 'Space Cruise', vibe: '320k Retro Space Synth Odyssey' },
  darksynth: { city: 'Cyberpunk', tag: 'High Energy', vibe: '320k Darksynth for Crunch Sprints' },
  somafm_vapor: { city: 'Vaporwave', tag: 'SF Vapor', vibe: 'Midnight Mall Retro Vaporwave' },
  vaporplaza: { city: 'Vaporwave', tag: 'Retro Drive', vibe: '80s Vaporwave · Free Roam Vibes' },
  nr_ebsm: { city: 'Cyberpunk', tag: 'Industrial', vibe: '320k Electronic Body Synth & Cyber Fuel' },
  nr_rekt: { city: 'Drum & Bass', tag: '320K DnB', vibe: '320k Neon Drum & Bass and Liquid Flow' },
  nr_rektory: { city: 'Cyberpunk', tag: 'Cyber DnB', vibe: '320k Neurofunk & Dark Cyber Drum & Bass' },
  somafm_synphaera: { city: 'Space Synth', tag: 'Deep Synth', vibe: 'SF Space Synth & Analog Electronic Odyssey' },
  somafm_u80s: { city: '80s Synth', tag: '80s Wave', vibe: 'Classic 80s UK Synthpop & New Wave Cuts' },
  laut_synthwave: { city: 'Retrowave', tag: 'Outrun FM', vibe: '24/7 Outrun & Dreamwave Neon Highway' },
  flux_80s: { city: '80s Retro', tag: '320K 80s', vibe: 'Berlin 320k 80s Neon Disco & Synth Classics' },
};

const STATION_JA: Record<string, { city: string; tag: string; vibe: string }> = {
  kexp: { city: 'シアトル · 米国', tag: 'USインディー', vibe: 'インディーロック & ライブセッション' },
  kcrw: { city: 'ロサンゼルス · 米国', tag: 'LAセレクト', vibe: '24時間音楽ディスカバリー · カリフォルニア' },
  rp_main: { city: 'カリフォルニア · 米国', tag: '320K高音質', vibe: '広告なし高音質エクレクティック・ミックス' },
  radioparadise: { city: 'カリフォルニア · 米国', tag: 'メロウ系', vibe: '広告なしチルロック & フォーク' },
  rp_rock: { city: 'カリフォルニア · 米国', tag: '320Kロック', vibe: '広告なしクラシック & オルタナロック' },
  rp_global: { city: 'カリフォルニア · 米国', tag: '320Kワールド', vibe: '広告なしワールドミュージック融合' },
  wnyc: { city: 'ニューヨーク · 米国', tag: 'NY公共放送', vibe: 'NY公共ラジオ · カルチャー & トーク' },
  npr: { city: 'ワシントン · 米国', tag: '米国ニュース', vibe: 'NPR 全米公共ラジオ · ライブニュース' },
  wqxr: { city: 'ニューヨーク · 米国', tag: 'NYクラシック', vibe: 'ニューヨーク代表クラシック専門局' },
  kusc: { city: 'ロサンゼルス · 米国', tag: 'LAクラシック', vibe: '集中向けクラシック選曲 · USC' },
  wxpn: { city: 'フィラデルフィア · 米国', tag: 'ペン系ロック', vibe: 'フォーク & オルタナティブロック' },
  thecurrent: { city: 'ミネアポリス · 米国', tag: '新鋭発掘', vibe: 'ミネソタ発インディー & 新鋭アーティスト' },
  groovesalad: { city: 'サンフランシスコ · 米国', tag: 'SFチル', vibe: '定番ダウンテンポ & アンビエントビート' },
  defcon: { city: 'サンフランシスコ · 米国', tag: '集中ハック', vibe: 'ディープコーディング向けエレクトロニカ' },
  deepspace: { city: 'サンフランシスコ · 米国', tag: '深読空間', vibe: '雑念ゼロの宇宙アンビエント' },
  sonicuniverse: { city: 'サンフランシスコ · 米国', tag: 'ニュージャズ', vibe: '前衛 & モダンジャズフュージョン' },
  somafm_lush: { city: 'サンフランシスコ · 米国', tag: 'ドリームポップ', vibe: '心地よいボーカル・エレクトロニカ' },
  secretagent: { city: 'サンフランシスコ · 米国', tag: 'ラウンジ', vibe: '007風スタイリッシュ・ラウンジ & ジャズ' },
  indiepop: { city: 'サンフランシスコ · 米国', tag: 'インディポップ', vibe: '軽快なインディーポップ & ギターロック' },
  dronezone: { city: 'サンフランシスコ · 米国', tag: '極簡禅', vibe: 'ビートレス没入アンビエント' },
  rp_beyond: { city: 'カリフォルニア · 米国', tag: '320K先鋭', vibe: '広告なし実験音楽 & サイケ融合ミックス' },
  kcrw_live: { city: 'ロサンゼルス · 米国', tag: 'LA公共局', vibe: '南カリフォルニア代表の音楽 & カルチャー放送' },
  kmhd: { city: 'ポートランド · 米国', tag: '256Kジャズ', vibe: 'ポートランド発 256k ジャズ & ソウル名局' },
  wwoz: { city: 'ニューオーリンズ · 米国', tag: 'ジャズ発祥地', vibe: '伝説的コミュニティ局 · ジャズ・ブルース・ファンク' },
  wfmt: { city: 'シカゴ · 米国', tag: 'シカゴ古典', vibe: 'シカゴを代表する本格クラシック & 交響楽放送' },
  wcpe: { city: 'ノースカロライナ · 米国', tag: '純クラシック', vibe: '24時間広告なしリスナー支援クラシック局' },
  wbez: { city: 'シカゴ · 米国', tag: 'シカゴNPR', vibe: 'シカゴ NPR 公共ニュース & ストーリーテリング' },
  wfmu: { city: 'ニュージャージー · 米国', tag: 'フリーフォーム', vibe: '全米最古の独立自由選曲ラジオ · 予測不能な発見' },
  wfmu_rock: { city: 'ニュージャージー · 米国', tag: 'ソウルロック', vibe: 'ヴィンテージソウル & ガレージロック名盤選' },
  cbcmusic: { city: 'トロント · カナダ', tag: 'カナダ国営', vibe: 'カナダ公共放送 · クラシック・ジャズ・インディー' },
  ckua: { city: 'アルバータ · カナダ', tag: 'カナダ公共', vibe: '1927年創設カナダ名門局 · フォーク・ブルース' },
  wnxp: { city: 'ナッシュビル · 米国', tag: '音楽の都', vibe: 'ナッシュビル発インディー発掘 & ライブセッション' },
  wkcr: { city: 'ニューヨーク · コロンビア大', tag: 'コロンビア大', vibe: 'コロンビア大学伝説局 · 本格ジャズ & 古典档案' },
  wmbr: { city: 'ケンブリッジ · MIT', tag: 'MIT学生局', vibe: 'MIT 独立ラジオ · 電子音・ポストロック・オルタナ' },
  kalx: { city: 'バークレー · 米国', tag: 'UCバークレー', vibe: 'ベイエリア・アンダーグラウンド & カレッジロック' },
  wprb: { city: 'プリンストン · 米国', tag: 'プリンストン', vibe: 'プリンストン独立非営利局 · 先鋭カレッジ選曲' },
  somafm_fluid: { city: 'サンフランシスコ · 米国', tag: 'インストビート', vibe: 'インスト Hip-Hop & 滑らかな開発向けビート' },
  somafm_seven: { city: 'サンフランシスコ · 米国', tag: 'アナログソウル', vibe: '160k 45回転レコードのレトロソウル & モータウン' },
  somafm_beat: { city: 'サンフランシスコ · 米国', tag: 'ディープハウス', vibe: '深夜向けディープハウス & ダウンテンポミックス' },
  somafm_folk: { city: 'サンフランシスコ · 米国', tag: 'フォーク系', vibe: '温かなアコースティック · インディーフォーク選曲' },
  nts1: { city: 'ロンドン · 英国', tag: 'ロンドン先鋭', vibe: 'アンダーグラウンド電子・ジャズ・実験音楽' },
  nts2: { city: 'ロンドン · 英国', tag: 'ロンドン先鋭2', vibe: '世界各地のアーティスト選曲ライブセット' },
  soho: { city: 'ロンドン · 英国', tag: 'ロンドン320K', vibe: 'ソーホー独立系ライブキュレーション' },
  classicfm: { city: 'ロンドン · 英国', tag: '英国クラシック', vibe: '名門ブリティッシュ・クラシック選曲' },
  bbcworld: { city: 'ロンドン · 英国', tag: '国際ニュース', vibe: 'BBC グローバルニュース & ドキュメンタリー' },
  tsfjazz: { city: 'パリ · フランス', tag: 'パリ・ジャズ', vibe: 'パリの黄金ジャズ名門局' },
  radionova: { city: 'パリ · フランス', tag: 'パリ・グルーヴ', vibe: 'ファンク・ソウル・エレクトロの仏系名局' },
  swissjazz: { city: 'バーゼル · スイス', tag: 'スイスジャズ', vibe: '広告なし純正ヨーロピアン・ジャズ' },
  swissclassic: { city: 'バーゼル · スイス', tag: '書斎クラシック', vibe: '広告なし室内楽 & 読書向けクラシック' },
  swisspop: { city: 'バーゼル · スイス', tag: 'スイスポップ', vibe: '広告なし厳選ポップ定番' },
  npoklassiek: { city: 'ヒルフェルスム · 蘭', tag: 'オランダ古典', vibe: 'オランダ国立コンサート・クラシック' },
  veniceclassic: { city: 'ヴェネツィア · 伊', tag: 'ヴェネツィア', vibe: '広告なしバロック & ロマン派名曲' },
  fluxfm: { city: 'ベルリン · 独', tag: 'ベルリン320K', vibe: 'ベルリン発インディーロック & 先鋭電子' },
  fluxjazz: { city: 'ベルリン · 独', tag: 'ベルリンジャズ', vibe: 'アーバン & アシッドジャズ · 320k' },
  lofi: { city: 'ベルリン · 独', tag: '作業Lo-Fi', vibe: 'チルホップ & 勉強向けローファイビート' },
  rinsefm: { city: 'ロンドン · 英国', tag: 'ロンドン低音', vibe: '英国アンダーグラウンド電子 & UKガラージ名門' },
  jazzradio_fr: { city: 'リヨン · フランス', tag: '仏ジャズ', vibe: '192k 滑らかなフレンチジャズ・ブルース・ソウル' },
  radiomeuh: { city: 'アルプス · フランス', tag: 'アルプス系', vibe: '広告なし独立人気局 · ファンク・グルーヴ・インディー' },
  couleur3: { city: 'ローザンヌ · スイス', tag: 'スイス先鋭', vibe: 'スイス仏語圏のインディーロック & 電子カルチャー' },
  oe1: { city: 'ウィーン · オーストリア', tag: 'ウィーン192K', vibe: '音楽の都ウィーン国営クラシック & 文化放送' },
  fm4: { city: 'ウィーン · オーストリア', tag: 'ウィーン先鋭', vibe: '英独バイリンガルのオルタナロック & 電子音楽' },
  dr_p8: { city: 'コペンハーゲン · 丁', tag: '北欧ジャズ', vibe: 'デンマーク公共放送の洗練された北欧ジャズ' },
  yle_klass: { city: 'ヘルシンキ · 芬', tag: '北欧古典', vibe: 'フィンランド国営 24時間クリアなクラシック専門局' },
  concertz_jazz: { city: 'ユトレヒト · 蘭', tag: '蘭256K', vibe: '256k 高音質ディープジャズ & 即興音楽専門局' },
  npo_3fm: { city: 'ヒルフェルスム · 蘭', tag: '蘭インディー', vibe: 'オランダ公共放送ポップ & オルタナティブ局' },
  klara: { city: 'ブリュッセル · 白', tag: 'ベルギー古典', vibe: 'ベルギー公共放送クラシック・ジャズ・世界音楽' },
  rai_r3: { city: 'ローマ · イタリア', tag: '伊256K', vibe: 'イタリア国営 256k オペラ & 室内楽クラシック' },
  br_klassik: { city: 'ミュンヘン · 独', tag: '独256K古典', vibe: 'バイエルン放送交響楽団母体の 256k 名門古典局' },
  wdr_cosmo: { city: 'ケルン · 独', tag: '世界ビート', vibe: 'グローバルポップ・アフロビート & 越境グルーヴ' },
  flux_chillhop: { city: 'ベルリン · 独', tag: '320K集中', vibe: 'ベルリン発 320k チルホップ & 作業向けビート' },
  shonan: { city: '湘南 · 日本', tag: '湘南ジャズ', vibe: '海辺のジャズ・ボサノバ・シティポップ' },
  citypop: { city: '東京 · 日本', tag: '東京80s', vibe: '80年代東京ミッドナイト・シティポップ' },
  listen_jpop: { city: '東京 · 日本', tag: 'J-Popライブ', vibe: '低遅延 J-Pop・アニソン・インディー' },
  jpop_power: { city: '東京 · 日本', tag: '日本ヒット', vibe: '24時間 東京チャートヒット曲' },
  listen_kpop: { city: 'ソウル · 韓国', tag: 'K-Pop 192K', vibe: 'ソウル K-Pop & コリアン R&B' },
  rthk2: { city: '香港', tag: '広東ポップ', vibe: 'RTHK第2放送 · 広東ポップ & カルチャー' },
  rthk4: { city: '香港', tag: '香港クラシック', vibe: 'RTHK第4放送 · クラシック & 芸術音楽' },
  ottava: { city: '東京 · 日本', tag: '東京クラシック', vibe: '日本発24時間クラシック専門局 · 穏やかな集中に' },
  jpop_sakura: { city: '東京 · 日本', tag: '昭和・平成', vibe: '80〜90年代の懐かしい名曲 J-Pop チャンネル' },
  classical_tw: { city: '台中 · 台湾', tag: '192K古典', vibe: '台湾 192k 温かみあるクラシック書斎ラジオ' },
  bigb_cpop: { city: 'アジア太平洋', tag: '華語ポップ', vibe: '24時間 華語・広東ポップ & インディー選曲' },
  fbi_syd: { city: 'シドニー · 豪州', tag: 'シドニー先鋭', vibe: 'シドニー独立音楽 & エレクトロニック・カルチャー' },
  pbs_melb: { city: 'メルボルン · 豪州', tag: '豪州ソウル', vibe: 'メルボルン名門コミュニティ局 · ジャズ & ソウル' },
  bfm_nz: { city: 'オークランド · NZ', tag: 'NZオルタナ', vibe: 'オークランド独立オルタナロック & 電子音楽局' },
  nightride: { city: 'シンセウェーブ', tag: 'Viceドライブ', vibe: 'マイアミ・ネオン 80s アウトラン' },
  chillsynth: { city: 'シンセウェーブ', tag: '夜間開発', vibe: '深夜に合う穏やかチルシンセ' },
  datawave: { city: 'シンセウェーブ', tag: 'サイバー集中', vibe: 'ディープ開発向け 320k データウェーブ' },
  spacesynth: { city: 'シンセウェーブ', tag: '宇宙クルーズ', vibe: '320k レトロ・スペースシンセの旅' },
  darksynth: { city: 'サイバーパンク', tag: '高エネルギー', vibe: '追い込み作業向け 320k ダークシンセ' },
  somafm_vapor: { city: 'ヴェイパー', tag: 'SFヴェイパー', vibe: '真夜中のモール風レトロ・ヴェイパー' },
  vaporplaza: { city: 'ヴェイパー', tag: 'レトロ散歩', vibe: '80s ヴェイパーウェーブ · 気ままな余暇に' },
  nr_ebsm: { city: 'サイバーパンク', tag: 'インダストリアル', vibe: '320k インダストリアル電子 & サイバー重低音' },
  nr_rekt: { city: 'ドラムンベース', tag: '320K DnB', vibe: '320k ネオン・ドラムンベース & リキッド疾走' },
  nr_rektory: { city: 'サイバーパンク', tag: 'サイバーDnB', vibe: '320k ニューロファンク & 深夜サイバー DnB' },
  somafm_synphaera: { city: 'スペースシンセ', tag: '深宇宙シンセ', vibe: 'SF深宇宙シンセ & アナログ電子の旅' },
  somafm_u80s: { city: '80sシンセ', tag: '80sウェーブ', vibe: '名作80s英国シンセポップ & ニューウェーブ' },
  laut_synthwave: { city: 'レトロウェーブ', tag: 'アウトランFM', vibe: '24時間アウトラン & ドリームウェーブ高速巡航' },
  flux_80s: { city: '80sレトロ', tag: '320K 80s', vibe: 'ベルリン発 320k 80年代ネオンディスコ名曲選' },
};

const AMBIENT_EN: Record<string, { name: string; desc: string }> = {
  rain: { name: 'Neon Night Rain', desc: 'Offline synth · Soft window rainfall & distant thunder' },
  pink: { name: 'Study Pink Noise', desc: 'Gentle pink noise · Masks distractions for deep flow' },
  waves: { name: 'Miami Ocean Waves', desc: 'Slow coastal tide · Nervous system reset & recovery' },
  drone: { name: 'Deep Space Drone', desc: 'Warm low-frequency pad · Reading & focused coding' },
};

const AMBIENT_JA: Record<string, { name: string; desc: string }> = {
  rain: { name: 'ネオン夜の雨音', desc: 'オフライン合成 · 窓を打つ穏やかな雨と遠い雷鳴' },
  pink: { name: '書斎ピンクノイズ', desc: '柔らかなピンクノイズ · 周囲の雑音を遮断し集中' },
  waves: { name: 'マイアミ海岸の波', desc: 'ゆったりした波音 · 自律神経リセットと回復に' },
  drone: { name: 'ディープスペース・ドローン', desc: '温かな低域パッド · 読書と深いコーディング向け' },
};

export function localizeStation(st: FmStation, lang: HudLang): { city: string; tag: string; vibe: string } {
  if (lang === 'zh') return { city: st.city, tag: st.zh, vibe: st.vibe };
  if (lang === 'ja') return STATION_JA[st.id] || STATION_EN[st.id] || { city: st.city, tag: st.zh, vibe: st.vibe };
  return STATION_EN[st.id] || { city: st.city, tag: st.zh, vibe: st.vibe };
}

export function localizeAmbient(ch: AmbientChannel, lang: HudLang): { name: string; desc: string } {
  if (lang === 'zh') return { name: ch.name, desc: ch.desc };
  if (lang === 'ja') return AMBIENT_JA[ch.id] || AMBIENT_EN[ch.id] || { name: ch.name, desc: ch.desc };
  return AMBIENT_EN[ch.id] || { name: ch.name, desc: ch.desc };
}
