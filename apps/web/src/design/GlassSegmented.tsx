// The climber side's segmented control (2026-12-18): a glass track with the liquid glass lens as its selection
// (design/LensTrack.tsx). Tap a segment, or press and slide along the track and let go. Same props as
// design/Segmented.tsx, which the setter side keeps until its own redesign.
import { useRef } from 'react';
import { LensTrack } from './LensTrack';
import { pressFeedback } from './haptics';

/**
 * A radio group: the checked segment is the one tab stop and the arrows move between them. `dataAttr` lands on the
 * group (the row of radios).
 */
export function GlassSegmented<T extends string>({
  label,
  value,
  options,
  onChange,
  dataAttr,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  dataAttr?: Record<string, string>;
  className?: string;
}) {
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const at = options.findIndex((o) => o.value === value);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation(); // the arrows turn the map elsewhere: not from here
    const next = (at + step + options.length) % options.length;
    onChange(options[next]!.value);
    radios.current[next]?.focus();
  };
  return (
    <div onKeyDown={onKeyDown} className={className}>
      <LensTrack
        items={options}
        selected={at}
        onSlide={(i) => {
          pressFeedback('tick');
          onChange(options[i]!.value);
        }}
        className="vekt-glass-track h-11 shrink-0 rounded-full p-[3px]"
        rowClassName="flex h-full items-stretch"
        rowProps={{ role: 'radiogroup', 'aria-label': label, ...dataAttr }}
        renderItem={(o, i, mirror) => {
          const on = i === at;
          const look = `flex min-w-11 flex-1 items-center justify-center rounded-full px-3 whitespace-nowrap text-[13px] sm:text-[15px] ${on ? 'font-semibold text-fg' : 'font-medium text-fg-muted'}`;
          if (mirror) return <span key={o.value} aria-hidden="true" data-mirror-label={o.label} className={look} />;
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
              onPointerDown={() => pressFeedback('tick')}
              onClick={() => onChange(o.value)}
              className={`${look} cursor-pointer transition-colors duration-200`}
            >
              <span>{o.label}</span>
            </button>
          );
        }}
      />
    </div>
  );
}
