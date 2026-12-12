// With the game off there is no tick moment, but the optional tag step still opens after a log: a plain panel
// over the map with the tag rows and Done. No XP, gauge, helix or wall-change text.
import type { LogOutcome } from './useLogQueue';
import { NoteStep } from './NoteStep';
import { RateStep } from './RateStep';
import { TagStep } from './TagStep';
import type { TickRun } from './TickMoment';

/** The run to tag, once the log is saved or queued offline (a failed log is not tagged). Null otherwise. */
export function tagRunFor(run: TickRun, outcome: LogOutcome): TickRun | null {
  return outcome.status === 'synced' || outcome.status === 'queued' ? { ...run, outcome } : null;
}

/** `tagsOnly`: the climb page's Log send sheet has already asked for the note and the rating, so only the tags are left. */
export function TagOnly({ run, userId, onDone, tagsOnly = false }: { run: TickRun; userId: string; onDone: () => void; tagsOnly?: boolean }) {
  const accepted = run.outcome?.status === 'synced' ? run.outcome.accepted : null;
  return (
    <div
      role="dialog"
      aria-label={`Tag ${run.wallName}`}
      data-tag-only
      className="absolute inset-x-0 bottom-0 z-40 flex max-h-[calc(100dvh-3.5rem)] flex-col gap-4 overflow-y-auto border-t border-hair-strong bg-tile px-4 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:left-auto lg:w-[440px] lg:border-t-0 lg:border-l lg:px-6"
    >
      <TagStep run={run} accepted={accepted} userId={userId} onDone={tagsOnly ? onDone : () => {}} />
      {!tagsOnly && <NoteStep run={run} userId={userId} />}
      {!tagsOnly && <RateStep run={run} userId={userId} />}
      <button type="button" onClick={onDone} className="vekt-cta h-12 w-full shrink-0 text-[15px]">
        Done
      </button>
    </div>
  );
}
