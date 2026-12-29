import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AmbientChannel, FmStation } from './radioEngine';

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
// Attribute, Finance Category & Synthetic Demo Data Localization (EN / JA)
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

export function localizeAttrLabel(id: string, zhFallback: string, lang: HudLang): string {
  if (lang === 'en') return ATTR_EN_LABELS[id] || zhFallback;
  if (lang === 'ja') return ATTR_JA_LABELS[id] || zhFallback;
  return zhFallback;
}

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

const EXACT_EN_MAP: Record<string, string> = {
  // Profile & Rank
  'ROOKIE · 刚起步': 'ROOKIE · Starting Out',
  'HUSTLER · 稳步爬坡': 'HUSTLER · Steady Climb',
  'OPERATOR · 自驱成型': 'OPERATOR · Self-Driven',
  'ARCHITECT · 系统复利': 'ARCHITECT · Compounding',
  'LEGEND · 长期主义': 'LEGEND · Long-Term Mastery',
  '目标推动向前，生活本身让我觉得值得': 'Goals move me forward; life itself makes it worth living',

  // Overload Wanted
  'CALM · 节奏从容': 'CALM · Steady Pace',
  'LOW · 轻微压力': 'LOW · Mild Tension',
  'ELEVATED · 警惕过载': 'ELEVATED · Watch Overload',
  'HIGH · 建议立即降压': 'HIGH · Recover Soon',
  'CRITICAL · 必须休整': 'CRITICAL · Rest Now',

  // Buffs
  满血运转: 'Full Stamina',
  精力平稳: 'Steady Energy',
  睡眠欠债: 'Sleep Debt',
  持续开练: 'Active Streak',
  冷静刹车: 'Cooling-Off',
  纯体验充能: 'Free Roam',

  // Advice & Decision states
  已采纳: 'Adopted',
  未采纳: 'Declined',
  已失效: 'Obsolete',
  待定: 'Pending',

  // Demo Missions
  '发布开源个人操作系统模板 v1.0': 'Ship Open-Source Personal OS Template v1.0',
  '建立每周 3 次运动 + 7h 睡眠体能底盘': 'Build 3x/Week Workout + 7h Sleep Baseline',
  '结构化技术分享与公开表达实战': 'Structured Tech Talks & Public Clarity Reps',
  '财务护城河与 24h 冷静消费演练': 'Financial Runway & 24h Cooling-Off Practice',

  // Demo Finance Accounts / Holdings / Expenses
  示例银行: 'Demo Bank',
  示例活期: 'Demo Cash',
  示例理财: 'Demo Yield',
  示例券商: 'Demo Broker',
  '储蓄卡 0001': 'Checking · 0001',
  零钱账户: 'Liquid Wallet',
  'T+0 货币基金': 'T+0 Money Market',
  '纳斯达克100 ETF（示例）': 'Nasdaq-100 ETF (Demo)',
  '标普500 指数基金（示例）': 'S&P 500 Index Fund (Demo)',
  示例应急备用金: 'Synthetic emergency reserve',
  示例日常流动资金: 'Synthetic daily cash',
  示例短期流动性配置: 'Synthetic short-term liquidity',
  示例月卡订阅: 'Demo Monthly Pass',
  示例买断制独立游戏: 'Demo Indie Game Purchase',
  '12月示例定投': 'Dec demo DCA',
  '11月示例定投': 'Nov demo DCA',
  '10月示例持仓': 'Oct demo holding',
  '示例：48小时冷静后决定购入': 'Demo: purchased after 48h cooling-off',
};

