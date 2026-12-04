import { describe, expect, it } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { applyLive, emptyLive, shownTerritory } from './useGymLive';

const L = (holder: string | null): LayerStateDTO => ({
  key: 'w:BASE', unit: 'w', unitKind: 'wall', tier: 'BASE', holder: holder ? { userId: holder, displayName: holder } : null,
  heldPct: 1, contested: false, fading: false, standings: [],
});

describe('applyLive', () => {
  it('a game character is labelled on its name, in snapshots, diffs and sides', () => {
    const held = { ...L('a'), holder: { userId: 'char-sst-base-1', displayName: 'Pebble', character: true }, standings: [{ userId: 'char-sst-base-1', displayName: 'Pebble', live: 100, character: true }, { userId: 'u', displayName: 'Mat', live: 50 }] };
    let s = applyLive(emptyLive(), { type: 'snapshot', layers: [held], asOf: 1, territory: {} as never, sides: { 'char-sst-base-1': { name: 'Pebble', crew: false, character: true }, u: { name: 'Mat', crew: false } } });
    const l = s.layers.get(held.key)!;
    expect(l.holder!.displayName).toBe('Pebble (game character)');
    expect(l.standings.map((x) => x.displayName)).toEqual(['Pebble (game character)', 'Mat']);
    expect(s.territory!.sides['char-sst-base-1']!.name).toBe('Pebble (game character)');
    expect(s.territory!.sides.u!.name).toBe('Mat');
    s = applyLive(emptyLive(), { type: 'diff', diffs: [{ key: held.key, before: L('a'), after: held, flipped: true }] });
    expect(s.layers.get(held.key)!.holder!.displayName).toBe('Pebble (game character)');
  });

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

describe('shownTerritory', () => {
  const territory = [{ tier: 'CORE', areas: [{ regionId: 'r1', name: 'Zone 6 / Zone 7', holder: null, counts: {}, open: 2 }], gym: { holder: null, counts: {}, endsAt: 0 } }] as never;
  const crewMap = { sections: [{ regionId: 'r1', name: 'Zone 13 / Zone 14' }, { regionId: 'r2', name: 'Cave' }], gym: { holder: null, counts: {}, endsAt: 0 } } as never;

  it('names regions as climbers say them, in the territory and the crew map', () => {
    const t = shownTerritory('sst', { territory, crewMap }) as { territory: { areas: { name: string }[] }[]; crewMap: { sections: { name: string }[] } };
    expect(t.territory[0]!.areas[0]!.name).toBe('Hummingbird');
    expect(t.crewMap.sections.map((x) => x.name)).toEqual(['Comp Wall', 'Cave']);
  });
  it('leaves another gym alone, and tolerates a payload with no crew map', () => {
    const t = shownTerritory('katy', { territory }) as { territory: { areas: { name: string }[] }[] };
    expect(t.territory[0]!.areas[0]!.name).toBe('Zone 6 / Zone 7');
    expect('crewMap' in t).toBe(false);
  });
});
