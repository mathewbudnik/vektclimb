import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { MAP_VIEW, floorOf, labelBounds, viewsFor, worldOf } from './geometry';
import { placeWall } from './viewWalls';
import { layoutLabels, metricsFor, type LabelInput, type PlacedLabel } from './labels';
import { toScreen, type Box, type View } from './model';
import { buildTags, placeTags } from './tags';
import type { Viewer } from './print';

const raw = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
// The walls as the map draws them: pins, anchors and boxes in the map's view.
const gym: GymPayload = { ...raw, walls: raw.walls.map((w) => placeWall(w, MAP_VIEW).wall) };
const wallId = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = { userId: 'u', displayName: 'Ada Climber' };
const layer = (unit: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: `${unit}:BASE`, unit, unitKind: 'wall', tier: 'BASE', holder: who, heldPct: 0.7, contested: false, fading: false, standings: [], ...o,
});
const LAYERS: LayerStateDTO[] = [
  layer(wallId('Arch'), { heldPct: 0.9 }),
  layer(wallId('Portside'), { heldPct: 0.52, contested: true }),
  layer(wallId('Zone 1'), { heldPct: 0.8, fading: true }),
  layer(wallId('Zone 2')),
  layer(wallId('Zone 7'), { heldPct: 0.6 }),
  layer(wallId('Zone 14'), { fading: true }),
];
const layerFor = (id: string) => LAYERS.find((l) => l.unit === id);

const OUT: Viewer = { userId: null, crewUserIds: new Set() };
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
  const { open } = viewsFor(worldOf(gym.walls), size, tv);
  const v = view ? view(open) : open;
  return placeTags({ walls: gym.walls, layerFor, tier: 'BASE', view: v, bounds: labelBounds(size, tv), tv, viewer: tv ? { ...OUT, tv: true } : OUT, selectedId });
}

describe('layoutLabels on the real SST geometry', () => {
  for (const s of SIZES) {
    it(`${s.name}: no two labels overlap, and every tag is placed`, () => {
      const out = place(s.size, s.tv, null);
      noOverlaps(out);
      const tags = buildTags(gym.walls, layerFor, OUT);
      expect(out.length).toBe(tags.length);
      expect(out.every((l) => l.mode === 'tag')).toBe(true);
    });

    it(`${s.name}: a selected wall is not covered by any label`, () => {
      const sel = wallId('Zone 3');
      const out = place(s.size, s.tv, sel);
      noOverlaps(out);
      const { open } = viewsFor(worldOf(gym.walls), s.size, s.tv);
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
    const { open } = viewsFor(worldOf(gym.walls), size, false);
    const zoomed = { ...open, k: open.k * 2, x: open.x - 400, y: open.y - 300 };
    const sheet: Box = [1480, 0, 1920, 1080];
    const out = placeTags({ walls: gym.walls, layerFor, tier: 'BASE', view: zoomed, bounds: labelBounds(size, false), tv: false, viewer: OUT, selectedId: wallId('Arch'), avoid: [sheet] });
    noOverlaps(out);
    for (const l of out) expect(overlap(l.box, sheet)).toBe(false);
  });
});

describe('what the labels say', () => {
  it('derives short tags from data, never hardcoded names', () => {
    const tags = buildTags(gym.walls, () => undefined, OUT);
    expect(tags.length).toBe(gym.walls.length);
    for (const t of tags) {
      expect(t.text.length).toBeLessThanOrEqual(2);
      expect(t.glyph).toBeNull();
    }
    expect(tags.find((t) => t.id === wallId('Zone 3'))!.text).toBe('03');
    expect(tags.find((t) => t.id === wallId('Portside'))!.text).toBe('PO');
  });

  it('marks state with a glyph: held, contested, fading, none when neutral', () => {
    const g = (n: string) => buildTags(gym.walls, layerFor, OUT).find((t) => t.id === wallId(n))!.glyph;
    expect(g('Arch')).toBe('held');
    expect(g('Portside')).toBe('contested');
    expect(g('Zone 1')).toBe('fading');
    expect(g('Zone 20')).toBeNull();
  });

  it('inks the held glyph by holder, relative to the viewer, and a wall that shares an area keeps its own ink', () => {
    const ink = (v: Viewer, name: string) => buildTags(gym.walls, layerFor, v).find((t) => t.id === wallId(name))!.glyphInk;
    const me: Viewer = { userId: 'u', crewUserIds: new Set(['u']) };
    const mate: Viewer = { userId: 'x', crewUserIds: new Set(['x', 'u']) };
    expect(ink(me, 'Arch')).toBe('c'); // you hold it
    expect(ink(mate, 'Arch')).toBe('c'); // your crew holds it
    expect(ink(OUT, 'Arch')).toBe('v'); // someone else holds it
    expect(ink({ ...OUT, tv: true }, 'Arch')).toBe('c'); // the wall TV prints every holder cobalt
    const zone7 = (v: Viewer) => buildTags(gym.walls, layerFor, v).find((t) => t.id === wallId('Zone 7'))!.glyphInk;
    expect(zone7(me)).toBe('c');
    expect(zone7(OUT)).toBe('v');
    const open = [layer(wallId('Arch'), { holder: null })];
    expect(buildTags(gym.walls, (id) => open.find((l) => l.unit === id), OUT).find((t) => t.id === wallId('Arch'))!.glyphInk).toBe('k');
  });

  it('gives every wall its own label, area members included', () => {
    const members = gym.walls.filter((w) => w.regionId === gym.walls.find((x) => x.name === 'Zone 7')!.regionId);
    expect(members.length).toBeGreaterThan(2);
    const tags = buildTags(gym.walls, layerFor, OUT).filter((t) => members.some((m) => m.id === t.id));
    expect(tags).toHaveLength(members.length);
    expect(tags.every((t) => t.wallIds.length === 1)).toBe(true);
  });

  it('a selected wall in an area reads by its own layer', () => {
    const out = place([1920, 1080], false, wallId('Zone 7'));
    expect(out.filter((l) => l.mode === 'focus').map((l) => l.text)).toEqual(['Zone 7, base 60% held']);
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
