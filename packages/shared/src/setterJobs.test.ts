import { describe, expect, it } from 'vitest';
import { editJob, holderOf, swapDocs, swapStands, type JobDoc, type JobEdit } from './setterJobs';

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

  it('lets anyone set a boulder, changes only what was tapped, and leaves the section with its holder', () => {
    const d = ok(strip(), { op: 'claim', section: 0 });
    const g = ok(d, { op: 'set', id: 's1', grade: 14 });
    expect(ok(g, { op: 'set', id: 's1', colorId: 'red' }, 'b').spots[1]).toMatchObject({ grade: 14, colorId: 'red' });
    expect(ok(g, { op: 'set', id: 's1', grade: 2 }, 'b').who).toEqual(['a', null]);
    expect(ok(d, { op: 'set', id: 's5', grade: 2 }, 'b').who).toEqual(['a', null]);
    expect(editJob(d, { op: 'set', id: 'nope', grade: 2 }, 'a')).toEqual({ error: 'gone' });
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

describe('swapping two climbs', () => {
  const side = (job: string | null, id: string, order: number, wallId = 'w') => ({ job, id, wallId, order, pin: [order, 0] as [number, number] });
  const swap = { a: side('j', 's0', 0), b: side('j', 's5', 5) };

  it('moves the whole boulder and leaves the places and the sections; the way back is the same swap turned round', () => {
    const d = strip({ who: ['a', 'b'], spots: strip().spots.map((s, i) => (i === 0 ? { ...s, grade: 3, colorId: 'red' } : s)) });
    const [n] = swapDocs([d], swap);
    expect(n!.spots[5]).toEqual({ ...d.spots[5], id: 's0', grade: 3, colorId: 'red' });
    expect(n!.spots[0]).toEqual({ ...d.spots[0], id: 's5', grade: null, colorId: null });
    expect(n!.who).toEqual(['a', 'b']);
    expect(swapDocs([n!], { a: side('j', 's0', 5), b: side('j', 's5', 0) })).toEqual([d]);
  });

  it('trades between two jobs, and gives a job’s boulder the place of a climb that is in none', () => {
    const other = strip({ spots: [{ ...spot(20, 7, 'blue'), wallId: 'v' }] });
    const [x, y] = swapDocs([strip(), other], { a: side('j', 's0', 0), b: side('k', 's20', 20, 'v') });
    expect([x!.spots[0], y!.spots[0]]).toEqual([{ ...spot(0, 7, 'blue'), id: 's20' }, { ...spot(20), id: 's0', wallId: 'v' }]);
    const [z] = swapDocs([other], { a: side(null, 'c9', 9), b: side('k', 's20', 20, 'v') });
    expect(z!.spots[0]).toEqual({ id: 's20', wallId: 'w', order: 9, pin: [9, 0], grade: 7, colorId: 'blue' });
  });

  it('tells a press sent twice from a climb someone else moved', () => {
    const [at0, at5, at9] = [0, 5, 9].map((order) => ({ wallId: 'w', order }));
    expect(swapStands({ a: at0, b: at5 }, swap)).toBe('ready');
    expect(swapStands({ a: at5, b: at0 }, swap)).toBe('done');
    expect(swapStands({ a: at9, b: at5 }, swap)).toBe('moved');
    expect(swapStands({ a: undefined, b: at5 }, swap)).toBe('moved');
  });
});
