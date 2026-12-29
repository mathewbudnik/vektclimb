import { describe, expect, it } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { takeBack } from '../src/inbox/takeBack';

const layer = (rows: Array<[string, number]>, holder: string | null = rows[0]?.[0] ?? null): LayerStateDTO => ({
  key: 'w1:BASE', unit: 'w1', unitKind: 'wall', tier: 'BASE', heldPct: 1, contested: false, fading: false,
  holder: holder ? { userId: holder, displayName: holder } : null,
  standings: rows.map(([userId, live]) => ({ userId, displayName: userId, live })),
});

describe('takeBack: what a lost piece needs now', () => {
  it('counts the sends that put you strictly ahead (a tie stays with the holder)', () => {
    expect(takeBack(layer([['rival', 200], ['me', 120]]), 'me', 100)).toEqual({ note: '1 more send takes it back', cta: 'Take it back' });
    expect(takeBack(layer([['rival', 220], ['me', 120]]), 'me', 100)).toEqual({ note: '2 more sends take it back', cta: 'Take it back' });
    expect(takeBack(layer([['rival', 100]]), 'me', 100)).toEqual({ note: '2 more sends take it back', cta: 'Take it back' });
  });

  it('with the handicap it says points, one step more than a tie', () => {
    expect(takeBack(layer([['rival', 360], ['me', 330]]), 'me', 100, 10)).toEqual({ note: '40 points to take it back', cta: 'Take it back' });
  });

  it('with the handicap a list of five is everybody, so missing from it is no points', () => {
    expect(takeBack(layer([['a', 300], ['b', 200], ['c', 200], ['d', 200], ['e', 100]]), 'me', 100, 10)?.note).toBe('310 points to take it back');
  });

  it('says so when you already took it back, with nothing left to do', () => {
    expect(takeBack(layer([['me', 300], ['rival', 200]]), 'me', 100)).toEqual({ note: 'You took it back' });
  });

  it('gives no number when your points are not known, and nothing when the set is gone', () => {
    const full = layer([['a', 500], ['b', 400], ['c', 300], ['d', 200], ['e', 100]]);
    expect(takeBack(full, 'me', 100)).toEqual({ note: '', cta: 'Take it back' });
    expect(takeBack(undefined, 'me', 100)).toBeNull();
  });
});
