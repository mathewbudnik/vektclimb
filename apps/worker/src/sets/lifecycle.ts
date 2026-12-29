// NEW SET: the end of a set banks what players held (spec §5.7). The start and the fresh-set bar are in fresh.ts;
// Task 17's Plastic sync calls these three functions.
import {
  bankWall,
  scoreLayers,
  type Ascent,
  type BankEvent,
  type Climb,
  type Tier,
  type Wall,
} from '@vekt/engine';
import { isGymSlug, pieceName } from '@vekt/shared';
import { tagList } from '../db/snapshot';
import type { Env } from '../index';
import { ownNames } from '../names';
import { renderRecapCard } from '../recap/card';
import { loadWall, notifyRoom } from './fresh';

export { applyFreshProgress, startNewSet, type NewClimb } from './fresh';

const TIER_ORDER: Tier[] = ['BASE', 'CORE', 'PRIME', 'APEX'];

type SetRow = { id: string; started_at: number; turf_started_at: number | null };

/**
 * End the wall's live set and bank it: set archived, one bank_events + xp_ledger row per share, a banner
 * per (player, tier), all in one D1 batch. The wall then has no live set, which the map reads as STRIPPED.
 * Recap cards are written to BLOBS after the batch (best effort: a missing card is a 404, not a failure).
 * Of several requests ending one set together, one banks it and the rest do nothing. With `setId`, only that set is ended.
 */
export async function endSetAndBank(env: Env, wallId: string, at: number, setId: string | null = null): Promise<BankEvent[]> {
  const db = env.DB;
  const set = await db
    .prepare("SELECT id, started_at, turf_started_at FROM sets WHERE wall_id = ?1 AND (?2 IS NULL OR id = ?2) AND status != 'archived' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1")
    .bind(wallId, setId)
    .first<SetRow>();
  if (!set) return [];
  const x = await loadWall(db, wallId);

  const [w, c, a] = await Promise.all([
    db.prepare('SELECT id, region_id FROM walls WHERE gym_id = ?').bind(x.gymId).all<{ id: string; region_id: string | null }>(),
    db
      .prepare('SELECT id, set_id, grade_numeric, spatial_index, hold_color, style_tags_json FROM climbs WHERE set_id = ? AND grade_numeric IS NOT NULL')
      .bind(set.id)
      .all<{ id: string; set_id: string; grade_numeric: number; spatial_index: number; hold_color: string; style_tags_json: string }>(),
    db
      .prepare(
        `SELECT id, user_id, climb_id, wall_id, set_id, tier_at_send, level_at_send, tries_before, is_flash, is_repeat, effective_at FROM ascents
         WHERE set_id = ? AND counts_for_territory = 1 AND (hold_until IS NULL OR hold_until <= ?)`,
      )
      .bind(set.id, at)
      .all<{ id: string; user_id: string; climb_id: string; wall_id: string; set_id: string; tier_at_send: Tier; level_at_send: number | null; tries_before: number | null; is_flash: number; is_repeat: number; effective_at: number }>(),
  ]);
  const walls: Wall[] = w.results.map((r) => ({ id: r.id, regionId: r.region_id }));
  const climbs: Climb[] = c.results.map((r) => ({
    id: r.id,
    wallId,
    setId: set.id,
    grade: r.grade_numeric,
    spatialIndex: r.spatial_index,
    holdColor: r.hold_color,
    styleTags: tagList(JSON.parse(r.style_tags_json)),
  }));
  const ascents: Ascent[] = a.results.map((r) => ({
    id: r.id,
    userId: r.user_id,
    climbId: r.climb_id,
    wallId: r.wall_id,
    setId: r.set_id,
    tierAtSend: r.tier_at_send,
    levelAtSend: r.level_at_send,
    triesBefore: r.tries_before,
    isFlash: r.is_flash === 1,
    isRepeat: r.is_repeat === 1,
    effectiveAt: r.effective_at,
    countsForTerritory: true,
  }));
  // A set stripped while still fresh never flipped: its sends count from the set date.
  const turfStartAt = { [set.id]: set.turf_started_at ?? set.started_at };

  const events = bankWall({ wallId, setId: set.id, endedAt: at, ascents, climbs, walls, cfg: x.cfg, turfStartAt, setStartedAt: set.started_at });

  const ids = events.map(() => crypto.randomUUID());
  const champTiers = new Set(events.filter((e) => e.share === 'champ30').map((e) => `${e.userId}:${e.tier}`));
  const banners = [...new Set(events.map((e) => `${e.userId}:${e.tier}`))];

  // Every insert holds only while the set is still up, and the set is archived last, so a set ended since the read isn't banked again.
  const stillUp = "WHERE EXISTS (SELECT 1 FROM sets WHERE id = ? AND status != 'archived')";
  const statements: D1PreparedStatement[] = [];
  const insertBank = db.prepare(`INSERT INTO bank_events (id, set_id, tier, user_id, xp, share, created_at) SELECT ?, ?, ?, ?, ?, ?, ? ${stillUp}`);
  const insertXp = db.prepare(`INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) SELECT ?, ?, ?, ?, 'bank', ?, ? ${stillUp}`);
  events.forEach((e, i) => {
    statements.push(insertBank.bind(ids[i], e.setId, e.tier, e.userId, e.xp, e.share, at, set.id));
    statements.push(insertXp.bind(crypto.randomUUID(), e.userId, x.gymId, e.xp, ids[i], at, set.id));
  });
  const insertBanner = db.prepare(`INSERT INTO banners (id, user_id, set_id, tier, is_champion, created_at) SELECT ?, ?, ?, ?, ?, ? ${stillUp}`);
  for (const key of banners) {
    const [userId, tier] = key.split(':') as [string, Tier];
    statements.push(insertBanner.bind(crypto.randomUUID(), userId, set.id, tier, champTiers.has(key) ? 1 : 0, at, set.id));
  }
  statements.push(db.prepare("UPDATE sets SET status = 'archived', ended_at = ? WHERE id = ? AND status != 'archived'").bind(at, set.id));
  const done = await db.batch(statements);
  if (done[done.length - 1]!.meta.changes === 0) return [];

  await writeRecaps(env, { wallId, setId: set.id, at, startedAt: set.started_at, events, climbs, ascents, walls, turfStartAt, cfg: x.cfg });
  await notifyRoom(env, x.slug, { type: 'reset', wallId, setId: set.id, at });
  return events;
}

