// Pure half of the Plastic sync: compare D1's live climbs with an incoming Snapshot and say what changes.
import * as z from 'zod';
import { parseGrade } from '@vekt/engine';
import { spatialOrder, type Snapshot } from '../db/snapshot';
import type { NewClimb } from '../sets/fresh';

/** Share of a wall's (or the gym's) live climbs that must vanish to count as a reset (wall) or a freeze (gym). */
const LOSS_SHARE = 0.5;

const pt = z.tuple([z.number(), z.number()]);
const snapshotSchema = z.object({
  gym: z.object({ slug: z.string().min(1), capturedAt: z.string() }),
  walls: z.array(z.object({ sourceId: z.string(), name: z.string(), polyline: z.array(pt) })),
  climbs: z.array(
    z.object({
      sourceId: z.string(),
      wallSourceId: z.string(),
      grade: z.string(),
      consensus: z.string().nullable(),
      holdColor: z.string(),
      holdColor2: z.string().nullable(),
      setDate: z.string(),
      pin: pt,
      ascentCount: z.number().nullable().optional(),
      // Plastic sends a bare number for some single-tag climbs (5 in the SST snapshot); normalised to a list below.
      tagIds: z.union([z.array(z.union([z.string(), z.number()])), z.number(), z.string()]),
      stripped: z.boolean(),
    }),
  ),
});

export type LiveClimb = { id: string; sourceId: string; ascentTotal: number | null };
export type WallState = { wallId: string; sourceId: string; setId: string; maxSpatial: number; climbs: LiveClimb[] };
/** The gym's walls that have a live set, with that set's live (not removed) climbs. */
export type SyncState = { gymSlug: string; walls: WallState[] };

export type WallPlan = {
  wallId: string;
  setId: string;
  added: NewClimb[];
  removed: LiveClimb[];
  reset: boolean;
  /** Every incoming climb of the wall, used to open the new set on a reset. */
  incoming: NewClimb[];
  ascentChanges: { climbId: string; sourceId: string; from: number | null; to: number }[];
};
export type SyncPlan = { frozen: true; reason: string } | { frozen: false; walls: WallPlan[] };

/** Parse an unknown source payload as a Snapshot. Null when malformed. */
export function parseSnapshot(raw: unknown): Snapshot | null {
  const r = snapshotSchema.safeParse(raw);
  return r.success ? (raw as Snapshot) : null;
}

/** Tag ids as strings, whether Plastic sent a list or a single bare id. */
export function tagList(t: unknown): string[] {
  return (Array.isArray(t) ? t : [t]).filter((x) => typeof x === 'string' || typeof x === 'number').map(String);
}

function toNewClimb(c: Snapshot['climbs'][number], spatialIndex: number): NewClimb {
  const setter = parseGrade(c.grade);
  const consensus = setter === null && c.consensus ? parseGrade(c.consensus) : null;
  return {
    sourceId: c.sourceId,
    spatialIndex,
    pinX: c.pin[0],
    pinY: c.pin[1],
    gradeLabel: c.grade,
    gradeNumeric: setter ?? consensus,
    gradeSource: setter !== null ? 'setter' : consensus !== null ? 'consensus' : null,
    holdColor: c.holdColor,
    holdColor2: c.holdColor2,
    setAt: Date.parse(c.setDate),
    styleTags: tagList(c.tagIds),
    kayaAscentTotal: c.ascentCount ?? null,
  };
}

export function planSync(state: SyncState, raw: unknown): SyncPlan {
  const snap = parseSnapshot(raw);
  if (!snap) return { frozen: true, reason: 'malformed snapshot' };
  if (snap.walls.length === 0 || snap.climbs.length === 0) return { frozen: true, reason: 'snapshot has no walls or no climbs' };

  const wallPlans: WallPlan[] = [];
  for (const ws of state.walls) {
    const wall = snap.walls.find((w) => w.sourceId === ws.sourceId);
    if (!wall) continue; // a wall Plastic no longer lists is left alone (see gaps in the report)
    const mine = snap.climbs.filter((c) => c.wallSourceId === ws.sourceId && !c.stripped);
    const ranks = spatialOrder(wall.polyline, mine.map((c) => c.pin));
    const incoming = mine.map((c, i) => toNewClimb(c, ranks[i]!));
    const known = new Set(ws.climbs.map((c) => c.sourceId));
    const present = new Set(mine.map((c) => c.sourceId));
    const fresh = incoming.filter((c) => !known.has(c.sourceId!));
    const removed = ws.climbs.filter((c) => !present.has(c.sourceId));
    const reset = ws.climbs.length > 0 && fresh.length > 0 && removed.length / ws.climbs.length >= LOSS_SHARE;
    const added = fresh.map((c, i) => ({ ...c, spatialIndex: ws.maxSpatial + 1 + i }));
    const ascentChanges = mine
      .map((c) => ({ c, live: ws.climbs.find((l) => l.sourceId === c.sourceId) }))
      .filter(({ c, live }) => live && c.ascentCount != null && c.ascentCount !== live.ascentTotal)
      .map(({ c, live }) => ({ climbId: live!.id, sourceId: c.sourceId, from: live!.ascentTotal, to: c.ascentCount! }));
    wallPlans.push({ wallId: ws.wallId, setId: ws.setId, added, removed, reset, incoming, ascentChanges });
  }

  const live = state.walls.reduce((n, w) => n + w.climbs.length, 0);
  const gone = wallPlans.reduce((n, w) => n + w.removed.length, 0);
  const arrived = wallPlans.reduce((n, w) => n + w.added.length, 0);
  if (live > 0 && gone / live > LOSS_SHARE && arrived === 0) {
    return { frozen: true, reason: `${gone} of ${live} live climbs vanished with no replacements` };
  }
  return { frozen: false, walls: wallPlans };
}

export const isEmptyPlan = (p: SyncPlan): boolean =>
  !p.frozen && p.walls.every((w) => !w.reset && w.added.length === 0 && w.removed.length === 0 && w.ascentChanges.length === 0);
