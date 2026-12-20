// The climb page's Comments & ratings row, read-only: what climbers already give on the live climb (VEKT has no climber
// comments or star ratings). Counts only, from the gym feedback list, which holds live climbs only: a setter climb with
// no entry is not published yet.
import type { FeedbackClimb } from '@vekt/shared';
import { useFeedback } from '../apiData';
import { leanLine } from '../data/FeedbackTab';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const muted = 'text-[15px] text-fg-muted';

function Counts({ c }: { c: FeedbackClimb }) {
  const { easier, asSet, harder } = c.votes;
  const reactions = Object.values(c.reactions).reduce((a, b) => a + b, 0);
  const line = [plural(c.sends, 'send'), plural(c.tries, 'try', 'tries'), reactions ? plural(reactions, 'reaction') : null].filter(Boolean).join(' · ');
  // the vote words and the lean line are Reports → Feedback's
  return (
    <div className="flex flex-col gap-1 text-[15px]">
      <p>{line}</p>
      {easier + asSet + harder > 0 ? (
        <>
          <p className="text-fg-muted">Easier {easier} · As set {asSet} · Harder {harder}</p>
          <p className="text-fg-muted">{leanLine(c)}</p>
        </>
      ) : (
        <p className="text-fg-muted">No grade votes yet</p>
      )}
    </div>
  );
}

/** `climbId` is the setter climb's id. A stripped climb has no row: it came off the wall, so "published" would mislead. */
export function FeedbackRow({ slug, climbId, stripped = false }: { slug: string; climbId: string; stripped?: boolean }) {
  const feedback = useFeedback(slug, false);
  if (stripped) return null;
  const entry = feedback.data?.climbs.find((c) => c.setterClimbId === climbId);
  const empty = !!entry && entry.sends + entry.tries + entry.votes.easier + entry.votes.asSet + entry.votes.harder === 0;
  return (
    <div className="flex flex-col gap-1 rounded-[14px] bg-white/[0.06] px-4 py-3">
      <span className="text-[16px]">Comments &amp; ratings</span>
      {feedback.isError || (feedback.isPaused && !feedback.data) ? (
        <p className={muted}>Couldn’t load climber feedback.</p>
      ) : !feedback.data ? (
        <p className={muted}>Loading…</p>
      ) : !entry ? (
        <p className={muted}>Climbers see this climb once it’s published.</p>
      ) : empty ? (
        <p className={muted}>No sends or grade votes yet.</p>
      ) : (
        <Counts c={entry} />
      )}
    </div>
  );
}
