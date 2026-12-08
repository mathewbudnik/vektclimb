// The bell in the setter shell's top bar: how many notices you haven't read, and the inbox behind it.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { useUnread } from '../apiLive';
import { NoticesSheet } from './NoticesSheet';

/** "9+" past nine, so the badge stays one small pill. */
export const badgeText = (n: number) => (n > 9 ? '9+' : String(n));

export function Bell({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const unread = useUnread(slug).data ?? 0;
  // A new notice means something changed that this screen may show (a task given to you, a stretch): read it again.
  const was = useRef(unread);
  useEffect(() => {
    if (unread > was.current) void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey[1] !== 'live' });
    was.current = unread;
  }, [unread, qc]);
  return (
    <>
      <button
        type="button"
        aria-label={unread ? `Notices, ${unread} unread` : 'Notices'}
        className="relative grid size-11 place-items-center"
        onClick={() => setOpen(true)}
      >
        <RemixIcon name="bell" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-indigo px-1 text-[11px] font-semibold leading-[18px] text-white tabular-nums">
            {badgeText(unread)}
          </span>
        )}
      </button>
      {open && <NoticesSheet slug={slug} onClose={() => setOpen(false)} />}
    </>
  );
}
