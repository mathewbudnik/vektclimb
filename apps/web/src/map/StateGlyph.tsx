import type { Glyph } from './labels';

/**
 * The state marker beside a tag, readable without colour: a filled square is held, a square cut
 * by its diagonal (two inks, one rule through it) is contested, a hatched square is fading.
 * Neutral walls get none.
 */
export function StateGlyph({ kind, x, y, size, inverse = false }: { kind: NonNullable<Glyph>; x: number; y: number; size: number; inverse?: boolean }) {
  const s = size;
  const line = inverse ? 'var(--bg)' : 'var(--fg)';
  const id = `glyph-hatch-${inverse ? 'i' : 'n'}`;
  return (
    <g data-state-glyph={kind} transform={`translate(${x} ${y})`} pointerEvents="none" shapeRendering="crispEdges">
      {kind === 'fading' && (
        <defs>
          <pattern id={id} width={3} height={3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={1} height={3} fill={line} />
          </pattern>
        </defs>
      )}
      {kind === 'held' && <rect width={s} height={s} fill="var(--ink-cobalt)" stroke={line} strokeWidth={1} />}
      {kind === 'contested' && (
        <>
          <rect width={s} height={s} fill="none" stroke={line} strokeWidth={1} />
          <polygon points={`0,0 ${s},0 0,${s}`} fill="var(--ink-vermilion)" />
          <polygon points={`${s},0 ${s},${s} 0,${s}`} fill="var(--ink-cobalt)" />
          <line x1={s} y1={0} x2={0} y2={s} stroke={line} strokeWidth={1} />
          <rect width={s} height={s} fill="none" stroke={line} strokeWidth={1} />
        </>
      )}
      {kind === 'fading' && (
        <>
          <rect width={s} height={s} fill={`url(#${id})`} />
          <rect width={s} height={s} fill="none" stroke={line} strokeWidth={1} />
        </>
      )}
    </g>
  );
}
