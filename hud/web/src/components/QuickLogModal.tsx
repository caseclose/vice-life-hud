import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api';
import { DailyHabits, HudState } from '../types';

export type QuickPresetId =
  | 'workout'
  | 'sleep'
  | 'water'
  | 'stand'
  | 'steps'
  | 'tea'
  | 'body_measure'
  | 'cooldown_saved'
  | 'freeroam_exp'
  | 'rest_recovery'
  | 'comms_impromptu'
  | 'bonds_moment'
  | 'finance_dca'
  | 'game_topup'
  | 'overload_signal';

const PRESETS: Array<{
  id: QuickPresetId;
  label: string;
  dim: string;
  xpHint: string;
  valLabel?: string;
  unit?: string;
  defaultVal?: string;
  placeholder: string;
}> = [
  { id: 'workout', label: '运动实战', dim: 'physique', xpHint: '+15~25 XP', valLabel: '时长 (分钟)', unit: 'min', defaultVal: '35', placeholder: '例如：健身房爬坡 / 慢跑 / 力量训练' },
  { id: 'sleep', label: '睡眠记录', dim: 'physique', xpHint: '≥7h +8 XP', valLabel: '睡眠时长 (小时)', unit: 'h', defaultVal: '7.5', placeholder: '例如：昨晚 00:30 睡到 08:00，起床状态不错' },
  { id: 'water', label: '今日喝水', dim: 'physique', xpHint: '达标 +5 XP', valLabel: '今日累计 (ml)', unit: 'ml', defaultVal: '2500', placeholder: '留空自动生成，例如：喝完 5 大杯水（按日汇总更新）' },
  { id: 'stand', label: '今日起立', dim: 'physique', xpHint: '达标 +5 XP', valLabel: '今日起立次数 (次)', unit: '次', defaultVal: '10', placeholder: '留空自动生成，例如：每小时起身接水伸展（按次累计）' },
  { id: 'steps', label: '今日步数', dim: 'physique', xpHint: '达标 +5 XP', valLabel: '今日步数 (步)', unit: 'steps', defaultVal: '9000', placeholder: '留空自动生成，例如：vivo Watch GT2 今日总步数' },
  { id: 'tea', label: '下午茶打卡', dim: 'physique', xpHint: '打卡 +5 XP', valLabel: '今日打卡次数 (次)', unit: '次', defaultVal: '1', placeholder: '留空自动生成，例如：冰美式 / 乌龙茶 + 小点心（按日汇总更新）' },
  { id: 'body_measure', label: '体重 / 腰围', dim: 'physique', xpHint: '+5 XP', valLabel: '数值', unit: 'kg', defaultVal: '', placeholder: '例如：晨起空腹体重测量' },
  { id: 'cooldown_saved', label: '24h 冷静刹车', dim: 'discipline', xpHint: '+30 XP', valLabel: '省下金额 (元)', unit: 'cny', defaultVal: '328', placeholder: '例如：限定卡池/冲动消费忍住 24h 后不想买了' },
  { id: 'freeroam_exp', label: '纯体验 / 消星', dim: 'bonds', xpHint: '+15 XP · -1★', placeholder: '例如：逛植物园 / 和朋友吃顿好饭 / 纯放松打两局' },
  { id: 'rest_recovery', label: '彻底脱离回血', dim: 'physique', xpHint: '+15 XP · -1★', placeholder: '例如：请假半天/周末完全不看工作消息' },
  { id: 'comms_impromptu', label: '汇报 / 同步稳住', dim: 'comms', xpHint: '+25 XP', placeholder: '例如：组会被突然追问方案对比，停 2 秒用锚点讲清楚了' },
  { id: 'bonds_moment', label: '重要关系互动', dim: 'bonds', xpHint: '+20 XP', placeholder: '例如：和父母通电话 / 主动告诉对方今天过得很好' },
  { id: 'finance_dca', label: '宽基定投执行', dim: 'discipline', xpHint: '+25 XP', valLabel: '定投金额 (元，可选)', unit: 'cny', defaultVal: '', placeholder: '例如：按纪律定投纳指100 / 标普500' },
  { id: 'game_topup', label: '游戏充值记账', dim: 'discipline', xpHint: '扣月度血条', valLabel: '充值金额 (元)', unit: 'cny', defaultVal: '68', placeholder: '例如：游戏月卡 / 皮肤 / 买断制游戏（同步写财务仓）' },
  { id: 'overload_signal', label: '过载 / 晚归标记', dim: 'physique', xpHint: '+0.8★ 预警', placeholder: '例如：晚上 23:10 才离开工位，精力透支' },
];

