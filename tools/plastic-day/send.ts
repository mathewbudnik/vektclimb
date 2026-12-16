// WRITES TO PLASTIC. The only write path VEKT has into Plastic, kept apart from the read-only client
// (apps/worker/src/plastic/client.ts). It does what a wall reset does by hand, for ONE wall per run:
//   1. createWallSet: a new pending set on that wall (Set Immediately OFF) with the day's colours and grades;
//   2. updateClimb on each climb that set just made, adding its dot and nothing else.
// With --mode live it instead adds each climb into the wall's live set with Plastic's + (createClimb), then its dot.
// It never sends updateWall (Publish Set), never strips, deletes or touches any other climb, and never changes a
// status. The owner reviews the pending set in Plastic and presses Publish Set by hand.
//
// Run only with the owner's yes for that wall (CLAUDE.md hard rules):
//   PLASTIC_REFRESH_TOKEN=… npx tsx tools/plastic-day/send.ts --day <day.json> --lookup <lookup.json> \
//     --ledger <ledger.json> --mode new-set|live [--ungraded-as-unknown] --wall <Plastic wall id> --yes-add-to-plastic-wall <same id>
// Live mode reads the wall's set before and after and checks that nothing that was there changed.
// The token is read from the environment only and never printed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { refreshBearer, plasticQuery, PlasticError, type Fetch, type Query } from '../../apps/worker/src/plastic/client';
import { distributionOf, planDay, vektNoteOf, type DayInput, type PlasticLookup, type WallPlan } from './plan';