type RecapInput = {
  wallId: string;
  setId: string;
  at: number;
  startedAt: number;
  events: BankEvent[];
  climbs: Climb[];
  ascents: Ascent[];
  walls: Wall[];
  turfStartAt: Record<string, number>;
  cfg: Awaited<ReturnType<typeof loadWall>>['cfg'];
};

/** One card per player who banked: their top tier, XP total, and their share of the wall's layer when the set ended. */
async function writeRecaps(env: Env, r: RecapInput): Promise<void> {
  if (r.events.length === 0) return;
  try {
    const wall = await env.DB.prepare('SELECT name, gym_id FROM walls WHERE id = ?').bind(r.wallId).first<{ name: string; gym_id: string }>();
    const userIds = [...new Set(r.events.map((e) => e.userId))];
    const names = await ownNames(env.DB, userIds); // each card is its player's own: real name, even while held or private
    const scored = scoreLayers({ ascents: r.ascents, climbs: r.climbs, walls: r.walls, cfg: r.cfg, now: r.at, turfStartAt: r.turfStartAt });

    for (const userId of userIds) {
      const mine = r.events.filter((e) => e.userId === userId);
      const tier = mine.reduce((t, e) => (TIER_ORDER.indexOf(e.tier) > TIER_ORDER.indexOf(t) ? e.tier : t), mine[0]!.tier);
      const standings = scored.get(r.wallId)?.standings ?? [];
      const total = standings.reduce((s, p) => s + p.live, 0);
      const live = standings.find((p) => p.userId === userId)?.live ?? 0;
      const svg = renderRecapCard({
        user: names.get(userId) ?? '',
        wall: wall ? (isGymSlug(wall.gym_id) ? pieceName(wall.gym_id, wall.name) : wall.name) : '',
        tier,
        heldPct: total > 0 ? live / total : 0,
        xp: mine.reduce((s, e) => s + e.xp, 0),
        champion: mine.some((e) => e.share === 'champ30'),
        setStart: r.startedAt,
        setEnd: r.at,
      });
      await env.BLOBS.put(`recap/${r.setId}/${userId}.svg`, svg);
    }
  } catch (e) {
    console.error('recap cards failed', e);
  }
}
