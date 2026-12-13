// Press-and-hold on a climb: which way a press is going (tap, hold-for-menu, pan, pinch) and which petal a finger is on.
// Pure decisions only; the component owns the timer, the pointers and the DOM.
import type { Pt } from '../model';

/** How long a press must stay on a climb before the menu opens. */
export const HOLD_MS = 220;
/** A press that opened the menu and is let go within this long of going down, without drifting, is a tap, not a hold. */
export const TAP_MAX_MS = 400;
/** How far a press may drift and still be a hold; past it the press is a pan. */
export const HOLD_MOVE_PX = 10;
/** Letting go this close to the climb logs nothing. */
export const CANCEL_PX = 40;
/** The furthest a finger may be from a petal's middle and still pick it. */
export const PETAL_REACH_PX = 95;

export type HoldPhase = 'idle' | 'pending' | 'menu' | 'pan' | 'pinch';
export type HoldEvent =
  | { type: 'down'; pointers: number; onChip: boolean } // pointers: how many are down after this one
  | { type: 'move'; dist: number } // px from where the first pointer went down
  | { type: 'timer' } // HOLD_MS passed
  | { type: 'up'; pointers: number; heldMs?: number; drift?: number } // pointers still down; heldMs since going down, drift: furthest px from the down point (menu only)
  | { type: 'cancel' }; // pointercancel
/** arm: start the hold timer. disarm: clear it. open: show the menu. close: hide it, log nothing.
 *  release: hide it and log what the finger is on. tap: clear the timer; the press was a tap.
 *  closeTap: hide the menu, log nothing, and the press was a tap after all (let go soon, never moved). */
export type HoldEffect = 'none' | 'arm' | 'disarm' | 'open' | 'close' | 'release' | 'tap' | 'closeTap';

export function holdStep(phase: HoldPhase, ev: HoldEvent): { phase: HoldPhase; effect: HoldEffect } {
  const stay = { phase, effect: 'none' as const };
  switch (phase) {
    case 'idle':
      if (ev.type !== 'down') return stay;
      if (ev.pointers >= 2) return { phase: 'pinch', effect: 'none' };
      return ev.onChip ? { phase: 'pending', effect: 'arm' } : { phase: 'pan', effect: 'none' };
    case 'pending':
      if (ev.type === 'move' && ev.dist > HOLD_MOVE_PX) return { phase: 'pan', effect: 'disarm' };
      if (ev.type === 'timer') return { phase: 'menu', effect: 'open' };
      if (ev.type === 'down' && ev.pointers >= 2) return { phase: 'pinch', effect: 'disarm' };
      if (ev.type === 'up' && ev.pointers === 0) return { phase: 'idle', effect: 'tap' };
      if (ev.type === 'cancel') return { phase: 'idle', effect: 'disarm' };
      return stay;
    case 'menu':
      if (ev.type === 'down' && ev.pointers >= 2) return { phase: 'pinch', effect: 'close' };
      if (ev.type === 'up' && ev.pointers === 0) {
        const slowTap = ev.heldMs !== undefined && ev.drift !== undefined && ev.heldMs <= TAP_MAX_MS && ev.drift <= HOLD_MOVE_PX;
        return { phase: 'idle', effect: slowTap ? 'closeTap' : 'release' };
      }
      if (ev.type === 'cancel') return { phase: 'idle', effect: 'close' };
      return stay;
    case 'pan':
      if (ev.type === 'down' && ev.pointers >= 2) return { phase: 'pinch', effect: 'none' };
      if ((ev.type === 'up' && ev.pointers === 0) || ev.type === 'cancel') return { phase: 'idle', effect: 'none' };
      return stay;
    case 'pinch':
      if (ev.type === 'up' && ev.pointers === 1) return { phase: 'pan', effect: 'none' };
      if ((ev.type === 'up' && ev.pointers === 0) || ev.type === 'cancel') return { phase: 'idle', effect: 'none' };
      return stay;
  }
}

/**
 * Which petal a finger is on. `d` is the finger minus the climb's centre; `centres` are the petals' middles as
 * offsets from the climb (PetalLayout.petals[i].centre); `enabled[i]` false means that petal cannot be picked.
 * Null inside CANCEL_PX, when the nearest petal's middle is more than PETAL_REACH_PX away, or when it is disabled.
 */
export function pickPetal(d: Pt, centres: Pt[], enabled: boolean[]): number | null {
  if (Math.hypot(d[0], d[1]) < CANCEL_PX) return null;
  let best = -1;
  let bestDist = Infinity;
  centres.forEach((c, i) => {
    const dist = Math.hypot(d[0] - c[0], d[1] - c[1]);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  });
  if (best < 0 || bestDist > PETAL_REACH_PX || !enabled[best]) return null;
  return best;
}
