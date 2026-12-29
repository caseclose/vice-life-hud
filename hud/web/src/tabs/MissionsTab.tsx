import React, { useState } from 'react';
import { CheckSquare, Clock, FileText, Plus, Square } from 'lucide-react';
import { api } from '../api';
import { localizeText, useLang } from '../i18n';
import { AdviceRow, HudState } from '../types';

interface Props {
  state: HudState;
  onUpdated: (state: HudState) => void;
  onOpenDoc: (path: string) => void;
}

export const MissionsTab: React.FC<Props> = ({ state, onUpdated, onOpenDoc }) => {
  const { lang, t } = useLang();
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<'main' | 'side'>('side');
  const [newDim, setNewDim] = useState('craft');
  const [newDdl, setNewDdl] = useState('');
  const [newSteps, setNewSteps] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [adviceFilter, setAdviceFilter] = useState<'overdue' | 'open' | 'closed' | 'all'>('overdue');
  const [editingAdvice, setEditingAdvice] = useState<AdviceRow | null>(null);
  const [editState, setEditState] = useState('已采纳');
  const [editFeedback, setEditFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  const backfillLabels: Record<string, { text: string; cls: string }> = {
    overdue: { text: t('Overdue · Backfill Due', '已逾期 · 该回填', '期限超過 · 要振り返り'), cls: 'pill-danger' },
    due_now: { text: t('Due This Month', '本月到期', '今月期限'), cls: 'pill-gold' },
    pending: { text: t('Upcoming', '未到期', '期限前'), cls: 'pill-primary' },
    done: { text: t('Backfilled', '已回填闭环', '振り返り完了'), cls: 'pill-good' },
    unknown: { text: t('No Review Date', '缺回填日期', '振り返り日未設定'), cls: 'pill-danger' },
    abandoned: { text: t('Abandoned', '已放弃', '中止済み'), cls: 'pill-muted' },
  };

  const toggleStep = async (missionId: string, stepId: string) => {
    setBusy(true);
    try {
      const res = await api.toggleMissionStep(missionId, stepId);
      onUpdated(res.state);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      const res = await api.addMission({
        title: newTitle.trim(),
        kind: newKind,
        dim: newDim,
        deadline: newDdl || null,
        notes: newNotes.trim(),
        steps: newSteps,
      });
      onUpdated(res.state);
      setShowAdd(false);
      setNewTitle('');
      setNewDdl('');
      setNewSteps('');
      setNewNotes('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdvice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdvice) return;
    setBusy(true);
    try {
      const res = await api.updateAdvice(editingAdvice.index, editState, editFeedback);
      onUpdated(res.state);
      setEditingAdvice(null);
      setEditFeedback('');
    } finally {
      setBusy(false);
    }
  };

  const filteredAdvice = state.advice_ledger.rows.filter((r) => {
    if (adviceFilter === 'overdue') return r.is_overdue;
    if (adviceFilter === 'open') return r.is_open;
    if (adviceFilter === 'closed') return !r.is_open;
    return true;
  });

  return (
    <div className="stack">
      {/* Section 1: Main & Side Missions */}
      <section className="hud-card">
        <div className="card-head">
          <div>
            <h3 className="card-title">
              {t(
                'STORY & SIDE MISSIONS',
                'STORY & SIDE MISSIONS · 阶段主线与支线',
                'STORY & SIDE MISSIONS · メイン & サブ任務'
              )}
            </h3>
            <div className="card-sub">
              {t(
                'Focus on high-leverage milestones & pure leisure quests (not noisy daily checklists); each checked step grants +30 XP.',
                '聚焦少数硬仗与纯体验节点（不做琐碎每日打卡清单）；勾选节点即时获得 +30 XP',
                '重要な節目とリフレッシュ体験に集中（細かい日課チェックリストは作らない）。ステップ完了ごとに +30 XP。'
              )}
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> {t('New Mission', '新接任务', '任務を追加')}
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddMission}
            style={{
              padding: 14,
              marginBottom: 14,
              borderRadius: 'var(--radius)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-strong)',
            }}
            className="stack"
          >
            <div className="form-grid">
              <div>
                <label className="field-label">{t('Mission Title', '任务名称', 'ミッション名')}</label>
                <input
                  className="input"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t(
                    'e.g., Thesis Proposal / Weekend Coastal Trip',
                    '例如：毕业论文开题 / 一次周末短途旅行',
                    '例：論文プロポーザル / 週末の小旅行'
                  )}
                  required
                />
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">{t('Type', '类型', '種別')}</label>
                  <select className="select" value={newKind} onChange={(e) => setNewKind(e.target.value as 'main' | 'side')}>
                    <option value="main">{t('MAIN Quest', '主线 MAIN', 'メイン MAIN')}</option>
                    <option value="side">{t('SIDE Quest', '支线 SIDE', 'サブ SIDE')}</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">{t('Attribute', '归属维度', '対象属性')}</label>
                  <select className="select" value={newDim} onChange={(e) => setNewDim(e.target.value)}>
                    <option value="craft">{t('Craft · Core Skill', '硬实力 Craft', 'コア実力 Craft')}</option>
                    <option value="physique">{t('Physique · Vitality', '体格 Physique', '体力・活力 Physique')}</option>
                    <option value="comms">{t('Comms · Clarity', '表达 Comms', '発信・表現 Comms')}</option>
                    <option value="discipline">{t('Discipline · Self-Control', '纪律 Discipline', '自己規律 Discipline')}</option>
                    <option value="bonds">{t('Bonds · Leisure', '关系体验 Bonds', 'つながり Bonds')}</option>
                    <option value="runway">{t('Runway · Finance', '护城河 Runway', '資産防衛 Runway')}</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">{t('Deadline (optional)', '截止日期（可选）', '期限（任意）')}</label>
                <input className="input" type="date" value={newDdl} onChange={(e) => setNewDdl(e.target.value)} />
              </div>
              <div>
                <label className="field-label">{t('Notes', '备注', 'メモ')}</label>
                <input
                  className="input"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder={t('Brief context', '简短背景', '簡単な背景')}
                />
              </div>
            </div>
            <div>
              <label className="field-label">
                {t('Key Steps (one per line)', '关键节点（每行一条）', '重要ステップ（1行に1件）')}
              </label>
              <textarea
                className="textarea"
                rows={3}
                value={newSteps}
                onChange={(e) => setNewSteps(e.target.value)}
                placeholder={t(
                  'Finish draft\nReview feedback\nShip release',
                  '完成初稿\n导师评审\n正式提交',
                  'ドラフト作成\nレビュー確認\n正式公開'
                )}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowAdd(false)}>
                {t('Cancel', '取消', 'キャンセル')}
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {t('Accept Mission', '确认接取', '任務を登録')}
              </button>
            </div>
          </form>
        )}

        <div className="grid-2">
          {state.missions.map((m) => (
            <div
              key={m.id}
              style={{
                padding: 14,
                borderRadius: 'var(--radius)',
                background: 'var(--bg-subtle)',
                border: `1px solid ${m.is_completed ? 'var(--good)' : m.is_urgent || m.is_overdue ? 'var(--danger)' : 'var(--border)'}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                    <span className={`pill ${m.kind === 'main' ? 'pill-accent' : 'pill-primary'}`}>
                      {m.kind === 'main' ? 'MAIN' : 'SIDE'}
                    </span>
                    <span className="pill pill-muted">{m.dim.toUpperCase()}</span>
                    {m.is_completed && <span className="pill pill-good">MISSION PASSED</span>}
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14.5 }}>{localizeText(m.title, lang)}</div>
                </div>
                {m.days_left !== null && !m.is_completed && (
                  <span className={`pill ${m.is_overdue || m.is_urgent ? 'pill-danger' : 'pill-gold'}`}>
                    <Clock size={11} />
                    {m.days_left < 0
                      ? t(`${-m.days_left}d overdue`, `逾期 ${-m.days_left}天`, `${-m.days_left}日超過`)
                      : t(`DDL ${m.days_left}d`, `DDL 剩 ${m.days_left}天`, `締切 残${m.days_left}日`)}
                  </span>
                )}
              </div>

              {m.notes && (
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>
                  {localizeText(m.notes, lang)}
                </div>
              )}

              <div className="bar-track" style={{ margin: '10px 0', height: 7 }}>
                <div
                  className="bar-fill"
                  style={{ width: `${m.progress_pct}%`, background: m.is_completed ? 'var(--good)' : 'var(--primary)' }}
                />
              </div>

              <div className="stack" style={{ gap: 6 }}>
                {m.steps.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busy}
                    onClick={() => toggleStep(m.id, s.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      textAlign: 'left',
                      background: 'transparent',
                      border: 'none',
                      padding: '4px 2px',
                      color: s.done ? 'var(--ink-muted)' : 'var(--ink)',
                      textDecoration: s.done ? 'line-through' : 'none',
                      cursor: 'pointer',
                      fontSize: 12.5,
                    }}
                  >
                    {s.done ? (
                      <CheckSquare size={15} style={{ color: 'var(--good)', flexShrink: 0 }} />
                    ) : (
                      <Square size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                    )}
                    <span style={{ flex: 1 }}>{localizeText(s.title, lang)}</span>
                    {s.done_date && <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)' }}>{s.done_date}</span>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Decisions Backfill Board */}
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">
            {t(
              'HEIST PAYOUTS · DECISION LOG & BACKFILL',
              'HEIST PAYOUTS · 决策日志与回填检查',
              'HEIST PAYOUTS · 意思決定ログ & 振り返り'
            )}
          </h3>
          <span className="card-sub">
            {t(
              'Matches tools/check_backfill.py · click card to read',
              '等价于 tools/check_backfill.py · 点击卡片读原文',
              'tools/check_backfill.py と連動 · クリックで全文表示'
            )}
          </span>
        </div>
        <div className="grid-2">
          {state.decisions.map((d) => {
            const b = backfillLabels[d.backfill_state] || backfillLabels.pending;
            return (
              <div
                key={d.path}
                onClick={() => onOpenDoc(d.path)}
                style={{
                  padding: 13,
                  borderRadius: 'var(--radius)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>{localizeText(d.title, lang)}</span>
                  <span className={`pill ${b.cls}`}>{b.text}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>{localizeText(d.excerpt, lang)}</div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 8, display: 'flex', gap: 12 }}>
                  <span>{t(`Decided ${d.date}`, `决策日 ${d.date}`, `決定日 ${d.date}`)}</span>
                  {d.due && <span>{t(`Review ${d.due}`, `回填月 ${d.due}`, `振り返り月 ${d.due}`)}</span>}
                  <span>
                    {t(
                      `Status: ${localizeText(d.status, lang)}`,
                      `状态: ${d.status}`,
                      `状態: ${localizeText(d.status, lang)}`
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: AI Advice Ledger */}
      <section className="hud-card">
        <div className="card-head">
          <div>
            <h3 className="card-title">
              {t('INTEL LEDGER · AI ADVICE AUDIT', 'INTEL LEDGER · AI 建议台账闭环', 'INTEL LEDGER · AI 提案台帳')}
            </h3>
            <div className="card-sub">
              {t(
                `Total ${state.advice_ledger.total} · Overdue ≥14d ${state.advice_ledger.overdue_count} · Open ${state.advice_ledger.open_count} · Closed ${state.advice_ledger.closed_count}`,
                `共 ${state.advice_ledger.total} 条 · 超期≥14天 ${state.advice_ledger.overdue_count} 条 · 待定 ${state.advice_ledger.open_count} 条 · 已结案 ${state.advice_ledger.closed_count} 条`,
                `計 ${state.advice_ledger.total} 件 · 14日超過 ${state.advice_ledger.overdue_count} 件 · 保留 ${state.advice_ledger.open_count} 件 · 完了 ${state.advice_ledger.closed_count} 件`
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${adviceFilter === 'overdue' ? 'btn-primary' : ''}`}
              onClick={() => setAdviceFilter('overdue')}
            >
              {t(`Overdue (${state.advice_ledger.overdue_count})`, `超期 (${state.advice_ledger.overdue_count})`, `超過 (${state.advice_ledger.overdue_count})`)}
            </button>
            <button
              className={`btn btn-sm ${adviceFilter === 'open' ? 'btn-primary' : ''}`}
              onClick={() => setAdviceFilter('open')}
            >
              {t(`Open (${state.advice_ledger.open_count})`, `待定 (${state.advice_ledger.open_count})`, `保留 (${state.advice_ledger.open_count})`)}
            </button>
            <button
              className={`btn btn-sm ${adviceFilter === 'closed' ? 'btn-primary' : ''}`}
              onClick={() => setAdviceFilter('closed')}
            >
              {t(`Closed (${state.advice_ledger.closed_count})`, `已结案 (${state.advice_ledger.closed_count})`, `完了 (${state.advice_ledger.closed_count})`)}
            </button>
            <button
              className={`btn btn-sm ${adviceFilter === 'all' ? 'btn-primary' : ''}`}
              onClick={() => setAdviceFilter('all')}
            >
              {t('All', '全部', 'すべて')}
            </button>
            <button className="btn btn-sm" onClick={() => onOpenDoc('thoughts/AI建议台账.md')}>
              <FileText size={12} /> {t('Raw Ledger', '台账原文', '台帳原文')}
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="table-clean">
            <thead>
              <tr>
                <th>{t('Date', '日期', '日付')}</th>
                <th>{t('Advice', '建议内容', '提案内容')}</th>
                <th>{t('Status', '状态', '状態')}</th>
                <th>{t('Outcome / Feedback', '反馈/结果', 'フィードバック・結果')}</th>
                <th>{t('Action', '操作', '操作')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdvice.slice(0, 30).map((row) => (
                <tr key={row.index}>
                  <td style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                    {row.date}
                    <div style={{ color: 'var(--ink-muted)' }}>
                      {t(`${row.age_days}d`, `${row.age_days}天`, `${row.age_days}日`)}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{localizeText(row.advice, lang)}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{localizeText(row.source, lang)}</div>
                  </td>
                  <td>
                    <span
                      className={`pill ${
                        row.state === '已采纳'
                          ? 'pill-good'
                          : row.state === '待定'
                          ? row.is_overdue
                            ? 'pill-gold'
                            : 'pill-primary'
                          : 'pill-muted'
                      }`}
                    >
                      {localizeText(row.state, lang)}
                    </span>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--ink-dim)', maxWidth: 260 }}>
                    {row.result ? localizeText(row.result, lang) : '—'}
                  </td>
                  <td>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingAdvice(row);
                        setEditState(row.state === '待定' ? '已采纳' : row.state);
                        setEditFeedback('');
                      }}
                    >
                      {t('Update', '结案/更新', '更新')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editingAdvice && (
        <div className="backdrop" onClick={() => setEditingAdvice(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h3 className="card-title" style={{ marginBottom: 10 }}>
              {t(
                'Update Advice Status (Original text never overwritten)',
                '更新台账状态（原建议正文不改写）',
                '台帳ステータスを更新（元の提案本文は書き換えません）'
              )}
            </h3>
            <div className="muted-gap" style={{ marginBottom: 12 }}>
              {editingAdvice.date} · {localizeText(editingAdvice.advice, lang)}
            </div>
            <form onSubmit={handleSaveAdvice} className="stack" style={{ gap: 12 }}>
              <div>
                <label className="field-label">{t('New Status', '新状态', '新しいステータス')}</label>
                <select className="select" value={editState} onChange={(e) => setEditState(e.target.value)}>
                  <option value="已采纳">{t('Adopted', '已采纳', '採用済み')}</option>
                  <option value="未采纳">
                    {t(
                      'Declined (AI will not suggest again)',
                      '未采纳（明确拒绝，AI 不再重提）',
                      '不採用（AI は再提案しません）'
                    )}
                  </option>
                  <option value="已失效">{t('Obsolete (context changed)', '已失效（前提变化）', '失効（前提が変化）')}</option>
                  <option value="待定">{t('Pending', '待定', '保留中')}</option>
                </select>
              </div>
              <div>
                <label className="field-label">
                  {t('Append dated outcome note', '追加带日期的结果反馈', '日付付きの結果メモを追記')}
                </label>
                <input
                  className="input"
                  value={editFeedback}
                  onChange={(e) => setEditFeedback(e.target.value)}
                  placeholder={t(
                    'e.g., Tried for a week and sleep improved / Not doing this',
                    '例如：已实践一周，睡眠确实更稳了 / 暂时不打算做',
                    '例：1週間実践して睡眠が安定した / 今回は見送る'
                  )}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setEditingAdvice(null)}>
                  {t('Cancel', '取消', 'キャンセル')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {t('Save to Ledger', '写入 thoughts/AI建议台账.md', '台帳に保存')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
