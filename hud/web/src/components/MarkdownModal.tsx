import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api, IS_DEMO_MODE } from '../api';
import { getLocalizedDemoDoc } from '../demoDocsI18n';
import { useLang } from '../i18n';

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, idx) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={idx}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`')) return <code key={idx}>{p.slice(1, -1)}</code>;
    return <React.Fragment key={idx}>{p}</React.Fragment>;
  });
}

function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre key={i}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push(<h1 key={i}>{renderInline(trimmed.slice(2))}</h1>);
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push(<h2 key={i}>{renderInline(trimmed.slice(3))}</h2>);
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      blocks.push(<h3 key={i}>{renderInline(trimmed.slice(4))}</h3>);
      i++;
      continue;
    }
    if (trimmed.startsWith('> ')) {
      blocks.push(<blockquote key={i}>{renderInline(trimmed.slice(2))}</blockquote>);
      i++;
      continue;
    }
    if (trimmed.startsWith('|')) {
      const tLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tLines.push(lines[i].trim());
        i++;
      }
      const rows = tLines
        .filter((l) => !/^\|[\s:\-|]+\|$/.test(l))
        .map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      if (rows.length) {
        blocks.push(
          <div key={i} style={{ overflowX: 'auto', margin: '10px 0' }}>
            <table className="table-clean">
              <thead>
                <tr>
                  {rows[0].map((c, ci) => (
                    <th key={ci}>{renderInline(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, ci) => (
                      <td key={ci}>{renderInline(c)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={i}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ul>
      );
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={i}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it)}</li>
          ))}
        </ol>
      );
      continue;
    }
    if (trimmed === '---') {
      blocks.push(<hr key={i} style={{ borderColor: 'var(--border)', margin: '14px 0' }} />);
      i++;
      continue;
    }
    blocks.push(<p key={i}>{renderInline(trimmed)}</p>);
    i++;
  }

  return <div className="md-body">{blocks}</div>;
}

export const MarkdownModal: React.FC<{
  docPath: string | null;
  onClose: () => void;
}> = ({ docPath, onClose }) => {
  const { lang, t } = useLang();
  const [doc, setDoc] = useState<{ path: string; title: string; words: number; content: string } | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!docPath) {
      setDoc(null);
      return;
    }
    setErr('');
    api
      .getDoc(docPath)
      .then(setDoc)
      .catch((e) => setErr(e.message || t('Failed to load', '加载失败', '読み込みに失敗しました')));
  }, [docPath, t]);

  if (!docPath) return null;

  const localizedDemo = IS_DEMO_MODE ? getLocalizedDemoDoc(docPath, lang) : null;
  const displayDoc = doc
    ? localizedDemo
      ? { ...doc, title: localizedDemo.title, content: localizedDemo.content, words: localizedDemo.words }
      : doc
    : null;
  const displayPath =
    IS_DEMO_MODE && lang !== 'zh' && /[^\x00-\x7f]/.test(docPath)
      ? `${docPath.split('/')[0]}/ · ${displayDoc?.title || ''}`
      : docPath;

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-panel wide" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink-muted)' }}>{displayPath}</div>
            {displayDoc && (
              <div className="card-sub">
                {t(`~${displayDoc.words} words`, `约 ${displayDoc.words} 字`, `約 ${displayDoc.words} 文字`)}
              </div>
            )}
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label={t('Close', '关闭', '閉じる')}>
            <X size={16} />
          </button>
        </div>
        {err && <div style={{ color: 'var(--danger)' }}>{err}</div>}
        {!displayDoc && !err && (
          <div style={{ color: 'var(--ink-muted)' }}>
            {t('Loading document...', '读取原文中...', 'ドキュメントを読み込み中...')}
          </div>
        )}
        {displayDoc && <SimpleMarkdown content={displayDoc.content} />}
      </div>
    </div>
  );
};
