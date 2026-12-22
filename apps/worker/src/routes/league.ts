// Divisions league: GET /api/gyms/:slug/league and POST /api/gyms/:slug/league/seen (spec 2026-11-25).
import { moves, rank, weekOf } from '@vekt/engine';
import { GymSlugSchema, TierSchema, isGymSlug, regionName, type LeagueBoard, type LeagueRow } from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { requirePlayer } from '../auth';
import { ensureBounties } from '../bounties';
import { gameOn } from '../game';
import { gradeBadges } from '../grade';
import type { Env } from '../index';
import { ensureWeek, gymLeague, standings } from '../league';
import { HIDDEN_NAME, publicNames } from '../names';
import { gymBySlug } from './gym';

export const leagueRoutes = new Hono<{ Bindings: Env }>();

type MemberRow = { user_id: string; floor: number; group_no: number; result: 'up' | 'stay' | 'down' | null; final_rank: number | null; final_veks: number | null; seen_at: number | null };
const after = (r: Pick<MemberRow, 'floor' | 'result'>) => r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0);

/** The signed-in player, or null when signed out or before the profile gate. */
async function viewer(c: Context<{ Bindings: Env }>) {
  try {
    return await requirePlayer(c);
  } catch {
    return null;
  }
}

leagueRoutes.get('/:slug/league', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const db = c.env.DB;
  const now = Date.now();
  const room = c.env.GYM_ROOM.get(c.env.GYM_ROOM.idFromName(gym.slug));
  const user = await viewer(c);
  // Only a signed-in player's read rolls the week lazily; a signed-out one serves what is stored and the cron rolls it.
  if (user && gameOn(c.env, gym.slug)) try {
    // One try, bounties first, as in the cron: a failed hold settle keeps the league week open.
    await ensureBounties(db, gym.id, now, {
      layers: async () => (await room.getState(gym.slug)).layers,
      holdPay: (w, e, holds) => room.holdBountiesAt(w, e, holds, gym.slug),
    });
    await ensureWeek(db, gym.id, now, (w, e) => room.podiumAt(w, e, gym.slug), (e) => room.heldAt(e, gym.slug));
  } catch (err) {
    console.error(`league close failed for gym ${gym.id}`, err); // serve what is stored; the cron retries
  }
  const g = (await gymLeague(db, gym.id))!;
  const cur = weekOf(now, g.tz);
  const prev = weekOf(cur.start - 1, g.tz);
  const last = c.req.query('week') === 'last';
  const week = last ? prev : cur;

  const mine = user
    ? await db
        .prepare('SELECT week_start, floor, group_no, result, final_rank, final_veks, seen_at FROM league_members WHERE gym_id = ? AND user_id = ? AND week_start IN (?, ?)')
        .bind(gym.id, user.id, cur.start, prev.start)
        .all<MemberRow & { week_start: number }>()
    : null;
  const mineNow = mine?.results.find((r) => r.week_start === cur.start);
  const minePrev = mine?.results.find((r) => r.week_start === prev.start);
  const mineIn = last ? minePrev : mineNow;
  const top = g.L.floors.length - 1;
  const stats = user
    ? await db
        .prepare(`SELECT MAX(floor + COALESCE(result = 'up', 0)) AS max_floor,
                  (SELECT floor + (result = 'up') - (result = 'down') FROM league_members WHERE gym_id = ?1 AND user_id = ?2 AND week_start < ?3 ORDER BY week_start DESC LIMIT 1) AS back
                  FROM league_members WHERE gym_id = ?1 AND user_id = ?2`)
        .bind(gym.id, user.id, cur.start)
        .first<{ max_floor: number | null; back: number | null }>()
    : null;
  const myFloor = mineNow?.floor ?? (stats?.back != null ? Math.min(top, Math.max(0, stats.back)) : null);

  const asked = Number(c.req.query('floor'));
  const floor = Number.isInteger(asked) && asked >= 0 && asked <= top ? asked : (mineIn?.floor ?? myFloor ?? 0);
  const groupNo =
    mineIn && mineIn.floor === floor
      ? mineIn.group_no
      : ((
          await db
            .prepare('SELECT MIN(group_no) AS g FROM league_members WHERE gym_id = ? AND week_start = ? AND floor = ?')
            .bind(gym.id, week.start, floor)
            .first<{ g: number | null }>()
        )?.g ?? null);

  const { results: members } =
    groupNo == null
      ? { results: [] as MemberRow[] }
      : await db
          .prepare(`SELECT m.user_id, m.floor, m.group_no, m.result, m.final_rank, m.final_veks, m.seen_at
                    FROM league_members m
                    WHERE m.gym_id = ? AND m.week_start = ? AND m.floor = ? AND m.group_no = ?`)
          .bind(gym.id, week.start, floor, groupNo)
          .all<MemberRow>();
  const ids = members.map((m) => m.user_id);
  const names = await publicNames(db, ids);
  const [scores, grades, peaks, floorCounts] = await Promise.all([
    standings(db, gym.id, week.start, week.endsAt, ids),
    gradeBadges(db, gym.id, ids, now, g.cfg),
    ids.length
      ? db
          .prepare(
            `SELECT user_id, MAX(floor + COALESCE(result = 'up', 0)) AS max_floor
             FROM league_members WHERE gym_id = ? AND user_id IN (SELECT value FROM json_each(?))
             GROUP BY user_id`,
          )
          .bind(gym.id, JSON.stringify(ids))
          .all<{ user_id: string; max_floor: number }>()
      : Promise.resolve({ results: [] as { user_id: string; max_floor: number }[] }),
    db
      .prepare('SELECT floor, COUNT(*) AS n FROM league_members WHERE gym_id = ? AND week_start = ? GROUP BY floor')
      .bind(gym.id, week.start)
      .all<{ floor: number; n: number }>(),
  ]);
  const peakOf = new Map(peaks.results.map((r) => [r.user_id, Math.min(top, Math.max(0, r.max_floor))]));
  const tierCounts = Array.from({ length: g.L.floors.length }, () => 0);
  for (const fc of floorCounts.results) {
    if (fc.floor >= 0 && fc.floor < tierCounts.length) tierCounts[fc.floor] = Number(fc.n);
  }
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const order = last
    ? [...members].sort((a, b) => (a.final_rank ?? 1e9) - (b.final_rank ?? 1e9)).map((m) => m.user_id)
    : rank(ids.map((id) => ({ userId: id, veks: scores.get(id)?.veks ?? 0, reachedAt: scores.get(id)?.reachedAt ?? Infinity }))).map((s) => s.userId);
  const rows: LeagueRow[] = order.map((id, i) => {
    const m = byId.get(id)!;
    return {
      rank: last ? (m.final_rank ?? i + 1) : i + 1,
      userId: id,
      displayName: names.get(id) ?? HIDDEN_NAME,
      // A hidden name's grade could pick them out; the viewer still sees their own.
      grade: (names.get(id) ?? HIDDEN_NAME) === HIDDEN_NAME && id !== user?.id ? { consistent: null, hardest: null } : grades.get(id)!,
      sends: scores.get(id)?.sends ?? 0,
      veks: last ? (m.final_veks ?? 0) : (scores.get(id)?.veks ?? 0),
      result: last ? m.result : null,
      maxFloor: Math.max(floor, peakOf.get(id) ?? floor),
    };
  });
  const { up, down } = moves(rows.length, floor, g.L);
  const myRank = user ? (rows.find((r) => r.userId === user.id)?.rank ?? null) : null;

  const podiums: { place: 1 | 2 | 3; area: string; xp: number }[] = [];
  let bountyXp = 0;
  let held = { pieces: 0, xp: 0 };
  if (user && minePrev?.result && minePrev.seen_at == null) {
    const [rows, names, bounty, hold] = await Promise.all([
      db
        .prepare(`SELECT ref_id, xp FROM xp_ledger WHERE gym_id = ? AND user_id = ? AND kind = 'podium' AND created_at >= ? AND created_at < ?`)
        .bind(gym.id, user.id, prev.start, prev.endsAt)
        .all<{ ref_id: string; xp: number }>(),
      db.prepare('SELECT id, name FROM regions WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>(),
      db
        .prepare(`SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_ledger WHERE gym_id = ? AND user_id = ? AND kind = 'bounty' AND created_at >= ? AND created_at < ?`)
        .bind(gym.id, user.id, prev.start, prev.endsAt)
        .first<{ xp: number }>(),
      db
        .prepare(`SELECT COUNT(*) AS pieces, COALESCE(SUM(xp), 0) AS xp FROM xp_ledger WHERE gym_id = ? AND user_id = ? AND kind = 'hold' AND created_at >= ? AND created_at < ?`)
        .bind(gym.id, user.id, prev.start, prev.endsAt)
        .first<{ pieces: number; xp: number }>(),
    ]);
    bountyXp = bounty?.xp ?? 0;
    held = hold ?? held;
    const name = new Map(names.results.map((r) => [r.id, isGymSlug(gym.slug) ? regionName(gym.slug, r.name) : r.name]));
    for (const r of rows.results) {
      // podium:{gym}:{week}:{region}:{place}; rows from before one podium per section have {tier} before {place}.
      const parts = r.ref_id.split(':');
      const place = Number(parts.at(-1));
      const area = name.get(parts.slice(3, TierSchema.safeParse(parts.at(-2)).success ? -2 : -1).join(':'));
      if ((place === 1 || place === 2 || place === 3) && area) podiums.push({ place, area, xp: r.xp });
    }
    podiums.sort((a, b) => a.place - b.place || a.area.localeCompare(b.area));
  }
  const out: LeagueBoard = {
    gym: gym.slug,
    week: last ? 'last' : 'this',
    floor,
    floors: g.L.floors,
    up,
    down,
    endsAt: cur.endsAt,
    rows,
    tierCounts,
    me: user && myFloor != null ? { floor: myFloor, maxFloor: Math.max(myFloor, Math.min(top, stats?.max_floor ?? 0)), rank: myRank } : null,
    lastResult:
      minePrev?.result && minePrev.seen_at == null
        ? { fromFloor: minePrev.floor, toFloor: after(minePrev), rank: minePrev.final_rank ?? 0, veks: minePrev.final_veks ?? 0, result: minePrev.result, podiums, ...(bountyXp > 0 ? { bountyXp } : {}), ...(held.pieces > 0 ? { held } : {}) }
        : null,
  };
  c.header('Cache-Control', 'no-store');
  return c.json(out);
});

leagueRoutes.post('/:slug/league/seen', async (c) => {
  const user = await requirePlayer(c);
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const g = (await gymLeague(c.env.DB, gym.id))!;
  const now = Date.now();
  const prev = weekOf(weekOf(now, g.tz).start - 1, g.tz);
  await c.env.DB.prepare('UPDATE league_members SET seen_at = ? WHERE gym_id = ? AND user_id = ? AND week_start = ? AND seen_at IS NULL')
    .bind(now, gym.id, user.id, prev.start)
    .run();
  return c.json({ ok: true });
});
