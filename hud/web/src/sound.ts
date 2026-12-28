/** Synthesized retro-modern GTA-style Web Audio chimes (zero external audio files). */
let ctx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function playTone(freq: number, startOffset: number, dur: number, vol = 0.08, type: OscillatorType = 'triangle') {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime + startOffset;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playHudSound(kind: 'xp' | 'mission' | 'levelup' | 'sync' | 'clear' | 'warn' | 'info', enabled: boolean) {
  if (!enabled) return;
  try {
    if (kind === 'mission' || kind === 'levelup') {
      // Iconic ascending synth triad (Vice City celebration feel)
      playTone(440, 0.0, 0.16, 0.09, 'triangle');
      playTone(554.37, 0.11, 0.18, 0.09, 'triangle');
      playTone(659.25, 0.22, 0.24, 0.1, 'triangle');
      playTone(880, 0.34, 0.42, 0.11, 'sine');
    } else if (kind === 'xp' || kind === 'clear') {
      playTone(523.25, 0.0, 0.11, 0.07, 'triangle');
      playTone(783.99, 0.09, 0.2, 0.08, 'sine');
    } else if (kind === 'warn') {
      playTone(330, 0.0, 0.12, 0.06, 'sawtooth');
      playTone(261.63, 0.12, 0.18, 0.06, 'sawtooth');
    } else {
      playTone(587.33, 0.0, 0.1, 0.05, 'sine');
    }
  } catch {
    // ignore autoplay restriction
  }
}
