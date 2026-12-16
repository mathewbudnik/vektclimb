// WRITES TO PLASTIC. The only write path VEKT has into Plastic, kept apart from the read-only client (client.ts).
// It does what a wall reset does by hand, for ONE wall per call, with the owner's press in VEKT:
//   new-set: createWallSet makes a new pending set on the wall (Set Immediately off) with the day's colours and grades,
//            then updateClimb gives each climb that set just made its dot. The owner presses Publish Set in Plastic.
//   live:    createClimb (Plastic's + button) adds each climb into the wall's live set as Not set, then its dot. For a
//            handful of climbs on a wall that stays up; the set is read before and after to prove nothing else moved.
// It never sends updateWall (Publish Set), never strips, deletes or edits any climb it did not make, and never changes
// a status. Every write is recorded as it happens (SendStore), so a send cut short is finished, never repeated.
import { PlasticError, type Fetch, type Query } from './client';
import { distributionOf, vektNoteOf, type PlasticCircuit, type WallPlan } from './dayPlan';

const ORIGIN = 'https://set.plastick.rocks';
// Plastic answers 401 without browser-like origin, referer and user-agent headers (as client.ts sends them).
const BROWSER_HEADERS = {
  accept: 'application/json, text/plain, */*',
  origin: ORIGIN,
  referer: `${ORIGIN}/`,
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

// The fields of Plastic's ClimbFields fragment that updateClimb takes back (minus id and location). Plastic's own app
// sends more variables (wall_id, climb_type_id, thumbnail_url, ...), but its document declares only these, so the rest
// never reach the server (checked against DateModal-57945.js, 2026-12-16).
const ECHO = [
  'grade_id', 'circuit_id', 'circuit_custom_id', 'climb_status_id', 'setter_ids', 'competition_category_ids', 'tag_ids',
  'risk', 'intensity', 'complexity', 'notes', 'gem', 'lead', 'stripped', 'date_set', 'photo_url', 'video_url', 'anchor',
  'points', 'name', 'is_benchmark',
] as const;
const CLIMB_FIELDS = `id wall_set_id location ${ECHO.join(' ')}`;

// Plastic's own documents (DateModal / WallResetView chunks, build 57945), with our own selection sets.
const DOCS = {
  createClimb: `mutation createClimb($wall_set_id: ID!, $grade_id: ID!, $circuit_id: ID!, $circuit_custom_id: ID, $anchor: Int) {
  createClimb(wall_set_id: $wall_set_id, grade_id: $grade_id, circuit_id: $circuit_id, circuit_custom_id: $circuit_custom_id, anchor: $anchor) { ${CLIMB_FIELDS} }
}`,
  createWallSet: `mutation createWallSet($name: String!, $wall_id: ID!, $competition_id: ID, $competition_round_id: ID, $set_immediately: Boolean!, $date: DateTime, $notes: String, $distribution: [WallSetResetCircuit]!, $use_circuit_custom: Boolean) {
  createWallSet(name: $name, wall_id: $wall_id, date: $date, competition_id: $competition_id, competition_round_id: $competition_round_id, set_immediately: $set_immediately, notes: $notes, distribution: $distribution, use_circuit_custom: $use_circuit_custom) { id name wall_id climbs { ${CLIMB_FIELDS} } }
}`,
  updateClimb: `mutation updateClimb($id: ID!, $grade_id: ID!, $circuit_id: ID!, $circuit_custom_id: ID, $climb_status_id: ID!, $setter_ids: [ID]!, $competition_category_ids: [ID]!, $tag_ids: [ID]!, $risk: Int!, $intensity: Int!, $complexity: Int!, $notes: String, $location: String, $gem: Boolean, $lead: Boolean, $stripped: Boolean, $date_set: DateTime, $photo_url: String, $video_url: String, $anchor: Int, $points: Int, $name: String, $is_benchmark: Boolean) {
  updateClimb(id: $id, grade_id: $grade_id, circuit_id: $circuit_id, circuit_custom_id: $circuit_custom_id, climb_status_id: $climb_status_id, setter_ids: $setter_ids, competition_category_ids: $competition_category_ids, tag_ids: $tag_ids, risk: $risk, intensity: $intensity, complexity: $complexity, notes: $notes, location: $location, gem: $gem, lead: $lead, stripped: $stripped, date_set: $date_set, photo_url: $photo_url, video_url: $video_url, anchor: $anchor, points: $points, name: $name, is_benchmark: $is_benchmark) { ${CLIMB_FIELDS} }
}`,
} as const;
export type WriteOp = keyof typeof DOCS;
export type Write = <T>(op: WriteOp, variables: Record<string, unknown>) => Promise<T>;

export type PlasticClimb = { id: string; wall_set_id: string; location: string | null } & Record<(typeof ECHO)[number], unknown>;

/** The one function that sends a mutation: only the three documents above, by these operation names. */
export function plasticWrite(f: Fetch, bearer: string, gapMs = 300): Write {
  return async <T>(op: WriteOp, variables: Record<string, unknown>): Promise<T> => {
    if (!Object.hasOwn(DOCS, op)) throw new Error(`refused: ${op} is not an allowed Plastic write`);
    if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
    const res = await f(`${ORIGIN}/graphql`, {
      method: 'POST',
      headers: { ...BROWSER_HEADERS, 'content-type': 'application/json', authorization: `Bearer ${bearer}` },
      body: JSON.stringify({ operationName: op, query: DOCS[op], variables }),
    });
    if (!res.ok) throw new PlasticError(`${op} failed: HTTP ${res.status}`, res.status);
    const body = (await res.json()) as { data?: Record<string, T>; errors?: { message: string }[] };
    if (body.errors?.length || !body.data?.[op]) throw new PlasticError(`${op} failed: ${(body.errors ?? []).map((e) => e.message).join('; ') || 'no data'}`);
    return body.data[op]!;
  };
}

export type SendMode = 'new-set' | 'live';
/** What was sent for one VEKT set, written after every step. */
export type SendRecord = {
  vektSetId: string;
  plasticWallId: string;
  mode: SendMode;
  /** The Plastic set the climbs are in: the new pending set, or the live set in live mode. Null until made. */
  plasticWallSetId: string | null;
  climbs: { setterClimbId: string; plasticClimbId: string; location: string | null; dot: boolean }[];
  startedAt: number;
  finishedAt: number | null;
  /** Stopped for good, to be checked in Plastic by hand: 'mismatch' (the new set didn't pair with the plan) or 'live'. */
  stopped: 'mismatch' | 'live' | null;
};
export type SendStore = {
  get: (vektSetId: string) => Promise<SendRecord | null>;
  /** Records a new send; false when one for this set is already there (a second press racing the first). */
  claim: (r: SendRecord) => Promise<boolean>;
  save: (r: SendRecord) => Promise<void>;
  /** Takes over a send that never made its set, only if nobody else did since (`startedAt` still `was`). */
  retake: (vektSetId: string, was: number, now: number) => Promise<boolean>;
  /** Drops the record of a send Plastic refused before making anything, so the next press starts clean. */
  release: (vektSetId: string) => Promise<void>;
};
export type SendResult = { record: SendRecord; log: string[]; stopped?: string };

/** Plastic answered with GraphQL errors (no HTTP failure): it refused the write, so nothing was made. */
const refusedByPlastic = (e: unknown) => e instanceof PlasticError && e.status === undefined;

/** A send refused before anything was written, with a code the page can explain. */
export class SendRefused extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

/** Live mode is for a handful of climbs on a wall that stays up. */
export const LIVE_MAX = 10;
/**
 * One press stays inside a Worker's 50 outside calls: sign-in, 4 reads of ids, 1 of the wall's sets, the new set, a read
 * of it, a dot per climb. Progress is saved a fixed number of times, not per dot (D1 Free allows 50 queries a request,
 * and the route spends about 25 before sending); a dot lost to a cut-short send is simply written again.
 */
export const NEW_SET_MAX = 36;
/** A send that started this recently and hasn't made its set yet may still be running: a second press waits. */
export const BUSY_MS = 120_000;

type SetClimb = PlasticClimb;
const readSet = async (query: Query, id: string): Promise<SetClimb[]> => {
  const { wallset } = await query<{ wallset: { id: string; climbs: SetClimb[] } | null }>(
    `wallset ${id}`,
    `{ wallset(id: ${JSON.stringify(id)}) { id climbs { ${CLIMB_FIELDS} } } }`,
  );
  if (!wallset || !Array.isArray(wallset.climbs)) throw new PlasticError(`wallset ${id}: no climbs list`);
  return wallset.climbs;
};
const climbKey = (c: SetClimb) => JSON.stringify([String(c.id), c.location ?? null, String(c.climb_status_id), String(c.grade_id), String(c.circuit_id), !!c.stripped]);

/** After a live add: every climb that was there is there unchanged, and the only new ones are ours. Throws otherwise. */
export function proveOnlyAdded(before: SetClimb[], after: SetClimb[], ours: string[]): string {
  const afterKeys = new Set(after.map(climbKey));
  const changed = before.filter((c) => !afterKeys.has(climbKey(c)));
  const beforeIds = new Set(before.map((c) => String(c.id)));
  const extra = after.filter((c) => !beforeIds.has(String(c.id))).map((c) => String(c.id)).sort();
  const want = [...ours].sort();
  if (changed.length) throw new Error(`CHECK FAILED: ${changed.length} climb(s) that were there changed or went: ${changed.map((c) => c.id).join(', ')}`);
  if (JSON.stringify(extra) !== JSON.stringify(want)) throw new Error(`CHECK FAILED: new climbs ${extra.join(', ')} are not exactly ours ${want.join(', ')}`);
  return `checked: the ${before.length} climbs that were there are unchanged; the only new ones are ours`;
}

/** Pairs each planned climb with one climb Plastic made, by colour and grade. Null if they don't line up exactly. */
export function pairClimbs(plan: WallPlan, made: SetClimb[]): Map<string, SetClimb> | null {
  if (made.length !== plan.climbs.length) return null;
  const pool = [...made];
  const pairs = new Map<string, SetClimb>();
  for (const c of plan.climbs) {
    const i = pool.findIndex((m) => String(m.circuit_id) === c.circuitId && String(m.grade_id) === c.gradeId);
    if (i < 0) return null;
    pairs.set(c.setterClimbId, pool.splice(i, 1)[0]!);
  }
  return pairs;
}

const echoOf = (c: SetClimb) => Object.fromEntries(ECHO.map((k) => [k, c[k] ?? null]));

export type SendInput = {
  plan: WallPlan;
  circuits: PlasticCircuit[];
  date: string;
  mode: SendMode;
  query: Query;
  write: Write;
  store: SendStore;
  now: () => number;
};

/**
 * Sends one wall. The caller has checked the owner, the gym, the day's rev and that `plan` was made from Plastic as it
 * is now. Refuses (SendRefused) before any write when the set was sent already or can't be sent as asked.
 */
export async function sendWall(input: SendInput): Promise<SendResult> {
  const { plan, store } = input;
  if (plan.refused || !plan.plasticWallId || !plan.liveWallSetId) throw new SendRefused('no_plastic_wall', plan.refused ?? 'no Plastic wall');
  if (plan.climbs.length === 0) throw new SendRefused('nothing_taken', 'nothing on that wall can be sent yet');
  const rec = await store.get(plan.vektSetId);
  if (rec?.finishedAt) throw new SendRefused('already_sent', 'this set was sent to Plastic already');
  if (rec?.stopped) throw new SendRefused('stopped', 'the last send to this wall stopped; check it in Plastic by hand');
  if (rec && rec.mode !== input.mode) throw new SendRefused('other_mode', `this set was started as ${rec.mode}; finish it that way`);
  return input.mode === 'live' ? sendLive(input, rec) : sendNewSet(input, rec);
}

async function sendNewSet(input: SendInput, prior: SendRecord | null): Promise<SendResult> {
  const { plan, query, write, store } = input;
  const log: string[] = [];
  if (plan.climbs.length > NEW_SET_MAX) throw new SendRefused('too_many', `${plan.climbs.length} climbs; one press sends at most ${NEW_SET_MAX}`);
  const wallId = plan.plasticWallId!;
  const note = vektNoteOf(input.date);
  let rec = prior;

  if (rec && !rec.plasticWallSetId) {
    if (input.now() - rec.startedAt < BUSY_MS) throw new SendRefused('busy', 'a send for this wall started under 2 minutes ago; wait, then open this page again');
    // Past the wait: take the send over, so two late presses can't both make a set.
    if (!(await store.retake(rec.vektSetId, rec.startedAt, input.now()))) throw new SendRefused('busy', 'a send for this wall is already running');
    rec.startedAt = input.now();
  }
  if (!rec || !rec.plasticWallSetId) {
    const { wallsetsForWall } = await query<{ wallsetsForWall: { id: string; notes: string | null }[] }>(
      'wallsetsForWall',
      `{ wallsetsForWall(wall_id: ${JSON.stringify(wallId)}, offset: 0, count: 5) { id notes } }`,
    );
    const ours = wallsetsForWall.find((s) => (s.notes ?? '').trim() === note);
    if (!rec) {
      if (ours) throw new SendRefused('already_in_plastic', 'Plastic already has a VEKT set from this day on that wall');
      rec = { vektSetId: plan.vektSetId, plasticWallId: wallId, mode: 'new-set', plasticWallSetId: null, climbs: [], startedAt: input.now(), finishedAt: null, stopped: null };
      if (!(await store.claim(rec))) throw new SendRefused('busy', 'a send for this wall is already running');
    }
    if (ours) {
      // A send cut short after Plastic made the set but before it was recorded: carry on with that set.
      rec.plasticWallSetId = String(ours.id);
      log.push(`found the set made earlier (${ours.id})`);
    } else {
      let created: { id: string; climbs: SetClimb[] };
      try {
        created = await write<{ id: string; climbs: SetClimb[] }>('createWallSet', {
          name: plan.setName,
          wall_id: wallId,
          date: `${input.date}T12:00:00.000Z`,
          competition_id: null,
          competition_round_id: null,
          set_immediately: false,
          notes: note,
          distribution: distributionOf(plan, input.circuits),
          use_circuit_custom: false,
        });
      } catch (e) {
        // Refused outright: no set was made, so the next press starts clean. Anything less certain keeps the record,
        // and the next press looks for the set by its note first.
        if (refusedByPlastic(e)) await store.release(rec.vektSetId);
        throw e;
      }
      rec.plasticWallSetId = String(created.id);
      log.push(`made pending set ${created.id} "${plan.setName}" with ${created.climbs.length} climb(s)`);
    }
    await store.save(rec);
  }

  const setId = rec.plasticWallSetId!;
  const made = await readSet(query, setId);
  if (rec.climbs.length === 0) {
    const pairs = pairClimbs(plan, made);
    if (!pairs) {
      rec.stopped = 'mismatch';
      await store.save(rec);
      log.push('STOPPED: the new set’s climbs do not match the plan one to one; no dots written');
      return { record: rec, log, stopped: 'mismatch' };
    }
    rec.climbs = plan.climbs.map((c) => ({ setterClimbId: c.setterClimbId, plasticClimbId: String(pairs.get(c.setterClimbId)!.id), location: c.location, dot: false }));
    await store.save(rec);
  }

  const byId = new Map(made.map((m) => [String(m.id), m]));
  try {
    for (const c of rec.climbs) {
      if (c.dot || !c.location) continue;
      const m = byId.get(c.plasticClimbId);
      if (!m || String(m.wall_set_id) !== setId) throw new Error(`refused: climb ${c.plasticClimbId} is not in set ${setId}`);
      const updated = await write<SetClimb>('updateClimb', { ...echoOf(m), id: m.id, location: c.location });
      if (String(updated.climb_status_id) !== String(m.climb_status_id)) throw new Error('Plastic changed a status; stopping');
      c.dot = true;
    }
    rec.finishedAt = input.now();
  } finally {
    await store.save(rec);
  }
  log.push(`${rec.climbs.filter((c) => c.dot).length} of ${rec.climbs.length} climbs have a dot`);
  return { record: rec, log };
}

async function sendLive(input: SendInput, prior: SendRecord | null): Promise<SendResult> {
  const { plan, query, write, store } = input;
  const log: string[] = [];
  if (prior) throw new SendRefused('live_unfinished', 'an earlier add to this wall did not finish; check Plastic by hand');
  if (plan.climbs.length > LIVE_MAX) throw new SendRefused('too_many', `${plan.climbs.length} climbs; adding to what is up is capped at ${LIVE_MAX}`);
  const setId = plan.liveWallSetId!;
  const before = await readSet(query, setId);
  const rec: SendRecord = { vektSetId: plan.vektSetId, plasticWallId: plan.plasticWallId!, mode: 'live', plasticWallSetId: setId, climbs: [], startedAt: input.now(), finishedAt: null, stopped: null };
  if (!(await store.claim(rec))) throw new SendRefused('busy', 'a send for this wall is already running');
  try {
    for (const c of plan.climbs) {
      const made = await write<SetClimb>('createClimb', { wall_set_id: setId, grade_id: c.gradeId, circuit_id: c.circuitId, circuit_custom_id: null, anchor: null });
      // Every climb made is recorded at once: that record is what a check by hand starts from.
      rec.climbs.push({ setterClimbId: c.setterClimbId, plasticClimbId: String(made.id), location: c.location, dot: false });
      await store.save(rec);
      if (String(made.wall_set_id) !== setId || String(made.circuit_id) !== c.circuitId || String(made.grade_id) !== c.gradeId) {
        throw new Error(`Plastic made climb ${made.id} differently from the plan; stopping`);
      }
      if (!c.location) continue;
      const updated = await write<SetClimb>('updateClimb', { ...echoOf(made), id: made.id, location: c.location });
      if (String(updated.climb_status_id) !== String(made.climb_status_id)) throw new Error('Plastic changed a status; stopping');
      rec.climbs.at(-1)!.dot = true;
    }
    log.push(proveOnlyAdded(before, await readSet(query, setId), rec.climbs.map((c) => c.plasticClimbId)));
  } catch (e) {
    // Plastic refused before making anything: start clean next time. Otherwise stop for good and say so on the page.
    if (rec.climbs.length === 0 && refusedByPlastic(e)) await store.release(rec.vektSetId);
    else {
      rec.stopped = 'live';
      await store.save(rec);
    }
    throw e;
  }
  rec.finishedAt = input.now();
  await store.save(rec);
  log.push(`added ${rec.climbs.length} climb(s) to the live set, ${rec.climbs.filter((c) => c.dot).length} with a dot`);
  return { record: rec, log };
}
