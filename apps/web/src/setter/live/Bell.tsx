// The setter notices' count and the watch behind it. The bell left the top bar (owner 2026-12-17, corner buttons): the
// notices sit at the top of the Gym tab, and the Gym tab carries the app's small unread dot while any are unread. The
// shell keeps the watch running on every page, pushed pages included.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useUnread } from '../apiLive';

/** "9+" past nine, so the count stays short. */
export const badgeText = (n: number) => (n > 9 ? '9+' : String(n));

/**
 * The unread count. A new notice means something changed that this screen may show (a task given to you, a stretch), so
 * the setter reads are read again when the count goes up.
 */
export function useNoticeWatch(slug: string | undefined): number {
  const qc = useQueryClient();
  const unread = useUnread(slug ?? '');
  const was = useRef(unread);
  useEffect(() => {
    if (slug && unread > was.current) void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey[1] !== 'live' });
    was.current = unread;
  }, [unread, qc, slug]);
  return slug ? unread : 0;
}
