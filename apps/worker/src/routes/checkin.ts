// POST /api/checkin: "I'm at the gym". Records the day's visit when the phone is at the gym and the gym is open.
// GET /api/checkin?gym=<slug>: today's state for the signed-in player, with no position.
// The position is looked at and dropped: a visit row holds no coordinates.
import { DEFAULT_CONFIG, isGeoVerified, type GymConfig } from '@vekt/engine';
import { CheckInRequestSchema, GymSlugSchema, type CheckInResponse } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { hasVisit, isOpenAt, localDay, recordVisit, type OpenHours } from '../visits';

type GymRow = { id: string; lat: number; lng: number; timezone: string; open_hours_json: string; config_json: string };

const findGym = (db: D1Database, slug: string) =>
  db.prepare('SELECT id, lat, lng, timezone, open_hours_json, config_json FROM gyms WHERE slug = ?').bind(slug).first<GymRow>();

export const checkinRoutes = new Hono<{ Bindings: Env }>();

checkinRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = CheckInRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const { gym: slug, geo } = parsed.data;

  const gym = await findGym(c.env.DB, slug);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'no-store');

  const now = Date.now();
  const day = localDay(now, gym.timezone);
  const hours = JSON.parse(gym.open_hours_json) as OpenHours;
  const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(gym.config_json) as Partial<GymConfig>) };
  const here = isOpenAt(now, gym.timezone, hours) && isGeoVerified(geo, gym, cfg);
  // Today's visit stands whatever the hour or the position: the log route counts it all day.
  if (await hasVisit(c.env.DB, player.id, gym.id, day)) {
    if (here) await recordVisit(c.env.DB, player.id, gym, hours, now);
    return c.json<CheckInResponse>({ state: 'checked_in', day });
  }
  // Closed is answered before the position is looked at.
  if (!isOpenAt(now, gym.timezone, hours)) return c.json<CheckInResponse>({ state: 'closed', day });
  if (!here) return c.json<CheckInResponse>({ state: 'not_at_gym', day });

  await recordVisit(c.env.DB, player.id, gym, hours, now);
  return c.json<CheckInResponse>({ state: 'checked_in', day });
});

checkinRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const slug = GymSlugSchema.safeParse(c.req.query('gym'));
  if (!slug.success) return c.json({ error: 'invalid', field: 'gym' }, 400);

  const gym = await findGym(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'no-store');

  const day = localDay(Date.now(), gym.timezone);
  const here = await hasVisit(c.env.DB, player.id, gym.id, day);
  return c.json<CheckInResponse>({ state: here ? 'checked_in' : 'not_at_gym', day });
});
