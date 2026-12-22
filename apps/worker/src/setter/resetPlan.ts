// Reset plan (owner 2026-12-18: "I need a better way to reset plans"): the chosen walls go back to how they were before
// they were planned. The planned set is dropped, with the boulders people hold on it, and they are told. A wall that was
// stripped with nothing published since also gets its old set back: the climbs of that strip, and nothing that came down
// earlier; what its end paid is taken back (sets/putBack.ts).
//
// Who may: anyone on staff, for a plan nobody else has touched. Dropping what someone else holds is a head setter's
// (admin), as taking down someone else's planned boulder is (strip.ts); so is putting a set back up, as Change live set is
// (sets.ts).
import { Hono } from 'hono';
import { pieceName, ResetPlanSchema, type GymSlug, type ResetPlan, type ResetWall } from '@vekt/shared';
import type { Env } from '../index';
import { notifyRoom } from '../sets/fresh';
import { dropRecaps, putBackStatements } from '../sets/putBack';
import { body, fail, gymOf, requireStaff, type GymRef, type Staff } from './access';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { localDay } from './assignment';
import { shortDay } from './claims';
import { dropOrphanedMedia } from './media';
import { afterResponse, boardLink, noticeInserts, pushNotices } from './notify';
import { PUBLISH_HOLD_MS } from './publish';
import { requireVektRun } from './sets';

export const resetPlanRoutes = new Hono<{ Bindings: Env }>();

/**
 * One strip can reach the server as several requests, 100 climbs each (the gym page, and Start the day until
 * 2026-12-18), each with its own time; the last one ends the set. Climbs that came down within this of the end came down with it.
 */
const ONE_STRIP_MS = 30_000;
const LIVE_SET = "SELECT id FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL";
/** A climb of the set that counts: not deleted, not stripped off the plan. */
const STANDING = 'deleted_at IS NULL AND stripped_at IS NULL';
/** A set of this wall is being published right now (publish.ts stamps it first). One that is already up is told by the wall's live set. */
const PUBLISHING = "SELECT 1 FROM setter_sets WHERE wall_id = ? AND status != 'current' AND published_at > ?";

/** What is held in a planned set, by whom. */
type Held = { staffId: string; name: string; boulders: number; sections: number };
/** A wall as a reset sees it: the DTO, and what the batch needs. */
type Found = { dto: ResetWall; held: Held[]; liveSetId: string | null; publishing: boolean; old: { setId: string; setterSetId: string; endedAt: number } | null };

/** Every wall of the gym with something to reset, in wall order. */
async function resettable(db: D1Database, gym: GymRef, me: Staff, now: number): Promise<Map<string, Found>> {
  const { results: walls } = await db
    .prepare(
      `SELECT w.id, ${WALL_NAME_SQL} AS shown, p.id AS plan_id, p.set_date, (${LIVE_SET.replace('?', 'w.id')} LIMIT 1) AS live_set_id,
         EXISTS (${PUBLISHING.replace('?', 'w.id')}) AS publishing,
         EXISTS (SELECT 1 FROM plastic_sends ps WHERE ps.vekt_set_id = p.id) AS in_plastic,
         (SELECT count(*) FROM climbs c JOIN sets s ON s.id = c.set_id WHERE s.wall_id = w.id AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL) AS up
       FROM walls w LEFT JOIN setter_sets p ON p.wall_id = w.id AND p.status = 'pending'
       WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order, w.name`,
    )
    .bind(now - PUBLISH_HOLD_MS, gym.id)
    .all<{ id: string; shown: string; plan_id: string | null; set_date: number | null; live_set_id: string | null; publishing: number; in_plastic: number; up: number }>();
  const { results: held } = await db
    .prepare(
      `SELECT h.set_id, h.staff_id, coalesce(st.name, 'Someone') AS name, sum(h.boulder) AS boulders, sum(1 - h.boulder) AS sections FROM (
         SELECT set_id, staff_id, 0 AS boulder FROM setter_stretches
         UNION ALL SELECT set_id, claimed_by, 1 FROM setter_climbs WHERE claimed_by IS NOT NULL AND ${STANDING}) h
       JOIN setter_sets s ON s.id = h.set_id LEFT JOIN setter_staff st ON st.id = h.staff_id
       WHERE s.gym_id = ? AND s.status = 'pending' GROUP BY h.set_id, h.staff_id ORDER BY name`,
    )
    .bind(gym.id)
    .all<{ set_id: string; staff_id: string; name: string; boulders: number; sections: number }>();

  const out = new Map<string, Found>();
  for (const w of walls) {
    const mine = held.filter((h) => h.set_id === w.plan_id).map((h): Held => ({ staffId: h.staff_id, name: h.name, boulders: h.boulders, sections: h.sections }));
    const old = w.live_set_id ? null : await cameDown(db, w.id);
    if (!w.plan_id && !old) continue;
    const others = mine.filter((h) => h.staffId !== me.staffId);
    out.set(w.id, {
      dto: {
        wallId: w.id,
        name: pieceName(gym.slug as GymSlug, w.shown),
        setId: w.plan_id,
        date: w.set_date === null ? null : localDay(w.set_date, gym.timezone),
        boulders: mine.reduce((n, h) => n + h.boulders, 0),
        sections: mine.reduce((n, h) => n + h.sections, 0),
        holders: others.map((h) => h.name),
        up: w.up,
        restore: old && { setId: old.setId, climbs: old.climbs },
        inPlastic: w.in_plastic === 1,
        allowed: me.role === 'admin' || (others.length === 0 && !old),
      },
      held: mine,
      liveSetId: w.live_set_id,
      publishing: w.publishing === 1,
      old,
    });
  }
  return out;
}

