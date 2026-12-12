// The real walls' paint (owner 2026-12-12: walls plain, coloured like the gym). Every value is a pixel picked from
// the owner's photos in docs/reference/sst-wall-colours, on bare paint: the first of each pair from a lit panel,
// the second from a shaded one.
import { plasticName, structureOf, type GymSlug } from '@vekt/shared';

/** A paint as [lit, shaded]. */
export type Tone = readonly [string, string];

const BLUE: Tone = ['#658591', '#4B6670'];
const GREEN: Tone = ['#559A8D', '#487B6C'];
const WHITE: Tone = ['#DDE2DE', '#D9D9D0'];
const GREY: Tone = ['#878C81', '#75796D'];

/** A wall's paint: its side faces take `faces` in turn along the wall, its top takes `cap`. */
export type WallPaint = { faces: readonly Tone[]; cap: string };

/** A gym with no colourway yet: white on the lit side, grey on the shaded one. */
const PLAIN: WallPaint = { faces: [[WHITE[0], GREY[0]]], cap: WHITE[0] };

const COLOURWAYS: Partial<Record<GymSlug, Record<string, Tone>>> = {
  sst: { Hummingbird: BLUE, 'Wave Wall': BLUE, 'Comp Wall': GREEN, Geo: GREEN, Pearl: WHITE },
};

// TEMP (option mock-ups): which treatment to draw, from localStorage.
const variant = (): string => (typeof localStorage === 'undefined' ? 'a' : (localStorage.getItem('wallsVariant') ?? 'a'));

export function wallPaint(slug: GymSlug, wallName: string): WallPaint {
  const { name, order } = structureOf(slug, plasticName(wallName));
  const tone = COLOURWAYS[slug]?.[name];
  if (!tone) return PLAIN;
  if (tone === WHITE) return { faces: [WHITE], cap: WHITE[0] };
  const v = variant();
  if (v === 'b') {
    const cycle = [WHITE, tone, WHITE, GREY];
    return { faces: cycle.map((_, i) => cycle[(i + order) % cycle.length]!), cap: WHITE[0] };
  }
  if (v === 'c') return { faces: [[WHITE[0], GREY[0]]], cap: tone[0] };
  return { faces: [tone], cap: WHITE[0] };
}

/** A side face's fill: `key` is the face's (`part.edge`), `right` whether it faces right (the lit side). */
export function faceFill(paint: WallPaint, key: string, right: boolean): string {
  const i = Number.parseInt(key.split('.')[1] ?? '0', 10) || 0;
  return paint.faces[i % paint.faces.length]![right ? 0 : 1];
}
