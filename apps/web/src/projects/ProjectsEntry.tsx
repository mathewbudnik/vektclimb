// The way in to Projects from You: one plain row with the open count. Nothing when signed out.
import { Link } from '@tanstack/react-router';
import { Icon } from '../design/icons';
import { useMe } from '../session';
import { useProjects } from './useProjects';

export function ProjectsEntry() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const projects = useProjects(signedIn);
  if (!signedIn) return null;
  const open = projects.data?.open.length;
  return (
    <Link to="/projects" data-projects-entry className="vekt-press flex min-h-14 items-center gap-3 border-t border-hair-strong py-3">
      <span className="flex-1 text-[17px] font-semibold">Projects</span>
      {open !== undefined && <span className="text-[15px] text-fg-muted tabular-nums">{open} open</span>}
      <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
    </Link>
  );
}
