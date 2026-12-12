import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { wallStake, wallStakes } from './wallStake';

const layer = (holder: string | null, standings: [string, number][], unit = 'w1', unitKind: 'wall' | 'region' = 'wall'): LayerStateDTO => ({
  key: unit, unit, unitKind, holder: holder ? { userId: holder, displayName: holder === 'lena' ? 'Lena' : holder } : null,
  heldPct: 1, contested: false, fading: false,
  standings: standings.map(([userId, live]) => ({ userId, displayName: userId, live })),
});

describe('wallStake', () => {
  it('a wall nobody holds is open', () => {
    expect(wallStake(undefined, 'me', 100)).toEqual({ text: 'Open', yours: false });
    expect(wallStake(layer(null, []), 'me', 100)).toEqual({ text: 'Open', yours: false });
  });
  it('yours', () => {
    expect(wallStake(layer('me', [['me', 300]]), 'me', 100)).toEqual({ text: 'Yours', yours: true });
  });
  it('sends to take it, a tie staying with the holder', () => {
    expect(wallStake(layer('lena', [['lena', 300], ['me', 200]]), 'me', 100).text).toBe('2 to take');
    expect(wallStake(layer('lena', [['lena', 300], ['me', 250]]), 'me', 100).text).toBe('1 to take');
    expect(wallStake(layer('lena', [['lena', 390]]), 'me', 100).text).toBe('4 to take');
  });
  it('missing from a full top five: who holds it, with no count', () => {
    const five: [string, number][] = [['lena', 900], ['a', 800], ['b', 700], ['c', 600], ['d', 500]];
    expect(wallStake(layer('lena', five), 'me', 100).text).toBe('Lena holds it');
  });
  it('a climber you reported reads A climber', () => {
    const five: [string, number][] = [['lena', 900], ['a', 800], ['b', 700], ['c', 600], ['d', 500]];
    expect(wallStakes([{ id: 'w1', setStatus: 'turf' }], [layer('lena', five)], 'me', 100, new Set(['lena'])).get('w1')!.text).toBe('A climber holds it');
  });
  it('wallStakes: every raced wall, open with no layer; fresh and stripped walls get none; regions are ignored', () => {
    const walls = [{ id: 'w1', setStatus: 'turf' }, { id: 'w2', setStatus: 'turf' }, { id: 'w3', setStatus: 'fresh' }, { id: 'w4', setStatus: 'stripped' }] as const;
    const m = wallStakes(walls, [layer('me', [['me', 1]], 'w1'), layer('me', [], 'w2', 'region')], 'me', 100);
    expect([...m].map(([id, s]) => [id, s.text])).toEqual([['w1', 'Yours'], ['w2', 'Open']]);
  });
});
