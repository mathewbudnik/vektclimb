// The Tags tab: how many of this set's climbs carry each tag, most used first, with a group picker as Plastic's tag
// charts have. Groups and names come from the gym's tags.
import { TAG_TYPE_NAMES, type TagType } from '@vekt/shared';
import type { TagCounts } from './tabData';

const GROUP_NAME: Record<string, string> = { terrain: 'Terrain', holds: 'Holds', movement: 'Movement' };
// The tag sheet's chip, so a picked group looks like a picked tag.
const chip = 'inline-flex min-h-11 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';
const groupName = (g: string) => TAG_TYPE_NAMES[g as TagType] ?? GROUP_NAME[g] ?? g.charAt(0).toUpperCase() + g.slice(1);

export function TagsView({ counts, group: picked, onGroup }: { counts: TagCounts; group: string; onGroup: (group: string) => void }) {
  // A group picked on another wall that this one doesn't use shows everything.
  const group = counts.groups.includes(picked) ? picked : 'all';
  if (counts.rows.length === 0) return <p className="px-4 py-6 text-[15px] text-fg-muted lg:px-0">No climb on this set has a tag yet.</p>;
  const rows = group === 'all' ? counts.rows : counts.rows.filter((r) => r.group === group);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="flex flex-col gap-3 px-4 pb-2 lg:px-0">
      <div className="flex flex-wrap gap-2" aria-label="Tag group">
        {['all', ...counts.groups].map((g) => (
          <button key={g} type="button" className={chip} aria-pressed={g === group} onClick={() => onGroup(g)}>
            {g === 'all' ? 'All' : groupName(g)}
          </button>
        ))}
      </div>
      <ul className="flex flex-col gap-2" aria-label="Climbs per tag">
        {rows.map((r) => (
          <li key={r.tag} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3">
            <span className="truncate text-[14px] capitalize">{r.label}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-tile" aria-hidden="true">
              <span className="block h-full rounded-full bg-fg" style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="text-right text-[13px] tabular-nums text-fg-muted">{r.count}</span>
          </li>
        ))}
      </ul>
      {counts.untagged > 0 && <p className="text-[13px] text-fg-muted">{counts.untagged} without a tag</p>}
    </div>
  );
}
