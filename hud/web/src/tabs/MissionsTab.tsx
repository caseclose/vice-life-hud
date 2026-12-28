import React, { useState } from 'react';
import { CheckSquare, Clock, FileText, Plus, Square } from 'lucide-react';
import { api } from '../api';
import { AdviceRow, HudState } from '../types';

interface Props {
  state: HudState;
  onUpdated: (state: HudState) => void;
  onOpenDoc: (path: string) => void;
}

const BACKFILL_LABELS: Record<string, { text: string; cls: string }> = {
  overdue: { text: '已逾期 · 该回填', cls: 'pill-danger' },
  due_now: { text: '本月到期', cls: 'pill-gold' },
  pending: { text: '未到期', cls: 'pill-primary' },
  done: { text: '已回填闭环', cls: 'pill-good' },
  unknown: { text: '缺回填日期', cls: 'pill-danger' },
  abandoned: { text: '已放弃', cls: 'pill-muted' },
};

export const MissionsTab: React.FC<Props> = ({ state, onUpdated, onOpenDoc }) => {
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
            <h3 className="card-title">STORY &amp; SIDE MISSIONS · 阶段主线与支线</h3>
            <div className="card-sub">聚焦少数硬仗与纯体验节点（不做琐碎每日打卡清单）；勾选节点即时获得 +30 XP</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> 新接任务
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
                <label className="field-label">任务名称</label>
                <input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="例如：毕业论文开题 / 一次周末短途旅行" required />
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">类型</label>
                  <select className="select" value={newKind} onChange={(e) => setNewKind(e.target.value as 'main' | 'side')}>
                    <option value="main">主线 MAIN</option>
                    <option value="side">支线 SIDE</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">归属维度</label>
                  <select className="select" value={newDim} onChange={(e) => setNewDim(e.target.value)}>
                    <option value="craft">硬实力 Craft</option>
                    <option value="physique">体格 Physique</option>
                    <option value="comms">表达 Comms</option>
                    <option value="discipline">纪律 Discipline</option>
                    <option value="bonds">关系体验 Bonds</option>
                    <option value="runway">护城河 Runway</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="form-grid">
              <div>
                <label className="field-label">截止日期（可选）</label>
                <input className="input" type="date" value={newDdl} onChange={(e) => setNewDdl(e.target.value)} />
              </div>
              <div>
                <label className="field-label">备注</label>
                <input className="input" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="简短背景" />
              </div>
            </div>
            <div>
              <label className="field-label">关键节点（每行一条）</label>
              <textarea
                className="textarea"
                rows={3}
                value={newSteps}
                onChange={(e) => setNewSteps(e.target.value)}
                placeholder={'完成初稿\n导师评审\n正式提交'}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowAdd(false)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                确认接取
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
                  <div style={{ fontWeight: 800, fontSize: 14.5 }}>{m.title}</div>
                </div>
                {m.days_left !== null && !m.is_completed && (
                  <span className={`pill ${m.is_overdue || m.is_urgent ? 'pill-danger' : 'pill-gold'}`}>
                    <Clock size={11} />
                    {m.days_left < 0 ? `逾期 ${-m.days_left}天` : `DDL 剩 ${m.days_left}天`}
                  </span>
                )}
              </div>

              {m.notes && <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>{m.notes}</div>}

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
                    <span style={{ flex: 1 }}>{s.title}</span>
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
          <h3 className="card-title">HEIST PAYOUTS · 决策日志与回填检查</h3>
          <span className="card-sub">等价于 tools/check_backfill.py · 点击卡片读原文</span>
        </div>
        <div className="grid-2">
          {state.decisions.map((d) => {
            const b = BACKFILL_LABELS[d.backfill_state] || BACKFILL_LABELS.pending;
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
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>{d.title}</span>
                  <span className={`pill ${b.cls}`}>{b.text}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>{d.excerpt}</div>
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 8, display: 'flex', gap: 12 }}>
                  <span>决策日 {d.date}</span>
                  {d.due && <span>回填月 {d.due}</span>}
                  <span>状态: {d.status}</span>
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
            <h3 className="card-title">INTEL LEDGER · AI 建议台账闭环</h3>
            <div className="card-sub">
              共 {state.advice_ledger.total} 条 · 超期≥14天 {state.advice_ledger.overdue_count} 条 · 待定 {state.advice_ledger.open_count} 条 · 已结案 {state.advice_ledger.closed_count} 条
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className={`btn btn-sm ${adviceFilter === 'overdue' ? 'btn-primary' : ''}`} onClick={() => setAdviceFilter('overdue')}>
              超期 ({state.advice_ledger.overdue_count})
            </button>
            <button className={`btn btn-sm ${adviceFilter === 'open' ? 'btn-primary' : ''}`} onClick={() => setAdviceFilter('open')}>
              待定 ({state.advice_ledger.open_count})
            </button>
            <button className={`btn btn-sm ${adviceFilter === 'closed' ? 'btn-primary' : ''}`} onClick={() => setAdviceFilter('closed')}>
              已结案 ({state.advice_ledger.closed_count})
            </button>
            <button className={`btn btn-sm ${adviceFilter === 'all' ? 'btn-primary' : ''}`} onClick={() => setAdviceFilter('all')}>
              全部
            </button>
            <button className="btn btn-sm" onClick={() => onOpenDoc('thoughts/AI建议台账.md')}>
              <FileText size={12} /> 台账原文
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="table-clean">
            <thead>
              <tr>
                <th>日期</th>
                <th>建议内容</th>
                <th>状态</th>
                <th>反馈/结果</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdvice.slice(0, 30).map((row) => (
                <tr key={row.index}>
                  <td style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                    {row.date}
                    <div style={{ color: 'var(--ink-muted)' }}>{row.age_days}天</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.advice}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{row.source}</div>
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
                      {row.state}
                    </span>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--ink-dim)', maxWidth: 260 }}>{row.result || '—'}</td>
                  <td>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingAdvice(row);
                        setEditState(row.state === '待定' ? '已采纳' : row.state);
                        setEditFeedback('');
                      }}
                    >
                      结案/更新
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
              更新台账状态（原建议正文不改写）
            </h3>
            <div className="muted-gap" style={{ marginBottom: 12 }}>
              {editingAdvice.date} · {editingAdvice.advice}
            </div>
            <form onSubmit={handleSaveAdvice} className="stack" style={{ gap: 12 }}>
              <div>
                <label className="field-label">新状态</label>
                <select className="select" value={editState} onChange={(e) => setEditState(e.target.value)}>
                  <option value="已采纳">已采纳</option>
                  <option value="未采纳">未采纳（明确拒绝，AI 不再重提）</option>
                  <option value="已失效">已失效（前提变化）</option>
                  <option value="待定">待定</option>
                </select>
              </div>
              <div>
                <label className="field-label">追加带日期的结果反馈</label>
                <input
                  className="input"
                  value={editFeedback}
                  onChange={(e) => setEditFeedback(e.target.value)}
                  placeholder="例如：已实践一周，睡眠确实更稳了 / 暂时不打算做"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setEditingAdvice(null)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  写入 thoughts/AI建议台账.md
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
