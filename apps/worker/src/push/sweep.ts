// The cron's push step (spec C2 push notifications): each player's new inbox items become at most one push
// per kind. Ids are claimed before anything is sent, so a sweep that fails halfway never sends twice.
import { DEFAULT_GYM, GYMS } from '@vekt/shared';
import type { Env } from '../index';
import { allUnitNames, inboxItems, type SourcedItem } from '../inbox/items';
import { apnsConfig, sendApns } from './apns';
import { composePushes, isQuiet, isSocial } from './compose';
import { PUT_BACK_SQL, canBeReady } from './newSetDue';
import { sendPush, type PushSub } from './webpush';

/** The sweep's own trigger, every 10 minutes off the main tick's minutes; must match wrangler.jsonc. */
export const PUSH_CRON = '2,12,22,32,42,52 * * * *';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const LOOKBACK_MS = 2 * DAY;
const SENT_KEEP_MS = 14 * DAY;
/** The inbox window (14 days, widened a day for new sets) plus a margin: a pruned record would move its item to the 18:00 fallback. */
const READY_KEEP_MS = 16 * DAY;
/** Longer than any throttle window (60 minutes, one local day). */
const THROTTLE_KEEP_MS = 2 * DAY;
/** At most one new-set push per player per hour, across gyms (push_throttle key `newset`). */
const NEW_SET_THROTTLE_MS = 60 * MINUTE;
/** A new-set item due longer ago than this is claimed, not pushed: no backlog after a deploy or a cron outage. */
const NEW_SET_FRESH_MS = 3 * 60 * MINUTE;
const NEW_SET_KEY = 'newset';
const WALL_THROTTLE_MS = 60 * MINUTE;
/** A take's nudge waits this long after the player's last wall push; the cron groups what came meanwhile. */
const NUDGE_QUIET_MS = 10 * MINUTE;
/** A social item older than this when a sweep first sees it is claimed, not pushed (no backlog after a deploy or a switch turned back on). */
const SOCIAL_FRESH_MS = 30 * MINUTE;
/** At most one social push per actor per recipient in this time (push_throttle key `from:<actorId>`). */
const SOCIAL_ACTOR_THROTTLE_MS = 60 * MINUTE;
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
  push_comment: number;
  push_reply: number;
  push_respect: number;
  push_follow: number;
  push_friend_grade: number;
  push_baseline_at: number | null;
  suspended_until: number | null;
  /** JSON array of the gym slugs the player follows. */
  followed: string;
};

/** Players with a device: a browser, or an iOS app once APNs is set up (without it, native tokens wait unswept). */
const playersSql = (env: Env) => `SELECT p.id, p.home_gym_id, g.timezone, p.push_wall_taken, p.push_new_set, p.push_league, p.push_crew_send,
         p.push_quiet, p.push_comment, p.push_reply, p.push_respect, p.push_follow, p.push_friend_grade, p.push_baseline_at,
         p.suspended_until, (SELECT json_group_array(gym_slug) FROM gym_follows WHERE user_id = p.id) AS followed
  FROM players p LEFT JOIN gyms g ON g.slug = p.home_gym_id
  WHERE p.deleted_at IS NULL AND (EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = p.id)${
    apnsConfig(env) ? ' OR EXISTS (SELECT 1 FROM native_push_tokens n WHERE n.player_id = p.id)' : ''
  })`;

/** `sent` counts pushes that reached at least one of the player's devices. */
export async function pushSweep(env: Env, now: number): Promise<{ players: number; sent: number }> {
  try {
    await markReady(env.DB, now);
  } catch (err) {
    console.error('push sweep: markReady failed', err); // wall takes and league pushes still go; new sets wait for the next tick
  }
  const { results: players } = await env.DB.prepare(`${playersSql(env)} ORDER BY p.id`).all<PlayerRow>();
  const sent = await sweepPlayers(env, players, now);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM push_sent WHERE at < ?').bind(now - SENT_KEEP_MS),
    env.DB.prepare('DELETE FROM push_throttle WHERE at < ?').bind(now - THROTTLE_KEEP_MS),
    env.DB.prepare('DELETE FROM new_set_ready WHERE ready_at < ?').bind(now - READY_KEEP_MS),
  ]);
  return { players: players.length, sent };
}

type ReadyRow = { id: string; started_at: number; set_date: number | null; tz: string; pending: number; put_back: number };

/**
 * K15: records the first tick that sees a live set complete (no held-back setter climb) and dated on its publish day.
 * The record is never rewritten, so a wall tagged or fixed later cannot move its push hour. INSERT OR IGNORE keeps
 * overlapping ticks harmless.
 */
