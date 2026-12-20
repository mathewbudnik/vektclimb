// A printed climb tag as the owner picked it (2026-12-18): portrait, the top third blank because it is cut off or bolted
// under a hold; then a small QR with the wall and the date set beside it, the grade in plain Arial Bold as large as fits,
// and a thin bar in the tag color along the bottom. No setter and no color name. Sizes are millimetres on US letter.
import { tagLink, type GymPayload, type RealGrades } from '@vekt/shared';
import { GYM_TZ } from '../../feed/cards/parts';
import { holdLook } from '../../map/holdLook';

/** Tags to a sheet, biggest tag first: the stops of the size slider. */
export const SIZES = [4, 6, 9, 12, 16, 20, 25, 30] as const;
export type Size = (typeof SIZES)[number];
export const PAGE = { w: 215.9, h: 279.4, margin: 9, gap: 4 };
export const GRID: Record<Size, { cols: number; rows: number }> = {
  4: { cols: 2, rows: 2 },
  6: { cols: 3, rows: 2 },
  9: { cols: 3, rows: 3 },
  12: { cols: 4, rows: 3 },
  16: { cols: 4, rows: 4 },
  20: { cols: 5, rows: 4 },
  25: { cols: 5, rows: 5 },
  30: { cols: 6, rows: 5 },
};
export const tagSize = (size: Size) => {
  const { cols, rows } = GRID[size];
  return { w: (PAGE.w - 2 * PAGE.margin - (cols - 1) * PAGE.gap) / cols, h: (PAGE.h - 2 * PAGE.margin - (rows - 1) * PAGE.gap) / rows };
};

/** Items split into pages of `perPage`. */
export const pages = <T>(items: T[], perPage: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / perPage) }, (_, i) => items.slice(i * perPage, (i + 1) * perPage));

/** Everything one tag prints. */
export type TagContent = { id: string; wallId: string; grade: string; color: string; color2: string | null; wall: string; date: string; setAt: number; qr: string };

const DAY = 86_400_000;
/** "Dec 18, 2026", in the gym's zone. */
const longDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: GYM_TZ });
export const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: GYM_TZ });

/** The tags for everything up in the gym now, wall by wall, each wall left to right; climbs with no grade get none. */
export function tagsOf(gym: GymPayload, grades: RealGrades, nameOf: (wall: string) => string): { tags: TagContent[]; ungraded: Map<string, number> } {
  const ungraded = new Map<string, number>();
  const tags = gym.walls.flatMap((w) =>
    gym.climbs
      .filter((c) => c.wallId === w.id && !c.isFeature)
      .sort((a, b) => a.spatialIndex - b.spatialIndex)
      .flatMap((c): TagContent[] => {
        const grade = grades[c.id];
        if (!grade) {
          ungraded.set(w.id, (ungraded.get(w.id) ?? 0) + 1);
          return [];
        }
        const two = c.holdColor2 && c.holdColor2 !== c.holdColor ? holdLook(c.holdColor2).background : null;
        return [{ id: c.id, wallId: w.id, grade: grade.label, color: holdLook(c.holdColor).background, color2: two, wall: nameOf(w.name), date: c.setAt ? longDate(c.setAt) : '', setAt: c.setAt ?? 0, qr: tagLink(gym.gym.slug, w.id) }];
      }),
  );
  return { tags, ungraded };
}

/** The walls with climbs set in the last 7 days: the weekly print. */
export const newWalls = (tags: TagContent[], now: number): string[] => [...new Set(tags.filter((t) => t.setAt > now - 7 * DAY).map((t) => t.wallId))];

type Box = { x: number; y: number; w: number; h: number };
type Font = { size: number; stretch: number };
export type Line = Box & { kind: 'wall' | 'date'; text: string; font: Font };
/** A text's width in em at the tag font's narrowest (75%) and normal width, set at `mm`. */
export type Measure = (text: string, weight: number, mm: number) => [number, number];

/** A figure's height, as a share of the font size (Arial Bold: its V is 0.667 em wide, a digit 0.556). */
const ARIAL_CAP = 0.716;
const PT = 25.4 / 72;
/** pad: side margin; band: the color bar; qr: the QR's side, never too small to scan; wall, date: type sizes in pt. */
const spec = (w: number) => {
  const k = w / tagSize(16).w;
  return { pad: 2 * k, band: Math.max(2.4, 3 * k), gap: 2.4 * k, qr: Math.min(18, Math.max(10, 11 * k)), wall: 10.5 * k, date: 9.5 * k };
};

/** The biggest type up to `max` (mm) that keeps `text` within `w` (mm), narrowing it before shrinking it. */
function fit(text: string, weight: number, w: number, max: number, measure: Measure): Font {
  const [e75, e100] = measure(text, weight, max);
  const size = Math.min(max, w / e75);
  const stretch = Math.max(75, Math.min(100, 75 + ((w / size - e75) / (e100 - e75)) * 25));
  return { size, stretch: Math.floor(stretch * 10) / 10 };
}

/** Where everything on a tag sits, mm: stacked up from the bottom edge, never into the top third. */
export function tagLayout(size: Size, t: Pick<TagContent, 'grade' | 'wall' | 'date'>, measure: Measure) {
  const { w: W, h: H } = tagSize(size);
  const s = spec(W);
  const inner = W - 2 * s.pad;
  const third = H / 3;
  const band: Box = { x: 0, y: H - s.band, w: W, h: s.band };
  const lh = (pt: number) => pt * PT * 1.18;
  const textH = lh(s.wall) + lh(s.date);
  const infoH = Math.max(s.qr, textH);
  const gradeFoot = band.y - s.gap;
  const gradeMax = Math.min(gradeFoot - s.gap * 0.8 - infoH - third - 0.4, gradeFoot - H / 2);
  const font: Font = { size: Math.min(gradeMax / ARIAL_CAP, inner / (0.667 + 0.556 * (t.grade.length - 1))), stretch: 100 };
  const gh = font.size * ARIAL_CAP;
  const grade = { x: 0, y: gradeFoot - gh, w: W, h: gh, font };
  const infoY = Math.max(third + 0.4, gradeFoot - gh - s.gap * 0.8 - infoH);
  const lines: Line[] = [];
  const line = (kind: Line['kind'], text: string, x: number, y: number, w: number, pt: number) =>
    text && lines.push({ kind, text, x, y, w, h: lh(pt), font: fit(text, kind === 'wall' ? 700 : 500, w, pt * PT, measure) });
  const qr: Box = { x: s.pad, y: infoY, w: s.qr, h: s.qr };
  const x = s.pad + s.qr + s.pad;
  const w = W - s.pad - x;
  const y = infoY + (infoH - textH) / 2;
  line('wall', t.wall, x, y, w, s.wall);
  line('date', t.date, x, y + lh(s.wall), w, s.date);
  return { band, grade, qr, lines };
}
