// GET /api/climbers/:id (K10): the climber page. Who may open it, then the climber's pyramid, hardest sends and recent sessions.
// A page opens for a viewer who sees the climber's real name; every refusal is the same 404. The sends are the real, undeleted ones
// (as the session page counts them) minus every send on a day the climber marked private, so the page can't show what a session page hides.
import { isCharacterId, isGymSlug, sessionId, type ClimberClimbing, type ClimberProfile, type ClimberSession } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { privateSessions } from '../feed/audience';
import { feedPeople, relationsOf } from '../feed/person';
import { SEND_COLUMNS, SEND_FROM } from '../feed/sessions';
import type { Env } from '../index';
import { HIDDEN_NAME } from '../names';
import { progressOf, type ProgressRow } from '../progress';
import { groupSessions, localDay, type SendRow } from '../sessionGroups';
import { spraySendsOf } from '../spray/history';
import { REPEAT_LIVE } from '../voids';

const DAY_MS = 86_400_000;
const FALLBACK_TZ = 'America/Chicago';
const SESSION_DAYS = 84;
const MAX_SESSIONS = 10;

const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

type Opened = Pick<ClimberProfile, 'name' | 'own' | 'privateAccount' | 'followable' | 'following'>;

/** Who the viewer sees on this page, or null for the 404. */
export async function openClimber(db: D1Database, viewerId: string, targetId: string, now: number): Promise<Opened | null> {
  const own = targetId === viewerId;
  if (isCharacterId(targetId)) return null;
  const row = await db
    .prepare('SELECT show_name, deleted_at, is_character, suspended_until, private_account FROM players WHERE id = ?')
    .bind(targetId)
    .first<{ show_name: number; deleted_at: number | null; is_character: number; suspended_until: number | null; private_account: number }>();
  if (!row || row.deleted_at != null || row.is_character === 1) return null;
  if (row.suspended_until != null && row.suspended_until > now && !own) return null;
  const rel = await relationsOf(db, viewerId);
  const { people, gone } = await feedPeople(db, rel, [targetId]);
  const person = people.get(targetId)!;
  if (!own && (gone.has(targetId) || rel.blocked.has(targetId) || person.name === HIDDEN_NAME)) return null;
  return { name: person.name, own, privateAccount: row.private_account === 1, followable: person.followable, following: person.following };
}

type ClimbingRow = SendRow & { climbId: string };

/** The climber's page of climbing: real sends only, private days removed before anything is counted. */
export async function climbingOf(db: D1Database, userId: string, now: number): Promise<ClimberClimbing> {
  const [{ results: ascents }, spray, priv] = await Promise.all([
    db
      .prepare(
        `SELECT ${SEND_COLUMNS}, a.climb_id AS climbId, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat ${SEND_FROM}
         WHERE a.user_id = ? AND a.effective_at <= ? AND (a.counts_for_territory = 1 OR a.reason = 'game_off')
           AND (a.hold_until IS NULL OR a.hold_until <= ?)`,
      )
      .bind(userId, now, now)
      .all<ClimbingRow>(),
    // S5: the climber's spray sends join the same list, so a private day hides them too.
    spraySendsOf(db, userId, { since: 0, until: now }),
    privateSessions(db, [userId], '0000-01-01'),
  ]);
  const results: ClimbingRow[] = [...ascents, ...spray];
  const kept = results.filter((r) => isGymSlug(r.slug) && !priv.has(sessionId(userId, r.slug, localDay(r.tz)(r.at))));

  const progressRows = kept.map((r): ProgressRow => ({ id: r.id, at: r.at, climbId: r.problemId ? `spray:${r.problemId}` : r.climbId, flash: r.flash === 1, repeat: r.repeat === 1, grade: r.grade, slug: r.slug as ProgressRow['slug'], tz: r.tz }));
  const p = progressOf(progressRows, now, FALLBACK_TZ);

  const sessions = groupSessions(kept.filter((r) => r.at > now - SESSION_DAYS * DAY_MS), { now, scoredOnly: true })
    .filter((s) => s.scored > 0)
    .slice(0, MAX_SESSIONS)
    .map((s): ClimberSession => {
      const top = s.climbs.reduce<(typeof s.climbs)[number] | null>((best, k) => (k.gradeNum != null && (best == null || k.gradeNum > best.gradeNum!) ? k : best), null);
      return { id: sessionId(userId, s.gym, s.day), gym: s.gym, day: s.day, sends: s.sends, flashes: s.flashes, hardest: top?.grade ?? null };
    });

  return { hardest: p.bests.hardestSend?.value ?? null, hardestFlash: p.bests.hardestFlash?.value ?? null, pyramid: p.pyramid, sessions };
}

export const climberRoutes = new Hono<{ Bindings: Env }>();

climberRoutes.get('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const id = c.req.param('id');
  const now = Date.now();
  const open = await openClimber(c.env.DB, player.id, id, now);
  if (!open) return notFound();
  const climbing = open.privateAccount && !open.own ? null : await climbingOf(c.env.DB, id, now);
  return c.json({ userId: id, ...open, climbing } satisfies ClimberProfile);
});
