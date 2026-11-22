// Pure helpers over the gym payload: tiers, per-wall climbs, label text, view math.
import type { GymClimb, GymPayload, GymWall, LayerStateDTO, TierName } from '@vekt/shared';

export type { TierName };
export type Pt = [number, number];
export type View = { x: number; y: number; k: number };

const COS30 = Math.cos(Math.PI / 6);

/** The tier a graded climb counts in, from the gym's bands. Ungraded climbs have none. */
export function tierOf(grade: number | null, bands: GymPayload['gym']['config']['tierBands']): TierName | null {
  if (grade === null) return null;
  for (const b of bands) if (grade >= b.min && (b.max === null || grade <= b.max)) return b.tier;
  return null;
}

export function bandLabel(tier: TierName, bands: GymPayload['gym']['config']['tierBands']): string {
  const b = bands.find((x) => x.tier === tier);
  if (!b) return '';
  return b.max === null ? `V${b.min}+` : `V${b.min}–${b.max}`;
}

export function climbsByWall(climbs: GymClimb[]): Map<string, GymClimb[]> {
  const m = new Map<string, GymClimb[]>();
  for (const c of climbs) m.set(c.wallId, [...(m.get(c.wallId) ?? []), c]);
  for (const list of m.values()) list.sort((a, b) => a.spatialIndex - b.spatialIndex);
  return m;
}

/** Short key for a wall's callout tag: its trailing number ("Zone 14" → "14"), else two letters. */
export function wallKey(name: string): string {
  const n = /(\d+)\s*$/.exec(name);
  if (n) return n[1]!.padStart(2, '0');
  return name.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase() || '··';
}

/** The callout readout: `NAME // TIER NN% HELD`, or the set state when there is no holder. */
export function wallReadout(wall: GymWall, tier: TierName, layer: LayerStateDTO | undefined): string {
  const name = wall.name.toUpperCase();
  if (wall.setStatus === 'stripped') return `${name} // STRIPPED`;
  if (wall.setStatus === 'fresh') return `${name} // FRESH SET`;
  if (!layer) return `${name} // —`;
  if (layer.state === 'FRESH SET') return `${name} // FRESH SET`;
  const pct = `${Math.round(layer.heldPct * 100)}%`;
  return `${name} // ${tier} ${pct} ${layer.state === 'HELD' ? 'HELD' : layer.state}`;
}

/** Plan point (z = 0) under an iso point: inverse of isoProject. */
export function planAt([sx, sy]: Pt): Pt {
  const a = sx / COS30; // x − y
  const b = 2 * sy; // x + y
  return [(a + b) / 2, (b - a) / 2];
}

export type Box = [x0: number, y0: number, x1: number, y1: number];

/** Fit a world box into a screen rect, centered. `pad` is the fraction left as margin. */
export function fitView(world: Box, rect: Box, pad = 0.06): View {
  const ww = world[2] - world[0];
  const wh = world[3] - world[1];
  const rw = rect[2] - rect[0];
  const rh = rect[3] - rect[1];
  const k = Math.min(rw / ww, rh / wh) * (1 - pad);
  return {
    k,
    x: rect[0] + (rw - ww * k) / 2 - world[0] * k,
    y: rect[1] + (rh - wh * k) / 2 - world[1] * k,
  };
}

/** Zoom by `factor` keeping the screen point `p` fixed, clamped to [min, max]. */
export function zoomAt(v: View, p: Pt, factor: number, min: number, max: number): View {
  const k = Math.min(max, Math.max(min, v.k * factor));
  const f = k / v.k;
  return { k, x: p[0] - (p[0] - v.x) * f, y: p[1] - (p[1] - v.y) * f };
}

export const toScreen = (v: View, [x, y]: Pt): Pt => [x * v.k + v.x, y * v.k + v.y];
