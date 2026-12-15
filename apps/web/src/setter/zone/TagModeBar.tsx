// Tag mode's bar on the zone page: the gym's live tags as chips (one scrolling row on phones, wrapped from lg up), how
// many climbs have the picked one, Done, and the line for a tap that didn't save (the bar stays on screen as the list scrolls).
import type { SetterTag } from '@vekt/shared';
import { secondary } from '../SetterShell';
import { TagBadge } from '../TagBadge';
import { BUILTIN_SETTER_TAGS, groupTags } from '../tags';

const chip = 'vekt-press inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white/[0.06] pl-2.5 pr-4 text-[15px] font-semibold text-[#D9D8DE] aria-pressed:bg-white/[0.18] aria-pressed:text-fg aria-pressed:ring-1 aria-pressed:ring-white/60 aria-pressed:ring-inset';

export function TagModeBar({ tags, picked, onPick, count, onDone, problem = null }: { tags: SetterTag[]; picked: string | null; onPick: (tag: string) => void; count: number; onDone: () => void; problem?: string | null }) {
  // Before the gym's tags load, the built-ins, as the tag sheets do.
  const live = groupTags(tags.length > 0 ? tags : BUILTIN_SETTER_TAGS).flatMap((g) => g.tags);
  return (
    <div className="sticky top-0 z-10 border-b border-white/[0.08] bg-bg py-1" role="toolbar" aria-label="Tag climbs">
      <div className="flex items-center gap-2 px-4 lg:px-0">
        <span className="mr-auto text-[15px] font-semibold tabular-nums" role="status">
          {picked === null ? 'Pick a tag, then tap the climbs that have it.' : `${count} ${count === 1 ? 'climb has' : 'climbs have'} it`}
        </span>
        <button type="button" className={secondary} onClick={onDone}>
          Done
        </button>
      </div>
      {problem && (
        <p className="px-4 pt-1 text-[15px] text-ink-vermilion-text lg:px-0" role="alert">
          {problem}
        </p>
      )}
      <div className="flex gap-2 overflow-x-auto px-4 py-2 lg:flex-wrap lg:overflow-visible lg:px-0">
        {live.map((t) => (
          <button key={t.key} type="button" aria-pressed={picked === t.key} onClick={() => onPick(t.key)} className={chip}>
            <TagBadge tag={t} size="size-6" />
            {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}
