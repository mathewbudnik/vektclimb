// Report (spec C1 §4): a player, crew name, FA name or comment. Three different reporters hide it for everyone
// ("A climber", "A crew", no FA name) until the owner reviews it at /admin/reports. Nothing here ever
// tells the reported person: a hold reads exactly like name privacy. A review keeps the reports as history and
// stamps the hold's reviewed_at: after it, only reporters whose one report on the item is newer count, so the
// same accounts can't hide it again, and the daily limit still counts every report filed.
import { AdminResolveSchema, ReportSchema, holdName, isCharacterId, isGymSlug, pieceName, type AdminReports, type ReportTarget } from '@vekt/shared';
import { Hono } from 'hono';
import { ownerEmails, refuseIfSuspended, requireOwner, requirePlayer } from '../auth';
import { deleteClipObjects, extFor, signMedia } from '../beta';
import type { Env } from '../index';
import { forgetEverywhere } from '../names';
import { readOpenList } from '../spray/lists';
import { problemVisibleSql } from '../spray/problems';
import { NOT_VOID } from '../voids';
import { crewChanged } from './crew';
import { openList } from './lists';
import { WALL_NAME_SQL } from '../setter/admin';

const DAY_MS = 86_400_000;
/** Reports a player may file in any rolling 24 hours. */
export const REPORTS_PER_DAY = 20;
/** Distinct reporters that hide an item until the owner reviews it. */
export const HIDE_AT = 3;
/** How old a reporter's account must be (with a location-verified send) to count toward HIDE_AT. */
const TRUSTED_AFTER_MS = 7 * DAY_MS;
const SUSPEND_7_MS = 7 * DAY_MS;
/** Items the owner's review page reads at once, newest first; the rest are only counted. */
export const ADMIN_ITEMS = 100;
/** A permanent suspension: the largest JS date. */
export const SUSPENDED_FOREVER = 8.64e15;

/**
 * The player behind a target: the player, the crew's founder, or the FA's namer. Null when it doesn't
 * exist; `named` is false for a climb whose FA has no name (nothing there to report).
 */
/** The reporter is staff at the comment's gym (a `setter_staff` row, or an owner email in ?3), so a comment on a hidden problem can be reported by them. */
const STAFF_OF_COMMENT_GYM = `EXISTS (SELECT 1 FROM user u WHERE u.id = ?2 AND (lower(trim(u.email)) IN (SELECT value FROM json_each(?3))
  OR EXISTS (SELECT 1 FROM setter_staff st WHERE st.gym_id = k.gym_id AND st.email = lower(trim(u.email)) AND st.removed_at IS NULL)))`;

