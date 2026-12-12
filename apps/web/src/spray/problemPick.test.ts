import { checkRoles, type SprayRole } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, initPick, loadDropped, pick, pickCounts, pickProblem, pickedHolds, type PickAction, type PickState } from './problemPick';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const run = (actions: PickAction[], from: PickState = initPick()): PickState => actions.reduce(pick, from);
const tap = (n: number, t = 0): PickAction => ({ type: 'tap', id: id(n), t });
const roleOf = (s: PickState, n: number) => s.roles.get(id(n));

describe('pick: numbered holds', () => {
  const on: PickAction = { type: 'number', on: true };
  const nums = (s: PickState) => pickedHolds(s).map((h) => [h.h, h.n]);
  it('leaves n off altogether until Number the holds is on', () => {
    expect(pickedHolds(run([tap(1, 0)]))).toEqual([{ h: id(1), r: 'hand' }]);
  });
  it('numbers in tap order, whether the switch was on before or after the taps', () => {
    expect(nums(run([tap(3, 0), tap(1, 1000), on, tap(2, 2000)]))).toEqual([[id(3), 1], [id(1), 2], [id(2), 3]]);
  });
  it('removing renumbers with no gaps, and a hold picked again goes to the end', () => {
    const s = run([on, tap(1, 0), tap(2, 1000), tap(3, 2000), tap(1, 3000)]);
    expect(nums(s)).toEqual([[id(2), 1], [id(3), 2]]);
    expect(nums(pick(s, tap(1, 4000)))).toEqual([[id(2), 1], [id(3), 2], [id(1), 3]]);
    expect(nums(pick(s, { type: 'drop', ids: [id(2)] }))).toEqual([[id(3), 1]]);
  });
  it('a change of role keeps the number, and so does a double-tap to a foot', () => {
    const s = run([on, tap(1, 0), tap(2, 1000), { type: 'active', role: 'finish' }, tap(1, 2000)]);
    expect(nums(s)).toEqual([[id(1), 1], [id(2), 2]]);
    expect(nums(run([tap(1, 2100)], s))).toEqual([[id(1), 1], [id(2), 2]]);
  });
  it('loads saved numbers in their order with the switch on', () => {
    const s = run([{ type: 'load', holds: [{ id: id(1), role: 'start', removed: false, n: 2 }, { id: id(2), role: 'finish', removed: false, n: 1 }] }]);
    expect(s.numbered).toBe(true);
    expect(nums(s)).toEqual([[id(2), 1], [id(1), 2]]);
    expect(run([{ type: 'load', holds: [{ id: id(1), role: 'start', removed: false }] }], s).numbered).toBe(false);
  });
});

describe('pick: taps', () => {
  it('starts empty with hand active', () => {
    const s = initPick();
    expect(s.roles.size).toBe(0);
    expect(s.active).toBe('hand');
    expect(s.chosen).toBeNull();
    expect(s.last).toBeNull();
    expect(s.notice).toBeNull();
  });
  it('a tap gives the active role and a second tap (later than a double-tap) removes it', () => {
    const a = run([tap(1, 0)]);
    expect(roleOf(a, 1)).toBe('hand');
    const b = pick(a, tap(1, 1000));
    expect(b.roles.size).toBe(0);
  });
  it('a tap on a hold with another role changes it to the active role', () => {
    const s = run([{ type: 'active', role: 'finish' }, tap(1, 0)]);
    expect(roleOf(s, 1)).toBe('finish');
    const t = run([{ type: 'setRole', id: id(2), role: 'hand' }, { type: 'active', role: 'finish' }, tap(2, 0)]);
    expect(roleOf(t, 2)).toBe('finish');
  });
  it('active start: two starts, the third is refused with a notice and the roles are untouched', () => {
    const two = run([{ type: 'active', role: 'start' }, tap(1, 0), tap(2, 1000)]);
    expect(pickCounts(two).start).toBe(2);
    const three = pick(two, tap(3, 2000));
    expect(three.roles).toBe(two.roles);
    expect(three.notice).toBe('start_full');
    expect(pick(three, { type: 'active', role: 'hand' }).notice).toBeNull();
  });
  it('a third finish is refused', () => {
    const s = run([{ type: 'active', role: 'finish' }, tap(1, 0), tap(2, 1000), tap(3, 2000)]);
    expect(pickCounts(s).finish).toBe(2);
    expect(s.notice).toBe('finish_full');
  });
  it('turning a start into a finish is allowed even when starts are full', () => {
    const s = run([{ type: 'active', role: 'start' }, tap(1, 0), tap(2, 1000), { type: 'active', role: 'finish' }, tap(1, 5000)]);
    expect(roleOf(s, 1)).toBe('finish');
    expect(pickCounts(s).start).toBe(1);
  });
  it('a 61st hold is refused', () => {
    const sixty = run(Array.from({ length: 60 }, (_, i) => tap(i + 1, i * 1000)));
    expect(sixty.roles.size).toBe(60);
    const s = pick(sixty, tap(61, 99_000));
    expect(s.roles.size).toBe(60);
    expect(s.notice).toBe('too_many');
  });
});

