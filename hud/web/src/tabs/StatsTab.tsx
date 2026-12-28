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
import { HudState } from '../types';

interface Props {
  state: HudState;
  onUpdated: (state: HudState) => void;
  onOpenDoc: (path: string) => void;
  onQuickPreset: (preset: QuickPresetId) => void;
}

export const StatsTab: React.FC<Props> = ({ state, onUpdated, onOpenDoc, onQuickPreset }) => {
  const { stats_series, attributes, baselines } = state;
  const [sleepTarget, setSleepTarget] = useState(String(baselines.sleep_target_hours));
  const [wkTarget, setWkTarget] = useState(String(baselines.weekly_workout_target));
  const [waterTarget, setWaterTarget] = useState(String(baselines.daily_water_target_ml ?? 2500));
  const [standTarget, setStandTarget] = useState(String(baselines.daily_stand_hours_target ?? 10));
  const [stepsTarget, setStepsTarget] = useState(String(baselines.daily_steps_target ?? 9000));
  const [gameCap, setGameCap] = useState(String(baselines.game_monthly_cap_cny));
  const [weightBase, setWeightBase] = useState(baselines.weight_baseline_kg != null ? String(baselines.weight_baseline_kg) : '');
  const [weightGoal, setWeightGoal] = useState(baselines.weight_target_kg != null ? String(baselines.weight_target_kg) : '');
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
            <h3 className="card-title">SIX-AXIS RADAR · 能力雷达</h3>
            <span className="card-sub">综合等级与当前进度</span>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <RadarChart data={stats_series.radar}>
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis dataKey="dim" tick={{ fill: 'var(--ink-dim)', fontSize: 12 }} />
                <Radar
                  name="能力值"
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
            <h3 className="card-title">DAILY XP · 近 30 天六维经验流</h3>
            <span className="card-sub">每个真实行动即时上榜</span>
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
                <Bar dataKey="physique" name="体格" stackId="a" fill="#2ef2a4" />
                <Bar dataKey="craft" name="硬实力" stackId="a" fill="#00d8ff" />
                <Bar dataKey="comms" name="表达" stackId="a" fill="#a78bfa" />
                <Bar dataKey="discipline" name="纪律" stackId="a" fill="#ff2e93" />
                <Bar dataKey="bonds" name="关系" stackId="a" fill="#ffb84d" />
                <Bar dataKey="runway" name="护城河" stackId="a" fill="#ff7a45" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 2: Sleep + Workout + Body Weight */}
      <div className="grid-3">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">SLEEP · 睡眠趋势</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('sleep')}>
              + 记睡眠
            </button>
          </div>
          {stats_series.sleep_series.length === 0 ? (
            <div className="muted-gap">
              还没有睡眠记录。点右上角「+ 记睡眠」或通过 vivo Watch GT2 截图/导出包导入，这里会自动画出相对 {baselines.sleep_target_hours}h 硬约束线的曲线。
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
                  <Line type="monotone" dataKey="hours" name="睡眠(h)" stroke="var(--good)" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">WORKOUT · 近 30 天运动分钟</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('workout')}>
              + 记运动
            </button>
          </div>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={stats_series.workout_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 10 }} interval={5} />
                <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--bg-elev)', border: '1px solid var(--border)' }} />
                <Bar dataKey="minutes" name="时长(分)" fill="var(--primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">BODY · 体重趋势</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('body_measure')}>
              + 测基线
            </button>
          </div>
          {stats_series.weight_series.length === 0 ? (
            <div className="muted-gap">
              尚未建立体重基线（不编造初始数字）。记录第一次空腹体重后，会自动建立基线并追踪清瘦体态趋势。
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
                  <Line type="monotone" dataKey="kg" name="体重(kg)" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3 }} />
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
            <h3 className="card-title">WATER · 每日喝水</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('water')}>
              + 记喝水
            </button>
          </div>
          {waterSeries.length === 0 ? (
            <div className="muted-gap">
              还没有喝水记录。点右上角「+ 记喝水」或对话告诉 AI，按天汇总更新（目标 {curWaterTarget} ml，缺记录不扣分）。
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
                  <Bar dataKey="ml" name="饮水(ml)" fill="#00d8ff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">STAND · 每日起立</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('stand')}>
              + 记起立
            </button>
          </div>
          {standSeries.length === 0 ? (
            <div className="muted-gap">
              还没有起立记录。可从 vivo Watch GT2 截图或导出包同步，或点首页「+1次」打断久坐（目标 {curStandTarget} 次/天）。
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
                  <Bar dataKey="hours" name="起立(次)" fill="#a78bfa" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">STEPS · 每日步数</h3>
            <button className="btn btn-sm" onClick={() => onQuickPreset('steps')}>
              + 记步数
            </button>
          </div>
          {stepsSeries.length === 0 ? (
            <div className="muted-gap">
              还没有步数记录。支持 vivo Watch GT2 官方导出包或每日首页截图导入（目标 {curStepsTarget.toLocaleString()} 步/天）。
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
                  <Bar dataKey="steps" name="步数(步)" fill="var(--good)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Activity Heatmap */}
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">ACTIVITY HEATMAP · 近半年写作与事件热力图</h3>
          <span className="card-sub">点击有日记的格子直接阅读全文（无断签归零惩罚）</span>
        </div>
        <div className="heatmap-wrap">
          {stats_series.heatmap.map((cell) => (
            <div
              key={cell.date}
              className={`heat-cell ${cell.level > 0 ? `lv${cell.level}` : ''}`}
              title={`${cell.date} · 日记 ${cell.words} 字 · 事件 ${cell.events} 条`}
              onClick={() => cell.journal_path && onOpenDoc(cell.journal_path)}
            />
          ))}
        </div>
      </section>

      {/* Baselines Calibration & Formula Inspector */}
      <div className="grid-2">
        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">BASELINES · 角色基线校准</h3>
            <span className="card-sub">实时写入 metrics/config.json</span>
          </div>
          <form onSubmit={saveBaselines} className="stack" style={{ gap: 10 }}>
            <div className="form-grid">
              <div>
                <label className="field-label">睡眠达标线 (小时)</label>
                <input className="input" type="number" step="0.1" value={sleepTarget} onChange={(e) => setSleepTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">每周目标运动次数</label>
                <input className="input" type="number" value={wkTarget} onChange={(e) => setWkTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">每日喝水目标 (ml)</label>
                <input className="input" type="number" step="100" value={waterTarget} onChange={(e) => setWaterTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">每日起立目标 (次)</label>
                <input className="input" type="number" value={standTarget} onChange={(e) => setStandTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">每日步数目标 (步)</label>
                <input className="input" type="number" step="500" value={stepsTarget} onChange={(e) => setStepsTarget(e.target.value)} />
              </div>
              <div>
                <label className="field-label">游戏充值月度硬顶 (元)</label>
                <input className="input" type="number" value={gameCap} onChange={(e) => setGameCap(e.target.value)} />
              </div>
              <div>
                <label className="field-label">体重基线 (kg，可留空)</label>
                <input className="input" type="number" step="0.1" value={weightBase} onChange={(e) => setWeightBase(e.target.value)} placeholder="未测量" />
              </div>
              <div>
                <label className="field-label">阶段目标体重 (kg，可留空)</label>
                <input className="input" type="number" step="0.1" value={weightGoal} onChange={(e) => setWeightGoal(e.target.value)} placeholder="选填" />
              </div>
            </div>
            <div>
              <button className="btn btn-primary btn-sm" type="submit" disabled={saving}>
                {saving ? '保存中...' : '保存基线设置'}
              </button>
            </div>
          </form>
        </section>

        <section className="hud-card">
          <div className="card-head">
            <h3 className="card-title">FORMULA CODEX · 全部透明算式</h3>
            <span className="card-sub">升级曲线: 100 + 25×(Lv-1)</span>
          </div>
          <div className="stack" style={{ gap: 8, maxHeight: 280, overflowY: 'auto' }}>
            {attributes.map((a) => (
              <div key={a.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius)', background: 'var(--bg-subtle)' }}>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--primary)' }}>
                  {a.code} · {a.zh} (Lv.{a.level} · {a.total_xp} XP)
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-dim)', marginTop: 3 }}>{a.formula_lines.join(' ｜ ')}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
