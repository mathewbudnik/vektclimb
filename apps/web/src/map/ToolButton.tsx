import type { ComponentProps } from 'react';
import { GlassButton } from '../design/GlassButton';
import { Icon, type IconName } from '../design/icons';

/** One of the map's corner tools: a 44 px round glass button (design/GlassButton.tsx), named by `label`. */
export function ToolButton({ icon, label, className, ...rest }: { icon: IconName; label: string } & Omit<ComponentProps<typeof GlassButton>, 'children' | 'aria-label' | 'shape'>) {
  return (
    <GlassButton shape="round" aria-label={label} {...rest} className={['size-11 shrink-0 text-fg', className].filter(Boolean).join(' ')}>
      <Icon name={icon} className="size-[22px]" />
    </GlassButton>
  );
}
