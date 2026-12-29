import { HudMode, HudStyle, ResolvedHudMode } from './types';

export const HUD_MODE_STORAGE_KEY = 'hud_mode_v2';

export function isHudMode(value: unknown): value is HudMode {
  return value === 'system' || value === 'dark' || value === 'light';
}

export function readStoredMode(fallback: HudMode = 'system'): HudMode {
  try {
    const raw = localStorage.getItem(HUD_MODE_STORAGE_KEY);
    if (isHudMode(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function getSystemMode(): ResolvedHudMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveHudMode(mode: HudMode, systemMode: ResolvedHudMode): ResolvedHudMode {
  return mode === 'system' ? systemMode : mode;
}

export function subscribeSystemMode(onChange: (resolved: ResolvedHudMode) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = (e: MediaQueryListEvent) => {
    onChange(e.matches ? 'dark' : 'light');
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }
  // Legacy Safari fallback
  mq.addListener(handler);
  return () => mq.removeListener(handler);
}

const THEME_COLORS: Record<HudStyle, Record<ResolvedHudMode, string>> = {
  vice: { dark: '#090612', light: '#fff5ec' },
  tactical: { dark: '#0b0e12', light: '#f1f5f9' },
  archive: { dark: '#151412', light: '#f6f2ea' },
};

export function themeColorFor(style: HudStyle, resolved: ResolvedHudMode): string {
  return THEME_COLORS[style]?.[resolved] ?? (resolved === 'dark' ? '#090612' : '#fff5ec');
}
