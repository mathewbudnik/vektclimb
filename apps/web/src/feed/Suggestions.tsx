// Up to five climbers to follow, shown when Following has nobody in it yet (spec call 5): plain rows split by hairlines.
import type { FeedPerson } from '@vekt/shared';
import { Avatar, FollowButton, quiet } from './cards/parts';

export function Suggestions({ people }: { people: FeedPerson[] }) {
  if (people.length === 0) return null;
  return (
    <ul data-suggestions aria-label="Climbers to follow" className="flex flex-col">
      {people.map((p) => (
        <li key={p.userId} className="flex min-h-16 items-center gap-3 border-t border-hair px-4 first:border-t-0">
          <Avatar name={p.name} you={false} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold">{p.name}</span>
            {p.grade && <span className={`${quiet} tabular-nums`}>Climbs {p.grade}</span>}
          </span>
          <FollowButton person={p} />
        </li>
      ))}
    </ul>
  );
}
