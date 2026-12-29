import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Coffee,
  Droplets,
  ExternalLink,
  Eye,
  EyeOff,
  Footprints,
  Globe,
  Monitor,
  Moon,
  Palette,
  Pause,
  Play,
  Power,
  Radio,
  RefreshCw,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sun,
  X,
} from 'lucide-react';
import { api, fmtMoney, IS_DEMO_MODE } from '../api';
import { HudLangPref, localizeStation, localizeText, useLang } from '../i18n';
import { FM_STATIONS, playTuneStatic, updateMediaSession } from '../radioEngine';
import { playHudSound } from '../sound';
import { HudMode, HudState, HudStyle, ResolvedHudMode } from '../types';
import { WantedStars } from './CoreRing';
import { LangMenu } from './LangMenu';
import { ViceLogo } from './ViceLogo';

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        viceHud?: {
          postMessage: (msg: Record<string, any>) => void;
        };
      };
    };
    viceHudBridge?: {
      postMessage: (msg: Record<string, any>) => void;
      platform?: string;
    };
    __viceMenubarRefresh?: () => void;
    __viceSetLanguage?: (pref: HudLangPref) => void;
  }
}

interface Props {
  state: HudState | null;
  err: string;
  syncing: boolean;
  sseConnected: boolean;
  runMode: 'local' | 'cloud';
  style: HudStyle;
  onStyle: (s: HudStyle) => void;
  mode: HudMode;
  resolvedMode: ResolvedHudMode;
  onMode: (m: HudMode) => void;
  privacy: boolean;
  onPrivacy: () => void;
  soundOn: boolean;
  onRefresh: () => void;
  onUpdated: (s: HudState) => void;
}

const STYLE_ORDER: HudStyle[] = ['vice', 'tactical', 'archive'];
const MODE_ORDER: HudMode[] = ['system', 'light', 'dark'];

function postNative(payload: Record<string, any>): boolean {
  try {
    if (window.viceHudBridge?.postMessage) {
      window.viceHudBridge.postMessage(payload);
      return true;
    }
    const handler = window.webkit?.messageHandlers?.viceHud;
    if (handler) {
      handler.postMessage(payload);
      return true;
    }
  } catch {
    // ignore outside native desktop shell
  }
  return false;
}

