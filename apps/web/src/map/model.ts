// Pure helpers over the gym payload: tiers, per-wall climbs, label text, view math.
import { pieceName, plasticName, type GymSlug, type GymClimb, type GymPayload, type GymWall, type LayerStateDTO, type TierName } from '@vekt/shared';

export type { TierName };
export type Pt = [number, number];
export type View = { x: number; y: number; k: number };

const COS30 = Math.cos(Math.PI / 6);

/** A climb with a grade: the map's climb counts and chips show every one of them, at any tier. */
export const graded = (c: { gradeNumeric: number | null }): boolean => c.gradeNumeric !== null;

/** The tier a graded climb counts in, from the gym's bands. Ungraded climbs have none. */
export function tierOf(grade: number | null, bands: GymPayload['gym']['config']['tierBands']): TierName | null {
  if (grade === null) return null;
  for (const b of bands) if (grade >= b.min && (b.max === null || grade <= b.max)) return b.tier;
  return null;
}

export function climbsByWall(climbs: GymClimb[]): Map<string, GymClimb[]> {
  const m = new Map<string, GymClimb[]>();
  for (const c of climbs) m.set(c.wallId, [...(m.get(c.wallId) ?? []), c]);
  for (const list of m.values()) list.sort((a, b) => a.spatialIndex - b.spatialIndex);
  return m;
}

/** The gym payload as the app shows it: every wall under its climbers' name ("Zone 15" → "Comp Wall 15"). Done once, where the payload arrives. */
export const shownGym = (slug: GymSlug, payload: GymPayload): GymPayload => ({ ...payload, walls: payload.walls.map((w) => ({ ...w, name: pieceName(slug, w.name) })) });

/** Short key for a wall's callout tag: its trailing number ("Zone 14" → "14"), else two letters. */
export function wallKey(shown: string): string {
  const name = plasticName(shown);
  const n = /(\d+)\s*$/.exec(name);
  if (n) return n[1]!.padStart(2, '0');
  return name.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase() || '··';
}

export type LayerMood = 'HELD' | 'CONTESTED' | 'FADING';

/** CONTESTED outranks FADING: a close race is the news even when the leader is slipping. */
export const layerMood = (l: LayerStateDTO): LayerMood => (l.contested ? 'CONTESTED' : l.fading ? 'FADING' : 'HELD');

/**
 * Ink density (0..1) of a wall face for a layer. HELD % sets it, the shaded side runs denser;
 * FADING thins it (a hatch is overprinted on top, see IsoWall).
 */
export function layerDensity(l: LayerStateDTO, shade: number): number {
  const d = Math.max(0.125, l.heldPct * (0.6 + 0.4 * shade));
  return l.fading && !l.contested ? Math.max(0.0625, d * 0.5) : d;
}

/** Two-letter-or-less initials from a display name; '—' when there is no holder. */
export function initials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  const [a, b] = [parts[0]!, parts[1]];
  return (Array.from(a)[0]! + (b ? Array.from(b)[0]! : '')).toUpperCase();
}

/**
 * The callout readout, in plain sentence copy: `Zone 12, 64% held` (or contested / fading).
 */
export function wallReadout(wall: GymWall, layer: LayerStateDTO | undefined): string {
  const name = wall.name;
  if (wall.setStatus === 'stripped') return `${name}, stripped`;
  if (wall.setStatus === 'fresh') return `${name}, fresh set${wall.freshTarget ? `, ${wall.freshProgress} of ${wall.freshTarget}` : ''}`;
  if (!layer) return name;
  return `${name}, ${Math.round(layer.heldPct * 100)}% ${layerMood(layer).toLowerCase()}`;
}

/** Plan point (z = 0) under a map point: inverse of `projector` at the map's fixed angle. */
export function planAt([sx, sy]: Pt, angle = Math.PI / 4): Pt {
  const diff = sx / COS30; // X − Y
  const sum = sy / 0.62; // X + Y
  const X = (sum + diff) / 2;
  const Y = (sum - diff) / 2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [X * c + Y * s + 500, -X * s + Y * c + 300];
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

/**
 * A wall's opacity at rest: a wall with no graded climbs recedes on the old map. On the map-first map (`solid`) it stays
 * opaque: at 0.42 the floor and the walls behind showed through it, and a stripped zone read as a drawing bug (owner 2026-12-16).
 */
export const restOpacity = (live: number, base: boolean, solid: boolean): number => (live === 0 && base && !solid ? 0.42 : 1);

/** How far a muted wall drops back: 32 % behind a selected wall, 45 % behind a mouse hover. */
export const mutedOpacity = (selected: boolean): number => (selected ? 0.32 : 0.45);

/**
 * Mouse hover on a wall or its zone lights it up and mutes the rest. With a wall selected the
 * selection wins: every other wall is muted and hover does nothing.
 */
export function emphasisFor(
  hoverId: string | null,
  selectedWallId: string | null,
  wallIds: string[],
  /** The walls of the area the camera is framing: with no wall selected, everything outside it is muted. */
  areaWallIds: string[] | null = null,
): Map<string, 'hover' | 'muted'> {
  const out = new Map<string, 'hover' | 'muted'>();
  if (selectedWallId !== null) {
    for (const id of wallIds) if (id !== selectedWallId) out.set(id, 'muted');
    return out;
  }
  if (areaWallIds) {
    const inside = new Set(areaWallIds);
    for (const id of wallIds) if (!inside.has(id)) out.set(id, 'muted');
    return out;
  }
  if (!hoverId) return out;
  for (const id of wallIds) out.set(id, id === hoverId ? 'hover' : 'muted');
  return out;
}
