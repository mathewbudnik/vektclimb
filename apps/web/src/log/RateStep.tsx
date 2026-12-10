// The rate step: after a log, optional stars and a "how did the grade feel" vote for the run's first kept climb.
// Collapsed by default ("Rate this climb"); saved through the offline rate queue, which waits for the send to be on
// the server. The climb page is where the crowd's numbers show, not here.
import { useState } from 'react';
import type { RatingBody } from '@vekt/shared';
import { GRADE_OPTIONS, Star } from '../climb/RatingPanel';
import { rateQueue } from './rateQueue';
import { scoutTarget } from './scout';
import type { TickRun } from './TickMoment';

export type RateTarget = {
  climbId: string;
  grade: string;
  /** `stars` when the scout step has just asked the grade of this climb (the server copies that answer), else both. */
  kind: 'both' | 'stars';
};

/** The climb the run's rating belongs to: the first logged climb the server kept, or the first one while the log is queued offline. Null when none was saved. */
export function rateTarget(run: TickRun): RateTarget | null {
  const outcome = run.outcome;
  const sends = run.scoutables ?? [];
  const accepted = outcome?.status === 'synced' ? outcome.accepted : null;
  let pick = sends[0];
  if (outcome?.status === 'synced') {
    const kept = new Set(outcome.accepted.map((a) => a.clientId));
    pick = sends.find((s) => kept.has(s.clientId));
  } else if (outcome?.status !== 'queued') {
    return null;
  }
  if (!pick) return null;
  const asked = accepted ? scoutTarget(accepted, sends) : null;
  return { climbId: pick.climbId, grade: pick.grade, kind: asked?.climbId === pick.climbId ? 'stars' : 'both' };
}

const BUTTON = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';

type Saved = RatingBody;

/** Writes the rating to the offline queue, then asks it to flush. False when the queue write failed (nothing was kept). */
export async function saveRating(userId: string, climbId: string, rating: RatingBody, queue: Pick<typeof rateQueue, 'put' | 'flush'> = rateQueue): Promise<boolean> {
  try {
    await queue.put(userId, climbId, rating);
  } catch {
    return false; // no IndexedDB: the rating is not kept
  }
  void queue.flush(userId).catch(() => undefined);
  return true;
}

/** The open step: the star row and (unless stars only) the three grade options. `initial` is the saved answer being edited; tapping the chosen one again clears it. */
export function RateForm({
  kind,
  setGrade,
  initial,
  failed = false,
  onSave,
  onCancel,
}: {
  kind: RateTarget['kind'];
  setGrade: string;
  initial?: Saved;
  failed?: boolean;
  onSave: (rating: RatingBody) => void;
  onCancel: () => void;
}) {
  const [stars, setStars] = useState<RatingBody['stars']>(initial?.stars ?? null);
  const [vote, setVote] = useState<RatingBody['gradeVote']>(initial?.gradeVote ?? null);
  const hadAnswer = initial !== undefined && (initial.stars !== null || initial.gradeVote !== null);
  const canSave = stars !== null || vote !== null || hadAnswer; // an empty answer over a saved one clears it
  return (
    <form
      data-rate-form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) onSave({ stars, gradeVote: kind === 'stars' ? null : vote });
      }}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-[15px] font-semibold">Rate this climb</h2>
        <div role="group" aria-label="Stars" className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              data-star={n}
              aria-pressed={stars === n}
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
              onClick={() => setStars(stars === n ? null : (n as RatingBody['stars']))}
              className="vekt-press grid min-h-11 w-11 place-items-center"
            >
              <Star on={stars !== null && n <= stars} />
            </button>
          ))}
        </div>
      </div>
      {kind === 'both' && (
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
                onClick={() => setVote(vote === o.vote ? null : o.vote)}
                className={`vekt-press min-h-11 rounded-full border px-3 text-[15px] font-semibold ${vote === o.vote ? 'border-fg bg-fg text-bg' : 'border-hair text-fg'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {failed && (
        <p role="alert" data-rate-error className="text-[15px] font-medium">
          Couldn't save the rating
        </p>
      )}
      <div className="flex items-center gap-2">
        <button type="button" onClick={onCancel} className={`${BUTTON} ml-auto`}>
          Cancel
        </button>
        <button type="submit" disabled={!canSave} className="vekt-cta min-h-11 px-4 text-[15px] disabled:opacity-40">
          Save
        </button>
      </div>
    </form>
  );
}

export function RateStep({ run, userId }: { run: TickRun; userId: string }) {
  const target = rateTarget(run);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  /** What was saved on this climb, so Edit opens it. */
  const [saved, setSaved] = useState<Saved | undefined>(undefined);
  if (!target) return null;
  const save = async (rating: RatingBody) => {
    if (await saveRating(userId, target.climbId, rating)) {
      setSaved(rating.stars === null && rating.gradeVote === null ? undefined : rating);
      setFailed(false);
      setOpen(false);
    } else {
      setFailed(true); // the form stays open with its answers
    }
  };
  if (open) {
    return (
      <RateForm
        kind={target.kind}
        setGrade={target.grade}
        initial={saved}
        failed={failed}
        onSave={(rating) => void save(rating)}
        onCancel={() => {
          setFailed(false);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <div data-rate-step className="flex items-center">
      <button type="button" onClick={() => setOpen(true)} className={BUTTON}>
        {saved ? 'Rating saved. Edit' : 'Rate this climb'}
      </button>
    </div>
  );
}
