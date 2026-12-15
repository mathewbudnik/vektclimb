// What the inbox sheet does with each item, apart from React so it can be tested: its icon, whether it opens a thread
// inside the sheet, a place in the app, or nothing, and which items are new since the last visit.
import type { InboxItem } from '@vekt/shared';
import type { RemixName } from '../design/remixIcons';
import { PARKED } from '../parked';

export const INBOX_ICON: Record<InboxItem['kind'], RemixName> = {
  wall_taken: 'flag',
  new_set: 'calendarPlus',
  league_week: 'barChart',
  crew_send: 'crew',
  bounty_paid: 'crown',
  bounties_up: 'flash',
  comment: 'chat',
  reply: 'chat',
  respect: 'thumbUp',
  follow: 'you',
  friend_grade: 'barChart',
};

export type ThreadTarget = { type: 'session'; id: string } | { type: 'climb'; id: string };

/** A comment or reply opens its thread inside the sheet: the session's or the climb's, read from the item's link. */
export function threadOf(item: Pick<InboxItem, 'kind' | 'href'>): ThreadTarget | null {
  if ((item.kind !== 'comment' && item.kind !== 'reply') || !item.href) return null;
  const path = item.href.split(/[?#]/)[0]!;
  const session = /^\/session\/(.+)$/.exec(path);
  if (session) return { type: 'session', id: decode(session[1]!) };
  const climb = /^\/climb\/([^/]+)$/.exec(path);
  return climb ? { type: 'climb', id: decode(climb[1]!) } : null;
}

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export type RowAction = { kind: 'thread'; target: ThreadTarget } | { kind: 'link'; href: string } | { kind: 'none' };

/** What a tap on the row does. The weekly league result has nowhere to go while divisions are parked. */
export function rowAction(item: Pick<InboxItem, 'kind' | 'href'>, parked: { divisions: boolean } = PARKED): RowAction {
  const thread = threadOf(item);
  if (thread) return { kind: 'thread', target: thread };
  if (item.kind === 'league_week' && parked.divisions) return { kind: 'none' };
  return item.href ? { kind: 'link', href: item.href } : { kind: 'none' };
}

/** The list is newest first, so the first `unread` items (counted when the sheet opened) are the new ones. */
export function splitNew<T>(items: readonly T[], unreadAtOpen: number): { fresh: T[]; earlier: T[] } {
  const n = Math.max(0, Math.min(items.length, unreadAtOpen));
  return { fresh: items.slice(0, n), earlier: items.slice(n) };
}
