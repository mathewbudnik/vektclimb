// The map page's pieces, as on Plastic's Map page: the filter sheet (GymMapFilterModal: grade range, colours, date set,
// age, walls, setters, tags, benchmark, gem) with Strip by colours / by tags at its foot (owner 2026-12-17, corner
// buttons: the map's ⋮ is gone, the Filter button in the corner stack opens this), and the strip sheet. They show state
// and report taps; GymScreen decides what a tap does.
import type { SetterColor, SetterTag, WallKind } from '@vekt/shared';
import { SheetRow } from '../../design/sheetKit';
import { Btn, CheckRow, Rows } from '../fields';
import { Sheet } from '../Sheet';
import { gradeLabel, gradesFor, nClimbs } from '../grades';
import { ZoneIcon } from './icons';
import { ColourChips, Group, TagChips } from './ZoneParts';
import { AGE_PICKS, NO_MAP_FILTER, mapFilterCount, toggleId, type MapFilter } from './zoneList';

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
  /** How many climbs the filter leaves on the map. */
  shown?: number;
  /** Strip by colours or tags over `scope` (the walls the filter covers, else every wall), at the sheet's foot. */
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
      <h2 className="text-[17px] font-semibold">
        Filter
        {mapFilterCount(f) > 0 && p.shown !== undefined && (
          <span className="font-normal text-fg-muted" role="status">
            {' · '}
            <span className="tabular-nums">{nClimbs(p.shown)}</span> on the map
          </span>
        )}
      </h2>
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
        <section data-map-strip aria-label="Strip" className="flex flex-col gap-2">
          <h3 className="text-[15px] font-semibold">Strip</h3>
          <p className="text-[15px] text-fg-muted">Strip climbs on {p.strip.scope}.</p>
          <Rows>
            <SheetRow title="Strip by colours" leading={<ZoneIcon name="strip" className="size-5 text-[#C9C8CE]" />} chevron={false} onTap={() => p.strip!.onPick('colour')} attrs={{ 'data-menu': 'stripColours' }} />
            <SheetRow title="Strip by tags" leading={<ZoneIcon name="strip" className="size-5 text-[#C9C8CE]" />} chevron={false} onTap={() => p.strip!.onPick('tag')} attrs={{ 'data-menu': 'stripTags' }} />
          </Rows>
        </section>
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
