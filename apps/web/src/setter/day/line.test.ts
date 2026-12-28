import { describe, expect, it } from 'vitest';
import type { GymPayload, JobsRead, SetterJob } from '@vekt/shared';
import { applyChange, applyToGym } from './jobs';
import { lateJobs } from './late';
import { emptySpots, gymLine, layOut, nextMarks, orderAt, partsOf, placeAt, resized, shortNames, stretchOf, uOf, whyNot, type LineClimb, type Marks } from './line';

// Two walls of one feature in a straight run; B's climbs are numbered the other way round.
const wall = (id: string, name: string, x: number) => ({ id, name, regionId: 'r', polyline: [[x, 0], [x + 100, 0]], parts: null, zone: [[x, 0], [x + 100, 0], [x + 100, 60], [x, 60]] });
const gym = { walls: [wall('b', 'Zone 2', 100), wall('a', 'Zone 1', 0)] } as unknown as GymPayload;
const climb = (id: string, wallId: string, x: number, index: number): LineClimb => ({ id, wallId, grade: 'V1', hex: '#ff0000', pin: [x, 8], index });
const climbs = [climb('a1', 'a', 10, 0), climb('a2', 'a', 50, 1), climb('a3', 'a', 90, 2), climb('b1', 'b', 190, 0), climb('b2', 'b', 110, 1)];
const line = gymLine(gym, climbs, () => true);

describe('the line of climbs', () => {
  it('runs wall after wall, each starting where the last one ended', () => {
    const ids = line.all.map((c) => c.id).join();
    expect(['a1,a2,a3,b2,b1', 'b1,b2,a3,a2,a1']).toContain(ids);
  });

  it('marks everything between two taps, and stops at climbs already down', () => {
    const run = (a: string, b: string, gone: string[] = []) => stretchOf(line, { a, b }, new Set(gone)).map((c) => c.id).sort().join();
    expect(run('a2', 'b2')).toBe('a2,a3,b2');
    expect(run('b2', 'a2')).toBe('a2,a3,b2');
    expect(run('a1', 'b1', ['a3'])).toBe('a1,a2');
    expect(run('a2', 'a2')).toBe('a2');
  });

  it('from one climb marked as a stretch of one, a tap on another grows it, and on the same one clears it', () => {
    const one: Marks = { a: 'a2', b: 'a2' };
    expect(stretchOf(line, nextMarks(line, one, 'b2'), new Set()).map((c) => c.id).sort().join()).toBe('a2,a3,b2');
    expect(nextMarks(line, one, 'a2')).toEqual({ a: null, b: null });
  });

  it('a count sets how many are marked from the first climb, onto the next wall, and stops at the end of the feature', () => {
    const ids = (m: Marks) => stretchOf(line, m, new Set()).map((c) => c.id).sort().join();
    const on = line.at.get('a3')! > line.at.get('a2')!; // towards a3 and wall B
    const one: Marks = { a: 'a2', b: 'a2' };
    expect(ids(resized(line, one, 3, on))).toBe('a2,a3,b2');
    expect(ids(resized(line, one, 2, !on))).toBe('a1,a2');
    expect(ids(resized(line, one, 9, on))).toBe('a2,a3,b1,b2');
    // With both ends marked, the last one moves and the first stays.
    expect(ids(resized(line, { a: 'a3', b: 'a2' }, 3, on))).toBe('a1,a2,a3');
    expect(resized(line, { a: 'a3', b: 'a1' }, 1, on)).toMatchObject({ a: 'a3', b: 'a3' });
    expect(resized(line, { a: null, b: null }, 3, on)).toEqual({ a: null, b: null });
  });

  it('goes from a place along the wall to its place in the order and back', () => {
    for (const w of ['a', 'b']) for (const u of [0.05, 0.3, 0.5, 0.77, 0.95]) expect(uOf(line, w, orderAt(line, w, u))).toBeCloseTo(u, 5);
    const order = orderAt(line, 'a', (uOf(line, 'a', 1) + uOf(line, 'a', 2)) / 2);
    expect(order).toBeGreaterThan(1);
    expect(order).toBeLessThan(2);
  });

  it('keeps a place on a wall with no climbs', () => {
    const bare = gymLine(gym, [], () => true);
    expect(uOf(bare, 'a', orderAt(bare, 'a', 0.4))).toBeCloseTo(0.4);
    expect(placeAt(bare, { wallId: 'a', u: 0.5 }).pin).toHaveLength(2);
  });

  it('spreads new boulders over the part that came down only', () => {
    const parts = partsOf(line, stretchOf(line, { a: 'a2', b: 'b2' }, new Set()));
    const places = layOut(line, parts, 8);
    expect(places).toHaveLength(8);
    for (const p of places) expect(parts.some((x) => x.wallId === p.wallId && p.u > x.from && p.u < x.to)).toBe(true);
    expect(new Set(emptySpots(line, places).map((s) => s.id)).size).toBe(8);
  });
});

