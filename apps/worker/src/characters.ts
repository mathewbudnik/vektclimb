// Game characters (owner, 2026-12-02): computer-run rivals that hold a few wall pieces at modest scores, so a
// solo climber can take a wall and lose one. Always labelled (names.ts), never paid, never ranked, and off
// unless the gym's config says `characters`. Their sends live in `character_sends`, never in `ascents`.
// `decideSends` is the whole rulebook and is pure; `runCharacters` is the D1 and room wrapper the cron calls.
import { DEFAULT_CONFIG, tierForGrade, type GymConfig, type Tier } from '@vekt/engine';
import { GAME_CHARACTERS, isCharacterId, namedWall, TIERS, type GameCharacter, type GymSlug, type LayerStateDTO } from '@vekt/shared';
import { gameOn } from './game';
import type { Env } from './index';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** A character makes at most one send in this long. */
export const SEND_EVERY_MS = 20 * HOUR_MS;
/** A tier's characters sit out when this many real players sent at the tier within ACTIVE_DAYS. */
export const STEP_ASIDE_AT = 8;
export const ACTIVE_DAYS = 14;
/** Caps the walls held by all characters together, gym-wide (not per character). */
export const MAX_PIECES = 4;
export const MAX_SENDS_PER_PIECE = 2;
/** A real holder who has not sent on a piece for this long has left it: a character may take it. Captures no longer fade (owner, 2026-12-02). */
export const LEFT_ALONE_MS = 7 * DAY_MS;

export type CharClimb = { id: string; wallId: string; setId: string; tier: Tier };
/** `live`: the send's set is still on the wall. Older sends only count toward the 20 hour pause. */
export type CharSend = { characterId: string; wallId: string; setId: string; climbId: string; tier: Tier; effectiveAt: number; live: boolean };
/** `named`: the wall's name as climbers say it (wallNames.ts), null when the gym has no name for it. */
export type CharWall = { id: string; named: string | null };
export type CharPick = { characterId: string; climb: CharClimb };

/**
 * What each character sends this run. Home pieces first, then the rest; on each, an open piece before one a
 * real player holds but has left alone for a week, and only when one more send would put the character strictly
 * ahead (ties go to whoever got there first, so never a tie). With two sends at most, a piece held with 200
 * points or more is safe from characters. Never a piece another character holds. Characters earlier in the roster
 * choose first, and what they take is gone for the later ones.
 */
export function decideSends(args: {
  roster: GameCharacter[];
  layers: LayerStateDTO[];
  /** In the gym's own order: the fallback order when a piece has no named wall. */
  walls: CharWall[];
  climbs: CharClimb[];
  sends: CharSend[];
  now: number;
  /** Real players with a counting send in the last ACTIVE_DAYS, per tier. */
  active: Partial<Record<Tier, number>>;
  /** Points of one at-tier send (cfg.points.atTier). */
  sendPoints: number;
  /** Per layer key (the wall id), when its real holder last sent there. A missing key counts as just now. */
  holderSentAt: Record<string, number>;
}): CharPick[] {
  const { roster, walls, climbs, now, active, sendPoints } = args;
  const sends = [...args.sends];
  const layers = new Map(args.layers.map((l) => [l.key, { holder: l.holder?.userId ?? null, live: l.holder ? (l.standings[0]?.live ?? 0) : 0 }]));
  const leftAlone = (key: string) => now - (args.holderSentAt[key] ?? now) >= LEFT_ALONE_MS;
  const picks: CharPick[] = [];

  for (const ch of roster) {
    if ((active[ch.tier] ?? 0) >= STEP_ASIDE_AT) continue;
    const mine = sends.filter((s) => s.characterId === ch.id);
    if (mine.some((s) => now - s.effectiveAt < SEND_EVERY_MS)) continue;

    const sent = new Set(mine.map((s) => `${s.climbId}|${s.setId}`));
    const onPiece = (wallId: string) => mine.filter((s) => s.live && s.wallId === wallId && s.tier === ch.tier).length;
    const climbFor = (wallId: string) => climbs.find((c) => c.wallId === wallId && c.tier === ch.tier && !sent.has(`${c.id}|${c.setId}`));
    const home = walls.filter((w) => w.named === ch.home);
    const rest = walls.filter((w) => w.named !== ch.home);

    const open = (w: CharWall) => {
      const l = layers.get(w.id);
      return !l?.holder && onPiece(w.id) < MAX_SENDS_PER_PIECE;
    };
    const left = (w: CharWall) => {
      const l = layers.get(w.id);
      return !!l?.holder && !isCharacterId(l.holder) && leftAlone(w.id) && onPiece(w.id) < MAX_SENDS_PER_PIECE && (onPiece(w.id) + 1) * sendPoints > l.live;
    };
    const charactersFull = [...layers.values()].filter((l) => l.holder !== null && isCharacterId(l.holder)).length >= MAX_PIECES;
    const target = charactersFull ? undefined : [home, rest].flatMap((group) => [group.find((w) => open(w) && climbFor(w.id)), group.find((w) => left(w) && climbFor(w.id))]).find(Boolean);
    if (!target) continue;

    const climb = climbFor(target.id)!;
    const n = onPiece(target.id);
    sends.push({ characterId: ch.id, wallId: target.id, setId: climb.setId, climbId: climb.id, tier: ch.tier, effectiveAt: now, live: true });
    layers.set(target.id, { holder: ch.id, live: (n + 1) * sendPoints });
    picks.push({ characterId: ch.id, climb });
  }
  return picks;
}

