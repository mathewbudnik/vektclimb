// The signed-in player: GET /api/me and POST /api/me/profile (spec §4.4 onboarding, §9).
import {
  DEFAULT_GYM,
  InkIdSchema,
  PUSH_DEFAULTS,
  StyleConfigSchema,
  isGymSlug,
  levelOf,
  STYLE_IDS,
  STYLE_NAMES,
  TERMS_VERSION,
  type Me,
  type Profile,
  type StyleId,
  type StyleName,
  pieceName,
} from '@vekt/shared';
import { rank, weekOf } from '@vekt/engine';
import { Hono } from 'hono';
import * as z from 'zod';
import { DisplayName, deletedError, refuseIfSuspended, requirePlayer, requireUser } from '../auth';
import { gradeBadges } from '../grade';
import { gymLeague, standings } from '../league';
import type { Env } from '../index';
import { forgetEverywhere } from '../names';
import { BANK_STANDS_SQL } from '../sets/putBack';
import { NOT_VOID } from '../voids';
import { gymFromQuery, type GymRow } from './gymParam';
import { pushPrefsOf } from './push';

type Tier = Me['tier']['tier'];

export const meRoutes = new Hono<{ Bindings: Env }>();

meRoutes.get('/', async (c) => {
  const u = await requireUser(c);
  const db = c.env.DB;
  // An unseeded gym (valid slug, no rows) still answers as the signed-in player: gym-scoped fields are empty.
  const slug = c.req.query('gym') ?? DEFAULT_GYM;
  if (!isGymSlug(slug)) return c.json({ error: 'gym_not_found' }, 404);
  const gym = await db.prepare('SELECT id, slug, timezone, config_json FROM gyms WHERE slug = ?').bind(slug).first<GymRow>();
  const [tier, kaya, crew, privacy, pushPrefs, devices] = await Promise.all([
    db
      .prepare(
        'SELECT t.tier, t.provisional FROM player_tiers t JOIN gyms g ON g.id = t.gym_id WHERE t.user_id = ? AND g.slug = ?',
      )
      .bind(u.id, slug)
      .first<{ tier: Me['tier']['tier']; provisional: number }>(),
    db
      .prepare("SELECT kaya_username FROM kaya_links WHERE user_id = ? AND status = 'linked'")
      .bind(u.id)
      .first<{ kaya_username: string }>(),
    db.prepare('SELECT crew_id FROM crew_members WHERE user_id = ?').bind(u.id).first<{ crew_id: string }>(),
    db
      .prepare('SELECT show_name, private_account, name_reset, suspended_until, ink, home_gym_id, terms_version, height_cm, reach_cm FROM players WHERE id = ?')
      .bind(u.id)
      .first<{
        show_name: number;
        private_account: number;
        name_reset: number;
        suspended_until: number | null;
        ink: string | null;
        home_gym_id: string | null;
        terms_version: string | null;
        height_cm: number | null;
        reach_cm: number | null;
      }>(),
    pushPrefsOf(db, u.id),
    db
      .prepare('SELECT (SELECT COUNT(*) FROM push_subscriptions WHERE user_id = ?1) + (SELECT COUNT(*) FROM native_push_tokens WHERE player_id = ?1) AS n')
      .bind(u.id)
      .first<{ n: number }>(),
  ]);
  const g = gym ? await gymLeague(db, gym.id) : null;
  const grade = g ? (await gradeBadges(db, gym!.id, [u.id], Date.now(), g.cfg)).get(u.id)! : { consistent: null, hardest: null };
  const seen = gym
    ? await db
        .prepare('SELECT seen_consistent, seen_hardest FROM player_grades WHERE user_id = ? AND gym_id = ?')
        .bind(u.id, gym.id)
        .first<{ seen_consistent: number | null; seen_hardest: number | null }>()
    : null;
  const me: Me = {
    id: u.id,
    displayName: u.displayName,
    birthYear: u.birthYear,
    profileComplete: u.profileComplete,
    tier: tier ? { tier: tier.tier, provisional: tier.provisional === 1 } : { tier: 'BASE', provisional: true },
    kaya: kaya ? { linked: true, username: kaya.kaya_username } : { linked: false },
    crewId: crew?.crew_id ?? null,
    ink: InkIdSchema.safeParse(privacy?.ink).data ?? null,
    showName: privacy?.show_name !== 0,
    privateAccount: privacy?.private_account === 1,
    deletedAt: u.deletedAt,
    // Only asked for once the name can be saved: a suspended player keeps the generated name until then.
    nameReset: privacy?.name_reset === 1 && !(privacy.suspended_until != null && privacy.suspended_until > Date.now()),
    homeGym: isGymSlug(privacy?.home_gym_id) ? privacy.home_gym_id : null,
    grade,
    gradeSeen: seen ? { consistent: seen.seen_consistent, hardest: seen.seen_hardest } : null,
    push: { ...(pushPrefs ?? PUSH_DEFAULTS), devices: Number(devices?.n ?? 0) },
    termsAccepted: privacy?.terms_version === TERMS_VERSION,
    body: { heightCm: privacy?.height_cm ?? null, reachCm: privacy?.reach_cm ?? null },
  };
  c.header('Cache-Control', 'no-store');
  return c.json(me);
});

