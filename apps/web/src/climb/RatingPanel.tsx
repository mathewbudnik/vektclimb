// Stars and an open grade vote on the climb page (K7). Shown to a climber with a live send of this climb. The crowd's
// numbers come from the server only after the viewer has answered that part, and only from 3 votes. Game-free.
import type { ClimbPage, ClimbRating, RatingBody } from '@vekt/shared';
import { useId, useState } from 'react';
import { nextBody, optimisticMine, spreadLine, spreadRows, starsLine, type GradeVote } from './rating';
import { useRating } from './useRating';

export const GRADE_OPTIONS: { vote: GradeVote; label: string }[] = [
  { vote: -1, label: 'Softer' },
  { vote: 0, label: 'As set' },
  { vote: 1, label: 'Harder' },
];

// Remix Icon star (Apache 2.0), line and fill; the shared icon set has none, so it lives here.
const STAR_LINE = 'M12.0006 18.26L4.94715 22.2082L6.52248 14.2799L0.587891 8.7918L8.61493 7.84006L12.0006 0.5L15.3862 7.84006L23.4132 8.7918L17.4787 14.2799L19.054 22.2082L12.0006 18.26ZM12.0006 15.968L16.2473 18.3451L15.2988 13.5717L18.8719 10.2674L14.039 9.69434L12.0006 5.27502L9.96214 9.69434L5.12921 10.2674L8.70231 13.5717L7.75383 18.3451L12.0006 15.968Z';
const STAR_FILL = 'M12.0006 18.26L4.94715 22.2082L6.52248 14.2799L0.587891 8.7918L8.61493 7.84006L12.0006 0.5L15.3862 7.84006L23.4132 8.7918L17.4787 14.2799L19.054 22.2082L12.0006 18.26Z';

export function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-7 ${on ? 'text-fg' : 'text-fg-muted'}`} fill="currentColor" aria-hidden="true">
      <path d={on ? STAR_FILL : STAR_LINE} />
    </svg>
  );
}

const note = 'text-[13px] text-fg-muted tabular-nums';
/** The line under the stars keeps its height, so the buttons below don't jump when it fills. */
const starsNote = `${note} min-h-5`;

/** The panel's markup; taps go through `onStars` / `onGrade`. `r.mine` is what shows as pressed. */
export function RatingView({
  r,
  setGrade,
  error,
  onStars,
  onGrade,
}: {
  r: ClimbRating;
  setGrade: string;
  error: string | null;
  onStars: (n: number) => void;
  onGrade: (v: GradeVote) => void;
}) {
  const stars = r.mine?.stars ?? null;
  const vote = r.mine?.gradeVote ?? null;
  const starsText = starsLine(r.stars);
  const rows = spreadRows(r.grade);
  const gradeText = spreadLine(r.grade);
  const headingId = useId();
  return (
    <section data-climb-rating aria-labelledby={headingId} className="flex flex-col gap-5 px-4 pt-5">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-[15px] font-semibold">Rate this climb</h2>
        <div role="group" aria-label="Stars" className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              data-star={n}
              aria-pressed={stars === n}
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
              onClick={() => onStars(n)}
              className="vekt-press grid min-h-11 w-11 place-items-center"
            >
              <Star on={stars !== null && n <= stars} />
            </button>
          ))}
        </div>
        <p data-rating-stars-line className={starsNote}>{starsText}</p>
      </div>
      {r.canVoteGrade && (
        <div className="flex flex-col gap-2">
          <h2 className="text-[15px] font-semibold">
            How did the grade feel? <span className="font-normal text-fg-muted">Set {setGrade}</span>
          </h2>
          <div role="group" aria-label="Grade" className="grid grid-cols-3 gap-2">
            {GRADE_OPTIONS.map((o) => (
              <button
                key={o.vote}
                type="button"
                data-grade-vote={o.vote}
                aria-pressed={vote === o.vote}
                onClick={() => onGrade(o.vote)}
                className={`vekt-press min-h-11 rounded-full border px-3 text-[15px] font-semibold ${vote === o.vote ? 'border-fg bg-fg text-bg' : 'border-hair text-fg'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {gradeText && (
            <div data-rating-spread className="flex flex-col gap-1.5 pt-1">
              <p className={rows ? 'text-[13px] font-semibold' : note}>{gradeText}</p>
              {rows?.map((row) => (
                <div key={row.key} className="flex items-center gap-2 text-[13px]">
                  <span className="w-14 shrink-0">{row.label}</span>
                  <span className="h-2 min-w-0 flex-1 rounded-full bg-tile" aria-hidden="true">
                    <span className="block h-2 rounded-full bg-fg-muted" style={{ width: `${row.pct}%` }} />
                  </span>
                  <span className="w-6 shrink-0 text-right tabular-nums text-fg-muted">{row.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" data-rating-error className="text-[15px] font-medium">{error}</p>}
    </section>
  );
}

/** Nothing for a signed-out viewer or one with no live send. */
export function RatingPanel({ p }: { p: ClimbPage }) {
  const { save, error } = useRating(p.id);
  const [pending, setPending] = useState<ClimbRating['mine'] | undefined>(undefined);
  const r = p.rating;
  if (!r || !r.canRate) return null;
  const shown: ClimbRating = pending === undefined ? r : { ...r, mine: pending };
  const send = (body: RatingBody) => {
    setPending(optimisticMine(shown.mine, body)); // pressed at once; the server's answer replaces it, a failure rolls it back
    void save(body).then((done) => {
      if (done !== null) setPending(undefined); // null: a newer tap took over and settles it
    });
  };
  return (
    <RatingView
      r={shown}
      setGrade={p.grade}
      error={error}
      onStars={(n) => send(nextBody(shown.mine, { stars: n }))}
      onGrade={(v) => send(nextBody(shown.mine, { gradeVote: v }))}
    />
  );
}
