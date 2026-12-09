// The Tags tab: how many of this set's climbs carry each tag, most used first, with a group picker as Plastic's tag
// charts have. The tags are the climbs' own skills for now; gym tags replace them when that table lands.
import { pill } from '../../design/pill';
import type { TagCounts } from './tabData';

const GROUP_NAME: Record<string, string> = { terrain: 'Terrain', holds: 'Holds', movement: 'Movement' };
const groupName = (g: string) => GROUP_NAME[g] ?? g.charAt(0).toUpperCase() + g.slice(1);

export function TagsView({ counts, group, onGroup }: { counts: TagCounts; group: string; onGroup: (group: string) => void }) {
  if (counts.rows.length === 0) return <p className="px-4 py-6 text-[15px] text-fg-muted lg:px-0">No climb on this set has a tag yet.</p>;
  const rows = group === 'all' ? counts.rows : counts.rows.filter((r) => r.group === group);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="flex flex-col gap-3 px-4 pb-2 lg:px-0">
      <div className="flex flex-wrap gap-2" aria-label="Tag group">
        {['all', ...counts.groups].map((g) => (
          <button key={g} type="button" className={`${pill} ${g === group ? 'bg-fg text-bg' : ''}`} aria-pressed={g === group} onClick={() => onGroup(g)}>
            {g === 'all' ? 'All' : groupName(g)}
          </button>
        ))}
      </div>
      <ul className="flex flex-col gap-2" aria-label="Climbs per tag">
        {rows.map((r) => (
          <li key={r.tag} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3">
            <span className="truncate text-[14px]">{r.label}</span>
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
