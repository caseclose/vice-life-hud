import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api';
import { useLang } from '../i18n';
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

interface PresetDef {
  id: QuickPresetId;
  label: string;
  dim: string;
  xpHint: string;
  valLabel?: string;
  unit?: string;
  defaultVal?: string;
  placeholder: string;
}

export const QuickLogModal: React.FC<{
  open: boolean;
  initialPreset?: QuickPresetId;
  today: string;
  dailyHabits?: DailyHabits;
  baselines?: HudState['baselines'];
  onClose: () => void;
  onUpdated: (state: HudState) => void;
}> = ({ open, initialPreset = 'workout', today, dailyHabits, baselines, onClose, onUpdated }) => {
  const { t } = useLang();
  const [preset, setPreset] = useState<QuickPresetId>(initialPreset);
  const [dateStr, setDateStr] = useState(today);
  const [val, setVal] = useState('35');
  const [bodyUnit, setBodyUnit] = useState<'kg' | 'cm'>('kg');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const presets: PresetDef[] = useMemo(
    () => [
      {
        id: 'workout',
        label: t('Workout', '运动实战', '運動'),
        dim: 'physique',
        xpHint: '+15~25 XP',
        valLabel: t('Duration (min)', '时长 (分钟)', '運動時間 (分)'),
        unit: 'min',
        defaultVal: '35',
        placeholder: t(
          'e.g., Incline walk / Jogging / Strength training',
          '例如：健身房爬坡 / 慢跑 / 力量训练',
          '例：ランニング / 筋トレ / ジム有酸素'
        ),
      },
      {
        id: 'sleep',
        label: t('Sleep', '睡眠记录', '睡眠記録'),
        dim: 'physique',
        xpHint: '≥7h +8 XP',
        valLabel: t('Duration (hours)', '睡眠时长 (小时)', '睡眠時間 (時間)'),
        unit: 'h',
        defaultVal: '7.5',
        placeholder: t(
          'e.g., Slept 00:30 to 08:00, woke up refreshed',
          '例如：昨晚 00:30 睡到 08:00，起床状态不错',
          '例：00:30 就寝 → 08:00 起床、目覚め良好'
        ),
      },
      {
        id: 'water',
        label: t('Hydration', '今日喝水', '今日の水分'),
        dim: 'physique',
        xpHint: t('Goal +5 XP', '达标 +5 XP', '達成 +5 XP'),
        valLabel: t('Daily Total (ml)', '今日累计 (ml)', '本日の合計 (ml)'),
        unit: 'ml',
        defaultVal: '2500',
        placeholder: t(
          'Leave blank to auto-fill (daily idempotent summary)',
          '留空自动生成，例如：喝完 5 大杯水（按日汇总更新）',
          '空欄で自動入力（日次合算で上書き更新）'
        ),
      },
      {
        id: 'stand',
        label: t('Stand Breaks', '今日起立', 'スタンド回数'),
        dim: 'physique',
        xpHint: t('Goal +5 XP', '达标 +5 XP', '達成 +5 XP'),
        valLabel: t('Daily Stands (x)', '今日起立次数 (次)', '本日の回数 (回)'),
        unit: '次',
        defaultVal: '10',
        placeholder: t(
          'Leave blank to auto-fill (e.g., stretched every hour)',
          '留空自动生成，例如：每小时起身接水伸展（按次累计）',
          '空欄で自動入力（例：1時間ごとに立ち上がってストレッチ）'
        ),
      },
      {
        id: 'steps',
        label: t('Daily Steps', '今日步数', '今日の歩数'),
        dim: 'physique',
        xpHint: t('Goal +5 XP', '达标 +5 XP', '達成 +5 XP'),
        valLabel: t('Total Steps', '今日步数 (步)', '本日の歩数 (歩)'),
        unit: 'steps',
        defaultVal: '9000',
        placeholder: t(
          'Leave blank to auto-fill (e.g., synced from watch)',
          '留空自动生成，例如：手表今日总步数',
          '空欄で自動入力（例：スマートウォッチの本日合計）'
        ),
      },
      {
        id: 'tea',
        label: t('Tea Break', '下午茶打卡', 'お茶休憩'),
        dim: 'physique',
        xpHint: t('Check-in +5 XP', '打卡 +5 XP', '記録 +5 XP'),
        valLabel: t('Count Today', '今日打卡次数 (次)', '本日の回数 (回)'),
        unit: '次',
        defaultVal: '1',
        placeholder: t(
          'e.g., Iced Americano / Oolong tea + light snack',
          '留空自动生成，例如：冰美式 / 乌龙茶 + 小点心（按日汇总更新）',
          '例：アイスコーヒー / 烏龍茶と小休憩'
        ),
      },
      {
        id: 'body_measure',
        label: t('Weight / Waist', '体重 / 腰围', '体重 / ウエスト'),
        dim: 'physique',
        xpHint: '+5 XP',
        valLabel: t('Value', '数值', '測定値'),
        unit: 'kg',
        defaultVal: '',
        placeholder: t('e.g., Morning fasting weigh-in', '例如：晨起空腹体重测量', '例：朝の空腹時体重'),
      },
      {
        id: 'cooldown_saved',
        label: t('24h Impulse Brake', '24h 冷静刹车', '24h 冷却ブレーキ'),
        dim: 'discipline',
        xpHint: '+30 XP',
        valLabel: t('Amount Saved (¥)', '省下金额 (元)', '節約額 (元)'),
        unit: 'cny',
        defaultVal: '328',
        placeholder: t(
          'e.g., Waited 24h on an impulse buy and skipped it',
          '例如：限定卡池/冲动消费忍住 24h 后不想买了',
          '例：24時間待って衝動買いを見送った'
        ),
      },
      {
        id: 'freeroam_exp',
        label: t('Pure Leisure / -1★', '纯体验 / 消星', '純粋体験 / -1★'),
        dim: 'bonds',
        xpHint: '+15 XP · -1★',
        placeholder: t(
          'e.g., Botanical garden walk / Good dinner with friends',
          '例如：逛植物园 / 和朋友吃顿好饭 / 纯放松打两局',
          '例：公園を散歩 / 友人と食事 / 気ままにゲーム'
        ),
      },
      {
        id: 'rest_recovery',
        label: t('Full Unplug Rest', '彻底脱离回血', '完全オフ回復'),
        dim: 'physique',
        xpHint: '+15 XP · -1★',
        placeholder: t(
          'e.g., Half-day off / Weekend completely away from work chat',
          '例如：请假半天/周末完全不看工作消息',
          '例：半休取得 / 週末は仕事の通知を完全オフ'
        ),
      },
      {
        id: 'comms_impromptu',
        label: t('Talk / Clear Sync', '汇报 / 同步稳住', '発表・説明実践'),
        dim: 'comms',
        xpHint: '+25 XP',
        placeholder: t(
          'e.g., Paused 2s on an unexpected question and answered with clear structure',
          '例如：组会被突然追问方案对比，停 2 秒用锚点讲清楚了',
          '例：急な質問に対し、一呼吸置いて要点から構造化して説明できた'
        ),
      },
      {
        id: 'bonds_moment',
        label: t('Meaningful Bond', '重要关系互动', '大切なつながり'),
        dim: 'bonds',
        xpHint: '+20 XP',
        placeholder: t(
          'e.g., Called parents / Caught up warmly with a close friend',
          '例如：和父母通电话 / 主动告诉对方今天过得很好',
          '例：家族に電話 / 大切な友人と近況を共有'
        ),
      },
      {
        id: 'finance_dca',
        label: t('Index DCA', '宽基定投执行', '指数定額積立'),
        dim: 'discipline',
        xpHint: '+25 XP',
        valLabel: t('Amount (¥, optional)', '定投金额 (元，可选)', '積立額 (元・任意)'),
        unit: 'cny',
        defaultVal: '',
        placeholder: t(
          'e.g., Disciplined DCA into Nasdaq-100 / S&P 500',
          '例如：按纪律定投纳指100 / 标普500',
          '例：ルール通りに NASDAQ-100 / S&P500 を定額積立'
        ),
      },
      {
        id: 'game_topup',
        label: t('Leisure Spend', '游戏充值记账', '娯楽・課金支出'),
        dim: 'discipline',
        xpHint: t('Monthly Cap', '扣月度血条', '月間上限反映'),
        valLabel: t('Amount (¥)', '充值金额 (元)', '金額 (元)'),
        unit: 'cny',
        defaultVal: '68',
        placeholder: t(
          'e.g., Monthly pass / Indie game (syncs to finance repo)',
          '例如：游戏月卡 / 皮肤 / 买断制游戏（同步写财务仓）',
          '例：月額パス / インディーゲーム（資産リポに同期）'
        ),
      },
      {
        id: 'overload_signal',
        label: t('Overload Signal', '过载 / 晚归标记', '過負荷シグナル'),
        dim: 'physique',
        xpHint: t('+0.8★ Alert', '+0.8★ 预警', '+0.8★ 警告'),
        placeholder: t(
          'e.g., Left desk past 23:00, low energy warning',
          '例如：晚上 23:10 才离开工位，精力透支',
          '例：23時過ぎまで作業、エネルギー消耗サイン'
        ),
      },
    ],
    [t]
  );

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
    const p = presets.find((x) => x.id === id) || presets[0];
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
  const cur = presets.find((x) => x.id === preset) || presets[0];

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
        if (!amt || amt <= 0) {
          throw new Error(t('Enter an amount greater than 0', '请输入大于 0 的充值金额', '0 より大きい金額を入力してください'));
        }
        const res = await api.addFinanceExpense({
          date: dateStr,
          category: '游戏充值',
          item: note.trim() || '游戏充值',
          amount: amt,
          currency: 'CNY',
          fx: 1,
          note: 'HUD Quick Log',
        });
        onUpdated(res.state);
      } else {
        const trimmed = val.trim();
        const numVal = trimmed !== '' ? Number(trimmed) : null;
        if (cur.valLabel && preset !== 'finance_dca' && (numVal === null || !Number.isFinite(numVal))) {
          throw new Error(
            t(`Please enter a valid ${cur.valLabel}`, `请填写有效的${cur.valLabel}`, `有効な ${cur.valLabel} を入力してください`)
          );
        }
        if (isDailyHabit && (numVal === null || numVal < 0 || !Number.isInteger(numVal))) {
          throw new Error(
            t(
              `${cur.valLabel || 'Value'} must be a non-negative integer`,
              `${cur.valLabel || '数值'}必须是非负整数`,
              `${cur.valLabel || '数値'}は0以上の整数で入力してください`
            )
          );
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
      setErr(ex.message || t('Submit failed', '提交失败', '送信に失敗しました'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h3 className="card-title">
            {t('QUICK ACTION · LOG EVENT', 'QUICK ACTION · 秒记涨条', 'QUICK ACTION · クイック記録')}
          </h3>
          <button className="btn btn-icon" onClick={onClose} aria-label={t('Close', '关闭', '閉じる')}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {presets.map((p) => (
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
              <label className="field-label">{t('Date', '发生日期', '日付')}</label>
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
                    placeholder={t('Enter number', '输入数字', '数値を入力')}
                  />
                  {preset === 'body_measure' && (
                    <select
                      className="select"
                      style={{ width: 82 }}
                      value={bodyUnit}
                      onChange={(e) => setBodyUnit(e.target.value as 'kg' | 'cm')}
                    >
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
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(250)}>
                    +250 ml
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(500)}>
                    +500 ml
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(waterTarget))}>
                    {t(`Hit goal (${waterTarget}ml)`, `直接达标 (${waterTarget}ml)`, `目標値 (${waterTarget}ml)`)}
                  </button>
                </>
              )}
              {preset === 'stand' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1)}>
                    {t('+1x', '+1 次', '+1 回')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(2)}>
                    {t('+2x', '+2 次', '+2 回')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(standTarget))}>
                    {t(`Hit goal (${standTarget}x)`, `直接达标 (${standTarget}次)`, `目標値 (${standTarget}回)`)}
                  </button>
                </>
              )}
              {preset === 'steps' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1000)}>
                    {t('+1000', '+1000 步', '+1000 歩')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(2000)}>
                    {t('+2000', '+2000 步', '+2000 歩')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(stepsTarget))}>
                    {t(`Hit goal (${stepsTarget})`, `直接达标 (${stepsTarget}步)`, `目標値 (${stepsTarget}歩)`)}
                  </button>
                </>
              )}
              {preset === 'tea' && (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => setVal(String(teaTarget))}>
                    {t(`Checked in (${teaTarget}x)`, `今日已打卡 (${teaTarget}次)`, `記録済 (${teaTarget}回)`)}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => bumpVal(1)}>
                    {t('+1x', '+1 次', '+1 回')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setVal('0')}>
                    {t('Reset', '重置为未打卡', '未記録に戻す')}
                  </button>
                </>
              )}
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                {t(
                  'Idempotent daily summary: multiple logs on the same day update the latest total without double XP.',
                  '按日汇总幂等更新，同一天多次记录只保留最新总数，不重复算分',
                  '同日の複数入力は最新合計で冪等更新され、XP の二重加算はされません'
                )}
              </span>
            </div>
          )}

          <div>
            <label className="field-label">
              {t('Factual one-liner (kept as raw evidence)', '事实一句话（留作证据溯源）', '事実メモ（根拠ログとして保存）')}
            </label>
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
              {t('Cancel', '取消', 'キャンセル')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy
                ? t('Saving...', '写入中...', '保存中...')
                : t('Save & Refresh Live', '确认写入并实时刷新', '保存して即時更新')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
