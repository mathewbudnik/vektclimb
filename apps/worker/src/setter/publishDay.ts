// Setter round 4, track P: publishing the day. One press puts every wall set that day on the climber map. A climb that
// isn't ready (not Complete, or no grade, colour or spot) is the rare forgotten one: it stays in its set, unpublished,
// its holder and the head setters get a notice that leads to the fix list, and once fixed it is published on its own.
import { Hono } from 'hono';
import { DayStringSchema, gradeLabelOf, pieceName, problemsText, type DayReady, type GymSlug, type PublishDayResult, type PublishProblem, type ReadyRow } from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff, sessionEmail, type GymRef } from './access';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { localDay } from './assignment';
import { climbWithGym } from './climbs';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { afterResponse, holdersOf, noticeInserts, pushNotices, type NoticeDraft } from './notify';
import { addLiveClimb, problemsOf, publishSet } from './publish';
import { wallRope } from './ropes';
import { requireVektRun } from './sets';
import { staffName } from './staff';
import { wallOf } from './wall';

export const publishDayRoutes = new Hono<{ Bindings: Env }>();

type Pt = [number, number];
type DaySet = { id: string; wall_id: string; status: 'pending' | 'current'; set_date: number; shown: string };
type Checked = { row: ClimbRow; problems: PublishProblem[]; live: boolean };
type WallCheck = { set: DaySet; wallName: string; kind: 'boulder' | 'rope'; climbs: Checked[] };

export const fixLink = (slug: string, date: string) => `/setter/${slug}/fix/${date}`;

