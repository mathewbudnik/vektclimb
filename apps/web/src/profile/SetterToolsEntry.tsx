// The way in to the setter tool from You (owner, 2026-12-11): one row, only for setter staff or owners at the gym the app
// is showing. /api/setter/me lists the gyms the account works at (owners get every gym); everyone else sees nothing.
import { Link } from '@tanstack/react-router';
import { Icon } from '../design/icons';
import { useGym } from '../gym/GymContext';
import { useSetterMe } from '../setter/api';

export function SetterToolsEntry() {
  const { slug, info } = useGym();
  const me = useSetterMe();
  if (!me.data?.gyms.some((g) => g.slug === slug)) return null;
  return (
    <Link to={`/setter/${slug}`} data-setter-entry className="vekt-press flex min-h-14 items-center gap-3 border-t border-hair">
      <span className="flex-1 text-[15px]">Setter tools</span>
      <span className="text-[15px] text-fg-muted">{info.name}</span>
      <Icon name="caretDown" className="size-5 shrink-0 -rotate-90 text-fg-muted" />
    </Link>
  );
}
