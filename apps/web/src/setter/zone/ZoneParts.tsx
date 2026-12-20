// The zone page's pieces, laid out like Plastic's: the round icon buttons of the header, the ⋮ pop-up, select mode's
// top bar, the Filter / Sort / Hide Completed / N Climbs bar, and the sheets behind Filter and Strip by colours/tags.
// They show state and report taps; WallScreen decides what a tap does.
import { AnimatePresence } from 'motion/react';
import { useState, type ReactNode } from 'react';
import type { SetterColor, SetterTag } from '@vekt/shared';
import { GlassButton } from '../../design/GlassButton';
import { GlassMenu, boxOf, type GlassMenuItem } from '../../design/GlassMenu';
import { RemixIcon, type RemixName } from '../../design/remixIcons';
import { Btn, CheckRow, Rows, chip, switchInput } from '../fields';
import { Sheet } from '../Sheet';
import { Swatch } from '../Swatch';
import { tagName } from '../tags';
import { nClimbs } from '../grades';
import { ZoneIcon, type ZoneIconName } from './icons';
import { NO_FILTER, SORTS, filterCount, filterLabel, splitMenu, type Dir, type Filter, type MenuId, type MenuItem, type Sort } from './zoneList';

/** A 44px round glass icon button for the header row; pressed in, it turns light (select mode, tag mode). */
export function IconButton({ icon, label, onClick, pressed, disabled }: { icon: ZoneIconName | 'more' | 'tag'; label: string; onClick: (el: HTMLElement) => void; pressed?: boolean; disabled?: boolean }) {
  return (
    <GlassButton
      aria-haspopup={icon === 'more' ? 'menu' : undefined}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={(e) => onClick(e.currentTarget)}
      className="size-11 shrink-0 disabled:opacity-40"
      style={pressed ? { backgroundColor: '#F2F2F3', color: '#121214' } : undefined}
    >
      {icon === 'more' ? <RemixIcon name="moreVertical" className="size-[22px]" /> : icon === 'tag' ? <RemixIcon name="tag" className="size-[22px]" /> : <ZoneIcon name={icon} className="size-[22px]" />}
    </GlassButton>
  );
}

const menuIcon: Record<MenuId, RemixName> = {
  print: 'printer',
  stripColours: 'scissorsCut',
  stripTags: 'scissorsCut',
  reset: 'calendar',
  fill: 'brush',
  planned: 'calendar',
  editSet: 'edit',
  select: 'listCheck3',
  tagMode: 'tag',
  refresh: 'refresh',
  publishFinished: 'check',
  planDay: 'calendarPlus',
  wallTab: 'barChart',
  settersTab: 'group',
  tagsTab: 'tag',
  gymTab: 'barChart',
  photoTab: 'image',
  delete: 'deleteBin',
};

/**
 * The wall page's ⋮: a small pop-up by the button, as the climber side's ⋯ is (owner 2026-12-20). The day's main actions,
 * and More › for the rest in the same pop-up. `at` is the button, which gets the focus back.
 */
export function ZoneMenu({ at, items, onPick, onClose }: { at: HTMLElement | null; items: MenuItem[]; onPick: (id: MenuId) => void; onClose: () => void }) {
  const [more, setMore] = useState(false);
  if (!at && more) setMore(false);
  const { main, rest } = splitMenu(items);
  const row = (it: MenuItem): GlassMenuItem => ({ id: it.id, label: it.label, icon: menuIcon[it.id], danger: it.id === 'delete' });
  const groups = more
    ? [rest.filter((it) => it.id !== 'delete'), rest.filter((it) => it.id === 'delete')].map((g) => g.map(row))
    : [main.map(row), rest.length ? [{ id: 'more', label: 'More', icon: 'arrowRightS' as const }] : []];
  return (
    <AnimatePresence>
      {at && (
        <GlassMenu
          key={more ? 'more' : 'main'}
          from={boxOf(at)}
          align="right"
          label="More for this wall"
          groups={groups.filter((g) => g.length > 0)}
          onPick={(id) => (id === 'more' ? setMore(true) : onPick(id as MenuId))}
          onClose={() => {
            onClose();
            at.focus();
          }}
        />
      )}
    </AnimatePresence>
  );
}

