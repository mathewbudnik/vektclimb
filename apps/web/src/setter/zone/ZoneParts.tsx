// The zone page's pieces, laid out like Plastic's: the round icon buttons of the header, the ⋮ sheet, select mode's
// top bar, the Filter / Sort / Hide Completed / N Climbs bar, and the sheets behind Filter and Strip by colours/tags.
// They show state and report taps; WallScreen decides what a tap does.
import type { ReactNode } from 'react';
import type { SetterColor, SetterTag } from '@vekt/shared';
import { GlassButton } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { primary, secondary } from '../SetterShell';
import { Sheet } from '../Sheet';
import { Swatch } from '../Swatch';
import { tagName } from '../tags';
import { nClimbs } from '../grades';
import { ZoneIcon, type ZoneIconName } from './icons';
import { NO_FILTER, SORTS, filterCount, filterLabel, type Dir, type Filter, type MenuId, type MenuItem, type Sort } from './zoneList';

/** A 44px round glass icon button for the header row; pressed in, it turns light (select mode, tag mode). */
export function IconButton({ icon, label, onClick, pressed, disabled }: { icon: ZoneIconName | 'more' | 'tag'; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return (
    <GlassButton
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      lens={!pressed}
      className="size-11 shrink-0 disabled:opacity-40"
      style={pressed ? { backgroundColor: '#F2F2F3', color: '#121214' } : undefined}
    >
      {icon === 'more' ? <RemixIcon name="moreVertical" className="size-[22px]" /> : icon === 'tag' ? <RemixIcon name="tag" className="size-[22px]" /> : <ZoneIcon name={icon} className="size-[22px]" />}
    </GlassButton>
  );
}

/** The kit's grouped rows (design/sheetKit.tsx SheetRows), inside a sheet's padded body. */
export const rowGroup = 'overflow-hidden rounded-[14px] bg-white/[0.06] [&>*+*]:border-t [&>*+*]:border-white/[0.08]';
/** One row in a group: a 50 px tap target with the title on the left. */
export const rowButton = 'flex min-h-[50px] w-full items-center gap-3 px-4 text-left text-[16px] active:bg-white/[0.05] disabled:opacity-40';

/** The kit's check circle at the end of a pick row (design/sheetKit.tsx SheetRow `checked`). */
export const CheckMark = ({ on }: { on: boolean }) => (
  <span aria-hidden="true" className={`ml-auto grid size-[22px] shrink-0 place-items-center rounded-full ${on ? 'bg-[#F2F2F3] text-[#121214]' : 'border border-white/25'}`}>
    {on && <RemixIcon name="check" className="size-4" />}
  </span>
);

/** A choice in a filter or strip list: a row with a check circle, one per choice (no wall of pills). */
export function CheckRow({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={rowButton}>
      {children}
      <CheckMark on={on} />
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
      <ul className={rowGroup}>
        {items.map((it) => (
          <li key={it.id}>
            <button type="button" data-menu={it.id} onClick={() => onPick(it.id)} className={rowButton}>
              <ZoneIcon name={menuIcon[it.id]} className="size-5 shrink-0 text-[#C9C8CE]" />
              {it.label}
            </button>
          </li>
        ))}
      </ul>
      {last && <div className="empty:hidden">{last}</div>}
    </Sheet>
  );
}

/** Select mode's bar: "N selected · Select All · Deselect · ×", then what can be done to the picks. */
export function SelectBar({ count, total, onAll, onNone, onClose, children }: { count: number; total: number; onAll: () => void; onNone: () => void; onClose: () => void; children?: ReactNode }) {
  const link = 'min-h-11 px-2 text-[15px] font-semibold text-[#79C1B4] disabled:opacity-40';
  return (
    <div className="sticky top-0 z-10 bg-bg/95 px-4 py-1 backdrop-blur-md lg:px-0" role="toolbar" aria-label="Selected climbs">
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
        <GlassButton aria-label="Leave select mode" className="size-11" onClick={onClose}>
          <RemixIcon name="close" className="size-5" />
        </GlassButton>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 pb-2">{children}</div>}
    </div>
  );
}

/** Apple's switch in the kit's teal, drawn after an `<input type="checkbox" role="switch" className="peer sr-only">`. The
 *  label around them needs `relative`: an sr-only input with no positioned parent stretches the page past the screen. */
export const switchLook =
  'relative h-[31px] w-[51px] shrink-0 rounded-full bg-white/[0.16] transition-colors after:absolute after:top-[2px] after:left-[2px] after:size-[27px] after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#79C1B4] peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 motion-reduce:transition-none motion-reduce:after:transition-none';

/** Plastic's bar over the cards: Filter, Sort + Asc/Desc, Hide completed, and how many climbs show. It wraps on a phone
 *  as the gym page's bar does (GymScreen CardBar): the filter and the sort on one line, the switch and the count under. */
export function ListBar(p: { filter: Filter; onFilter: () => void; sort: Sort; onSort: (s: Sort) => void; dir: Dir; onDir: () => void; hide: boolean; onHide: (on: boolean) => void; count: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-[15px] lg:px-0">
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.08] px-4 font-semibold" onClick={p.onFilter} aria-label={`Filter: ${filterLabel(p.filter)}`}>
        <ZoneIcon name="filter" className="size-5 shrink-0" />
        <span className={filterCount(p.filter) ? 'text-[#79C1B4]' : ''}>{filterLabel(p.filter)}</span>
      </button>
      <span className="flex items-center gap-1">
        <label className="sr-only" htmlFor="zone-sort">
          Sort by
        </label>
        <select id="zone-sort" className="min-h-11 rounded-full bg-white/[0.08] px-3 text-[15px] font-semibold" value={p.sort} onChange={(e) => p.onSort(e.target.value as Sort)}>
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-semibold" onClick={p.onDir} aria-label={p.dir === 'asc' ? 'Ascending. Switch to descending' : 'Descending. Switch to ascending'}>
          <ZoneIcon name={p.dir} className="size-5" />
          {p.dir === 'asc' ? 'Asc' : 'Desc'}
        </button>
      </span>
      <label className="relative flex min-h-11 cursor-pointer items-center gap-2">
        <span className="text-[13px] font-semibold whitespace-nowrap text-fg-muted">Hide completed</span>
        <input type="checkbox" role="switch" aria-label="Hide completed" className="peer sr-only" checked={p.hide} onChange={(e) => p.onHide(e.target.checked)} />
        <span aria-hidden="true" className={switchLook} />
      </label>
      <p className="ml-auto text-fg-muted" role="status">
        <span className="font-semibold tabular-nums text-fg">{p.count}</span> {p.count === 1 ? 'climb' : 'climbs'}
      </p>
    </div>
  );
}

