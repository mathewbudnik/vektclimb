// Touch feedback: haptics where the device has them, plus an optional Web Audio click (default off).

export type HapticKind = 'tick' | 'commit' | 'flip';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  commit: 20,
  flip: [10, 40, 10],
};

export function haptic(kind: HapticKind): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      (navigator.userActivation?.hasBeenActive ?? true)
    ) {
      navigator.vibrate(PATTERNS[kind]);
    }
  } catch {
    // Unsupported or blocked: feedback is best-effort.
  }
}

const CLICK_KEY = 'vekt.sound.click';

export function isClickEnabled(): boolean {
  try {
    return localStorage.getItem(CLICK_KEY) === '1';
  } catch {
    return false;
  }
}

/** Persists the click-sound preference. The PROFILE toggle (later task) calls this. */
export function setClickEnabled(on: boolean): void {
  try {
    localStorage.setItem(CLICK_KEY, on ? '1' : '0');
  } catch {
    // Storage unavailable (private mode): the preference just doesn't persist.
  }
}

let audio: AudioContext | null = null;

/** A ~12 ms filtered noise tick, like a relay closing. No-op unless enabled. */
export function playClick(): void {
  if (!isClickEnabled()) return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    const len = Math.floor(ctx.sampleRate * 0.012);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.35;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  } catch {
    // No Web Audio: stay silent.
  }
}

/** Haptic + optional click, fired on pointer-down so it lands inside the 100 ms budget. */
export function pressFeedback(kind: HapticKind): void {
  haptic(kind);
  playClick();
}
