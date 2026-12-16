// Pure planning for copying a VEKT setting day into Plastic (gap G1 / row 1.31). No I/O, no network.
// Input: one day as GET /api/setter/gyms/:slug/day/:date returns it (trimmed), and a lookup of Plastic's ids
// (walls with their gym-map placement, circuits = hold colours, grades). Output: per wall, the new pending set
// Plastic would get and, per climb, its colour, grade and dot. Anything that can't be matched exactly is listed
// as not sent, never guessed.
import type { Placement, Pt } from '../../apps/worker/src/plastic/place';

export type DayClimb = {
  id: string;
  colorId: string | null;
  grade: number | null;
  status: number;
  pin: Pt | null;
  stretch: number | null;
  pos: number | null;
  /** How many setters hold it. */
  setters: number;
  stripped: boolean;
};
export type DayInput = {
  date: string;
  colors: { id: string; name: string; hex: string; hex2: string | null }[];
  walls: { id: string; name: string; set: { id: string; status: string; climbs: DayClimb[] } | null }[];
};
export type PlasticLookup = {
  gym: string;
  plasticGymId: string;
  walls: { id: string; name: string; wall_set_id: string; placement: Placement }[];
  circuits: { id: string; name: string; color: string; color_secondary: string | null }[];
  grades: { id: string; name: string }[];
};

export type PlannedClimb = {
  setterClimbId: string;
  colour: string;
  circuitId: string;
  grade: string;
  gradeId: string;
  /** Plastic's dot, "x,y" in the wall's own 500x300 drawing; null leaves it for placing by hand. */
  location: string | null;
};
export type Skipped = { setterClimbId: string; reason: string };
export type WallPlan = {
  vektWallId: string;
  vektWallName: string;
  vektSetId: string;
  plasticWallId: string | null;
  plasticWallName: string | null;
  /** The wall's live Plastic set today; it stays live until the owner presses Publish Set. */
  liveWallSetId: string | null;
  setName: string;
  climbs: PlannedClimb[];
  skipped: Skipped[];
  /** Why the whole wall is left out, if it is. */
  refused?: string;
};

/** Plastic's dot frame is the wall's own drawing, 500x300. */
const FRAME: Pt = [500, 300];

/** The inverse of `placeOnLayer`: a point on the 1000x600 gym map layer back into the wall's own drawing. */
export function wallPointOf([X, Y]: Pt, at: Placement): Pt {
  const rad = (at.rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = X - at.posX - 251;
  const dy = Y - at.posY - 151;
  const sx = dx * cos + dy * sin;
  const sy = -dx * sin + dy * cos;
  return [Math.round((sx / at.scaleX + 250) * 100) / 100, Math.round((sy / at.scaleY + 150) * 100) / 100];
}

/** VEKT's seeded walls are `<gym>-w<Plastic wall id>`; walls made in VEKT have no Plastic twin. */
export function plasticWallIdOf(gym: string, vektWallId: string): string | null {
  const m = new RegExp(`^${gym}-w(\\d+)$`).exec(vektWallId);
  return m ? m[1]! : null;
}

/** Plastic's own set name for a reset, as its reset form fills it in ("Dec 15 Set"). */
export function setNameOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return `${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${d.getUTCDate()} Set`;
}

/** The note on a set VEKT made; the sender refuses to make a second one with the same note. */
export const vektNoteOf = (date: string): string => `Added by VEKT from the ${date} setting day`;

const norm = (hex: string | null | undefined) => (hex ? hex.trim().toLowerCase() : null);

/**
 * A climb is taken when it has a spot on the wall, a setter, or is ticked off (status 5+). Planned grades no one has
 * taken are the day's bank, not boulders on the wall. Taken is not ticked off: VEKT status stays as it is.
 */
export const isTaken = (c: DayClimb): boolean => c.pin !== null || c.setters > 0 || c.status >= 5;

/** Left to right along the wall as the board orders it: stretch, then place in the stretch; unplaced last. */
const alongWall = (a: DayClimb, b: DayClimb) =>
  (a.stretch ?? 99) - (b.stretch ?? 99) || (a.pos ?? 99) - (b.pos ?? 99) || a.id.localeCompare(b.id);