// The grade badge moment was shown: store the badge as it is now, so it isn't shown again.
meRoutes.post('/grade/seen', async (c) => {
  const u = await requirePlayer(c);
  const db = c.env.DB;
  const gym = await gymFromQuery(c);
  if (gym instanceof Response) return gym;
  const g = await gymLeague(db, gym.id);
  if (!g) return c.json({ error: 'gym_not_found' }, 404);
  const now = Date.now();
  const grade = (await gradeBadges(db, gym.id, [u.id], now, g.cfg)).get(u.id)!;
  await db
    .prepare(
      `INSERT INTO player_grades (user_id, gym_id, seen_consistent, seen_hardest, seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, gym_id) DO UPDATE SET seen_consistent = excluded.seen_consistent, seen_hardest = excluded.seen_hardest, seen_at = excluded.seen_at`,
    )
    .bind(u.id, gym.id, grade.consistent, grade.hardest, now)
    .run();
  return c.json({ ok: true });
});

const MIN_AGE = 18;

/** The player agreed to the current terms and privacy policy now. */
export const recordTerms = (db: D1Database, userId: string) =>
  db.prepare('UPDATE players SET terms_version = ?, terms_accepted_at = ? WHERE id = ?').bind(TERMS_VERSION, Date.now(), userId).run();

const Profile = z.object({
  displayName: DisplayName,
  birthYear: z
    .number()
    .int()
    .min(1900)
    .refine((y) => y <= new Date().getUTCFullYear()),
  /** Ticked on the onboarding profile step: records agreement to the current TERMS_VERSION. */
  acceptTerms: z.boolean().optional(),
});

meRoutes.post('/profile', async (c) => {
  const u = await requireUser(c);
  if (u.deletedAt != null) deletedError(c);
  await refuseIfSuspended(c, u.id);
  const parsed = Profile.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? 'body');
    return c.json({ error: 'invalid', field }, 400);
  }
  const { displayName, birthYear, acceptTerms } = parsed.data;
  // Age gate: anyone turning under 18 this year is refused. Only the year is stored.
  if (new Date().getUTCFullYear() - birthYear < MIN_AGE) return c.json({ error: 'too_young', field: 'birthYear' }, 400);
  await c.env.DB.prepare(
    `INSERT INTO players (id, display_name, birth_year) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET display_name = excluded.display_name, birth_year = excluded.birth_year, name_reset = 0`,
  )
    .bind(u.id, displayName, birthYear)
    .run();
  if (acceptTerms === true) await recordTerms(c.env.DB, u.id);
  try {
    await forgetEverywhere(c.env, [u.id]); // live maps re-read the name; the save is already committed
  } catch (err) {
    console.error('forgetEverywhere failed after profile save', err);
  }
  return c.json({ ok: true });
});

