// Up to five climbers to follow, shown when Following has nobody in it yet (spec call 5).
import type { FeedPerson } from '@vekt/shared';
import { FollowButton, inkOf, num } from './cards/parts';

export function Suggestions({ people }: { people: FeedPerson[] }) {
  if (people.length === 0) return null;
  return (
    <ul data-suggestions aria-label="Climbers to follow" className="flex flex-col divide-y divide-hair rounded-xl border border-hair bg-tile px-4">
      {people.map((p) => (
        <li key={p.userId} className="flex min-h-14 items-center gap-2.5 py-1.5">
          <span className="size-8 shrink-0 rounded-full" style={{ background: inkOf(p, false) }} aria-hidden="true" />
          <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[15px] font-bold">
            <span className="truncate">{p.name}</span>
            {p.grade && <span className={`${num} shrink-0 rounded border border-fg/40 px-1 text-[11px] leading-[1.4] font-bold`}>{p.grade}</span>}
          </span>
          <FollowButton person={p} />
        </li>
      ))}
    </ul>
  );
}
