// The zone page's pieces, laid out like Plastic's: the round icon buttons of the header, the ⋮ sheet, select mode's
// top bar, the Filter / Sort / Hide Completed / N Climbs bar, and the sheets behind Filter and Strip by colours/tags.
// They show state and report taps; WallScreen decides what a tap does.
import type { ReactNode } from 'react';
import type { SetterColor, SetterTag } from '@vekt/shared';
import { pill } from '../../design/pill';
import { RemixIcon } from '../../design/remixIcons';
import { primary } from '../SetterShell';
import { Sheet } from '../Sheet';
import { Swatch } from '../Swatch';
import { tagName } from '../tags';
import { nClimbs } from '../grades';
import { ZoneIcon, type ZoneIconName } from './icons';
import { NO_FILTER, SORTS, filterCount, filterLabel, type Dir, type Filter, type MenuId, type MenuItem, type Sort } from './zoneList';

/** A 44px round icon button for the header row. */
export function IconButton({ icon, label, onClick, pressed, disabled }: { icon: ZoneIconName | 'more' | 'tag'; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg hover:bg-tile disabled:opacity-40 aria-pressed:bg-fg aria-pressed:text-bg"
    >
      {icon === 'more' ? <RemixIcon name="moreVertical" className="size-6" /> : icon === 'tag' ? <RemixIcon name="tag" className="size-6" /> : <ZoneIcon name={icon} className="size-6" />}
    </button>
  );
}

const menuIcon: Record<MenuId, ZoneIconName> = {
  print: 'print',
  stripColours: 'strip',
  stripTags: 'strip',
  reset: 'reset',
  fill: 'fill',
  planned: 'reset',
  editSet: 'edit',
};

/** Plastic's "Additional options" sheet behind ⋮. `last` (the admin's delete) sits under a rule at the end. */
export function ZoneMenu({ items, onPick, onClose, last }: { items: MenuItem[]; onPick: (id: MenuId) => void; onClose: () => void; last?: ReactNode }) {
  return (
    <Sheet label="More for this wall" onClose={onClose}>
      <h2 className="text-[17px] font-semibold">More</h2>
      <ul className="-mx-5 flex flex-col">
        {items.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              data-menu={it.id}
              onClick={() => onPick(it.id)}
              className="flex min-h-12 w-full items-center gap-4 px-5 text-left text-[16px] font-semibold hover:bg-tile"
            >
              <ZoneIcon name={menuIcon[it.id]} className="size-5 shrink-0" />
              {it.label}
            </button>
          </li>
        ))}
        {last && <li className="mt-1 border-t border-hair pt-1 empty:hidden">{last}</li>}
      </ul>
    </Sheet>
  );
}

/** Select mode's bar: "N selected · Select All · Deselect · ×", then what can be done to the picks. */
export function SelectBar({ count, total, onAll, onNone, onClose, children }: { count: number; total: number; onAll: () => void; onNone: () => void; onClose: () => void; children?: ReactNode }) {
  const link = 'min-h-11 px-2 text-[15px] font-semibold text-indigo disabled:opacity-40';
  return (
    <div className="sticky top-0 z-10 border-y border-hair bg-bg px-4 py-1 lg:px-0" role="toolbar" aria-label="Selected climbs">
      <div className="flex items-center gap-1">
        <span className="mr-auto text-[15px] font-semibold tabular-nums" role="status">
          {count} selected
        </span>
        <button type="button" className={link} disabled={count === total} onClick={onAll}>
          Select All
        </button>
        <button type="button" className={link} disabled={count === 0} onClick={onNone}>
          Deselect
        </button>
        <button type="button" aria-label="Leave select mode" className="inline-flex size-11 items-center justify-center rounded-full hover:bg-tile" onClick={onClose}>
          <RemixIcon name="close" className="size-5" />
        </button>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 pb-2">{children}</div>}
    </div>
  );
}

