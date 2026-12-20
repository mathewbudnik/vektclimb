import { describe, expect, it } from 'vitest';
import { editJob, holderOf, type JobDoc, type JobEdit } from './setterJobs';

const spot = (n: number, grade: number | null = null, colorId: string | null = null) => ({ id: `s${n}`, wallId: 'w', order: n, pin: [n, 0] as [number, number], grade, colorId });
const strip = (o: Partial<JobDoc> = {}): JobDoc => ({ kind: 'strip', down: ['c1'], setters: 2, spots: Array.from({ length: 8 }, (_, i) => spot(i)), who: [null, null], ...o });
const ok = (d: JobDoc, e: JobEdit, me = 'a', admin = false) => {
  const r = editJob(d, e, me, admin);
  if ('error' in r) throw new Error(r.error);
  return r.doc;
};

describe('editJob', () => {
  it('gives an open section to the first who asks and names them to the next', () => {
    const d = ok(strip(), { op: 'claim', section: 1 });
    expect(d.who).toEqual([null, 'a']);
    expect(editJob(d, { op: 'claim', section: 1 }, 'b')).toEqual({ error: 'taken', holder: 'a' });
    expect(ok(d, { op: 'claim', section: 1 })).toEqual(d);
  });

  it('lets only the holder set a boulder, and changes only what was tapped', () => {
    const d = ok(strip(), { op: 'claim', section: 0 });
    const g = ok(d, { op: 'set', id: 's1', grade: 14 });
    expect(ok(g, { op: 'set', id: 's1', colorId: 'red' }).spots[1]).toMatchObject({ grade: 14, colorId: 'red' });
    expect(editJob(d, { op: 'set', id: 's1', grade: 2 }, 'b')).toEqual({ error: 'taken', holder: 'a' });
    expect(editJob(d, { op: 'set', id: 's5', grade: 2 }, 'a')).toEqual({ error: 'not_yours' });
  });

  it('swaps grade and color but not places, and the same swap undoes it', () => {
    const d = strip({ who: ['a', null], spots: strip().spots.map((s, i) => (i === 0 ? { ...s, grade: 3, colorId: 'red' } : s)) });
    const s = ok(d, { op: 'swap', a: 's0', b: 's3', first: { grade: 3, colorId: 'red' } });
    expect(ok(s, { op: 'swap', a: 's0', b: 's3', first: { grade: 3, colorId: 'red' } })).toEqual(s); // sent twice
    expect(s.spots[3]).toMatchObject({ id: 's3', order: 3, grade: 3, colorId: 'red' });
    expect(ok(s, { op: 'swap', a: 's0', b: 's3', first: { grade: null, colorId: null } })).toEqual(d);
  });

  it('gives a section up with or without its boulders, and undo brings them back', () => {
    const d = ok(ok(strip(), { op: 'claim', section: 0 }), { op: 'set', id: 's2', grade: 5 });
    expect(ok(d, { op: 'release', section: 0, clear: false }).spots[2]!.grade).toBe(5);
    const gone = ok(d, { op: 'release', section: 0, clear: true });
    expect(gone.spots[2]!.grade).toBeNull();
    expect(ok(gone, { op: 'claim', section: 0, spots: [{ id: 's2', grade: 5, colorId: null }] })).toEqual(d);
    expect(editJob(d, { op: 'release', section: 0, clear: true }, 'b')).toEqual({ error: 'taken', holder: 'a' });
    expect(ok(d, { op: 'release', section: 0, clear: false }, 'boss', true).who[0]).toBeNull();
  });

  it('resizes only before anyone starts', () => {
    const e: JobEdit = { op: 'resize', setters: 3, spots: Array.from({ length: 12 }, (_, i) => spot(i)) };
    expect(ok(strip(), e).who).toHaveLength(3);
    expect(editJob(strip({ who: ['a', null] }), e, 'a')).toEqual({ error: 'started' });
  });

  it('adds and takes off boulders of a fill, each held by whoever added it', () => {
    const f: JobDoc = { kind: 'fill', down: [], setters: 1, spots: [spot(0)], who: ['a'] };
    const two = ok(f, { op: 'add', spot: spot(1) }, 'b');
    expect([holderOf(two, 0), holderOf(two, 1)]).toEqual(['a', 'b']);
    expect(editJob(two, { op: 'remove', id: 's1' }, 'a')).toEqual({ error: 'taken', holder: 'b' });
    expect(ok(two, { op: 'remove', id: 's1' }, 'b')).toEqual(f);
  });
});
