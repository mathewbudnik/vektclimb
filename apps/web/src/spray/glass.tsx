// Spray walls in the map-first look (owner 2026-12-14: liquid glass throughout, and no old pages with the old tab bar).
// With the switch on (map/mapFirst.ts) a spray screen sits on its own dark layer over the app shell, above the tab bar
// (styles/tokens.css .vekt-shell-tabs, z 30) and under the app's portalled sheets and menus (z 40 and up), with the
// glass kit's controls (design/GlassButton.tsx, design/sheetKit.tsx). Off, every screen is as it was: Frame and the
// plain buttons. Nothing here draws its own surface.
import { useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { Frame } from '../design/Frame';
import { GlassButton } from '../design/GlassButton';
import { haptics } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { GlassTile } from '../design/sheetKit';
import { mapFirstOn } from '../map/mapFirst';
import { FOCUS_RING } from './chipStyle';

/** The class GLASS_TAP carries so its touch can be felt (onGlassTap). */
const TAP_MARK = 'vekt-glass-tap';

/** A finger landing on a GLASS_TAP control: the light impact GlassButton gives (design/press.ts), at the same moment. */
export function onGlassTap(e: PointerEvent): void {
  if (e.button !== 0) return;
  const el = (e.target as Element | null)?.closest?.(`.${TAP_MARK}`);
  if (!el || (el as HTMLButtonElement).disabled) return;
  haptics.impactLight();
}

let tapFeel = false;
/** One listener for every GLASS_TAP control, put on the first time the map-first look draws one. Never with the switch off. */
function feelGlassTaps(): void {
  if (tapFeel || typeof document === 'undefined') return;
  tapFeel = true;
  document.addEventListener('pointerdown', onGlassTap, { capture: true, passive: true });
}

/** The map-first switch, read once per screen, as the map reads it. */
export function useSprayGlass(): boolean {
  const [on] = useState(mapFirstOn);
  if (on) feelGlassTaps();
  return on;
}

/** Classes that put the glass kit's surface on a plain button or link (Try again, Add to list): the surface only; SprayPill adds the kit's press. */
export const GLASS_PILL = 'vekt-glass inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-4 text-[15px] font-semibold disabled:opacity-40';

/**
 * GLASS_PILL for a plain button or link that is not a GlassButton (Try again, Show more, Sign in): it tips toward the
 * finger like every glass control (design/tilt.ts) and gives the same light haptic on touch (onGlassTap), so no glass
 * control is dead to the touch.
 */
export const GLASS_TAP = `${GLASS_PILL} ${TAP_MARK}`;

/** A screen's one main action in the map-first look (D29): 48 px, filled pink, 16 px words. The fill class comes last. */
const MAIN_PILL = 'vekt-glass inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-full px-6 text-[16px] font-semibold disabled:opacity-40';
/** The main action on a GlassButton or SprayPill, which brings its own press. */
export const GLASS_FILL_PILL = `${MAIN_PILL} vekt-glass-fill`;
/** The main action on a plain button (Save, Make list, Publish): GLASS_TAP's touch, the main action's size and fill. */
export const GLASS_FILL_TAP = `${MAIN_PILL} ${TAP_MARK} vekt-glass-fill`;

/** A page's section title weight: Bricolage 800 in the map-first look (titles and big numbers), the old 600 off. Not a hook. */
export const sprayTitleWeight = (): string => (mapFirstOn() ? 'font-[800]' : 'font-semibold');

/** The text buttons of a screen's states (Try again, Back to the map): glass in the map-first look. Not a hook: safe anywhere in render. */
export const sprayTextButton = (plain: string): string => {
  if (!mapFirstOn()) return plain;
  feelGlassTaps();
  return GLASS_TAP;
};

type PillProps = Omit<ComponentProps<typeof GlassButton>, 'className' | 'shape' | 'lens' | 'radius' | 'onHold'> & { plain: string; glassClass?: string };

/**
 * A pill button (Next, Save, Undo...): the plain hairline pill, or in the map-first look a glass capsule with the kit's
 * press (design/GlassButton.tsx, no lens: a row of them stays light). Every button prop and data attribute carries over.
 */
export function SprayPill({ plain, glassClass = GLASS_PILL, children, ...rest }: PillProps) {
  const glass = useSprayGlass();
  if (glass)
    return (
      <GlassButton shape="capsule" lens={false} className={glassClass} {...rest}>
        {children}
      </GlassButton>
    );
  return (
    <button type="button" className={plain} {...rest}>
      {children}
    </button>
  );
}

type DataProps = { [k: `data-${string}`]: string | boolean | undefined };

/**
 * A 44 px round glass control (the map's own control size): Liquid Glass body, the kit's press. With a `count` it
 * becomes a capsule that shows it (Filter with two filters on). `glyph` stands in for the icon where Remix has none.
 */
export function GlassIconButton({
  icon,
  glyph,
  label,
  onClick,
  ref,
  disabled,
  haspopup,
  count = 0,
  ...rest
}: { icon?: RemixName; glyph?: ReactNode; label: string; onClick?: () => void; ref?: Ref<HTMLButtonElement>; disabled?: boolean; haspopup?: 'dialog' | 'menu'; count?: number } & DataProps) {
  const face = glyph ?? (icon ? <RemixIcon name={icon} className="size-[22px]" /> : null);
  return (
    <GlassButton
      ref={ref}
      shape={count ? 'capsule' : 'round'}
      aria-label={label}
      aria-haspopup={haspopup}
      disabled={disabled}
      onClick={onClick}
      className={`shrink-0 disabled:opacity-40 ${count ? 'h-11 gap-1.5 px-3.5' : 'size-11'}`}
      {...rest}
    >
      {face}
      {count ? <span className="text-[15px] font-semibold tabular-nums">{count}</span> : null}
    </GlassButton>
  );
}

/** One of a few choices as a glass capsule (the vote grades, a hold's role); the picked one is the kit's light fill. */
export const CHOICE_GLASS = `vekt-glass ${TAP_MARK} inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-[15px] font-semibold tabular-nums disabled:cursor-default disabled:opacity-40 ${FOCUS_RING}`;
export const CHOICE_PICKED = { background: 'var(--fg)', color: 'var(--bg)' };

const PAIR = 'h-[50px] rounded-full text-[16px] font-semibold';
/** Inline: the kit's glass sets its own text colour over utility classes (glass.css is unlayered). */
const RED = { color: 'var(--red)' };

/**
 * A question that takes something away, answered in glass: the climb sheet's delete step (climbsheet/pages.tsx DeleteStep),
 * two kit tiles side by side, the one that takes it away in red. A busy question ignores both until the answer is in.
 */
export function GlassConfirm({ yes, no, yesLabel, noLabel, busy = false, onYes, onNo }: { yes: string; no: string; yesLabel?: string; noLabel?: string; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div data-glass-confirm className="grid grid-cols-2 gap-2">
      <GlassTile name="confirm-yes" label={yesLabel ?? yes} onTap={() => !busy && onYes()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`} style={RED}>
        {yes}
      </GlassTile>
      <GlassTile name="confirm-no" label={noLabel ?? no} onTap={() => !busy && onNo()} className={`${PAIR} ${busy ? 'opacity-40' : ''}`}>
        {no}
      </GlassTile>
    </div>
  );
}

/** Back, in glass. The caller keeps its own rule for where back goes. */
export const GlassBack = ({ onBack, label = 'Back' }: { onBack: () => void; label?: string }) => <GlassIconButton icon="arrowLeftS" label={label} onClick={onBack} data-glass-back="" />;

/** The map-first spray layer: over the shell and its tab bar, under the app's portalled sheets. */
export function GlassLayer({ children, name }: { children: ReactNode; name: string }) {
  return (
    <div data-spray-glass={name} className="fixed inset-0 z-[35] flex flex-col overflow-hidden bg-bg text-fg">
      {children}
    </div>
  );
}

type FrameProps = { title: ReactNode; back?: ReactNode; action?: ReactNode; children?: ReactNode };

/**
 * `Frame` for the spray screens. Map-first: the glass layer with back on the left, the title beside it (.type-title, as
 * the climber sheets) and the screen's actions on the right, no hairline and no tab bar. Off: Frame, unchanged.
 */
export function SprayFrame({ title, back, action, children, name = 'page' }: FrameProps & { name?: string }) {
  const glass = useSprayGlass();
  // A page with no back (the Gym tab's own page) keeps the shell and its tab bar: the glass layer would leave no way out.
  if (!glass || !back) return <Frame title={title} back={back} action={action}>{children}</Frame>;
  return (
    <GlassLayer name={name}>
      <header className="flex shrink-0 items-center gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2">
        <div className="flex shrink-0 items-center">{back}</div>
        <h1 className="type-title min-w-0 flex-1 truncate">{title}</h1>
        <div className="flex shrink-0 items-center justify-end gap-2">{action}</div>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </GlassLayer>
  );
}
