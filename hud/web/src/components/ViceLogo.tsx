import React, { useId } from 'react';

interface ViceLogoProps {
  size?: number;
  /** Live XP progress percentage (0-100); defaults to a balanced 72% emblem arc */
  progress?: number;
  className?: string;
}

/**
 * Unified VICE LIFE HUD brand mark:
 * Sculpted circular XP telemetry ring + optically centered tapered V-crest.
 * Automatically adapts to all 6 themes (Vice / Tactical / Archive × Dark / Light)
 * via CSS variables `--primary` and `--accent`.
 */
export const ViceLogo: React.FC<ViceLogoProps> = ({ size = 28, progress = 72, className }) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `vice-logo-g-${uid}`;
  const clamped = Math.max(22, Math.min(100, Number.isFinite(progress) ? progress : 72));
  const r = 12;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - clamped / 100);

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="var(--accent)" />
        </linearGradient>
      </defs>

      {/* Subtle telemetry track ring */}
      <circle
        cx="16"
        cy="16"
        r={r}
        stroke="var(--primary)"
        strokeOpacity="0.22"
        strokeWidth="2.8"
      />

      {/* Active XP arc sweeping clockwise from 12 o'clock */}
      <circle
        cx="16"
        cy="16"
        r={r}
        stroke={`url(#${gradId})`}
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 16 16)"
        style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
      />

      {/* Sculpted tapered geometric V-crest */}
      <path
        d="M9.84 10.83 H13.04 L16 17.37 L18.96 10.83 H22.16 L17.03 21.32 H14.97 Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};
