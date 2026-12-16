// Send to Plastic (owner only): copies the climbs the crew took on a VEKT setting day into Plastic, one wall per press,
// so nobody enters a reset twice. Writes go through plastic/write.ts only. The owner reviews in Plastic and presses
// Publish Set there. Only while VEKT runs the gym (run_by_vekt), so the Plastic sync can't copy the sent set back.
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  DayStringSchema,
  GYMS,
  PlasticSendBodySchema,
  type PlasticDayPreview,
  type PlasticSendResult,
  type PlasticSendWall,
  type SetterDay,
} from '@vekt/shared';
import { requireOwner } from '../auth';
import type { Env } from '../index';
import { fetchGymMap, fetchWalls, plasticQuery, PlasticError, type Fetch, type Query } from '../plastic/client';
import { dayInputOf, planDay, planKeyOf, type PlasticLookup, type WallPlan } from '../plastic/dayPlan';
import { plasticWrite, sendWall, SendRefused, type SendRecord, type SendStore } from '../plastic/write';
import { forgetBearer, PlasticAuthBlocked, plasticBearer } from '../sync/plasticAuth';
import { body, fail, gymOf, requireStaff, type C, type GymRef } from './access';
import { loadDay } from './day';

export const plasticSendRoutes = new Hono<{ Bindings: Env }>();

/** Tests set the gap between Plastic calls to 0 and swap the network. */
export const plasticSendDeps: { fetch: Fetch; gapMs: number } = { fetch: (i, init) => fetch(i, init), gapMs: 300 };

const BOULDERING = '1';

/** Plastic's ids for the gym, read live: walls with their gym-map placement, colours with their grades, grades. */
async function readLookup(query: Query, slug: string): Promise<PlasticLookup> {
  const gym = GYMS.find((g) => g.slug === slug);
  if (!gym) throw new PlasticError(`no Plastic gym for ${slug}`);
  const walls = await fetchWalls(query, gym);
  const map = await fetchGymMap(query, gym);
  const { circuitsForGym } = await query<{ circuitsForGym: PlasticLookup['circuits'] }>(
    'circuitsForGym',
    `{ circuitsForGym(gym_id: ${JSON.stringify(gym.plasticId)}, climb_type_id: ${JSON.stringify(BOULDERING)}) { id name color color_secondary grades { id name } } }`,
  );
  const { allGrades } = await query<{ allGrades: PlasticLookup['grades'] }>(
    'allGrades',
    `{ allGrades(climb_type_id: ${JSON.stringify(BOULDERING)}, grade_type_id: "1", show_hidden_grades: true) { id name } }`,
  );
  const placements = new Map(map.layers.flatMap((l) => l.walls).map((p) => [String(p.wall_id), p]));
  return {
    gym: slug,
    plasticGymId: gym.plasticId,
    walls: walls.flatMap((w) => {
      const p = placements.get(String(w.id));
      return p
        ? [{ id: String(w.id), name: w.name, wall_set_id: String(w.wall_set_id), placement: { posX: Number(p.posX), posY: Number(p.posY), scaleX: Number(p.scaleX), scaleY: Number(p.scaleY), rotate: Number(p.rotate) } }]
        : [];
    }),
    circuits: circuitsForGym.map((c) => ({ ...c, id: String(c.id), grades: c.grades?.map((g) => ({ id: String(g.id), name: g.name })) })),
    grades: allGrades.map((g) => ({ id: String(g.id), name: g.name })),
  };
}

type Row = { vekt_set_id: string; plastic_wall_id: string; mode: string; plastic_wall_set_id: string | null; climbs_json: string; started_at: number; finished_at: number | null; stopped: string | null };
const toRecord = (r: Row): SendRecord => ({
  vektSetId: r.vekt_set_id,
  plasticWallId: r.plastic_wall_id,
  mode: r.mode as SendRecord['mode'],
  plasticWallSetId: r.plastic_wall_set_id,
  climbs: JSON.parse(r.climbs_json) as SendRecord['climbs'],
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  stopped: r.stopped as SendRecord['stopped'],
});

