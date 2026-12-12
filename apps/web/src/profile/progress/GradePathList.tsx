// The grade path on You (territory-core plan, step 5). Marks are words with the app's own check icon; the next step
// is the one row in the climber's colour.
import type { Pyramid } from '@vekt/shared';
import { RemixIcon } from '../../design/remixIcons';
import { FIVE, gradePath } from './gradePath';

const MARKS = [
  ['sent', 'Sent'],
  ['five', `${FIVE} sends`],
  ['flash', 'Flash'],
] as const;

export function GradePathList({ pyramid }: { pyramid: Pyramid }) {
  const rows = gradePath(pyramid);
  if (rows.length === 0) return null;
  return (
    <ol data-grade-path className="flex max-w-[560px] flex-col">
      {rows.map((r) => (
        <li
          key={r.grade}
          data-path-row={r.grade}
          data-path-next={r.next ? '' : undefined}
          className="flex min-h-[52px] items-center gap-3 border-t border-hair first:border-t-0"
        >
          <span className={`w-9 shrink-0 text-[15px] font-semibold tabular-nums ${r.next ? 'text-yours' : ''}`}>V{r.grade}</span>
          <span className="flex flex-1 flex-wrap items-center gap-1.5">
            {MARKS.map(([key, label]) => {
              const met = r.marks[key];
              return (
                <span
                  key={key}
                  data-path-mark={key}
                  data-met={met ? '' : undefined}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] ${met ? 'border-transparent bg-tile text-fg' : 'border-hair text-fg-muted'}`}
                >
                  {met && <RemixIcon name="check" className="size-3.5 text-yours" />}
                  {label}
                </span>
              );
            })}
          </span>
          {r.next && <span className="shrink-0 text-[13px] font-semibold text-yours tabular-nums">{r.next}</span>}
        </li>
      ))}
    </ol>
  );
}
