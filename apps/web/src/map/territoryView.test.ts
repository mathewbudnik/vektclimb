import { HIDDEN_GREY, inkHex, type LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { heldInks, percent, shares, wallScore, type Eyes } from './territoryView';

type Who = { userId: string; displayName: string; ink?: 'teal' | 'pink' | 'green' | null; live?: number };
const layer = (unit: string, holder: Who | null, others: Who[] = []) =>
  ({ key: unit, unit, unitKind: 'wall', holder, heldPct: 0.5, contested: false, fading: false, standings: [...(holder ? [holder] : []), ...others].map((w) => ({ ...w, live: w.live ?? 0 })) }) as unknown as LayerStateDTO;
const ana: Who = { userId: 'ana', displayName: 'Ana', ink: 'teal', live: 310.4 };
const ben: Who = { userId: 'ben', displayName: 'Ben', ink: 'green', live: 120 };
const me: Who = { userId: 'me', displayName: 'Mo', ink: null, live: 200 };
const eyes = (o: Partial<Eyes> = {}): Eyes => ({ me: { id: 'me', ink: 'pink' }, hiddenIds: new Set(), nameFor: (_, shown) => shown, ...o });
const walls = new Set(['w1', 'w2', 'w3', 'w4']);

describe('wall tops', () => {
  it('take the holder ink, yours included (not indigo, even while you are private); an open wall has none', () => {
    const m = heldInks([layer('w1', ana), layer('w2', me), layer('w3', null, [ben])], walls, eyes());
    expect([...m]).toEqual([['w1', inkHex('teal')], ['w2', inkHex('pink')]]);
  });
  it('a hidden or reported climber is grey', () => {
    expect(heldInks([layer('w1', { ...ana, ink: null })], walls, eyes()).get('w1')).toBe(HIDDEN_GREY);
    expect(heldInks([layer('w1', ana)], walls, eyes({ hiddenIds: new Set(['ana']) })).get('w1')).toBe(HIDDEN_GREY);
  });
  it('one climber picked: only their walls', () => {
    expect([...heldInks([layer('w1', ana), layer('w2', ben)], walls, eyes(), 'ben').keys()]).toEqual(['w2']);
  });
});

describe('shares of the gym', () => {
  it('you first even with nothing, then the most walls; the rest is free', () => {
    const s = shares([layer('w1', ben), layer('w2', ana), layer('w3', ana)], walls, eyes());
    expect(s.people.map((p) => [p.name, p.walls, percent(p, s.total)])).toEqual([['You', 0, '0%'], ['Ana', 2, '50%'], ['Ben', 1, '25%']]);
    expect(s.free).toBe(1);
  });
  it('signed out there is no you; a wall the gym no longer has does not count', () => {
    const s = shares([layer('w1', ana), layer('gone', ana)], walls, eyes({ me: null }));
    expect(s.people.map((p) => [p.name, p.walls])).toEqual([['Ana', 1]]);
    expect(s.free).toBe(3);
  });
  it('keeps the whole name, so a game character always says it is one', () => {
    const s = shares([layer('w1', { ...ana, displayName: 'Rook (game character)' })], walls, eyes({ me: null }));
    expect(s.people[0]!.name).toBe('Rook (game character)');
  });
});

describe('the score on a wall', () => {
  const line = (l: LayerStateDTO | undefined, e = eyes()) => wallScore(l, e).map((x) => `${x.name} ${x.points}`);
  it('the holder first, then you, in whole points', () => expect(line(layer('w1', ana, [ben, me]))).toEqual(['Ana 310', 'You 200']));
  it('yours: you, then the next climber', () => expect(line(layer('w1', me, [ben]))).toEqual(['You 200', 'Ben 120']));
  it('only the holder when you have no points there, or are signed out', () => {
    expect(line(layer('w1', ana, [ben]))).toEqual(['Ana 310']);
    expect(line(layer('w1', ana, [{ ...me, live: 0.2 }]))).toEqual(['Ana 310']);
    expect(line(layer('w1', ana, [ben]), eyes({ me: null }))).toEqual(['Ana 310']);
  });
  it('nothing on a wall nobody holds', () => {
    expect(line(layer('w1', null, [ben]))).toEqual([]);
    expect(line(undefined)).toEqual([]);
  });
});
