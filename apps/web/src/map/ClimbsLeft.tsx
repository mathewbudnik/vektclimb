// On the Individual Map, one chip per climb in your bracket you have not sent (owner 2026-12-04): its grade, on its
// hold colour, centred on the spot Plastic gives that climb, so a zoomed-in map matches Plastic's wall view (owner
// 2026-12-05). Chips are never nudged: close climbs overlap as they do in Plastic and part as you zoom in. A cleared
// piece shows a check on its middle. The map shows none of this with the whole gym on screen (GymMap decides when).
import type { LeftClimb } from './leftClimbs';
import type { Pt } from './model';

export type LeftChip = LeftClimb & { at: Pt };
/** `at` is the piece's middle, where a cleared piece's check goes; each chip carries its own spot. */
export type LeftMark = { wallId: string; at: Pt; climbs: LeftChip[] };

const W = 21;
const H = 13;
const CHECK = 16;

/** Dark text on a light hold colour, light on a dark one. */
function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#171326';
  const n = parseInt(m[1]!, 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.58 ? '#171326' : '#FFFFFF';
}

export function ClimbsLeft({ marks, selected }: { marks: LeftMark[]; selected: string | null }) {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible" data-climbs-left>
      {marks.map(({ wallId, at: [x, y], climbs }) => (
        <g key={wallId} data-left-wall={wallId} data-left={climbs.length} className="vekt-chips-in" opacity={selected === null ? 1 : selected === wallId ? 0 : 0.3}>
          {climbs.length === 0 ? (
            <>
              <rect x={x - CHECK / 2} y={y - CHECK / 2} width={CHECK} height={CHECK} rx={5} fill="var(--tile)" stroke="var(--bg)" strokeWidth={1.5} />
              <path d={`M${x - 4} ${y + 0.5}l2.8 2.8l5.2 -6`} fill="none" stroke="var(--fg-muted)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            climbs.map((c) => (
              <g key={c.id} data-left-climb={c.grade} data-climb-id={c.id} data-at={`${c.at[0].toFixed(1)} ${c.at[1].toFixed(1)}`}>
                <rect x={c.at[0] - W / 2} y={c.at[1] - H / 2} width={W} height={H} rx={4} fill={c.hex} stroke="var(--fg)" strokeWidth={1} />
                <text x={c.at[0]} y={c.at[1] + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={inkOn(c.hex)}>
                  {c.grade}
                </text>
              </g>
            ))
          )}
        </g>
      ))}
    </svg>
  );
}
