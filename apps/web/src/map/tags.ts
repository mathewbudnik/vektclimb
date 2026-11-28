// What the map labels say. One short tag per wall.
import type { GymWall, LayerStateDTO } from '@vekt/shared';
import { layoutLabels, metricsFor, type Glyph, type GlyphInk, type LabelInput, type PlacedLabel, type WallBox } from './labels';
import { inkFor, type Viewer } from './print';
import { layerMood, toScreen, wallKey, wallReadout, type Box, type TierName, type View } from './model';

export type Tag = {
  /** Wall a tap selects. */
  id: string;
  wallIds: string[];
  text: string;
  glyph: Glyph;
  /** Ink of a held glyph, relative to the viewer. */
  glyphInk: GlyphInk;
};

export type LayerFor = (wallId: string, regionId: string | null) => LayerStateDTO | undefined;

/** State marker: shape, not colour, tells the states apart. Only turf walls carry one. */
export function glyphOf(wall: GymWall, layer: LayerStateDTO | undefined): Glyph {
  if (!layer || wall.setStatus !== 'turf') return null;
  const mood = layerMood(layer);
  return mood === 'CONTESTED' ? 'contested' : mood === 'FADING' ? 'fading' : 'held';
}

/** The ink of a wall's held glyph: you or your crew cobalt, anyone else vermilion, no holder ink. The wall TV prints every holder cobalt. */
export function glyphInkOf(layer: LayerStateDTO | undefined, viewer: Viewer): GlyphInk {
  const f = inkFor(layer, viewer).faces;
  return f === 'both' ? 'k' : f;
}

export function buildTags(walls: GymWall[], layerFor: LayerFor, viewer: Viewer): Tag[] {
  return walls.map((w) => {
    const layer = layerFor(w.id, w.regionId);
    return { id: w.id, wallIds: [w.id], text: wallKey(w.name), glyph: glyphOf(w, layer), glyphInk: glyphInkOf(layer, viewer) };
  });
}

export type PlaceArgs = {
  walls: GymWall[];
  layerFor: LayerFor;
  tier: TierName;
  view: View;
  bounds: Box;
  tv: boolean;
  /** Who is looking: decides the held glyph's ink. */
  viewer: Viewer;
  selectedId: string | null;
  /** Wall-sheet box while a wall is selected. */
  avoid?: Box[];
  /** Climbs per wall in this tier (priority: busy walls get the best spots). */
  busy?: (wallId: string) => number;
};

const NUM = /-?\d+(?:\.\d+)?/g;
const boxOfPath = (d: string): [number, number, number, number] | null => {
  const n = (d.match(NUM) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
};
const partsCache = new WeakMap<GymWall, Box[]>();
/** World-space boxes around a wall's faces and cap (cached: walls don't change). */
const partsOf = (w: GymWall): Box[] => {
  let p = partsCache.get(w);
  if (!p) {
    p = [...w.prism.faces.map((f) => f.d), w.prism.cap].map(boxOfPath).filter((b): b is Box => b !== null);
    partsCache.set(w, p);
  }
  return p;
};

export function placeTags(a: PlaceArgs): PlacedLabel[] {
  const toBox = (b: Box): Box => [...toScreen(a.view, [b[0], b[1]]), ...toScreen(a.view, [b[2], b[3]])] as Box;
  const wallBoxes: WallBox[] = a.walls.map((w) => ({ id: w.id, box: toBox(w.iso.bbox as Box), parts: partsOf(w).map(toBox) }));
  const byId = new Map(a.walls.map((w) => [w.id, w]));
  const items: LabelInput[] = [];
  for (const t of buildTags(a.walls, a.layerFor, a.viewer)) {
    const w = byId.get(t.id)!;
    if (t.id === a.selectedId) continue; // the focus label replaces it
    items.push({ id: t.id, anchor: toScreen(a.view, w.iso.labelAnchor), text: t.text, glyph: t.glyph, glyphInk: t.glyphInk, priority: a.busy?.(t.id) ?? 0, owns: t.wallIds });
  }
  const sel = a.selectedId ? byId.get(a.selectedId) : undefined;
  if (sel) {
    const layer = a.layerFor(sel.id, sel.regionId);
    items.push({
      id: sel.id,
      anchor: toScreen(a.view, sel.iso.labelAnchor),
      text: wallKey(sel.name),
      glyph: glyphOf(sel, layer),
      glyphInk: glyphInkOf(layer, a.viewer),
      priority: 1000,
      focusText: wallReadout(sel, a.tier, layer),
      owns: [sel.id],
    });
  }
  return layoutLabels(items, {
    bounds: a.bounds,
    avoid: a.avoid,
    walls: wallBoxes,
    selectedId: a.selectedId,
    metrics: metricsFor(a.tv),
  });
}
