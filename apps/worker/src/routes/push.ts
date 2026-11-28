// /api/push (spec C2 push notifications): the VAPID public key, a browser's subscription, and the push switches.
import type { PushPrefs } from '@vekt/shared';
import { Hono } from 'hono';
import * as z from 'zod';
import { requirePlayer } from '../auth';
import type { Env } from '../index';

/** Only the browsers' own push services: FCM (Chrome, Edge on Android), Mozilla, Apple and Windows. */
const PUSH_HOST_SUFFIXES = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];
const isPushService = (s: string) => {
  const url = URL.parse(s);
  if (url?.protocol !== 'https:') return false;
  return url.hostname === 'fcm.googleapis.com' || PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
};
const Endpoint = z.string().max(2048).refine(isPushService);
/** Devices kept per player; a new one past this evicts the oldest. */
const MAX_DEVICES = 10;
const Key = z.string().min(1).max(256);
const SubscribeSchema = z.object({ endpoint: Endpoint, keys: z.object({ p256dh: Key, auth: Key }) });
const UnsubscribeSchema = z.object({ endpoint: Endpoint });
const PrefsSchema = z.object({
  wallTaken: z.boolean().optional(),
  newSet: z.boolean().optional(),
  league: z.boolean().optional(),
  crewSend: z.boolean().optional(),
  quiet: z.boolean().optional(),
});

const COLUMN: Record<keyof PushPrefs, string> = {
  wallTaken: 'push_wall_taken',
  newSet: 'push_new_set',
  league: 'push_league',
  crewSend: 'push_crew_send',
  quiet: 'push_quiet',
};

type PrefRow = { push_wall_taken: number; push_new_set: number; push_league: number; push_crew_send: number; push_quiet: number };

/** The player's five switches as stored. */
export async function pushPrefsOf(db: D1Database, userId: string): Promise<PushPrefs | null> {
  const row = await db
    .prepare('SELECT push_wall_taken, push_new_set, push_league, push_crew_send, push_quiet FROM players WHERE id = ?')
    .bind(userId)
    .first<PrefRow>();
  if (!row) return null;
  return {
    wallTaken: row.push_wall_taken === 1,
    newSet: row.push_new_set === 1,
    league: row.push_league === 1,
    crewSend: row.push_crew_send === 1,
    quiet: row.push_quiet === 1,
  };
}

export const pushRoutes = new Hono<{ Bindings: Env }>();

// Public: the browser needs it before it can subscribe. Null until the server has keys.
pushRoutes.get('/key', (c) => c.json({ publicKey: c.env.VAPID_PUBLIC_KEY ?? null }));

pushRoutes.post('/subscribe', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const parsed = SubscribeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid' }, 400);
  const { endpoint, keys } = parsed.data;
  const db = c.env.DB;
  const had = await db
    .prepare('SELECT COUNT(*) AS n, SUM(endpoint = ?) AS known FROM push_subscriptions WHERE user_id = ?')
    .bind(endpoint, player.id)
    .first<{ n: number; known: number | null }>();
  const devices = Number(had?.n ?? 0);
  // A browser belongs to whoever subscribed it last: signing in as someone else moves it.
  const upsert = db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    )
    .bind(crypto.randomUUID(), player.id, endpoint, keys.p256dh, keys.auth, Date.now());
  // Back from no devices: baseline again on the next sweep, so items from while push was off are never sent.
  const rebaseline = db.prepare('UPDATE players SET push_baseline_at = NULL WHERE id = ?').bind(player.id);
  // A new device past the cap makes room by dropping the player's oldest ones.
  const evict = db
    .prepare(
      `DELETE FROM push_subscriptions WHERE user_id = ?1 AND id NOT IN
         (SELECT id FROM push_subscriptions WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ?2)`,
    )
    .bind(player.id, MAX_DEVICES - 1);
  const isNew = Number(had?.known ?? 0) === 0;
  if (devices === 0) await db.batch([upsert, rebaseline]);
  else if (isNew && devices >= MAX_DEVICES) await db.batch([evict, upsert]);
  else await db.batch([upsert]);
  return c.json({ ok: true });
});

pushRoutes.post('/unsubscribe', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const parsed = UnsubscribeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid' }, 400);
  await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').bind(player.id, parsed.data.endpoint).run();
  return c.json({ ok: true });
});

pushRoutes.post('/prefs', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const parsed = PrefsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path[0] ?? 'body') }, 400);
  const changes = (Object.keys(COLUMN) as (keyof PushPrefs)[]).flatMap((k) => {
    const v = parsed.data[k];
    return v === undefined ? [] : [[COLUMN[k], v ? 1 : 0] as const];
  });
  const db = c.env.DB;
  if (changes.length > 0) {
    await db
      .prepare(`UPDATE players SET ${changes.map(([col]) => `${col} = ?`).join(', ')} WHERE id = ?`)
      .bind(...changes.map(([, v]) => v), player.id)
      .run();
  }
  return c.json((await pushPrefsOf(db, player.id))!);
});