const ORIGIN = 'https://set.plastick.rocks';
const BROWSER_HEADERS = {
  accept: 'application/json, text/plain, */*',
  origin: ORIGIN,
  referer: `${ORIGIN}/`,
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

// The fields Plastic's ClimbFields fragment returns that updateClimb takes back (minus id and location).
const ECHO = [
  'grade_id', 'circuit_id', 'circuit_custom_id', 'climb_status_id', 'setter_ids', 'competition_category_ids', 'tag_ids',
  'risk', 'intensity', 'complexity', 'notes', 'gem', 'lead', 'stripped', 'date_set', 'photo_url', 'video_url', 'anchor',
  'points', 'name', 'is_benchmark',
] as const;
const CLIMB_FIELDS = `id wall_set_id location ${ECHO.join(' ')}`;

// Plastic's own documents (DateModal / WallResetView chunks, build 57945), with our own selection sets.
// createClimb is the + button on a wall page (SingleWallContainer onAddClimb).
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
type Op = keyof typeof DOCS;

export type PlasticClimb = { id: string; wall_set_id: string; location: string | null } & Record<(typeof ECHO)[number], unknown>;
export type LedgerEntry = {
  vektSetId: string;
  plasticWallId: string;
  plasticWallSetId: string;
  sentAt: string;
  /** VEKT setter climb id -> Plastic climb id, with whether its dot was written. */
  climbs: { setterClimbId: string; plasticClimbId: string; dot: boolean }[];
};
export type Ledger = { entries: LedgerEntry[] };

/** The one function that sends a mutation. Only the two documents above, only these operation names. */
function plasticWrite(f: Fetch, bearer: string) {
  return async <T>(op: Op, variables: Record<string, unknown>): Promise<T> => {
    if (!(op in DOCS)) throw new Error(`refused: ${op} is not an allowed Plastic write`);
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

export type SendInput = {
  day: DayInput;
  lookup: PlasticLookup;
  ledger: Ledger;
  wallId: string;
  confirmWallId: string | undefined;
  fetch: Fetch;
  refreshToken: string;
  /** Saves the ledger; called after every write so a failed run never sends twice. */
  saveLedger: (l: Ledger) => void;
  log: (line: string) => void;
  gapMs?: number;
  /**
   * 'new-set' (default): a pending set, published by hand. 'live': each climb added straight into the wall's live set
   * with Plastic's + (createClimb), as Not set, for small adds; capped at LIVE_MAX climbs.
   */
  mode: 'new-set' | 'live';
  ungradedAsUnknown?: boolean;
};
export const LIVE_MAX = 10;

/** Checks everything that can be checked before any write. Throws with a plain reason. */
export function checkBeforeSend(input: Pick<SendInput, 'day' | 'lookup' | 'ledger' | 'wallId' | 'confirmWallId' | 'ungradedAsUnknown'>): WallPlan {
  if (!input.confirmWallId || input.confirmWallId !== input.wallId) throw new Error('refused: --yes-add-to-plastic-wall must repeat the --wall id');
  const plans = planDay(input.day, input.lookup, { ungradedAsUnknown: input.ungradedAsUnknown }).filter((p) => p.plasticWallId === input.wallId);
  if (plans.length !== 1) throw new Error(`refused: the day has ${plans.length} planned set(s) on Plastic wall ${input.wallId}`);
  const plan = plans[0]!;
  if (plan.refused) throw new Error(`refused: ${plan.refused}`);
  if (plan.climbs.length === 0) throw new Error('refused: nothing taken on that wall yet');
  const sent = input.ledger.entries.find((e) => e.vektSetId === plan.vektSetId);
  if (sent) throw new Error(`refused: this set was already sent (Plastic wall set ${sent.plasticWallSetId}); nothing sent twice`);
  return plan;
}

/** Pairs each planned climb with one climb of the new set by colour and grade. Null if they don't line up exactly. */
export function pairClimbs(plan: WallPlan, made: PlasticClimb[]): Map<string, PlasticClimb> | null {
  if (made.length !== plan.climbs.length) return null;
  const pool = [...made];
  const pairs = new Map<string, PlasticClimb>();
  for (const c of plan.climbs) {
    const i = pool.findIndex((m) => String(m.circuit_id) === c.circuitId && String(m.grade_id) === c.gradeId);
    if (i < 0) return null;
    pairs.set(c.setterClimbId, pool.splice(i, 1)[0]!);
  }
  return pairs;
}

/** Plastic's + on the wall, once per planned climb, then its dot. Touches only climbs it made itself. */
type SetClimb = { id: string; location: string | null; climb_status_id: string; grade_id: string; circuit_id: string; stripped: boolean | null };
const readSet = async (query: Query, id: string): Promise<SetClimb[]> => {
  const { wallset } = await query<{ wallset: { climbs: SetClimb[] } | null }>(
    `wallset ${id}`,
    `{ wallset(id: ${JSON.stringify(id)}) { climbs { id location climb_status_id grade_id circuit_id stripped } } }`,
  );
  if (!wallset || !Array.isArray(wallset.climbs)) throw new PlasticError(`wallset ${id}: no climbs list`);
  return wallset.climbs;
};
const climbKey = (c: SetClimb) => JSON.stringify([String(c.id), c.location, String(c.climb_status_id), String(c.grade_id), String(c.circuit_id), !!c.stripped]);

/** After an add: every climb that was there is there unchanged, and the only new ones are ours. Throws otherwise. */
export function proveOnlyAdded(before: SetClimb[], after: SetClimb[], ours: string[]): string {
  const afterKeys = new Set(after.map(climbKey));
  const changed = before.filter((c) => !afterKeys.has(climbKey(c)));
  const beforeIds = new Set(before.map((c) => String(c.id)));
  const extra = after.filter((c) => !beforeIds.has(String(c.id))).map((c) => String(c.id)).sort();
  const want = [...ours].sort();
  if (changed.length) throw new Error(`CHECK FAILED: ${changed.length} climb(s) that were there changed or went: ${changed.map((c) => c.id).join(', ')}`);
  if (JSON.stringify(extra) !== JSON.stringify(want)) throw new Error(`CHECK FAILED: new climbs ${extra.join(', ')} are not exactly ours ${want.join(', ')}`);
  return `checked: the ${before.length} climbs that were there are unchanged; the only new ones are ours (${want.join(', ')})`;
}

async function addToLiveSet(input: SendInput, plan: WallPlan, liveSetId: string, write: ReturnType<typeof plasticWrite>, query: Query): Promise<LedgerEntry> {
  if (plan.climbs.length > LIVE_MAX) throw new Error(`refused: ${plan.climbs.length} climbs; adding to a live set is capped at ${LIVE_MAX}`);
  const before = await readSet(query, liveSetId);
  input.log(`live set ${liveSetId} has ${before.length} climbs before`);
  const entry: LedgerEntry = { vektSetId: plan.vektSetId, plasticWallId: input.wallId, plasticWallSetId: liveSetId, sentAt: new Date().toISOString(), climbs: [] };
  input.ledger.entries.push(entry);
  input.saveLedger(input.ledger);
  for (const c of plan.climbs) {
    const made = await write<PlasticClimb>('createClimb', { wall_set_id: liveSetId, grade_id: c.gradeId, circuit_id: c.circuitId, circuit_custom_id: null, anchor: null });
    entry.climbs.push({ setterClimbId: c.setterClimbId, plasticClimbId: String(made.id), dot: false });
    input.saveLedger(input.ledger);
    if (String(made.wall_set_id) !== liveSetId || String(made.circuit_id) !== c.circuitId || String(made.grade_id) !== c.gradeId) {
      throw new Error(`Plastic made climb ${made.id} differently from the plan; stopping`);
    }
    input.log(`added ${c.colour} ${c.grade} as climb ${made.id} (status ${made.climb_status_id})`);
    if (!c.location) continue;
    const echo = Object.fromEntries(ECHO.map((k) => [k, made[k] ?? null]));
    const updated = await write<PlasticClimb>('updateClimb', { ...echo, id: made.id, location: c.location });
    if (String(updated.climb_status_id) !== String(made.climb_status_id)) throw new Error('Plastic changed a status; stopping');
    entry.climbs.at(-1)!.dot = true;
    input.saveLedger(input.ledger);
    input.log(`  dot -> ${c.location}`);
  }
  input.log(proveOnlyAdded(before, await readSet(query, liveSetId), entry.climbs.map((c) => c.plasticClimbId)));
  return entry;
}

export async function sendWall(input: SendInput): Promise<LedgerEntry> {
  const plan = checkBeforeSend(input);
  const { bearer, refreshToken: rotated } = await refreshBearer(input.fetch, input.refreshToken);
  if (rotated) input.log('warning: Plastic sent back a new refresh token (not saved); check the worker sync still signs in');
  const query: Query = plasticQuery(input.fetch, bearer, input.gapMs);

  // Plastic must still look as the lookup says: the same live set on the wall, and no set from this day already there.
  const { wallsForGym } = await query<{ wallsForGym: { id: string; wall_set_id: string }[] }>(
    'wallsForGym',
    `{ wallsForGym(gym_id: ${JSON.stringify(input.lookup.plasticGymId)}) { id wall_set_id } }`,
  );
  const live = wallsForGym.find((w) => String(w.id) === input.wallId)?.wall_set_id;
  if (String(live) !== String(plan.liveWallSetId)) throw new Error(`refused: Plastic's live set on that wall is ${live}, the lookup says ${plan.liveWallSetId}; read the lookup again`);
  const write = plasticWrite(input.fetch, bearer);
  if (input.mode === 'live') return addToLiveSet(input, plan, String(live), write, query);
  if (input.mode !== 'new-set') throw new Error('refused: mode must be new-set or live');

  const note = vektNoteOf(input.day.date);
  const { wallsetsForWall } = await query<{ wallsetsForWall: { id: string; name: string; notes: string | null }[] }>(
    'wallsetsForWall',
    `{ wallsetsForWall(wall_id: ${JSON.stringify(input.wallId)}, offset: 0, count: 5) { id name notes } }`,
  );
  if (wallsetsForWall.some((s) => (s.notes ?? '').trim() === note)) throw new Error('refused: Plastic already has this day\'s VEKT set on that wall');

  const date = input.day.date;
  const created = await write<{ id: string; wall_id: string; climbs: PlasticClimb[] }>('createWallSet', {
    name: plan.setName,
    wall_id: input.wallId,
    date: `${date}T12:00:00.000Z`,
    competition_id: null,
    competition_round_id: null,
    set_immediately: false,
    notes: note,
    distribution: distributionOf(plan),
    use_circuit_custom: false,
  });
  const entry: LedgerEntry = { vektSetId: plan.vektSetId, plasticWallId: input.wallId, plasticWallSetId: String(created.id), sentAt: new Date().toISOString(), climbs: [] };
  input.ledger.entries.push(entry);
  input.saveLedger(input.ledger);
  input.log(`created pending set ${created.id} "${plan.setName}" on wall ${input.wallId} with ${created.climbs.length} climb(s)`);

  const pairs = pairClimbs(plan, created.climbs);
  if (!pairs) {
    input.log('STOPPED: the new set\'s climbs do not match the plan one to one; no dots written. Check the set in Plastic.');
    return entry;
  }
  for (const c of plan.climbs) {
    const made = pairs.get(c.setterClimbId)!;
    entry.climbs.push({ setterClimbId: c.setterClimbId, plasticClimbId: String(made.id), dot: false });
  }
  input.saveLedger(input.ledger);

  const madeIds = new Set(created.climbs.map((m) => String(m.id)));
  for (const c of plan.climbs) {
    if (!c.location) continue;
    const made = pairs.get(c.setterClimbId)!;
    if (!madeIds.has(String(made.id)) || String(made.wall_set_id) !== String(created.id)) throw new Error('refused: a climb outside the new set');
    const echo = Object.fromEntries(ECHO.map((k) => [k, made[k] ?? null]));
    const updated = await write<PlasticClimb>('updateClimb', { ...echo, id: made.id, location: c.location });
    if (String(updated.climb_status_id) !== String(made.climb_status_id)) throw new Error('Plastic changed a status; stopping');
    entry.climbs.find((x) => x.setterClimbId === c.setterClimbId)!.dot = true;
    input.saveLedger(input.ledger);
    input.log(`dot ${c.colour} ${c.grade} -> ${c.location} (climb ${made.id})`);
  }
  return entry;
}

if (process.argv[1]?.endsWith('send.ts')) {
  const args = process.argv.slice(2);
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const [dayFile, lookupFile, ledgerFile, wallId] = [flag('--day'), flag('--lookup'), flag('--ledger'), flag('--wall')];
  const refreshToken = process.env.PLASTIC_REFRESH_TOKEN;
  if (!dayFile || !lookupFile || !ledgerFile || !wallId || (flag('--mode') !== 'new-set' && flag('--mode') !== 'live')) {
    console.error('usage: see the top of tools/plastic-day/send.ts');
    process.exit(1);
  }
  if (!refreshToken) {
    console.error('PLASTIC_REFRESH_TOKEN is not set');
    process.exit(1);
  }
  const ledger: Ledger = existsSync(ledgerFile) ? (JSON.parse(readFileSync(ledgerFile, 'utf8')) as Ledger) : { entries: [] };
  try {
    const entry = await sendWall({
      day: JSON.parse(readFileSync(dayFile, 'utf8')) as DayInput,
      lookup: JSON.parse(readFileSync(lookupFile, 'utf8')) as PlasticLookup,
      ledger,
      wallId,
      confirmWallId: flag('--yes-add-to-plastic-wall'),
      fetch: (i, init) => fetch(i, init),
      refreshToken,
      saveLedger: (l) => writeFileSync(ledgerFile, `${JSON.stringify(l, null, 1)}\n`),
      log: (line) => console.log(line),
      mode: flag('--mode') as 'new-set' | 'live',
      ungradedAsUnknown: args.includes('--ungraded-as-unknown'),
    });
    console.log(
      flag('--mode') === 'live'
        ? `done: ${entry.climbs.length} climb(s) added to live set ${entry.plasticWallSetId}, ${entry.climbs.filter((c) => c.dot).length} with a dot. Status left as Not set.`
        : `done: ${entry.climbs.filter((c) => c.dot).length} dot(s) on pending set ${entry.plasticWallSetId}. Review it in Plastic, then press Publish Set by hand.`,
    );
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
