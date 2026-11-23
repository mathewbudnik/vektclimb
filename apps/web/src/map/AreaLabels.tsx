import { COLOR } from './print';
import { AREA_FONT, type PlacedArea } from './areaPlacement';

/** Words print in the text vermilion (darker, for contrast); fills and dots keep COLOR. */
const TEXT = { ...COLOR, v: 'var(--ink-vermilion-text)' } as const;

/**
 * Area names above their clusters: Hanken 600 in the holder's ink (cobalt for you and your crew,
 * vermilion for anyone else, plain ink when open) on a paper halo. No box. A tap selects the area.
 */
export function AreaLabels({
  labels,
  ink,
  selected,
  dimAll,
}: {
  labels: PlacedArea[];
  ink: Map<string, 'c' | 'v' | 'k'>;
  /** The area being framed: the others step back. */
  selected: string | null;
  /** A wall is selected: every area name steps back. */
  dimAll: boolean;
}) {
  return (
    <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" data-area-labels>
      {labels.map((l) => {
        const dim = dimAll || (selected !== null && selected !== l.id);
        const [x0, y0, x1, y1] = l.box;
        return (
          <g
            key={l.id}
            data-area-id={l.id}
            data-ink={ink.get(l.id) ?? 'k'}
            opacity={dim ? 0.3 : 1}
            className="pointer-events-auto cursor-pointer"
            style={{ transition: 'opacity var(--fade-ms) linear' }}
          >
            {/* Invisible touch target, 28 px high around the name. */}
            <rect x={Math.min(x0, (x0 + x1) / 2 - 22)} y={(y0 + y1) / 2 - 14} width={Math.max(x1 - x0, 44)} height={28} fill="transparent" />
            <text
              x={l.x}
              y={l.y}
              fontSize={AREA_FONT}
              fontWeight={600}
              fill={TEXT[ink.get(l.id) ?? 'k']}
              stroke="var(--bg)"
              strokeWidth={3}
              strokeLinejoin="round"
              paintOrder="stroke"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {l.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