async function ownerOf(db: D1Database, type: ReportTarget, id: string, includeDeleted = false, viewerId?: string, owners: ReadonlySet<string> = new Set()): Promise<{ owner: string | null; named: boolean } | null> {
  // A list is reportable only by someone who can open it (private, blocked, held, deleted and unknown are all null);
  // a suspend after it was deleted still finds its owner.
  if (type === 'list' && viewerId) {
    const l = await openList(db, viewerId, id, Date.now());
    return l && { owner: l.ownerId, named: true };
  }
  // S7: only a public personal list can be reported, and only by someone who can open it (private, gym, blocked, held, deleted, reported
  // and unknown are all null). The wall is read as a climber would: staff of a draft wall report nothing there.
  if (type === 'spray_list' && viewerId) {
    const l = await readOpenList(db, viewerId, id, false, Date.now());
    return l && l.kind === 'personal' ? { owner: l.ownerId, named: true } : null;
  }
  // Only someone who can open the problem can report it: the same rules as reading it (not deleted, published or their own,
  // no block either way, not hidden, no open moderation hold, wall not retired, photo not discarded).
  if (type === 'spray_problem' && viewerId) {
    const row = await db
      .prepare(
        `SELECT k.setter_id AS owner, 1 AS named FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
         WHERE k.id = ?1 AND k.deleted_at IS NULL AND w.status != 'retired' AND p.discarded_at IS NULL
           AND (k.status = 'published' OR k.setter_id = ?2) AND (k.hidden_at IS NULL OR k.setter_id = ?2)
           AND (k.setter_id IS NULL OR k.setter_id = ?2 OR k.setter_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2))
           AND (k.setter_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_problem' AND h.target_id = k.id AND h.resolved_at IS NULL))`,
      )
      .bind(id, viewerId)
      .first<{ owner: string | null; named: number }>();
    return row && { owner: row.owner, named: true };
  }
  // Only someone who can read the problem can report a comment on it, and not one they can't see (held, blocked or already reported).
  if (type === 'spray_comment' && viewerId) {
    const row = await db
      .prepare(
        `SELECT sc.author_id AS owner FROM spray_comments sc JOIN spray_problems k ON k.id = sc.problem_id JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
         WHERE sc.id = ?1 AND sc.deleted_at IS NULL AND ${problemVisibleSql('?2', STAFF_OF_COMMENT_GYM)}
           AND sc.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2)
           AND (sc.author_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h2 WHERE h2.target_type = 'spray_comment' AND h2.target_id = sc.id AND h2.resolved_at IS NULL))`,
      )
      .bind(id, viewerId, JSON.stringify([...owners]))
      .first<{ owner: string }>();
    return row && { owner: row.owner, named: true };
  }
  const sql = {
    player: 'SELECT id AS owner, 1 AS named FROM players WHERE id = ?',
    crew: 'SELECT created_by AS owner, 1 AS named FROM crews WHERE id = ?',
    fa: 'SELECT fa_user_id AS owner, fa_name IS NOT NULL AS named FROM climbs WHERE id = ?',
    comment: 'SELECT author_id AS owner, 1 AS named FROM session_comments WHERE id = ?',
    climb_comment: 'SELECT author_id AS owner, 1 AS named FROM climb_comments WHERE id = ?' + (includeDeleted ? '' : ' AND deleted_at IS NULL'),
    clip: 'SELECT user_id AS owner, 1 AS named FROM beta_clips WHERE id = ?',
    climb: 'SELECT NULL AS owner, 1 AS named FROM climbs WHERE id = ?',
    list: 'SELECT owner_id AS owner, 1 AS named FROM lists WHERE id = ?',
    spray_list: "SELECT owner_id AS owner, 1 AS named FROM spray_lists WHERE kind = 'personal' AND id = ?" + (includeDeleted ? '' : ' AND deleted_at IS NULL'),
    gym_post: 'SELECT author_id AS owner, 1 AS named FROM gym_posts WHERE id = ?' + (includeDeleted ? '' : ' AND deleted_at IS NULL'),
    spray_problem: 'SELECT setter_id AS owner, 1 AS named FROM spray_problems WHERE id = ?' + (includeDeleted ? '' : ' AND deleted_at IS NULL'),
    spray_comment: 'SELECT author_id AS owner, 1 AS named FROM spray_comments WHERE id = ?' + (includeDeleted ? '' : ' AND deleted_at IS NULL'),
    missing_climb: 'SELECT NULL AS owner, 1 AS named FROM walls WHERE id = ?',
  }[type];
  const row = await db.prepare(sql).bind(id).first<{ owner: string | null; named: number }>();
  return row && { owner: row.owner, named: row.named === 1 };
}

/**
 * Re-read the names that show this target, so live maps follow at once: the player, the crew's members
 * (and the crews themselves), or the FA's namer. Best effort: the write it follows is already committed.
 */
async function refreshNames(env: Env, type: ReportTarget, id: string): Promise<void> {
  if (type === 'comment' || type === 'climb_comment' || type === 'list' || type === 'gym_post' || type === 'spray_problem' || type === 'spray_comment' || type === 'spray_list' || type === 'clip' || type === 'climb' || type === 'missing_climb') return; // none carries a name
  try {
    let ids: string[] = [];
    if (type === 'player') ids = [id];
    if (type === 'crew') {
      const { results } = await env.DB.prepare('SELECT user_id FROM crew_members WHERE crew_id = ?').bind(id).all<{ user_id: string }>();
      ids = results.map((r) => r.user_id);
    }
    if (type === 'fa') {
      const fa = await env.DB.prepare('SELECT fa_user_id FROM climbs WHERE id = ?').bind(id).first<{ fa_user_id: string | null }>();
      if (fa?.fa_user_id) ids = [fa.fa_user_id];
    }
    await forgetEverywhere(env, ids);
    if (type === 'crew') await crewChanged(env); // the gym room's crew sides carry the crew name
  } catch (err) {
    console.error(`name refresh after moderation failed for ${type} ${id}`, err);
  }
}

