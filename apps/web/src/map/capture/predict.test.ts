import { HANDICAP } from '@vekt/engine';
import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Eyes } from '../territoryView';
import { fightOn, nextFight, pointsOn, scoreOn, wallLook } from '../wallLook';
import { waysToTake, withPending, withSend, type Me } from './predict';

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
  it('the first send on a wall counts in full', () => {
    expect(live(withSend(wall([p('ana', 340)]), 'w', me, 109, HANDICAP))).toBe(109);
  });
});

describe('waysToTake: the climbs that would each take the wall', () => {
  const mine = (...best: number[]) => ({ ...p('me', best.reduce((a, b) => a + b, 0), 'pink'), best });
  const climbs = [7, 6, 3, 2, 6, 4].map((g, i) => ({ id: `${i}:V${g}`, gradeNumeric: g }));
  const ways = (l: LayerStateDTO | undefined, sent: string[] = []) => waysToTake(l, me, 4, [...climbs, { id: 'x', gradeNumeric: null }], new Set(sent), HANDICAP);
  it('easiest first, with what each adds over the send it replaces', () => {
    expect(ways(wall([p('ana', 400), mine(140, 140, 100)]))).toEqual([
      { climbId: '1:V6', points: 130, adds: 30 }, { climbId: '4:V6', points: 130, adds: 30 }, { climbId: '0:V7', points: 130, adds: 30 },
    ]);
  });
  it('a tie is not enough, and a climb already sent is left out', () => {
    expect(ways(wall([p('ana', 410), mine(140, 140, 100)]))).toEqual([]);
    expect(ways(wall([p('ana', 400), mine(140, 140, 100)]), ['1:V6', '0:V7']).map((w) => w.climbId)).toEqual(['4:V6']);
  });
  it('none when one send is not enough, on my own wall, or on one nobody holds', () => {
    expect(ways(wall([p('ana', 340)]))).toEqual([]);
    expect(ways(wall([mine(100), p('ana', 90)]))).toEqual([]);
    expect(ways(wall([]))).toEqual([]);
  });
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