function isNativeMenubarShell(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      (window.viceHudBridge?.postMessage || window.webkit?.messageHandlers?.viceHud)
  );
}

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const h = parts.find((p) => p.type === 'hour')?.value || '00';
    const m = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${h === '24' ? '00' : h}:${m}`;
  } catch {
    return iso.slice(11, 16) || '—';
  }
}

const MiniRing: React.FC<{ value: number; label: string; sub: string; color: string }> = ({
  value,
  label,
  sub,
  color,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const size = 46;
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  return (
    <div className="mb-ring">
      <div className="mb-ring-svg-wrap">
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </svg>
        <span className="mb-ring-num">{clamped}</span>
      </div>
      <div className="mb-ring-label">{label}</div>
      <div className="mb-ring-sub">{sub}</div>
    </div>
  );
};

export const MenuBarPanel: React.FC<Props> = ({
  state,
  err,
  syncing,
  sseConnected,
  runMode,
  style,
  onStyle,
  mode,
  resolvedMode,
  onMode,
  privacy,
  onPrivacy,
  soundOn,
  onRefresh,
  onUpdated,
}) => {
  const { lang, langPref, setLangPref, t } = useLang();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [busyVital, setBusyVital] = useState<'water' | 'stand' | 'tea' | 'steps' | null>(null);
  const [flashMsg, setFlashMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [stepsEditing, setStepsEditing] = useState(false);
  const [stepsDraft, setStepsDraft] = useState('');

  const [stationIdx, setStationIdx] = useState<number>(() => {
    try {
      const savedId = localStorage.getItem('vice_fm_station');
      if (savedId) {
        const idx = FM_STATIONS.findIndex((s) => s.id === savedId);
        if (idx >= 0) return idx;
      }
    } catch {
      // ignore
    }
    return 0;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [radioErr, setRadioErr] = useState('');

  const nativeShell = isNativeMenubarShell();
  const station = FM_STATIONS[stationIdx] || FM_STATIONS[0];
  const stationLoc = localizeStation(station, lang);

  const styleLabel: Record<HudStyle, string> = {
    vice: 'Vice',
    tactical: 'HUD',
    archive: t('Study', '书房', '書斎'),
  };

  const modeLabel: Record<HudMode, string> = {
    system: t('System', '跟随系统', 'システム'),
    light: t('Light', '浅色', 'ライト'),
    dark: t('Dark', '深色', 'ダーク'),
  };

  const showFlash = useCallback((kind: 'ok' | 'err', text: string) => {
    setFlashMsg({ kind, text });
    window.setTimeout(() => {
      setFlashMsg((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    window.__viceMenubarRefresh = onRefresh;
    window.__viceSetLanguage = (pref: HudLangPref) => setLangPref(pref);
    return () => {
      delete window.__viceMenubarRefresh;
      delete window.__viceSetLanguage;
    };
  }, [onRefresh, setLangPref]);

  useEffect(() => {
    document.documentElement.classList.add('is-menubar');
    return () => document.documentElement.classList.remove('is-menubar');
  }, []);

  useEffect(() => {
    if (!nativeShell || !rootRef.current) return;
    const reportHeight = () => {
      const el = rootRef.current;
      if (!el) return;
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 200) {
        postNative({ type: 'resize', height: Math.min(740, Math.max(420, h)) });
      }
    };
    reportHeight();
    const ro = new ResizeObserver(reportHeight);
    ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [nativeShell, state, stepsEditing, flashMsg]);

  const vitalsSummary = useMemo(() => {
    const dh = state?.cores?.daily_habits;
    if (!dh) {
      return { done: 0, total: 4, waterVal: 0, standVal: 0, standTarget: 10, teaHit: false };
    }
    const teaStat = dh.tea ?? {
      value: null,
      target: state?.baselines?.daily_tea_target ?? 1,
      unit: '次',
      hit: false,
      pct: 0,
      hits_7d: 0,
      logged_7d: 0,
    };
    const items = [dh.water, dh.stand, teaStat, dh.steps];
    const done = items.filter((x) => x.hit).length;
    return {
      done,
      total: 4,
      waterVal: dh.water.value ?? 0,
      standVal: dh.stand.value ?? 0,
      standTarget: dh.stand.target,
      teaHit: teaStat.hit,
    };
  }, [state]);

  useEffect(() => {
    if (!state) return;
    postNative({
      type: 'status',
      level: state.profile.level,
      totalXp: state.profile.total_xp,
      progressPct: state.profile.progress_pct,
      vitalsDone: vitalsSummary.done,
      vitalsTotal: vitalsSummary.total,
      waterVal: vitalsSummary.waterVal,
      standVal: vitalsSummary.standVal,
      standTarget: vitalsSummary.standTarget,
      teaHit: vitalsSummary.teaHit,
      wantedStars: state.cores.wanted.stars,
      isPlaying,
      stationName: station.name,
      resolvedMode,
    });
  }, [state, vitalsSummary, isPlaying, station.name, resolvedMode]);

  const tuneToStation = useCallback(
    async (idx: number, autoPlay = true) => {
      const target = FM_STATIONS[idx] || FM_STATIONS[0];
      setStationIdx(idx);
      setRadioErr('');
      try {
        localStorage.setItem('vice_fm_station', target.id);
      } catch {
        // ignore
      }
      const audio = audioRef.current;
      if (!audio) return;
      if (autoPlay) {
        playTuneStatic(soundOn);
        setIsBuffering(true);
        audio.src = target.url;
        try {
          await audio.play();
          setIsPlaying(true);
          setIsBuffering(false);
          updateMediaSession({
            title: `${target.name} · ${target.freq}`,
            artist: `${localizeStation(target, lang).city} · VICE FM`,
            album: 'VICE LIFE HUD',
            playbackState: 'playing',
            onPlay: () => {
              audio.play().catch(() => {});
              setIsPlaying(true);
            },
            onPause: () => {
              audio.pause();
              setIsPlaying(false);
            },
            onNext: () => tuneToStation((idx + 1) % FM_STATIONS.length, true),
            onPrev: () => tuneToStation((idx - 1 + FM_STATIONS.length) % FM_STATIONS.length, true),
          });
        } catch {
          if (target.fallbackUrl) {
            audio.src = target.fallbackUrl;
            try {
              await audio.play();
              setIsPlaying(true);
              setIsBuffering(false);
              return;
            } catch {
              // fall through
            }
          }
          setIsPlaying(false);
          setIsBuffering(false);
          setRadioErr(
            t('Stream unavailable · try next', '该台暂连不上，点下一台试试', '接続できません · 次の局をお試しください')
          );
        }
      }
    },
    [soundOn, t, lang]
  );

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
      return;
    }
    await tuneToStation(stationIdx, true);
  }, [isPlaying, stationIdx, tuneToStation]);

  const stepStation = useCallback(
    (delta: number) => {
      const next = (stationIdx + delta + FM_STATIONS.length) % FM_STATIONS.length;
      tuneToStation(next, true);
    },
    [stationIdx, tuneToStation]
  );

  const randomStation = useCallback(() => {
    const next = Math.floor(Math.random() * FM_STATIONS.length);
    tuneToStation(next, true);
  }, [tuneToStation]);

  const handleBump = async (kind: 'water' | 'stand' | 'tea') => {
    if (!state || busyVital) return;
    setBusyVital(kind);
    try {
      const teaTarget = state.cores.daily_habits?.tea?.target ?? state.baselines?.daily_tea_target ?? 1;
      const payload =
        kind === 'water'
          ? { date: state.today, dim: 'physique', type: 'water', delta: 250, unit: 'ml', note: '', source: 'hud_menubar' }
          : kind === 'stand'
          ? { date: state.today, dim: 'physique', type: 'stand', delta: 1, unit: '次', note: '', source: 'hud_menubar' }
          : {
              date: state.today,
              dim: 'physique',
              type: 'tea',
              value: Math.max(1, teaTarget),
              unit: '次',
              note: '',
              source: 'hud_menubar',
            };
      const res = await api.postEvent(payload);
      if (res && res.ok && res.state) {
        playHudSound('xp', soundOn);
        onUpdated(res.state);
        const label =
          kind === 'water'
            ? t('Water +250 ml', '喝水 +250 ml', '水分 +250 ml')
            : kind === 'stand'
            ? t('Stand +1x', '起立 +1 次', 'スタンド +1 回')
            : t('Tea Break logged', '下午茶已打卡', 'ティーブレイク記録済');
        showFlash(
          'ok',
          res.xp > 0 ? `${label} · +${res.xp} XP` : `${label} · ${t('Updated', '已更新', '更新済')}`
        );
      } else {
        showFlash('err', res?.message || t('Update failed', '写入失败，请重试', '書き込みに失敗しました'));
      }
    } catch (e: any) {
      showFlash('err', e?.message || t('Update failed', '写入失败', '更新失敗'));
    } finally {
      setBusyVital(null);
    }
  };

  const handleSaveSteps = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!state || busyVital) return;
    const val = parseInt(stepsDraft.replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(val) || val <= 0) {
      showFlash('err', t('Enter valid steps', '请输入有效步数', '有効な歩数を入力してください'));
      return;
    }
    setBusyVital('steps');
    try {
      const res = await api.postEvent({
        date: state.today,
        dim: 'physique',
        type: 'steps',
        value: val,
        unit: '步',
        note: '',
        source: 'hud_menubar',
      });
      if (res && res.ok && res.state) {
        playHudSound('xp', soundOn);
        onUpdated(res.state);
        setStepsEditing(false);
        setStepsDraft('');
        showFlash(
          'ok',
          res.xp > 0
            ? `${t('Steps', '今日步数', '今日の歩数')} ${val.toLocaleString()} · +${res.xp} XP`
            : `${t('Steps updated', '步数已更新为', '歩数を更新しました')} ${val.toLocaleString()}`
        );
      }
    } catch (errObj: any) {
      showFlash('err', errObj?.message || t('Failed to save steps', '步数写入失败', '歩数の保存に失敗しました'));
    } finally {
      setBusyVital(null);
    }
  };

  const openFullDashboard = (hashTab?: string) => {
    const langQuery = langPref === 'auto' ? '' : `?lang=${langPref}`;
    const cleanUrl = `${window.location.origin}${window.location.pathname}${langQuery}${hashTab ? `#${hashTab}` : ''}`;
    if (postNative({ type: 'openFullHud', url: cleanUrl })) {
      return;
    }
    window.location.href = cleanUrl;
  };

  const cycleStyle = () => {
    const next = STYLE_ORDER[(STYLE_ORDER.indexOf(style) + 1) % STYLE_ORDER.length];
    onStyle(next);
  };

  const cycleMode = () => {
    const next = MODE_ORDER[(MODE_ORDER.indexOf(mode) + 1) % MODE_ORDER.length];
    onMode(next);
  };

  const nextMission = useMemo(() => {
    if (!state) return null;
    const open = state.missions.filter((m) => !m.is_completed);
    if (open.length === 0) return null;
    return open.sort((a, b) => (a.days_left ?? 9999) - (b.days_left ?? 9999))[0];
  }, [state]);

  const ModeIcon = mode === 'system' ? Monitor : mode === 'light' ? Sun : Moon;
  const syncTime = formatShortTime(
    state?.freshness?.content_updated_at || state?.content_updated_at || state?.generated_at
  );

  const dh = state?.cores?.daily_habits;
  const teaStat = dh?.tea ?? {
    value: null,
    target: state?.baselines?.daily_tea_target ?? 1,
    unit: '次',
    hit: false,
    pct: 0,
    hits_7d: 0,
    logged_7d: 0,
  };
  const gb = state?.finance?.game_budget;
  const estimate = state?.finance?.cashflow?.estimate;
  const gbColor =
    gb?.status === 'danger' ? 'var(--danger)' : gb?.status === 'warn' || gb?.status === 'unknown' ? 'var(--gold)' : 'var(--good)';

  return (
    <div className="mb-root" ref={rootRef}>
      <audio ref={audioRef} preload="none" />
      <div className="mb-top-accent" />

      <header className="mb-header">
        <div className="mb-brand">
          <div className="mb-logo-mark" aria-hidden="true">
            <ViceLogo size={26} progress={state?.profile.progress_pct ?? 72} />
          </div>
          <div className="mb-brand-text">
            <div className="mb-title-row">
              <span className="mb-title">VICE LIFE</span>
              <span
                className={`mb-live-dot ${sseConnected || runMode === 'cloud' || IS_DEMO_MODE ? 'is-live' : ''}`}
                title={
                  IS_DEMO_MODE
                    ? t('Interactive Demo Sandbox', '交互演示沙盒', 'インタラクティブデモ')
                    : t('Connected', '实时已连接', 'リアルタイム接続中')
                }
              />
            </div>
            <span className="mb-handle">{state?.profile?.handle || 'HUD'}</span>
          </div>
        </div>

        <div className="mb-head-actions">
          <LangMenu
            compact
            onSelectPref={(pref) => {
              postNative({ type: 'setLanguage', lang: pref });
            }}
          />
          <button
            type="button"
            className={`mb-icon-btn ${privacy ? 'is-active' : ''}`}
            onClick={onPrivacy}
            title={
              privacy
                ? t('Privacy blur ON', '隐私模糊已开', '金額ぼかし ON')
                : t('Enable privacy blur', '开启隐私模糊', '金額ぼかしをオン')
            }
          >
            {privacy ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
          <button
            type="button"
            className="mb-icon-btn"
            onClick={cycleStyle}
            title={t(
              `Theme: ${styleLabel[style]}`,
              `切换风格（当前：${styleLabel[style]}）`,
              `テーマ：${styleLabel[style]}`
            )}
          >
            <Palette size={14} />
          </button>
          <button
            type="button"
            className="mb-icon-btn"
            onClick={cycleMode}
            title={t(
              `Appearance: ${modeLabel[mode]}`,
              `外观模式：${modeLabel[mode]}`,
              `外観：${modeLabel[mode]}`
            )}
          >
            <ModeIcon size={14} />
          </button>
          <button
            type="button"
            className="mb-icon-btn"
            onClick={onRefresh}
            disabled={syncing}
            title={t('Refresh state', '立即刷新', '今すぐ更新')}
          >
            <RefreshCw size={14} className={syncing ? 'spin-icon' : ''} />
          </button>
        </div>
      </header>

      {err && !state ? (
        <div className="mb-error-card">
          <div className="mb-error-title">
            {t('Unable to reach HUD server', '无法连接 HUD 数据源', 'HUD サーバーに接続できません')}
          </div>
          <div className="mb-error-desc">{err}</div>
          <div className="mb-error-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={onRefresh}>
              <RefreshCw size={12} /> {t('Retry', '重试连接', '再接続')}
            </button>
            {nativeShell && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => postNative({ type: 'openSettings' })}
              >
                <Settings size={12} /> {t('Settings', '数据源设置', '設定')}
              </button>
            )}
          </div>
        </div>
      ) : !state ? (
        <div className="mb-loading-card">
          <RefreshCw size={18} className="spin-icon" style={{ color: 'var(--primary)' }} />
          <span>{t('Loading VICE LIFE HUD...', '正在装载 VICE LIFE HUD...', 'VICE LIFE HUD を読み込み中...')}</span>
        </div>
      ) : (
        <div className="mb-body">
          <section className="mb-hero-card">
            <div className="mb-hero-top">
              <div className="mb-hero-id">
                <div className="mb-avatar">{(state.profile.name || 'A').slice(0, 1).toUpperCase()}</div>
                <div className="mb-hero-meta">
                  <div className="mb-hero-name-row">
                    <span className="mb-hero-name">{state.profile.name}</span>
                    <span className="mb-lv-pill">LV.{state.profile.level}</span>
                  </div>
                  <div className="mb-hero-rank">{localizeText(state.profile.rank_title, lang)}</div>
                </div>
              </div>
              <div
                className={`mb-wanted-box ${state.cores.wanted.stars >= 3 ? 'is-hot' : ''}`}
                title={localizeText(state.cores.wanted.status, lang)}
              >
                <WantedStars stars={state.cores.wanted.stars} />
                <span className="mb-wanted-label">
                  {state.cores.wanted.stars === 0
                    ? t('OVERLOAD CLEAR', '过载清零', '過負荷なし')
                    : t(
                        `OVERLOAD ${state.cores.wanted.stars}★`,
                        `过载 ${state.cores.wanted.stars}★`,
                        `過負荷 ${state.cores.wanted.stars}★`
                      )}
                </span>
              </div>
            </div>

            <div className="mb-xp-wrap">
              <div className="mb-xp-head">
                <span className="mb-xp-k">OVERALL XP · {state.profile.total_xp.toLocaleString()}</span>
                <span className="mb-xp-v">
                  {state.profile.current_level_xp}/{state.profile.next_level_xp} ({state.profile.progress_pct}%)
                </span>
              </div>
              <div className="mb-xp-track">
                <div className="mb-xp-fill" style={{ width: `${state.profile.progress_pct}%` }} />
              </div>
            </div>

            <div className="mb-rings-row">
              <MiniRing
                value={state.cores.stamina.score}
                label="STAMINA"
                sub={
                  state.cores.stamina.avg_sleep_7d
                    ? t(
                        `Sleep ${state.cores.stamina.avg_sleep_7d}h`,
                        `睡 ${state.cores.stamina.avg_sleep_7d}h`,
                        `睡眠 ${state.cores.stamina.avg_sleep_7d}h`
                      )
                    : t('No sleep log', '待补睡眠', '睡眠未記録')
                }
                color="var(--good)"
              />
              <MiniRing
                value={state.cores.stamina.workout_score}
                label="WORKOUT"
                sub={t(
                  `7d ${state.cores.stamina.workouts_7d}x`,
                  `7天 ${state.cores.stamina.workouts_7d}次`,
                  `7日 ${state.cores.stamina.workouts_7d}回`
                )}
                color="var(--primary)"
              />
              <MiniRing
                value={state.cores.freeroam.score}
                label="FREE ROAM"
                sub={t(
                  `14d ${state.cores.freeroam.count_14d}x`,
                  `14天 ${state.cores.freeroam.count_14d}次`,
                  `14日 ${state.cores.freeroam.count_14d}回`
                )}
                color="var(--accent)"
              />
            </div>
          </section>

          {dh && (
            <section className="mb-card">
              <div className="mb-section-head">
                <span className="mb-section-title">
                  {t('DAILY VITALS · ONE-TAP', 'DAILY VITALS · 今日速打', 'DAILY VITALS · ワンタップ')}
                </span>
                <span className={`mb-hit-pill ${vitalsSummary.done === 4 ? 'is-all' : ''}`}>
                  {vitalsSummary.done}/{vitalsSummary.total} {t('HIT', '达标', '達成')}
                </span>
              </div>

              <div className="mb-vitals-list">
                <div className={`mb-vital-row ${dh.water.hit ? 'is-hit' : ''}`}>
                  <div className="mb-vital-left">
                    <div className="mb-vital-top">
                      <span className="mb-vital-name">
                        <Droplets size={13} className="mb-vital-ico" /> {t('Water', '喝水', '水分')}
                      </span>
                      <span className="mb-vital-stat">
                        <strong>{dh.water.value != null ? `${dh.water.value}` : '—'}</strong>
                        <span> / {dh.water.target} ml</span>
                      </span>
                    </div>
                    <div className="mb-vital-bar">
                      <div
                        className="mb-vital-fill"
                        style={{
                          width: `${dh.water.pct}%`,
                          background: dh.water.hit ? 'var(--good)' : 'var(--primary)',
                        }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mb-tap-btn"
                    disabled={busyVital !== null}
                    onClick={() => handleBump('water')}
                  >
                    {busyVital === 'water' ? '...' : t('+1 Cup', '+1杯', '+1杯')}
                  </button>
                </div>

                <div className={`mb-vital-row ${dh.stand.hit ? 'is-hit' : ''}`}>
                  <div className="mb-vital-left">
                    <div className="mb-vital-top">
                      <span className="mb-vital-name">
                        <Activity size={13} className="mb-vital-ico" /> {t('Stand', '起立', 'スタンド')}
                      </span>
                      <span className="mb-vital-stat">
                        <strong>{dh.stand.value != null ? `${dh.stand.value}` : '—'}</strong>
                        <span> / {dh.stand.target} {t('x', '次', '回')}</span>
                      </span>
                    </div>
                    <div className="mb-vital-bar">
                      <div
                        className="mb-vital-fill"
                        style={{
                          width: `${dh.stand.pct}%`,
                          background: dh.stand.hit ? 'var(--good)' : 'var(--primary)',
                        }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mb-tap-btn"
                    disabled={busyVital !== null}
                    onClick={() => handleBump('stand')}
                  >
                    {busyVital === 'stand' ? '...' : t('+1x', '+1次', '+1回')}
                  </button>
                </div>

                <div className={`mb-vital-row ${teaStat.hit ? 'is-hit' : ''}`}>
                  <div className="mb-vital-left">
                    <div className="mb-vital-top">
                      <span className="mb-vital-name">
                        <Coffee size={13} className="mb-vital-ico" /> {t('Tea Break', '下午茶', 'お茶休憩')}
                      </span>
                      <span className="mb-vital-stat">
                        <strong>
                          {teaStat.hit
                            ? t('Done', '已打卡', '記録済')
                            : t('Pending', '未打卡', '未記録')}
                        </strong>
                        <span> · {t(`7d ${teaStat.hits_7d}x`, `7天${teaStat.hits_7d}次`, `7日 ${teaStat.hits_7d}回`)}</span>
                      </span>
                    </div>
                    <div className="mb-vital-bar">
                      <div
                        className="mb-vital-fill"
                        style={{
                          width: `${teaStat.pct}%`,
                          background: teaStat.hit ? 'var(--good)' : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`mb-tap-btn ${teaStat.hit ? 'is-done' : ''}`}
                    disabled={busyVital !== null || teaStat.hit}
                    onClick={() => handleBump('tea')}
                  >
                    {busyVital === 'tea'
                      ? '...'
                      : teaStat.hit
                      ? t('✓ Done', '✓ 已打卡', '✓ 記録済')
                      : t('Check in', '打卡', '記録')}
                  </button>
                </div>

                <div className={`mb-vital-row ${dh.steps.hit ? 'is-hit' : ''}`}>
                  {stepsEditing ? (
                    <form className="mb-steps-form" onSubmit={handleSaveSteps}>
                      <Footprints size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100000}
                        autoFocus
                        className="mb-steps-input"
                        placeholder={String(dh.steps.value ?? dh.steps.target)}
                        value={stepsDraft}
                        onChange={(e) => setStepsDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setStepsEditing(false);
                        }}
                      />
                      <button type="submit" className="mb-tap-btn is-save" disabled={busyVital !== null}>
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        className="mb-tap-btn is-cancel"
                        onClick={() => setStepsEditing(false)}
                      >
                        <X size={12} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="mb-vital-left">
                        <div className="mb-vital-top">
                          <span className="mb-vital-name">
                            <Footprints size={13} className="mb-vital-ico" /> {t('Steps', '步数', '歩数')}
                          </span>
                          <span className="mb-vital-stat">
                            <strong>{dh.steps.value != null ? dh.steps.value.toLocaleString() : '—'}</strong>
                            <span> / {dh.steps.target.toLocaleString()}</span>
                          </span>
                        </div>
                        <div className="mb-vital-bar">
                          <div
                            className="mb-vital-fill"
                            style={{
                              width: `${dh.steps.pct}%`,
                              background: dh.steps.hit ? 'var(--good)' : 'var(--primary)',
                            }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="mb-tap-btn"
                        disabled={busyVital !== null}
                        onClick={() => {
                          setStepsDraft(dh.steps.value != null ? String(dh.steps.value) : '');
                          setStepsEditing(true);
                        }}
                      >
                        {t('Log', '记录', '入力')}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {flashMsg && (
                <div className={`mb-flash ${flashMsg.kind === 'err' ? 'is-err' : ''}`}>
                  {flashMsg.text}
                </div>
              )}
            </section>
          )}

          <div className="mb-pulse-grid">
            <button
              type="button"
              className="mb-pulse-card"
              onClick={() => openFullDashboard('finance')}
            >
              <div className="mb-pulse-k">
                {estimate ? t('Est. cash', '可用现金 · 估算', '手元資金 · 概算') : t('FREEDOM RUNWAY', '自由缓冲 RUNWAY', '資産防衛 RUNWAY')}
              </div>
              <div className="mb-pulse-big" style={{ color: estimate ? 'var(--gold)' : 'var(--good)' }}>
                {estimate ? fmtMoney(estimate.amount_cny, privacy) : state.finance.runway.months.toFixed(1)}
                {!estimate && <span> {t('mo', '月', 'ヶ月')}</span>}
              </div>
              {gb && (
                <>
                  <div className="mb-pulse-sub">
                    {t('Cap', '娱乐', '娯楽')} {gb.spent_cny == null ? t('Unverified', '待核对', '未確認') : fmtMoney(gb.spent_cny, privacy)} / {fmtMoney(gb.cap_cny, privacy)}
                  </div>
                  <div hidden={gb.used_pct == null} className="mb-vital-bar" style={{ marginTop: 4 }}>
                    <div
                      className="mb-vital-fill"
                      style={{ width: `${Math.min(100, gb.used_pct ?? 0)}%`, background: gbColor }}
                    />
                  </div>
                </>
              )}
            </button>

            <button
              type="button"
              className={`mb-pulse-card ${nextMission?.is_urgent || nextMission?.is_overdue ? 'is-urgent' : ''}`}
              onClick={() => openFullDashboard('missions')}
              title={nextMission ? localizeText(nextMission.title, lang) : undefined}
            >
              <div className="mb-pulse-k-row">
                <span className="mb-pulse-k">{t('NEXT MISSION', '临近主线', '次の任務')}</span>
                {nextMission?.days_left != null && (
                  <span
                    className={`mb-ddl-tag ${
                      nextMission.is_overdue || nextMission.is_urgent ? 'is-hot' : ''
                    }`}
                  >
                    <Clock size={9} />
                    {nextMission.days_left < 0
                      ? t(`-${-nextMission.days_left}d`, `逾${-nextMission.days_left}天`, `超過${-nextMission.days_left}日`)
                      : nextMission.days_left === 0
                      ? t('TODAY', '今日', '今日')
                      : t(`${nextMission.days_left}d`, `剩${nextMission.days_left}天`, `残${nextMission.days_left}日`)}
                  </span>
                )}
              </div>
              <div className="mb-mission-name">
                {nextMission
                  ? localizeText(nextMission.title, lang)
                  : t('All missions completed', '全部主线已完成', '全ミッション完了')}
              </div>
              {nextMission && (
                <div className="mb-mission-prog">
                  <div className="mb-vital-bar" style={{ flex: 1 }}>
                    <div
                      className="mb-vital-fill"
                      style={{
                        width: `${nextMission.progress_pct}%`,
                        background: nextMission.is_urgent ? 'var(--danger)' : 'var(--primary)',
                      }}
                    />
                  </div>
                  <span>
                    {nextMission.done_steps}/{nextMission.total_steps}
                  </span>
                </div>
              )}
            </button>
          </div>

          <div className={`mb-fm-bar ${isPlaying ? 'is-playing' : ''}`}>
            <div className="mb-fm-left">
              <span className="mb-fm-badge">
                <Radio size={11} /> FM
              </span>
              <div className="mb-fm-info">
                <span className="mb-fm-station">
                  {station.name} <span className="mb-fm-freq">{station.freq}</span>
                </span>
                <span className="mb-fm-sub">
                  {radioErr ||
                    (isBuffering
                      ? t('Tuning stream...', '调频连接中...', 'ストリーム接続中...')
                      : isPlaying
                      ? `${stationLoc.city} · ${t('Live', '正在直播', '生放送中')}`
                      : `${stationLoc.city} · ${t('Click to play', '点击收听', 'クリックして再生')}`)}
                </span>
              </div>
            </div>
            <div className="mb-fm-controls">
              <button
                type="button"
                className="mb-fm-btn"
                onClick={() => stepStation(-1)}
                title={t('Prev', '上一台', '前の局')}
              >
                <SkipBack size={12} />
              </button>
              <button
                type="button"
                className="mb-fm-btn is-play"
                onClick={togglePlay}
                title={isPlaying ? t('Pause', '暂停', '一時停止') : t('Play VICE FM', '播放 VICE FM', 'VICE FM を再生')}
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                type="button"
                className="mb-fm-btn"
                onClick={() => stepStation(1)}
                title={t('Next', '下一台', '次の局')}
              >
                <SkipForward size={12} />
              </button>
              <button
                type="button"
                className="mb-fm-btn"
                onClick={randomStation}
                title={t('Shuffle', '随机切台', 'シャッフル')}
              >
                <Shuffle size={11} />
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="mb-footer">
        <div className="mb-foot-left">
          <span className="mb-foot-sync">
            {IS_DEMO_MODE
              ? t(`DEMO · ${styleLabel[style]}`, `沙盒 · ${styleLabel[style]}`, `デモ · ${styleLabel[style]}`)
              : syncing
              ? t('Syncing...', '同步中...', '同期中...')
              : `${syncTime} · ${styleLabel[style]}`}
          </span>
          <a
            href={`https://caseclose.github.io/vice-life-hud/?lang=${lang}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-foot-ico"
            title={t('VICE LIFE HUD Homepage', '项目主页', 'プロジェクトHP')}
            aria-label={t('Homepage', '项目主页', 'プロジェクトHP')}
          >
            <Globe size={12} />
          </a>
          <a
            href="https://github.com/caseclose/vice-life-hud"
            target="_blank"
            rel="noopener noreferrer"
            className="mb-foot-ico"
            title="GitHub"
            aria-label="GitHub"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
          </a>
        </div>
        <div className="mb-foot-links">
          <button type="button" className="mb-foot-link is-primary" onClick={() => openFullDashboard()}>
            {t('Full HUD', '完整看板', 'フル画面')} <ExternalLink size={11} />
          </button>
          {nativeShell && (
            <>
              <button
                type="button"
                className="mb-foot-link"
                onClick={() => postNative({ type: 'openSettings' })}
              >
                {t('Settings', '设置', '設定')}
              </button>
              <button
                type="button"
                className="mb-foot-link is-quit"
                onClick={() => postNative({ type: 'quit' })}
              >
                <Power size={11} /> {t('Quit', '退出', '終了')}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
};
