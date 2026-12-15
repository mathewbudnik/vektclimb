// The Activity tab: who sent the problem, newest first, 20 a page. Show more moves focus to the first new row.
import { useEffect, useRef } from 'react';
import { AvatarChip } from '../design/sheetKit';
import { Avatar, GYM_TZ } from '../feed/cards/parts';
import { gymToday } from '../log/checkIn';
import { showMore, tryAgain } from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { GLASS_TAP, useSprayGlass } from './glass';
import { activityEmpty, activityParts } from './socialCopy';
import { useActivity } from './useSocial';

const AUTO_PAGES = 5;
const MORE = `vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4 disabled:opacity-60 ${FOCUS_RING}`;

export function SprayActivity({ problemId }: { problemId: string }) {
  const q = useActivity(problemId);
  // Map-first: Try again and Show more are glass, not underlined text.
  const glass = useSprayGlass();
  const more = glass ? GLASS_TAP : MORE;
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const firstNew = useRef<HTMLLIElement | null>(null);
  const before = useRef<number | null>(null);
  // After Show more, focus lands on the first row that was not there before.
  useEffect(() => {
    if (before.current !== null && rows.length > before.current) firstNew.current?.focus();
    before.current = null;
  }, [rows.length]);

  // A page can come back with no rows but more behind it (left-out climbers): keep paging a few times before saying anything.
  const pages = q.data?.pages.length ?? 0;
  const keepPaging = rows.length === 0 && q.hasNextPage && pages < AUTO_PAGES;
  useEffect(() => {
    if (keepPaging && !q.isFetchingNextPage) void q.fetchNextPage();
  }, [keepPaging, pages, q.isFetchingNextPage]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isPending || keepPaging) return <p className="px-4 py-3 text-[15px] text-fg-muted" aria-busy="true">Loading</p>;
  if (q.isError)
    return (
      <div className="flex flex-col items-start px-4 py-3">
        <p role="alert" className="text-[15px]">Couldn't load the activity.</p>
        <button type="button" onClick={() => void q.refetch()} className={more}>{tryAgain}</button>
      </div>
    );
  if (rows.length === 0 && !q.hasNextPage) return <p className="px-4 py-3 text-[15px] text-fg-muted">{activityEmpty}</p>;
  const mark = before.current ?? rows.length;
  const today = gymToday(GYM_TZ);
  return (
    <div className="flex flex-col">
      <ul data-activity className="flex flex-col">
        {rows.map((a, i) => {
          const r = activityParts(a, today);
          return (
            <li key={a.id} ref={i === mark ? firstNew : undefined} tabIndex={-1} className={`flex items-center gap-3 border-t border-hair px-4 py-3 text-[15px] leading-[1.4] ${FOCUS_RING} first:border-t-0`}>
              {glass ? <AvatarChip name={r.name} size="sm" /> : <Avatar name={r.name} you={false} size={32} />}
              <p className="min-w-0 flex-1">
                <span className="font-semibold">{r.name}</span> <span>{r.what}</span>
              </p>
              <span className="shrink-0 text-[13px] text-fg-muted">{r.when}</span>
            </li>
          );
        })}
      </ul>
      {q.hasNextPage && (
        <div className="px-2">
          <button
            type="button"
            disabled={q.isFetchingNextPage}
            onClick={() => {
              before.current = rows.length;
              void q.fetchNextPage();
            }}
            className={more}
          >
            {showMore}
          </button>
        </div>
      )}
    </div>
  );
}
