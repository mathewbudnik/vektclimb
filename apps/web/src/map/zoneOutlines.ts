// The gym's zones drawn on the floor (owner 2026-12-11: "more obvious zone lines on the map itself… when you zoom
// out, you can see some sort of zones"). A zone is a region: the walls that share a region id. Its outline is the
// region's traced pad when the gym has one, else the hull of its walls' floor zones. Its name is what climbers call
// the structure: the shared start of its walls' shown names ("Hummingbird 6", "Hummingbird 7" → "Hummingbird").
import type { GymWall, Pads } from '@vekt/shared';
import { areaName } from './areaName';
import type { Pt } from './model';

export type ZoneShape = { id: string; name: string; outline: Pt[] };

/** Convex hull, counter-clockwise (Andrew's monotone chain). */
export function hull(points: Pt[]): Pt[] {
  const ps = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (ps.length < 3) return ps;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of [...ps].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** A zone's name from its walls' shown names: their shared leading words, less a trailing number. */
export function zoneName(names: string[]): string {
  if (names.length === 0) return '';
  const words = names.map((n) => n.trim().split(/\s+/));
  const common: string[] = [];
  for (let i = 0; i < words[0]!.length; i++) {
    const w = words[0]![i]!;
    if (words.every((ws) => ws[i] === w)) common.push(w);
    else break;
  }
  const base = common.join(' ').replace(/\s*\d+$/, '').trim();
  // Plastic's own numbering ("Zone 6", "Zone 7") has no structure name: say the range, "Zones 6–7".
  if (!base || /^zones?$/i.test(base)) return areaName(names.join(' / '));
  return base;
}

/** One shape per region that has walls, in the walls' order. Walls with no region draw no zone. */
export function zoneShapes(walls: Pick<GymWall, 'name' | 'regionId' | 'zone' | 'polyline'>[], pads: Pads | undefined): ZoneShape[] {
  const by = new Map<string, typeof walls>();
  for (const w of walls) if (w.regionId) by.set(w.regionId, [...(by.get(w.regionId) ?? []), w]);
  return [...by].flatMap(([id, ws]) => {
    const pad = pads?.[id]?.outline;
    const outline = pad ?? hull(ws.flatMap((w) => w.zone ?? w.polyline));
    return outline.length >= 3 ? [{ id, name: zoneName(ws.map((w) => w.name)), outline }] : [];
  });
}

/** A polygon's area centroid (its vertex mean when it has no area). */
export function centroid(poly: Pt[]): Pt {
  let a = 0;
  let cx = 0;
  let cy = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const c = p[0] * q[1] - q[0] * p[1];
    a += c;
    cx += (p[0] + q[0]) * c;
    cy += (p[1] + q[1]) * c;
  });
  if (Math.abs(a) < 1e-9) return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
  return [cx / (3 * a), cy / (3 * a)];
}