// The player's personal ink: the colour their walls take on their own map.
meRoutes.post('/ink', async (c) => {
  const u = await requireUser(c);
  if (u.deletedAt != null) deletedError(c);
  await refuseIfSuspended(c, u.id);
  const parsed = z.object({ ink: InkIdSchema }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'ink' }, 400);
  const res = await c.env.DB.prepare('UPDATE players SET ink = ? WHERE id = ?').bind(parsed.data.ink, u.id).run();
  if (res.meta.changes === 0) return c.json({ error: 'no_profile' }, 409);
  try {
    await forgetEverywhere(c.env, [u.id]); // live maps re-read the ink; the save is already committed
  } catch (err) {
    console.error('forgetEverywhere failed after ink save', err);
  }
  return c.json({ ok: true });
});

// The gym the player climbs at: the first-run question's answer. Drives the inbox's new-set source.
meRoutes.post('/home-gym', async (c) => {
  const u = await requireUser(c);
  if (u.deletedAt != null) deletedError(c);
  const body = (await c.req.json().catch(() => null)) as { gym?: unknown } | null;
  if (typeof body?.gym !== 'string' || !isGymSlug(body.gym)) return c.json({ error: 'invalid', field: 'gym' }, 400);
  await c.env.DB.prepare('UPDATE players SET home_gym_id = ? WHERE id = ?').bind(body.gym, u.id).run();
  return c.json({ ok: true });
});

// ---------- GET /api/me/profile (spec §5.8) ----------

const TITLE_AT = [10, 25, 50] as const;
const ROMAN = ['I', 'II', 'III'] as const;

const BUCKET_NODE: Record<StyleName, StyleId> = {
  SLAB: 'terrain-slab',
  CRIMP: 'holds-crimp',
  OVERHANG: 'terrain-overhang',
  COMPRESSION: 'movement-compression',
  DYNAMIC: 'movement-dyno',
};

/** Valid style ids from a stored JSON array; anything malformed yields none. */
function styleIdsOf(json: string | null): StyleId[] {
  if (!json) return [];
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is StyleId => (STYLE_IDS as readonly unknown[]).includes(x)) : [];
  } catch {
    return [];
  }
}