/** A titled group of rows: the title, how many are picked, then the rows (or a control) in one rounded group. */
export function Group({ label, picked, children }: { label: string; picked?: number; children: ReactNode }) {
  return (
    <fieldset className="relative min-w-0">
      <legend className="px-1 pb-1.5 text-[13px] font-semibold text-fg-muted">{label}</legend>
      {/* On the legend's line, over the rows' right end (a fieldset's own top sits under its legend). */}
      <div className="relative">
        {picked ? <span className="absolute right-1 bottom-full pb-1.5 text-[13px] text-fg-muted tabular-nums">{picked} picked</span> : null}
        <div className={rowGroup}>{children}</div>
      </div>
    </fieldset>
  );
}

export const ColourChips = ({ ids, colors, on, toggle }: { ids: string[]; colors: Map<string, SetterColor>; on: string[]; toggle: (id: string) => void }) =>
  ids.map((id) => (
    <CheckRow key={id} on={on.includes(id)} onClick={() => toggle(id)}>
      <Swatch color={colors.get(id)} />
      {colors.get(id)?.name ?? 'No colour'}
    </CheckRow>
  ));

export const TagChips = ({ tags, gymTags, on, toggle }: { tags: string[]; gymTags: SetterTag[]; on: string[]; toggle: (t: string) => void }) =>
  tags.map((t) => (
    <CheckRow key={t} on={on.includes(t)} onClick={() => toggle(t)}>
      {tagName(gymTags, t)}
    </CheckRow>
  ));

type Choice = { value: number; label: string };

const NumberChips = ({ choices, on, toggle }: { choices: Choice[]; on: number[]; toggle: (v: number) => void }) =>
  choices.map((c) => (
    <CheckRow key={c.value} on={on.includes(c.value)} onClick={() => toggle(c.value)}>
      {c.label}
    </CheckRow>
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
          <button type="button" className={secondary} onClick={() => p.onChange(NO_FILTER)}>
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
        <Group label="Grade" picked={f.grades.length}>
          <NumberChips choices={p.grades} on={f.grades} toggle={(g) => p.onChange({ ...f, grades: flip(f.grades, g) })} />
        </Group>
      )}
      {p.colorIds.length > 0 && (
        <Group label="Colour" picked={f.colorIds.length}>
          <ColourChips ids={p.colorIds} colors={p.colors} on={f.colorIds} toggle={(id) => p.onChange({ ...f, colorIds: flip(f.colorIds, id) })} />
        </Group>
      )}
      {p.setters.length > 0 && (
        <Group label="Setter" picked={f.setterIds.length}>
          {p.setters.map((s) => (
            <CheckRow key={s.id} on={f.setterIds.includes(s.id)} onClick={() => p.onChange({ ...f, setterIds: flip(f.setterIds, s.id) })}>
              {s.name}
            </CheckRow>
          ))}
        </Group>
      )}
      {p.statuses.length > 0 && (
        <Group label="Status" picked={f.statuses.length}>
          <NumberChips choices={p.statuses} on={f.statuses} toggle={(s) => p.onChange({ ...f, statuses: flip(f.statuses, s) })} />
        </Group>
      )}
      {p.tags.length > 0 && (
        <Group label="Tag" picked={f.tags.length}>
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
    <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={label} title={label} className="h-1.5 w-full overflow-hidden bg-white/[0.08] lg:rounded-full">
      <div className="h-full bg-[#79C1B4] transition-[width]" style={{ width: `${Math.round((done / total) * 100)}%` }} />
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
  return (
    <Sheet label={`More for ${title}`} onClose={onClose}>
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className={rowGroup}>
        <button type="button" className={rowButton} onClick={onOpen}>
          Open climb
        </button>
        {editable && (
          <>
            <button type="button" className={rowButton} onClick={onStrip}>
              Strip this climb
            </button>
            <button type="button" className={`${rowButton} text-ink-vermilion-text`} onClick={onDelete}>
              Delete this climb
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
