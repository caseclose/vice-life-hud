import { BudgetNote, Cashflow } from '../components/Cashflow';
import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Mic,
  Moon,
  Scale,
  ShieldAlert,
  Sparkles,
  Watch,
} from 'lucide-react';
import { api, fmtMoney } from '../api';
import { CoreRing, WantedStars } from '../components/CoreRing';
import { QuickPresetId } from '../components/QuickLogModal';
import { StatBar } from '../components/StatBar';
import { fmtShortMoneyLang, localizeText, useLang } from '../i18n';
import { playHudSound } from '../sound';
import { AttributeStat, HudState, TabId } from '../types';

interface Props {
  state: HudState;
  privacy: boolean;
  soundOn: boolean;
  busyVital: 'water' | 'stand' | 'tea' | null;
  vitalErr: string;
  onBusyVitalChange: (next: 'water' | 'stand' | 'tea' | null) => void;
  onVitalErrChange: (err: string) => void;
  onUpdated: (state: HudState) => void;
  onSelectAttr: (attr: AttributeStat) => void;
  onQuickPreset: (preset: QuickPresetId) => void;
  onOpenVivoImport: () => void;
  onGoTab: (tab: TabId) => void;
  onOpenDoc: (path: string) => void;
}

export const StatusTab: React.FC<Props> = ({
  state,
  privacy,
  soundOn,
  busyVital,
  vitalErr,
  onBusyVitalChange,
  onVitalErrChange,
  onUpdated,
  onSelectAttr,
  onQuickPreset,
  onOpenVivoImport,
  onGoTab,
  onOpenDoc,
}) => {
  const { lang, t } = useLang();
  const { profile, cores, attributes, missions, finance, live_feed } = state;
  const activeMissions = missions.filter((m) => !m.is_completed).slice(0, 4);
  const gb = finance.game_budget;
  const estimate = finance.cashflow?.estimate;
  const gbColor =
    gb.status === 'danger' ? 'var(--danger)' : gb.status === 'warn' || gb.status === 'unknown' ? 'var(--gold)' : 'var(--good)';

  const handleQuickVitalBump = async (kind: 'water' | 'stand' | 'tea') => {
    if (busyVital || !cores.daily_habits) return;
    onBusyVitalChange(kind);
    onVitalErrChange('');
    try {
      const payload =
        kind === 'water'
          ? {
              date: state.today,
              dim: 'physique',
              type: 'water',
              delta: 250,
              unit: 'ml',
              note: '',
              source: 'hud_quick',
            }
          : kind === 'stand'
          ? {
              date: state.today,
              dim: 'physique',
              type: 'stand',
              delta: 1,
              unit: '次',
              note: '',
              source: 'hud_quick',
            }
          : {
              date: state.today,
              dim: 'physique',
              type: 'tea',
              value: Math.max(1, cores.daily_habits.tea?.target ?? 1),
              unit: '次',
              note: '',
              source: 'hud_quick',
            };
      const res = await api.postEvent(payload);
      if (res && res.ok && res.state && res.inserted !== false) {
        playHudSound('xp', soundOn);
        onUpdated(res.state);
      } else if (res && res.state) {
        onUpdated(res.state);
        onVitalErrChange(
          res.message ||
            t(
              'Entry already exists (skipped duplicate)',
              '该记录已存在，未重复写入',
              '記録は既に存在します（重複スキップ）'
            )
        );
      } else {
        onVitalErrChange(
          t(
            'Unexpected response, please retry',
            '快捷记录返回状态异常，请稍后重试',
            '応答エラーが発生しました。再試行してください'
          )
        );
      }
    } catch (e: any) {
      onVitalErrChange(
        e?.message ||
          t('Quick log failed, please retry', '快捷记录失败，请稍后重试', '記録に失敗しました。再試行してください')
      );
    } finally {
      onBusyVitalChange(null);
    }
  };

  return (
    <div className="grid-status">
      {/* ================================================= LEFT COLUMN */}
      <div className="stack">
        {/* Character Card */}
        <section className="hud-card">
          <div className="char-header">
            <div className="char-avatar">{(profile.name || 'A').slice(0, 1).toUpperCase()}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="char-name">{profile.name}</div>
                <span className="pill pill-gold">LV.{profile.level}</span>
              </div>
              <div className="char-rank">{localizeText(profile.rank_title, lang)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                {localizeText(profile.subtitle, lang)}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '2px 8px',
                fontSize: 11.5,
                fontFamily: 'var(--font-mono)',
                marginBottom: 4,
              }}
            >
              <span style={{ color: 'var(--ink-dim)' }}>OVERALL XP · {profile.total_xp}</span>
              <span style={{ color: 'var(--primary)' }}>
                {profile.current_level_xp}/{profile.next_level_xp} ({profile.progress_pct}%)
              </span>
            </div>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  width: `${profile.progress_pct}%`,
                  background: 'linear-gradient(90deg, var(--primary), var(--accent))',
                }}
              />
            </div>
          </div>

          {profile.motto && <div className="char-motto">“{localizeText(profile.motto, lang)}”</div>}

          {/* Wanted Level Bar */}
          <div
            style={{
              marginTop: 14,
              padding: '10px 12px',
              borderRadius: 'var(--radius)',
              background: cores.wanted.stars >= 3 ? 'var(--danger-soft)' : 'var(--bg-subtle)',
              border: `1px solid ${cores.wanted.stars >= 3 ? 'var(--danger)' : 'var(--border)'}`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '4px 8px',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 12.5,
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                }}
              >
                OVERLOAD WANTED
              </span>
              <WantedStars stars={cores.wanted.stars} />
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-dim)', marginTop: 4 }}>
              {localizeText(cores.wanted.status, lang)}
            </div>
            {cores.wanted.triggers.length > 0 && (
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 3 }}>
                {cores.wanted.triggers.slice(0, 3).map((tr, i) => (
                  <div key={i} style={{ fontSize: 11.5, color: 'var(--ink-dim)' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)', marginRight: 5 }}>
                      {tr.delta}
                    </span>
                    {localizeText(tr.reason, lang)}
                  </div>
                ))}
              </div>
            )}
            {cores.wanted.stars > 0 && (
              <div style={{ marginTop: 8 }}>
                <button className="btn btn-sm btn-accent" onClick={() => onQuickPreset('freeroam_exp')}>
                  <Sparkles size={12} />{' '}
                  {t(
                    'Log Pure Rest / Clear Star (-1★)',
                    '记录一次放松 / 消星 (-1★)',
                    'リフレッシュを記録 / 星を消す (-1★)'
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Active Buffs */}
          <div className="buff-row">
            {cores.buffs.map((b) => (
              <span key={b.id} className={`buff-chip ${b.kind}`} title={localizeText(b.desc, lang)}>
                {b.kind === 'buff' ? <Flame size={11} /> : b.kind === 'debuff' ? <AlertTriangle size={11} /> : null}
                {localizeText(b.label, lang)}
              </span>
            ))}
          </div>
        </section>

        {/* Core Rings Card */}
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('CORE HUD · 7/14-DAY PULSE', 'CORE HUD · 近 7/14 天状态', 'CORE HUD · 直近7/14日状態')}
            </h3>
            <span className="card-sub">{state.today}</span>
          </div>
          <div className="core-rings-row">
            <CoreRing
              value={cores.stamina.score}
              label="STAMINA"
              sub={
                cores.stamina.avg_sleep_7d
                  ? t(
                      `Sleep ${cores.stamina.avg_sleep_7d}h`,
                      `睡 ${cores.stamina.avg_sleep_7d}h`,
                      `睡眠 ${cores.stamina.avg_sleep_7d}h`
                    )
                  : t('No sleep log', '待补睡眠', '睡眠未記録')
              }
              color="var(--good)"
            />
            <CoreRing
              value={Math.round(cores.stamina.workout_score)}
              label="WORKOUT"
              sub={t(
                `7d ${cores.stamina.workouts_7d}x / ${cores.stamina.workout_mins_7d}m`,
                `7天 ${cores.stamina.workouts_7d}次/${cores.stamina.workout_mins_7d}m`,
                `7日 ${cores.stamina.workouts_7d}回/${cores.stamina.workout_mins_7d}分`
              )}
              color="var(--primary)"
            />
            <CoreRing
              value={cores.freeroam.score}
              label="FREE ROAM"
              sub={t(
                `14d ${cores.freeroam.count_14d} leisure`,
                `14天 ${cores.freeroam.count_14d}次体验`,
                `14日 ${cores.freeroam.count_14d}回体験`
              )}
              color="var(--accent)"
            />
          </div>
          {cores.stamina.data_gap && (
            <div className="muted-gap">{localizeText(cores.stamina.data_gap, lang)}</div>
          )}

          {cores.daily_habits && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '2px 8px',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 11.5,
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    color: 'var(--ink-dim)',
                  }}
                >
                  {t(
                    'DAILY VITALS · WATER / STAND / STEPS / TEA',
                    'DAILY VITALS · 今日喝水 / 起立 / 步数 / 下午茶',
                    'DAILY VITALS · 水分 / スタンド / 歩数 / お茶'
                  )}
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                  {t(
                    'Tap to edit · No penalty for gaps',
                    '点一项更新 · 缺记录不扣分',
                    'タップで更新 · 未記録でも減点なし'
                  )}
                </span>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                {(
                  [
                    {
                      key: 'water' as const,
                      label: t('Water', '喝水', '水分'),
                      icon: <Droplets size={13} />,
                      stat: cores.daily_habits.water,
                      fmt: (v: number) => `${v} ml`,
                      tgt: `${cores.daily_habits.water.target} ml`,
                      bumpLabel: t('+1 Cup', '+1杯', '+1杯'),
                      bumpTitle: t('Drink 1 cup (+250 ml)', '喝一杯 (+250 ml)', '水を一杯飲む (+250 ml)'),
                    },
                    {
                      key: 'stand' as const,
                      label: t('Stand', '起立', 'スタンド'),
                      icon: <Activity size={13} />,
                      stat: cores.daily_habits.stand,
                      fmt: (v: number) => (lang === 'en' ? `${v}x` : lang === 'ja' ? `${v} 回` : `${v} 次`),
                      tgt:
                        lang === 'en'
                          ? `${cores.daily_habits.stand.target}x`
                          : lang === 'ja'
                          ? `${cores.daily_habits.stand.target} 回`
                          : `${cores.daily_habits.stand.target} 次`,
                      bumpLabel: t('+1x', '+1次', '+1回'),
                      bumpTitle: t('Log 1 stand break (+1)', '起立一次 (+1 次)', 'スタンド休憩を記録 (+1回)'),
                    },
                    {
                      key: 'steps' as const,
                      label: t('Steps', '步数', '歩数'),
                      icon: <Footprints size={13} />,
                      stat: cores.daily_habits.steps,
                      fmt: (v: number) =>
                        lang === 'en'
                          ? `${v.toLocaleString()}`
                          : lang === 'ja'
                          ? `${v.toLocaleString()} 歩`
                          : `${v.toLocaleString()} 步`,
                      tgt:
                        lang === 'en'
                          ? `${cores.daily_habits.steps.target.toLocaleString()}`
                          : lang === 'ja'
                          ? `${cores.daily_habits.steps.target.toLocaleString()} 歩`
                          : `${cores.daily_habits.steps.target.toLocaleString()} 步`,
                      bumpLabel: null,
                      bumpTitle: null,
                    },
                    (() => {
                      const teaStat = cores.daily_habits.tea ?? {
                        value: null,
                        target: state.baselines?.daily_tea_target ?? 1,
                        unit: '次',
                        hit: false,
                        pct: 0,
                        hits_7d: 0,
                        logged_7d: 0,
                      };
                      return {
                        key: 'tea' as const,
                        label: t('Tea Break', '下午茶', 'お茶休憩'),
                        icon: <Coffee size={13} />,
                        stat: teaStat,
                        fmt: (v: number) =>
                          v === 1 && teaStat.target === 1
                            ? t('Checked in', '已打卡', '記録済')
                            : v === 0
                            ? t('Not yet', '未打卡', '未記録')
                            : lang === 'en'
                            ? `${v}x`
                            : lang === 'ja'
                            ? `${v} 回`
                            : `${v} 次`,
                        tgt:
                          lang === 'en'
                            ? `${teaStat.target}x`
                            : lang === 'ja'
                            ? `${teaStat.target} 回`
                            : `${teaStat.target} 次`,
                        bumpLabel: teaStat.hit
                          ? t('✓ Done', '✓ 已打卡', '✓ 記録済')
                          : t('Check in', '打卡', '記録'),
                        bumpTitle: teaStat.hit
                          ? t(
                              'Afternoon tea checked in (click to add note or edit)',
                              '今日已完成下午茶打卡（点击补充备注或调整）',
                              '本日のティーブレイク記録済（クリックでメモ追加・編集）'
                            )
                          : t(
                              'One-tap afternoon tea check-in (+5 XP)',
                              '一键下午茶打卡 (+5 XP)',
                              'ワンタップでティーブレイク記録 (+5 XP)'
                            ),
                      };
                    })(),
                  ]
                ).map((item) => (
                  <div key={item.key} className={`vital-row${item.stat.hit ? ' is-hit' : ''}`}>
                    <button type="button" className="vital-main" onClick={() => onQuickPreset(item.key)}>
                      <div className="vital-main-top">
                        <span className={`vital-label${item.stat.hit ? ' is-hit' : ''}`}>
                          {item.icon} {item.label}
                        </span>
                        <span className="vital-val">
                          {item.stat.value != null ? item.fmt(item.stat.value) : '—'}
                          <span className="vital-meta">
                            {' '}
                            / {item.tgt} ·{' '}
                            {t(`7d ${item.stat.hits_7d} hit`, `7天${item.stat.hits_7d}次`, `7日${item.stat.hits_7d}回`)}
                          </span>
                        </span>
                      </div>
                      <div className="bar-track" style={{ height: 4, marginTop: 6 }}>
                        <div
                          className="bar-fill"
                          style={{
                            width: `${item.stat.pct}%`,
                            background: item.stat.hit ? 'var(--good)' : 'var(--primary)',
                          }}
                        />
                      </div>
                    </button>
                    {item.bumpLabel && (item.key === 'water' || item.key === 'stand' || item.key === 'tea') && (
                      <button
                        type="button"
                        className={`vital-bump-btn${item.key === 'tea' && item.stat.hit ? ' is-done' : ''}`}
                        title={item.bumpTitle || undefined}
                        aria-label={item.bumpTitle || undefined}
                        disabled={busyVital !== null}
                        onClick={() => {
                          if (item.key === 'tea' && item.stat.hit) {
                            onQuickPreset('tea');
                          } else {
                            handleQuickVitalBump(item.key);
                          }
                        }}
                      >
                        {busyVital === item.key ? '...' : item.bumpLabel}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {vitalErr && (
                <div className="vital-err" role="alert">
                  {vitalErr}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Quick Actions Card */}
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('QUICK ACTIONS · INSTANT XP', 'QUICK ACTIONS · 一键涨条', 'QUICK ACTIONS · クイック記録')}
            </h3>
            <span className="card-sub">{t('Real-time sync', '写入即实时推送', '即時同期')}</span>
          </div>
          <div className="quick-grid">
            <button className="quick-btn" onClick={() => onQuickPreset('workout')}>
              <Dumbbell size={16} /> {t('+ Workout', '+ 运动', '+ 運動')}
            </button>
            <button className="quick-btn" onClick={() => onQuickPreset('sleep')}>
              <Moon size={16} /> {t('+ Sleep', '+ 睡眠', '+ 睡眠')}
            </button>
            <button className="quick-btn" onClick={() => onQuickPreset('body_measure')}>
              <Scale size={16} /> {t('+ Weight', '+ 体重', '+ 体重')}
            </button>
            <button className="quick-btn" onClick={() => onQuickPreset('cooldown_saved')}>
              <ShieldAlert size={16} /> {t('+ 24h Brake', '+ 24h刹车', '+ 24h冷却')}
            </button>
            <button className="quick-btn" onClick={() => onQuickPreset('freeroam_exp')}>
              <Sparkles size={16} /> {t('+ Leisure', '+ 纯体验', '+ 純粋体験')}
            </button>
            <button className="quick-btn" onClick={() => onQuickPreset('comms_impromptu')}>
              <Mic size={16} /> {t('+ Comms Rep', '+ 汇报稳', '+ 発表実践')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onQuickPreset('bonds_moment')}>
              <Heart size={13} /> {t('+ Bonds', '+ 关系互动', '+ つながり')}
            </button>
            <button className="btn btn-sm btn-accent" style={{ flex: 1 }} onClick={onOpenVivoImport}>
              <Watch size={13} /> {t('Import Wearable', '导入 vivo GT2', 'ウェアラブル取込')}
            </button>
          </div>
        </section>
      </div>

      {/* ================================================= RIGHT COLUMN */}
      <div className="stack">
        {/* Six-Axis Attributes */}
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('SIX-AXIS ATTRIBUTES', 'SIX-AXIS ATTRIBUTES · 六维角色属性', 'SIX-AXIS ATTRIBUTES · 6軸ステータス')}
            </h3>
            <span className="card-sub">
              {t(
                'Click any bar for transparent formula & raw evidence',
                '点击任一属性查看透明公式与原始证据',
                '各バーをクリックして計算式と根拠ログを確認'
              )}
            </span>
          </div>
          <div className="stack" style={{ gap: 9 }}>
            {attributes.map((attr) => (
              <StatBar key={attr.id} attr={attr} onSelect={onSelectAttr} />
            ))}
          </div>
        </section>

        {/* Middle 2-Column Pulse: Missions + Finance */}
        <div className="grid-2">
          {/* Active Missions Pulse */}
          <section className="hud-card">
            <div className="card-head">
              <h3 className="card-title">
                {t('ACTIVE MISSIONS', 'ACTIVE MISSIONS · 主线推进', 'ACTIVE MISSIONS · 進行中の任務')}
              </h3>
              <button className="btn btn-sm" onClick={() => onGoTab('missions')}>
                {t('All', '全部', 'すべて')} <ArrowUpRight size={12} />
              </button>
            </div>
            <div className="stack" style={{ gap: 10 }}>
              {activeMissions.map((m) => (
                <div
                  key={m.id}
                  onClick={() => onGoTab('missions')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius)',
                    background: 'var(--bg-subtle)',
                    border: `1px solid ${m.is_urgent || m.is_overdue ? 'var(--danger)' : 'var(--border)'}`,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 13 }}>{localizeText(m.title, lang)}</span>
                    {m.days_left !== null && (
                      <span className={`pill ${m.is_overdue || m.is_urgent ? 'pill-danger' : 'pill-gold'}`}>
                        <Clock size={10} />
                        {m.days_left < 0
                          ? t(`${-m.days_left}d overdue`, `逾期 ${-m.days_left}天`, `${-m.days_left}日超過`)
                          : m.days_left === 0
                          ? t('Due today', '今日DDL', '今日締切')
                          : t(`${m.days_left}d left`, `剩 ${m.days_left}天`, `残 ${m.days_left}日`)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 7 }}>
                    <div className="bar-track" style={{ flex: 1, height: 6 }}>
                      <div
                        className="bar-fill"
                        style={{
                          width: `${m.progress_pct}%`,
                          background: m.is_urgent ? 'var(--danger)' : 'var(--primary)',
                        }}
                      />
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
                      {m.done_steps}/{m.total_steps}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Finance Pulse */}
          <section className="hud-card">
            <div className="card-head">
              <h3 className="card-title">
                {t('FINANCE PULSE', 'FINANCE PULSE · 财务护城河', 'FINANCE PULSE · 資産防衛')}
              </h3>
              <button className="btn btn-sm" onClick={() => onGoTab('finance')}>
                {t('Console', '控制台', '詳細')} <ArrowUpRight size={12} />
              </button>
            </div>

            <Cashflow finance={finance} privacy={privacy} />
            <div className="grid-2-tight" style={{ marginBottom: 12 }}>
              <div style={{ padding: 10, borderRadius: 'var(--radius)', background: 'var(--bg-subtle)', minWidth: 0 }}>
                <div className="kpi-label">{estimate ? t('Cash runway · est.', '现金缓冲 · 估算', '手元資金 · 概算') : t('Freedom Runway', '自由缓冲月数', '生活防衛期間')}</div>
                <div className="kpi-val" style={{ color: estimate ? 'var(--gold)' : 'var(--good)', fontSize: 22 }}>
                  {privacy && estimate ? '••' : finance.runway.months.toFixed(estimate ? 2 : 1)}{' '}
                  <span style={{ fontSize: 12 }}>{t('mo', '月', 'ヶ月')}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {t(
                    `Base ¥${finance.runway.monthly_essential_expense_cny.toLocaleString()}/mo`,
                    `基准 ¥${finance.runway.monthly_essential_expense_cny.toLocaleString()}/月`,
                    `基準 ¥${finance.runway.monthly_essential_expense_cny.toLocaleString()}/月`
                  )}
                  {!finance.runway.calibrated && t(' (est)', ' (估)', ' (推定)')}
                </div>
              </div>

              <div style={{ padding: 10, borderRadius: 'var(--radius)', background: 'var(--bg-subtle)', minWidth: 0 }}>
                <div className="kpi-label">
                  {t(
                    `Net Worth (${finance.latest_date || 'N/A'})`,
                    `总资产 (${finance.latest_date || '待录入'})`,
                    `総資産 (${finance.latest_date || '未記録'})`
                  )}
                </div>
                <div className="kpi-val" style={{ color: 'var(--primary)', fontSize: 20 }}>
                  {privacy ? finance.tier || 'MASKED' : fmtShortMoneyLang(finance.total_assets, false, lang)}
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {finance.connected
                    ? t('Dual-repo synced', '双仓直连 personal-finance', '2リポ同期済み')
                    : t('Finance repo not linked', '未检测到财务仓', '資産リポ未接続')}
                </div>
              </div>
            </div>

            {/* Game Budget Blood Bar */}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
              }}
            >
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
                <span style={{ fontSize: 12, fontWeight: 700 }}>
                  {t(
                    `Monthly Leisure Cap (${gb.month})`,
                    `本月游戏充值硬顶 (${gb.month})`,
                    `今月の娯楽上限 (${gb.month})`
                  )}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: gbColor, fontWeight: 800 }}>
                  {gb.spent_cny == null ? t('Unverified', '待核对', '未確認') : fmtMoney(gb.spent_cny, privacy)} / {fmtMoney(gb.cap_cny, privacy)}
                </span>
              </div>
              <div hidden={gb.used_pct == null} className="bar-track" style={{ height: 10 }}>
                <div className="bar-fill" style={{ width: `${Math.min(100, gb.used_pct ?? 0)}%`, background: gbColor }} />
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '3px 8px',
                  fontSize: 11,
                  color: 'var(--ink-muted)',
                  marginTop: 6,
                }}
              >
                <span>
                  <BudgetNote finance={finance} privacy={privacy} />
                </span>
                <span>
                  {t(
                    `24h brake saved ${fmtMoney(gb.cooldown_saved_total_cny, privacy)}`,
                    `24h 冷静已省 ${fmtMoney(gb.cooldown_saved_total_cny, privacy)}`,
                    `24h冷却で節約 ${fmtMoney(gb.cooldown_saved_total_cny, privacy)}`
                  )}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onQuickPreset('game_topup')}>
                {t('Log Leisure Spend', '记一笔游戏充值', '娯楽支出を記録')}
              </button>
              <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => onQuickPreset('finance_dca')}>
                {t('+ Log Index DCA', '+ 记录一次定投', '+ 積立投資を記録')}
              </button>
            </div>
          </section>
        </div>

        {/* Live Feed */}
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('LIVE FEED · RECENT EVIDENCE', 'LIVE FEED · 最近升级与动态证据流', 'LIVE FEED · 最新の行動ログ')}
            </h3>
            <span className="card-sub">
              {t(
                `${profile.total_journals} journals · ${profile.total_events} events · ${profile.total_words.toLocaleString()} words`,
                `累计 ${profile.total_journals} 篇日记 · ${profile.total_events} 条实时事件 · ${profile.total_words.toLocaleString()} 字`,
                `日記 ${profile.total_journals} 件 · イベント ${profile.total_events} 件 · 計 ${profile.total_words.toLocaleString()} 文字`
              )}
            </span>
          </div>
          <div className="stack" style={{ gap: 7 }}>
            {live_feed.slice(0, 8).map((item) => {
              const isMd = item.evidence && item.evidence.endsWith('.md');
              return (
                <div
                  key={item.id}
                  onClick={() => isMd && onOpenDoc(item.evidence)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 11px',
                    borderRadius: 'var(--radius)',
                    background: 'var(--bg-subtle)',
                    cursor: isMd ? 'pointer' : 'default',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <CheckCircle2 size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {localizeText(item.title, lang)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {item.date} · {item.source} {item.meta ? `· ${localizeText(item.meta, lang)}` : ''}
                      </div>
                    </div>
                  </div>
                  {item.xp > 0 && <span className="pill pill-good">+{item.xp} XP</span>}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