describe('a feature you can walk round', () => {
  // Four walls in a square, climbs on the outside, numbered the same way round; the line is cut between wall 4 and wall 1.
  const corners = [[0, 0], [100, 0], [100, 100], [0, 100]] as const;
  const side = (i: number) => {
    const [a, b] = [corners[i]!, corners[(i + 1) % 4]!];
    return { a, b, out: [(b[1] - a[1]) / 100, -(b[0] - a[0]) / 100] as const };
  };
  const walls = [0, 1, 2, 3].map((i) => {
    const { a, b, out } = side(i);
    const off = (p: readonly [number, number]) => [p[0] + out[0] * 60, p[1] + out[1] * 60];
    return { id: `w${i + 1}`, name: `Zone ${i + 1}`, regionId: 'r', polyline: [a, b], parts: null, zone: [a, b, off(b), off(a)] };
  });
  const list = [0, 1, 2, 3].flatMap((i) => {
    const { a, b, out } = side(i);
    return [0.1, 0.5, 0.9].map((t, k) => climb2(`${i + 1}${'abc'[k]}`, `w${i + 1}`, [a[0] + (b[0] - a[0]) * t + out[0] * 8, a[1] + (b[1] - a[1]) * t + out[1] * 8], k));
  });
  function climb2(id: string, wallId: string, pin: [number, number], index: number): LineClimb { return { id, wallId, grade: 'V1', hex: '#ff0000', pin, index }; }
  const loop = gymLine({ walls } as unknown as GymPayload, list, () => true);
  const taps = (...ids: string[]) => ids.reduce((m, id) => nextMarks(loop, m, id), { a: null, b: null } as Marks);
  const run = (...ids: string[]) => stretchOf(loop, taps(...ids), new Set()).map((c) => c.id);
  const sorted = (l: string[]) => [...l].sort().join();

  it('takes the shorter way between two taps, over the join too', () => {
    expect(sorted(run('4b', '1b'))).toBe('1a,1b,4b,4c');
    expect(sorted(run('1b', '4b'))).toBe('1a,1b,4b,4c');
    expect(sorted(run('1b', '2b'))).toBe('1b,1c,2a,2b');
    expect(sorted(run('1a', '1c'))).toBe('1a,1b,1c');
  });

  it('grows past half way round with a third tap, and trims back', () => {
    expect(sorted(run('4b', '1b', '3a'))).toBe('1a,1b,3a,3b,3c,4a,4b,4c');
    expect(sorted(run('4b', '1b', '1a'))).toBe('1a,4b,4c');
    expect(sorted(run('1a', '2c', '3b'))).toBe('1a,1b,1c,2a,2b,2c,3a,3b');
  });

  it('a count runs on over the join', () => {
    const on = loop.at.get('4c')! > loop.at.get('4b')!;
    expect(sorted(stretchOf(loop, resized(loop, { a: '4b', b: '4b' }, 4, on), new Set()).map((c) => c.id))).toBe('1a,1b,4b,4c');
    expect(sorted(stretchOf(loop, resized(loop, { a: '1b', b: '1b' }, 4, !on), new Set()).map((c) => c.id))).toBe('1a,1b,4b,4c');
    // Never more than once round.
    expect(stretchOf(loop, resized(loop, { a: '1b', b: '1b' }, 99, on), new Set())).toHaveLength(12);
  });

  it('stops at climbs already down on its own way only', () => {
    const got = (gone: string) => sorted(stretchOf(loop, taps('4a', '1c'), new Set([gone])).map((c) => c.id));
    expect(got('1a')).toBe('4a,4b,4c');
    expect(got('2b')).toBe('1a,1b,1c,4a,4b,4c');
  });

  it('lays new boulders in one run over the join, so a section is never split across the feature', () => {
    const parts = partsOf(loop, stretchOf(loop, taps('4a', '1c'), new Set()));
    expect(parts.map((p) => p.wallId)).toHaveLength(2);
    const ends = parts.map((p) => loop.walls.findIndex((w) => w.id === p.wallId));
    expect(ends).toEqual([3, 0]);
    expect(layOut(loop, parts, 8).map((p) => p.wallId)).toEqual([...Array(4).fill('w4'), ...Array(4).fill('w1')]);
  });

  it('a straight feature has only one way', () => {
    expect(line.loops.size).toBe(0);
    expect(loop.loops.size).toBe(1);
  });
});

