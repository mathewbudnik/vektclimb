// The gym screen (Plastic's gym overview): walls with set date, climb count, pending and stale marks; adopt.
import { Hono } from 'hono';
import type { SetterGym } from '@vekt/shared';
import { ownerEmails } from '../auth';
import type { Env } from '../index';
import { PENDING_STRIPS_KEY } from '../sync/apply';
import { syncStateKey } from '../sync/scheduled';
import { fail, gymOf, requireStaff, type C } from './access';
import { adoptGym } from './adopt';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { listColors } from './colors';
import { listStaff } from './staff';

export const gymRoutes = new Hono<{ Bindings: Env }>();

const WEEK = 7 * 86_400_000;

type WallSummary = { id: string; name: string; set_date: number | null; climbs: number; pending: number };

// Before adoption the wall's state is the game's live set (fed by Plastic); after, it is the setter tables'.
const PLASTIC_WALLS = `
  SELECT w.id, ${WALL_NAME_SQL} AS name, s.started_at AS set_date,
         (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs, 0 AS pending
  FROM walls w
  LEFT JOIN sets s ON s.id = (SELECT id FROM sets WHERE wall_id = w.id AND status != 'archived' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1)
  WHERE w.gym_id = ? ORDER BY w.display_order`;
const VEKT_WALLS = `
  SELECT w.id, ${WALL_NAME_SQL} AS name, ss.set_date,
         (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = ss.id AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL) AS climbs,
         EXISTS (SELECT 1 FROM setter_sets p WHERE p.wall_id = w.id AND p.status = 'pending') AS pending
  FROM walls w
  LEFT JOIN setter_sets ss ON ss.wall_id = w.id AND ss.status = 'current'
  WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order`;

gymRoutes.get('/gyms/:slug', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const db = c.env.DB;
  const sg = await db.prepare('SELECT run_by_vekt, stale_weeks FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ run_by_vekt: number; stale_weeks: number }>();
  const runByVekt = sg?.run_by_vekt === 1;
  const staleWeeks = sg?.stale_weeks ?? 8;
  const { results } = await db.prepare(runByVekt ? VEKT_WALLS : PLASTIC_WALLS).bind(gym.id).all<WallSummary>();
  const now = Date.now();
  const payload: SetterGym = {
    slug: gym.slug,
    name: gym.name,
    role: me.role,
    runByVekt,
    staleWeeks,
    walls: results.map((w) => ({
      id: w.id,
      name: w.name,
      setDate: w.set_date,
      climbs: w.climbs,
      pending: w.pending === 1,
      stale: w.set_date != null && now - w.set_date > staleWeeks * WEEK,
    })),
    colors: await listColors(db, gym.id),
    staff: await listStaff(db, gym.id),
  };
  return c.json(payload);
});

/** Who runs a gym, VEKT or Plastic, is the owner's call alone: a head setter gets 403 `owner_only`. */
async function ownerAt(c: C, gymId: string) {
  const me = await requireStaff(c, gymId, 'admin');
  if (!ownerEmails(c.env).has(me.email)) return fail(c, 403, 'owner_only');
  return me;
}

gymRoutes.post('/gyms/:slug/adopt', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await ownerAt(c, gym.id);
  if (!(await adoptGym(c.env.DB, gym.id, me.userId, Date.now()))) return fail(c, 409, 'adopted');
  return c.json({ ok: true });
});

// Back to Plastic: the sync reads the gym again. Refused while an area is open, since its hidden climbs are the job's.
// Never writes to Plastic. The setter tables stay, for a later adopt to catch up; climbs set in VEKT that Plastic doesn't
// have come off the map at the next read.
gymRoutes.post('/gyms/:slug/hand-back', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await ownerAt(c, gym.id);
  const db = c.env.DB;
  // The next turn reads the gym in full, not 'unchanged' on a fingerprint from before the adopt; strips wait for two reads
  // again. The keys go before the gym is Plastic's, so no turn reads the old state, and again after, in case one wrote it
  // back in between. (While VEKT runs the gym the sync never reads them, so clearing them early costs nothing.)
  const forgetSync = async () => {
    await c.env.BLOBS.delete(syncStateKey(gym.slug));
    await c.env.BLOBS.delete(PENDING_STRIPS_KEY(gym.slug));
  };
  const ready = await db
    .prepare("SELECT 1 AS x FROM setter_gyms WHERE gym_id = ?1 AND run_by_vekt = 1 AND NOT EXISTS (SELECT 1 FROM setter_jobs WHERE gym_id = ?1 AND state = 'open')")
    .bind(gym.id)
    .first();
  if (ready) await forgetSync();
  // One statement, so a job opened since a check can't slip through.
  const r = await db
    .prepare("UPDATE setter_gyms SET run_by_vekt = 0 WHERE gym_id = ?1 AND run_by_vekt = 1 AND NOT EXISTS (SELECT 1 FROM setter_jobs WHERE gym_id = ?1 AND state = 'open')")
    .bind(gym.id)
    .run();
  if (r.meta.changes === 0) {
    const run = await db.prepare('SELECT 1 AS x FROM setter_gyms WHERE gym_id = ? AND run_by_vekt = 1').bind(gym.id).first();
    if (!run) return c.json({ ok: true }); // Plastic runs it already: a second press
    const open = (await db.prepare("SELECT count(*) AS n FROM setter_jobs WHERE gym_id = ? AND state = 'open'").bind(gym.id).first<{ n: number }>())?.n ?? 0;
    return c.json({ error: 'open_jobs', open }, 409);
  }
  await forgetSync();
  return c.json({ ok: true });
});
