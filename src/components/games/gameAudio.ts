const MUTE_KEY = 'hummi.games.muted';

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isGamesMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGamesMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function tone(freq: number, duration = 0.08, type: OscillatorType = 'sine', gain = 0.07, delay = 0): void {
  if (isGamesMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  vol.gain.setValueAtTime(0.001, start);
  vol.gain.linearRampToValueAtTime(gain, start + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const gameSfx = {
  tap: () => tone(520, 0.045, 'triangle', 0.05),
  step: () => tone(440, 0.05, 'sine', 0.05),
  dice: () => {
    tone(260, 0.04, 'square', 0.03, 0);
    tone(320, 0.04, 'square', 0.03, 0.05);
    tone(410, 0.05, 'square', 0.035, 0.1);
  },
  capture: () => {
    tone(520, 0.09, 'sawtooth', 0.06, 0);
    tone(300, 0.16, 'sawtooth', 0.06, 0.07);
  },
  win: () => {
    tone(523, 0.12, 'triangle', 0.08, 0);
    tone(659, 0.12, 'triangle', 0.08, 0.11);
    tone(784, 0.14, 'triangle', 0.08, 0.22);
    tone(1046, 0.28, 'triangle', 0.09, 0.34);
  },
  lose: () => {
    tone(340, 0.14, 'triangle', 0.06, 0);
    tone(260, 0.24, 'triangle', 0.06, 0.12);
  },
  eat: () => {
    tone(580, 0.07, 'sine', 0.07, 0);
    tone(820, 0.08, 'sine', 0.06, 0.05);
  },
  match: () => {
    tone(550, 0.08, 'sine', 0.065, 0);
    tone(770, 0.12, 'sine', 0.065, 0.07);
  },
  merge: () => tone(490, 0.06, 'triangle', 0.05),
};
