import { describe, expect, it } from 'vitest';
import { TAP_MS, TAP_SLOP_PX, initialGesture, step, type GestureState, type Intent, type Mode, type PointerIn, type Target } from './gesture';

const empty: Target = { kind: 'empty' };
function run(mode: Mode, events: PointerIn[]): Intent[] {
  let s: GestureState = initialGesture;
  const out: Intent[] = [];
  for (const e of events) {
    const r = step(s, e, mode);
    s = r.state;
    out.push(...r.intents);
  }
  return out;
}
const ev = (type: PointerIn['type'], id: number, x: number, y: number, t: number, target?: Target): PointerIn => ({ type, id, x, y, t, ...(target ? { target } : {}) });
const kinds = (xs: Intent[]) => xs.map((i) => i.kind);

describe('constants', () => {
  it('are the rulings', () => {
    expect(TAP_SLOP_PX).toBe(8);
    expect(TAP_MS).toBe(500);
  });
});

describe('edit mode, one finger', () => {
  it('a quick short press on empty photo is a tap', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0, empty), ev('move', 1, 103, 104, 50), ev('up', 1, 103, 104, 300)]);
    expect(kinds(out)).toEqual(['tap']);
    expect(out[0]).toMatchObject({ kind: 'tap', at: [103, 104], target: empty });
  });
  it('9 px away is a pan and no tap', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0, empty), ev('move', 1, 109, 100, 50), ev('up', 1, 109, 100, 100)]);
    expect(kinds(out)).toEqual(['pan']);
    expect(out[0]).toMatchObject({ dx: 9, dy: 0 });
  });
  it('the pan keeps going with the finger, in steps', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0), ev('move', 1, 120, 100, 20), ev('move', 1, 130, 110, 40), ev('up', 1, 130, 110, 60)]);
    expect(out).toEqual([
      { kind: 'pan', dx: 20, dy: 0 },
      { kind: 'pan', dx: 10, dy: 10 },
    ]);
  });
  it('held still for 600 ms is not a tap', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0, empty), ev('up', 1, 100, 100, 600)]);
    expect(out).toEqual([]);
  });
  it('a tap carries the hold, point or mid target it began on', () => {
    for (const target of [{ kind: 'hold', id: 'h', selected: false }, { kind: 'point', id: 'h', index: 2 }, { kind: 'mid', id: 'h', index: 1 }] as Target[]) {
      const out = run('edit', [ev('down', 1, 10, 10, 0, target), ev('up', 1, 10, 10, 100)]);
      expect(out).toEqual([{ kind: 'tap', at: [10, 10], target }]);
    }
  });
  it('a press on the selected hold then 20 px is a hold drag with that delta, and done on release', () => {
    const target: Target = { kind: 'hold', id: 'h1', selected: true };
    const out = run('edit', [ev('down', 1, 100, 100, 0, target), ev('move', 1, 120, 100, 30), ev('up', 1, 120, 100, 60)]);
    expect(out).toEqual([
      { kind: 'dragHold', id: 'h1', dx: 20, dy: 0, done: false },
      { kind: 'dragHold', id: 'h1', dx: 20, dy: 0, done: true },
    ]);
  });
  it('a press on an unselected hold then 20 px is a pan', () => {
    const target: Target = { kind: 'hold', id: 'h1', selected: false };
    const out = run('edit', [ev('down', 1, 100, 100, 0, target), ev('move', 1, 120, 100, 30), ev('up', 1, 120, 100, 60)]);
    expect(kinds(out)).toEqual(['pan']);
  });
  it('a press on a point handle drags the point to where the finger is', () => {
    const target: Target = { kind: 'point', id: 'h1', index: 3 };
    const out = run('edit', [ev('down', 1, 100, 100, 0, target), ev('move', 1, 130, 90, 30), ev('up', 1, 131, 91, 60)]);
    expect(out).toEqual([
      { kind: 'dragPoint', id: 'h1', index: 3, at: [130, 90], done: false },
      { kind: 'dragPoint', id: 'h1', index: 3, at: [131, 91], done: true },
    ]);
  });
  it('a press on a point handle that never leaves its slop is a tap, not a drag', () => {
    const target: Target = { kind: 'point', id: 'h1', index: 3 };
    expect(kinds(run('edit', [ev('down', 1, 100, 100, 0, target), ev('move', 1, 103, 100, 20), ev('up', 1, 103, 100, 60)]))).toEqual(['tap']);
  });
});