const EXACT_JA_MAP: Record<string, string> = {
  // Profile & Rank
  'ROOKIE · 刚起步': 'ROOKIE · スタート期',
  'HUSTLER · 稳步爬坡': 'HUSTLER · 着実な成長',
  'OPERATOR · 自驱成型': 'OPERATOR · 自律モード',
  'ARCHITECT · 系统复利': 'ARCHITECT · 複利システム',
  'LEGEND · 长期主义': 'LEGEND · 長期主義の極み',
  '目标推动向前，生活本身让我觉得值得': '目標が前へ押し出し、暮らしそのものが生きる価値をくれる',

  // Overload Wanted
  'CALM · 节奏从容': 'CALM · 余裕のペース',
  'LOW · 轻微压力': 'LOW · 軽度の負荷',
  'ELEVATED · 警惕过载': 'ELEVATED · 過負荷に注意',
  'HIGH · 建议立即降压': 'HIGH · 今すぐ減速を推奨',
  'CRITICAL · 必须休整': 'CRITICAL · 休息が必須',

  // Buffs
  满血运转: '体力満タン',
  精力平稳: 'エネルギー安定',
  睡眠欠债: '睡眠負債',
  持续开练: '運動継続中',
  冷静刹车: '冷却ブレーキ',
  纯体验充能: '自由充電',

  // Advice & Decision states
  已采纳: '採用済み',
  未采纳: '不採用',
  已失效: '失効',
  待定: '保留中',

  // Demo Missions
  '发布开源个人操作系统模板 v1.0': 'オープンソース個人 OS テンプレート v1.0 を公開',
  '建立每周 3 次运动 + 7h 睡眠体能底盘': '週3回の運動 + 7時間睡眠の体力基盤を構築',
  '结构化技术分享与公开表达实战': '構造化した技術発表・アウトプット実践',
  '财务护城河与 24h 冷静消费演练': '資産防衛ランウェイと24時間冷却ブレーキ実践',

  // Demo Finance Accounts / Holdings / Expenses
  示例银行: 'デモ銀行',
  示例活期: 'デモ普通口座',
  示例理财: 'デモ短期運用',
  示例券商: 'デモ証券',
  '储蓄卡 0001': '普通預金 · 0001',
  零钱账户: '流動ウォレット',
  'T+0 货币基金': 'T+0 マネーマーケット',
  '纳斯达克100 ETF（示例）': 'NASDAQ-100 ETF（デモ）',
  '标普500 指数基金（示例）': 'S&P 500 インデックス投信（デモ）',
  示例应急备用金: 'デモ緊急予備資金',
  示例日常流动资金: 'デモ日常運転資金',
  示例短期流动性配置: 'デモ短期流動資産',
  示例月卡订阅: 'デモ月額パス',
  示例买断制独立游戏: 'デモ買切りインディーゲーム',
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

  // Dynamic patterns (Buffs, Overload Triggers, Live Feed)
  let s = raw;
  const bufRunway = s.match(/^缓冲\s*([\d.]+)\s*月$/);
  if (bufRunway) return lang === 'ja' ? `防衛 ${bufRunway[1]} ヶ月` : `Runway ${bufRunway[1]} mo`;

  const bufCool = s.match(/^冷静刹车\s*[×x](\d+)$/i);
  if (bufCool) return lang === 'ja' ? `24h冷却 ×${bufCool[1]}` : `24h Brake ×${bufCool[1]}`;

  const trigStress = s.match(/^近期日记存在压力信号（([^）]+)）$/);
  if (trigStress) {
    return lang === 'ja'
      ? `最近の日記にストレス兆候（${trigStress[1]}）`
      : `Recent journal stress signal (${trigStress[1]})`;
  }

  const trigSleep = s.match(/^近7天睡眠均值偏低（([\d.]+)h）$/);
  if (trigSleep) {
    return lang === 'ja'
      ? `直近7日の平均睡眠が不足（${trigSleep[1]}h）`
      : `Low 7-day average sleep (${trigSleep[1]}h)`;
  }

  const trigNoLeisure = s.match(/^近14天暂无纯体验记录/);
  if (trigNoLeisure) {
    return lang === 'ja'
      ? '直近14日間に純粋なリフレッシュ記録がありません'
      : 'No pure leisure experience logged in the past 14 days';
  }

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

  const metaCount = s.match(/^(\d+)次$/);
  if (metaCount) return lang === 'ja' ? `${metaCount[1]}回` : `${metaCount[1]}x`;

  const metaWords = s.match(/^(\d+)\s*字$/);
  if (metaWords) return lang === 'ja' ? `${metaWords[1]} 文字` : `${metaWords[1]} words`;

  const feedJournal = s.match(/^日记\s*·\s*(\d{4}-\d{2}-\d{2})/);
  if (feedJournal) return lang === 'ja' ? `日記 · ${feedJournal[1]}` : `Journal · ${feedJournal[1]}`;

  if (s.includes('示例体重')) {
    const m = s.match(/([\d.]+)\s*kg/);
    if (lang === 'ja') return m ? `デモ体重記録 ${m[1]} kg（安定推移）` : 'デモ体重記録';
    return m ? `Demo weigh-in ${m[1]} kg, steady downward trend` : 'Demo weigh-in logged';
  }
  if (s === '周一满血起床') {
    return lang === 'ja' ? '月曜の朝、すっきり起床' : 'Woke up refreshed (Monday)';
  }
  if (s.includes('示例') && s.includes('运动')) {
    return lang === 'ja' ? 'デモ運動セッション完了' : 'Demo workout session completed';
  }
  if (s.includes('冷静')) {
    return lang === 'ja' ? '24時間衝動買い冷却ブレーキを実行' : '24h impulse cooling-off brake applied';
  }

  // Fallback category replacement inside compound strings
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
// Complete English & Japanese Localization for all 49 VICE FM Stations + 4 Ambient Channels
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
  shonan: { city: 'Shonan · Japan', tag: 'Beach Jazz', vibe: 'Coastal Jazz, Bossa Nova & City Pop' },
  citypop: { city: 'Tokyo · Japan', tag: 'Tokyo 80s', vibe: '80s Tokyo Midnight City Pop' },
  listen_jpop: { city: 'Tokyo · Japan', tag: 'J-Pop Live', vibe: 'Low-Latency J-Pop, ACG & Indie' },
  jpop_power: { city: 'Tokyo · Japan', tag: 'Japan Hits', vibe: '24/7 Tokyo Chart-Toppers' },
  listen_kpop: { city: 'Seoul · Korea', tag: 'K-Pop 192K', vibe: 'Seoul K-Pop & Korean R&B' },
  rthk2: { city: 'Hong Kong', tag: 'Cantopop', vibe: 'RTHK Radio 2 · Cantopop & Culture' },
  rthk4: { city: 'Hong Kong', tag: 'HK Classical', vibe: 'RTHK Radio 4 · Fine Music & Classical' },
  nightride: { city: 'Synthwave', tag: 'Vice Cruise', vibe: 'Miami Neon · 80s Outrun Synthwave' },
  chillsynth: { city: 'Synthwave', tag: 'Coding Flow', vibe: 'Late-Night Soft Chill Synth' },
  datawave: { city: 'Synthwave', tag: 'Cyber Sprint', vibe: '320k Cyber Datawave for Deep Dev' },
  spacesynth: { city: 'Synthwave', tag: 'Space Cruise', vibe: '320k Retro Space Synth Odyssey' },
  darksynth: { city: 'Cyberpunk', tag: 'High Energy', vibe: '320k Darksynth for Crunch Sprints' },
  somafm_vapor: { city: 'Vaporwave', tag: 'SF Vapor', vibe: 'Midnight Mall Retro Vaporwave' },
  vaporplaza: { city: 'Vaporwave', tag: 'Retro Drive', vibe: '80s Vaporwave · Free Roam Vibes' },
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
  shonan: { city: '湘南 · 日本', tag: '湘南ジャズ', vibe: '海辺のジャズ・ボサノバ・シティポップ' },
  citypop: { city: '東京 · 日本', tag: '東京80s', vibe: '80年代東京ミッドナイト・シティポップ' },
  listen_jpop: { city: '東京 · 日本', tag: 'J-Popライブ', vibe: '低遅延 J-Pop・アニソン・インディー' },
  jpop_power: { city: '東京 · 日本', tag: '日本ヒット', vibe: '24時間 東京チャートヒット曲' },
  listen_kpop: { city: 'ソウル · 韓国', tag: 'K-Pop 192K', vibe: 'ソウル K-Pop & コリアン R&B' },
  rthk2: { city: '香港', tag: '広東ポップ', vibe: 'RTHK第2放送 · 広東ポップ & カルチャー' },
  rthk4: { city: '香港', tag: '香港クラシック', vibe: 'RTHK第4放送 · クラシック & 芸術音楽' },
  nightride: { city: 'シンセウェーブ', tag: 'Viceドライブ', vibe: 'マイアミ・ネオン 80s アウトラン' },
  chillsynth: { city: 'シンセウェーブ', tag: '夜間開発', vibe: '深夜に合う穏やかチルシンセ' },
  datawave: { city: 'シンセウェーブ', tag: 'サイバー集中', vibe: 'ディープ開発向け 320k データウェーブ' },
  spacesynth: { city: 'シンセウェーブ', tag: '宇宙クルーズ', vibe: '320k レトロ・スペースシンセの旅' },
  darksynth: { city: 'サイバーパンク', tag: '高エネルギー', vibe: '追い込み作業向け 320k ダークシンセ' },
  somafm_vapor: { city: 'ヴェイパー', tag: 'SFヴェイパー', vibe: '真夜中のモール風レトロ・ヴェイパー' },
  vaporplaza: { city: 'ヴェイパー', tag: 'レトロ散歩', vibe: '80s ヴェイパーウェーブ · 気ままな余暇に' },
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
