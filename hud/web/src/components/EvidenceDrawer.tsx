import React from 'react';
import { FileText, X } from 'lucide-react';
import { localizeAttrDesc, localizeAttrFormulas, localizeAttrLabel, localizeText, useLang } from '../i18n';
import { AttributeStat } from '../types';

export const EvidenceDrawer: React.FC<{
  attr: AttributeStat | null;
  onClose: () => void;
  onOpenDoc: (path: string) => void;
}> = ({ attr, onClose, onOpenDoc }) => {
  const { lang, t } = useLang();
  if (!attr) return null;

  const formulas = localizeAttrFormulas(attr.id, attr.formula_lines, lang);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <div>
            <div className="card-title" style={{ fontSize: 18 }}>
              {attr.code} · {localizeAttrLabel(attr.id, attr.zh, lang)}
            </div>
            <div className="card-sub">{localizeAttrDesc(attr.id, attr.desc, lang)}</div>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label={t('Close', '关闭', '閉じる')}>
            <X size={16} />
          </button>
        </div>

        <div className="hud-card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div>
              <div className="kpi-label">
                {t('Current Level (Cumulative, never decays)', '当前等级（永久累计，不掉级）', '現在レベル（永久累積・降格なし）')}
              </div>
              <div className="kpi-val" style={{ color: 'var(--primary)' }}>
                LV.{attr.level}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                {attr.current_level_xp} / {attr.next_level_xp} XP
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                {t(
                  `Total ${attr.total_xp} XP · 30d +${attr.recent_30d_xp}`,
                  `历史总经验 ${attr.total_xp} XP · 近 30 天 +${attr.recent_30d_xp}`,
                  `累計 ${attr.total_xp} XP · 直近30日 +${attr.recent_30d_xp}`
                )}
              </div>
            </div>
          </div>
          <div className="bar-track" style={{ marginTop: 10 }}>
            <div className="bar-fill" style={{ width: `${attr.progress_pct}%`, background: 'var(--primary)' }} />
          </div>
        </div>

        <div className="hud-card" style={{ marginBottom: 14 }}>
          <div className="card-title" style={{ marginBottom: 8, fontSize: 12.5 }}>
            {t('Transparent XP Formula', '透明计分公式', '透明な計算式')}
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-dim)' }}>
            {formulas.map((line, i) => (
              <li key={i} style={{ marginBottom: 4 }}>
                {line}
              </li>
            ))}
          </ul>
        </div>

        <div className="card-title" style={{ marginBottom: 10, fontSize: 12.5 }}>
          {t(
            `Raw File Evidence (${attr.evidence.length})`,
            `真实证据溯源（共 ${attr.evidence.length} 条）`,
            `根拠となる実記録（計 ${attr.evidence.length} 件）`
          )}
        </div>
        {attr.evidence.length === 0 ? (
          <div className="muted-gap">
            {t(
              'No actions logged for this attribute yet. Click "+ Log" in the top bar or log via your AI agent to see your first evidence entry.',
              '目前还没有本维度的真实行动记录。点右上角「+ 记一笔」或聊完天顺手记录，立刻就能看到第一条证据和经验条上涨。',
              'この属性の行動記録がまだありません。右上の「+ 記録」または AI 対話から記録すると、根拠ログと経験値が反映されます。'
            )}
          </div>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {attr.evidence.map((item) => {
              const isMd = item.evidence && item.evidence.endsWith('.md');
              return (
                <div
                  key={item.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{localizeText(item.title, lang)}</div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--ink-muted)',
                        marginTop: 2,
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{item.date}</span>
                      <span>
                        {t('Source:', '来源:', 'ソース:')} {item.source}
                      </span>
                      {isMd && (
                        <button
                          className="btn btn-sm"
                          style={{ padding: '1px 6px', fontSize: 11 }}
                          onClick={() => onOpenDoc(item.evidence)}
                        >
                          <FileText size={11} /> {t('Doc', '原文', '原文')}
                        </button>
                      )}
                    </div>
                  </div>
                  <span className="pill pill-good" style={{ flexShrink: 0 }}>
                    +{item.xp} XP
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
