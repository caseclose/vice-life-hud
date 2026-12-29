import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import { QuickPresetId } from '../components/QuickLogModal';
import { localizeAttrFormulas, localizeAttrLabel, useLang } from '../i18n';
import { HudState } from '../types';

interface Props {
  state: HudState;
  onUpdated: (state: HudState) => void;
  onOpenDoc: (path: string) => void;
  onQuickPreset: (preset: QuickPresetId) => void;
}

export const StatsTab: React.FC<Props> = ({ state, onUpdated, onOpenDoc, onQuickPreset }) => {
  const { lang, t } = useLang();
  const { stats_series, attributes, baselines } = state;
  const [sleepTarget, setSleepTarget] = useState(String(baselines.sleep_target_hours));
  const [wkTarget, setWkTarget] = useState(String(baselines.weekly_workout_target));
  const [waterTarget, setWaterTarget] = useState(String(baselines.daily_water_target_ml ?? 2500));
  const [standTarget, setStandTarget] = useState(String(baselines.daily_stand_hours_target ?? 10));
  const [stepsTarget, setStepsTarget] = useState(String(baselines.daily_steps_target ?? 9000));
  const [gameCap, setGameCap] = useState(String(baselines.game_monthly_cap_cny));
  const [weightBase, setWeightBase] = useState(
    baselines.weight_baseline_kg != null ? String(baselines.weight_baseline_kg) : ''
  );
  const [weightGoal, setWeightGoal] = useState(
    baselines.weight_target_kg != null ? String(baselines.weight_target_kg) : ''
  );
  const [saving, setSaving] = useState(false);

  const waterSeries = stats_series.water_series ?? [];
  const standSeries = stats_series.stand_series ?? [];
  const stepsSeries = stats_series.steps_series ?? [];
  const curWaterTarget = baselines.daily_water_target_ml ?? 2500;
  const curStandTarget = baselines.daily_stand_hours_target ?? 10;
  const curStepsTarget = baselines.daily_steps_target ?? 9000;

  const saveBaselines = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patchBaselines({
        sleep_target_hours: parseFloat(sleepTarget) || 7.0,
        weekly_workout_target: parseInt(wkTarget, 10) || 3,
        daily_water_target_ml: parseInt(waterTarget, 10) || 2500,
        daily_stand_hours_target: parseInt(standTarget, 10) || 10,
        daily_steps_target: parseInt(stepsTarget, 10) || 9000,
        game_monthly_cap_cny: parseFloat(gameCap) || 1000,
        weight_baseline_kg: weightBase ? parseFloat(weightBase) : null,
        weight_target_kg: weightGoal ? parseFloat(weightGoal) : null,
      });
      onUpdated(res.state);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      {/* Row 1: Radar + Stacked Daily XP */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('SIX-AXIS RADAR', 'SIX-AXIS RADAR · 能力雷达', 'SIX-AXIS RADAR · 6軸レーダー')}
            </h3>
            <span className="card-sub">
              {t('Overall level & progress', '综合等级与当前进度', '総合レベルと進捗')}
            </span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <RadarChart
                data={stats_series.radar.map((r) => ({
                  ...r,
                  dim: localizeAttrLabel(r.code, r.dim, lang),
                }))}
              >
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis dataKey="dim" tick={{ fill: 'var(--ink-dim)', fontSize: 12 }} />
                <Radar
                  name={t('Score', '能力值', 'スコア')}
                  dataKey="score"
                  stroke="var(--primary)"
                  fill="var(--primary)"
                  fillOpacity={0.28}
                  strokeWidth={2}
                  animationDuration={360}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--bg-elev)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    color: 'var(--ink)',
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('DAILY XP · LAST 30 DAYS', 'DAILY XP · 近 30 天六维经验流', 'DAILY XP · 直近30日の獲得経験値')}
            </h3>
            <span className="card-sub">
              {t('Every real action counts live', '每个真实行动即时上榜', 'すべての行動が即座に反映')}
            </span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <BarChart data={stats_series.daily_xp_30d}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} interval={4} />
                <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: 'var(--bg-elev)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    color: 'var(--ink)',
                  }}
                />
                <Bar dataKey="physique" name={t('Physique', '体格', '体力')} stackId="a" fill="#2ef2a4" />
                <Bar dataKey="craft" name={t('Craft', '硬实力', '実力')} stackId="a" fill="#00d8ff" />
                <Bar dataKey="comms" name={t('Comms', '表达', '表現')} stackId="a" fill="#a78bfa" />
                <Bar dataKey="discipline" name={t('Discipline', '纪律', '規律')} stackId="a" fill="#ff2e93" />
                <Bar dataKey="bonds" name={t('Bonds', '关系', '関係')} stackId="a" fill="#ffb84d" />
                <Bar dataKey="runway" name={t('Runway', '护城河', '防衛')} stackId="a" fill="#ff7a45" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 2: Sleep + Workout + Body Weight */}
      <div className="grid-3">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">{t('SLEEP TREND', 'SLEEP · 睡眠趋势', 'SLEEP · 睡眠推移')}</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('sleep')}>
              {t('+ Sleep', '+ 记睡眠', '+ 睡眠')}
            </button>
          </div>
          {stats_series.sleep_series.length === 0 ? (
            <div className="muted-gap">
              {t(
                `No sleep entries yet. Click "+ Sleep" or import wearable data to track against your ${baselines.sleep_target_hours}h baseline.`,
                `还没有睡眠记录。点右上角「+ 记睡眠」或通过穿戴设备导入，这里会自动画出相对 ${baselines.sleep_target_hours}h 硬约束线的曲线。`,
                `睡眠ログがまだありません。「+ 睡眠」またはウェアラブル取込で ${baselines.sleep_target_hours}h 目標線に対する推移を描画します。`
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <LineChart data={stats_series.sleep_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} />
                  <YAxis domain={[4, 10]} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                  <ReferenceLine y={baselines.sleep_target_hours} stroke="var(--gold)" strokeDasharray="4 4" />
                  <Line
                    type="monotone"
                    dataKey="hours"
                    name={t('Sleep (h)', '睡眠(h)', '睡眠(時間)')}
                    stroke="var(--good)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('WORKOUT · 30D MINUTES', 'WORKOUT · 近 30 天运动分钟', 'WORKOUT · 30日運動時間')}
            </h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('workout')}>
              {t('+ Workout', '+ 记运动', '+ 運動')}
            </button>
          </div>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={stats_series.workout_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} interval={5} />
                <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                <Bar
                  dataKey="minutes"
                  name={t('Duration (min)', '时长(分)', '運動時間(分)')}
                  fill="var(--primary)"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">{t('BODY · WEIGHT TREND', 'BODY · 体重趋势', 'BODY · 体重推移')}</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('body_measure')}>
              {t('+ Measure', '+ 测基线', '+ 測定')}
            </button>
          </div>
          {stats_series.weight_series.length === 0 ? (
            <div className="muted-gap">
              {t(
                'No weight baseline yet (never fabricated). Log your first morning weigh-in to track steady trends.',
                '尚未建立体重基线（不编造初始数字）。记录第一次空腹体重后，会自动建立基线并追踪体态趋势。',
                '体重ベースラインが未記録です（架空の初期値は作りません）。初回測定後に推移グラフが自動生成されます。'
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <LineChart data={stats_series.weight_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} />
                  <YAxis domain={['auto', 'auto']} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                  {baselines.weight_target_kg && (
                    <ReferenceLine y={baselines.weight_target_kg} stroke="var(--accent)" strokeDasharray="4 4" />
                  )}
                  <Line
                    type="monotone"
                    dataKey="kg"
                    name={t('Weight (kg)', '体重(kg)', '体重(kg)')}
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Daily Vitals (Water + Stand + Steps) */}
      <div className="grid-3">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">{t('WATER · DAILY', 'WATER · 每日喝水', 'WATER · 毎日の水分')}</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('water')}>
              {t('+ Water', '+ 记喝水', '+ 水分')}
            </button>
          </div>
          {waterSeries.length === 0 ? (
            <div className="muted-gap">
              {t(
                `No hydration logs yet. Target ${curWaterTarget} ml/day — missing days never penalize you.`,
                `还没有喝水记录。点右上角「+ 记喝水」或对话告诉 AI，按天汇总更新（目标 ${curWaterTarget} ml，缺记录不扣分）。`,
                `水分記録がまだありません。目標 ${curWaterTarget} ml/日（未記録の日でも減点なし）。`
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <BarChart data={waterSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} />
                  <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                  <ReferenceLine y={curWaterTarget} stroke="var(--gold)" strokeDasharray="4 4" />
                  <Bar dataKey="ml" name={t('Water (ml)', '饮水(ml)', '水分(ml)')} fill="#00d8ff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">{t('STAND · DAILY', 'STAND · 每日起立', 'STAND · 毎日のスタンド')}</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('stand')}>
              {t('+ Stand', '+ 记起立', '+ スタンド')}
            </button>
          </div>
          {standSeries.length === 0 ? (
            <div className="muted-gap">
              {t(
                `No stand break logs yet. Sync from wearable or tap "+1x" on Status tab (target ${curStandTarget}/day).`,
                `还没有起立记录。可从穿戴设备同步，或点首页「+1次」打断久坐（目标 ${curStandTarget} 次/天）。`,
                `スタンド記録がまだありません。ホームの「+1回」やウェアラブル同期で記録できます（目標 ${curStandTarget} 回/日）。`
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <BarChart data={standSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} />
                  <YAxis domain={[0, 16]} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                  <ReferenceLine y={curStandTarget} stroke="var(--gold)" strokeDasharray="4 4" />
                  <Bar dataKey="hours" name={t('Stands', '起立(次)', 'スタンド(回)')} fill="#a78bfa" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">{t('STEPS · DAILY', 'STEPS · 每日步数', 'STEPS · 毎日の歩数')}</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('steps')}>
              {t('+ Steps', '+ 记步数', '+ 歩数')}
            </button>
          </div>
          {stepsSeries.length === 0 ? (
            <div className="muted-gap">
              {t(
                `No step logs yet. Import from wearable export or log directly (target ${curStepsTarget.toLocaleString()}/day).`,
                `还没有步数记录。支持穿戴设备导出包或直接录入（目标 ${curStepsTarget.toLocaleString()} 步/天）。`,
                `歩数記録がまだありません。ウェアラブル取込や手動入力に対応（目標 ${curStepsTarget.toLocaleString()} 歩/日）。`
              )}
            </div>
          ) : (
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer>
                <BarChart data={stepsSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} />
                  <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                  <ReferenceLine y={curStepsTarget} stroke="var(--gold)" strokeDasharray="4 4" />
                  <Bar dataKey="steps" name={t('Steps', '步数(步)', '歩数')} fill="var(--good)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Activity Heatmap */}
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">
            {t(
              'ACTIVITY HEATMAP · 6-MONTH JOURNALS & EVENTS',
              'ACTIVITY HEATMAP · 近半年写作与事件热力图',
              'ACTIVITY HEATMAP · 直近半年の記録ヒートマップ'
            )}
          </h3>
          <span className="card-sub">
            {t(
              'Click any journal cell to read full text · zero streak penalties',
              '点击有日记的格子直接阅读全文（无断签归零惩罚）',
              '日記のあるマスをクリックして全文表示（連続途切れのペナルティなし）'
            )}
          </span>
        </div>
        <div className="heatmap-wrap">
          {stats_series.heatmap.map((cell) => (
            <div
              key={cell.date}
              className={`heat-cell ${cell.level > 0 ? `lv${cell.level}` : ''}`}
              title={t(
                `${cell.date} · Journal ${cell.words} words · ${cell.events} events`,
                `${cell.date} · 日记 ${cell.words} 字 · 事件 ${cell.events} 条`,
                `${cell.date} · 日記 ${cell.words} 文字 · イベント ${cell.events} 件`
              )}
              onClick={() => cell.journal_path && onOpenDoc(cell.journal_path)}
            />
          ))}
        </div>
      </section>

      {/* Baselines Calibration & Formula Inspector */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('BASELINES · TARGET CALIBRATION', 'BASELINES · 角色基线校准', 'BASELINES · 目標ベースライン設定')}
            </h3>
            <span className="card-sub">
              {t('Writes live to metrics/config.json', '实时写入 metrics/config.json', 'metrics/config.json に即時保存')}
            </span>
          </div>
          <form onSubmit={saveBaselines} className="stack" style={{ gap: 10 }}>
            <div className="form-grid">
              <div>
                <label className="field-label">{t('Sleep Target (hours)', '睡眠达标线 (小时)', '睡眠目標 (時間)')}</label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={sleepTarget}
                  onChange={(e) => setSleepTarget(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">{t('Weekly Workouts Target', '每周目标运动次数', '週間運動目標 (回)')}</label>
                <input className="input" type="number" value={wkTarget} onChange={(e) => setWkTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">{t('Daily Water Target (ml)', '每日喝水目标 (ml)', '毎日の水分目標 (ml)')}</label>
                <input
                  className="input"
                  type="number"
                  step="100"
                  value={waterTarget}
                  onChange={(e) => setWaterTarget(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">{t('Daily Stand Target (x)', '每日起立目标 (次)', '毎日のスタンド目標 (回)')}</label>
                <input className="input" type="number" value={standTarget} onChange={(e) => setStandTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">{t('Daily Steps Target', '每日步数目标 (步)', '毎日の歩数目標 (歩)')}</label>
                <input
                  className="input"
                  type="number"
                  step="500"
                  value={stepsTarget}
                  onChange={(e) => setStepsTarget(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">
                  {t('Monthly Leisure Hard Cap (¥)', '游戏充值月度硬顶 (元)', '月間娯楽上限 (元)')}
                </label>
                <input className="input" type="number" value={gameCap} onChange={(e) => setGameCap(e.target.value)} />
              </div>
              <div>
                <label className="field-label">
                  {t('Weight Baseline (kg, optional)', '体重基线 (kg，可留空)', '体重ベースライン (kg・任意)')}
                </label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={weightBase}
                  onChange={(e) => setWeightBase(e.target.value)}
                  placeholder={t('Not set', '未测量', '未設定')}
                />
              </div>
              <div>
                <label className="field-label">
                  {t('Target Weight (kg, optional)', '阶段目标体重 (kg，可留空)', '目標体重 (kg・任意)')}
                </label>
                <input
                  className="input"
                  type="number"
                  step="0.1"
                  value={weightGoal}
                  onChange={(e) => setWeightGoal(e.target.value)}
                  placeholder={t('Optional', '选填', '任意')}
                />
              </div>
            </div>
            <div>
              <button className="btn btn-primary btn-sm" type="submit" disabled={saving}>
                {saving
                  ? t('Saving...', '保存中...', '保存中...')
                  : t('Save Baselines', '保存基线设置', 'ベースラインを保存')}
              </button>
            </div>
          </form>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">
              {t('FORMULA CODEX · TRANSPARENT XP', 'FORMULA CODEX · 全部透明算式', 'FORMULA CODEX · 計算式一覧')}
            </h3>
            <span className="card-sub">
              {t('Level curve: 100 + 25×(Lv-1)', '升级曲线: 100 + 25×(Lv-1)', '必要XP: 100 + 25×(Lv-1)')}
            </span>
          </div>
          <div className="stack" style={{ gap: 8, maxHeight: 280, overflowY: 'auto' }}>
            {attributes.map((a) => (
              <div key={a.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius)', background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--primary)' }}>
                  {a.code} · {localizeAttrLabel(a.id, a.zh, lang)} (Lv.{a.level} · {a.total_xp} XP)
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-dim)', marginTop: 3 }}>
                  {localizeAttrFormulas(a.id, a.formula_lines, lang).join(' ｜ ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