/** Select mode's bar: "N selected · Select all · Deselect · ×" (Select all and Deselect as quiet glass pills), then what can be done to the picks. */
export function SelectBar({ count, total, onAll, onNone, onClose, children }: { count: number; total: number; onAll: () => void; onNone: () => void; onClose: () => void; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 bg-bg/95 px-4 py-1 backdrop-blur-md lg:px-0" role="toolbar" aria-label="Selected climbs">
      <div className="flex items-center gap-1">
        <span className="mr-auto text-[15px] font-semibold tabular-nums" role="status">
          {count} selected
        </span>
        <button type="button" className={chip} disabled={count === total} onClick={onAll}>
          Select all
        </button>
        <button type="button" className={chip} disabled={count === 0} onClick={onNone}>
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

/** Plastic's bar over the cards: Filter, Sort + Asc/Desc, Hide completed, and how many climbs show. It wraps on a phone
 *  as the gym page's bar does (GymScreen CardBar), each control whole, never a label broken over two lines. */
export function ListBar(p: { filter: Filter; onFilter: () => void; sort: Sort; onSort: (s: Sort) => void; dir: Dir; onDir: () => void; hide: boolean; onHide: (on: boolean) => void; count: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-[15px] lg:px-0">
      <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.08] px-4 font-semibold" onClick={p.onFilter} aria-label={`Filter: ${filterLabel(p.filter)}`}>
        <ZoneIcon name="filter" className="size-5 shrink-0" />
        <span className={filterCount(p.filter) ? 'text-[color:var(--setter-accent)]' : ''}>{filterLabel(p.filter)}</span>
      </button>
      <span className="flex items-center gap-1">
        <label className="sr-only" htmlFor="zone-sort">
          Sort by
        </label>
        <select id="zone-sort" className="h-11 min-h-11 rounded-full bg-white/[0.08] px-3 text-[16px] font-semibold" value={p.sort} onChange={(e) => p.onSort(e.target.value as Sort)}>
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
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <span className="text-[13px] font-semibold whitespace-nowrap text-fg-muted">Hide completed</span>
        <input type="checkbox" role="switch" aria-label="Hide completed" className={switchInput} checked={p.hide} onChange={(e) => p.onHide(e.target.checked)} />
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
        <Rows>{children}</Rows>
      </div>
    </fieldset>
  );
}

export const ColourChips = ({ ids, colors, on, toggle }: { ids: string[]; colors: Map<string, SetterColor>; on: string[]; toggle: (id: string) => void }) =>
  ids.map((id) => (
    <CheckRow key={id} title={colors.get(id)?.name ?? 'No colour'} leading={<Swatch color={colors.get(id)} />} checked={on.includes(id)} onTap={() => toggle(id)} />
  ));

export const TagChips = ({ tags, gymTags, on, toggle }: { tags: string[]; gymTags: SetterTag[]; on: string[]; toggle: (t: string) => void }) =>
  tags.map((t) => (
    <CheckRow key={t} title={tagName(gymTags, t)} checked={on.includes(t)} onTap={() => toggle(t)} />
  ));

type Choice = { value: number; label: string };

const NumberChips = ({ choices, on, toggle }: { choices: Choice[]; on: number[]; toggle: (v: number) => void }) =>
  choices.map((c) => (
    <CheckRow key={c.value} title={c.label} checked={on.includes(c.value)} onTap={() => toggle(c.value)} />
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
        <Btn className="w-full" disabled={filterCount(f) === 0} onClick={() => p.onChange(NO_FILTER)}>
          Clear filters
        </Btn>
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
            <CheckRow key={s.id} title={s.name} checked={f.setterIds.includes(s.id)} onTap={() => p.onChange({ ...f, setterIds: flip(f.setterIds, s.id) })} />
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
      <div className="h-full bg-[var(--setter-accent)] transition-[width]" style={{ width: `${Math.round((done / total) * 100)}%` }} />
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
        <Btn kind="fill" className="w-full" disabled={p.busy || p.count === 0} onClick={p.onStrip}>
          Strip {nClimbs(p.count)}
        </Btn>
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
export function CardMenu({ at, title, editable, onPick, onClose }: { at: HTMLElement | null; title: string; editable: boolean; onPick: (id: 'open' | 'strip' | 'delete') => void; onClose: () => void }) {
  const groups: GlassMenuItem[][] = [[{ id: 'open', label: 'Open climb', icon: 'arrowRightS' }]];
  if (editable) groups[0]!.push({ id: 'strip', label: 'Strip this climb', icon: 'scissorsCut' });
  if (editable) groups.push([{ id: 'delete', label: 'Delete this climb', icon: 'deleteBin', danger: true }]);
  return (
    <AnimatePresence>
      {at && (
        <GlassMenu
          from={boxOf(at)}
          align="right"
          label={`More for ${title}`}
          groups={groups}
          onPick={(id) => onPick(id as 'open' | 'strip' | 'delete')}
          onClose={() => {
            onClose();
            at.focus();
          }}
        />
      )}
    </AnimatePresence>
  );
}
