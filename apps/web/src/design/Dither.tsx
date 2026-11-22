import { DITHER_LEVELS, INKS, bayerPattern, ditherPatternId, type Ink } from './patterns';

/** Device pixels per dither cell; a 4×4 Bayer tile is CELL*4 px square. */
const CELL = 2;

const INK_VAR: Record<Ink, string> = {
  vermilion: 'var(--ink-vermilion)',
  cobalt: 'var(--ink-cobalt)',
  ink: 'var(--ink-ink)', // follows the surface: ink on paper, paper on obsidian
};

/** Mounts every dither <pattern> once (3 inks × 9 levels). Reference them with ditherFill(). */
export function DitherDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        {INKS.map((ink) =>
          DITHER_LEVELS.map((level) => {
            const { cells } = bayerPattern(level, 4);
            return (
              <pattern
                key={`${ink}-${level}`}
                id={ditherPatternId(ink, level)}
                width={4 * CELL}
                height={4 * CELL}
                patternUnits="userSpaceOnUse"
              >
                {cells.map(([x, y]) => (
                  <rect
                    key={`${x}-${y}`}
                    x={x * CELL}
                    y={y * CELL}
                    width={CELL}
                    height={CELL}
                    shapeRendering="crispEdges"
                    style={{ fill: INK_VAR[ink] }}
                  />
                ))}
              </pattern>
            );
          }),
        )}
      </defs>
    </svg>
  );
}
