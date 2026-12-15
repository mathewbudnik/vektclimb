// Plan a day's card for a zone filled from the gym's curve (auto pool, Task 2).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterColor, SetterDay } from '@vekt/shared';
import type { DayWall } from '../board/board';
import type { Counts } from '../plan';
import { daySpread, planFill, startsFromCurve } from '../autoPlan';
import { AutoCard, afterLine, markOf, reasonLine } from './AutoCard';

const TARGETS = { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 2 };
const colour = (id: string, sort: number): SetterColor => ({ id, name: id, hex: '#376bfb', hex2: null, gradeStart: null, gradeEnd: null, sort, family: 'cool' });
const COLOURS = [colour('red', 1), colour('blue', 2), colour('purple', 3)];
const wall = (over: Partial<DayWall> & { id: string }): DayWall => ({
  name: `Zone ${over.id}`,
  structure: 'Comp Wall',
  wallOrder: 1,
  stretchSize: 6,
  targets: null,
  stretches: [],
  set: null,
  otherPending: null,
  live: [],
  ageDays: null,
  rotationWeeks: 8,
  ...over,
});
const day = (walls: DayWall[]): SetterDay => ({
  date: '2026-12-10', rev: '0', me: 'j', targets: TARGETS, maxGrade: 10, walls, colors: COLOURS, clashes: [], staff: [], names: {}, warnings: [],
});

// Six climbs: V4 ×2 (red, blue), V5, V7, V2, V3.
const SIX: Counts = { red: { '4': 1, '2': 1 }, blue: { '4': 1, '5': 1 }, purple: { '7': 1, '3': 1 } };
const NEED = { '4': 3, '5': 1, '7': 1 };
const noop = () => undefined;
const card = (over: Partial<Parameters<typeof AutoCard>[0]> = {}) =>
  renderToStaticMarkup(
    <AutoCard size={6} onSize={noop} counts={SIX} colors={COLOURS} need={NEED} after={{ '4': 5 }} targets={TARGETS} edited={false} onEdit={noop} onRefill={noop} {...over}>
      <div data-grid="yes">grid</div>
    </AutoCard>,
  );

describe('AutoCard', () => {
  it('reads "6 climbs" with a stepper (the wall is named by the heading above it)', () => {
    const html = card();
    expect(html).toContain('>6 climbs</h3>');
    expect(html).not.toContain('Zone 6');
    expect(html).toContain('aria-label="Fewer climbs"');
    expect(html).toContain('aria-label="More climbs"');
  });

  it('shows one chip per climb, by grade', () => {
    const html = card();
    expect(html.match(/<li/g)).toHaveLength(6);
    const grades = [...html.matchAll(/<span aria-hidden="true">(V\d+)<\/span>/g)].map((m) => m[1]);
    expect(grades).toEqual(['V2', 'V3', 'V4', 'V4', 'V5', 'V7']);
  });

  it('says which short grades it refills', () => {
    expect(card()).toContain('Refills V4 (3 short), V5 and V7.');
  });

  it('on an edited card offers Refill from curve and no reason', () => {
    const html = card({ edited: true });
    expect(html).toContain('Refill from curve');
    expect(html).toContain('Edited');
    expect(html).not.toContain('Refills');
  });

  it('names a wall already planned as such, not Edited, and still offers Refill from curve', () => {
    const html = card({ edited: true, mark: 'Already planned' });
    expect(html).toContain('Already planned');
    expect(html).not.toContain('Edited');
    expect(html).toContain('Refill from curve');
  });

  it('hides the grid until it is shown', () => {
    expect(card()).not.toContain('data-grid');
    expect(card()).toContain('Change counts');
    expect(card({ showGrid: true })).toContain('data-grid');
  });
});

describe('reasonLine', () => {
  it('lists the short grades this zone got, in grade order', () => {
    expect(reasonLine({ red: { '7': 1, '4': 1 } }, { '4': 3, '7': 1, '9': 2 })).toBe('Refills V4 (3 short) and V7.');
    expect(reasonLine({ red: { '5': 1 } }, { '5': 2 })).toBe('Refills V5 (2 short).');
  });
  it('says the gym is on its curve when this zone refills nothing short', () => {
    expect(reasonLine({ red: { '3': 2 } }, { '4': 3 })).toBe('The gym is on its curve. These follow its shape.');
  });
});

