// The map page's pieces, as on Plastic's Map page: the bar over the map (Filter, how many climbs show, ⋮), the filter
// sheet (GymMapFilterModal: grade range, colours, date set, age, walls, setters, tags, benchmark, gem), and the ⋮ sheet with
// Strip by colours / by tags. They show state and report taps; GymScreen decides what a tap does.
import type { ReactNode } from 'react';
import type { SetterColor, SetterTag, WallKind } from '@vekt/shared';
import { pill } from '../../design/pill';
import { RemixIcon } from '../../design/remixIcons';
import { primary } from '../SetterShell';
import { Sheet } from '../Sheet';
import { gradeLabel, gradesFor, nClimbs } from '../grades';
import { ZoneIcon } from './icons';
import { ColourChips, Group, TagChips, chip } from './ZoneParts';
import { AGE_PICKS, NO_MAP_FILTER, mapFilterCount, mapFilterLabel, toggleId, type MapFilter } from './zoneList';

/** The row over the map: Filter with its state, the climbs it leaves, then whatever the page adds (Plan a day, ⋮). */
export function MapBar({ filter, count, onFilter, children }: { filter: MapFilter; count: number; onFilter: () => void; children?: ReactNode }) {
  const on = mapFilterCount(filter) > 0;
  return (
    <div className="flex items-center gap-1 whitespace-nowrap border-b border-hair px-2 py-2 lg:gap-2 lg:px-8">
      <button type="button" onClick={onFilter} aria-label={`Filter: ${mapFilterLabel(filter)}`} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-2 text-[14px] font-semibold hover:bg-tile">
        <ZoneIcon name="filter" className="size-5 shrink-0" />
        <span className={on ? 'text-indigo' : ''}>{mapFilterLabel(filter)}</span>
      </button>
      {on && (
        <span className="min-w-0 truncate text-[14px] text-fg-muted" role="status">
          <span className="font-semibold tabular-nums text-fg">{count}</span> {count === 1 ? 'Climb' : 'Climbs'}
        </span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1">{children}</span>
    </div>
  );
}

const select = 'min-h-11 flex-1 rounded-lg border border-hair-strong bg-bg px-2 text-[15px]';

/** From / To selects over one kind's grades; "Any" at either end leaves that end open. */
function GradeRange({ kind, value, onChange }: { kind: WallKind; value: [number, number] | null; onChange: (r: [number, number] | null) => void }) {
  const grades = gradesFor(kind);
  const lo = grades[0]!;
  const hi = grades[grades.length - 1]!;
  const set = (from: number | null, to: number | null) => onChange(from === null && to === null ? null : [from ?? lo, to ?? hi]);
  const from = value && value[0] !== lo ? value[0] : null;
  const to = value && value[1] !== hi ? value[1] : null;
  const label = kind === 'rope' ? 'Rope grade' : 'Boulder grade';
  const opts = grades.map((g) => (
    <option key={g} value={g}>
      {gradeLabel(g, kind)}
    </option>
  ));
  return (
    <Group label={label}>
      <div className="flex w-full items-center gap-2">
        <select aria-label={`${label} from`} className={select} value={from ?? ''} onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value), to)}>
          <option value="">Any</option>
          {opts}
        </select>
        <span className="text-[15px] text-fg-muted">to</span>
        <select aria-label={`${label} to`} className={select} value={to ?? ''} onChange={(e) => set(from, e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Any</option>
          {opts}
        </select>
      </div>
    </Group>
  );
}

const Toggle = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={chip} aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);

/**
 * Plastic's map filter, in its order. Each list shows what the gym's climbs use plus anything already picked, so a pick
 * never disappears while it still filters. Changes apply as they're made; Clear takes everything off.
 */
