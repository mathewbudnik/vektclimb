import { useRef } from 'react';
import { pressFeedback } from './haptics';

/**
 * One rounded track with a segment per option; the picked one is filled. A radio group: the checked
 * segment is the one tab stop and the arrows move between them. `dataAttr` lands on the group.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  dataAttr,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  dataAttr?: Record<string, string>;
}) {
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows turn the map elsewhere: not from here
    const next = (options.findIndex((o) => o.value === value) + step + options.length) % options.length;
    onChange(options[next]!.value);
    radios.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      {...dataAttr}
      className="flex h-11 shrink-0 items-stretch rounded-full border border-hair-strong bg-bg p-0.5 shadow-sm"
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onPointerDown={(e) => {
              e.stopPropagation();
              pressFeedback('tick');
            }}
            onClick={() => onChange(o.value)}
            className={[
              'vekt-press flex min-w-11 items-center justify-center rounded-full px-3.5 text-[12.5px] font-bold sm:text-[14px]',
              on ? 'bg-fg text-bg' : 'text-fg',
            ].join(' ')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
