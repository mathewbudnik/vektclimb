// Setter notices (round 3, track B): who is told about an event, the statements that write it, and the pushes after.
// A notice goes in the same batch as its event and is guarded by the event's effect, so a refused or lost action writes
// nothing. Nobody is told about their own action, and only active staff of the gym are told. Pushes go after the
// batch, in the background; a push that fails is logged and dropped, never failing the request.
import { anchorsOfStretch, anchorsText, checkDay, newWarnings, pieceName, realGymSql, type GymSlug, type CheckInput, type CheckSlot, type NoticeKind, type Warning, type WarningKind } from '@vekt/shared';
import type { Env } from '../index';
import { sendApns } from '../push/apns';
import { sendPush } from '../push/webpush';
import type { C, GymRef } from './access';
import { loadDayChecked } from './day';
import type { WallRope } from './ropes';

export type NoticeDraft = { staffId: string; kind: NoticeKind; text: string; link: string };
/** SQL that is true once the event happened, with its arguments: the notice lands only then. */
export type Guard = { sql: string; args: (string | number | null)[] };

export const boardLink = (slug: string, date: string, wallId: string) => `/setter/${slug}/day/${date}#wall-${wallId}`;
export const wallLink = (slug: string, wallId: string) => `/setter/${slug}/wall/${wallId}`;
export const tasksLink = (slug: string) => `/setter/${slug}/tasks`;

/** "stretch 2", or on a rope wall "anchor 4" / "anchors 2 and 3" ("pair 2" while it has no anchors set). */
export const stretchName = (rope: WallRope | null | undefined, n: number): string => {
  if (rope?.kind !== 'rope') return `stretch ${n + 1}`;
  return rope.layout ? anchorsText(anchorsOfStretch(rope.layout, n, rope.stretchSize)) : `pair ${n + 1}`;
};

/** The insert statements for `drafts`, one per person and text, leaving out the actor. Returns the ids they would get. */
export function noticeInserts(db: D1Database, gymId: string, actor: string, drafts: NoticeDraft[], guard: Guard | null, at: number): { statements: D1PreparedStatement[]; ids: string[] } {
  const seen = new Set<string>();
  const statements: D1PreparedStatement[] = [];
  const ids: string[] = [];
  for (const d of drafts) {
    const key = `${d.staffId}|${d.text}`;
    if (d.staffId === actor || seen.has(key)) continue;
    seen.add(key);
    const id = crypto.randomUUID();
    ids.push(id);
    statements.push(
      db
        .prepare(
          `INSERT INTO setter_notices (id, gym_id, staff_id, kind, text, link, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM setter_staff WHERE id = ? AND gym_id = ? AND removed_at IS NULL)${guard ? ` AND (${guard.sql})` : ''}`,
        )
        .bind(id, gymId, d.staffId, d.kind, d.text.slice(0, 300), d.link, at, d.staffId, gymId, ...(guard?.args ?? [])),
    );
  }
  return { statements, ids };
}

/** Runs `p` after the response when the request has an execution context; a test calling the app directly has none. */
export function afterResponse(c: C, p: Promise<unknown>): void {
  const safe = p.catch((e) => console.error('setter push failed', e));
  try {
    c.executionCtx.waitUntil(safe);
  } catch {
    void safe;
  }
}

/** Writes notices on their own (an event with nothing else to write, such as a refused publish) and pushes them. */
export async function notifyNow(c: C, gymId: string, actor: string, drafts: NoticeDraft[]): Promise<void> {
  const { statements, ids } = noticeInserts(c.env.DB, gymId, actor, drafts, null, Date.now());
  if (!statements.length) return;
  await c.env.DB.batch(statements);
  afterResponse(c, pushNotices(c.env, ids));
}

type Outgoing = { id: string; kind: NoticeKind; text: string; link: string; user_id: string | null };
type Sub = { id: string; endpoint: string | null; p256dh: string | null; auth: string | null; apns_token: string | null };

/**
 * Sends each notice that exists (its guard held) to its setter's devices, unless they switched that kind off.
 * A practice copy's notices stay in the app: they are never pushed.
 */
