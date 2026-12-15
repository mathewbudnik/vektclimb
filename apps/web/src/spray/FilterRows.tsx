// The filter sheet in the map-first look (owner 2026-12-13: no walls of pills; a row with a summary opens its check list).
// Each choice is a kit row (design/sheetKit.tsx) that says what is picked; a tap opens its options below it as check rows.
// The on/off choices are the one glass switch (settings/rows.tsx SwitchRow). Clear filters and Show N stay at the foot.
// BrowseFilterSheet.tsx owns the draft and the count; this file only draws it.
import { MAX_BOULDER_GRADE, SETTER_TAGS, SPRAY_BROWSE_SORTS, SPRAY_BROWSE_TAGS_MAX, SPRAY_FOOT_RULES, gradeLabelOf } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { rowLight, SheetRow, SheetRows } from '../design/sheetKit';
import { SwitchRow } from '../settings/rows';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { anyList, benchRow, clearFilters, clearHold, holdRow, inListRow, mineOnly, savedRow, showCount, sortLabel, sortLabels } from './browseCopy';
import { clearedBrowse, setGrade, type BrowseState } from './browseFilter';
import { stylesMax } from './problemsCopy';
import { likedOnly, sentFilters, yourClimbing } from './socialCopy';

const GRADES = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, i) => i);
const G = (g: number) => gradeLabelOf(g, 'boulder');

/** "Any", "V2 to V6", "V2 and up" or "Up to V6"; ", no V?" when ungraded problems are left out of a range. */
export function gradeSummary(s: Pick<BrowseState, 'gmin' | 'gmax' | 'vq'>): string {
  const range = s.gmin === null && s.gmax === null ? 'Any' : s.gmin !== null && s.gmax !== null ? (s.gmin === s.gmax ? G(s.gmin) : `${G(s.gmin)} to ${G(s.gmax)}`) : s.gmin !== null ? `${G(s.gmin)} and up` : `Up to ${G(s.gmax!)}`;
  return s.vq ? range : `${range}, no V?`;
}

/** One choice: its name and what is picked; open, its options as rows under it. Opening one closes the others. */
export function Pick({ title, summary, open, onToggle, data, children }: { title: string; summary: string; open: boolean; onToggle: () => void; data: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <SheetRows>
        <button type="button" data-row={data} aria-expanded={open} onClick={onToggle} {...rowLight} className="vekt-glass-row flex h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left active:bg-white/[0.05]">
          <span className="shrink-0 text-[16px]">{title}</span>
          <span className="min-w-0 flex-1 truncate text-right text-[15px] text-[#9A99A2]">{summary}</span>
          <RemixIcon name="arrowRightS" className={`size-5 shrink-0 text-[#6F6E76] motion-safe:transition-transform motion-safe:duration-200 ${open ? 'rotate-90' : ''}`} />
        </button>
        {open && children}
      </SheetRows>
    </div>
  );
}

/** A picked-one-of-many option: the kit's check row, read out as a radio. */
export const Radio = ({ title, on, onTap, data, attrs }: { title: string; on: boolean; onTap: () => void; data: string; attrs?: Record<string, string | undefined> }) => (
  <SheetRow title={title} checked={on} onTap={onTap} data={data} attrs={{ role: 'radio', 'aria-checked': on, 'aria-pressed': undefined, ...attrs }} />
);