const alreadyReported = (db: D1Database, reporter: string, type: ReportTarget, id: string) =>
  db.prepare('SELECT 1 AS x FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ?').bind(reporter, type, id).first();

export const reportRoutes = new Hono<{ Bindings: Env }>();

reportRoutes.post('/', async (c) => {
  const u = await requirePlayer(c);
  await refuseIfSuspended(c, u.id);
  c.header('Cache-Control', 'no-store');
  const parsed = ReportSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path[0] ?? 'body') }, 400);
  const { targetType, targetId, reason } = parsed.data;
  if (targetType === 'player' && isCharacterId(targetId)) return c.json({ error: 'invalid', field: 'targetId' }, 400); // a game character is no one to report
  const note = parsed.data.note || null;
  const db = c.env.DB;

  // No bucket, no clips (and maybe no beta_clips table yet): nothing to report.
  if (targetType === 'clip' && !c.env.BETA) return c.json({ error: 'target_not_found' }, 404);
  // A list the reporter already reported is hidden from them by openList, so a repeat is answered before that lookup.
  if ((targetType === 'list' || targetType === 'spray_list') && (await alreadyReported(db, u.id, targetType, targetId))) return c.json({ ok: true });
  const target = await ownerOf(db, targetType, targetId, false, u.id, ownerEmails(c.env));
  if (!target?.named) return c.json({ error: 'target_not_found' }, 404);
  if (target.owner === u.id) return c.json({ error: 'self' }, 400);
  const now = Date.now();
  // One report per player per item: a repeat is thanked, and counts for nothing. A climb is the exception: its
  // condition changes, so once the crew has reviewed the earlier report (or it is a day old) a new one replaces it.
  if (await alreadyReported(db, u.id, targetType, targetId)) {
    if (targetType !== 'climb') return c.json({ ok: true });
    await db
      .prepare(
        `UPDATE reports SET reason = ?1, note = ?2, created_at = ?3
         WHERE reporter_id = ?4 AND target_type = 'climb' AND target_id = ?5
           AND (created_at <= ?6 OR created_at <= COALESCE((SELECT reviewed_at FROM moderation_holds WHERE target_type = 'climb' AND target_id = ?5), 0))
           AND (SELECT count(*) FROM reports WHERE reporter_id = ?4 AND target_type != 'missing_climb' AND created_at > ?6) < ?7`,
      )
      .bind(reason, note, now, u.id, targetId, now - DAY_MS, REPORTS_PER_DAY)
      .run();
    return c.json({ ok: true });
  }

  // The rolling-day count and the insert are one statement, so parallel reports can't slip past the limit.
  const r = await db
    .prepare(
      `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, note, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
       WHERE (SELECT count(*) FROM reports WHERE reporter_id = ?2 AND target_type != 'missing_climb' AND created_at > ?8) < ?9
       ON CONFLICT DO NOTHING`,
    )
    .bind(crypto.randomUUID(), u.id, targetType, targetId, reason, note, now, now - DAY_MS, REPORTS_PER_DAY)
    .run();
  if (r.meta.changes === 0) {
    if (await alreadyReported(db, u.id, targetType, targetId)) return c.json({ ok: true }); // a parallel duplicate won
    return c.json({ error: 'rate_limited' }, 429);
  }

  // Every report is stored for the owner's review, but only an account at least a week old with a location-verified
  // send (or a send at a gym with the game off) that it has not deleted counts toward the automatic hold, so a few throwaway accounts can't hide anything.
  const reporters = await db
    .prepare(
      `SELECT count(DISTINCT r.reporter_id) AS n FROM reports r JOIN players p ON p.id = r.reporter_id
       WHERE r.target_type = ?1 AND r.target_id = ?2
         AND r.created_at > COALESCE((SELECT reviewed_at FROM moderation_holds WHERE target_type = ?1 AND target_id = ?2), 0)
         AND p.created_at <= ?3
         AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.reporter_id AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND ${NOT_VOID})`,
    )
    .bind(targetType, targetId, now - TRUSTED_AFTER_MS)
    .first<{ n: number }>();
  // A climb's condition is for the setting crew to read, and a gym's own post is the staff's: neither is ever hidden.
  if (targetType !== 'climb' && targetType !== 'gym_post' && (reporters?.n ?? 0) >= HIDE_AT) {
    // A resolved hold from an earlier review opens again; an open one is left as it is.
    const held = await db
      .prepare(
        `INSERT INTO moderation_holds (target_type, target_id, held_at) VALUES (?, ?, ?)
         ON CONFLICT (target_type, target_id) DO UPDATE SET held_at = excluded.held_at, resolved_at = NULL, resolution = NULL
         WHERE moderation_holds.resolved_at IS NOT NULL`,
      )
      .bind(targetType, targetId, now)
      .run();
    if (held.meta.changes > 0) await refreshNames(c.env, targetType, targetId);
  }
  return c.json({ ok: true });
});

