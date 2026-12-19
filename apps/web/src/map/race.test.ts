import type { InkId, LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { defaultInk, inkHex } from '@vekt/shared';
import { raceSentence, sendsToTake } from './race';
import { readableInk } from './print';
import type { Viewer } from './print';

const ME: Viewer = { userId: 'me', crewUserIds: new Set(['me', 'pal']) };
const OUT: Viewer = { userId: null, crewUserIds: new Set() };
const who = (userId: string, displayName: string, live: number): { userId: string; displayName: string; live: number; ink?: InkId } => ({ userId, displayName, live });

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
  const race = (l: LayerStateDTO | undefined, v: Viewer = ME) => raceSentence(l, v, 100, 'Comp Wall 15');

  it('says the Arch with its article and a numbered piece without', () => {
    const l = layer([who('ana', 'Ana', 150)]);
    expect(raceSentence(l, OUT, 100, 'Arch').text).toBe('Ana holds the Arch with 150.');
    expect(raceSentence(l, OUT, 100, 'Comp Wall 15').text).toBe('Ana holds Comp Wall 15 with 150.');
  });
  it('wall sentence: Ana holds Comp Wall 15 with 300. You have 220, one send takes it.', () => {
    const s = race(layer([who('ana', 'Ana', 300), who('me', 'Me', 220)]));
    expect(s.text).toBe('Ana holds Comp Wall 15 with 300. You have 220, one send takes it.');
    // A rival prints in its own ink (here the default for 'ana', as the sheet has no picked ink), never red.
    const rival = readableInk(inkHex(defaultInk('ana')));
    expect(s.parts.filter((p) => p.ink || p.hex).map((p) => [p.t, p.ink ?? p.hex])).toEqual([
      ['Ana', rival],
      ['300', rival],
      ['You', 'c'],
      ['220', 'c'],
    ]);
    expect(s.parts.some((p) => p.hex?.toUpperCase() === '#F15060')).toBe(false);
    expect(race(layer([{ ...who('ana', 'Ana', 300), ink: 'teal' as const }, who('me', 'Me', 0)]), ME).parts[0]).toEqual({ t: 'Ana', hex: readableInk('#EC443D') });
    expect(readableInk('#6F00FF')).not.toBe('#6F00FF'); // indigo is too dark for body text on the dark page
  });

  it('sends to take it is ceil((holder - you + 1) / 100): a tie stays with the holder', () => {
    const k = (holder: number, mine: number) => race(layer([who('ana', 'Ana', holder), who('me', 'Me', mine)])).text;
    expect(k(300, 200)).toContain('You have 200, two sends take it.');
    expect(k(300, 300)).toContain('You have 300, one send takes it.');
    expect(k(300, 299)).toContain('one send takes it.');
    expect(k(300, 0)).toContain('You have 0, four sends take it.');
    expect(k(1500, 0)).toContain('16 sends take it.');
  });

  it('you hold it: the gap clause is dropped', () => {
    const s = race(layer([who('me', 'Me', 500), who('ana', 'Ana', 300)]));
    expect(s.text).toBe('You hold Comp Wall 15 with 500. Ana has 300.');
    expect(s.text).not.toMatch(/takes it/);
    expect(race(layer([who('me', 'Me', 500)])).text).toBe('You hold Comp Wall 15 with 500.');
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
    expect(s.text).toBe('Pal holds Comp Wall 15 with 400. You have 0, five sends take it.');
  });

  it('points print as whole numbers, though the server sends tenths', () => {
    expect(race(layer([who('ana', 'Ana', 300.4), who('me', 'Me', 219.6)])).text).toBe('Ana holds Comp Wall 15 with 300. You have 220, one send takes it.');
  });

  it('signed out the viewer is never "you": names only', () => {
    const s = race(layer([who('ana', 'Ana', 500), who('ben', 'Ben', 300)]), OUT);
    expect(s.text).toBe('Ana holds Comp Wall 15 with 500. Ben has 300.');
    expect(s.text).not.toMatch(/\byou\b/i);
    expect(race(layer([who('ana', 'Ana', 500)]), OUT).text).toBe('Ana holds Comp Wall 15 with 500.');
  });

  it('a holder with no display name is "Someone"', () => {
    expect(race(layer([who('x', '', 500)]), OUT).text).toBe('Someone holds Comp Wall 15 with 500.');
  });

  it('never lists the holder again as their own challenger, by id', () => {
    expect(race(layer([who('mat', 'Mat', 100), who('mat', 'Mat', 100)]), OUT).text).toBe('Mat holds Comp Wall 15 with 100.');
  });

  it('a different player with the same name and points is a challenger (two private players)', () => {
    const l = layer([who('p1', 'A climber', 100), who('p2', 'A climber', 100)]);
    expect(race(l, OUT).text).toBe('A climber holds Comp Wall 15 with 100. A climber has 100.');
  });
});
