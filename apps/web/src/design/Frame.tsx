import type { ReactNode } from 'react';

type FrameProps = {
  title: string;
  children?: ReactNode;
};

/** Still used by the TV screen, which Task 4 clears. The shell itself draws no crosshairs. */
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

/** The sheet every screen sits on: a hairline border, the screen title, and the gym's short name. */
export function Frame({ title, children }: FrameProps) {
  return (
    <section className="relative flex min-h-0 flex-1 flex-col border border-hair">
      <header className="flex items-baseline justify-between gap-4 border-b border-hair px-4 pt-4 pb-3 lg:px-8 lg:pt-6 lg:pb-5">
        <h1 className="vekt-display text-[40px] leading-none lg:text-[72px]">{title}</h1>
        <p className="text-sm text-fg-muted">SST</p>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