/** What you reported, so the app can hide it for you at once. */
reportRoutes.get('/mine', async (c) => {
  const u = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const { results } = await c.env.DB.prepare('SELECT target_type, target_id FROM reports WHERE reporter_id = ? ORDER BY created_at, id')
    .bind(u.id)
    .all<{ target_type: ReportTarget; target_id: string }>();
  return c.json({ items: results.map((r) => ({ targetType: r.target_type, targetId: r.target_id })) });
});

// ---------- the owner's review page ----------

export const adminReportRoutes = new Hono<{ Bindings: Env }>();

/** The target's current real name, for the owner only; '' when it's gone. */
async function realLabel(db: D1Database, type: ReportTarget, id: string): Promise<string> {
  const sql = {
    player: 'SELECT display_name AS label FROM players WHERE id = ?',
    crew: 'SELECT name AS label FROM crews WHERE id = ?',
    fa: 'SELECT fa_name AS label FROM climbs WHERE id = ?',
    comment: 'SELECT body AS label FROM session_comments WHERE id = ?',
    climb_comment: 'SELECT body AS label FROM climb_comments WHERE id = ? AND deleted_at IS NULL',
    list: 'SELECT name AS label FROM lists WHERE id = ? AND deleted_at IS NULL',
    spray_list: 'SELECT name AS label FROM spray_lists WHERE id = ? AND deleted_at IS NULL',
    gym_post: 'SELECT body AS label FROM gym_posts WHERE id = ? AND deleted_at IS NULL',
    spray_comment: 'SELECT body AS label FROM spray_comments WHERE id = ? AND deleted_at IS NULL',
    spray_problem: "SELECT name || CASE WHEN description IS NULL THEN '' ELSE ' · ' || substr(description, 1, 80) END || CASE WHEN foot_rule_text IS NULL THEN '' ELSE ' · ' || foot_rule_text END AS label FROM spray_problems WHERE id = ? AND deleted_at IS NULL",
    clip: '', // read below: it needs the hold colour's name
    climb: '', // read below: grade, hold colour and wall
    missing_climb: '', // read below: the wall and its gym
  }[type];
  if (type === 'climb') {
    const c = await db
      .prepare('SELECT c.grade_label, c.hold_color, w.name AS wall FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id WHERE c.id = ?')
      .bind(id)
      .first<{ grade_label: string; hold_color: string | null; wall: string }>();
    if (!c) return '';
    return `${[c.grade_label, c.hold_color ? holdName(c.hold_color) : ''].filter(Boolean).join(' ')}, ${c.wall}`;
  }
  if (type === 'missing_climb') {
    const w = await db
      .prepare(`SELECT g.slug, g.name AS gym, ${WALL_NAME_SQL} AS wall FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?`)
      .bind(id)
      .first<{ slug: string; gym: string; wall: string }>();
    return w ? `${isGymSlug(w.slug) ? pieceName(w.slug, w.wall) : w.wall}, ${w.gym}` : '';
  }
  if (type === 'clip') {
    const clip = await db
      .prepare(
        `SELECT c.grade_label, c.hold_color, w.name AS wall, p.display_name FROM beta_clips b
         JOIN climbs c ON c.id = b.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN players p ON p.id = b.user_id
         WHERE b.id = ?`,
      )
      .bind(id)
      .first<{ grade_label: string; hold_color: string | null; wall: string; display_name: string }>();
    if (!clip) return '';
    const hold = clip.hold_color ? holdName(clip.hold_color) : '';
    return `${[clip.grade_label, hold].filter(Boolean).join(' ')} · ${clip.wall} clip by ${clip.display_name}`;
  }
  return (await db.prepare(sql).bind(id).first<{ label: string | null }>())?.label ?? '';
}