describe('two fingers', () => {
  it('a second finger during a one-finger press is a pinch, and lifting the first afterwards is no tap', () => {
    const out = run('edit', [
      ev('down', 1, 100, 100, 0, empty),
      ev('down', 2, 200, 100, 40, empty),
      ev('move', 2, 240, 100, 80),
      ev('up', 1, 100, 100, 120),
      ev('up', 2, 240, 100, 140),
    ]);
    expect(kinds(out)).not.toContain('tap');
    expect(kinds(out)).toContain('pinch');
    const last = out.filter((i) => i.kind === 'pinch').at(-1);
    expect(last).toMatchObject({ a0: [100, 100], b0: [200, 100], a1: [100, 100], b1: [240, 100] });
  });
  it('a second finger during a hold drag cancels the drag, then pinches', () => {
    const out = run('edit', [
      ev('down', 1, 100, 100, 0, { kind: 'hold', id: 'h', selected: true }),
      ev('move', 1, 130, 100, 20),
      ev('down', 2, 200, 100, 40),
      ev('move', 2, 220, 100, 60),
    ]);
    expect(kinds(out)).toEqual(['dragHold', 'cancelDrag', 'pinch', 'pinch']);
  });
  it('after a pinch the remaining finger does not pan or tap until everything is lifted', () => {
    const out = run('edit', [
      ev('down', 1, 100, 100, 0),
      ev('down', 2, 200, 100, 10),
      ev('up', 2, 200, 100, 20),
      ev('move', 1, 160, 100, 30),
      ev('up', 1, 160, 100, 40),
    ]);
    expect(kinds(out)).toEqual(['pinch']);
    // and a fresh press works again
    const again = run('edit', [ev('down', 1, 0, 0, 0), ev('down', 2, 9, 9, 1), ev('up', 1, 0, 0, 2), ev('up', 2, 9, 9, 3), ev('down', 3, 50, 50, 100, empty), ev('up', 3, 50, 50, 150)]);
    expect(kinds(again).at(-1)).toBe('tap');
  });
  it('a third finger is ignored', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0), ev('down', 2, 200, 100, 5), ev('down', 3, 300, 100, 6), ev('move', 3, 330, 100, 7)]);
    expect(kinds(out)).toEqual(['pinch']);
  });
});

describe('cancel', () => {
  it('pointercancel mid-drag is cancelDrag', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0, { kind: 'point', id: 'h', index: 0 }), ev('move', 1, 130, 100, 20), ev('cancel', 1, 130, 100, 30)]);
    expect(kinds(out)).toEqual(['dragPoint', 'cancelDrag']);
  });
  it('pointercancel of a plain press does nothing, and the next press works', () => {
    const out = run('edit', [ev('down', 1, 100, 100, 0, empty), ev('cancel', 1, 100, 100, 30), ev('down', 2, 10, 10, 100, empty), ev('up', 2, 10, 10, 150)]);
    expect(kinds(out)).toEqual(['tap']);
  });
});

describe('view mode', () => {
  it('gives pan and pinch only, never a tap or a drag', () => {
    const targets: Target[] = [empty, { kind: 'hold', id: 'h', selected: true }, { kind: 'point', id: 'h', index: 0 }];
    for (const target of targets) {
      expect(run('view', [ev('down', 1, 100, 100, 0, target), ev('up', 1, 100, 100, 100)])).toEqual([]);
      expect(kinds(run('view', [ev('down', 1, 100, 100, 0, target), ev('move', 1, 140, 100, 20), ev('up', 1, 140, 100, 40)]))).toEqual(['pan']);
      const pinch = run('view', [ev('down', 1, 100, 100, 0, target), ev('down', 2, 200, 100, 10, target), ev('move', 2, 230, 100, 20)]);
      expect(new Set(kinds(pinch))).toEqual(new Set(['pinch']));
    }
  });
});
