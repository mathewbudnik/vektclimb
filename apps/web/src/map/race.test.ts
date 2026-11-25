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
  it('someone else holds and you have sends', () => {
    const s = raceSentence(layer([who('ana', 'Ana', 500), who('me', 'Me', 300)]), ME, 100, 'CORE');
    expect(s.text).toBe('Ana holds it with 5 sends. You have 3; three more takes it, since a tie stays with Ana.');
    expect(s.parts.filter((p) => p.ink).map((p) => [p.t, p.ink])).toEqual([
      ['Ana', 'v'],
      ['5', 'v'],
      ['You', 'c'],
      ['3', 'c'],
      ['Ana', 'v'],
    ]);
  });

  it('you hold it', () => {
    const s = raceSentence(layer([who('me', 'Me', 500), who('ana', 'Ana', 300)]), ME, 100, 'CORE');
    expect(s.text).toBe('You hold it with 5 sends. Ana has 3.');
    expect(s.parts.filter((p) => p.ink).map((p) => [p.t, p.ink])).toEqual([
      ['You', 'c'],
      ['5', 'c'],
      ['Ana', 'v'],
      ['3', 'v'],
    ]);
  });

  it('you hold it and nobody else has sends', () => {
    expect(raceSentence(layer([who('me', 'Me', 500)]), ME, 100, 'CORE').text).toBe('You hold it with 5 sends.');
  });

  it('nobody holds it', () => {
    expect(raceSentence(undefined, ME, 100, 'CORE').text).toBe('Nobody holds it yet in Tier 2. One send takes it.');
    expect(raceSentence(layer([]), ME, 100, 'CORE').text).toBe('Nobody holds it yet in Tier 2. One send takes it.');
  });

  it('a pooled wall says whose pool it is in, and uses the region layer', () => {
    const s = raceSentence(layer([who('ana', 'Ana', 500), who('me', 'Me', 300)], { unitKind: 'region' }), ME, 100, 'CORE', 'Middle island');
    expect(s.text).toBe('Held as part of Middle island. Ana holds it with 5 sends. You have 3; three more takes it, since a tie stays with Ana.');
  });

  it('1 to 12 are words in the "more" clause, 13 and up are digits, one send is singular', () => {
    const more = (n: number) => raceSentence(layer([who('ana', 'Ana', 100 * n), who('me', 'Me', 100)]), ME, 100, 'CORE').text;
    expect(more(12)).toContain('twelve more takes it');
    expect(more(13)).toContain('13 more takes it');
    expect(raceSentence(layer([who('ana', 'Ana', 100), who('me', 'Me', 0)]), ME, 100, 'CORE').text).toContain('Ana holds it with 1 send.');
  });

  it('a crewmate holding it prints in your ink', () => {
    const s = raceSentence(layer([who('pal', 'Pal', 400), who('ana', 'Ana', 200)]), ME, 100, 'CORE');
    expect(s.parts.find((p) => p.t === 'Pal')?.ink).toBe('c');
  });

  it('you have no sends: it says so, with the count to take it', () => {
    const s = raceSentence(layer([who('ana', 'Ana', 500)]), ME, 100, 'CORE');
    expect(s.text).toBe('Ana holds it with 5 sends. You have none; six more takes it, since a tie stays with Ana.');
  });

  it('signed out the viewer is never "you": names only', () => {
    const s = raceSentence(layer([who('ana', 'Ana', 500), who('ben', 'Ben', 300)]), OUT, 100, 'CORE');
    expect(s.text).toBe('Ana holds it with 5 sends. Ben has 3.');
    expect(s.text).not.toMatch(/\byou\b/i);
    expect(raceSentence(layer([who('ana', 'Ana', 500)]), OUT, 100, 'CORE').text).toBe('Ana holds it with 5 sends.');
  });

  it('a holder with no display name is "Someone"', () => {
    expect(raceSentence(layer([who('x', '', 500)]), OUT, 100, 'CORE').text).toBe('Someone holds it with 5 sends.');
  });

  it('never lists the holder again as their own challenger, even under another id', () => {
    // A stale or mislabelled second row for the same person: same name, same points.
    const l = layer([who('mat', 'Mat', 100), who('mat-2', 'Mat', 100)]);
    expect(raceSentence(l, OUT, 100, 'CORE').text).toBe('Mat holds it with 1 send.');
    // A different person with the same name but other points still counts as a challenger.
    const l2 = layer([who('mat', 'Mat', 100), who('mat-2', 'Mat', 80)]);
    expect(raceSentence(l2, OUT, 100, 'CORE').text).toBe('Mat holds it with 1 send. Mat has 1.');
  });
});
