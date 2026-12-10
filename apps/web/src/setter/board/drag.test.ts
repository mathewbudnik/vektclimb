import { describe, expect, it, vi } from 'vitest';
import { placeInSections, type SetterClimb, type SetterDay } from '@vekt/shared';
import { applyDrop, planDrop, startsOnMove, type DropActions } from './drag';

type DayWall = SetterDay['walls'][number];

const climb = (id: string, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'r', grade: 3, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
// A held boulder climb as the worker returns it: placeHeld has given it the spot the app works out for its place.
const LINE: [number, number][] = [[0, 0], [100, 0]];
const worked = (stretch: number, pos: number) => placeInSections(LINE, 4, 4, stretch, pos);
const held = (id: string, by: string, stretch: number, pos: number, over: Partial<SetterClimb> = {}) => climb(id, { claimedBy: by, stretch, pos, setterIds: [by], pin: worked(stretch, pos), ...over });

const wall = (climbs: SetterClimb[], stretches: DayWall['stretches']): DayWall => ({
  id: 'a', name: 'Comp Wall a', structure: 'Comp Wall', wallOrder: 1, stretchSize: 4, targets: null, stretches, otherPending: null, live: [], ageDays: null, rotationWeeks: 8,
  set: { id: 's', status: 'pending', climbs },
});

// stretch 0 and 1 are mine, 2 is Zach's, 3 is open
const STRETCHES = [{ n: 0, staffId: 'me' }, { n: 1, staffId: 'me' }, { n: 2, staffId: 'z' }, { n: 3, staffId: null }];
const w = wall([held('m0', 'me', 0, 0), held('m1', 'me', 0, 1), held('z0', 'z', 2, 0), climb('p1'), climb('p2')], STRETCHES);

describe('planDrop', () => {
  it('a slot dropped on its own place does nothing', () => {
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 0, pos: 0 })).toEqual({ do: 'none' });
  });

  it('a slot dropped on an empty place in its stretch moves', () => {
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 0, pos: 3 })).toEqual({ do: 'move', climbId: 'm0', pos: 3 });
  });

  it('a slot dropped on an occupied place in its stretch moves too: the worker swaps', () => {
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 0, pos: 1 })).toEqual({ do: 'move', climbId: 'm0', pos: 1 });
  });

  it('a pool slot dropped on an empty place in my stretch is taken', () => {
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 1, pos: 2 })).toEqual({ do: 'take', climbId: 'p1', stretch: 1, pos: 2 });
  });

  it('a pool slot dropped on an occupied place is refused, never a silent half-move', () => {
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 0, pos: 1 })).toEqual({ do: 'refuse', reason: 'That place is taken.' });
  });

  it('a slot dropped in another of my stretches transfers', () => {
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 1, pos: 1 }, LINE)).toEqual({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 1, pos: 1 });
  });

  it('a transfer onto an occupied place is refused before anything is released', () => {
    const two = wall([held('m0', 'me', 0, 0), held('n0', 'me', 1, 1)], STRETCHES);
    expect(planDrop(two, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 1, pos: 1 })).toEqual({ do: 'refuse', reason: 'That place is taken.' });
  });

  it('a stretch someone else holds is refused with the plain line, for a pool slot and a placed one', () => {
    const line = { do: 'refuse', reason: 'That stretch is someone else’s.' };
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 2, pos: 1 })).toEqual(line);
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 2, pos: 1 })).toEqual(line);
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 2, pos: 0 })).toEqual(line);
  });

  it('a transfer is refused for a climb that is more than plainly planned, since the release would clear it', () => {
    const line = { do: 'refuse', reason: 'Release it first. Moving it would clear its finish, tags and spot.' };
    const src = { kind: 'slot', climbId: 'x', stretch: 0, pos: 0 } as const;
    const plan = (over: Partial<SetterClimb>, spotLine: typeof LINE | null = LINE) => planDrop(wall([held('x', 'me', 0, 0, over)], STRETCHES), 'me', false, src, { stretch: 1, pos: 1 }, spotLine);
    for (const over of [{ status: 5 }, { status: 7 }, { tags: ['crimp'] }, { tags: ['terrain-slab'] }, { pin: [0.5, 0.5] as [number, number] }, { setterIds: ['me', 'z'] }] as Partial<SetterClimb>[]) {
      expect(plan(over)).toEqual(line);
    }
    // a spot the app worked out is recomputed on the take, so it is safe to lose; a spot with no line to check it against is not
    expect(plan({})).toMatchObject({ do: 'transfer' });
    expect(plan({ pin: null })).toMatchObject({ do: 'transfer' });
    expect(plan({}, null)).toEqual(line);
    // any climb still moves inside its stretch
    expect(planDrop(wall([held('x', 'me', 0, 0, { status: 5, tags: ['crimp'], setterIds: ['me', 'z'] })], STRETCHES), 'me', false, src, { stretch: 0, pos: 2 }, LINE)).toEqual({ do: 'move', climbId: 'x', pos: 2 });
  });

  it('an admin dropping on a stretch someone else holds is still refused: the worker only places into your own stretch', () => {
    const plan = planDrop(w, 'me', true, { kind: 'pool', climbId: 'p1' }, { stretch: 2, pos: 1 });
    expect(plan).toEqual({ do: 'refuse', reason: 'Release that stretch first, then take it.' });
  });

  it('an open stretch is claimed first, then the slot goes in', () => {
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 3, pos: 0 })).toEqual({ do: 'take', climbId: 'p1', stretch: 3, pos: 0, claim: true });
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 0, pos: 0 }, { stretch: 3, pos: 2 }, LINE)).toEqual({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 3, pos: 2, claim: true });
  });

  it('can’t pick up someone else’s climb, a climb that isn’t where the source says, or one already held from the pool', () => {
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'z0', stretch: 2, pos: 0 }, { stretch: 0, pos: 3 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', true, { kind: 'slot', climbId: 'z0', stretch: 2, pos: 0 }, { stretch: 0, pos: 3 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', false, { kind: 'slot', climbId: 'm0', stretch: 1, pos: 0 }, { stretch: 0, pos: 3 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'm0' }, { stretch: 0, pos: 3 })).toEqual({ do: 'none' });
  });

  it('unknown climbs, stretches and places do nothing', () => {
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'nope' }, { stretch: 0, pos: 3 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 9, pos: 0 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 1, pos: 4 })).toEqual({ do: 'none' });
    expect(planDrop(w, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 1, pos: -1 })).toEqual({ do: 'none' });
  });

  it('a wall that is not pending, or has no set, does nothing', () => {
    const live = { ...w, set: { ...w.set!, status: 'current' as const } };
    expect(planDrop(live, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 1, pos: 2 })).toEqual({ do: 'none' });
    expect(planDrop({ ...w, set: null }, 'me', false, { kind: 'pool', climbId: 'p1' }, { stretch: 1, pos: 2 })).toEqual({ do: 'none' });
  });
});

