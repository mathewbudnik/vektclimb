// Pure planning for copying a VEKT setting day into Plastic (gap G1 / row 1.31). No I/O, no network.
// Input: one day (SetterDay, trimmed by `dayInputOf`) and a lookup of Plastic's ids read live (walls with their
// gym-map placement, circuits = hold colours with the grades each allows, grades). Output: per wall, the new set
// Plastic would get and, per climb, its colour, grade and dot. Anything that can't be matched exactly is listed as
// not sent, never guessed.
import type { SetterDay } from '@vekt/shared';
import type { Placement, Pt } from './place';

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
export type PlasticCircuit = {
  id: string;
  name: string;
  color: string;
  color_secondary: string | null;
  /** The grades Plastic's reset form offers for this colour. Absent in lookups saved before 2026-12-16: any grade. */
  grades?: { id: string; name: string }[];
};
export type PlasticLookup = {
  gym: string;
  plasticGymId: string;
  walls: { id: string; name: string; wall_set_id: string; placement: Placement }[];
  circuits: PlasticCircuit[];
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

/** The day as the planner reads it. A climb's setters are its holder and the setters named on it. */
export function dayInputOf(day: SetterDay): DayInput {
  return {
    date: day.date,
    colors: day.colors.map((c) => ({ id: c.id, name: c.name, hex: c.hex, hex2: c.hex2 ?? null })),
    walls: day.walls.map((w) => ({
      id: w.id,
      name: w.name,
      set: w.set && {
        id: w.set.id,
        status: w.set.status,
        climbs: w.set.climbs.map((c) => ({
          id: c.id,
          colorId: c.colorId,
          grade: c.grade,
          status: c.status,
          pin: c.pin,
          stretch: c.stretch,
          pos: c.pos,
          setters: new Set([...c.setterIds, ...(c.claimedBy ? [c.claimedBy] : [])]).size,
          stripped: c.stripped,
        })),
      },
    })),
  };
}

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
    // The day's set on each wall: planned, or already published in VEKT that day (loadDay only gives one set on the date).
    if (!w.set) continue;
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
      const circuit = circuits[0]!;
      if (c.grade === null && !opts.ungradedAsUnknown) {
        skip('no grade');
        continue;
      }
      // With ungradedAsUnknown, no grade in VEKT is Plastic's own "v?" (ungraded), not a guess.
      const gradeName = c.grade === null ? 'v?' : `v${c.grade}`;
      const label = c.grade === null ? 'V?' : `V${c.grade}`;
      const gradeId = gradeIdOf.get(gradeName);
      if (!gradeId) {
        skip(c.grade === null ? 'no grade, and Plastic has no v?' : `grade ${label} is not a Plastic grade`);
        continue;
      }
      // Plastic's reset form only counts the grades a colour allows; anything else could not be made.
      if (circuit.grades && !circuit.grades.some((g) => String(g.id) === gradeId)) {
        skip(`Plastic's ${circuit.name} has no ${label}`);
        continue;
      }
      let location: string | null = null;
      if (c.pin) {
        const [x, y] = wallPointOf(c.pin, pw.placement);
        // A dot outside the wall's drawing would land off the wall in Plastic: leave it for placing by hand.
        if (x >= 0 && x <= FRAME[0] && y >= 0 && y <= FRAME[1]) location = `${x},${y}`;
      }
      plan.climbs.push({ setterClimbId: c.id, colour: circuit.name, circuitId: circuit.id, grade: label, gradeId, location });
    }
    plans.push(plan);
  }
  return plans;
}

/**
 * What one wall's send would write, as a short key: the climbs (id, colour, grade, dot) and the wall's live Plastic set.
 * The page sends it back; the server refuses if it no longer matches, so a send is always what the owner looked at.
 * Changes elsewhere on the day don't move it (the day's rev moves with every tap anywhere in the gym).
 */
export function planKeyOf(plan: WallPlan): string {
  const text = JSON.stringify([plan.liveWallSetId, plan.refused ?? null, plan.climbs.map((c) => [c.setterClimbId, c.circuitId, c.gradeId, c.location])]);
  let h = 0x811c9dc5; // FNV-1a, 32 bit: enough to notice a change, not a secret
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${plan.climbs.length}-${(h >>> 0).toString(16)}`;
}

export type Distribution = { id: string; grades: { id: string; count: number }[] }[];

/**
 * Plastic's reset count grid for one wall, as its reset form sends it (`WallResetView` onClickReset): every colour
 * with every grade that colour allows, zeros included, `[{ id: circuit id, grades: [{ id: grade id, count }] }]`.
 * With an old lookup that doesn't list each colour's grades, only the counts above zero.
 */
export function distributionOf(plan: WallPlan, circuits: PlasticCircuit[]): Distribution {
  const counts = new Map<string, number>();
  for (const c of plan.climbs) counts.set(`${c.circuitId}/${c.gradeId}`, (counts.get(`${c.circuitId}/${c.gradeId}`) ?? 0) + 1);
  if (circuits.every((c) => c.grades)) {
    return circuits.map((c) => ({ id: String(c.id), grades: c.grades!.map((g) => ({ id: String(g.id), count: counts.get(`${c.id}/${g.id}`) ?? 0 })) }));
  }
  const byCircuit = new Map<string, { id: string; count: number }[]>();
  for (const [key, count] of counts) {
    const [circuit, grade] = key.split('/') as [string, string];
    byCircuit.set(circuit, [...(byCircuit.get(circuit) ?? []), { id: grade, count }]);
  }
  return [...byCircuit].map(([id, grades]) => ({ id, grades }));
}
