// The map page's pieces: the round Filter button over the map (a dot while a filter is on), the filter sheet (Plastic's
// GymMapFilterModal: grade range, colours, date set, age, walls, setters, tags, benchmark, gem, then Strip by colours / by
// tags over what the filter covers), the round Sort button over a picked wall's cards and its small sheet, and the strip
// sheet. They show state and report taps; GymScreen decides what a tap does. The bar of Filter, Plan a day and ⋮ that sat
// over the map went on 2026-12-16 (owner: "Most setters won't even use 90% of these buttons").
import type { SetterColor, SetterTag, WallKind } from '@vekt/shared';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { SheetRow } from '../../design/sheetKit';
import { Btn, CheckRow, Rows, Segmented, switchInput } from '../fields';
import { Sheet } from '../Sheet';
import { gradeLabel, gradesFor, nClimbs } from '../grades';
import { ZoneIcon } from './icons';
import { ColourChips, Group, TagChips } from './ZoneParts';
import { AGE_PICKS, NO_MAP_FILTER, SORTS, mapFilterCount, mapFilterLabel, toggleId, type MapFilter, type Sort } from './zoneList';

/** A small pink dot at a round button's top right: something in what it opens is picked. */
const Dot = () => <span aria-hidden="true" data-on-dot className="!absolute top-[7px] right-[7px] z-[2] size-2 rounded-full bg-[var(--select)]" />;

/** Filter over the map: a 44 px round glass button, with a dot while a filter is on. `count` is how many climbs it leaves. */
export function MapFilterButton({ filter, count, onClick, className = '' }: { filter: MapFilter; count: number; onClick: () => void; className?: string }) {
  const on = mapFilterCount(filter) > 0;
  return (
    <GlassButton data-map-filter data-on={on || undefined} onClick={onClick} aria-label={on ? `Filter: ${mapFilterLabel(filter)}, ${count} ${count === 1 ? 'climb' : 'climbs'}` : 'Filter'} className={`size-11 shrink-0 text-fg ${className}`}>
      <RemixIcon name="filter" className="size-5" />
      {on && <Dot />}
    </GlassButton>
  );
}

const sortName = (sort: Sort) => SORTS.find((o) => o.id === sort)?.label ?? 'Left to right';

/** Sort over a picked wall's cards: a 44 px round glass button (flat on the page), its icon showing the direction. */
export function SortButton({ sort, asc, hide, onClick }: { sort: Sort; asc: boolean; hide: boolean; onClick: () => void }) {
  return (
    <GlassButton data-card-sort onClick={onClick} aria-label={`Sort: ${sortName(sort)}, ${asc ? 'ascending' : 'descending'}${hide ? ', completed hidden' : ''}`} className="setter-flat size-11 shrink-0 text-fg">
      <RemixIcon name={asc ? 'sortAsc' : 'sortDesc'} className="size-5" />
      {hide && <Dot />}
    </GlassButton>
  );
}

/** The Sort button's small sheet: the order, which way, and Hide completed. Changes apply as they're made. */
export function SortSheet(p: { sort: Sort; onSort: (s: Sort) => void; asc: boolean; onAsc: (asc: boolean) => void; hide: boolean; onHide: (on: boolean) => void; onClose: () => void }) {
  return (
    <Sheet label="Sort the climbs" onClose={p.onClose}>
      <h2 className="text-[17px] font-semibold">Sort</h2>
      <Rows name="Sort by">
        {SORTS.map((o) => (
          <CheckRow key={o.id} title={o.label} checked={p.sort === o.id} onTap={() => p.onSort(o.id)} />
        ))}
      </Rows>
      <Segmented label="Order" value={p.asc ? 'asc' : 'desc'} options={[{ value: 'asc', label: 'Ascending' }, { value: 'desc', label: 'Descending' }]} onChange={(v) => p.onAsc(v === 'asc')} />
      <label className="flex min-h-[50px] cursor-pointer items-center gap-3 rounded-[14px] bg-white/[0.06] px-4 text-[16px]">
        <span className="flex-1">Hide completed</span>
        <input type="checkbox" role="switch" aria-label="Hide completed" className={switchInput} checked={p.hide} onChange={(e) => p.onHide(e.target.checked)} />
      </label>
    </Sheet>
  );
}

