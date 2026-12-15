// The app-bar bell: a 44 px button with an unread dot. Hidden until setup is finished: the inbox API refuses unfinished profiles.
import { Link } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { useMe } from '../session';
import { bellLabel } from './copy';
import { useInbox } from './useInbox';

export function InboxBell() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const inbox = useInbox(signedIn);
  if (!signedIn) return null;
  const unread = inbox.data?.unread ?? 0;
  return (
    <Link to="/inbox" aria-label={bellLabel(unread)} data-inbox-bell className="vekt-press relative grid size-11 place-items-center">
      <RemixIcon name="bell" className="size-6" />
      {unread > 0 && <span data-unread-dot aria-hidden="true" className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-bg bg-vermilion" />}
    </Link>
  );
}
