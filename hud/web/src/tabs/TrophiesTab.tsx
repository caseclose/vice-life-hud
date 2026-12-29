import React from 'react';
import { Award, Flag, Lock, Trophy } from 'lucide-react';
import { localizeAchievement, localizeText, useLang } from '../i18n';
import { HudState } from '../types';

const RARITY_COLOR: Record<string, string> = {
  COMMON: 'var(--ink-dim)',
  RARE: 'var(--primary)',
  EPIC: 'var(--accent)',
  LEGENDARY: 'var(--gold)',
};

export const TrophiesTab: React.FC<{
  state: HudState;
  onOpenDoc: (path: string) => void;
}> = ({ state, onOpenDoc }) => {
  const { lang, t } = useLang();
  const { trophies } = state;

  return (
    <div className="stack">
      {/* Milestones Timeline */}
      <section className="hud-card">
        <div className="card-head">
          <div>
            <h3 className="card-title">
              <Flag size={15} /> {t('LIFE MILESTONES', 'LIFE MILESTONES · 人生里程碑', 'LIFE MILESTONES · 人生のマイルストーン')}
            </h3>
            <div className="card-sub">growth/milestones.md</div>
          </div>
          <button className="btn btn-sm" onClick={() => onOpenDoc('growth/milestones.md')}>
            {t('Read Full Doc', '阅读全文', '全文を読む')}
          </button>
        </div>
        <div className="grid-3">
          {trophies.milestones.map((m, idx) => (
            <div
              key={idx}
              style={{
                padding: 14,
                borderRadius: 'var(--radius)',
                background: 'var(--bg-subtle)',
                borderLeft: '3px solid var(--gold)',
              }}
            >
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--gold)', fontWeight: 800 }}>
                {m.date}
              </div>
              <div style={{ fontWeight: 800, fontSize: 15, marginTop: 4 }}>{localizeText(m.event, lang)}</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-dim)', marginTop: 6 }}>{localizeText(m.meaning, lang)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Achievement Trophy Wall */}
      <section className="hud-card">
        <div className="card-head">
          <h3 className="card-title">
            <Trophy size={15} /> {t('ACHIEVEMENTS · TROPHY WALL', 'ACHIEVEMENTS · 成就奖杯墙', 'ACHIEVEMENTS · 実績トロフィー')}
          </h3>
          <span className="pill pill-gold">
            {t(
              `Unlocked ${trophies.unlocked_count} / ${trophies.total_count}`,
              `已解锁 ${trophies.unlocked_count} / ${trophies.total_count}`,
              `解除済 ${trophies.unlocked_count} / ${trophies.total_count}`
            )}
          </span>
        </div>

        <div className="grid-3">
          {trophies.achievements.map((a) => {
            const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.target)) * 100));
            const rColor = RARITY_COLOR[a.rarity] || 'var(--primary)';
            const locAch = localizeAchievement(a, lang);
            return (
              <div
                key={a.id}
                style={{
                  padding: 15,
                  borderRadius: 'var(--radius)',
                  background: a.unlocked ? 'var(--bg-card-hover)' : 'var(--bg-subtle)',
                  border: `1px solid ${a.unlocked ? rColor : 'var(--border)'}`,
                  opacity: a.unlocked ? 1 : 0.78,
                  boxShadow: a.unlocked ? `0 0 18px color-mix(in srgb, ${rColor} 20%, transparent)` : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 800, color: rColor }}>
                    {a.rarity}
                  </span>
                  {a.unlocked ? (
                    <Award size={18} style={{ color: rColor }} />
                  ) : (
                    <Lock size={15} style={{ color: 'var(--ink-muted)' }} />
                  )}
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 14,
                    fontWeight: 900,
                    letterSpacing: '0.05em',
                    color: a.unlocked ? rColor : 'var(--ink)',
                  }}
                >
                  {a.title}
                </div>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 2 }}>{locAch.subtitle}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-dim)', marginTop: 5, minHeight: 36 }}>{locAch.desc}</div>

                <div className="bar-track" style={{ marginTop: 10, height: 6 }}>
                  <div className="bar-fill" style={{ width: `${pct}%`, background: rColor }} />
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--ink-muted)',
                    marginTop: 5,
                  }}
                >
                  <span>
                    {a.progress} / {a.target}
                  </span>
                  <span>
                    {a.unlocked
                      ? t(`Unlocked ${a.unlocked_date || ''}`, `已解锁 ${a.unlocked_date || ''}`, `解除 ${a.unlocked_date || ''}`)
                      : `${pct}%`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