export function MapFilterSheet(p: {
  filter: MapFilter;
  onChange: (f: MapFilter) => void;
  onClose: () => void;
  kinds: WallKind[];
  walls: { id: string; name: string }[];
  colors: { id: string; name: string }[];
  setters: { id: string; name: string }[];
  tags: string[];
  gymTags: SetterTag[];
}) {
  const f = p.filter;
  const set = (o: Partial<MapFilter>) => p.onChange({ ...f, ...o });
  return (
    <Sheet
      label="Filter the map"
      onClose={p.onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={pill} onClick={() => p.onChange(NO_MAP_FILTER)}>
            Clear
          </button>
          <button type="button" className={`${primary} flex-1`} onClick={p.onClose}>
            Done
          </button>
        </div>
      }
    >
      <h2 className="text-[17px] font-semibold">Filter</h2>
      {p.kinds.includes('boulder') && <GradeRange kind="boulder" value={f.boulderGrades} onChange={(r) => set({ boulderGrades: r })} />}
      {p.kinds.includes('rope') && <GradeRange kind="rope" value={f.ropeGrades} onChange={(r) => set({ ropeGrades: r })} />}
      {p.colors.length > 0 && (
        <Group label="Colours">
          {p.colors.map((c) => (
            <Toggle key={c.id} on={f.colorIds.includes(c.id)} onClick={() => set({ colorIds: toggleId(f.colorIds, c.id) })}>
              {c.name}
            </Toggle>
          ))}
        </Group>
      )}
      <Group label="Date set">
        <div className="flex w-full items-center gap-2">
          <input type="date" aria-label="Set on or after" className={select} value={f.setFrom ?? ''} max={f.setTo ?? undefined} onChange={(e) => set({ setFrom: e.target.value || null })} />
          <span className="text-[15px] text-fg-muted">to</span>
          <input type="date" aria-label="Set on or before" className={select} value={f.setTo ?? ''} min={f.setFrom ?? undefined} onChange={(e) => set({ setTo: e.target.value || null })} />
        </div>
      </Group>
      <Group label="Age">
        {AGE_PICKS.map((a) => (
          <Toggle key={a.id} on={f.ages.includes(a.id)} onClick={() => set({ ages: f.ages.includes(a.id) ? f.ages.filter((x) => x !== a.id) : [...f.ages, a.id] })}>
            {a.label}
          </Toggle>
        ))}
      </Group>
      {p.walls.length > 0 && (
        <Group label="Walls">
          {p.walls.map((w) => (
            <Toggle key={w.id} on={f.wallIds.includes(w.id)} onClick={() => set({ wallIds: toggleId(f.wallIds, w.id) })}>
              {w.name}
            </Toggle>
          ))}
        </Group>
      )}
      {p.setters.length > 0 && (
        <Group label="Setters">
          {p.setters.map((s) => (
            <Toggle key={s.id} on={f.setterIds.includes(s.id)} onClick={() => set({ setterIds: toggleId(f.setterIds, s.id) })}>
              {s.name}
            </Toggle>
          ))}
        </Group>
      )}
      {p.tags.length > 0 && (
        <Group label="Tags (all of them)">
          <TagChips tags={p.tags} gymTags={p.gymTags} on={f.tags} toggle={(t) => set({ tags: toggleId(f.tags, t) })} />
        </Group>
      )}
      <Group label="Marked">
        <Toggle on={f.benchmark} onClick={() => set({ benchmark: !f.benchmark })}>
          Benchmark
        </Toggle>
        <Toggle on={f.gem} onClick={() => set({ gem: !f.gem })}>
          Gem
        </Toggle>
      </Group>
    </Sheet>
  );
}

/** The map's ⋮: Strip by colours or by tags, over the walls the filter covers (every wall while it's off). */
export function MapMenu({ scope, onPick, onClose }: { scope: string; onPick: (by: 'colour' | 'tag') => void; onClose: () => void }) {
  const row = 'flex min-h-12 w-full items-center gap-4 px-5 text-left text-[16px] font-semibold hover:bg-tile';
  return (
    <Sheet label="More for the map" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">More</h2>
      <p className="text-[15px] text-fg-muted">Strip climbs on {scope}.</p>
      <div className="-mx-5 flex flex-col">
        <button type="button" data-menu="stripColours" className={row} onClick={() => onPick('colour')}>
          <ZoneIcon name="strip" className="size-5 shrink-0" />
          Strip by colours
        </button>
        <button type="button" data-menu="stripTags" className={row} onClick={() => onPick('tag')}>
          <ZoneIcon name="strip" className="size-5 shrink-0" />
          Strip by tags
        </button>
      </div>
    </Sheet>
  );
}

/** The ⋮ button for the map bar. */
export const MoreButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" aria-label="More for the map" title="More" onClick={onClick} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-tile">
    <RemixIcon name="moreVertical" className="size-6" />
  </button>
);

/** Strip by colours or tags from the map: pick some, see how many climbs on how many walls, then strip them. */
export function MapStripSheet(p: {
  by: 'colour' | 'tag';
  scope: string;
  picked: string[];
  onToggle: (v: string) => void;
  count: number;
  walls: number;
  busy: boolean;
  failed: boolean;
  onStrip: () => void;
  onClose: () => void;
  colorIds: string[];
  colors: Map<string, SetterColor>;
  tags: string[];
  gymTags: SetterTag[];
}) {
  const title = p.by === 'colour' ? 'Strip by colours' : 'Strip by tags';
  const none = p.by === 'colour' ? p.colorIds.length === 0 : p.tags.length === 0;
  return (
    <Sheet
      label={title}
      onClose={p.onClose}
      footer={
        <button type="button" className={`${primary} w-full`} disabled={p.busy || p.count === 0} onClick={p.onStrip}>
          Strip {nClimbs(p.count)}
          {p.count > 0 && ` on ${p.walls} ${p.walls === 1 ? 'wall' : 'walls'}`}
        </button>
      }
    >
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <p className="text-[15px] text-fg-muted">On {p.scope}. Stripped climbs come off the climber map.</p>
      {none ? (
        <p className="text-[15px]">{p.by === 'colour' ? 'No climbs are up there.' : 'No climb up there has a tag.'}</p>
      ) : p.by === 'colour' ? (
        <Group label="Colours">
          <ColourChips ids={p.colorIds} colors={p.colors} on={p.picked} toggle={p.onToggle} />
        </Group>
      ) : (
        <Group label="Tags">
          <TagChips tags={p.tags} gymTags={p.gymTags} on={p.picked} toggle={p.onToggle} />
        </Group>
      )}
      {p.failed && (
        <p className="text-[15px] text-ink-vermilion-text" role="alert">
          Some climbs didn’t strip. Check the map and try again.
        </p>
      )}
    </Sheet>
  );
}
