// The Activity tab: who sent the problem, newest first, 20 a page. Show more moves focus to the first new row.
import { useEffect, useRef } from 'react';
import { showMore, tryAgain } from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { activityEmpty, activityRow } from './socialCopy';
import { useActivity } from './useSocial';

const MORE = `vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4 disabled:opacity-60 ${FOCUS_RING}`;

export function SprayActivity({ problemId }: { problemId: string }) {
  const q = useActivity(problemId);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const firstNew = useRef<HTMLLIElement | null>(null);
  const before = useRef<number | null>(null);
  // After Show more, focus lands on the first row that was not there before.
  useEffect(() => {
    if (before.current !== null && rows.length > before.current) firstNew.current?.focus();
    before.current = null;
  }, [rows.length]);

  if (q.isPending) return <p className="px-4 py-3 text-[15px] text-fg-muted" aria-busy="true">Loading</p>;
  if (q.isError)
    return (
      <div className="flex flex-col items-start px-4 py-3">
        <p role="alert" className="text-[15px]">Couldn't load the activity.</p>
        <button type="button" onClick={() => void q.refetch()} className={MORE}>{tryAgain}</button>
      </div>
    );
  if (rows.length === 0) return <p className="px-4 py-3 text-[15px] text-fg-muted">{activityEmpty}</p>;
  const mark = before.current ?? rows.length;
  return (
    <div className="flex flex-col">
      <ul data-activity className="flex flex-col">
        {rows.map((a, i) => (
          <li key={a.id} ref={i === mark ? firstNew : undefined} tabIndex={-1} className="border-t border-hair px-4 py-3 text-[15px] leading-[1.4] outline-hidden first:border-t-0">
            {activityRow(a)}
          </li>
        ))}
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
            className={MORE}
          >
            {showMore}
          </button>
        </div>
      )}
    </div>
  );
}
