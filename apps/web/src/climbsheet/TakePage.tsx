// The "Your take" page inside the climb sheet (owner 2026-12-15): your stars and your grade opinion, the optional layer
// after a log, Kaya-style (the petal flick stays the only fast path). The approved mock-ups (halftone-map r7 to r9) have
// no such page: it is the kit's pieces (R9's star, StarIcon, on one glass track; the kit's pick-list rows, SheetRow
// `checked`) with the wording of R3/R4's DetailsSheet ("Optional. Add what you like.", Softer / As set / Harder).
// It saves through the old climb page's API (climb/useRating: PUT /api/climbs/:id/rating), and a tap shows at once: the
// answer is pending here until the server's replaces it, and a failure puts the saved one back with a line. Who may rate
// is the server's rule (ClimbRating.canRate, a live send); the climbers' average shows from 3 ratings (crowdStars).
import { useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ClimbPage, ClimbRating, RatingBody } from '@vekt/shared';
import { GRADE_OPTIONS } from '../climb/RatingPanel';
import { nextBody, optimisticMine, spreadRows } from '../climb/rating';
import { climbPageKey } from '../climb/useClimbPage';
import { useRating } from '../climb/useRating';
import { haptic } from '../design/haptics';
import { SPRING_BACK } from '../design/press';
import { RatingStars, SheetRow, SheetRows, StarIcon } from '../design/sheetKit';
import { Caption } from '../feed/glass/parts';
import { OnboardingPill } from './pages';
import { averageLine, starsText, takeLine, takeMode, voteNote, votesText, WAIT_MS, WAIT_TRIES } from './take';

const QUIET = 'text-[15px] text-[#9A99A2]';
const NOTE = 'px-8 pt-2 text-[13px] text-[#9A99A2]';

type Props = {
  climbId: string;
  page: ClimbPage | null;
  offline: boolean;
  signedIn: boolean;
  canLog: boolean;
  /** A send of this climb the phone knows about: the server's list, or one held or queued here. */
  sentHere: boolean;
  /** The set grade, as the sheet's chip writes it. */
  grade: string;
  accent: string;
};

export function TakePage({ climbId, page, offline, signedIn, canLog, sentHere, grade, accent }: Props) {
  const qc = useQueryClient();
  const mode = takeMode({ signedIn, canLog, rating: page ? page.rating : undefined, offline, sentHere, live: page?.live ?? true });

  // A send logged moments ago (here, or held by the map's flick) reaches the server a little later: ask for the climb
  // again until it says the climber may rate, a few times, then say the send is still on the phone. The first ask is at
  // once: the cached page can predate a send the server already has (the sheet was open before the map's flick).
  const [waits, setWaits] = useState(0);
  const waiting = mode.kind === 'saving' && waits < WAIT_TRIES;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      void qc.invalidateQueries({ queryKey: climbPageKey(climbId) });
      setWaits((w) => w + 1);
    }, waits === 0 ? 0 : WAIT_MS);
    return () => clearTimeout(t);
  }, [waiting, waits, qc, climbId]);

  if (mode.kind === 'open') return <TakeForm climbId={climbId} rating={mode.rating} crowd={page?.crowdStars} grade={grade} accent={accent} />;
  return (
    <div data-take={mode.kind}>
      <Caption first>Climbers’ rating</Caption>
      <div className="mt-5 flex min-h-[25px] items-center gap-3 px-8">
        {page?.crowdStars && <RatingStars kind="b" value={page.crowdStars.average} count={page.crowdStars.count} colour={accent} />}
        <p data-take-average className="text-[13px] text-[#9A99A2]">
          {averageLine(page?.crowdStars)}
        </p>
      </div>
      <div className="flex items-center gap-3 px-5 pt-5">
        <p data-take-line role={mode.kind === 'saving' ? 'status' : undefined} aria-busy={mode.kind === 'loading' || undefined} className={`${QUIET} flex-1`}>
          {takeLine(mode.kind, mode.kind === 'saving' && !waiting)}
        </p>
        {(mode.kind === 'signedOut' || mode.kind === 'finishProfile') && <OnboardingPill label={mode.kind === 'signedOut' ? 'Sign in' : 'Finish profile'} />}
      </div>
    </div>
  );
}

