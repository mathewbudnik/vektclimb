import type { ReactNode } from 'react';

type FrameProps = {
  title: ReactNode;
  /** Right-hand app-bar action (icon button). */
  action?: ReactNode;
  /** Left-hand app-bar control (back). */
  back?: ReactNode;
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
export function Frame({ title, action, back, children }: FrameProps) {
  return (
    <section className="relative flex min-h-0 flex-1 flex-col">
      <header className="relative box-content grid h-14 shrink-0 grid-cols-[3rem_1fr_3rem] items-center border-b border-hair px-2 pt-[env(safe-area-inset-top)] lg:px-6">
        {back ?? <span aria-hidden="true" />}
        <h1 className="flex justify-center truncate text-[17px] font-bold">{title}</h1>
        <div className="flex justify-end">{action}</div>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
