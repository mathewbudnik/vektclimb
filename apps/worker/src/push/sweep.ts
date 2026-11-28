// The cron's push step (spec C2 push notifications): each player's new inbox items become at most one push
// per kind. Ids are recorded before anything is sent, so a sweep that fails halfway never sends twice.
import { DEFAULT_GYM, GYMS } from '@vekt/shared';
import type { Env } from '../index';
import { allUnitNames, inboxItems, type SourcedItem } from '../inbox/items';
import { composePushes, isQuiet } from './compose';
import { sendPush, type PushSub } from './webpush';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LOOKBACK_MS = 2 * DAY;
const SENT_KEEP_MS = 14 * DAY;
/** Longer than any throttle window (60 minutes, one local day). */
const THROTTLE_KEEP_MS = 2 * DAY;
const WALL_THROTTLE_MS = 60 * MINUTE;
/** Comfortably more than one player's items in the lookback, so none is cut. */
const ITEM_LIMIT = 200;
const FALLBACK_TIME_ZONE = 'America/Chicago';
const GYM_NAMES = new Map<string, string>(GYMS.map((g) => [g.slug, g.name]));

type PlayerRow = {
  id: string;
  home_gym_id: string | null;
  timezone: string | null;
  push_wall_taken: number;
  push_new_set: number;
  push_league: number;
  push_crew_send: number;
  push_quiet: number;
  push_baseline_at: number | null;
};

/** `sent` counts pushes that reached at least one of the player's devices. */
export async function pushSweep(env: Env, now: number): Promise<{ players: number; sent: number }> {
  const { results: players } = await env.DB
    .prepare(
      `SELECT p.id, p.home_gym_id, g.timezone, p.push_wall_taken, p.push_new_set, p.push_league, p.push_crew_send,
              p.push_quiet, p.push_baseline_at
       FROM players p LEFT JOIN gyms g ON g.slug = p.home_gym_id
       WHERE p.deleted_at IS NULL AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = p.id)
       ORDER BY p.id`,
    )
    .all<PlayerRow>();
  // Every player's titles read from the same names, so they're loaded once for the whole sweep.
  const units = players.length > 0 ? await allUnitNames(env.DB) : new Map<string, string>();
  let sent = 0;
  for (const player of players) {
    try {
      sent += await sweepPlayer(env, player, now, units);
    } catch (err) {
      console.error(`push sweep failed for player ${player.id}`, err); // its items are recorded; they won't resend
    }
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM push_sent WHERE at < ?').bind(now - SENT_KEEP_MS),
    env.DB.prepare('DELETE FROM push_throttle WHERE at < ?').bind(now - THROTTLE_KEEP_MS),
  ]);
  return { players: players.length, sent };
}

/** League ids repeat across gyms, so every sent id carries its gym. */
const sentKey = (item: SourcedItem) => `${item.gymSlug}|${item.id}`;

const localDay = (now: number, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Items come newest first, so the first take of each wall is its newest; older takes of it are dropped. */
const newestPerWall = (items: SourcedItem[]): SourcedItem[] => {
  const seen = new Set<string | null>();
  return items.filter((i) => {
    if (i.kind !== 'wall_taken') return true;
    if (seen.has(i.wallId)) return false;
    seen.add(i.wallId);
    return true;
  });
};

async function sweepPlayer(env: Env, player: PlayerRow, now: number, units: Map<string, string>): Promise<number> {
  const db = env.DB;
  const items = await inboxItems(db, player.id, {
    since: now - LOOKBACK_MS,
    now,
    selectedGym: player.home_gym_id ?? DEFAULT_GYM,
    leagueGyms: 'all',
    limit: ITEM_LIMIT,
    unitNames: units,
  });
  const record = (list: SourcedItem[]) =>
    list.map((i) => db.prepare('INSERT OR IGNORE INTO push_sent (user_id, item_id, at) VALUES (?, ?, ?)').bind(player.id, sentKey(i), now));

  if (player.push_baseline_at == null) {
    await db.batch([...record(items), db.prepare('UPDATE players SET push_baseline_at = ? WHERE id = ?').bind(now, player.id)]);
    return 0;
  }

  const { results: sentRows } = await db.prepare('SELECT item_id FROM push_sent WHERE user_id = ?').bind(player.id).all<{ item_id: string }>();
  const already = new Set(sentRows.map((r) => r.item_id));
  const timeZone = player.timezone ?? FALLBACK_TIME_ZONE;
  const quiet = player.push_quiet === 1 && isQuiet(now, timeZone);
  // Weeks close at Monday 00:00, always inside quiet hours, so a league result waits (unrecorded) for 08:00
  // instead of being skipped. Every other kind that comes due in quiet hours is skipped (spec).
  const fresh = items.filter((i) => !already.has(sentKey(i)) && !(quiet && i.kind === 'league_week'));
  if (fresh.length === 0) return 0;
  await db.batch(record(fresh));

  const { results: throttleRows } = await db.prepare('SELECT key, at FROM push_throttle WHERE user_id = ?').bind(player.id).all<{ key: string; at: number }>();
  const lastPushed = new Map(throttleRows.map((r) => [r.key, r.at]));
  const throttleKey = (i: SourcedItem) => (i.kind === 'wall_taken' ? `wall:${i.wallId}` : `set:${i.gymSlug}:${localDay(now, timeZone)}`);
  const wanted = fresh.filter((i) => {
    switch (i.kind) {
      case 'wall_taken':
        return player.push_wall_taken === 1 && i.hasTaker && (lastPushed.get(throttleKey(i)) ?? -Infinity) <= now - WALL_THROTTLE_MS;
      case 'new_set':
        return player.push_new_set === 1 && i.gymSlug === player.home_gym_id && !lastPushed.has(throttleKey(i));
      case 'league_week':
        return player.push_league === 1;
      case 'crew_send':
        return player.push_crew_send === 1;
      // Bounty payouts ride the league switch (both land at the week's close); "bounties are up" rides new sets.
      case 'bounty_paid':
        return player.push_league === 1;
      case 'bounties_up':
        return player.push_new_set === 1 && i.gymSlug === player.home_gym_id;
    }
  });
  if (wanted.length === 0 || quiet) return 0;

  let devices = (
    await db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?').bind(player.id).all<PushSub>()
  ).results;
  let delivered = 0;
  for (const push of composePushes(newestPerWall(wanted), { gymNames: GYM_NAMES })) {
    const outcomes = await Promise.all(devices.map((d) => sendPush(env, d, push.payload, now)));
    const gone = devices.filter((_, n) => outcomes[n] === 'gone');
    devices = devices.filter((_, n) => outcomes[n] !== 'gone');
    for (const d of gone) await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(d.endpoint).run();
    if (!outcomes.includes('ok')) continue;
    delivered++;
    const keys = new Set(wanted.filter((i) => push.ids.includes(i.id) && (i.kind === 'wall_taken' || i.kind === 'new_set')).map(throttleKey));
    for (const key of keys) {
      await db
        .prepare('INSERT INTO push_throttle (user_id, key, at) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET at = excluded.at')
        .bind(player.id, key, now)
        .run();
    }
  }
  return delivered;
}