/** The last set a bare wall had, when a strip ended it and it can go back up, with how many climbs that strip took. */
async function cameDown(db: D1Database, wallId: string): Promise<{ setId: string; setterSetId: string; endedAt: number; climbs: number } | null> {
  const last = await db
    .prepare("SELECT id, ended_at FROM sets WHERE wall_id = ? AND status = 'archived' AND ended_at IS NOT NULL ORDER BY ended_at DESC, started_at DESC LIMIT 1")
    .bind(wallId)
    .first<{ id: string; ended_at: number }>();
  if (!last) return null;
  const row = await db
    .prepare(
      `SELECT ss.id, count(sc.id) AS climbs FROM setter_sets ss JOIN setter_climbs sc ON sc.set_id = ss.id
       WHERE ss.live_set_id = ? AND ss.status = 'past' AND ss.deleted_at IS NULL AND ${TOOK_DOWN} GROUP BY ss.id`,
    )
    .bind(last.id, last.ended_at - ONE_STRIP_MS, last.ended_at)
    .first<{ id: string; climbs: number }>();
  return row && { setId: last.id, setterSetId: row.id, endedAt: last.ended_at, climbs: row.climbs };
}
/** The setter climbs (alias `sc`) that came down in the strip between two times. */
const TOOK_DOWN = 'sc.live_climb_id IS NOT NULL AND sc.deleted_at IS NULL AND sc.stripped_at BETWEEN ? AND ?';

resetPlanRoutes.get('/gyms/:slug/plans/reset', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  return c.json({ walls: [...(await resettable(c.env.DB, gym, me, Date.now())).values()].map((w) => w.dto) });
});

type Asked = ResetPlan['walls'][number];
type Verdict = 'done' | 'go' | 'changed' | 'published' | 'publishing';

/** What became of a wall since the setter was told how it stood. `done`: an earlier press already reset it. */
async function verdictOf(db: D1Database, ask: Asked, now: Found | undefined): Promise<Verdict> {
  if (now?.publishing) return 'publishing';
  const same = now && now.dto.setId === ask.setId && (now.dto.restore?.setId ?? null) === ask.restoreId;
  if (same) return now.dto.boulders === ask.boulders && now.dto.sections === ask.sections ? 'go' : 'changed';
  const plan = ask.setId && (await db.prepare('SELECT status FROM setter_sets WHERE id = ?').bind(ask.setId).first<{ status: string }>());
  if (plan && plan.status !== 'pending') return 'published';
  if (plan) return 'changed';
  if (!ask.restoreId) return 'done';
  const live = await db.prepare(`${LIVE_SET} LIMIT 1`).bind(ask.wallId).first<{ id: string }>();
  if (live) return live.id === ask.restoreId ? 'done' : 'published';
  return 'changed';
}

/** Aborts the batch unless the wall is still as it was read: the same plan with the same holds, no publish under way, the same set up or none. */
function stillAsRead(db: D1Database, w: Found, me: Staff, now: number): D1PreparedStatement[] {
  const checks: { sql: string; args: (string | number | null)[] }[] = [
    { sql: `EXISTS (${PUBLISHING})`, args: [w.dto.wallId, now - PUBLISH_HOLD_MS] },
    { sql: `(${LIVE_SET} LIMIT 1) IS NOT ?`, args: [w.dto.wallId, w.liveSetId] },
  ];
  if (w.dto.setId) {
    checks.push(
      { sql: "NOT EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')", args: [w.dto.setId] },
      { sql: `(SELECT count(*) FROM setter_climbs WHERE set_id = ? AND claimed_by IS NOT NULL AND ${STANDING}) != ?`, args: [w.dto.setId, w.dto.boulders] },
      { sql: '(SELECT count(*) FROM setter_stretches WHERE set_id = ?) != ?', args: [w.dto.setId, w.dto.sections] },
    );
    if (me.role !== 'admin')
      checks.push(
        { sql: `EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ? AND claimed_by != ? AND ${STANDING})`, args: [w.dto.setId, me.staffId] },
        { sql: 'EXISTS (SELECT 1 FROM setter_stretches WHERE set_id = ? AND staff_id != ?)', args: [w.dto.setId, me.staffId] },
      );
  }
  if (w.old) checks.push({ sql: "NOT EXISTS (SELECT 1 FROM sets WHERE id = ? AND status = 'archived' AND ended_at = ?)", args: [w.old.setId, w.old.endedAt] });
  return [
    db.prepare(`INSERT INTO setter_guard (n) SELECT ${checks.map((k) => `(${k.sql})`).join(' + ')}`).bind(...checks.flatMap((k) => k.args)),
    db.prepare('DELETE FROM setter_guard'),
  ];
}

