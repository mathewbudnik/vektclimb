import type { ReactNode } from 'react';

type FrameProps = {
  title: string;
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
 * The drafting sheet every screen sits on: a hairline border with crosshair
 * registration marks centered on its four corners, the `VEKT // SST` slug,
 * and the screen title set large in condensed Archivo.
 */
export function Frame({ title, children }: FrameProps) {
  return (
    <section className="relative flex min-h-0 flex-1 flex-col border border-hair">
      <Crosshair className="-top-[9px] -left-[9px]" />
      <Crosshair className="-top-[9px] -right-[9px]" />
      <Crosshair className="-bottom-[9px] -left-[9px]" />
      <Crosshair className="-right-[9px] -bottom-[9px]" />
      <header className="flex items-end justify-between gap-4 border-b border-hair px-4 pt-4 pb-3 lg:px-8 lg:pt-6 lg:pb-5">
        <h1 className="vekt-display text-[64px] lg:text-[136px]">{title}</h1>
        <p className="vekt-mono pb-1 text-[11px] tracking-[0.08em] text-fg-muted lg:pb-3 lg:text-[13px]">
          VEKT // SST
        </p>
      </header>
      <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
