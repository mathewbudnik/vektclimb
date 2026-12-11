// Notification copy as plain sentences.
import type { InboxItem } from '@vekt/shared';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago". */
export function relativeTime(at: number, now: number): string {
  const d = Math.max(0, now - at);
  if (d < MIN) return 'Just now';
  if (d < HOUR) return `${Math.floor(d / MIN)} min ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)} h ago`;
  const days = Math.floor(d / DAY);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** The bell's accessible name. */
export const bellLabel = (unread: number) => (unread > 0 ? `Notifications, ${unread} unread` : 'Notifications');

export const KIND_ICON = { wall_taken: 'sword', new_set: 'calendarPlus', league_week: 'trophy', crew_send: 'crew', bounty_paid: 'trophy', bounties_up: 'flash', comment: 'bell', reply: 'bell', respect: 'respect', follow: 'you', friend_grade: 'trophy' } as const satisfies Record<InboxItem['kind'], string>;
