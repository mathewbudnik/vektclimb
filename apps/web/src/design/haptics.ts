// Touch feedback: haptics where the device has them, plus an optional Web Audio click (default off).

import { nativeHaptic, nativeTicks } from '../native/feel';

export type HapticKind = 'tick' | 'commit' | 'flip';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 8,
  commit: 20,
  flip: [10, 40, 10],
};

/** Two calls for one touch (a button's own handler plus the app-wide one) count as one. */
const SAME_TOUCH_MS = 50;
let lastAt = -Infinity;

export function haptic(kind: HapticKind): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastAt < SAME_TOUCH_MS) return;
  lastAt = now;
  // iPhones have no navigator.vibrate: the app's own haptics engine answers there (a no-op on the web).
  void nativeHaptic(kind === 'tick' ? 'light' : kind === 'commit' ? 'medium' : 'success');
  vibrate(PATTERNS[kind]);
}

function vibrate(pattern: number | number[]): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      (navigator.userActivation?.hasBeenActive ?? true)
    ) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Unsupported or blocked: feedback is best-effort.
  }
}

/**
 * The glass kit's two feels, named after Capacitor Haptics: a light impact when a finger lands on a control, and a
 * selection tick when a hold opens a menu or a menu row is picked. Native haptics in the app, navigator.vibrate on the web.
 */
export const haptics = {
  impactLight: (): void => haptic('tick'),
  /** A wall changes hands (map/capture): the hardest knock there is, on the frame the colour lands. */
  impactHeavy: (): void => {
    void nativeHaptic('heavy');
    vibrate([30, 30, 50]);
  },
  selectionChanged: (): void => {
    void nativeHaptic('selection');
    vibrate(4);
  },
  /** Selection ticks in quick succession (a wall's climbs picked up one by one). Call `end` when the run is over or cut short. */
  selectionRun: (): { tick: () => void; end: () => void } => {
    const native = nativeTicks();
    return { tick: () => { native.tick(); vibrate(4); }, end: native.end };
  },
};

/** What a touch on this element should feel like: a tick for toggles and tabs, firmer for a main action. */
export function touchKind(target: Element | null): HapticKind | null {
  const el = target?.closest?.('button, [role="switch"], [role="tab"], [role="checkbox"], [role="radio"]');
  if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  if (el.classList.contains('vekt-cta')) return 'commit';
  if (el.hasAttribute('aria-pressed') || el.hasAttribute('aria-checked') || el.hasAttribute('aria-selected')) return 'tick';
  return null;
}

/** App-wide touch feedback: every toggle, tab and main action answers the finger without each one wiring it up. */
export function installTouchFeedback(): void {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const kind = touchKind(e.target as Element | null);
      if (kind) haptic(kind);
    },
    { capture: true, passive: true },
  );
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