it('tells setters apart by as little of the name as it takes', () => {
  const s = shortNames({ 1: 'Kai Reyes', 2: 'Maddie Kerr', 3: 'Maddie Lowe', 4: 'Sam Hall', 5: 'Sam Hart', 6: 'Prince' });
  expect(['1', '2', '3', '4', '5', '6', 'x'].map(s)).toEqual(['Kai', 'Maddie K', 'Maddie L', 'Sam Hall', 'Sam Hart', 'Prince', 'Someone']);
});

describe('what shows before the server answers', () => {
  const read: JobsRead = { rev: 'r', me: 'me', admin: false, timezone: 'America/Chicago', names: {}, jobs: [] };
  const spots = emptySpots(line, layOut(line, [{ wallId: 'a', from: 0, to: 1 }], 8));
  const made = applyChange(read, { do: 'new', job: 'j', body: { id: 'j', kind: 'strip', down: ['a1'], setters: 2, spots }, climbs: [climbs[0]!] });

  it('a strip opens its sections, and a section is taken at once', () => {
    expect(made.jobs[0]!.who).toEqual([null, null]);
    const mine = applyChange(made, { do: 'edit', job: 'j', edit: { op: 'claim', section: 1 } });
    expect(mine.jobs[0]!.who).toEqual([null, 'me']);
  });

  it('never takes a section someone holds', () => {
    const held = { ...made, jobs: [{ ...made.jobs[0]!, who: ['kai', null] }] };
    expect(applyChange(held, { do: 'edit', job: 'j', edit: { op: 'claim', section: 0 } }).jobs[0]!.who).toEqual(['kai', null]);
  });

  it('put back, then undone, shows the job as it was', () => {
    const off = applyChange(made, { do: 'off', job: 'j' });
    expect(off.jobs).toEqual([]);
    expect(applyChange(off, { do: 'open', job: 'j', was: made.jobs[0]! }).jobs[0]!.spots).toEqual(spots);
  });

  it('a swap shows at once: the boulders trade, the sections stay, and a climb moved since is left alone', () => {
    const j = { ...made.jobs[0]!, who: ['me', 'kai'], spots: spots.map((s, i) => (i === 1 ? { ...s, grade: 4, colorId: 'red' } : s)) };
    const side = (i: number) => ({ job: 'j', id: j.spots[i]!.id, wallId: j.spots[i]!.wallId, order: j.spots[i]!.order, pin: j.spots[i]!.pin });
    const swap = { do: 'swap' as const, swap: { a: side(1), b: side(6) }, live: { a: null, b: null } };
    const now = applyChange({ ...read, jobs: [j] }, swap);
    expect(now.jobs[0]!.spots[6]).toEqual({ ...spots[6], id: spots[1]!.id, grade: 4, colorId: 'red' });
    expect(now.jobs[0]!.who).toEqual(['me', 'kai']);
    expect(applyChange(now, swap)).toBe(now);
  });

  it('two climbs that are up trade places on the map, and a new grade shows, until the gym is read again', () => {
    const c = (id: string, wallId: string, spatialIndex: number) => ({ id, wallId, setId: `s-${wallId}`, spatialIndex, grade: 'V1', gradeNumeric: 1, holdColor: '#f00', holdColor2: '#f00' });
    const g = { walls: [{ id: 'a', setId: 's-a' }, { id: 'b', setId: 's-b' }], climbs: [c('x', 'a', 0), c('y', 'b', 3)] } as unknown as GymPayload;
    const side = (id: string, wallId: string, order: number) => ({ job: null, id, wallId, order, pin: [0, 0] as [number, number] });
    const swap = { do: 'swap' as const, swap: { a: side('x', 'a', 0), b: side('y', 'b', 3) }, live: { a: 'x', b: 'y' } };
    const now = applyToGym(g, swap);
    expect(now.climbs).toEqual([{ ...c('x', 'b', 3) }, { ...c('y', 'a', 0) }]);
    expect(applyToGym(now, swap)).toEqual(now); // the read had it already
    expect(applyToGym(g, { do: 'climb', id: 'x', set: { grade: 6 }, look: { grade: 'V6' } }).climbs[0]).toMatchObject({ grade: 'V6', gradeNumeric: 6, holdColor: '#f00' });
  });

  it('asks about open work after 4 pm, and about yesterday’s at any hour', () => {
    const at = (iso: string) => ({ ...made.jobs[0]!, at: Date.parse(iso) });
    const tz = 'America/Chicago';
    const morning = at('2026-12-19T10:00:00-06:00');
    expect(lateJobs([morning], Date.parse('2026-12-19T15:59:00-06:00'), tz).jobs).toHaveLength(0);
    expect(lateJobs([morning], Date.parse('2026-12-19T16:00:00-06:00'), tz).jobs).toHaveLength(1);
    expect(lateJobs([at('2026-12-19T17:00:00-06:00')], Date.parse('2026-12-19T18:00:00-06:00'), tz).jobs).toHaveLength(0);
    expect(lateJobs([morning], Date.parse('2026-12-20T08:00:00-06:00'), tz).text).toContain('Dec 19');
  });
});