/** Plastic's bar over the cards: Filter, Sort + Asc/Desc, Hide Completed, and how many climbs show. */
export function ListBar(p: { filter: Filter; onFilter: () => void; sort: Sort; onSort: (s: Sort) => void; dir: Dir; onDir: () => void; hide: boolean; onHide: (on: boolean) => void; count: number }) {
  const cell = 'flex min-h-14 items-center justify-center gap-2 px-2';
  return (
    <div className="grid grid-cols-2 border-y border-hair text-[14px] sm:grid-cols-4 sm:divide-x sm:divide-hair">
      <button type="button" className={`${cell} font-semibold`} onClick={p.onFilter} aria-label={`Filter: ${filterLabel(p.filter)}`}>
        <ZoneIcon name="filter" className="size-5 shrink-0" />
        <span className={filterCount(p.filter) ? 'text-indigo' : ''}>{filterLabel(p.filter)}</span>
      </button>
      <div className={cell}>
        <label className="sr-only" htmlFor="zone-sort">
          Sort by
        </label>
        <select id="zone-sort" className="min-h-11 rounded-lg border border-hair-strong bg-bg px-2 text-[14px]" value={p.sort} onChange={(e) => p.onSort(e.target.value as Sort)}>
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="button" className="inline-flex min-h-11 items-center gap-1 px-1 font-semibold" onClick={p.onDir} aria-label={p.dir === 'asc' ? 'Ascending. Switch to descending' : 'Descending. Switch to ascending'}>
          <ZoneIcon name={p.dir} className="size-5" />
          {p.dir === 'asc' ? 'Asc' : 'Desc'}
        </button>
      </div>
      <label className={`${cell} relative cursor-pointer`}>
        <span>Hide Completed</span>
        <input type="checkbox" role="switch" aria-label="Hide Completed" className="peer sr-only" checked={p.hide} onChange={(e) => p.onHide(e.target.checked)} />
        <span aria-hidden="true" className="relative h-6 w-10 shrink-0 rounded-full bg-hair-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-bg after:shadow after:transition-transform peer-checked:bg-indigo peer-checked:after:translate-x-4 peer-focus-visible:outline peer-focus-visible:outline-2" />
      </label>
      <p className={`${cell} text-fg-muted`} role="status">
        <span className="font-semibold tabular-nums text-fg">{p.count}</span> {p.count === 1 ? 'Climb' : 'Climbs'}
      </p>
    </div>
  );
}

export const chip = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-hair-strong px-3 text-[15px] font-semibold aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1 text-[13px] font-semibold text-fg-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

export const ColourChips = ({ ids, colors, on, toggle }: { ids: string[]; colors: Map<string, SetterColor>; on: string[]; toggle: (id: string) => void }) =>
  ids.map((id) => (
    <button key={id} type="button" className={chip} aria-pressed={on.includes(id)} onClick={() => toggle(id)}>
      <Swatch color={colors.get(id)} />
      {colors.get(id)?.name.toLowerCase() ?? 'no colour'}
    </button>
  ));

export const TagChips = ({ tags, gymTags, on, toggle }: { tags: string[]; gymTags: SetterTag[]; on: string[]; toggle: (t: string) => void }) =>
  tags.map((t) => (
    <button key={t} type="button" className={chip} aria-pressed={on.includes(t)} onClick={() => toggle(t)}>
      {tagName(gymTags, t)}
    </button>
  ));

type Choice = { value: number; label: string };

const NumberChips = ({ choices, on, toggle }: { choices: Choice[]; on: number[]; toggle: (v: number) => void }) =>
  choices.map((c) => (
    <button key={c.value} type="button" className={chip} aria-pressed={on.includes(c.value)} onClick={() => toggle(c.value)}>
      {c.label}
    </button>
  ));

