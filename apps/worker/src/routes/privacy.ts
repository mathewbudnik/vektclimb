// POST /api/me/privacy: private mode. With showName off, strangers see "A climber"; the player and their crew still see the name.
// With privateAccount on, only the player's crew and people who followed them before see their sessions, milestones, lists and
// climber page (others see the name only), and only crewmates can newly follow them. Turning it on keeps every follow (K10).
// POST /api/me/delete and /api/me/restore: a deleted account is hidden at once and purged after 30 days (purge.ts).
// POST /api/me/terms: agree to the current terms and privacy policy (the one-time agree screen).
import { Hono } from 'hono';
import { revokeApple } from '../apple';
import { deletedError, enabled, requirePlayer, requireUser } from '../auth';
import type { Env } from '../index';
import { forgetEverywhere } from '../names';
import { RESTORE_DAYS } from '../purge';
import { recordTerms } from './me';

export const privacyRoutes = new Hono<{ Bindings: Env }>();

privacyRoutes.post('/privacy', async (c) => {
  const u = await requirePlayer(c);
  const body = (await c.req.json().catch(() => null)) as { showName?: unknown; privateAccount?: unknown } | null;
  const has = (k: 'showName' | 'privateAccount') => typeof body === 'object' && body != null && k in body;
  if (!has('showName') && !has('privateAccount')) return c.json({ error: 'invalid', field: 'showName' }, 400);
  for (const k of ['showName', 'privateAccount'] as const) if (has(k) && typeof body![k] !== 'boolean') return c.json({ error: 'invalid', field: k }, 400);
  const db = c.env.DB;
  const updates = [];
  if (has('showName')) updates.push(db.prepare('UPDATE players SET show_name = ? WHERE id = ?').bind(body!.showName ? 1 : 0, u.id));
  if (has('privateAccount')) updates.push(db.prepare('UPDATE players SET private_account = ? WHERE id = ?').bind(body!.privateAccount ? 1 : 0, u.id));
  await db.batch(updates);
  if (has('showName')) await forgetEverywhere(c.env, [u.id]);
  return c.json({ ok: true });
});

// The one-time agree screen: a player who joined before the current terms agrees to them.
privacyRoutes.post('/terms', async (c) => {
  const u = await requirePlayer(c);
  const body = (await c.req.json().catch(() => null)) as { accept?: unknown } | null;
  if (body?.accept !== true) return c.json({ error: 'invalid', field: 'accept' }, 400);
  await recordTerms(c.env.DB, u.id);
  return c.json({ ok: true });
});

privacyRoutes.post('/delete', async (c) => {
  const u = await requireUser(c);
  if (u.deletedAt != null) deletedError(c);
  const db = c.env.DB;
  // No climber profile at all (signed in, stopped before the name and birth year, or staff who never climbed): nothing
  // to keep for 30 days, so the account goes now. Apple's tokens are revoked first, while the account row still holds them.
  // A players row, finished or not, takes the 30-day path below, so the purge clears whatever it owns.
  const hasPlayer = await db.prepare('SELECT 1 AS x FROM players WHERE id = ?').bind(u.id).first();
  if (!hasPlayer) {
    await revokeAppleTokens(c.env, u.id);
    await db.batch([
      db.prepare('DELETE FROM setter_push_subs WHERE user_id = ?').bind(u.id),
      db.prepare('DELETE FROM setter_push_prefs WHERE user_id = ?').bind(u.id),
      db.prepare('UPDATE setter_staff SET user_id = NULL WHERE user_id = ?').bind(u.id),
      db.prepare('DELETE FROM account WHERE user_id = ?').bind(u.id),
      db.prepare('DELETE FROM session WHERE user_id = ?').bind(u.id),
      db.prepare('DELETE FROM user WHERE id = ?').bind(u.id),
    ]);
    return c.json({ ok: true });
  }
  // Signing out everywhere: every session row goes, so this browser's cookie stops working too.
  await db.batch([
    db.prepare('UPDATE players SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').bind(Date.now(), u.id),
    db.prepare('DELETE FROM session WHERE user_id = ?').bind(u.id),
    db.prepare('DELETE FROM setter_push_subs WHERE user_id = ?').bind(u.id), // setter notices stop at once, not after the purge
  ]);
  await forgetEverywhere(c.env, [u.id]);
  await revokeAppleTokens(c.env, u.id);
  return c.json({ ok: true });
});

/** Sign in with Apple asks apps to revoke the user's tokens at deletion. Best effort: a failure is logged, never blocks. */
async function revokeAppleTokens(env: Env, userId: string) {
  if (!enabled(env).apple) return;
  try {
    const row = await env.DB.prepare(
      `SELECT id, refresh_token FROM account WHERE user_id = ? AND provider_id = 'apple' AND refresh_token IS NOT NULL`,
    )
      .bind(userId)
      .first<{ id: string; refresh_token: string }>();
    if (!row) return;
    try {
      await revokeApple(env, row.refresh_token);
    } catch (err) {
      console.error('apple token revoke failed', err);
    }
    await env.DB.prepare('UPDATE account SET refresh_token = NULL, updated_at = ? WHERE id = ?').bind(Date.now(), row.id).run();
  } catch (err) {
    console.error('apple token cleanup failed', err); // the deletion itself is already done
  }
}

privacyRoutes.post('/restore', async (c) => {
  const u = await requireUser(c);
  if (u.deletedAt == null) return c.json({ ok: true }); // nothing to restore
  // The push baseline is cleared too, so the next sweep baselines afresh instead of pushing items from while deleted.
  const restored = await c.env.DB.prepare('UPDATE players SET deleted_at = NULL, push_baseline_at = NULL WHERE id = ? AND deleted_at > ?')
    .bind(u.id, Date.now() - RESTORE_DAYS * 86_400_000)
    .run();
  if (restored.meta.changes === 0) return c.json({ error: 'gone' }, 410);
  await forgetEverywhere(c.env, [u.id]);
  return c.json({ ok: true });
});
