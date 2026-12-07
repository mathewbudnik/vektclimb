// Round 3, track R: anchors as a row of chips to pick from, each with how many routes it holds.
import { chipTall } from '../fields';

type Props = {
  anchors: number[];
  picked: number[];
  onChange: (next: number[]) => void;
  /** Routes on each anchor, shown under its number; an anchor with none can't be picked. */
  counts?: Record<number, number>;
  disabled?: boolean;
};

export function AnchorPicker({ anchors, picked, onChange, counts, disabled = false }: Props) {
  const toggle = (a: number) => onChange(picked.includes(a) ? picked.filter((x) => x !== a) : [...picked, a].sort((x, y) => x - y));
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Anchors">
      {anchors.map((a) => {
        const n = counts?.[a];
        return (
          <button
            key={a}
            type="button"
            className={`${chipTall} min-w-14 tabular-nums`}
            aria-pressed={picked.includes(a)}
            aria-label={`Anchor ${a}${n === undefined ? '' : `, ${n} ${n === 1 ? 'route' : 'routes'}`}`}
            disabled={disabled || n === 0}
            onClick={() => toggle(a)}
          >
            {a}
            {n !== undefined && <span className="ml-1 font-normal opacity-70">· {n}</span>}
          </button>
        );
      })}
    </div>
  );
}