async function runGym(env: Env, gym: { id: string; slug: string }, roster: GameCharacter[], cfg: GymConfig, now: number): Promise<void> {
  const db = env.DB;
  // Never hidden or nameless: show_name on, a name, and no deleted_at. INSERT OR IGNORE leaves a row that exists as it is.
  await db.batch(
    roster.map((c) =>
      db
        .prepare('INSERT OR IGNORE INTO players (id, display_name, is_character, ink, show_name, created_at) VALUES (?, ?, 1, ?, 1, ?)')
        .bind(c.id, c.name, c.ink, now),
    ),
  );

  const live = "s.status = 'turf' AND s.ended_at IS NULL";
  const [walls, climbs, sends, activeRows, lastRows, state] = await Promise.all([
    db.prepare('SELECT id, name FROM walls WHERE gym_id = ? ORDER BY display_order, id').bind(gym.id).all<{ id: string; name: string }>(),
    db
      .prepare(
        `SELECT c.id, s.wall_id, c.set_id, c.grade_numeric FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ? AND ${live} AND c.removed_at IS NULL AND c.grade_numeric IS NOT NULL ORDER BY c.spatial_index, c.id`,
      )
      .bind(gym.id)
      .all<{ id: string; wall_id: string; set_id: string; grade_numeric: number }>(),
    db
      .prepare(
        `SELECT c.character_id, c.wall_id, c.set_id, c.climb_id, c.tier, c.effective_at, (s.status IN ('turf', 'fresh') AND s.ended_at IS NULL) AS live
         FROM character_sends c JOIN sets s ON s.id = c.set_id WHERE c.gym_id = ?`,
      )
      .bind(gym.id)
      .all<{ character_id: string; wall_id: string; set_id: string; climb_id: string; tier: Tier; effective_at: number; live: number }>(),
    db
      .prepare(
        `SELECT tier_at_send AS tier, COUNT(DISTINCT user_id) AS n FROM ascents
         WHERE gym_id = ? AND counts_for_territory = 1 AND effective_at >= ? AND (hold_until IS NULL OR hold_until <= ?)
         GROUP BY tier_at_send`,
      )
      .bind(gym.id, now - ACTIVE_DAYS * DAY_MS, now)
      .all<{ tier: Tier; n: number }>(),
    db
      .prepare(
        `SELECT a.wall_id, a.user_id, MAX(a.effective_at) AS at FROM ascents a JOIN sets s ON s.id = a.set_id
         WHERE a.gym_id = ? AND a.counts_for_territory = 1 AND a.is_repeat = 0 AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${live}
         GROUP BY a.wall_id, a.user_id`, // a re-send must not defend a piece (owner, 2026-12-02)
      )
      .bind(gym.id, now)
      .all<{ wall_id: string; user_id: string; at: number }>(),
    env.GYM_ROOM.get(env.GYM_ROOM.idFromName(gym.slug)).getState(gym.slug),
  ]);

  const picks = decideSends({
    roster,
    layers: state.layers,
    walls: walls.results.map((w) => ({ id: w.id, named: namedWall(gym.slug as GymSlug, w.name)?.name ?? null })),
    climbs: climbs.results.map((c) => ({ id: c.id, wallId: c.wall_id, setId: c.set_id, tier: tierForGrade(c.grade_numeric, cfg) })),
    sends: sends.results.map((s) => ({ characterId: s.character_id, wallId: s.wall_id, setId: s.set_id, climbId: s.climb_id, tier: s.tier, effectiveAt: s.effective_at, live: s.live === 1 })),
    now,
    active: Object.fromEntries(activeRows.results.map((r) => [r.tier, r.n])),
    sendPoints: cfg.points.atTier,
    holderSentAt: Object.fromEntries(
      state.layers.flatMap((l) => {
        const at = lastRows.results.find((r) => r.wall_id === l.key && r.user_id === l.holder?.userId)?.at;
        return at === undefined ? [] : [[l.key, at]];
      }),
    ),
  });
  if (picks.length === 0) return;
  const tierOf = new Map(roster.map((c) => [c.id, c.tier]));
  await db.batch(
    picks.map((p) =>
      db
        .prepare('INSERT OR IGNORE INTO character_sends (id, character_id, gym_id, wall_id, set_id, climb_id, tier, effective_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), p.characterId, gym.id, p.climb.wallId, p.climb.setId, p.climb.id, tierOf.get(p.characterId)!, now),
    ),
  );
  // The room re-reads D1, so the layers, the layer_events rows and the "took your wall" items all come from the usual code.
  await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(gym.slug)).rebuild(gym.slug);
}

/** Every gym with characters switched on and a roster. A gym that fails is logged and the rest still run. */
export async function runCharacters(env: Env, now: number): Promise<void> {
  const { results } = await env.DB.prepare('SELECT id, slug, config_json FROM gyms').all<{ id: string; slug: string; config_json: string }>();
  for (const g of results) {
    const roster = GAME_CHARACTERS[g.slug as GymSlug];
    const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(g.config_json) as Partial<GymConfig>) };
    if (!gameOn(env, g.slug) || !cfg.characters || !roster?.length) continue;
    try {
      await runGym(env, g, roster, cfg, now);
    } catch (err) {
      console.error(`game characters failed for gym ${g.id}`, err); // the next tick retries
    }
  }
}
