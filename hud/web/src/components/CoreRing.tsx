import React from 'react';
import { useLang } from '../i18n';

interface RingProps {
  value: number;
  label: string;
  sub?: string;
  color: string;
  size?: number;
}

export const CoreRing: React.FC<RingProps> = ({ value, label, sub, color, size = 86 }) => {
  const clamped = Math.max(0, Math.min(100, value));
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);

  return (
    <div className="core-ring-item">
      <div className="core-ring-box" style={{ ['--ring-size' as any]: `${size}px` }}>
        <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" style={{ transform: 'rotate(-90deg)', display: 'block' }}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span className="core-ring-val">{clamped}</span>
        </div>
      </div>
      <div className="core-ring-label">{label}</div>
      {sub && <div className="core-ring-sub">{sub}</div>}
    </div>
  );
};

export const WantedStars: React.FC<{ stars: number; max?: number }> = ({ stars, max = 5 }) => {
  const { t } = useLang();
  return (
    <div
      className="wanted-stars"
      aria-label={t(`Overload stars ${stars}/${max}`, `过载警星 ${stars}/${max}`, `過負荷スター ${stars}/${max}`)}
    >
      {Array.from({ length: max }).map((_, i) => {
        const lit = i < stars;
        const hot = lit && stars >= 3;
        return (
          <span key={i} className={`wanted-star ${lit ? (hot ? 'lit hot' : 'lit') : 'off'}`}>
            ★
          </span>
        );
      })}
    </div>
  );
};