adminReportRoutes.get('/', async (c) => {
  await requireOwner(c);
  c.header('Cache-Control', 'no-store');
  const db = c.env.DB;
  const [{ results: reports }, { results: holds }] = await Promise.all([
    // Open items only: reports newer than the item's last review, and holds not yet resolved.
    db
      .prepare(
        `SELECT r.target_type, r.target_id, r.reason, r.note, r.created_at FROM reports r
         LEFT JOIN moderation_holds h ON h.target_type = r.target_type AND h.target_id = r.target_id
         WHERE h.reviewed_at IS NULL OR r.created_at > h.reviewed_at
         ORDER BY r.created_at DESC, r.id`,
      )
      .all<{ target_type: ReportTarget; target_id: string; reason: AdminReports['items'][number]['reports'][number]['reason']; note: string | null; created_at: number }>(),
    db
      .prepare('SELECT target_type, target_id, held_at FROM moderation_holds WHERE resolved_at IS NULL')
      .all<{ target_type: ReportTarget; target_id: string; held_at: number }>(),
  ]);

  type Item = AdminReports['items'][number] & { latest: number };
  const items = new Map<string, Item>();
  const itemOf = (type: ReportTarget, id: string) => {
    const key = `${type}:${id}`;
    let item = items.get(key);
    if (!item) items.set(key, (item = { targetType: type, targetId: id, label: '', held: false, reports: [], latest: 0 }));
    return item;
  };
  for (const r of reports) {
    const item = itemOf(r.target_type, r.target_id);
    item.reports.push({ reason: r.reason, note: r.note, at: r.created_at });
    item.latest = Math.max(item.latest, r.created_at);
  }
  for (const h of holds) {
    const item = itemOf(h.target_type, h.target_id);
    item.held = true;
    item.latest = Math.max(item.latest, h.held_at);
  }
  const all = [...items.values()].sort((a, b) => b.latest - a.latest);
  // Each item costs a label read or two: a flood of reports must not make the page fail, so only the newest are read.
  const sorted = all.slice(0, ADMIN_ITEMS);
  const out: AdminReports = {
    ...(all.length > ADMIN_ITEMS ? { more: all.length - ADMIN_ITEMS } : {}),
    items: await Promise.all(
      sorted.map(async ({ latest: _latest, ...item }) => {
        const label = await realLabel(db, item.targetType, item.targetId);
        // A clip is judged by watching it: the owner gets a signed link, also while it is held.
        const watch = item.targetType === 'clip' && label !== '' && c.env.BETA;
        const mediaUrl = watch ? `/api/beta/media/${item.targetId}/video?${await signMedia(c.env, item.targetId, 'video', Date.now(), true)}` : undefined;
        return { ...item, label, ...(mediaUrl ? { mediaUrl } : {}) };
      }),
    ),
  };
  return c.json(out);
});

const fourDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000).padStart(4, '0');

