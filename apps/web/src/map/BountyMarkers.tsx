// One small badge per wall that carries a bounty for the viewer's tier (territory-bounties spec).
// Phosphor duotone placeholders until the art phase: a trophy for a hold bounty, a bolt for a climb
// bounty. It never says an amount: the numbers live on the wall sheet and the zones sheet.
import { iconPaths } from '../design/icons';
import type { Box, Pt } from './model';

export type BountyMarker = { wallId: string; at: Pt; hold: boolean; climb: boolean; sealed: boolean };

const R = 11;
const ICON = 13;

/** The screen box a badge covers, so area labels can be placed clear of it. */
export function bountyBox(m: BountyMarker): Box {
  const [x, y] = m.at;
  const half = m.hold && m.climb ? 2 * R - 3 : R;
  return [x - half, y - R, x + half, y + R];
}

function Glyph({ name, x, y }: { name: 'trophy' | 'flash'; x: number; y: number }) {
  const p = iconPaths(name);
  return (
    <g transform={`translate(${x - ICON / 2} ${y - ICON / 2}) scale(${ICON / 256})`} fill="var(--indigo)">
      <path d={p.fill} opacity={0.25} />
      <path d={p.line} />
    </g>
  );
}

export function BountyMarkers({ markers, selected }: { markers: BountyMarker[]; selected: string | null }) {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible" data-bounty-markers>
      {markers.map((m) => {
        const [x, y] = m.at;
        const kinds = [m.hold && 'hold', m.climb && 'climb'].filter(Boolean).join(' ');
        const both = m.hold && m.climb;
        return (
          <g key={m.wallId} data-bounty-marker={m.wallId} data-bounty-kinds={kinds} data-bounty-sealed={m.sealed ? '' : undefined} opacity={selected !== null && selected !== m.wallId ? 0.3 : 1}>
            <rect x={x - (both ? 2 * R - 3 : R)} y={y - R} width={both ? 4 * R - 6 : 2 * R} height={2 * R} rx={R} fill="var(--bg)" stroke="var(--indigo)" strokeWidth={1.5} />
            {both ? (
              <>
                <Glyph name="trophy" x={x - R + 3} y={y} />
                <Glyph name="flash" x={x + R - 3} y={y} />
              </>
            ) : (
              <Glyph name={m.hold ? 'trophy' : 'flash'} x={x} y={y} />
            )}
          </g>
        );
      })}
    </svg>
  );
}
