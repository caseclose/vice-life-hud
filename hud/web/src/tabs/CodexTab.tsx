import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { IS_DEMO_MODE } from '../api';
import { localizeText, useLang } from '../i18n';
import { HudState } from '../types';

export const CodexTab: React.FC<{
  state: HudState;
  onOpenDoc: (path: string) => void;
}> = ({ state, onOpenDoc }) => {
  const { lang, t } = useLang();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const kindLabels: Record<string, string> = {
    all: t('All Docs', '全部档案', 'すべて'),
    journal: t('Journals', '日记', '日記'),
    thought: t('Thoughts', '思考随笔', '思考メモ'),
    decision: t('Decisions', '决策日志', '意思決定'),
    values: t('Values', '原则与世界观', '価値観・原則'),
    work: t('Career & Work', '职业与科研', '仕事・研究'),
  };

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
    const locTitle = localizeText(d.title, lang);
    const locExcerpt = localizeText(d.excerpt, lang);
    return (
      d.title.toLowerCase().includes(q) ||
      d.excerpt.toLowerCase().includes(q) ||
      locTitle.toLowerCase().includes(q) ||
      locExcerpt.toLowerCase().includes(q) ||
      d.path.toLowerCase().includes(q) ||
      d.date.includes(q)
    );
  });

  return (
    <div className="stack">
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">
            <BookOpen size={15} /> {t('CODEX · ARCHIVE & FULL-TEXT SEARCH', 'CODEX · 书房档案室与全文检索', 'CODEX · 書庫アーカイブ & 全文検索')}
          </h3>
          <span className="card-sub">
            {t(
              `${state.codex.length} docs · ${state.profile.total_words.toLocaleString()} words · ⌘K search`,
              `共 ${state.codex.length} 篇文档 · 累计 ${state.profile.total_words.toLocaleString()} 字 · ⌘K 快速搜索`,
              `全 ${state.codex.length} 件 · 計 ${state.profile.total_words.toLocaleString()} 文字 · ⌘K 検索`
            )}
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
              placeholder={t(
                'Search title, date, path or excerpt (⌘K)...',
                '搜索标题、日期、路径或摘要（⌘K）...',
                'タイトル・日付・パス・抜粋を検索（⌘K）...'
              )}
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {Object.entries(kindLabels).map(([k, label]) => (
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
                  <span className="pill pill-primary">{kindLabels[doc.kind] || doc.kind}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
                    {doc.date || t(`${doc.words} words`, `${doc.words} 字`, `${doc.words} 文字`)}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.4 }}>{localizeText(doc.title, lang)}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 6 }}>{localizeText(doc.excerpt, lang)}</div>
              </div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)' }}>
                {IS_DEMO_MODE && lang !== 'zh' && /[^\x00-\x7f]/.test(doc.path)
                  ? `${doc.path.split('/')[0]}/`
                  : doc.path}{' '}
                · {t(`${doc.words} words`, `${doc.words} 字`, `${doc.words} 文字`)}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
