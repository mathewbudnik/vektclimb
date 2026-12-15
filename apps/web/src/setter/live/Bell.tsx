// The bell in the setter shell's top bar: how many notices you haven't read, and the inbox behind it.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { useUnread } from '../apiLive';
import { NoticesSheet } from './NoticesSheet';

/** "9+" past nine, so the badge stays one small pill. */
export const badgeText = (n: number) => (n > 9 ? '9+' : String(n));

export function Bell({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const unread = useUnread(slug);
  // A new notice means something changed that this screen may show (a task given to you, a stretch): read it again.
  const was = useRef(unread);
  useEffect(() => {
    if (unread > was.current) void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'setter' && q.queryKey[1] !== 'live' });
    was.current = unread;
  }, [unread, qc]);
  return (
    <>
      <GlassButton lens={false} aria-label={unread ? `Notices, ${unread} unread` : 'Notices'} className="size-11 shrink-0" onClick={() => setOpen(true)}>
        <RemixIcon name="bell" className="size-[22px]" />
        {unread > 0 && (
          // !absolute: .vekt-glass makes its children relative.
          <span aria-hidden="true" className="!absolute -top-0.5 -right-0.5 grid min-w-[18px] place-items-center rounded-full bg-vermilion px-1 text-[11px] font-semibold leading-[18px] text-white tabular-nums">
            {badgeText(unread)}
          </span>
        )}
      </GlassButton>
      {open && <NoticesSheet slug={slug} onClose={() => setOpen(false)} />}
    </>
  );
}
