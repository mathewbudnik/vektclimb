// The way in to Projects from You: one plain row with the open count. Nothing when signed out.
import { Link } from '@tanstack/react-router';
import { RemixIcon } from '../design/remixIcons';
import { useMe } from '../session';
import { useProjects } from './useProjects';

export function ProjectsEntry() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const projects = useProjects(signedIn);
  if (!signedIn) return null;
  const open = projects.data?.open.length;
  return (
    <Link to="/projects" data-projects-entry className="vekt-press flex min-h-14 items-center gap-3 border-t border-hair">
      <span className="flex-1 text-[15px]">Projects</span>
      {open !== undefined && <span className="text-[15px] text-fg-muted tabular-nums">{open} open</span>}
      <RemixIcon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
    </Link>
  );
}
