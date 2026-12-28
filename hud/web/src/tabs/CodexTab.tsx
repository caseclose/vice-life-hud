import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { HudState } from '../types';

const KIND_LABELS: Record<string, string> = {
  all: '全部档案',
  journal: '日记',
  thought: '思考随笔',
  decision: '决策日志',
  values: '原则与世界观',
  work: '职业与科研',
};

export const CodexTab: React.FC<{
  state: HudState;
  onOpenDoc: (path: string) => void;
}> = ({ state, onOpenDoc }) => {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const docs = state.codex.filter((d) => {
    if (kind !== 'all' && d.kind !== kind) return false;
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      d.excerpt.toLowerCase().includes(q) ||
      d.path.toLowerCase().includes(q) ||
      d.date.includes(q)
    );
  });

  return (
    <div className="stack">
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">
            <BookOpen size={15} /> CODEX · 书房档案室与全文检索
          </h3>
          <span className="card-sub">
            共 {state.codex.length} 篇文档 · 累计 {state.profile.total_words.toLocaleString()} 字 · ⌘K 快速搜索
          </span>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--ink-muted)' }} />
            <input
              ref={inputRef}
              className="input"
              style={{ paddingLeft: 32 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题、日期、路径或摘要（⌘K）..."
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(KIND_LABELS).map(([k, label]) => (
              <button key={k} className={`btn btn-sm ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-3">
          {docs.map((doc) => (
            <div
              key={doc.path}
              onClick={() => onOpenDoc(doc.path)}
              style={{
                padding: 14,
                borderRadius: 'var(--radius)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
                  <span className="pill pill-primary">{KIND_LABELS[doc.kind] || doc.kind}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
                    {doc.date || `${doc.words} 字`}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.4 }}>{doc.title}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>{doc.excerpt}</div>
              </div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)' }}>
                {doc.path} · {doc.words} 字
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