function d1Store(db: D1Database, gymId: string, by: string): SendStore {
  return {
    get: async (id) => {
      const r = await db.prepare('SELECT * FROM plastic_sends WHERE vekt_set_id = ?').bind(id).first<Row>();
      return r ? toRecord(r) : null;
    },
    claim: async (rec) => {
      const res = await db
        .prepare(
          `INSERT INTO plastic_sends (vekt_set_id, gym_id, plastic_wall_id, mode, plastic_wall_set_id, climbs_json, started_at, sent_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (vekt_set_id) DO NOTHING`,
        )
        .bind(rec.vektSetId, gymId, rec.plasticWallId, rec.mode, rec.plasticWallSetId, JSON.stringify(rec.climbs), rec.startedAt, by)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
    save: async (rec) => {
      await db
        .prepare('UPDATE plastic_sends SET plastic_wall_set_id = ?, climbs_json = ?, finished_at = ?, stopped = ? WHERE vekt_set_id = ?')
        .bind(rec.plasticWallSetId, JSON.stringify(rec.climbs), rec.finishedAt, rec.stopped, rec.vektSetId)
        .run();
    },
    retake: async (id, was, now) => {
      const res = await db
        .prepare('UPDATE plastic_sends SET started_at = ? WHERE vekt_set_id = ? AND plastic_wall_set_id IS NULL AND started_at = ?')
        .bind(now, id, was)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
    release: async (id) => {
      // Only a record of a send that made nothing: no new set yet, or an add to what's up with no climb made.
      await db
        .prepare(
          `DELETE FROM plastic_sends WHERE vekt_set_id = ? AND finished_at IS NULL
             AND ((mode = 'new-set' AND plastic_wall_set_id IS NULL) OR (mode = 'live' AND climbs_json = '[]'))`,
        )
        .bind(id)
        .run();
    },
  };
}

const runByVekt = async (db: D1Database, gymId: string) =>
  Boolean((await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ run_by_vekt: number }>())?.run_by_vekt);

/** One wall as the page shows it: what would go, what won't, and what was sent already. */
function wallView(day: SetterDay, plan: WallPlan, rec: SendRecord | null): PlasticSendWall {
  const wall = day.walls.find((w) => w.id === plan.vektWallId)!;
  const climbOf = new Map((wall.set?.climbs ?? []).map((c) => [c.id, c]));
  const colourOf = new Map(day.colors.map((c) => [c.id, c]));
  const vektColour = (id: string) => {
    const c = climbOf.get(id);
    return c?.colorId ? colourOf.get(c.colorId) : undefined;
  };
  const textOf = (id: string) => `${vektColour(id)?.name ?? 'No colour'} ${climbOf.get(id)?.grade == null ? 'V?' : `V${climbOf.get(id)!.grade}`}`;
  return {
    vektWallId: plan.vektWallId,
    wallName: wall.name,
    plasticWallName: plan.plasticWallName,
    liveWallSetId: plan.liveWallSetId,
    setName: plan.setName,
    planKey: planKeyOf(plan),
    refused: plan.refused ?? null,
    climbs: plan.climbs.map((c) => {
      const v = vektColour(c.setterClimbId);
      return { colour: c.colour, hex: v?.hex ?? null, hex2: v?.hex2 ?? null, grade: c.grade, dot: c.location !== null };
    }),
    skipped: plan.skipped.map((s) => ({ text: textOf(s.setterClimbId), reason: s.reason })),
    sent: rec
      ? { mode: rec.mode, plasticWallSetId: rec.plasticWallSetId, climbs: rec.climbs.length, dots: rec.climbs.filter((c) => c.dot).length, finished: rec.finishedAt != null, stopped: rec.stopped }
      : null,
  };
}

/** Owner, gym, the caller's staff row (an owner is admin everywhere), and a valid date. */
async function owned(c: C) {
  const who = await requireOwner(c);
  const gym = await gymOf(c, c.req.param('slug')!);
  const me = await requireStaff(c, gym.id, 'admin');
  return { who, gym, me };
}

async function plasticReader(c: C): Promise<{ query: Query; bearer: string }> {
  const bearer = await plasticBearer(c.env, plasticSendDeps.fetch, Date.now());
  return { bearer, query: plasticQuery(plasticSendDeps.fetch, bearer, plasticSendDeps.gapMs) };
}

/** Plastic trouble as an answer the page can show; a token never appears in it. */
async function plasticFailure(c: C, e: unknown): Promise<never> {
  if (e instanceof SendRefused) throw new HTTPException(409, { res: c.json({ error: e.code, message: e.message }, 409) });
  if (e instanceof PlasticAuthBlocked) throw new HTTPException(503, { res: c.json({ error: 'plastic_sign_in', message: e.message }, 503) });
  if (e instanceof PlasticError) {
    if (e.status === 401 || e.status === 403) await forgetBearer(c.env);
    throw new HTTPException(502, { res: c.json({ error: 'plastic_failed', message: e.message }, 502) });
  }
  if (e instanceof HTTPException) throw e;
  throw new HTTPException(500, { res: c.json({ error: 'send_stopped', message: e instanceof Error ? e.message : 'stopped' }, 500) });
}

// Whether to show the way in: 404 for anyone but an owner. No Plastic call.
plasticSendRoutes.get('/gyms/:slug/plastic', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { gym } = await owned(c);
  return c.json({ enabled: Boolean(c.env.PLASTIC_REFRESH_TOKEN), runByVekt: await runByVekt(c.env.DB, gym.id) });
});

