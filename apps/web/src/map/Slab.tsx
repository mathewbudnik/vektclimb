// One divider between two zones on the Territory map (dividers.ts works out what shows of it).
import { memo } from 'react';
import type { DividerPaths } from './dividers';

const GREY = { side: '#83838E', end: '#62626C', top: '#A9A9B4' } as const;

/** No wall id and no pointer events: a tap goes to the wall behind it. turnDom.ts rewrites the paths while the map turns. */
export const Slab = memo(function Slab({ id, paths, opacity }: { id: string; paths: DividerPaths; opacity: number }) {
  return (
    <g data-divider={id} aria-hidden="true" pointerEvents="none" style={{ opacity: `calc(var(--rise, 1) * ${opacity})`, transition: 'opacity 150ms' }}>
      {(['side', 'end', 'top'] as const).map((k) => (
        // Edged in its own grey: its pieces are cut column by column, and an outline would draw every cut.
        <path key={k} data-slab={k} d={paths[k]} fill={GREY[k]} stroke={GREY[k]} strokeWidth={0.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      ))}
    </g>
  );
});