/** Your stars and your grade feel: each tap saves on its own, shown at once. */
function TakeForm({ climbId, rating, crowd, grade, accent }: { climbId: string; rating: ClimbRating; crowd: ClimbPage['crowdStars']; grade: string; accent: string }) {
  const qc = useQueryClient();
  const { save, error } = useRating(climbId);
  // What the last tap changed, until the server's answer is in the climb page's cache (or the save failed).
  const [pending, setPending] = useState<ClimbRating['mine'] | undefined>(undefined);
  const shown = pending === undefined ? rating.mine : pending;
  const send = (body: RatingBody) => {
    haptic('tick');
    setPending(optimisticMine(shown, body));
    void save(body).then((done) => {
      if (done === null) return; // a newer tap took over and settles it
      setPending(undefined);
      // The climbers' average (crowdStars) is on the climb page only: ask for it again with the new rating in. After a
      // failure too: an earlier tap may have saved while its answer was dropped for this one.
      void qc.invalidateQueries({ queryKey: climbPageKey(climbId) });
    });
  };
  const stars = shown?.stars ?? null;
  const vote = shown?.gradeVote ?? null;
  const spread = spreadRows(rating.grade);
  const note = voteNote(rating.grade);
  return (
    <div data-take="open">
      <p className={`${QUIET} px-5`}>Optional. Add what you like.</p>
      <Caption>Your rating</Caption>
      <div className="mt-5 px-4">
        <StarTrack stars={stars} accent={accent} onPick={(n) => send(nextBody(shown, { stars: n }))} />
      </div>
      <p data-take-average className={NOTE}>
        {averageLine(crowd)}
      </p>
      {rating.canVoteGrade && (
        <>
          <Caption>How did {grade} feel?</Caption>
          <div role="group" aria-label={`How did ${grade} feel?`}>
            <SheetRows>
              {GRADE_OPTIONS.map((o, i) => {
                const row = spread?.[i];
                return (
                  <SheetRow
                    key={o.vote}
                    title={o.label}
                    checked={vote === o.vote}
                    value={row ? votesText(row.count) : undefined}
                    onTap={() => send(nextBody(shown, { gradeVote: o.vote }))}
                    data={`grade-${o.vote}`}
                    attrs={{ 'data-grade-vote': o.vote }}
                  />
                );
              })}
            </SheetRows>
          </div>
          {note && <p className={NOTE}>{note}</p>}
        </>
      )}
      {error && (
        <p role="alert" data-rating-error className="px-5 pt-3 text-[15px]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Five stars on one glass track, filled to your rating in the zone's colour (R9's rating star). A tap on your own
 * rating clears it, as the old climb page's stars do. A star that fills springs in (motion on our own icon).
 */
function StarTrack({ stars, accent, onPick }: { stars: number | null; accent: string; onPick: (n: number) => void }) {
  const still = useReducedMotion() ?? false;
  return (
    <div role="group" aria-label="Your rating" data-take-stars={stars ?? 0} className="vekt-glass flex h-[56px] w-fit items-center rounded-full px-1.5">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = stars !== null && n <= stars;
        return (
          <button key={n} type="button" data-star={n} aria-pressed={stars === n} aria-label={starsText(n)} onClick={() => onPick(n)} className="grid size-11 cursor-pointer place-items-center rounded-full">
            <motion.span key={on ? `on-${stars}` : 'off'} className="grid place-items-center" initial={still || !on ? false : { scale: 0.55 }} animate={{ scale: 1 }} transition={SPRING_BACK}>
              <StarIcon filled={on} className={`size-[30px] ${on ? '' : 'text-white/30'}`} style={on ? { color: accent } : undefined} />
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
