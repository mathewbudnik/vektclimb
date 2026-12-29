import { DEFAULT_CONFIG, HANDICAP } from '@vekt/engine';
import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Eyes } from '../territoryView';
import { fightOn, nextFight, pointsOn, scoreOn, wallLook } from '../wallLook';
import { targetOn, waitsADay, withPending, withSend, type Me } from './predict';

const me: Me = { userId: 'me', displayName: 'Me', ink: 'pink' };
const p = (id: string, live: number, ink: 'blue' | 'green' | 'pink' = 'blue') => ({ userId: id, displayName: id, ink, live });
const wall = (standings: ReturnType<typeof p>[], contested = false, id = 'w'): LayerStateDTO => ({ key: id, unit: id, unitKind: 'wall', holder: standings[0] ? { userId: standings[0].userId, displayName: standings[0].displayName, ink: standings[0].ink } : null, heldPct: 0.6, contested, fading: false, standings });
const eyes: Eyes = { me: { id: 'me', ink: 'pink' }, hiddenIds: new Set(), nameFor: (_, n) => n };

describe('withSend', () => {
  it('an empty wall is mine at once', () => {
    const l = withSend(undefined, 'w', me, 100);
    expect([l.holder?.userId, l.contested]).toEqual(['me', false]);
  });
  it('passing the holder takes it, and it is quiet until they climb again', () => {
    const l = withSend(wall([p('ana', 340), p('me', 298, 'pink')], true), 'w', me, 100);
    expect([l.holder?.userId, l.standings[0]!.live, l.contested]).toEqual(['me', 398, false]);
  });
  it('a tie leaves the wall with its holder', () => {
    expect(withSend(wall([p('ana', 200), p('me', 100, 'pink')]), 'w', me, 100).holder?.userId).toBe('ana');
  });
  it('coming within 100 points starts a fight; further off does not', () => {
    expect(withSend(wall([p('ana', 300)]), 'w', me, 200).contested).toBe(true);
    expect(withSend(wall([p('ana', 300)]), 'w', me, 100).contested).toBe(false);
  });
});

describe('withSend under the handicap: my best three count', () => {
  const mine = (...best: number[]) => ({ ...p('me', best.reduce((a, b) => a + b, 0), 'pink'), best });
  const live = (l: LayerStateDTO) => l.standings.find((s) => s.userId === 'me')?.live;
  it('a better send replaces my worst of the three', () => {
    const l = withSend(wall([p('ana', 340), mine(119, 109, 90)]), 'w', me, 129, HANDICAP);
    expect([live(l), l.standings.find((s) => s.userId === 'me')?.best]).toEqual([357, [129, 119, 109]]);
    expect(l.holder?.userId).toBe('me');
  });
  it('a send that betters none of them changes nothing', () => {
    expect(live(withSend(wall([p('ana', 340), mine(119, 109, 109)]), 'w', me, 95, HANDICAP))).toBe(337);
  });
  it('a wall saved before the gym had the handicap: my total stands, and never goes down', () => {
    expect(live(withSend(wall([p('ana', 340), p('me', 300, 'pink')]), 'w', me, 110, HANDICAP))).toBe(410);
  });
  it('the first send on a wall counts in full', () => {
    expect(live(withSend(wall([p('ana', 340)]), 'w', me, 109, HANDICAP))).toBe(109);
  });
});

describe('targetOn: what it takes to win a wall', () => {
  const mine = (...best: number[]) => ({ ...p('me', best.reduce((a, b) => a + b, 0), 'pink'), best });
  // A V4 climber: V3 pays 100, V4 110, V5 120. V6 and V7 pay more, and are out of reach.
  const climbs = [7, 5, 3, 6, 5, 4].map((g, i) => ({ id: `${i}:V${g}`, gradeNumeric: g }));
  const on = (l: LayerStateDTO | undefined, sent: string[] = []) => targetOn(l, { ...me, tier: 'CORE' }, 4, DEFAULT_CONFIG.tierBands, [...climbs, { id: 'x', gradeNumeric: null }], new Set(sent), HANDICAP);
  it('one send: every climb that does it alone, easiest first, with what each adds over the send it replaces', () => {
    expect(on(wall([p('ana', 380), mine(140, 140, 90)]))).toEqual({ sends: 1, ways: [
      { climbId: '5:V4', points: 110, adds: 20 }, { climbId: '1:V5', points: 120, adds: 30 }, { climbId: '4:V5', points: 120, adds: 30 },
    ] });
  });
  it('a climb already sent is left out, and so is one more than a grade above mine', () => {
    expect(on(wall([p('ana', 380), mine(140, 140, 90)]), ['1:V5', '5:V4'])?.ways.map((w) => w.climbId)).toEqual(['4:V5']);
    expect(on(wall([p('ana', 400), mine(140, 140, 100)]))).toBeNull();
  });
  it('the fewest sends when one is not enough, and the easiest climbs that do it', () => {
    const ids = (points: number) => { const t = on(wall([p('ana', points)])); return [t?.sends, t?.ways.map((w) => w.climbId)]; };
    expect(ids(200)).toEqual([2, ['2:V3', '5:V4']]);
    expect(ids(230)).toEqual([2, ['1:V5', '4:V5']]);
    expect(ids(240)).toEqual([3, ['2:V3', '5:V4', '1:V5']]);
  });
  it('in a set, what each adds comes on top of the ones before it, so together they are what I would gain', () => {
    // 270 now; 100, 120 and 120 after: 70 more, not 40 and 40.
    expect(on(wall([p('ana', 330), mine(100, 90, 80)]))?.ways.map((w) => w.adds)).toEqual([40, 30]);
  });
  it('nothing when my best three cannot pass the holder: a tie is not enough', () => {
    expect(on(wall([p('ana', 350)]))).toBeNull();
    expect(on(wall([p('ana', 340)]))?.sends).toBe(3);
  });
  it('a climb that would wait a day is not named: V5 for a V4 climber still placed in the first band', () => {
    expect(targetOn(wall([p('ana', 110)]), { ...me, tier: 'BASE' }, 4, DEFAULT_CONFIG.tierBands, [{ id: 'five', gradeNumeric: 5 }], new Set(), HANDICAP)).toBeNull();
  });
  it('nothing on my own wall, or on one nobody holds', () => {
    expect(on(wall([mine(100), p('ana', 90)]))).toBeNull();
    expect(on(wall([]))).toBeNull();
  });
});

