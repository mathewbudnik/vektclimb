import type { ReactNode } from 'react';
import { Glass } from './GlassButton';

type FrameProps = {
  title: ReactNode;
  /** One small line under the title, outside the heading (the map's check-in line). The bar keeps its height. */
  caption?: ReactNode;
  /** Right-hand app-bar action (icon button). */
  action?: ReactNode;
  /** Left-hand app-bar control (back). */
  back?: ReactNode;
  /** The map's bar on phones: no hairline, the title in a glass capsule on the left, the actions on the right (styles/tokens.css .vekt-cap, design/glass.css). The bar keeps its height. */
  floating?: boolean;
  children?: ReactNode;
};

export function Crosshair({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 17 17"
      className={`pointer-events-none absolute size-[17px] text-fg ${className}`}
    >
      <path d="M8.5 0v17M0 8.5h17" stroke="currentColor" strokeWidth="1" shapeRendering="crispEdges" />
    </svg>
  );
}

/**
 * The screen frame, modelled on Strava's app bar: a short title centred over a hairline,
 * an optional action on the right, then the screen edge to edge.
 */
export function Frame({ title, caption, action, back, floating, children }: FrameProps) {
  const heading = <h1 className="flex justify-center truncate text-[17px] font-semibold">{title}</h1>;
  return (
    <section className="relative flex min-h-0 flex-1 flex-col">
      {/* With a caption the bar sits over the screen below it, so a 44 px hit area in the caption can reach past the hairline. */}
      <header
        className={`relative box-content grid h-14 shrink-0 grid-cols-[3rem_1fr_3rem] items-center border-b border-hair px-2 pt-[env(safe-area-inset-top)] lg:px-6 ${caption ? 'z-[5]' : ''} ${floating ? 'vekt-bar-floating' : ''}`}
      >
        {back ?? <span aria-hidden="true" />}
        {/* The heading keeps its place in the tree with or without a caption, so a caption that comes and goes (the map's, while a gym loads) does not remount the title and drop its focus. Without a caption or the floating capsule the wrapper takes no box. */}
        {floating ? (
          // The floating capsule is glass on phones (design/GlassButton.tsx) and grows with the press of what is in it.
          <Glass mobileOnly holdLook className={`vekt-cap flex min-w-0 flex-col ${caption ? 'items-center' : ''}`}>
            {heading}
            {caption && <div className="-mt-2.5 max-w-full">{caption}</div>}
          </Glass>
        ) : (
          <div className={caption ? 'flex min-w-0 flex-col items-center' : 'contents'}>
            {heading}
            {/* The caption tucks into the title button's lower padding, so the bar stays 56 px. */}
            {caption && <div className="-mt-2.5 max-w-full">{caption}</div>}
          </div>
        )}
        <div className="flex items-center justify-end gap-2">{action}</div>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