meRoutes.get('/profile', async (c) => {
  const u = await requirePlayer(c);
  const db = c.env.DB;

  // XP, sends, banners and FA history are personal: they span every gym. The league division is per gym (?gym=).
  const gym = await gymFromQuery(c);
  if (gym instanceof Response) return gym;
  const { results: gymRows } = await db.prepare('SELECT id, config_json FROM gyms').all<{ id: string; config_json: string }>();
  const gymCfgs = new Map(
    gymRows.map((g) => {
      const parsed = StyleConfigSchema.safeParse((JSON.parse(g.config_json) as { styles?: unknown }).styles);
      const cfg = parsed.success ? parsed.data : { byTag: {}, byWall: {} };
      return [g.id, { byWall: cfg.byWall, byTag: new Map(Object.entries(cfg.byTag).map(([k, v]) => [k.trim().toLowerCase(), v])) }] as const;
    }),
  );

  const [xpRow, sends, banners, faNames, faRights, history, leagueHist, podiumRow] = await Promise.all([
    db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_ledger WHERE user_id = ?').bind(u.id).first<{ xp: number }>(),
    // One row per unique climb: counting (or sent at a game-off gym), verified-for-territory, not held.
    db
      .prepare(
        `SELECT c.style_tags_json AS tags, s.wall_id AS wall_id, a.gym_id AS gym_id, c.scout_locked_at AS locked_at, c.consensus_styles_json AS consensus,
                (SELECT cs.styles_json FROM climb_scouts cs WHERE cs.climb_id = a.climb_id AND cs.user_id = a.user_id) AS own_vote
         FROM ascents a
         JOIN climbs c ON c.id = a.climb_id JOIN sets s ON s.id = c.set_id
         WHERE a.user_id = ? AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}
         GROUP BY a.climb_id`,
      )
      .bind(u.id, Date.now())
      .all<{ tags: string; wall_id: string; gym_id: string; locked_at: number | null; consensus: string | null; own_vote: string | null }>(),
    db
      .prepare(
        `SELECT b.set_id, w.name AS wall, w.gym_id AS gym_id, b.tier, b.is_champion, b.created_at FROM banners b
         JOIN sets s ON s.id = b.set_id JOIN walls w ON w.id = s.wall_id
         WHERE b.user_id = ? ORDER BY b.created_at DESC, b.id`,
      )
      .bind(u.id)
        .all<{ set_id: string; wall: string; gym_id: string; tier: Tier; is_champion: number; created_at: number }>(),
    db
      .prepare(
        `SELECT c.id, c.fa_name, w.name AS wall, w.gym_id AS gym_id FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE c.fa_user_id = ? AND c.fa_name IS NOT NULL AND s.status != 'archived' AND s.ended_at IS NULL
         ORDER BY c.fa_at DESC, c.id`,
      )
      .bind(u.id)
      .all<{ id: string; fa_name: string; wall: string; gym_id: string }>(),
    db
      .prepare(
        `SELECT c.id, c.grade_label, w.name AS wall, w.gym_id AS gym_id FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE c.is_feature = 1 AND c.fa_name IS NULL AND c.removed_at IS NULL AND s.status != 'archived' AND s.ended_at IS NULL
           AND (SELECT a.user_id FROM ascents a WHERE a.climb_id = c.id AND a.source = 'vekt' AND a.counts_for_territory = 1
                ORDER BY a.effective_at, a.logged_at, a.id LIMIT 1) = ?
         ORDER BY w.display_order, c.spatial_index`,
      )
      .bind(u.id)
      .all<{ id: string; grade_label: string; wall: string; gym_id: string }>(),
    db
      .prepare(
        `SELECT e.set_id, w.name AS wall, w.gym_id AS gym_id, e.tier, SUM(e.xp) AS xp, MAX(e.created_at) AS at,
                EXISTS (SELECT 1 FROM banners b WHERE b.set_id = e.set_id AND b.user_id = e.user_id AND b.tier = e.tier AND b.is_champion = 1) AS champion,
                EXISTS (SELECT 1 FROM banners b WHERE b.set_id = e.set_id AND b.user_id = e.user_id) AS recap
         FROM bank_events e JOIN sets s ON s.id = e.set_id JOIN walls w ON w.id = s.wall_id
         WHERE e.user_id = ? AND ${BANK_STANDS_SQL} GROUP BY e.set_id, e.tier ORDER BY at DESC, e.set_id, e.tier LIMIT 100`,
      )
      .bind(u.id)
      .all<{ set_id: string; wall: string; gym_id: string; tier: Tier; xp: number; at: number; champion: number; recap: number }>(),
    db
      .prepare('SELECT week_start, floor, group_no, result, final_veks FROM league_members WHERE gym_id = ? AND user_id = ? ORDER BY week_start ASC')
      .bind(gym.id, u.id)
      .all<{ week_start: number; floor: number; group_no: number; result: 'up' | 'stay' | 'down' | null; final_veks: number | null }>(),
    db.prepare("SELECT COUNT(*) AS n FROM xp_ledger WHERE user_id = ? AND kind = 'podium'").bind(u.id).first<{ n: number }>(),
  ]);

  const styles = Object.fromEntries(STYLE_NAMES.map((s) => [s, 0])) as Record<StyleName, number>;
  const styleSends: Partial<Record<StyleId, number>> = {};
  for (const row of sends.results) {
    let tags: unknown;
    try {
      tags = JSON.parse(row.tags);
    } catch {
      tags = [];
    }
    const cfg = gymCfgs.get(row.gym_id);
    const hit = new Set<StyleName>();
    for (const t of Array.isArray(tags) ? tags : []) {
      const style = typeof t === 'string' ? cfg?.byTag.get(t.trim().toLowerCase()) : undefined;
      if (style) hit.add(style);
    }
    const byWall = cfg?.byWall[row.wall_id];
    if (hit.size === 0 && byWall) hit.add(byWall);
    for (const s of hit) styles[s] += 1;

    // Helix nodes: locked styles once the scouts lock the climb; before that only this sender's own vote.
    const nodes = new Set<StyleId>(styleIdsOf(row.locked_at !== null ? row.consensus : row.own_vote));
    for (const s of hit) nodes.add(BUCKET_NODE[s]);
    for (const id of nodes) styleSends[id] = (styleSends[id] ?? 0) + 1;
  }
  const titles = STYLE_NAMES.flatMap((s) => {
    const n = TITLE_AT.filter((at) => styles[s] >= at).length;
    return n > 0 ? [`${s} ${ROMAN[n - 1]}`] : [];
  });

  const gLeague = await gymLeague(db, gym.id);
  const topFloor = (gLeague?.L.floors.length ?? 9) - 1;
  const curWeek = gLeague ? weekOf(Date.now(), gLeague.tz) : null;
  const curRow = curWeek ? leagueHist.results.find((r) => r.week_start === curWeek.start) : undefined;
  const latest = leagueHist.results.at(-1);
  const curFloor = Math.min(
    topFloor,
    Math.max(
      0,
      curRow?.floor ?? (latest ? latest.floor + (latest.result === 'up' ? 1 : latest.result === 'down' ? -1 : 0) : 0),
    ),
  );
  let maxFloor = curFloor;
  let promotions = 0;
  for (const r of leagueHist.results) {
    if (r.result === 'up') promotions += 1;
    maxFloor = Math.max(maxFloor, Math.min(topFloor, r.floor + (r.result === 'up' ? 1 : 0)));
  }
  const podiumCount = Number(podiumRow?.n ?? 0);
  let veksThisWeek = 0;
  let myRank: number | null = null;
  let floorPlayers = 0;
  let totalPlayers = 0;
  if (curWeek) {
    const [peerRows, totalRow, floorRow] = await Promise.all([
      curRow
        ? db
            .prepare('SELECT user_id FROM league_members WHERE gym_id = ? AND week_start = ? AND floor = ? AND group_no = ?')
            .bind(gym.id, curWeek.start, curRow.floor, curRow.group_no)
            .all<{ user_id: string }>()
        : Promise.resolve({ results: [] as { user_id: string }[] }),
      db.prepare('SELECT COUNT(*) AS n FROM league_members WHERE gym_id = ? AND week_start = ?').bind(gym.id, curWeek.start).first<{ n: number }>(),
      db
        .prepare('SELECT COUNT(*) AS n FROM league_members WHERE gym_id = ? AND week_start = ? AND floor = ?')
        .bind(gym.id, curWeek.start, curFloor)
        .first<{ n: number }>(),
    ]);
    floorPlayers = Number(floorRow?.n ?? 0);
    totalPlayers = Number(totalRow?.n ?? 0);
    if (curRow && peerRows.results.length > 0) {
      const peerIds = peerRows.results.map((r) => r.user_id);
      const sc = await standings(db, gym.id, curWeek.start, curWeek.endsAt, peerIds);
      const ordered = rank(peerIds.map((id) => ({ userId: id, veks: sc.get(id)?.veks ?? 0, reachedAt: sc.get(id)?.reachedAt ?? Infinity })));
      myRank = ordered.findIndex((s) => s.userId === u.id) + 1 || null;
      veksThisWeek = sc.get(u.id)?.veks ?? 0;
    }
  }

  const xp = Number(xpRow?.xp ?? 0);
  // Plastic's wall names become climbers' names where the row goes out.
  const shown = (r: { wall: string; gym_id: string }) => (isGymSlug(r.gym_id) ? pieceName(r.gym_id, r.wall) : r.wall);
  const profile: Profile = {
    ...levelOf(xp),
    xp,
    styles,
    styleSends,
    wallMap: [...gymCfgs.values()].some((g) => Object.keys(g.byWall).length > 0),
    titles,
    banners: banners.results.map((b) => ({ setId: b.set_id, wall: shown(b), tier: b.tier, champion: b.is_champion === 1, at: b.created_at })),
    faNames: faNames.results.map((r) => ({ climbId: r.id, name: r.fa_name, wall: shown(r) })),
    faRights: faRights.results.map((r) => ({ climbId: r.id, grade: r.grade_label, wall: shown(r) })),
    history: history.results.map((h) => ({
      setId: h.set_id, wall: shown(h), tier: h.tier, xp: Number(h.xp), champion: h.champion === 1, recap: h.recap === 1, at: h.at,
    })),
    division: {
      floor: curFloor,
      maxFloor,
      rank: myRank,
      veksThisWeek,
      promotions,
      podiums: podiumCount,
      floorPlayers,
      totalPlayers,
    },
  };
  c.header('Cache-Control', 'private, no-store');
  return c.json(profile);
});
