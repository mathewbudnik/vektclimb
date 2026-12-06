import type { ComponentProps } from 'react';
import { Icon, type IconName } from '../design/icons';

/** One of the map's corner tools: a 44 px round button on the page colour, with a hairline, named by `label`. */
export function ToolButton({ icon, label, className, ...rest }: { icon: IconName; label: string } & Omit<ComponentProps<'button'>, 'children' | 'aria-label'>) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className={['vekt-cta vekt-key pointer-events-auto size-11 shrink-0', className].filter(Boolean).join(' ')}
    >
      <Icon name={icon} className="size-[22px]" />
    </button>
  );
}
