// New-set cards: one per wall per gym-local set day at the viewer's home gym.
import { isGymSlug, pieceName, type NewSetCard } from '@vekt/shared';
import { localDay } from '../sessionGroups';
import type { FeedWindow } from './sessions';

export type HomeGym = { id: string; slug: string; timezone: string };

type Row = { wall_id: string; wall: string; started_at: number; label: string | null; grade: number | null };

export async function newSetCards(db: D1Database, gym: HomeGym, window: FeedWindow): Promise<NewSetCard[]> {
  const slug = gym.slug;
  if (!isGymSlug(slug)) return [];
  // One row per live climb of each set started in the window; sets with no climbs yet give no card.
  const { results } = await db
    .prepare(
      `SELECT w.id AS wall_id, w.name AS wall, s.started_at, c.grade_label AS label, c.grade_numeric AS grade
       FROM sets s JOIN walls w ON w.id = s.wall_id JOIN climbs c ON c.set_id = s.id
       WHERE w.gym_id = ? AND s.ended_at IS NULL AND s.started_at > ? AND s.started_at <= ? AND c.removed_at IS NULL`,
    )
    .bind(gym.id, window.since, window.now)
    .all<Row>();
  const day = localDay(gym.timezone);
  const groups = new Map<string, { wallId: string; wall: string; day: string; at: number; climbs: number; low: Row | null; high: Row | null }>();
  for (const r of results) {
    const d = day(r.started_at);
    const g = groups.get(`${r.wall_id}|${d}`) ?? { wallId: r.wall_id, wall: r.wall, day: d, at: 0, climbs: 0, low: null, high: null };
    g.at = Math.max(g.at, r.started_at);
    g.climbs += 1;
    if (r.grade !== null && r.label) {
      if (!g.low || r.grade < g.low.grade!) g.low = r;
      if (!g.high || r.grade > g.high.grade!) g.high = r;
    }
    groups.set(`${r.wall_id}|${d}`, g);
  }
  return [...groups.values()].map((g) => ({
    id: `set:${slug}:${g.wallId}:${g.day}`,
    type: 'newSet',
    at: g.at,
    gym: slug,
    wallIds: [g.wallId],
    wallName: pieceName(slug, g.wall),
    climbs: g.climbs,
    low: g.low?.label ?? null,
    high: g.high?.label ?? null,
  }));
}
