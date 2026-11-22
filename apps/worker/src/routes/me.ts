// The signed-in player: GET /api/me and POST /api/me/profile (spec §4.4 onboarding, §9).
import type { Me } from '@vekt/shared';
import { Hono } from 'hono';
import * as z from 'zod';
import { DisplayName, requireUser } from '../auth';
import type { Env } from '../index';

const GYM_SLUG = 'sst'; // pilot: one gym

export const meRoutes = new Hono<{ Bindings: Env }>();

meRoutes.get('/', async (c) => {
  const u = await requireUser(c);
  const db = c.env.DB;
  const [player, tier, kaya, crew] = await Promise.all([
    db.prepare('SELECT birth_year FROM players WHERE id = ?').bind(u.id).first<{ birth_year: number | null }>(),
    db
      .prepare(
        'SELECT t.tier, t.provisional FROM player_tiers t JOIN gyms g ON g.id = t.gym_id WHERE t.user_id = ? AND g.slug = ?',
      )
      .bind(u.id, GYM_SLUG)
      .first<{ tier: Me['tier']['tier']; provisional: number }>(),
    db
      .prepare("SELECT kaya_username FROM kaya_links WHERE user_id = ? AND status = 'linked'")
      .bind(u.id)
      .first<{ kaya_username: string }>(),
    db.prepare('SELECT crew_id FROM crew_members WHERE user_id = ?').bind(u.id).first<{ crew_id: string }>(),
  ]);
  const me: Me = {
    id: u.id,
    displayName: u.displayName,
    birthYear: player?.birth_year ?? null,
    tier: tier ? { tier: tier.tier, provisional: tier.provisional === 1 } : { tier: 'BASE', provisional: true },
    kaya: kaya ? { linked: true, username: kaya.kaya_username } : { linked: false },
    crewId: crew?.crew_id ?? null,
  };
  c.header('Cache-Control', 'no-store');
  return c.json(me);
});

const MIN_AGE = 13;

const Profile = z.object({
  displayName: DisplayName,
  birthYear: z
    .number()
    .int()
    .min(1900)
    .refine((y) => y <= new Date().getUTCFullYear()),
});

meRoutes.post('/profile', async (c) => {
  const u = await requireUser(c);
  const parsed = Profile.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? 'body');
    return c.json({ error: 'invalid', field }, 400);
  }
  const { displayName, birthYear } = parsed.data;
  // Age gate: anyone turning under 13 this year is refused. Only the year is stored.
  if (new Date().getUTCFullYear() - birthYear < MIN_AGE) return c.json({ error: 'too_young', field: 'birthYear' }, 400);
  await c.env.DB.prepare(
    `INSERT INTO players (id, display_name, birth_year) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET display_name = excluded.display_name, birth_year = excluded.birth_year`,
  )
    .bind(u.id, displayName, birthYear)
    .run();
  return c.json({ ok: true });
});
