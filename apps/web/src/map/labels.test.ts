import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { MAP_VIEW, floorOf, labelBounds, viewsFor, worldOf } from './geometry';
import { placeWall } from './viewWalls';
import { layoutLabels, metricsFor, type LabelInput, type PlacedLabel } from './labels';
import { toScreen, type Box, type View } from './model';
import { buildTags, placeTags, regionKey } from './tags';

const raw = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
// The walls as the map draws them: pins, anchors and boxes in the map's view.
const gym: GymPayload = { ...raw, walls: raw.walls.map((w) => placeWall(w, MAP_VIEW).wall) };
const wallId = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = { userId: 'u', displayName: 'Ada Climber' };
const layer = (unit: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${unit}:BASE`, unit, unitKind: 'wall', tier: 'BASE', holder: who, heldPct: 0.7, contested: false, fading: false, standings: [], ...o,
});
const regionOf = (name: string) => gym.walls.find((w) => w.name === name)!.regionId!;
const LAYERS: LayerStateDTO[] = [
  layer(wallId('Arch'), { heldPct: 0.9 }),
  layer(wallId('Portside'), { heldPct: 0.52, contested: true }),
  layer(wallId('Zone 1'), { heldPct: 0.8, fading: true }),
  layer(wallId('Zone 2')),
  layer(regionOf('Zone 7'), { unitKind: 'region', heldPct: 0.6 }), // pools Zones 6-12
  layer(regionOf('Zone 14'), { unitKind: 'region', fading: true }), // pools Zones 13-18
];
const layerFor = (id: string, regionId: string | null) =>
  LAYERS.find((l) => l.unit === id) ?? (regionId ? LAYERS.find((l) => l.unit === regionId) : undefined);

const overlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const noOverlaps = (out: PlacedLabel[]) => {
  for (const a of out) for (const b of out) if (a !== b) expect(overlap(a.box, b.box), `${a.text} vs ${b.text}`).toBe(false);
};

const SIZES: { name: string; size: [number, number]; tv: boolean }[] = [
  { name: 'phone 390x844', size: [390, 844 - 56], tv: false },
  { name: 'desktop 1920x1080', size: [1920, 1080], tv: false },
  { name: 'tv 1920x1080 (map column)', size: [1230, 790], tv: true },
];

function place(size: [number, number], tv: boolean, selectedId: string | null, view?: (open: View) => View) {
  const { open } = viewsFor(worldOf(floorOf(gym)), size, tv);
  const v = view ? view(open) : open;
  return placeTags({ walls: gym.walls, layerFor, tier: 'BASE', view: v, bounds: labelBounds(size, tv), tv, selectedId });
}

describe('layoutLabels on the real SST geometry', () => {
  for (const s of SIZES) {
    it(`${s.name}: no two labels overlap, and every tag is placed`, () => {
      const out = place(s.size, s.tv, null);
      noOverlaps(out);
      const tags = buildTags(gym.walls, layerFor);
      expect(out.length).toBe(tags.length);
      expect(out.every((l) => l.mode === 'tag')).toBe(true);
    });

    it(`${s.name}: a selected wall is not covered by any label`, () => {
      const sel = wallId('Zone 3');
      const out = place(s.size, s.tv, sel);
      noOverlaps(out);
      const { open } = viewsFor(worldOf(floorOf(gym)), s.size, s.tv);
      const w = gym.walls.find((x) => x.id === sel)!;
      const body: Box = [...toScreen(open, [w.iso.bbox[0], w.iso.bbox[1]]), ...toScreen(open, [w.iso.bbox[2], w.iso.bbox[3]])] as Box;
      for (const l of out) expect(overlap(l.box, body), `${l.text} covers the selected wall`).toBe(false);
    });
  }

  it('keeps tag text at the mono size or larger', () => {
    expect(metricsFor(false).fontSize).toBeGreaterThanOrEqual(11);
    expect(metricsFor(true).fontSize).toBeGreaterThan(metricsFor(false).fontSize);
  });

  it('stays clear of the reserved sheet when zoomed in', () => {
    const size: [number, number] = [1920, 1080];
    const { open } = viewsFor(worldOf(floorOf(gym)), size, false);
    const zoomed = { ...open, k: open.k * 2, x: open.x - 400, y: open.y - 300 };
    const sheet: Box = [1480, 0, 1920, 1080];
    const out = placeTags({ walls: gym.walls, layerFor, tier: 'BASE', view: zoomed, bounds: labelBounds(size, false), tv: false, selectedId: wallId('Arch'), avoid: [sheet] });
    noOverlaps(out);
    for (const l of out) expect(overlap(l.box, sheet)).toBe(false);
  });
});

describe('what the labels say', () => {
  it('derives short tags from data, never hardcoded names', () => {
    const tags = buildTags(gym.walls, () => undefined);
    expect(tags.length).toBe(gym.walls.length);
    for (const t of tags) {
      expect(t.text.length).toBeLessThanOrEqual(2);
      expect(t.glyph).toBeNull();
    }
    expect(tags.find((t) => t.id === wallId('Zone 3'))!.text).toBe('03');
    expect(tags.find((t) => t.id === wallId('Portside'))!.text).toBe('PO');
  });

  it('marks state with a glyph: held, contested, fading, none when neutral', () => {
    const g = (n: string) => buildTags(gym.walls, layerFor).find((t) => t.id === wallId(n))!.glyph;
    expect(g('Arch')).toBe('held');
    expect(g('Portside')).toBe('contested');
    expect(g('Zone 1')).toBe('fading');
    expect(g('Zone 20')).toBeNull();
  });

  it('gives a pooled region one label, not one per member', () => {
    const members = gym.walls.filter((w) => w.regionId === regionOf('Zone 7'));
    expect(members.length).toBeGreaterThan(2);
    const tags = buildTags(gym.walls, layerFor).filter((t) => members.some((m) => m.id === t.id));
    expect(tags).toHaveLength(1);
    expect([...tags[0]!.wallIds].sort()).toEqual(members.map((m) => m.id).sort());
    expect(tags[0]!.text).toBe('06–12');
    const placed = place([1920, 1080], false, null).filter((l) => members.some((m) => m.id === l.id));
    expect(placed).toHaveLength(1);
  });

  it('summarises a mixed-name region by its codes', () => {
    expect(regionKey(gym.walls.filter((w) => ['Portside', 'Starboard'].includes(w.name)))).toBe('PO+ST');
  });

  it('shows the full readout only for the selected wall', () => {
    expect(place([1920, 1080], false, null).filter((l) => l.mode === 'focus')).toHaveLength(0);
    const out = place([1920, 1080], false, wallId('Arch'));
    const focus = out.filter((l) => l.mode === 'focus');
    expect(focus).toHaveLength(1);
    expect(focus[0]!.id).toBe(wallId('Arch'));
    expect(focus[0]!.text).toBe('ARCH // BASE 90% HELD');
    expect(out.filter((l) => l.mode === 'tag').every((l) => l.text.length <= 5)).toBe(true);
  });

  it('a selected pooled member reads POOLED, beside the region tag', () => {
    const out = place([1920, 1080], false, wallId('Zone 9'));
    expect(out.filter((l) => l.mode === 'focus').map((l) => l.text)).toEqual(['ZONE 9 // BASE 60% HELD // POOLED']);
  });
});

describe('layoutLabels', () => {
  it('moves a crowded tag off its anchor with a short leader, and never overlaps', () => {
    const items: LabelInput[] = Array.from({ length: 12 }, (_, i) => ({
      id: `w${i}`, anchor: [100 + (i % 3) * 4, 100 + i] as [number, number], text: String(i).padStart(2, '0'), glyph: null, priority: i, owns: [`w${i}`],
    }));
    const out = layoutLabels(items, { bounds: [0, 0, 300, 300] });
    expect(out).toHaveLength(12);
    noOverlaps(out);
    expect(out.some((l) => l.leader)).toBe(true);
    for (const l of out) if (l.leader) expect(Math.hypot(l.leader[1][0] - l.leader[0][0], l.leader[1][1] - l.leader[0][1])).toBeLessThan(80);
  });
});