describe('why a set can’t go up yet', () => {
  const spots = emptySpots(line, layOut(line, [{ wallId: 'a', from: 0, to: 1 }], 6));
  const job = (who: (string | null)[], set: (i: number) => { grade: number | null; colorId: string | null }) =>
    ({ id: 'j', kind: 'strip', who, spots: spots.map((s, i) => ({ ...s, ...set(i) })) }) as unknown as SetterJob;
  const names = (id: string) => (id === 'kai' ? 'Kai' : id);
  const blank = () => ({ grade: null, colorId: null });

  it('names who is left, and the boulders nobody has claimed, in plain words', () => {
    expect(whyNot(job(['me', null], (i) => (i === 0 ? { grade: 3, colorId: 'c' } : blank())), 'me', names)).toBe('You have 3 left to set, 2 boulders not claimed yet');
    expect(whyNot(job(['me', 'kai'], (i) => (i < 4 ? { grade: 3, colorId: 'c' } : blank())), 'me', names)).toBe('Kai has 2 left to set');
    expect(whyNot(job(['kai', 'me'], (i) => (i === 5 ? { grade: 3, colorId: 'c' } : blank())), 'me', names)).toBe('Kai has 4 left to set, you have 1 left to set');
  });

  it('says what one of yours still needs', () => {
    expect(whyNot(job(['me', 'me'], (i) => (i === 2 ? { grade: 4, colorId: null } : { grade: 3, colorId: 'c' })), 'me', names)).toBe('1 boulder needs a color');
    expect(whyNot(job(['me', 'kai'], (i) => (i < 2 ? { grade: null, colorId: 'c' } : i < 4 ? { grade: 3, colorId: 'c' } : blank())), 'me', names)).toBe('2 of yours need a grade, Kai has 2 left to set');
  });
});