describe('the start rule', () => {
  it('a mouse or pen starts a drag after 8 px; a finger never does, since a move there is a scroll', () => {
    expect(startsOnMove('mouse', 7.9)).toBe(false);
    expect(startsOnMove('mouse', 8)).toBe(true);
    expect(startsOnMove('pen', 12)).toBe(true);
    expect(startsOnMove('touch', 40)).toBe(false);
  });
});

describe('applyDrop', () => {
  const res = (o: Partial<Record<keyof DropActions, unknown>>, k: keyof DropActions) => (k in o ? o[k] : null);
  const mk = (over: Partial<Record<keyof DropActions, unknown>> = {}) => {
    const log: string[] = [];
    const on = {
      say: vi.fn((t: string) => void log.push(`say:${t}`)),
      claim: vi.fn(async (_w: DayWall, n: number) => (log.push(`claim:${n}`), res(over, 'claim'))),
      take: vi.fn(async (_w: DayWall, c: SetterClimb, s: number, p: number) => (log.push(`take:${c.id}@${s}:${p}`), res(over, 'take'))),
      move: vi.fn(async (c: SetterClimb, p: number) => (log.push(`move:${c.id}@${p}`), res(over, 'move'))),
      releaseStretch: vi.fn(async (_w: DayWall, n: number) => (log.push(`unclaim:${n}`), res(over, 'releaseStretch'))),
      releaseSlot: vi.fn(async (c: SetterClimb) => (log.push(`release:${c.id}`), res(over, 'releaseSlot'))),
    } as DropActions;
    return { on, log };
  };
  const m0 = held('m0', 'me', 0, 0);

  it('none does nothing, refuse says its line', async () => {
    const a = mk();
    await applyDrop({ do: 'none' }, w, m0, a.on);
    await applyDrop({ do: 'refuse', reason: 'That stretch is someone else’s.' }, w, m0, a.on);
    expect(a.log).toEqual(['say:That stretch is someone else’s.']);
  });

  it('a move calls move, a take calls take with no style', async () => {
    const a = mk();
    await applyDrop({ do: 'move', climbId: 'm0', pos: 2 }, w, m0, a.on);
    await applyDrop({ do: 'take', climbId: 'p1', stretch: 1, pos: 2 }, w, climb('p1'), a.on);
    expect(a.log).toEqual(['move:m0@2', 'take:p1@1:2']);
    expect(a.on.take).toHaveBeenCalledWith(w, expect.anything(), 1, 2, null);
  });

  it('a take into an open stretch claims first, and stops if the claim is refused or cancelled', async () => {
    const ok = mk();
    await applyDrop({ do: 'take', climbId: 'p1', stretch: 3, pos: 0, claim: true }, w, climb('p1'), ok.on);
    expect(ok.log).toEqual(['claim:3', 'take:p1@3:0']);
    for (const claim of ['taken', undefined]) {
      const no = mk({ claim });
      await applyDrop({ do: 'take', climbId: 'p1', stretch: 3, pos: 0, claim: true }, w, climb('p1'), no.on);
      expect(no.log).toEqual(['claim:3']);
    }
  });

  it('a transfer releases, then takes into the new place', async () => {
    const a = mk();
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 1, pos: 1 }, w, m0, a.on);
    expect(a.log).toEqual(['release:m0', 'take:m0@1:1']);
    expect(a.on.take).toHaveBeenCalledWith(w, m0, 1, 1, null);
  });

  it('a transfer whose release is refused stops there', async () => {
    const a = mk({ releaseSlot: 'not_yours' });
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 1, pos: 1 }, w, m0, a.on);
    expect(a.log).toEqual(['release:m0']);
  });

  it('a transfer whose take fails says the climb is back in the pool', async () => {
    const a = mk({ take: 'place_full' });
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 1, pos: 1 }, w, m0, a.on);
    expect(a.log).toEqual(['release:m0', 'take:m0@1:1', 'say:Couldn’t move it. It’s back in the pool.']);
  });

  it('a take that fails after a transfer that was refused as taken does not claim the climb is in the pool', async () => {
    const a = mk({ take: 'taken' });
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 1, pos: 1 }, w, m0, a.on);
    expect(a.log).toEqual(['release:m0', 'take:m0@1:1']);
  });

  it('a stretch claimed for a drop is given back when the take is refused, if it held nothing before', async () => {
    const a = mk({ take: 'place_full' });
    await applyDrop({ do: 'take', climbId: 'p1', stretch: 3, pos: 0, claim: true }, w, climb('p1'), a.on);
    expect(a.log).toEqual(['claim:3', 'take:p1@3:0', 'unclaim:3', 'say:Couldn’t place it. The stretch is open again.']);
    const b = mk({ take: 'place_full' });
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 3, pos: 0, claim: true }, w, m0, b.on);
    expect(b.log).toEqual(['claim:3', 'release:m0', 'take:m0@3:0', 'unclaim:3', 'say:Couldn’t move it. It’s back in the pool. The stretch is open again.']);
  });

  it('a claimed stretch that already held climbs is left claimed', async () => {
    const busy = wall([held('x', 'z', 3, 0), climb('p1')], STRETCHES);
    const a = mk({ take: 'place_full' });
    await applyDrop({ do: 'take', climbId: 'p1', stretch: 3, pos: 1, claim: true }, busy, climb('p1'), a.on);
    expect(a.log).toEqual(['claim:3', 'take:p1@3:1']);
  });

  it('a transfer into an open stretch claims before it releases, so a refused claim moves nothing', async () => {
    const a = mk({ claim: 'taken' });
    await applyDrop({ do: 'transfer', climbId: 'm0', fromStretch: 0, stretch: 3, pos: 0, claim: true }, w, m0, a.on);
    expect(a.log).toEqual(['claim:3']);
  });
});