/** Drops the planned set, whoever holds what on it. */
const dropPlan = (db: D1Database, setId: string): D1PreparedStatement[] => [
  db.prepare('DELETE FROM setter_stretches WHERE set_id = ?').bind(setId),
  db.prepare('DELETE FROM setter_climbs WHERE set_id = ?').bind(setId),
  db.prepare('DELETE FROM setter_sets WHERE id = ?').bind(setId),
];

/** Puts the stripped set back up: the climbs of that strip on both maps, the setter set current again, and the bank taken back. */
const putBack = (db: D1Database, old: NonNullable<Found['old']>, at: number): D1PreparedStatement[] => {
  const strip = [old.endedAt - ONE_STRIP_MS, old.endedAt];
  return [
    db.prepare(`UPDATE climbs SET removed_at = NULL WHERE set_id = ? AND id IN (SELECT sc.live_climb_id FROM setter_climbs sc WHERE sc.set_id = ? AND ${TOOK_DOWN})`).bind(old.setId, old.setterSetId, ...strip),
    db.prepare(`UPDATE setter_climbs AS sc SET stripped_at = NULL, version = version + 1, updated_at = ? WHERE sc.set_id = ? AND ${TOOK_DOWN}`).bind(at, old.setterSetId, ...strip),
    db.prepare("UPDATE setter_sets SET status = 'current', ended_at = NULL WHERE id = ?").bind(old.setterSetId),
    ...putBackStatements(db, old.setId, old.endedAt),
  ];
};

const nBoulders = (n: number) => (n === 1 ? 'The boulder you placed is' : `The ${n} boulders you placed are`);

resetPlanRoutes.post('/gyms/:slug/plans/reset', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  const { walls: asked } = await body(c, ResetPlanSchema);
  const db = c.env.DB;
  const at = Date.now();
  const found = await resettable(db, gym, me, at);
  const going: Found[] = [];
  for (const ask of asked) {
    const verdict = await verdictOf(db, ask, found.get(ask.wallId));
    if (verdict === 'go') going.push(found.get(ask.wallId)!);
    else if (verdict !== 'done') return fail(c, 409, verdict);
  }
  const holders = [...new Set(going.flatMap((w) => w.dto.holders))];
  if (me.role !== 'admin' && holders.length) return c.json({ error: 'not_yours', holders }, 403);
  if (me.role !== 'admin' && going.some((w) => w.old)) return fail(c, 403, 'admin_only');

  if (going.length) {
    const who = (await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(me.staffId).first<{ name: string }>())?.name ?? 'Someone';
    const told = noticeInserts(
      db,
      gym.id,
      me.staffId,
      going.flatMap((w) =>
        w.held.map((h) => ({
          staffId: h.staffId,
          kind: 'plan' as const,
          text: `${who} reset the plan for ${w.dto.name} (${shortDay(w.dto.date!)}). ${h.boulders ? `${nBoulders(h.boulders)} off it.` : 'You no longer hold a section there.'}`,
          link: boardLink(gym.slug, w.dto.date!, w.dto.wallId),
        })),
      ),
      null,
      at,
    );
    try {
      await db.batch([
        ...going.flatMap((w) => stillAsRead(db, w, me, at)),
        ...going.flatMap((w) => [...(w.dto.setId ? dropPlan(db, w.dto.setId) : []), ...(w.old ? putBack(db, w.old, at) : [])]),
        ...told.statements,
      ]);
    } catch (e) {
      // A publish, a claim or another reset landed since the read: nothing was written, and the setter is asked again.
      if (e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return fail(c, 409, 'changed');
      throw e;
    }
    afterResponse(c, pushNotices(c.env, told.ids));
    await dropOrphanedMedia(c.env, gym.id, at); // the plans it dropped take their media
    for (const w of going) {
      if (!w.old) continue;
      await dropRecaps(c.env, w.old.setId);
      await notifyRoom(c.env, gym.slug, { type: 'restored', wallId: w.dto.wallId, setId: w.old.setId, at });
    }
  }
  return c.json({ walls: [...(await resettable(db, gym, me, Date.now())).values()].map((w) => w.dto) });
});
