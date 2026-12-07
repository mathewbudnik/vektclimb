import { describe, expect, it } from 'vitest';
import type { LayerDiff, LayerStateDTO } from '@vekt/shared';
import { takesFrom } from '../src/takes';

const layer = (holder: LayerStateDTO['holder'], unitKind: 'wall' | 'region' = 'wall'): LayerStateDTO => ({
  key: 'w1', unit: 'w1', unitKind, holder, heldPct: 1, contested: false, fading: false,
  standings: [
    { userId: 'me', displayName: 'Me', live: 330 },
    { userId: 'lena', displayName: 'Lena', live: 300 },
  ],
});
const lena = { userId: 'lena', displayName: ' Lena ' };
const me = { userId: 'me', displayName: 'Me' };
const diff = (over: Partial<LayerDiff> = {}): LayerDiff => ({ key: 'w1', before: layer(lena), after: layer(me), flipped: true, ...over });

describe('takesFrom', () => {
  it('reports a flip from another climber to me', () => {
    expect(takesFrom([diff()], 'me')).toEqual([{ wallId: 'w1', from: { userId: 'lena', name: 'Lena', ink: null }, mine: 330, theirs: 300 }]);
  });
  it('reads a blank name as Someone', () => {
    expect(takesFrom([diff({ before: layer({ ...lena, displayName: '  ' }) })], 'me')[0]!.from.name).toBe('Someone');
  });
  it.each([
    ['a claim', diff({ before: null })],
    ['a claim with no holder', diff({ before: layer(null) })],
    ['a character holder', diff({ before: layer({ ...lena, character: true }) })],
    ['a flip away from me', diff({ before: layer(me), after: layer(lena) })],
    ['an unflipped diff', diff({ flipped: false })],
    ['a region diff', diff({ before: layer(lena, 'region'), after: layer(me, 'region') })],
  ])('ignores %s', (_n, d) => {
    expect(takesFrom([d], 'me')).toEqual([]);
  });
});
