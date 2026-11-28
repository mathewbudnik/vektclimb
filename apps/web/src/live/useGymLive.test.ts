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

  it('keeps the area and gym summary from a snapshot, replaces it on a territory message, and keeps it when a snapshot has none', () => {
    const t = { territory: [{ tier: 'BASE' as const, areas: [], gym: { holder: 'a', counts: { a: 1 }, endsAt: 9 } }], sides: { a: { name: 'Ana', crew: false } }, timeZone: 'Europe/London' };
    let s = applyLive(emptyLive(), { type: 'snapshot', layers: [], asOf: 1, ...t });
    expect(s.territory).toEqual(t);
    s = applyLive(s, { type: 'snapshot', layers: [L('a')], asOf: 2 });
    expect(s.territory).toEqual(t);
    const next = { ...t, territory: [{ ...t.territory[0]!, gym: { holder: 'b', counts: { b: 2 }, endsAt: 9 } }] };
    s = applyLive(s, { type: 'territory', ...next });
    expect(s.territory?.territory[0]!.gym.holder).toBe('b');
    expect(applyLive(emptyLive(), { type: 'diff', diffs: [] }).territory).toBeNull();
  });

  it('carries the crew map from a snapshot and from a territory message', () => {
    const crewMap = { sections: [], gym: { holder: null, counts: {}, endsAt: 9 } };
    const t = { territory: [], sides: {}, crewMap };
    expect(applyLive(emptyLive(), { type: 'snapshot', layers: [], asOf: 1, ...t }).territory?.crewMap).toEqual(crewMap);
    expect(applyLive(emptyLive(), { type: 'territory', ...t }).territory?.crewMap).toEqual(crewMap);
  });
});
