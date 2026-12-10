// The gym's tags as chips in labelled groups (Plastic's order: Custom, General, Movement, Grip, Footwork, Style), one tap each,
// each with its icon in its colour. Several can be on at once; `single` makes a tap pick just that one (the board's pool
// sheet). Used by the entry sheet, the bulk tag sheet, the climb editor and the pool sheet.
import type { SetterTag } from '@vekt/shared';
import { TagBadge } from './TagBadge';
import { BUILTIN_SETTER_TAGS, groupTags, tagName } from './tags';

type Props = {
  tags: SetterTag[];
  value: string[];
  onChange: (tags: string[]) => void;
  single?: boolean;
  disabled?: boolean;
  /** A warning per tag that choosing it would add (the pool sheet): the chip gets a "!" and the warning a line under its group. */
  warnings?: Record<string, string>;
  /** Only the 18 built-in skills (the board's pool sheet: a slot's single style can't be a gym tag). */
  skillsOnly?: boolean;
};

const chip = 'vekt-press inline-flex min-h-11 items-center gap-2 rounded-full border border-hair-strong pl-2.5 pr-4 text-[15px] font-semibold disabled:opacity-50 aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg';

export function StyleChips({ tags, value, onChange, single = false, disabled = false, warnings = {}, skillsOnly = false }: Props) {
  // Before the gym's tags load, the built-ins, so the dialog is never empty.
  const all = tags.length > 0 ? tags : BUILTIN_SETTER_TAGS;
  const pool = skillsOnly ? all.filter((t) => t.builtin) : all;
  const groups = groupTags(pool, { keep: value });
  const shown = new Set(groups.flatMap((g) => g.tags.map((t) => t.key)));
  // Keys the climb holds that no group lists (a Plastic number, a tag this gym never had): first, so they can come off.
  const extra = value.filter((k) => !shown.has(k));
  const tap = (tag: string) => onChange(single ? [tag] : value.includes(tag) ? value.filter((t) => t !== tag) : [...value, tag]);
  return (
    <div className="flex flex-col gap-3">
      {extra.length > 0 && (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="pb-1 text-[13px] font-semibold text-fg-muted">On this climb</legend>
          <div className="flex flex-wrap gap-2">
            {extra.map((k) => (
              <button key={k} type="button" aria-pressed disabled={disabled} onClick={() => tap(k)} className={chip.replace('pl-2.5', 'pl-4')}>
                {tagName(all, k)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {groups.map((g) => (
        <fieldset key={g.type} className="flex min-w-0 flex-col gap-2">
          <legend className="pb-1 text-[13px] font-semibold text-fg-muted">{g.title}</legend>
          <div className="flex flex-wrap gap-2">
            {g.tags.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={value.includes(t.key)}
                aria-describedby={warnings[t.key] ? `style-warning-${t.key}` : undefined}
                disabled={disabled}
                onClick={() => tap(t.key)}
                className={chip}
              >
                {warnings[t.key] && <span className="text-ink-vermilion-text" aria-hidden="true">!</span>}
                <TagBadge tag={t} size="size-5" />
                {t.name}
              </button>
            ))}
          </div>
          {g.tags.filter((t) => warnings[t.key]).map((t) => (
            <p key={t.key} id={`style-warning-${t.key}`} className="text-[13px] text-ink-vermilion-text">
              <span aria-hidden="true">! </span>
              {t.name}: {warnings[t.key]}
            </p>
          ))}
        </fieldset>
      ))}
    </div>
  );
}
