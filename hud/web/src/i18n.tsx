import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AmbientChannel, FmStation } from './radioEngine';

export type HudLang = 'en' | 'zh';

const LS_LANG_KEY = 'hud_lang';

function detectInitialLang(): HudLang {
  if (typeof window !== 'undefined') {
    try {
      const q = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
      if (q === 'en' || q === 'zh' || q === 'zh-cn') {
        return q.startsWith('zh') ? 'zh' : 'en';
      }
    } catch {
      // ignore
    }
    try {
      const saved = localStorage.getItem(LS_LANG_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {
      // ignore
    }
  }
  return 'en';
}

interface LangContextValue {
  lang: HudLang;
  setLang: (next: HudLang) => void;
  toggleLang: () => void;
  t: (en: string, zh: string) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (en) => en,
});

export const LangProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<HudLang>(detectInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title =
      lang === 'en' ? 'VICE LIFE HUD · Real-Time Life Console' : 'VICE LIFE HUD · 实时人生控制台';
    try {
      localStorage.setItem(LS_LANG_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback((next: HudLang) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'zh' : 'en'));
  }, []);

  const t = useCallback((en: string, zh: string) => (lang === 'en' ? en : zh), [lang]);

  const value = useMemo(() => ({ lang, setLang, toggleLang, t }), [lang, setLang, toggleLang, t]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
};

export function useLang(): LangContextValue {
  return useContext(LangContext);
}

// ---------------------------------------------------------------------------
// Attribute, Finance Category & Synthetic Demo Data Localization (EN)
// ---------------------------------------------------------------------------

export const ATTR_EN_LABELS: Record<string, string> = {
  physique: 'Vitality & Energy',
  craft: 'Core Craft',
  comms: 'Comms & Clarity',
  discipline: 'Self-Control',
  bonds: 'Bonds & Leisure',
  runway: 'Financial Runway',
};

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
  '零钱账户': 'Liquid Wallet',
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

export function localizeText(raw: string | null | undefined, lang: HudLang): string {
  if (!raw) return '';
  if (lang === 'zh') return raw;
  const trimmed = raw.trim();
  if (EXACT_EN_MAP[trimmed]) return EXACT_EN_MAP[trimmed];
  if (FINANCE_CAT_EN[trimmed]) return FINANCE_CAT_EN[trimmed];

  // Dynamic patterns (Buffs, Overload Triggers, Live Feed)
  let s = raw;
  const bufRunway = s.match(/^缓冲\s*([\d.]+)\s*月$/);
  if (bufRunway) return `Runway ${bufRunway[1]} mo`;

  const bufCool = s.match(/^冷静刹车\s*[×x](\d+)$/i);
  if (bufCool) return `24h Brake ×${bufCool[1]}`;

  const trigStress = s.match(/^近期日记存在压力信号（([^）]+)）$/);
  if (trigStress) return `Recent journal stress signal (${trigStress[1]})`;

  const trigSleep = s.match(/^近7天睡眠均值偏低（([\d.]+)h）$/);
  if (trigSleep) return `Low 7-day average sleep (${trigSleep[1]}h)`;

  const trigNoLeisure = s.match(/^近14天暂无纯体验记录/);
  if (trigNoLeisure) return 'No pure leisure experience logged in the past 14 days';

  const feedWater = s.match(/^今日喝水\s*([\d,]+)\s*ml(?:（达标）)?$/);
  if (feedWater) return `Hydration ${feedWater[1]} ml${s.includes('达标') ? ' (Goal hit)' : ''}`;

  const feedStand = s.match(/^今日起立\s*(\d+)\s*次(?:（达标）)?$/);
  if (feedStand) return `Stand breaks ${feedStand[1]}x${s.includes('达标') ? ' (Goal hit)' : ''}`;

  const feedSteps = s.match(/^今日步数\s*([\d,]+)\s*步(?:（达标）)?$/);
  if (feedSteps) return `Daily steps ${feedSteps[1]}${s.includes('达标') ? ' (Goal hit)' : ''}`;

  const feedTea = s.match(/^今日下午茶\s*(\d+)\s*次(?:（达标）)?$/);
  if (feedTea) return `Tea break ${feedTea[1]}x${s.includes('达标') ? ' (Checked in)' : ''}`;

  const metaCount = s.match(/^(\d+)次$/);
  if (metaCount) return `${metaCount[1]}x`;

  const metaWords = s.match(/^(\d+)\s*字$/);
  if (metaWords) return `${metaWords[1]} words`;

  const feedJournal = s.match(/^日记\s*·\s*(\d{4}-\d{2}-\d{2})/);
  if (feedJournal) return `Journal · ${feedJournal[1]}`;

  if (s.includes('示例体重')) {
    const m = s.match(/([\d.]+)\s*kg/);
    return m ? `Demo weigh-in ${m[1]} kg, steady downward trend` : 'Demo weigh-in logged';
  }
  if (s === '周一满血起床') return 'Woke up refreshed (Monday)';
  if (s.includes('示例') && s.includes('运动')) return 'Demo workout session completed';
  if (s.includes('冷静')) return '24h impulse cooling-off brake applied';

  // Fallback category replacement inside compound strings
  for (const [zhKey, enVal] of Object.entries(FINANCE_CAT_EN)) {
    if (s.includes(zhKey)) s = s.split(zhKey).join(enVal);
  }
  for (const [zhKey, enVal] of Object.entries(EXACT_EN_MAP)) {
    if (s.includes(zhKey)) s = s.split(zhKey).join(enVal);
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
  if (a >= 1e8) return `${sign}¥${(a / 1e8).toFixed(2)}亿`;
  if (a >= 1e4) return `${sign}¥${(a / 1e4).toFixed(1)}万`;
  return `${sign}¥${a.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
}

// ---------------------------------------------------------------------------
// Complete English Localization for all 49 VICE FM Stations + 4 Ambient Channels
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

const AMBIENT_EN: Record<string, { name: string; desc: string }> = {
  rain: { name: 'Neon Night Rain', desc: 'Offline synth · Soft window rainfall & distant thunder' },
  pink: { name: 'Study Pink Noise', desc: 'Gentle pink noise · Masks distractions for deep flow' },
  waves: { name: 'Miami Ocean Waves', desc: 'Slow coastal tide · Nervous system reset & recovery' },
  drone: { name: 'Deep Space Drone', desc: 'Warm low-frequency pad · Reading & focused coding' },
};

export function localizeStation(st: FmStation, lang: HudLang): { city: string; tag: string; vibe: string } {
  if (lang === 'zh') return { city: st.city, tag: st.zh, vibe: st.vibe };
  return STATION_EN[st.id] || { city: st.city, tag: st.zh, vibe: st.vibe };
}

export function localizeAmbient(ch: AmbientChannel, lang: HudLang): { name: string; desc: string } {
  if (lang === 'zh') return { name: ch.name, desc: ch.desc };
  return AMBIENT_EN[ch.id] || { name: ch.name, desc: ch.desc };
}
