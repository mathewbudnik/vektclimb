// You: the grade path (all time: what's sent, 5 sends and flashed per grade, and the next step), the grade pyramid (flash vs sent after tries, over 30 days / 3 months / all time) and personal bests.
import type { Progress, Pyramid } from '@vekt/shared';
import { useState } from 'react';
import { bestRows } from './copy';
import { GradePathList } from './GradePathList';
import './progress.css';
import { useProgress } from './useProgress';

const note = 'text-[15px] leading-[1.4] text-fg-muted';
// The Strava pass's section: the 8 px tile band above it, then a sentence-case header.
const header = 'flex flex-col gap-2 border-t-8 border-tile px-4 pt-4 pb-4';

const RANGES = [
  { id: 'd30', label: '30 days', empty: 'No sends in the last 30 days.' },
  { id: 'd90', label: '3 months', empty: 'No sends in the last 3 months.' },
  { id: 'all', label: 'All time', empty: '' },
] as const;
type RangeId = (typeof RANGES)[number]['id'];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function PyramidView({ p }: { p: Pyramid }) {
  const max = Math.max(1, ...p.rows.map((r) => r.sends));
  const stats = [
    ['Climbs sent', String(p.sends)],
    ['Flashed', String(p.flashes)],
    ['Hardest', p.hardest === null ? '–' : `V${p.hardest}`],
  ] as const;
  return (
    <>
      <dl className="grid grid-cols-3 gap-3 pt-2">
        {stats.map(([label, v]) => (
          <div key={label} className="flex flex-col">
            <dt className="text-[13px] text-fg-muted">{label}</dt>
            <dd className="text-[22px] leading-tight font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-4 pt-1 text-[13px] text-fg-muted">
        <span className="flex items-center gap-1.5">
          <i aria-hidden className="inline-block size-2.5 rounded-[2px]" style={{ background: 'var(--pyr-flash)' }} />
          Flash
        </span>
        <span className="flex items-center gap-1.5">
          <i aria-hidden className="inline-block size-2.5 rounded-[2px]" style={{ background: 'var(--pyr-send)' }} />
          Sent after tries
        </span>
      </div>
      <ul data-pyramid className="flex flex-col">
        {p.rows.map((r) => {
          const after = r.sends - r.flashes;
          return (
            <li
              key={r.grade}
              data-pyramid-row={r.grade}
              aria-label={`V${r.grade}: ${plural(r.sends, 'send')}, ${r.flashes} flashed`}
              className="grid h-[30px] grid-cols-[32px_1fr_28px] items-center gap-2.5"
            >
              <span aria-hidden className="text-[13px] text-fg-muted">V{r.grade}</span>
              <span aria-hidden className="flex h-4 gap-0.5">
                {r.flashes > 0 && <span className={`h-full ${after > 0 ? '' : 'rounded-r-[4px]'}`} style={{ width: `${(r.flashes / max) * 100}%`, background: 'var(--pyr-flash)' }} />}
                {after > 0 && <span className="h-full rounded-r-[4px]" style={{ width: `${(after / max) * 100}%`, background: 'var(--pyr-send)' }} />}
              </span>
              <span aria-hidden className="text-right text-[13px] text-fg tabular-nums">{r.sends}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The range tabs (30 days / 3 months / all time, 3 months first) over one pyramid. Shared by You and the climber page. */
export function PyramidTabs({ pyramid }: { pyramid: Progress['pyramid'] }) {
  const [range, setRange] = useState<RangeId>('d90');
  const p = pyramid[range];
  return (
    <>
      <div role="tablist" aria-label="Range" className="flex border-b border-hair">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="tab"
            aria-selected={range === r.id}
            onClick={() => setRange(r.id)}
            className={`vekt-press -mb-px min-h-11 flex-1 border-b-2 text-[15px] ${range === r.id ? 'border-yours font-medium text-fg' : 'border-transparent text-fg-muted'}`}
          >
            {r.label}
          </button>
        ))}
      </div>
      {p.sends === 0 ? <p className="pt-2 text-[15px] leading-[1.4]">{RANGES.find((r) => r.id === range)?.empty}</p> : <PyramidView p={p} />}
    </>
  );
}

export function ProgressSection({ enabled }: { enabled: boolean }) {
  const q = useProgress(enabled);
  const data = q.data;
  const none = data && data.pyramid.all.sends === 0;
  const rows = data ? bestRows(data.bests, data.currentRun) : [];
  return (
    <div data-progress className="lg:grid lg:grid-cols-12">
      {data && !none && !q.isError && (
        <section aria-label="Grade path" className={`${header} lg:col-span-12`}>
          <h2 className="text-[15px] font-semibold">Grade path</h2>
          <GradePathList pyramid={data.pyramid.all} />
        </section>
      )}
      <section aria-label="Grade pyramid" className={`${header} lg:col-span-7`}>
        <h2 className="text-[15px] font-semibold">Grade pyramid</h2>
        {q.isError ? (
          <div role="alert" data-progress-error className="flex flex-col items-start gap-2">
            <p className="text-[15px] leading-[1.4]">Couldn't load your progress.</p>
            <button type="button" onClick={() => void q.refetch()} className="vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4">
              Retry
            </button>
          </div>
        ) : !data ? (
          <p className={note} aria-busy="true">Reading your progress.</p>
        ) : none ? (
          <p className="text-[15px] leading-[1.4]">No sends yet. Log a climb and your pyramid starts here.</p>
        ) : (
          <PyramidTabs pyramid={data.pyramid} />
        )}
      </section>
      <section aria-label="Personal bests" className={`${header} lg:col-span-5`}>
        <h2 className="text-[15px] font-semibold">Personal bests</h2>
        {rows.length > 0 ? (
          <ul data-bests>
            {rows.map((r) => (
              <li key={r.key} data-best={r.key} className="flex min-h-[60px] items-center gap-3 border-t border-hair first:border-t-0">
                <div className="flex flex-1 flex-col">
                  <span className="text-[15px]">{r.label}</span>
                  <span className="text-[13px] text-fg-muted">{r.meta}</span>
                </div>
                <span className="text-[17px] font-semibold tabular-nums">{r.value}</span>
              </li>
            ))}
          </ul>
        ) : data ? (
          <p className={note}>None yet.</p>
        ) : null}
      </section>
    </div>
  );
}