/** Plastic's filter order (grade, colour, setter, status), then VEKT's tag. Each lists what this set uses, plus anything already picked. */
export function FilterSheet(p: { filter: Filter; onChange: (f: Filter) => void; onClose: () => void; grades: Choice[]; statuses: Choice[]; colorIds: string[]; colors: Map<string, SetterColor>; setters: { id: string; name: string }[]; tags: string[]; gymTags: SetterTag[] }) {
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const f = p.filter;
  return (
    <Sheet
      label="Filter climbs"
      onClose={p.onClose}
      footer={
        <div className="flex gap-2">
          <button type="button" className={pill} onClick={() => p.onChange(NO_FILTER)}>
            Clear
          </button>
          <button type="button" className={`${primary} flex-1`} onClick={p.onClose}>
            Done
          </button>
        </div>
      }
    >
      <h2 className="text-[17px] font-semibold">Filter</h2>
      {p.grades.length > 0 && (
        <Group label="Grade">
          <NumberChips choices={p.grades} on={f.grades} toggle={(g) => p.onChange({ ...f, grades: flip(f.grades, g) })} />
        </Group>
      )}
      {p.colorIds.length > 0 && (
        <Group label="Colour">
          <ColourChips ids={p.colorIds} colors={p.colors} on={f.colorIds} toggle={(id) => p.onChange({ ...f, colorIds: flip(f.colorIds, id) })} />
        </Group>
      )}
      {p.setters.length > 0 && (
        <Group label="Setter">
          {p.setters.map((s) => (
            <button key={s.id} type="button" className={chip} aria-pressed={f.setterIds.includes(s.id)} onClick={() => p.onChange({ ...f, setterIds: flip(f.setterIds, s.id) })}>
              {s.name}
            </button>
          ))}
        </Group>
      )}
      {p.statuses.length > 0 && (
        <Group label="Status">
          <NumberChips choices={p.statuses} on={f.statuses} toggle={(s) => p.onChange({ ...f, statuses: flip(f.statuses, s) })} />
        </Group>
      )}
      {p.tags.length > 0 && (
        <Group label="Tag">
          <TagChips tags={p.tags} gymTags={p.gymTags} on={f.tags} toggle={(t) => p.onChange({ ...f, tags: flip(f.tags, t) })} />
        </Group>
      )}
    </Sheet>
  );
}

/** Plastic's bar along the top of the page: how much of the set is Complete. Nothing for an empty set. */
export function ProgressBar({ done, total }: { done: number; total: number }) {
  if (total === 0) return null;
  const label = `${done} of ${total} climbs complete`;
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label} title={label} className="h-1.5 w-full overflow-hidden bg-tile lg:rounded-full">
      <div className="h-full bg-indigo transition-[width]" style={{ width: `${Math.round((done / total) * 100)}%` }} />
    </div>
  );
}

/** Strip by colours or by tags: pick some, then strip every climb that has one. */
export function StripSheet(p: { by: 'colour' | 'tag'; picked: string[]; onToggle: (v: string) => void; count: number; busy: boolean; onStrip: () => void; onClose: () => void; colorIds: string[]; colors: Map<string, SetterColor>; tags: string[]; gymTags: SetterTag[] }) {
  const title = p.by === 'colour' ? 'Strip by colours' : 'Strip by tags';
  return (
    <Sheet
      label={title}
      onClose={p.onClose}
      footer={
        <button type="button" className={`${primary} w-full`} disabled={p.busy || p.count === 0} onClick={p.onStrip}>
          Strip {nClimbs(p.count)}
        </button>
      }
    >
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <p className="text-[15px] text-fg-muted">Stripped climbs come off the climber map.</p>
      {p.by === 'colour' ? (
        <Group label="Colours">
          <ColourChips ids={p.colorIds} colors={p.colors} on={p.picked} toggle={p.onToggle} />
        </Group>
      ) : p.tags.length > 0 ? (
        <Group label="Tags">
          <TagChips tags={p.tags} gymTags={p.gymTags} on={p.picked} toggle={p.onToggle} />
        </Group>
      ) : (
        <p className="text-[15px]">No climb on this set has a tag.</p>
      )}
    </Sheet>
  );
}

/** A card's ⋮: open it, or strip or delete just this one. */
export function CardMenu({ title, editable, onOpen, onStrip, onDelete, onClose }: { title: string; editable: boolean; onOpen: () => void; onStrip: () => void; onDelete: () => void; onClose: () => void }) {
  const row = 'flex min-h-12 w-full items-center px-5 text-left text-[16px] font-semibold hover:bg-tile';
  return (
    <Sheet label={`More for ${title}`} onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="-mx-5 flex flex-col">
        <button type="button" className={row} onClick={onOpen}>
          Open climb
        </button>
        {editable && (
          <>
            <button type="button" className={row} onClick={onStrip}>
              Strip this climb
            </button>
            <button type="button" className={`${row} text-ink-vermilion-text`} onClick={onDelete}>
              Delete this climb
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
