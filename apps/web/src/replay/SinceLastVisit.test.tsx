import { describe, expect, it } from 'vitest';
import type { ReplayEvent } from '@vekt/shared';
import { caption } from './SinceLastVisit';

const ev = (o: Partial<ReplayEvent>): ReplayEvent => ({ type: 'held', wall: 'Comp Wall', layerKey: 'w1', tier: null, at: 1, ...o });

describe('caption', () => {
  it('says who took the wall, with no tier', () => {
    expect(caption(ev({ type: 'lost', by: 'Lena', tier: 'CORE' }))).toBe('Lena took Comp Wall from you');
    expect(caption(ev({ type: 'held', by: 'Lena' }))).toBe('You took Comp Wall from Lena');
    expect(caption(ev({ type: 'held', tier: 'PRIME' }))).toBe('You took Comp Wall');
    expect(caption(ev({ type: 'lost' }))).toBe('You lost Comp Wall');
    expect(caption(ev({ type: 'contested', tier: 'BASE' }))).toBe('Comp Wall is contested');
    expect(caption(ev({ type: 'banked', tier: 'APEX', layerKey: null }))).toBe('Banked Comp Wall');
  });
});
