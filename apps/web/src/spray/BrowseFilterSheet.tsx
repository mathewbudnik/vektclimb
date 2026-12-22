// The filter sheet over a wall's problem list: a grade range, a foot rule, up to 3 styles, a hold, sent or not sent and liked only, with the number of problems
// each choice leaves. Nothing applies until the last button. Map-first: the same choices as rows with a summary and a check
// list (FilterRows.tsx).
import { MAX_BOULDER_GRADE, SETTER_TAGS, SPRAY_BROWSE_SORTS, SPRAY_BROWSE_TAGS_MAX, SPRAY_FOOT_RULES, gradeLabelOf } from '@vekt/shared';
import { useState } from 'react';
import { pill } from '../design/pill';
import { FIELD } from '../lists/styles';
import { SpraySheet } from './SpraySheet';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { anyList, benchRow, clearFilters, clearHold, holdChip, holdRow, inListRow, mineOnly, pickHold, pickerTitle, savedRow, showCount, sortLabel, sortLabels } from './browseCopy';
import { clearedBrowse, setGrade, type BrowseState } from './browseFilter';
import { CHIP, FOCUS_RING } from './chipStyle';
import { FilterRows } from './FilterRows';
import { useSprayGlass } from './glass';
import { HoldFilterPicker } from './HoldFilterPicker';
import { stylesMax } from './problemsCopy';
import { likedOnly, sentFilters, yourClimbing } from './socialCopy';

const GRADES = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, i) => i);
const SELECT = `${FIELD} min-h-11 ${FOCUS_RING}`;
const BTN = `${pill} px-4 ${FOCUS_RING}`;
const RADIO = `vekt-press inline-flex min-h-11 shrink-0 items-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold ${FOCUS_RING} aria-checked:border-fg aria-checked:bg-fg aria-checked:text-bg aria-checked:focus-visible:outline-bg aria-checked:focus-visible:ring-2 aria-checked:focus-visible:ring-fg`;

const grade = (v: string): number | null => (v === '' ? null : Number(v));

