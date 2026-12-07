// The 18 style tags as chips in labelled groups (Terrain, Holds, Movement), one tap each. Several can be on at once;
// `single` makes a tap pick just that one (the board's pool sheet). Used by the entry sheet, the bulk tag sheet,
// the climb editor and the pool sheet.
import { DNA_SKILLS } from '@vekt/shared';
import { tagLabel } from './entry';

export type TagGroup = 'terrain' | 'holds' | 'movement';
const ALL: TagGroup[] = ['terrain', 'holds', 'movement'];
const TITLES: Record<TagGroup, string> = { terrain: 'Terrain', holds: 'Holds', movement: 'Movement' };

type Props = {
  value: string[];
  onChange: (tags: string[]) => void;
  groups?: TagGroup[];
  single?: boolean;
  disabled?: boolean;
};

export function StyleChips({ value, onChange, groups = ALL, single = false, disabled = false }: Props) {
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
                disabled={disabled}
                onClick={() => tap(t)}
                className="vekt-press min-h-11 rounded-full border border-hair-strong px-4 text-[15px] font-semibold capitalize disabled:opacity-50 aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg"
              >
                {tagLabel(t)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
