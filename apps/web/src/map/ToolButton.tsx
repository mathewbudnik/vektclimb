import type { ComponentProps } from 'react';
import { Icon, type IconName } from '../design/icons';

/** One of the map's corner tools: a 44 px round paper button with an icon, named by `label`. */
export function ToolButton({ icon, label, className, ...rest }: { icon: IconName; label: string } & Omit<ComponentProps<'button'>, 'children' | 'aria-label'>) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className={['vekt-press pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full border border-hair-strong bg-tile text-fg shadow-sm', className].filter(Boolean).join(' ')}
    >
      <Icon name={icon} className="size-[22px]" />
    </button>
  );
}