export const QuickLogModal: React.FC<{
  open: boolean;
  initialPreset?: QuickPresetId;
  today: string;
  dailyHabits?: DailyHabits;
  baselines?: HudState['baselines'];
  onClose: () => void;
  onUpdated: (state: HudState) => void;
}> = ({ open, initialPreset = 'workout', today, dailyHabits, baselines, onClose, onUpdated }) => {
  const [preset, setPreset] = useState<QuickPresetId>(initialPreset);
  const [dateStr, setDateStr] = useState(today);
  const [val, setVal] = useState('35');
  const [bodyUnit, setBodyUnit] = useState<'kg' | 'cm'>('kg');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const defaultForPreset = (id: QuickPresetId): string => {
    if (id === 'water') {
      const curV = dailyHabits?.water.value;
      return curV != null ? String(curV) : String(baselines?.daily_water_target_ml ?? 2500);
    }
    if (id === 'stand') {
      const curV = dailyHabits?.stand.value;
      return curV != null ? String(curV) : String(baselines?.daily_stand_hours_target ?? 10);
    }
    if (id === 'steps') {
      const curV = dailyHabits?.steps.value;
      return curV != null ? String(curV) : String(baselines?.daily_steps_target ?? 9000);
    }
    if (id === 'tea') {
      const curV = dailyHabits?.tea?.value;
      return curV != null ? String(curV) : String(baselines?.daily_tea_target ?? 1);
    }
    const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
    return p.defaultVal ?? '';
  };

  React.useEffect(() => {
    if (open) {
      setPreset(initialPreset);
      setVal(defaultForPreset(initialPreset));
      setDateStr(today);
      setNote('');
      setErr('');
    }
  }, [open, initialPreset, today, dailyHabits, baselines]);

  if (!open) return null;
  const cur = PRESETS.find((x) => x.id === preset) || PRESETS[0];

  const handleSelect = (id: QuickPresetId) => {
    setPreset(id);
    setVal(defaultForPreset(id));
    setErr('');
  };

  const bumpVal = (delta: number) => {
    const base = parseFloat(val) || 0;
    setVal(String(Math.max(0, Math.round(base + delta))));
  };

  const isDailyHabit = preset === 'water' || preset === 'stand' || preset === 'steps' || preset === 'tea';
  const waterTarget = baselines?.daily_water_target_ml ?? 2500;
  const standTarget = baselines?.daily_stand_hours_target ?? 10;
  const stepsTarget = baselines?.daily_steps_target ?? 9000;
  const teaTarget = baselines?.daily_tea_target ?? 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (preset === 'game_topup') {
        const amt = parseFloat(val);
        if (!amt || amt <= 0) throw new Error('请输入大于 0 的充值金额');
        const res = await api.addFinanceExpense({
          date: dateStr,
          category: '游戏充值',
          item: note.trim() || '游戏充值',
          amount: amt,
          currency: 'CNY',
          fx: 1,
          note: 'HUD 快捷录入',
        });
        onUpdated(res.state);
      } else {
        const trimmed = val.trim();
        const numVal = trimmed !== '' ? Number(trimmed) : null;
        if (cur.valLabel && preset !== 'finance_dca' && (numVal === null || !Number.isFinite(numVal))) {
          throw new Error(`请填写有效的${cur.valLabel}`);
        }
        if (isDailyHabit && (numVal === null || numVal < 0 || !Number.isInteger(numVal))) {
          throw new Error(`${cur.valLabel || '数值'}必须是非负整数`);
        }
        const res = await api.postEvent({
          date: dateStr,
          dim: cur.dim,
          type: preset,
          value: numVal,
          unit: preset === 'body_measure' ? bodyUnit : cur.unit || '',
          note: isDailyHabit ? note.trim() : note.trim() || cur.label,
          source: 'hud_quick',
        });
        onUpdated(res.state);
      }
      onClose();
    } catch (ex: any) {
      setErr(ex.message || '提交失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3 className="card-title">QUICK ACTION · 秒记涨条</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${preset === p.id ? 'btn-primary' : ''}`}
              onClick={() => handleSelect(p.id)}
            >
              {p.label}
              <span style={{ opacity: 0.78, fontSize: 10.5 }}>({p.xpHint})</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="stack" style={{ gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">发生日期</label>
              <input className="input" type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} required />
            </div>
            {cur.valLabel && (
              <div>
                <label className="field-label">{cur.valLabel}</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    type="number"
                    step={isDailyHabit ? '1' : '0.1'}
                    min={isDailyHabit ? '0' : undefined}
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    placeholder="输入数字"
                  />
                  {preset === 'body_measure' && (
                    <select className="select" style={{ width: 82 }} value={bodyUnit} onChange={(e) => setBodyUnit(e.target.value as 'kg' | 'cm')}>
                      <option value="kg">kg</option>
                      <option value="cm">cm</option>
                    </select>
                  )}
                </div>
              </div>
            )}
          </div>

          {isDailyHabit && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              {preset === 'water' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(250)}>+250 ml</button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(500)}>+500 ml</button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(waterTarget))}>直接达标 ({waterTarget}ml)</button>
                </>
              )}
              {preset === 'stand' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1)}>+1 次</button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(2)}>+2 次</button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(standTarget))}>直接达标 ({standTarget}次)</button>
                </>
              )}
              {preset === 'steps' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1000)}>+1000 步</button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(2000)}>+2000 步</button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(stepsTarget))}>直接达标 ({stepsTarget}步)</button>
                </>
              )}
              {preset === 'tea' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(teaTarget))}>今日已打卡 ({teaTarget}次)</button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1)}>+1 次</button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal('0')}>重置为未打卡</button>
                </>
              )}
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                按日汇总幂等更新，同一天多次记录只保留最新总数，不重复算分
              </span>
            </div>
          )}

          <div>
            <label className="field-label">事实一句话（留作证据溯源）</label>
            <input
              className="input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={cur.placeholder}
            />
          </div>

          {err && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{err}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? '写入中...' : '确认写入并实时刷新'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