adminReportRoutes.post('/resolve', async (c) => {
  await requireOwner(c);
  c.header('Cache-Control', 'no-store');
  const parsed = AdminResolveSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path[0] ?? 'body') }, 400);
  const { targetType, targetId, action } = parsed.data;
  // A climb's condition (or a missing climb) is read by the setting crew: there is nothing to remove and no one to suspend.
  if ((targetType === 'climb' || targetType === 'missing_climb') && action !== 'keep') return c.json({ error: 'invalid', field: 'action' }, 400);
  const db = c.env.DB;
  const now = Date.now();
  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);

  const stmts: D1PreparedStatement[] = [];
  // A removed clip's objects go after the row does; read what they're called first.
  const clipGone =
    action !== 'keep' && targetType === 'clip'
      ? await db.prepare('SELECT content_type FROM beta_clips WHERE id = ?').bind(targetId).first<{ content_type: string }>()
      : null;
  if (action !== 'keep' && targetType !== 'climb' && targetType !== 'missing_climb') {
    stmts.push(
      {
        player: () => q('UPDATE players SET display_name = ?, name_reset = 1 WHERE id = ?', `Climber-${fourDigits()}`, targetId),
        crew: () => q('UPDATE crews SET name = ? WHERE id = ?', `Crew-${fourDigits()}`, targetId),
        fa: () => q('UPDATE climbs SET fa_name = NULL WHERE id = ?', targetId),
        comment: () => q('DELETE FROM session_comments WHERE id = ?', targetId),
        climb_comment: () => q("UPDATE climb_comments SET deleted_at = ?, body = '' WHERE id = ? AND deleted_at IS NULL", now, targetId),
        clip: () => q('DELETE FROM beta_clips WHERE id = ?', targetId),
        gym_post: () => q("UPDATE gym_posts SET deleted_at = ?, body = '' WHERE id = ? AND deleted_at IS NULL", now, targetId),
        list: () => q("UPDATE lists SET name = 'Untitled list', is_public = 0, updated_at = ? WHERE id = ? AND deleted_at IS NULL", now, targetId),
        spray_list: () => q("UPDATE spray_lists SET name = 'Untitled list', is_public = 0, updated_at = ? WHERE id = ? AND kind = 'personal' AND deleted_at IS NULL", now, targetId),
        spray_comment: () => q("UPDATE spray_comments SET deleted_at = ?, body = '' WHERE id = ? AND deleted_at IS NULL", now, targetId),
        spray_problem: () => q("UPDATE spray_problems SET deleted_at = ?, description = NULL, foot_rule = 'marked', foot_rule_text = NULL, name = 'Removed problem', updated_at = ? WHERE id = ? AND deleted_at IS NULL", now, now, targetId),
      }[targetType](),
    );
  }
  if (action === 'suspend7' || action === 'suspend_forever') {
    // A crew's founder or an FA's namer is the one suspended.
    const owner = (await ownerOf(db, targetType, targetId, true))?.owner;
    const until = action === 'suspend7' ? now + SUSPEND_7_MS : SUSPENDED_FOREVER;
    if (owner) stmts.push(q('UPDATE players SET suspended_until = ? WHERE id = ?', until, owner));
  }
  // Every action records the review on the hold (made here for an item that was never hidden) and keeps the reports.
  stmts.push(
    q(
      `INSERT INTO moderation_holds (target_type, target_id, held_at, resolved_at, resolution, reviewed_at) VALUES (?1, ?2, ?3, ?3, ?4, ?3)
       ON CONFLICT (target_type, target_id) DO UPDATE SET resolved_at = ?3, resolution = ?4, reviewed_at = ?3`,
      targetType,
      targetId,
      now,
      action,
    ),
  );
  await db.batch(stmts);
  if (clipGone) {
    try {
      await deleteClipObjects(c.env, targetId, extFor(clipGone.content_type));
    } catch (err) {
      console.error(`removing objects of clip ${targetId} failed`, err); // the row is gone; the objects are orphaned
    }
  }
  await refreshNames(c.env, targetType, targetId);
  return c.json({ ok: true });
});