async function markReady(db: D1Database, now: number): Promise<void> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.started_at, ss.set_date, g.timezone AS tz, ${PUT_BACK_SQL} AS put_back,
         (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = ss.id AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL AND sc.live_climb_id IS NULL) AS pending
       FROM sets s JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
       LEFT JOIN setter_sets ss ON ss.live_set_id = s.id AND ss.status = 'current'
       WHERE s.ended_at IS NULL AND s.status != 'archived' AND s.started_at > ?1 - 2 * 86400000
         AND NOT EXISTS (SELECT 1 FROM new_set_ready r WHERE r.set_id = s.id)
         AND EXISTS (SELECT 1 FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL)`,
    )
    .bind(now)
    .all<ReadyRow>();
  const done = results.filter((r) => canBeReady({ startedAt: r.started_at, setDate: r.set_date, pending: r.pending, timeZone: r.tz, putBack: r.put_back === 1 }));
  if (done.length === 0) return;
  await db.batch(done.map((r) => db.prepare('INSERT OR IGNORE INTO new_set_ready (set_id, ready_at) VALUES (?, ?)').bind(r.id, now)));
}

/**
 * A take's nudge: just these players' wall takes, right away. Other kinds stay for the cron, and so does a
 * player who had a wall push in the last 10 minutes, so a run of takes is one push, then one grouped push.
 * No pruning.
 */
export async function pushSweepFor(env: Env, userIds: string[], now: number): Promise<number> {
  if (userIds.length === 0) return 0;
  const { results: players } = await env.DB
    .prepare(`${playersSql(env)} AND p.id IN (${userIds.map(() => '?').join(', ')}) ORDER BY p.id`)
    .bind(...userIds)
    .all<PlayerRow>();
  return sweepPlayers(env, players, now, true);
}

async function sweepPlayers(env: Env, players: PlayerRow[], now: number, nudge = false): Promise<number> {
  // Every player's titles read from the same names, so they're loaded once for the whole sweep.
  const units = players.length > 0 ? await allUnitNames(env.DB) : new Map<string, string>();
  let sent = 0;
  for (const player of players) {
    try {
      sent += await sweepPlayer(env, player, now, units, nudge);
    } catch (err) {
      console.error(`push sweep failed for player ${player.id}`, err); // its items are claimed; they won't resend
    }
  }
  return sent;
}

/** League ids repeat across gyms, so every sent id carries its gym. A social id has none: a follow has no gym, and a home gym can change. */
const sentKey = (item: SourcedItem) => (isSocial(item.kind) ? `social|${item.id}` : `${item.gymSlug}|${item.id}`);

/** Items come newest first: of each actor's, only the newest. */
const newestPerActor = (items: SourcedItem[]): SourcedItem[] => {
  const seen = new Set<string | undefined>();
  return items.filter((i) => {
    if (!isSocial(i.kind)) return true;
    if (seen.has(i.actorId)) return false;
    seen.add(i.actorId);
    return true;
  });
};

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

async function sweepPlayer(env: Env, player: PlayerRow, now: number, units: Map<string, string>, nudge: boolean): Promise<number> {
  const db = env.DB;
  if (nudge) {
    // Never subscribed-and-swept yet: the cron sets the baseline over every kind.
    if (player.push_baseline_at == null) return 0;
    const last = await db
      .prepare(`SELECT MAX(at) AS at FROM push_throttle WHERE user_id = ? AND key LIKE 'wall:%'`)
      .bind(player.id)
      .first<{ at: number | null }>();
    if (last?.at != null && last.at > now - NUDGE_QUIET_MS) return 0;
  }
  const inbox = await inboxItems(db, player.id, {
    since: now - LOOKBACK_MS,
    now,
    selectedGym: player.home_gym_id ?? DEFAULT_GYM,
    leagueGyms: 'all',
    limit: ITEM_LIMIT,
    unitNames: units,
    env,
    // The take nudge keeps only wall takes: no social statements on every take.
    ...(nudge
      ? {}
      : {
          // Derived (so claimed) even with the switch off: turning it back on must not push what came while it was off.
          // The inbox route hides an off kind on its own. A friend's grade costs about nine queries, so it is claimed only while on.
          social: { comment: true, reply: true, respect: true, follow: true, friend_grade: player.push_friend_grade === 1 },
        }),
  });
  const items = nudge ? inbox.filter((i) => i.kind === 'wall_taken') : inbox;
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
  // Weeks close at Thursday 00:00 (Wednesday night), always inside quiet hours, so a league result waits (unrecorded) for 08:00
  // instead of being skipped. Every other kind that comes due in quiet hours is skipped (spec).
  // A new set at a gym the player neither calls home nor follows is not theirs to push, so it is never claimed: following later still sends it.
  const myGyms = new Set([...(player.home_gym_id ? [player.home_gym_id] : []), ...(JSON.parse(player.followed) as string[])]);
  const unsent = items.filter((i) => !already.has(sentKey(i)) && !(quiet && i.kind === 'league_week') && !(i.kind === 'new_set' && !myGyms.has(i.gymSlug)));
  if (unsent.length === 0) return 0;
  const { results: throttleRows } = await db.prepare('SELECT key, at FROM push_throttle WHERE user_id = ?').bind(player.id).all<{ key: string; at: number }>();
  const lastPushed = new Map(throttleRows.map((r) => [r.key, r.at]));
  // One new-set push per hour: a capped player's new-set items are left unclaimed and go together at the first sweep after it.
  const newSetCapped = (lastPushed.get(NEW_SET_KEY) ?? -Infinity) > now - NEW_SET_THROTTLE_MS;
  const claimable = newSetCapped ? unsent.filter((i) => i.kind !== 'new_set') : unsent;
  if (claimable.length === 0) return 0;
  // Claimed, not just recorded: an item is this sweep's only if its insert landed, so the cron and a
  // take's nudge running at once never both send it.
  const claims = await db.batch(record(claimable));
  const fresh = claimable.filter((_, n) => claims[n]!.meta.changes === 1);
  if (fresh.length === 0) return 0;

  const suspendedNow = (player.suspended_until ?? 0) > now;
  const throttleKey = (i: SourcedItem) => `wall:${i.wallId}`;
  const due = fresh.filter((i) => {
    switch (i.kind) {
      case 'wall_taken':
        return player.push_wall_taken === 1 && i.hasTaker && (lastPushed.get(throttleKey(i)) ?? -Infinity) <= now - WALL_THROTTLE_MS;
      case 'new_set':
        return player.push_new_set === 1 && !suspendedNow && myGyms.has(i.gymSlug) && i.at > now - NEW_SET_FRESH_MS;
      case 'league_week':
        return player.push_league === 1;
      case 'crew_send':
        return player.push_crew_send === 1;
      // Bounty payouts ride the league switch (both land at the week's close); "bounties are up" rides new sets.
      case 'bounty_paid':
        return player.push_league === 1;
      case 'bounties_up':
        return player.push_new_set === 1 && i.gymSlug === player.home_gym_id;
      // Social kinds: the switch also gates the item itself; here the 30-minute window, so nothing old is pushed late.
      case 'comment':
        return player.push_comment === 1 && i.at > now - SOCIAL_FRESH_MS;
      case 'reply':
        return player.push_reply === 1 && i.at > now - SOCIAL_FRESH_MS;
      case 'respect':
        return player.push_respect === 1 && i.at > now - SOCIAL_FRESH_MS;
      case 'follow':
        return player.push_follow === 1 && i.at > now - SOCIAL_FRESH_MS;
      case 'friend_grade':
        return player.push_friend_grade === 1 && i.at > now - SOCIAL_FRESH_MS;
    }
  });
  // One push per actor per hour: those with a push inside the hour are dropped (claimed, not delayed), then the newest of each actor.
  const wanted = newestPerActor(due.filter((i) => !isSocial(i.kind) || (lastPushed.get(`from:${i.actorId}`) ?? -Infinity) <= now - SOCIAL_ACTOR_THROTTLE_MS));
  if (wanted.length === 0 || quiet) return 0;

  let devices = (
    await db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?').bind(player.id).all<PushSub>()
  ).results;
  let natives = apnsConfig(env)
    ? (await db.prepare('SELECT token FROM native_push_tokens WHERE player_id = ?').bind(player.id).all<{ token: string }>()).results.map((r) => r.token)
    : [];
  let delivered = 0;
  for (const push of composePushes(newestPerWall(wanted), { gymNames: GYM_NAMES })) {
    const [outcomes, nativeOutcomes] = await Promise.all([
      Promise.all(devices.map((d) => sendPush(env, d, push.payload, now))),
      Promise.all(natives.map((t) => sendApns(env, t, push.payload, now))),
    ]);
    const gone = devices.filter((_, n) => outcomes[n] === 'gone');
    devices = devices.filter((_, n) => outcomes[n] !== 'gone');
    for (const d of gone) await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(d.endpoint).run();
    const goneNatives = natives.filter((_, n) => nativeOutcomes[n] === 'gone');
    natives = natives.filter((_, n) => nativeOutcomes[n] !== 'gone');
    for (const t of goneNatives) await db.prepare('DELETE FROM native_push_tokens WHERE token = ?').bind(t).run();
    if (!outcomes.includes('ok') && !nativeOutcomes.includes('ok')) continue;
    delivered++;
    const inPush = wanted.filter((i) => push.ids.includes(i.id));
    const keys = new Set([
      ...inPush.filter((i) => i.kind === 'wall_taken').map(throttleKey),
      ...(inPush.some((i) => i.kind === 'new_set') ? [NEW_SET_KEY] : []),
      ...inPush.filter((i) => isSocial(i.kind)).map((i) => `from:${i.actorId}`),
    ]);
    for (const key of keys) {
      await db
        .prepare('INSERT INTO push_throttle (user_id, key, at) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET at = excluded.at')
        .bind(player.id, key, now)
        .run();
    }
  }
  return delivered;
}
