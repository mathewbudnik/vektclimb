import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { raceSentence, sendsToTake } from './race';
import type { Viewer } from './print';

const ME: Viewer = { userId: 'me', crewUserIds: new Set(['me', 'pal']) };
const OUT: Viewer = { userId: null, crewUserIds: new Set() };
const who = (userId: string, displayName: string, live: number) => ({ userId, displayName, live });

const layer = (standings: ReturnType<typeof who>[], o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: 'w:CORE',
  unit: 'w',
  unitKind: 'wall',
  tier: 'CORE',
  holder: standings[0] ? { userId: standings[0].userId, displayName: standings[0].displayName } : null,
  heldPct: 0.6,
  contested: false,
  fading: false,
  standings,
  ...o,
});

describe('sendsToTake', () => {
  it('needs strictly more than the holder, since a tie stays put', () => {
    expect(sendsToTake(500, 300, 100)).toBe(3);
    expect(sendsToTake(500, 500, 100)).toBe(1);
    expect(sendsToTake(500, 0, 100)).toBe(6);
  });
});

describe('raceSentence', () => {
  const race = (l: LayerStateDTO | undefined, v: Viewer = ME) => raceSentence(l, v, 100, 'Zone 8');

  it('wall sentence: Ana holds Zone 8 with 300. You have 220, one send takes it.', () => {
    const s = race(layer([who('ana', 'Ana', 300), who('me', 'Me', 220)]));
    expect(s.text).toBe('Ana holds Zone 8 with 300. You have 220, one send takes it.');
    expect(s.parts.filter((p) => p.ink).map((p) => [p.t, p.ink])).toEqual([
      ['Ana', 'v'],
      ['300', 'v'],
      ['You', 'c'],
      ['220', 'c'],
    ]);
  });

  it('sends to take it is ceil((holder - you + 1) / 100): a tie stays with the holder', () => {
    const k = (holder: number, mine: number) => race(layer([who('ana', 'Ana', holder), who('me', 'Me', mine)])).text;
    expect(k(300, 200)).toContain('You have 200, two sends takes it.');
    expect(k(300, 300)).toContain('You have 300, one send takes it.');
    expect(k(300, 299)).toContain('one send takes it.');
    expect(k(300, 0)).toContain('You have 0, four sends takes it.');
    expect(k(1500, 0)).toContain('16 sends takes it.');
  });

  it('you hold it: the gap clause is dropped', () => {
    const s = race(layer([who('me', 'Me', 500), who('ana', 'Ana', 300)]));
    expect(s.text).toBe('You hold Zone 8 with 500. Ana has 300.');
    expect(s.text).not.toMatch(/takes it/);
    expect(race(layer([who('me', 'Me', 500)])).text).toBe('You hold Zone 8 with 500.');
  });

  it('nobody holds it', () => {
    expect(race(undefined).text).toBe('Open. One send takes it.');
    expect(race(layer([])).text).toBe('Open. One send takes it.');
  });

  it('no wall sentence mentions its area, even for an old region-kind payload', () => {
    const s = race(layer([who('ana', 'Ana', 500), who('me', 'Me', 300)], { unitKind: 'region' }));
    expect(s.text).not.toMatch(/part of|with its area|pooled/);
  });

  it('a crewmate holding it prints in your ink; the gap clause is dropped only when you hold it yourself', () => {
    const s = race(layer([who('pal', 'Pal', 400), who('ana', 'Ana', 200)]));
    expect(s.parts.find((p) => p.t === 'Pal')?.ink).toBe('c');
    expect(s.text).toBe('Pal holds Zone 8 with 400. You have 0, five sends takes it.');
  });

  it('points print as whole numbers, though the server sends tenths', () => {
    expect(race(layer([who('ana', 'Ana', 300.4), who('me', 'Me', 219.6)])).text).toBe('Ana holds Zone 8 with 300. You have 220, one send takes it.');
  });

  it('signed out the viewer is never "you": names only', () => {
    const s = race(layer([who('ana', 'Ana', 500), who('ben', 'Ben', 300)]), OUT);
    expect(s.text).toBe('Ana holds Zone 8 with 500. Ben has 300.');
    expect(s.text).not.toMatch(/\byou\b/i);
    expect(race(layer([who('ana', 'Ana', 500)]), OUT).text).toBe('Ana holds Zone 8 with 500.');
  });

  it('a holder with no display name is "Someone"', () => {
    expect(race(layer([who('x', '', 500)]), OUT).text).toBe('Someone holds Zone 8 with 500.');
  });

  it('never lists the holder again as their own challenger, by id', () => {
    expect(race(layer([who('mat', 'Mat', 100), who('mat', 'Mat', 100)]), OUT).text).toBe('Mat holds Zone 8 with 100.');
  });

  it('a different player with the same name and points is a challenger (two private players)', () => {
    const l = layer([who('p1', 'A climber', 100), who('p2', 'A climber', 100)]);
    expect(race(l, OUT).text).toBe('A climber holds Zone 8 with 100. A climber has 100.');
  });
});