describe('afterLine', () => {
  it('is on target, or the gaps the day leaves', () => {
    expect(afterLine(TARGETS, { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 2 })).toBe('Gym after this day: on target.');
    expect(afterLine(TARGETS, { '0': 2, '1': 3, '2': 4, '3': 6, '4': 7, '5': 6, '6': 4, '7': 3, '8': 5 })).toMatch(/^Gym after this day: .*at V8\.$/);
  });
});

describe('planFill', () => {
  const walls = [wall({ id: 'a', wallOrder: 1 }), wall({ id: 'b', wallOrder: 2 }), wall({ id: 'r', wallOrder: 3, live: [{ id: 'x', colorId: 'red', grade: 12 }] as DayWall['live'] })];
  const isRope = (id: string) => id === 'r';

  it('is null on a gym with no curve', () => {
    expect(planFill({ ...day(walls), targets: null }, { a: {} }, new Set(['a']), { a: 6 }, isRope)).toBeNull();
  });

  it('fills auto zones and leaves a hand-edited zone as it is, counting it as standing', () => {
    const edited: Counts = { red: { '4': 3 } };
    const one = planFill(day(walls), { a: edited }, new Set(), {}, isRope)!;
    expect(one.counts.a).toEqual(edited);
    const two = planFill(day(walls), { a: edited, b: {} }, new Set(['b']), { b: 6 }, isRope)!;
    expect(two.counts.a).toEqual(edited);
    expect(Object.values(two.counts.b!).flatMap((r) => Object.values(r)).reduce((x, n) => x + n, 0)).toBe(6);
    expect(two.after['4']).toBeGreaterThanOrEqual(3);
    expect(two.after['12']).toBeUndefined(); // the rope wall's climbs stay out of the boulder curve
  });

  it('is null until the ropes read is in, so no wall is filled or counted as a boulder', () => {
    expect(planFill(day(walls), { a: {} }, new Set(['a']), { a: 6 }, null)).toBeNull();
  });

  it('treats a rope wall in auto as hand-entered', () => {
    const fill = planFill(day(walls), { r: { red: { '12': 1 } } }, new Set(['r']), { r: 6 }, isRope)!;
    expect(fill.counts.r).toEqual({ red: { '12': 1 } });
  });
});

describe('a wall with a saved plan', () => {
  const planned = { id: 'p', setId: 's', wallId: '6', colorId: 'red', grade: 4, stripped: false } as unknown as NonNullable<DayWall['set']>['climbs'][number];
  const onThisDay = wall({ id: '6', set: { status: 'pending', climbs: [planned] } as unknown as DayWall['set'] });
  const onAnother = wall({ id: '6', otherPending: { setDate: 1, climbs: [planned] } as unknown as DayWall['otherPending'] });

  it('starts from its saved counts, not the curve', () => {
    expect(startsFromCurve(onThisDay)).toBe(false);
    expect(startsFromCurve(onAnother)).toBe(false);
    expect(startsFromCurve(wall({ id: '6' }))).toBe(true);
  });

  it('is marked Already planned until its counts change, then Edited', () => {
    expect(markOf(onThisDay, { red: { '4': 1 } })).toBe('Already planned');
    expect(markOf(onAnother, { red: { '4': 1 } })).toBe('Already planned');
    expect(markOf(onThisDay, { red: { '4': 2 } })).toBe('Edited');
    expect(markOf(wall({ id: '6' }), {})).toBe('Edited');
  });
});

describe('daySpread (The day drawer)', () => {
  const walls = [wall({ id: 'a', wallOrder: 1, live: [{ id: 'l', colorId: 'red', grade: 3 }] as DayWall['live'] }), wall({ id: 'b', wallOrder: 2 })];
  const planned = { '4': 6 };

  it('with a curve, compares the gym after the day, the same numbers as the card', () => {
    const fill = planFill(day(walls), { b: {} }, new Set(['b']), { b: 6 }, () => false)!;
    expect(daySpread(fill, planned, false)).toBe(fill.after);
    expect(afterLine(TARGETS, daySpread(fill, planned, false))).toBe(afterLine(TARGETS, fill.after));
  });

  it('with no curve, or on a rope day, keeps the day’s own planned climbs', () => {
    expect(daySpread(null, planned, false)).toBe(planned);
    const fill = planFill(day(walls), { b: {} }, new Set(['b']), { b: 6 }, () => false)!;
    expect(daySpread(fill, planned, true)).toBe(planned);
  });
});
