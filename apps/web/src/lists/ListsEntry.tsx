// The way in to Lists from You: one plain row with the list count. Nothing when signed out.
import { Link } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { useMe } from '../session';
import { useMyLists } from './useLists';

export function ListsEntry() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const lists = useMyLists(undefined, signedIn);
  if (!signedIn) return null;
  const n = lists.data?.lists.length;
  return (
    <Link to="/lists" data-lists-entry className="vekt-press flex min-h-14 items-center gap-3 border-t border-hair">
      <span className="flex-1 text-[15px]">Lists</span>
      {n !== undefined && <span className="text-[15px] text-fg-muted tabular-nums">{n}</span>}
      <RemixIcon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
    </Link>
  );
}
