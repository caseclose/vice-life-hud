import React from 'react';
import { ChevronRight, TrendingUp } from 'lucide-react';
import { localizeAttrLabel, useLang } from '../i18n';
import { AttributeStat } from '../types';

const DIM_COLOR_VAR: Record<string, string> = {
  physique: 'var(--dim-physique)',
  craft: 'var(--dim-craft)',
  comms: 'var(--dim-comms)',
  discipline: 'var(--dim-discipline)',
  bonds: 'var(--dim-bonds)',
  runway: 'var(--dim-runway)',
};

export const StatBar: React.FC<{
  attr: AttributeStat;
  onSelect: (attr: AttributeStat) => void;
}> = ({ attr, onSelect }) => {
  const { lang, t } = useLang();
  const color = DIM_COLOR_VAR[attr.id] || 'var(--primary)';
  const pct = attr.progress_pct;
  const subLabel = localizeAttrLabel(attr.id, attr.zh, lang);

  return (
    <div className="stat-row" onClick={() => onSelect(attr)} role="button" tabIndex={0}>
      <div className="stat-top">
        <div className="stat-label">
          <span className="stat-code" style={{ color }}>
            {attr.code}
          </span>
          <span className="stat-zh">{subLabel}</span>
          {attr.recent_30d_xp > 0 && (
            <span
              className="pill pill-good"
              title={t('XP gained in last 30 days', '近 30 天新增经验', '直近30日間の獲得 XP')}
            >
              <TrendingUp size={10} /> +{attr.recent_30d_xp}
            </span>
          )}
        </div>
        <div className="stat-meta">
          <span style={{ color: 'var(--ink-muted)' }}>
            {attr.current_level_xp}/{attr.next_level_xp} XP
          </span>
          <span className="stat-lv" style={{ color }}>
            LV.{attr.level}
          </span>
          <ChevronRight size={14} style={{ color: 'var(--ink-muted)' }} />
        </div>
      </div>

      <div className="gta-bar-segments">
        {Array.from({ length: 10 }).map((_, idx) => {
          const segStart = idx * 10;
          const fill = Math.max(0, Math.min(100, (pct - segStart) * 10));
          return (
            <div key={idx} className="gta-seg">
              <div
                className="gta-seg-fill"
                style={{
                  width: `${fill}%`,
                  background: color,
                  boxShadow: fill > 0 ? `0 0 8px ${color}` : 'none',
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