/** Every wall set on `date` (planned or up), in wall order, with each climb checked by the one readiness function. */
async function checkDaySets(db: D1Database, gym: GymRef, date: string): Promise<WallCheck[]> {
  const { results: sets } = await db
    .prepare(
      `SELECT s.id, s.wall_id, s.status, s.set_date, ${WALL_NAME_SQL} AS shown FROM setter_sets s JOIN walls w ON w.id = s.wall_id
       WHERE s.gym_id = ? AND s.status IN ('pending', 'current') AND ${NOT_RETIRED_SQL} ORDER BY w.display_order, w.name`,
    )
    .bind(gym.id)
    .all<DaySet>();
  const out: WallCheck[] = [];
  for (const set of sets.filter((s) => localDay(s.set_date, gym.timezone) === date)) {
    const { results: rows } = await db
      .prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL ORDER BY stretch IS NULL, stretch, pos, created_at, id`)
      .bind(set.id)
      .all<ClimbRow>();
    const wall = (await wallOf(db, set.wall_id))!;
    const line = JSON.parse(wall.polyline_json) as Pt[];
    const rope = await wallRope(db, set.wall_id);
    out.push({
      set,
      wallName: pieceName(gym.slug as GymSlug, set.shown),
      kind: rope?.kind ?? 'boulder',
      climbs: rows.map((row) => ({ row, problems: problemsOf(row, rope, line), live: row.live_climb_id != null })),
    });
  }
  return out;
}

type ColorRow = { id: string; name: string; hex: string; hex2: string | null; retired_at: number | null };

/** The gym's colours, retired ones included (a climb keeps the colour it was taken in), and everyone's name. */
async function gymFacts(db: D1Database, gymId: string) {
  const { results: colors } = await db.prepare('SELECT id, name, hex, hex2, retired_at FROM setter_colors WHERE gym_id = ?').bind(gymId).all<ColorRow>();
  const { results: staff } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string }>();
  return { colors: new Map(colors.map((c) => [c.id, c])), names: new Map(staff.map((s) => [s.id, s.name])) };
}

/** "green V5" (or "green 5.10a" on a rope wall). */
const textOf = (row: ClimbRow, color: ColorRow | undefined, kind: 'boulder' | 'rope') => `${color?.name.toLowerCase() ?? 'unpainted'} ${gradeLabelOf(row.grade, kind)}`;

publishDayRoutes.get('/gyms/:slug/day/:date/ready', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const date = c.req.param('date');
  if (!DayStringSchema.safeParse(date).success) return fail(c, 400, 'invalid');
  const db = c.env.DB;
  const { colors, names } = await gymFacts(db, gym.id);
  const walls = (await checkDaySets(db, gym, date)).map((w) => {
    const up = w.set.status === 'current';
    const toRow = (k: Checked): ReadyRow => {
      const color = k.row.color_id ? colors.get(k.row.color_id) : undefined;
      return {
        climbId: k.row.id,
        problems: k.problems,
        color: color ? { name: color.name, hex: color.hex, hex2: color.hex2, retired: color.retired_at != null } : null,
        grade: gradeLabelOf(k.row.grade, w.kind),
        holder: k.row.claimed_by,
        holderName: k.row.claimed_by ? (names.get(k.row.claimed_by) ?? null) : null,
        canPublish: up && k.problems.length === 0,
      };
    };
    const retired = (k: Checked) => (k.row.color_id ? colors.get(k.row.color_id)?.retired_at != null : false);
    return {
      wallId: w.set.wall_id,
      wallName: w.wallName,
      setId: w.set.id,
      status: w.set.status,
      // a planned set: what one press would put live; a set that is up: what is on the map
      ready: w.climbs.filter((k) => (up ? k.live : k.problems.length === 0)).length,
      // the rest; a climb whose colour was retired since it was taken is named even when it is ready
      problems: w.climbs.filter((k) => !k.live && (up || k.problems.length > 0 || retired(k))).map(toRow),
    };
  });
  return c.json({ date, walls } satisfies DayReady);
});

publishDayRoutes.post('/gyms/:slug/day/:date/publish', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id, 'admin');
  await requireVektRun(c, gym.id);
  const date = c.req.param('date');
  if (!DayStringSchema.safeParse(date).success) return fail(c, 400, 'invalid');
  const db = c.env.DB;
  const at = Date.now();
  const checked = await checkDaySets(db, gym, date);
  const planned = checked.filter((w) => w.set.status === 'pending');
  const going = planned.filter((w) => w.climbs.some((k) => k.problems.length === 0));
  const { colors, names } = await gymFacts(db, gym.id);
  const { results: admins } = await db.prepare("SELECT id FROM setter_staff WHERE gym_id = ? AND role = 'admin' AND removed_at IS NULL").bind(gym.id).all<{ id: string }>();
  const who = names.get(me.staffId) ?? 'Someone';
  const link = fixLink(gym.slug, date);
  const liveText = `${who} published the day: ${going.map((w) => w.wallName).join(', ')}. It’s live on the map.`;

  const result: PublishDayResult = { published: [], heldBack: [] };
  const pushed: string[] = [];
  const toldLive = new Set<string>(); // each holder hears once, on the first of their walls that goes live
  const failed: string[] = []; // walls that didn't go up: the rest still do, and the next press puts these up
  for (const w of going) {
    const setUp: { sql: string; args: (string | number | null)[] } = { sql: "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'current')", args: [w.set.id] };
    const live: NoticeDraft[] = (await holdersOf(db, w.set.id)).filter((id) => !toldLive.has(id)).map((staffId) => ({ staffId, kind: 'live', text: liveText, link: `/setter/${gym.slug}/day/${date}` }));
    const notices = noticeInserts(db, gym.id, me.staffId, live, setUp, at);
    // each forgotten climb: its holder, and every head setter; written only if the wall went up and the climb is still off the map
    for (const k of w.climbs.filter((x) => x.problems.length > 0)) {
      const what = `${textOf(k.row, k.row.color_id ? colors.get(k.row.color_id) : undefined, w.kind)} on ${w.wallName} isn’t published: ${problemsText(k.problems)}`;
      const holder = k.row.claimed_by;
      const whose = holder ? `${names.get(holder) ?? 'Someone'}’s` : 'An unclaimed';
      const drafts: NoticeDraft[] = [
        ...(holder ? [{ staffId: holder, kind: 'unpublished' as const, text: `Your ${what}`, link }] : []),
        ...admins.filter((a) => a.id !== holder).map((a) => ({ staffId: a.id, kind: 'unpublished' as const, text: `${whose} ${what}`, link })),
      ];
      const guard = { sql: `${setUp.sql} AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND live_climb_id IS NULL AND deleted_at IS NULL)`, args: [...setUp.args, k.row.id] };
      const n = noticeInserts(db, gym.id, me.staffId, drafts, guard, at);
      notices.statements.push(...n.statements);
      notices.ids.push(...n.ids);
    }
    let out: Awaited<ReturnType<typeof publishSet>>;
    try {
      out = await publishSet(c.env, w.set.id, at, { keepUnready: true, extra: notices.statements });
    } catch (e) {
      console.error(`publish day: wall ${w.set.wall_id} did not go up`, e);
      failed.push(w.set.wall_id);
      continue;
    }
    if (out.published > 0) for (const d of live) toldLive.add(d.staffId); // told only once a wall of theirs went up
    pushed.push(...notices.ids);
    if (out.published > 0) result.published.push({ wallId: w.set.wall_id, climbs: out.published });
    result.heldBack.push(...out.heldBack.map((h) => ({ climbId: h.climbId, wallId: w.set.wall_id, problems: h.problems })));
  }

  // A wall with nothing ready stays planned. Every climb of it is reported in the answer; its people get one line, not one per climb.
  const staying = planned.filter((w) => !going.includes(w));
  const stayDrafts: NoticeDraft[] = [];
  for (const w of staying) {
    result.heldBack.push(...w.climbs.map((k) => ({ climbId: k.row.id, wallId: w.set.wall_id, problems: k.problems })));
    const text = `${w.wallName} wasn’t published: none of its ${w.climbs.length} climbs are ready`;
    for (const staffId of new Set([...(await holdersOf(db, w.set.id)), ...admins.map((a) => a.id)])) stayDrafts.push({ staffId, kind: 'unpublished', text, link });
  }
  const stay = noticeInserts(db, gym.id, me.staffId, stayDrafts, null, at);
  if (stay.statements.length) await db.batch(stay.statements);
  pushed.push(...stay.ids);

  // Walls already up from an earlier press: their forgotten climbs are still listed (nobody is told twice).
  for (const w of checked.filter((x) => x.set.status === 'current')) {
    result.heldBack.push(...w.climbs.filter((k) => !k.live).map((k) => ({ climbId: k.row.id, wallId: w.set.wall_id, problems: k.problems })));
  }
  afterResponse(c, pushNotices(c.env, pushed));
  if (failed.length) return c.json({ error: 'publish_failed', failed, ...result }, 500);
  return c.json(result);
});

// Publish one climb later: the forgotten climb, once it is fixed. Its holder or a head setter; its set must be up.
publishDayRoutes.post('/climbs/:id/publish', async (c) => {
  const db = c.env.DB;
  await sessionEmail(c);
  const id = c.req.param('id');
  const row = await climbWithGym(db, id);
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  if (row.claimed_by !== me.staffId && me.role !== 'admin') return c.json({ error: 'not_yours', holder: await staffName(db, row.claimed_by) }, 403);
  if (row.set_status !== 'current') return fail(c, 409, 'not_current');
  if (row.stripped_at != null) return fail(c, 409, 'not_editable');
  if (row.live_climb_id) return fail(c, 409, 'already_live');
  const wall = (await wallOf(db, row.wall_id))!;
  const rope = await wallRope(db, row.wall_id);
  const problems = problemsOf(row, rope, JSON.parse(wall.polyline_json) as Pt[]);
  if (problems.length) {
    const color = row.color_id ? await db.prepare('SELECT id, name, hex, hex2, retired_at FROM setter_colors WHERE id = ?').bind(row.color_id).first<ColorRow>() : null;
    return c.json({ error: 'not_ready', climbs: [{ climbId: id, text: textOf(row, color ?? undefined, rope?.kind ?? 'boulder'), problems }] }, 409);
  }
  const at = Date.now();
  // Taking the version first means two presses can't both put it up, and a board that has this climb re-reads it.
  const claim = await db.prepare('UPDATE setter_climbs SET version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND live_climb_id IS NULL').bind(at, id, row.version).run();
  if (claim.meta.changes === 0) return fail(c, 409, 'stale');
  if (!(await addLiveClimb(c.env, id, at))) return fail(c, 409, 'not_current');
  return c.json(toClimb((await climbWithGym(db, id))!));
});