function Toggle({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle} className={`vekt-press flex min-h-11 items-center justify-between gap-3 text-[15px] ${FOCUS_RING}`}>
      {label}
      <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${on ? 'bg-fg' : 'bg-tile'}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${on ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

function GradeSelect({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[15px]">
      <span className="font-medium">{label}</span>
      <select aria-label={label} value={value === null ? '' : String(value)} onChange={(e) => onChange(grade(e.target.value))} className={SELECT}>
        <option value="">Any</option>
        {GRADES.map((g) => (
          <option key={g} value={g}>{gradeLabelOf(g, 'boulder')}</option>
        ))}
      </select>
    </label>
  );
}

export function BrowseFilterSheet({
  state,
  presets,
  onApply,
  onClose,
  count,
  onDraft,
  photo,
  url,
  lists,
  mineRow = false,
}: {
  state: BrowseState;
  presets: { id: string; label: string }[];
  onApply: (s: BrowseState) => void;
  onClose: () => void;
  /** How many problems the choices in the sheet leave; null while counting or with no connection. */
  count: number | null;
  /** Hears every change, so the count can be asked for. */
  onDraft?: (s: BrowseState) => void;
  /** The photo the list is on, so a hold can be picked from it (S6). Without it the sheet has no hold row. */
  photo?: { id: string; width: number; height: number };
  url?: string | null;
  /** The wall's lists, for the In a list row (S7). Without any the row is left out. */
  lists?: { gym: { id: string; name: string }[]; mine: { id: string; name: string }[] };
  /** A past version has no My climbs page, so the sheet offers it. */
  mineRow?: boolean;
}) {
  const [draft, setDraft] = useState(state);
  const [picking, setPicking] = useState(false);
  const glass = useSprayGlass();
  const change = (next: BrowseState) => {
    setDraft(next);
    onDraft?.(next);
  };
  const full = draft.tags.length >= SPRAY_BROWSE_TAGS_MAX;
  const foot: { id: string; value: string | null; label: string }[] = [
    { id: 'no-rule', value: null, label: 'Any rule' },
    ...Object.entries(SPRAY_FOOT_RULES).map(([key, label]) => ({ id: `builtin:${key}`, value: key, label })),
    ...presets.map((p) => ({ id: `preset:${p.id}`, value: `p:${p.id}`, label: p.label })),
  ];
  if (picking && photo)
    return (
      <SpraySheet detent="full" title={pickerTitle} onClose={() => setPicking(false)} back>
        <div className="max-h-[calc(85dvh-5rem)] overflow-y-auto">
          <HoldFilterPicker
            photo={photo}
            url={url ?? null}
            onPick={(hold) => {
              change({ ...draft, hold });
              setPicking(false);
            }}
            onCancel={() => setPicking(false)}
          />
        </div>
      </SpraySheet>
    );
  if (glass)
    return (
      <SpraySheet detent="full" title="Filter problems" onClose={onClose}>
        <FilterRows draft={draft} change={change} presets={presets} canPickHold={photo !== undefined} onPickHold={() => setPicking(true)} lists={lists} mineRow={mineRow} count={count} onApply={onApply} />
      </SpraySheet>
    );
  return (
    <SpraySheet detent="full" title="Filter problems" onClose={onClose}>
      <div className="flex max-h-[calc(85dvh-5rem)] flex-col">
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto pb-2">
        {mineRow && <Toggle label={mineOnly} on={draft.view === 'mine'} onToggle={() => change({ ...draft, view: draft.view === 'mine' ? 'all' : 'mine' })} />}
        {draft.view !== 'mine' && (
          <div className="flex flex-col gap-2">
            <p className="text-[15px] font-medium">{sortLabel}</p>
            <div role="radiogroup" aria-label={sortLabel} className="flex flex-wrap gap-2">
              {SPRAY_BROWSE_SORTS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={draft.sort === s} onClick={() => change({ ...draft, sort: s })} className={RADIO}>{sortLabels[s]}</button>
              ))}
            </div>
          </div>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-[15px] font-medium">Grade</legend>
          <div className="flex gap-2">
            <GradeSelect label="From" value={draft.gmin} onChange={(v) => change(setGrade(draft, v, draft.gmax))} />
            <GradeSelect label="To" value={draft.gmax} onChange={(v) => change(setGrade(draft, draft.gmin, v))} />
          </div>
          <button type="button" role="switch" aria-checked={draft.vq} onClick={() => change({ ...draft, vq: !draft.vq })} className={`vekt-press flex min-h-11 items-center justify-between gap-3 text-[15px] ${FOCUS_RING}`}>
            Include V?
            <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${draft.vq ? 'bg-fg' : 'bg-tile'}`}>
              <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${draft.vq ? 'translate-x-4' : ''}`} />
            </span>
          </button>
        </fieldset>
        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-medium">Foot rule</p>
          <div role="radiogroup" aria-label="Foot rule" className="flex flex-wrap gap-2">
            {foot.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={draft.foot === f.value} onClick={() => change({ ...draft, foot: f.value as BrowseState['foot'] })} className={RADIO}>{f.label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-medium">Style</p>
          <div role="group" aria-label="Style" className="flex flex-wrap gap-2">
            {SETTER_TAGS.map((t) => {
              const on = draft.tags.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  data-style={t}
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => change({ ...draft, tags: on ? draft.tags.filter((x) => x !== t) : [...draft.tags, t] })}
                  className={CHIP}
                >
                  {tagName(BUILTIN_SETTER_TAGS, t)}
                </button>
              );
            })}
          </div>
          {full && <p className="text-[13px] text-fg-muted">{stylesMax}</p>}
        </div>
        {photo && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-[15px] font-medium">{holdRow}</p>
            {draft.hold !== null && <p data-hold-chip className="inline-flex min-h-11 items-center rounded-full bg-tile px-4 text-[15px] ring-1 ring-inset ring-hair-strong">{holdChip}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" data-pick-hold-row onClick={() => setPicking(true)} className={BTN}>{pickHold}</button>
              {draft.hold !== null && <button type="button" data-clear-hold onClick={() => change({ ...draft, hold: null })} className={BTN}>{clearHold}</button>}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-medium">{yourClimbing}</p>
          <div role="radiogroup" aria-label={yourClimbing} className="flex flex-wrap gap-2">
            {sentFilters.map((f) => {
              const value = f.value === 'any' ? null : f.value;
              return (
                <button key={f.value} type="button" role="radio" aria-checked={draft.sent === value} onClick={() => change({ ...draft, sent: value })} className={RADIO}>{f.label}</button>
              );
            })}
          </div>
          <button type="button" role="switch" aria-checked={draft.liked} onClick={() => change({ ...draft, liked: !draft.liked })} className={`vekt-press flex min-h-11 items-center justify-between gap-3 text-[15px] ${FOCUS_RING}`}>
            {likedOnly}
            <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${draft.liked ? 'bg-fg' : 'bg-tile'}`}>
              <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${draft.liked ? 'translate-x-4' : ''}`} />
            </span>
          </button>
        </div>
        <div className="flex flex-col gap-2">
          <Toggle label={benchRow} on={draft.bench} onToggle={() => change({ ...draft, bench: !draft.bench })} />
          <Toggle label={savedRow} on={draft.saved} onToggle={() => change({ ...draft, saved: !draft.saved })} />
          {lists && lists.gym.length + lists.mine.length > 0 && (
            <label className="flex flex-col gap-1 text-[15px]">
              <span className="font-medium">{inListRow}</span>
              <select aria-label={inListRow} value={draft.inList ?? ''} onChange={(e) => change({ ...draft, inList: e.target.value === '' ? null : e.target.value })} className={SELECT}>
                <option value="">{anyList}</option>
                {[...lists.gym, ...lists.mine].map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
        <div className="flex shrink-0 flex-wrap gap-2 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => change({ ...clearedBrowse(draft), q: draft.q })} className={BTN}>{clearFilters}</button>
          <button type="button" data-apply disabled={count === 0} onClick={() => onApply(draft)} className={`${BTN} bg-fg text-bg`}>{showCount(count)}</button>
        </div>
      </div>
    </SpraySheet>
  );
}
