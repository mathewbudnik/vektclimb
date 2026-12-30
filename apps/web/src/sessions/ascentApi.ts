// Delete or edit one of your sends (K6): DELETE and PATCH /api/me/ascents/:id. Online only; a failure throws and
// the caller leaves the row as it was. The pure helpers here are what the menu and the page decide with.
import type { QueryClient } from '@tanstack/react-query';
import { MY_CLIMBS_KEY } from '../projects/useClimbState';
import { PROJECTS_KEY } from '../projects/useProjects';
import { PROGRESS_KEY } from '../profile/progress/useProgress';
import { SENT_KEY } from '../sent/useSent';
import { CREW_KEY } from '../crew/useCrew';
import { CREW_MONTH_KEY } from '../crew/useCrewMonth';
import { CALENDAR_KEY, STREAK_KEY } from '../streak/useStreak';
import { INBOX_KEY } from '../inbox/useInbox';
import { DNA_KEY } from '../profile/dna/useDna';
import { PROFILE_KEY } from '../profile/useProfile';
import { ApiError, ME_KEY } from '../session';
import type { LogWhen } from '../log/checkIn';
import { SESSIONS_KEY } from './useSessions';
import { WEEKS_KEY } from './useWeeks';

async function failIfNot(res: Response): Promise<void> {
  if (res.ok) return;
  const body = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
  throw new ApiError(res.status, body.error ?? 'failed', body.field);
}

const urlOf = (id: string) => `/api/me/ascents/${encodeURIComponent(id)}`;

export async function deleteAscent(id: string): Promise<void> {
  await failIfNot(await fetch(urlOf(id), { method: 'DELETE', credentials: 'same-origin' }));
}

export async function editAscent(id: string, body: { day?: string; note?: string }): Promise<{ sessionId: string }> {
  const res = await fetch(urlOf(id), { method: 'PATCH', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await failIfNot(res);
  const json = (await res.json()) as { sessionId: string };
  return { sessionId: json.sessionId };
}

/** Everything that showed the send (or counted it) reloads, so nothing keeps the old one. */
export async function refreshAfterAscentChange(qc: QueryClient): Promise<void> {
  const keys: readonly (readonly string[])[] = [['session'], SESSIONS_KEY, WEEKS_KEY, PROGRESS_KEY, SENT_KEY, PROJECTS_KEY, [MY_CLIMBS_KEY], ['climb-page'], ['feed'], DNA_KEY, PROFILE_KEY, ME_KEY, CREW_KEY, INBOX_KEY, STREAK_KEY, CALENDAR_KEY, CREW_MONTH_KEY];
  await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/** What the Edit panel sends: only what changed. `when` is the picker's value ('today' or a day); no day when the day can't move. */
export function editBody(p: { sessionDay: string; today: string; savedNote: string; canMoveDay: boolean; when: LogWhen; note: string }): { day?: string; note?: string } {
  const day = p.when === 'today' ? p.today : p.when;
  return {
    ...(p.canMoveDay && day !== p.sessionDay ? { day } : {}),
    ...(p.note !== p.savedNote ? { note: p.note } : {}),
  };
}

/** The picker's value for a send's current day. */
export const whenOf = (sessionDay: string, today: string): LogWhen => (sessionDay === today ? 'today' : sessionDay);

/** One plain line for a failed delete or edit. */
export function failureLine(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return 'Too many deletes in the last hour. Try again later.';
    if (e.status === 404) return 'This send is already gone. Refresh the page.';
    if (e.status === 409) return "The day can't be changed on this send.";
    if (e.status === 400 && e.code === 'bad_day') return "That day can't be used for this climb.";
  }
  return "Couldn't save. Check your connection and try again.";
}

export type AscentChange = { kind: 'deleted' } | { kind: 'edited'; sessionId: string };

/** After a change: stay on this page (it reloads), go back (the last climb was deleted), or follow the send to its new session. */
export function whereToAfter(change: AscentChange, sessionId: string, climbsBefore: number): 'stay' | 'back' | { to: string } {
  if (change.kind === 'deleted') return climbsBefore <= 1 ? 'back' : 'stay';
  if (change.sessionId !== sessionId && climbsBefore <= 1) return { to: change.sessionId };
  return 'stay';
}