plasticSendRoutes.get('/gyms/:slug/day/:date/plastic', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { gym, me } = await owned(c);
  const date = c.req.param('date');
  if (!DayStringSchema.safeParse(date).success) return fail(c, 400, 'invalid');
  const db = c.env.DB;
  const day = await loadDay(db, gym as GymRef, date, me.staffId);
  const base = { date, enabled: Boolean(c.env.PLASTIC_REFRESH_TOKEN), runByVekt: await runByVekt(db, gym.id) };
  if (!base.enabled) return c.json({ ...base, walls: [] } satisfies PlasticDayPreview);
  try {
    const { query } = await plasticReader(c);
    const plans = planDay(dayInputOf(day), await readLookup(query, gym.slug));
    const store = d1Store(db, gym.id, me.staffId);
    const walls = await Promise.all(plans.map(async (p) => wallView(day, p, await store.get(p.vektSetId))));
    return c.json({ ...base, walls } satisfies PlasticDayPreview);
  } catch (e) {
    return plasticFailure(c, e);
  }
});

plasticSendRoutes.post('/gyms/:slug/day/:date/plastic/:wall', async (c) => {
  const { gym, me } = await owned(c);
  const date = c.req.param('date');
  if (!DayStringSchema.safeParse(date).success) return fail(c, 400, 'invalid');
  const b = await body(c, PlasticSendBodySchema);
  const db = c.env.DB;
  if (!c.env.PLASTIC_REFRESH_TOKEN) return fail(c, 409, 'plastic_off');
  if (!(await runByVekt(db, gym.id))) return fail(c, 409, 'not_run_by_vekt');
  const day = await loadDay(db, gym as GymRef, date, me.staffId);
  try {
    const { query, bearer } = await plasticReader(c);
    const lookup = await readLookup(query, gym.slug);
    const plan = planDay(dayInputOf(day), lookup).find((p) => p.vektWallId === c.req.param('wall'));
    if (!plan) return fail(c, 404, 'no_planned_set');
    // The page shows what it read; if this wall moved since (a take, a colour, a dot, Plastic's live set), look again first.
    if (planKeyOf(plan) !== b.planKey) return fail(c, 409, 'stale');
    const store = d1Store(db, gym.id, me.staffId);
    const result = await sendWall({
      plan,
      circuits: lookup.circuits,
      date,
      mode: b.mode,
      query,
      write: plasticWrite(plasticSendDeps.fetch, bearer, plasticSendDeps.gapMs),
      store,
      now: () => Date.now(),
    });
    return c.json({ wall: wallView(day, plan, result.record), log: result.log, stopped: result.stopped ?? null } satisfies PlasticSendResult);
  } catch (e) {
    return plasticFailure(c, e);
  }
});
