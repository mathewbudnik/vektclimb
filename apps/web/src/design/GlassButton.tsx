// The glass kit's controls (owner, 2026-12-14; ported from lab/halftone-map/R7.tsx, round 8 at strength g=2).
// Every press is unmistakable: the control grows to 1.08 and brightens with a light under the finger, held 350 ms it
// grows to 1.14 (and opens its menu if it has one), and on release it springs back past 1 and settles.
import { motion } from 'motion/react';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { LiquidGlass } from './aceternity/liquid-glass';
import { usePress } from './press';
import './glass.css';

/** Liquid Glass at the owner's pick (g=2): frost inside the lens and its white body, idle and pressed. */
const LENS = { bevelDepth: 10, scale: 26, aberration: 2, frost: 2.2, up: 0.11, down: 0.2 } as const;

/** The Aceternity Liquid Glass layer as a control's body (off by default since 2026-12-15: the owner picked the clear
 *  glass with a specular rim, design/glass.css, over the refracting lens): refracts what is behind it in Chromium, frosted in WebKit. */
export function GlassLens({ radius, pressed }: { radius: number; pressed: boolean }) {
  return (
    <LiquidGlass
      aria-hidden
      data-glass-lens=""
      radius={radius}
      bevelDepth={LENS.bevelDepth}
      scale={LENS.scale}
      aberration={LENS.aberration}
      frost={LENS.frost}
      tint={pressed ? LENS.down : LENS.up}
    />
  );
}

/** Children above the lens: the lens is a positioned layer, so bare text would sit under it and look blurred. */
const Face = ({ children }: { children: ReactNode }) => (
  <span className="relative z-[1] flex size-full items-center justify-center gap-[inherit]">{children}</span>
);

type Shape = 'round' | 'capsule';
type Lost = 'children' | 'ref' | 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onAnimationStart' | 'onAnimationEnd' | 'onAnimationIteration';
const shapeClass = (s: Shape) => (s === 'round' ? 'grid place-items-center rounded-full' : 'inline-flex items-center rounded-full');

/**
 * A glass button. `onClick` is the tap (so Enter and Space work); `onHold` runs after 350 ms of holding and the click
 * that follows it is swallowed. `lens` (on by default) makes the Liquid Glass layer its body; `radius` is that layer's
 * corner, half the height for the usual 44 px control.
 */
export function GlassButton({
  shape = 'round',
  lens = false,
  radius = 22,
  onHold,
  onClick,
  className,
  children,
  ref,
  ...rest
}: Omit<ComponentProps<'button'>, Lost> & {
  shape?: Shape;
  lens?: boolean;
  radius?: number;
  onHold?: (el: HTMLElement) => void;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}) {
  const p = usePress(onHold);
  const down = p.state !== 'up';
  return (
    <motion.button
      ref={ref}
      type="button"
      {...rest}
      data-pressed={down || undefined}
      data-lens={lens || undefined}
      className={['vekt-glass pointer-events-auto cursor-pointer', shapeClass(shape), className].filter(Boolean).join(' ')}
      animate={{ scale: p.scale }}
      transition={p.transition}
      {...p.handlers}
      onClick={p.guardClick(onClick)}
    >
      {lens && <GlassLens radius={radius} pressed={down} />}
      {lens ? <Face>{children}</Face> : children}
    </motion.button>
  );
}

/**
 * Glass around something that is already interactive (a link, or a capsule holding a button): it takes the press look
 * from the pointer events that bubble up, and leaves the click to what is inside. `mobileOnly` keeps it a plain
 * element on a wide screen (the map's top bar). `holdLook` grows it to the held size after 350 ms; the menu that a
 * hold opens belongs to the control inside.
 */
export function Glass({
  as = 'div',
  mobileOnly = false,
  lens = false,
  radius = 22,
  holdLook = false,
  className,
  children,
  ...rest
}: {
  as?: 'div' | 'span';
  mobileOnly?: boolean;
  lens?: boolean;
  radius?: number;
  holdLook?: boolean;
  className?: string;
  children: ReactNode;
} & Record<`data-${string}`, string | boolean | undefined>) {
  const p = usePress(undefined, holdLook);
  const down = p.state !== 'up';
  const Tag = as === 'span' ? motion.span : motion.div;
  return (
    <Tag
      {...rest}
      data-pressed={down || undefined}
      data-lens={lens || undefined}
      className={[mobileOnly ? 'vekt-glass-m' : 'vekt-glass', className].filter(Boolean).join(' ')}
      animate={{ scale: p.scale }}
      transition={p.transition}
      {...p.handlers}
    >
      {lens && <GlassLens radius={radius} pressed={down} />}
      {lens && (typeof children === 'string' || typeof children === 'number') ? <span className="relative z-[1]">{children}</span> : children}
    </Tag>
  );
}