/**
 * includeBank: also plan climbs no one has taken. ungradedAsUnknown: send a climb with no grade as Plastic's own "v?"
 * (off by default: a spot taken before its grade is picked would otherwise go over as v? for good).
 */
export function planDay(day: DayInput, lookup: PlasticLookup, opts: { includeBank?: boolean; ungradedAsUnknown?: boolean } = {}): WallPlan[] {
  const colorOf = new Map(day.colors.map((c) => [c.id, c]));
  const gradeIdOf = new Map(lookup.grades.map((g) => [g.name.toLowerCase(), g.id]));
  const plans: WallPlan[] = [];
  for (const w of day.walls) {
    if (!w.set || w.set.status !== 'pending') continue;
    const plasticId = plasticWallIdOf(lookup.gym, w.id);
    const pw = plasticId ? lookup.walls.find((x) => x.id === plasticId) : undefined;
    const plan: WallPlan = {
      vektWallId: w.id,
      vektWallName: w.name,
      vektSetId: w.set.id,
      plasticWallId: pw?.id ?? null,
      plasticWallName: pw?.name ?? null,
      liveWallSetId: pw?.wall_set_id ?? null,
      setName: setNameOf(day.date),
      climbs: [],
      skipped: [],
    };
    if (!pw) plan.refused = plasticId ? `Plastic has no wall ${plasticId}` : 'made in VEKT, no Plastic wall';
    for (const c of [...w.set.climbs].sort(alongWall)) {
      const skip = (reason: string) => plan.skipped.push({ setterClimbId: c.id, reason });
      if (c.stripped) continue;
      if (!opts.includeBank && !isTaken(c)) {
        skip('not taken yet (no spot, no setter)');
        continue;
      }
      if (!pw) continue;
      const colour = c.colorId ? colorOf.get(c.colorId) : undefined;
      if (!colour) {
        skip('no colour');
        continue;
      }
      const circuits = lookup.circuits.filter((p) => norm(p.color) === norm(colour.hex) && norm(p.color_secondary) === norm(colour.hex2));
      if (circuits.length !== 1) {
        skip(circuits.length ? `colour ${colour.name} matches ${circuits.length} Plastic colours` : `colour ${colour.name} has no Plastic colour`);
        continue;
      }
      if (c.grade === null && !opts.ungradedAsUnknown) {
        skip('no grade');
        continue;
      }
      // With ungradedAsUnknown, no grade in VEKT is Plastic's own "v?" (ungraded), not a guess.
      const gradeName = c.grade === null ? 'v?' : `v${c.grade}`;
      const gradeId = gradeIdOf.get(gradeName);
      if (!gradeId) {
        skip(c.grade === null ? 'no grade, and Plastic has no v?' : `grade V${c.grade} is not a Plastic grade`);
        continue;
      }
      let location: string | null = null;
      if (c.pin) {
        const [x, y] = wallPointOf(c.pin, pw.placement);
        // A dot outside the wall's drawing would land off the wall in Plastic: leave it for placing by hand.
        if (x >= 0 && x <= FRAME[0] && y >= 0 && y <= FRAME[1]) location = `${x},${y}`;
      }
      plan.climbs.push({ setterClimbId: c.id, colour: circuits[0]!.name, circuitId: circuits[0]!.id, grade: c.grade === null ? 'V?' : `V${c.grade}`, gradeId, location });
    }
    plans.push(plan);
  }
  return plans;
}

/**
 * Plastic's reset count grid for one wall, as its reset form sends it (`WallResetView`, onClickReset):
 * `[{ id: circuit id, grades: [{ id: grade id, count }] }]`. The form sends every colour and grade, zeros too;
 * this sends only the counts above zero.
 */
export function distributionOf(plan: WallPlan): { id: string; grades: { id: string; count: number }[] }[] {
  const byCircuit = new Map<string, Map<string, number>>();
  for (const c of plan.climbs) {
    const g = byCircuit.get(c.circuitId) ?? new Map<string, number>();
    g.set(c.gradeId, (g.get(c.gradeId) ?? 0) + 1);
    byCircuit.set(c.circuitId, g);
  }
  return [...byCircuit].map(([id, g]) => ({ id, grades: [...g].map(([grade, count]) => ({ id: grade, count })) }));
}
