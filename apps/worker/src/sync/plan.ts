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

type Shown = Pick<NewClimb, 'gradeLabel' | 'gradeNumeric' | 'holdColor' | 'pinX' | 'pinY'> & { gradeSource: NewClimb['gradeSource']; holdColor2: string | null };
export type LiveClimb = Shown & { id: string; sourceId: string; ascentTotal: number | null };
/** `setId` is null for a stripped wall: its last set was banked and no new one has opened. */
export type WallState = { wallId: string; sourceId: string; setId: string | null; maxSpatial: number; climbs: LiveClimb[] };
/** The gym's Plastic walls, each with its live set's live (not removed) climbs. */
export type SyncState = { gymSlug: string; walls: WallState[] };

export type WallPlan = {
  wallId: string;
  setId: string | null;
  added: NewClimb[];
  removed: LiveClimb[];
  /** The set ends and banks, and a new one opens from `incoming`, in one go. */
  reset: boolean;
  /** Every climb is gone and nothing is new, for the second read in a row: the set ends and banks. */
  strip: boolean;
  /** The first read that shows the wall empty. Nothing changes yet: banking cannot be undone. */
  pendingStrip: boolean;
  /** A stripped wall has climbs again: a new set opens from `incoming`. */
  open: boolean;
  /** Every incoming climb of the wall, used to open the new set on a reset. */
  incoming: NewClimb[];
  ascentChanges: { climbId: string; sourceId: string; from: number | null; to: number }[];
  /** Climbs still up whose grade, color or place changed in Plastic, as they should now show. */
  edited: (Shown & { climbId: string })[];
};
export type SyncPlan = { frozen: true; reason: string } | { frozen: false; walls: WallPlan[]; /** Plastic walls VEKT has no row for. */ unknownWalls: number };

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

/** Plastic's pins are placed by arithmetic; a smaller difference than this on the 1000-wide map is rounding. */
const MOVED = 0.5;

/** What a live climb should show now, or null when nothing changed. A climb Plastic has no grade for keeps VEKT's. */
function edit(live: LiveClimb, c: NewClimb): WallPlan['edited'][number] | null {
  const graded = c.gradeSource === 'setter' ? c : live;
  const moved = Math.hypot(live.pinX - c.pinX, live.pinY - c.pinY) > MOVED;
  const regraded = graded.gradeLabel !== live.gradeLabel || graded.gradeNumeric !== live.gradeNumeric;
  const recolored = c.holdColor !== live.holdColor || (c.holdColor2 ?? null) !== live.holdColor2;
  if (!moved && !regraded && !recolored) return null;
  const at = moved ? c : live;
  return { climbId: live.id, gradeLabel: graded.gradeLabel, gradeNumeric: graded.gradeNumeric, gradeSource: graded.gradeSource, holdColor: c.holdColor, holdColor2: c.holdColor2 ?? null, pinX: at.pinX, pinY: at.pinY };
}

/** `pendingStrips` are the wall ids the previous read of this gym found empty. */
export function planSync(state: SyncState, raw: unknown, pendingStrips: readonly string[] = []): SyncPlan {
  const snap = parseSnapshot(raw);
  if (!snap) return { frozen: true, reason: 'malformed snapshot' };
  if (snap.walls.length === 0 || snap.climbs.length === 0) return { frozen: true, reason: 'snapshot has no walls or no climbs' };

  const wallPlans: WallPlan[] = [];
  let gone = 0;
  for (const ws of state.walls) {
    const wall = snap.walls.find((w) => w.sourceId === ws.sourceId);
    if (!wall) continue; // a wall Plastic no longer lists is left alone (see gaps in the report)
    const mine = snap.climbs.filter((c) => c.wallSourceId === ws.sourceId && !c.stripped);
    const ranks = spatialOrder(wall.polyline, mine.map((c) => c.pin));
    const incoming = mine.map((c, i) => toNewClimb(c, ranks[i]!));
    const known = new Set(ws.climbs.map((c) => c.sourceId));
    const present = new Set(mine.map((c) => c.sourceId));
    const fresh = incoming.filter((c) => !known.has(c.sourceId!));
    const vanished = ws.climbs.filter((c) => !present.has(c.sourceId));
    gone += vanished.length;
    const hasSet = ws.setId !== null;
    const emptied = hasSet && ws.climbs.length > 0 && mine.length === 0;
    const strip = emptied && pendingStrips.includes(ws.wallId);
    const open = !hasSet && incoming.length > 0;
    // A live set with no live climbs left is an old strip: new climbs must not join it and inherit its captures.
    const reset = hasSet && fresh.length > 0 && (ws.climbs.length === 0 || vanished.length / ws.climbs.length >= LOSS_SHARE);
    const removed = emptied ? [] : vanished;
    const added = hasSet ? fresh.map((c, i) => ({ ...c, spatialIndex: ws.maxSpatial + 1 + i })) : [];
    const ascentChanges = mine
      .map((c) => ({ c, live: ws.climbs.find((l) => l.sourceId === c.sourceId) }))
      .filter(({ c, live }) => live && c.ascentCount != null && c.ascentCount !== live.ascentTotal)
      .map(({ c, live }) => ({ climbId: live!.id, sourceId: c.sourceId, from: live!.ascentTotal, to: c.ascentCount! }));
    const edited = incoming.flatMap((c) => {
      const live = ws.climbs.find((l) => l.sourceId === c.sourceId);
      return (live && edit(live, c)) ?? [];
    });
    wallPlans.push({ wallId: ws.wallId, setId: ws.setId, added, removed, reset, strip, pendingStrip: emptied && !strip, open, incoming, ascentChanges, edited });
  }

  const live = state.walls.reduce((n, w) => n + w.climbs.length, 0);
  const arrived = wallPlans.reduce((n, w) => n + (w.open ? w.incoming.length : w.added.length), 0);
  if (live > 0 && gone / live > LOSS_SHARE && arrived === 0) {
    return { frozen: true, reason: `${gone} of ${live} live climbs vanished with no replacements` };
  }
  const known = new Set(state.walls.map((w) => w.sourceId));
  return { frozen: false, walls: wallPlans, unknownWalls: snap.walls.filter((w) => !known.has(w.sourceId)).length };
}

export const isEmptyPlan = (p: SyncPlan): boolean =>
  !p.frozen && p.walls.every((w) => !w.reset && !w.strip && !w.pendingStrip && !w.open && w.added.length === 0 && w.removed.length === 0 && w.ascentChanges.length === 0 && w.edited.length === 0);
