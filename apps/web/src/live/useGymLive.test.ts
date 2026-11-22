import { describe, expect, it } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { applyLive, emptyLive } from './useGymLive';

const L = (holder: string | null): LayerStateDTO => ({
  key: 'w:BASE', unit: 'w', unitKind: 'wall', tier: 'BASE', holder: holder ? { userId: holder, displayName: holder } : null,
  heldPct: 1, contested: false, fading: false, standings: [],
});

describe('applyLive', () => {
  it('replaces layers on a snapshot and merges diffs, counting flips per layer', () => {
    let s = applyLive(emptyLive(), { type: 'snapshot', layers: [L('a')], asOf: 1 });
    expect(s.layers.get('w:BASE')?.holder?.userId).toBe('a');
    s = applyLive(s, { type: 'diff', diffs: [{ key: 'w:BASE', before: L('a'), after: L('b'), flipped: true }] });
    expect(s.layers.get('w:BASE')?.holder?.userId).toBe('b');
    expect(s.flips.get('w:BASE')).toBe(1);
    s = applyLive(s, { type: 'diff', diffs: [{ key: 'w:BASE', before: L('b'), after: L('b'), flipped: false }] });
    expect(s.flips.get('w:BASE')).toBe(1);
  });
});
