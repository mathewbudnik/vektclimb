// The 18 style tags as chips in labelled groups (Terrain, Holds, Movement), one tap each. Several can be on at once;
// `single` makes a tap pick just that one (the board's pool sheet). Used by the entry sheet, the bulk tag sheet,
// the climb editor and the pool sheet.
import { DNA_SKILLS } from '@vekt/shared';
import { tagLabel } from './tags';

export type TagGroup = 'terrain' | 'holds' | 'movement';
const ALL: TagGroup[] = ['terrain', 'holds', 'movement'];
const TITLES: Record<TagGroup, string> = { terrain: 'Terrain', holds: 'Holds', movement: 'Movement' };

type Props = {
  value: string[];
  onChange: (tags: string[]) => void;
  groups?: TagGroup[];
  single?: boolean;
  disabled?: boolean;
  /** A warning per tag that choosing it would add (the pool sheet): the chip gets a "!" and the warning a line under its group. */
  warnings?: Record<string, string>;
};

export function StyleChips({ value, onChange, groups = ALL, single = false, disabled = false, warnings = {} }: Props) {
  const tap = (tag: string) => onChange(single ? [tag] : value.includes(tag) ? value.filter((t) => t !== tag) : [...value, tag]);
  return (
    <div className="flex flex-col gap-3">
      {groups.map((g) => (
        <fieldset key={g} className="flex flex-col gap-2">
          <legend className="pb-1 text-[13px] font-semibold text-fg-muted">{TITLES[g]}</legend>
          <div className="flex flex-wrap gap-2">
            {DNA_SKILLS[g].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={value.includes(t)}
                aria-describedby={warnings[t] ? `style-warning-${t}` : undefined}
                disabled={disabled}
                onClick={() => tap(t)}
                className="vekt-press inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hair-strong px-4 text-[15px] font-semibold capitalize disabled:opacity-50 aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg"
              >
                {warnings[t] && <span className="text-ink-vermilion-text" aria-hidden="true">!</span>}
                {tagLabel(t)}
              </button>
            ))}
          </div>
          {DNA_SKILLS[g].filter((t) => warnings[t]).map((t) => (
            <p key={t} id={`style-warning-${t}`} className="truncate text-[13px] text-ink-vermilion-text">
              <span aria-hidden="true">! </span>
              <span className="capitalize">{tagLabel(t)}</span>: {warnings[t]}
            </p>
          ))}
        </fieldset>
      ))}
    </div>
  );
}
