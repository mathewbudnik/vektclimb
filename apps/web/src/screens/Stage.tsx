import type { ReactNode } from 'react';

type StageProps = {
  /** The drawing: the screen's one memorable element. */
  figure: ReactNode;
  /** Short caption under the figure in mono, true of the drawing itself. */
  caption: string;
  /** What to do here, in plain words. */
  children: ReactNode;
};

/** Empty-state composition: drawing above copy on phones, copy left / drawing right from `lg`. */
export function Stage({ figure, caption, children }: StageProps) {
  return (
    <div className="grid min-h-full grid-rows-[1fr_auto] gap-6 px-4 py-6 lg:grid-cols-12 lg:grid-rows-1 lg:gap-8 lg:px-8 lg:py-10">
      <figure className="flex min-h-0 flex-col justify-center lg:order-2 lg:col-span-8 lg:col-start-5">
        {figure}
        <figcaption className="vekt-mono mt-3 text-[11px] tracking-[0.08em] text-fg-muted lg:text-[12px]">
          {caption}
        </figcaption>
      </figure>
      <div className="flex flex-col justify-end gap-3 border-t border-hair pt-4 lg:order-1 lg:col-span-4 lg:border-t-0 lg:pt-0">
        {children}
      </div>
    </div>
  );
}

export function Lede({ children }: { children: ReactNode }) {
  return <p className="max-w-[34ch] text-[17px] leading-[1.4] lg:text-[20px]">{children}</p>;
}