describe('pick: double-tap', () => {
  it('two taps within 349 ms on the same hold make a foot, equal to one setRole from before', () => {
    const before = run([tap(1, 0)]);
    const twice = run([tap(4, 10_000), tap(4, 10_000 + DOUBLE_TAP_MS - 1)], before);
    const direct = pick(before, { type: 'setRole', id: id(4), role: 'foot' });
    expect(twice).toEqual(direct);
    expect(roleOf(twice, 4)).toBe('foot');
  });
  it('the same two taps 351 ms apart pick, then unpick', () => {
    const s = run([tap(4, 10_000), tap(4, 10_000 + DOUBLE_TAP_MS + 1)]);
    expect(s.roles.size).toBe(0);
  });
  it('a double-tap on a start hold makes it a foot', () => {
    const s = run([{ type: 'active', role: 'start' }, tap(1, 0), tap(1, 100)]);
    expect(roleOf(s, 1)).toBe('foot');
    expect(pickCounts(s).start).toBe(0);
  });
  it('a double-tap still gives a foot when starts are full (the first tap was refused)', () => {
    const full = run([{ type: 'active', role: 'start' }, tap(1, 0), tap(2, 1000)]);
    const s = run([tap(3, 5000), tap(3, 5100)], full);
    expect(roleOf(s, 3)).toBe('foot');
    expect(s.notice).toBeNull();
  });
  it('a double-tap past 60 holds is refused', () => {
    const sixty = run(Array.from({ length: 60 }, (_, i) => tap(i + 1, i * 1000)));
    const s = run([tap(61, 100_000), tap(61, 100_100)], sixty);
    expect(s.roles.size).toBe(60);
    expect(s.notice).toBe('too_many');
  });
  it('a third quick tap starts over instead of chaining', () => {
    const s = run([tap(1, 0), tap(1, 100), tap(1, 200)]);
    expect(roleOf(s, 1)).toBe('hand');
  });
  it('taps on different holds are never a double-tap', () => {
    const s = run([tap(1, 0), tap(2, 100)]);
    expect(roleOf(s, 1)).toBe('hand');
    expect(roleOf(s, 2)).toBe('hand');
  });
});

describe('pick: drop', () => {
  it('removes the named holds, clears chosen if it was one, and leaves the rest', () => {
    const s = run([{ type: 'active', role: 'start' }, tap(1, 0), { type: 'active', role: 'hand' }, tap(2, 1000), tap(3, 2000), { type: 'choose', id: id(2) }]);
    const d = pick(s, { type: 'drop', ids: [id(2), id(9)] });
    expect([...d.roles.keys()]).toEqual([id(1), id(3)]);
    expect(d.chosen).toBeNull();
    expect(d.last).toBeNull();
  });
  it('is the same state when nothing is named or none is picked', () => {
    const s = run([tap(1, 0)]);
    expect(pick(s, { type: 'drop', ids: [] })).toBe(s);
    expect(pick(s, { type: 'drop', ids: [id(9)] })).toBe(s);
  });
});

describe('pick: the picker and load', () => {
  it('choose and setRole work from the keyboard path, with the same limits', () => {
    let s = run([{ type: 'choose', id: id(7) }, { type: 'setRole', id: id(7), role: 'start' }]);
    expect(s.chosen).toBe(id(7));
    expect(roleOf(s, 7)).toBe('start');
    s = run([{ type: 'setRole', id: id(8), role: 'start' }, { type: 'setRole', id: id(9), role: 'start' }], s);
    const refused = pick(s, { type: 'setRole', id: id(10), role: 'start' });
    expect(refused.notice).toBe('start_full');
    expect(refused.roles).toBe(s.roles);
    expect(pick(s, { type: 'setRole', id: id(7), role: null }).roles.has(id(7))).toBe(false);
  });
  it('load drops removed holds and loadDropped counts them', () => {
    const holds = [
      { id: id(1), role: 'start' as SprayRole, removed: false },
      { id: id(2), role: 'foot' as SprayRole, removed: true },
      { id: id(3), role: 'finish' as SprayRole, removed: false },
    ];
    const s = pick(initPick(), { type: 'load', holds });
    expect([...s.roles.keys()]).toEqual([id(1), id(3)]);
    expect(loadDropped(holds)).toBe(1);
    expect(loadDropped([])).toBe(0);
  });
  it('pickedHolds, pickCounts and pickProblem mirror checkRoles', () => {
    const s = run([{ type: 'active', role: 'start' }, tap(1, 0), { type: 'active', role: 'finish' }, tap(2, 1000)]);
    expect(pickedHolds(s)).toEqual([{ h: id(1), r: 'start' }, { h: id(2), r: 'finish' }]);
    expect(pickCounts(s)).toEqual({ start: 1, hand: 0, foot: 0, finish: 1 });
    expect(pickProblem(s)).toBeNull();
    expect(pickProblem(initPick())).toBe('too_few');
    expect(pickProblem(run([tap(1, 0), tap(2, 1000)]))).toBe('no_start');
    const noFinish = run([{ type: 'active', role: 'start' }, tap(1, 0), { type: 'active', role: 'hand' }, tap(2, 1000)]);
    expect(pickProblem(noFinish)).toBe('no_finish');
    expect(pickProblem(noFinish)).toBe(checkRoles(pickedHolds(noFinish)));
  });
});