it('a send two levels up waits a day, as on the server: V5 for a V2 climber, not V4', () => {
  const at = (grade: number) => waitsADay(grade, 'BASE', DEFAULT_CONFIG.tierBands);
  expect([at(2), at(4), at(5)]).toEqual([false, false, true]);
});

describe('withPending', () => {
  const pending = [{ clientKey: 1, climbId: 'c', wallId: 'w', points: 100, reaches: 398 }];
  it('counts a send until the server has it, and never twice', () => {
    const before = wall([p('ana', 340), p('me', 298, 'pink')]);
    expect(withPending([before], pending, me)[0]!.holder?.userId).toBe('me');
    const after = wall([p('me', 398, 'pink'), p('ana', 340)]);
    expect(withPending([after], pending, me)[0]).toBe(after);
  });
});

describe('what a wall looks like', () => {
  it('one colour when it is quiet, however many climbers are on it', () => {
    const l = wall(Array.from({ length: 5 }, (_, i) => p(`c${i}`, 300 - i)));
    expect(wallLook(l, eyes).rival).toBeNull();
  });
  it('two at most in a fight: the holder and the next, the holder never under half', () => {
    const l = wall([p('ana', 340), p('me', 338, 'pink'), p('zed', 337, 'green')], true);
    const f = fightOn(l, eyes)!;
    expect(f.ends.map((e) => e.id)).toEqual(['ana', 'me']);
    expect(f.share).toBeGreaterThanOrEqual(0.5);
  });
  it('each climber keeps their end of the wall when it changes hands', () => {
    const a = fightOn(wall([p('ana', 340), p('me', 300, 'pink')], true), eyes)!;
    const b = fightOn(wall([p('me', 400, 'pink'), p('ana', 340)], true), eyes)!;
    expect(a.ends.map((e) => e.id)).toEqual(b.ends.map((e) => e.id));
  });
  it('the fight to show is my closest one, never somebody else’s', () => {
    const theirs = wall([p('ana', 200), p('bo', 199, 'green')], true, 'x');
    const far = wall([p('ana', 340), p('me', 260, 'pink')], true, 'far');
    const near = wall([p('ana', 340), p('me', 320, 'pink')], true, 'near');
    expect(nextFight([theirs, far, near], eyes)).toBe('near');
  });
});

describe('the score over a wall', () => {
  const ids = (l: LayerStateDTO | undefined, counting = false) => scoreOn(l, eyes, counting).map((x) => x.id).sort();
  it('nothing on a wall nobody holds, one name when nobody else has climbed it', () => {
    expect(ids(undefined)).toEqual([]);
    expect(ids(wall([p('ana', 200)]))).toEqual(['ana']);
  });
  it('somebody else’s quiet wall: them against me, even from third place', () => {
    expect(ids(wall([p('ana', 340), p('bo', 300, 'green'), p('me', 60, 'pink')]))).toEqual(['ana', 'me']);
  });
  it('my wall, or one I have not climbed: whoever is closest behind', () => {
    expect(ids(wall([p('me', 340, 'pink'), p('bo', 300, 'green'), p('ana', 20)]))).toEqual(['bo', 'me']);
    expect(ids(wall([p('ana', 340), p('bo', 300, 'green'), p('cy', 20)]))).toEqual(['ana', 'bo']);
  });
  it('a fight shows the two whose colours are on the wall', () => {
    expect(ids(wall([p('ana', 340), p('bo', 338, 'green'), p('me', 300, 'pink')], true))).toEqual(['ana', 'bo']);
  });
  it('my first send on a wall counts up from 0', () => {
    expect(scoreOn(wall([p('ana', 340)]), eyes, true).find((x) => x.own)?.points).toBe(0);
  });
  it('the list has everybody with points, the most first', () => {
    expect(pointsOn(wall([p('ana', 340), p('me', 298.6, 'pink'), p('bo', 0)]), eyes).map((x) => [x.name, x.points])).toEqual([['ana', 340], ['You', 299]]);
  });
});