/** A row whose value is a native picker (the phone's own wheel): a grade or a list. */
export function SelectRow({ label, value, options, onChange, data, attrs }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; data: string; attrs?: Record<`data-${string}`, string> }) {
  return (
    <label data-row={data} className="flex h-[50px] cursor-pointer items-center gap-3 px-4">
      <span className="flex-1 text-[16px]">{label}</span>
      <select aria-label={label} {...attrs} value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[60%] cursor-pointer appearance-none rounded-md bg-transparent text-right text-[15px] text-[#9A99A2] outline-none focus-visible:ring-2 focus-visible:ring-white/40">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <RemixIcon name="caretDown" className="size-4 shrink-0 text-[#6F6E76]" />
    </label>
  );
}

type Props = {
  draft: BrowseState;
  change: (next: BrowseState) => void;
  presets: { id: string; label: string }[];
  /** A hold can be picked from the photo (S6); without one the sheet has no hold row. */
  canPickHold: boolean;
  onPickHold: () => void;
  lists?: { gym: { id: string; name: string }[]; mine: { id: string; name: string }[] };
  mineRow: boolean;
  count: number | null;
  onApply: (s: BrowseState) => void;
};

export function FilterRows({ draft, change, presets, canPickHold, onPickHold, lists, mineRow, count, onApply }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));
  const full = draft.tags.length >= SPRAY_BROWSE_TAGS_MAX;
  const foot: { id: string; value: string | null; label: string }[] = [
    { id: 'no-rule', value: null, label: 'Any rule' },
    ...Object.entries(SPRAY_FOOT_RULES).map(([key, label]) => ({ id: `builtin:${key}`, value: key, label })),
    ...presets.map((p) => ({ id: `preset:${p.id}`, value: `p:${p.id}`, label: p.label })),
  ];
  const gradeOptions = [{ value: '', label: 'Any' }, ...GRADES.map((g) => ({ value: String(g), label: G(g) }))];
  const num = (v: string): number | null => (v === '' ? null : Number(v));
  const allLists = lists ? [...lists.gym, ...lists.mine] : [];
  return (
    <div data-filter-rows className="-mx-4 -mt-4 flex flex-col">
      {mineRow && (
        <SheetRows>
          <SwitchRow label={mineOnly} on={draft.view === 'mine'} onToggle={() => change({ ...draft, view: draft.view === 'mine' ? 'all' : 'mine' })} data="mine" />
        </SheetRows>
      )}
      {draft.view !== 'mine' && (
        <Pick title={sortLabel} summary={sortLabels[draft.sort]} open={open === 'sort'} onToggle={() => toggle('sort')} data="sort">
          {SPRAY_BROWSE_SORTS.map((s) => (
            <Radio key={s} title={sortLabels[s]} on={draft.sort === s} onTap={() => change({ ...draft, sort: s })} data={`sort-${s}`} />
          ))}
        </Pick>
      )}
      <Pick title="Grade" summary={gradeSummary(draft)} open={open === 'grade'} onToggle={() => toggle('grade')} data="grade">
        <SelectRow label="From" value={draft.gmin === null ? '' : String(draft.gmin)} options={gradeOptions} onChange={(v) => change(setGrade(draft, num(v), draft.gmax))} data="grade-from" />
        <SelectRow label="To" value={draft.gmax === null ? '' : String(draft.gmax)} options={gradeOptions} onChange={(v) => change(setGrade(draft, draft.gmin, num(v)))} data="grade-to" />
        <SwitchRow label="Include V?" on={draft.vq} onToggle={() => change({ ...draft, vq: !draft.vq })} data="vq" />
      </Pick>
      <Pick title="Foot rule" summary={foot.find((f) => f.value === draft.foot)?.label ?? 'Any rule'} open={open === 'foot'} onToggle={() => toggle('foot')} data="foot">
        {foot.map((f) => (
          <Radio key={f.id} title={f.label} on={draft.foot === f.value} onTap={() => change({ ...draft, foot: f.value as BrowseState['foot'] })} data={`foot-${f.id}`} />
        ))}
      </Pick>
      <Pick title="Style" summary={draft.tags.length ? draft.tags.map((t) => tagName(BUILTIN_SETTER_TAGS, t)).join(', ') : 'Any'} open={open === 'style'} onToggle={() => toggle('style')} data="style">
        {SETTER_TAGS.map((t) => {
          const on = draft.tags.includes(t);
          const off = !on && full;
          return (
            <SheetRow
              key={t}
              title={tagName(BUILTIN_SETTER_TAGS, t)}
              checked={on}
              onTap={() => !off && change({ ...draft, tags: on ? draft.tags.filter((x) => x !== t) : [...draft.tags, t] })}
              data={`style-${t}`}
              attrs={{ 'data-style': t, 'aria-disabled': off || undefined }}
            />
          );
        })}
      </Pick>
      {full && open === 'style' && <p className="mx-8 mt-2 text-[13px] text-[#8E8D95]">{stylesMax}</p>}
      {canPickHold && (
        <SheetRows>
          <SheetRow title={holdRow} value={draft.hold === null ? 'Any' : 'Picked'} onTap={onPickHold} data="pick-hold" attrs={{ 'data-pick-hold-row': '', 'data-hold-chip': draft.hold === null ? undefined : '' }} />
          {draft.hold !== null && <SheetRow title={clearHold} onTap={() => change({ ...draft, hold: null })} chevron={false} data="clear-hold" attrs={{ 'data-clear-hold': '' }} />}
        </SheetRows>
      )}
      <Pick title={yourClimbing} summary={sentFilters.find((f) => (f.value === 'any' ? null : f.value) === draft.sent)?.label ?? 'Any'} open={open === 'sent'} onToggle={() => toggle('sent')} data="sent">
        {sentFilters.map((f) => {
          const value = f.value === 'any' ? null : f.value;
          return <Radio key={f.value} title={f.label} on={draft.sent === value} onTap={() => change({ ...draft, sent: value })} data={`sent-${f.value}`} />;
        })}
      </Pick>
      <SheetRows>
        <SwitchRow label={likedOnly} on={draft.liked} onToggle={() => change({ ...draft, liked: !draft.liked })} data="liked" />
        <SwitchRow label={benchRow} on={draft.bench} onToggle={() => change({ ...draft, bench: !draft.bench })} data="bench" />
        <SwitchRow label={savedRow} on={draft.saved} onToggle={() => change({ ...draft, saved: !draft.saved })} data="saved" />
        {allLists.length > 0 && (
          <SelectRow label={inListRow} value={draft.inList ?? ''} options={[{ value: '', label: anyList }, ...allLists.map((l) => ({ value: l.id, label: l.name }))]} onChange={(v) => change({ ...draft, inList: v === '' ? null : v })} data="in-list" />
        )}
      </SheetRows>
      {/* At the foot of the sheet while the rows scroll under it. */}
      <div className="sticky bottom-0 mt-6 grid grid-cols-2 gap-2 bg-gradient-to-t from-black/55 to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <GlassButton shape="capsule" lens={false} onClick={() => change({ ...clearedBrowse(draft), q: draft.q })} className="h-[50px] rounded-full text-[16px] font-semibold">
          {clearFilters}
        </GlassButton>
        <GlassButton shape="capsule" lens={false} data-apply="" disabled={count === 0} onClick={() => onApply(draft)} className="vekt-glass-fill h-[50px] rounded-full px-3 text-[16px] font-semibold whitespace-nowrap disabled:opacity-40">
          {showCount(count)}
        </GlassButton>
      </div>
    </div>
  );
}
