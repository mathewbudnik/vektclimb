// Pointer events in, intents out. A pure state machine: the viewer feeds it down/move/up/cancel and acts on what comes back.
// One finger on empty photo pans, or taps if it lifts within TAP_SLOP_PX and TAP_MS (Edit only). One finger on the selected hold's
// body drags it, on a point handle drags the point. Two fingers always pinch, cancel any drag, and nothing else happens until every
// finger is up. View mode never taps or drags.
import type { Pt } from '@vekt/shared';

export type Mode = 'view' | 'edit';
export type Target =
  | { kind: 'empty' }
  | { kind: 'hold'; id: string; selected: boolean }
  | { kind: 'point'; id: string; index: number }
  | { kind: 'mid'; id: string; index: number };
export type PointerIn = { type: 'down' | 'move' | 'up' | 'cancel'; id: number; x: number; y: number; t: number; target?: Target };
export type Intent =
  | { kind: 'tap'; at: Pt; target: Target }
  | { kind: 'pan'; dx: number; dy: number }
  | { kind: 'pinch'; a0: Pt; b0: Pt; a1: Pt; b1: Pt }
  | { kind: 'dragHold'; id: string; dx: number; dy: number; done: boolean }
  | { kind: 'dragPoint'; id: string; index: number; at: Pt; done: boolean }
  | { kind: 'cancelDrag' };

export const TAP_SLOP_PX = 8;
export const TAP_MS = 500;

type Finger = { id: number; x: number; y: number; x0: number; y0: number };
type Phase = 'idle' | 'press' | 'pan' | 'dragHold' | 'dragPoint' | 'pinch' | 'dead';
export type GestureState = {
  readonly phase: Phase;
  readonly fingers: readonly Finger[];
  readonly t0: number;
  readonly target: Target;
  readonly last: Pt;
};

const EMPTY: Target = { kind: 'empty' };
export const initialGesture: GestureState = { phase: 'idle', fingers: [], t0: 0, target: EMPTY, last: [0, 0] };

const pt = (f: Finger): Pt => [f.x, f.y];
const pinchOf = (s: GestureState): Intent => {
  const [a, b] = s.fingers as [Finger, Finger];
  return { kind: 'pinch', a0: [a.x0, a.y0], b0: [b.x0, b.y0], a1: pt(a), b1: pt(b) };
};

function release(s: GestureState, id: number): GestureState {
  const fingers = s.fingers.filter((f) => f.id !== id);
  return fingers.length === 0 ? initialGesture : { ...s, phase: 'dead', fingers };
}

export function step(s: GestureState, e: PointerIn, mode: Mode): { state: GestureState; intents: Intent[] } {
  const none = (state: GestureState) => ({ state, intents: [] as Intent[] });
  const known = s.fingers.find((f) => f.id === e.id);

  if (e.type === 'down') {
    if (known) return none(s);
    const f: Finger = { id: e.id, x: e.x, y: e.y, x0: e.x, y0: e.y };
    if (s.fingers.length === 0) {
      return none({ phase: 'press', fingers: [f], t0: e.t, target: mode === 'edit' ? (e.target ?? EMPTY) : EMPTY, last: [e.x, e.y] });
    }
    if (s.phase === 'dead') return none({ ...s, fingers: [...s.fingers, f] });
    if (s.fingers.length >= 2) return none(s);
    // The second finger: whatever the first was doing, it is a pinch now. The pinch starts where both fingers are at this moment.
    const first = s.fingers[0]!;
    const fingers = [{ ...first, x0: first.x, y0: first.y }, f];
    const next: GestureState = { ...s, phase: 'pinch', fingers };
    const cancel: Intent[] = s.phase === 'dragHold' || s.phase === 'dragPoint' ? [{ kind: 'cancelDrag' }] : [];
    return { state: next, intents: [...cancel, pinchOf(next)] };
  }

  if (!known) return none(s);

  if (e.type === 'cancel') {
    const intents: Intent[] = s.phase === 'dragHold' || s.phase === 'dragPoint' ? [{ kind: 'cancelDrag' }] : [];
    return { state: release(s, e.id), intents };
  }

  const fingers = s.fingers.map((f) => (f.id === e.id ? { ...f, x: e.x, y: e.y } : f));
  const me = fingers.find((f) => f.id === e.id)!;
  const moved = Math.hypot(me.x - me.x0, me.y - me.y0) > TAP_SLOP_PX;

  if (e.type === 'move') {
    const base = { ...s, fingers };
    if (s.phase === 'pinch') return { state: base, intents: [pinchOf(base)] };
    if (s.phase === 'dead' || s.phase === 'idle') return none(base);
    if (s.phase === 'press') {
      if (!moved) return none(base);
      const t = s.target;
      if (t.kind === 'hold' && t.selected) return { state: { ...base, phase: 'dragHold' }, intents: [{ kind: 'dragHold', id: t.id, dx: me.x - me.x0, dy: me.y - me.y0, done: false }] };
      if (t.kind === 'point') return { state: { ...base, phase: 'dragPoint' }, intents: [{ kind: 'dragPoint', id: t.id, index: t.index, at: [e.x, e.y], done: false }] };
      return { state: { ...base, phase: 'pan', last: [e.x, e.y] }, intents: [{ kind: 'pan', dx: e.x - s.last[0], dy: e.y - s.last[1] }] };
    }
    if (s.phase === 'pan') return { state: { ...base, last: [e.x, e.y] }, intents: [{ kind: 'pan', dx: e.x - s.last[0], dy: e.y - s.last[1] }] };
    if (s.phase === 'dragHold' && s.target.kind === 'hold') return { state: base, intents: [{ kind: 'dragHold', id: s.target.id, dx: me.x - me.x0, dy: me.y - me.y0, done: false }] };
    if (s.phase === 'dragPoint' && s.target.kind === 'point') return { state: base, intents: [{ kind: 'dragPoint', id: s.target.id, index: s.target.index, at: [e.x, e.y], done: false }] };
    return none(base);
  }

  // up
  const after = release({ ...s, fingers }, e.id);
  if (s.phase === 'dragHold' && s.target.kind === 'hold') return { state: after, intents: [{ kind: 'dragHold', id: s.target.id, dx: me.x - me.x0, dy: me.y - me.y0, done: true }] };
  if (s.phase === 'dragPoint' && s.target.kind === 'point') return { state: after, intents: [{ kind: 'dragPoint', id: s.target.id, index: s.target.index, at: [e.x, e.y], done: true }] };
  if (s.phase === 'press' && mode === 'edit' && !moved && e.t - s.t0 <= TAP_MS) return { state: after, intents: [{ kind: 'tap', at: [e.x, e.y], target: s.target }] };
  return { state: after, intents: [] };
}