const select = 'min-h-[50px] min-w-0 flex-1 bg-transparent px-2 text-[16px]';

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
      <div className="flex w-full items-center gap-2 px-2">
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
  /** Strip by colours / by tags over what the filter covers (`scope` names it); left out for a gym Plastic still runs. */
  strip?: { scope: string; onPick: (by: 'colour' | 'tag') => void };
}) {
  const f = p.filter;
  const set = (o: Partial<MapFilter>) => p.onChange({ ...f, ...o });
  return (
    <Sheet
      label="Filter the map"
      onClose={p.onClose}
      footer={
        <Btn className="w-full" disabled={mapFilterCount(f) === 0} onClick={() => p.onChange(NO_MAP_FILTER)}>
          Clear filters
        </Btn>
      }
    >
      <h2 className="text-[17px] font-semibold">Filter</h2>
      {p.kinds.includes('boulder') && <GradeRange kind="boulder" value={f.boulderGrades} onChange={(r) => set({ boulderGrades: r })} />}
      {p.kinds.includes('rope') && <GradeRange kind="rope" value={f.ropeGrades} onChange={(r) => set({ ropeGrades: r })} />}
      {p.colors.length > 0 && (
        <Group label="Colours" picked={f.colorIds.length}>
          {p.colors.map((c) => (
            <CheckRow key={c.id} title={c.name} checked={f.colorIds.includes(c.id)} onTap={() => set({ colorIds: toggleId(f.colorIds, c.id) })} />
          ))}
        </Group>
      )}
      <Group label="Date set">
        <div className="flex w-full items-center gap-2 px-2">
          <input type="date" aria-label="Set on or after" className={select} value={f.setFrom ?? ''} max={f.setTo ?? undefined} onChange={(e) => set({ setFrom: e.target.value || null })} />
          <span className="text-[15px] text-fg-muted">to</span>
          <input type="date" aria-label="Set on or before" className={select} value={f.setTo ?? ''} min={f.setFrom ?? undefined} onChange={(e) => set({ setTo: e.target.value || null })} />
        </div>
      </Group>
      <Group label="Age" picked={f.ages.length}>
        {AGE_PICKS.map((a) => (
          <CheckRow key={a.id} title={a.label} checked={f.ages.includes(a.id)} onTap={() => set({ ages: f.ages.includes(a.id) ? f.ages.filter((x) => x !== a.id) : [...f.ages, a.id] })} />
        ))}
      </Group>
      {p.walls.length > 0 && (
        <Group label="Walls" picked={f.wallIds.length}>
          {p.walls.map((w) => (
            <CheckRow key={w.id} title={w.name} checked={f.wallIds.includes(w.id)} onTap={() => set({ wallIds: toggleId(f.wallIds, w.id) })} />
          ))}
        </Group>
      )}
      {p.setters.length > 0 && (
        <Group label="Setters" picked={f.setterIds.length}>
          {p.setters.map((s) => (
            <CheckRow key={s.id} title={s.name} checked={f.setterIds.includes(s.id)} onTap={() => set({ setterIds: toggleId(f.setterIds, s.id) })} />
          ))}
        </Group>
      )}
      {p.tags.length > 0 && (
        <Group label="Tags (all of them)" picked={f.tags.length}>
          <TagChips tags={p.tags} gymTags={p.gymTags} on={f.tags} toggle={(t) => set({ tags: toggleId(f.tags, t) })} />
        </Group>
      )}
      <Group label="Marked">
        <CheckRow title="Benchmark" checked={f.benchmark} onTap={() => set({ benchmark: !f.benchmark })} />
        <CheckRow title="Gem" checked={f.gem} onTap={() => set({ gem: !f.gem })} />
      </Group>
      {p.strip && (
        <Group label={`Strip climbs on ${p.strip.scope}`}>
          <SheetRow title="Strip by colours" leading={<ZoneIcon name="strip" className="size-5 text-[#C9C8CE]" />} chevron={false} onTap={() => p.strip?.onPick('colour')} attrs={{ 'data-menu': 'stripColours' }} />
          <SheetRow title="Strip by tags" leading={<ZoneIcon name="strip" className="size-5 text-[#C9C8CE]" />} chevron={false} onTap={() => p.strip?.onPick('tag')} attrs={{ 'data-menu': 'stripTags' }} />
        </Group>
      )}
    </Sheet>
  );
}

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
        <Btn kind="fill" className="w-full" disabled={p.busy || p.count === 0} onClick={p.onStrip}>
          Strip {nClimbs(p.count)}
          {p.count > 0 && ` on ${p.walls} ${p.walls === 1 ? 'wall' : 'walls'}`}
        </Btn>
      }
    >
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <p className="text-[15px] text-fg-muted">On {p.scope}. Stripped climbs come off the climber map.</p>
      {none ? (
        <p className="text-[15px]">{p.by === 'colour' ? 'No climbs are up there.' : 'No climb up there has a tag.'}</p>
      ) : p.by === 'colour' ? (
        <Group label="Colours" picked={p.picked.length}>
          <ColourChips ids={p.colorIds} colors={p.colors} on={p.picked} toggle={p.onToggle} />
        </Group>
      ) : (
        <Group label="Tags" picked={p.picked.length}>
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
