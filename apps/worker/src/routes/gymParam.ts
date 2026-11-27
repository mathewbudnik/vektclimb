// The gym a request is about: ?gym=<slug>, defaulting to the pilot gym.
import { DEFAULT_GYM, isGymSlug } from '@vekt/shared';
import type { Context } from 'hono';
import type { Env } from '../index';

export type GymRow = { id: string; slug: string; timezone: string; config_json: string };

/** The seeded gym named by `?gym=`, or a 404 response when the slug is unknown or the gym isn't seeded. */
export async function gymFromQuery(c: Context<{ Bindings: Env }>): Promise<GymRow | Response> {
  const slug = c.req.query('gym') ?? DEFAULT_GYM;
  const gym = isGymSlug(slug)
    ? await c.env.DB.prepare('SELECT id, slug, timezone, config_json FROM gyms WHERE slug = ?').bind(slug).first<GymRow>()
    : null;
  return gym ?? c.json({ error: 'gym_not_found' }, 404);
}