export async function pushNotices(env: Env, ids: string[], now = Date.now()): Promise<void> {
  if (!ids.length) return;
  const db = env.DB;
  const { results } = await db
    .prepare(
      `SELECT n.id, n.kind, n.text, n.link, s.user_id FROM setter_notices n JOIN setter_staff s ON s.id = n.staff_id
       JOIN gyms g ON g.id = n.gym_id
       WHERE n.id IN (SELECT value FROM json_each(?)) AND ${realGymSql('g.slug')}`,
    )
    .bind(JSON.stringify(ids))
    .all<Outgoing>();
  for (const n of results) {
    if (!n.user_id) continue;
    const prefs = await db.prepare('SELECT off_json FROM setter_push_prefs WHERE user_id = ?').bind(n.user_id).first<{ off_json: string }>();
    if (prefs && (JSON.parse(prefs.off_json) as string[]).includes(n.kind)) continue;
    const { results: subs } = await db.prepare('SELECT id, endpoint, p256dh, auth, apns_token FROM setter_push_subs WHERE user_id = ?').bind(n.user_id).all<Sub>();
    for (const s of subs) {
      const payload = { title: 'VEKT setter', body: n.text, url: n.link, tag: `setter-${n.id}` };
      let result: 'ok' | 'gone' | 'error' = 'error';
      try {
        if (s.endpoint && s.p256dh && s.auth) result = await sendPush(env, { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, payload, now);
        else if (s.apns_token) result = await sendApns(env, s.apns_token, payload, now);
      } catch (e) {
        console.error('setter push threw', e);
      }
      if (result === 'gone') await db.prepare('DELETE FROM setter_push_subs WHERE id = ?').bind(s.id).run();
    }
  }
}

/** The warning kinds worth telling someone about: their climb's neighbours and their own hand. */
const TOLD: WarningKind[] = ['same-colour-neighbour', 'family-neighbour', 'clash-neighbour', 'hand-repeat', 'hand-bunched'];
const told = (w: Warning) => TOLD.includes(w.kind);

/**
 * Notices for the warnings an action would add, for each person they name other than the actor, worded as the board
 * shows them to that person. `change` turns the day's check slots into what they will be once the action lands.
 */
export function warningDrafts(check: Omit<CheckInput, 'me'>, change: (slots: CheckSlot[]) => CheckSlot[], actor: string, link: (wallId: string) => string): NoticeDraft[] {
  const after = change(check.slots.map((s) => ({ ...s })));
  const run = (slots: CheckSlot[], me: string) => checkDay({ ...check, slots, me }).filter(told);
  const people = new Set(newWarnings(run(check.slots, actor), run(after, actor)).flatMap((w) => w.staffIds));
  people.delete(actor);
  const wallOf = new Map(after.map((s) => [s.id, s.wallId]));
  return [...people].flatMap((who) =>
    newWarnings(run(check.slots, who), run(after, who))
      .filter((w) => w.staffIds.includes(who))
      .map((w) => ({ staffId: who, kind: 'warning' as const, text: w.text, link: link(wallOf.get(w.slotIds[0]!) ?? '') })),
  );
}

/** The day around one slot action: the check input before it, ready for `warningDrafts`. */
export const checkBefore = async (db: D1Database, gym: GymRef, date: string, actor: string) => (await loadDayChecked(db, gym, date, actor)).check;

/** Everyone holding a stretch or a live slot in a set. */
export async function holdersOf(db: D1Database, setId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT staff_id AS id FROM setter_stretches WHERE set_id = ?
       UNION SELECT claimed_by FROM setter_climbs WHERE set_id = ? AND claimed_by IS NOT NULL AND deleted_at IS NULL AND stripped_at IS NULL`,
    )
    .bind(setId, setId)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

/** A notice of `kind` for everyone holding a stretch or slot in the set. */
export const holderDrafts = async (db: D1Database, setId: string, kind: NoticeKind, text: string, link: string): Promise<NoticeDraft[]> =>
  (await holdersOf(db, setId)).map((staffId) => ({ staffId, kind, text, link }));

/** The gym's slug and a wall's name as the crew says it, plus the actor's name, for a notice's text. */
export async function wallFacts(db: D1Database, gymId: string, wallId: string, actor: string): Promise<{ slug: string; timezone: string; wall: string; who: string }> {
  const gym = await db.prepare('SELECT slug, timezone FROM gyms WHERE id = ?').bind(gymId).first<{ slug: string; timezone: string }>();
  const wall = await db.prepare('SELECT name FROM walls WHERE id = ?').bind(wallId).first<{ name: string }>();
  const who = await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(actor).first<{ name: string }>();
  return { slug: gym!.slug, timezone: gym!.timezone, wall: pieceName(gym!.slug as GymSlug, wall?.name ?? 'the wall'), who: who?.name ?? 'Someone' };
}
