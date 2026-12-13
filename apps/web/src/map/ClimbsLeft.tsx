// On the Individual Map, one chip per climb you have not sent (owner 2026-12-04): its grade, on its hold colour, on
// the face of its wall, spread evenly in Plastic's order (owner 2026-12-11; map/pinPlacement). A tap on a chip opens
// that climb (owner 2026-12-11): each chip's touch target reaches up to 22 px out, less where a neighbour is closer,
// so a tap always lands on the nearest chip. A cleared piece shows a check on its middle. The map shows none of this
// with the whole gym on screen (GymMap decides when).
import type { LeftClimb } from './leftClimbs';
import type { Pt } from './model';
import { useTurnedOn } from '../design/useTurnedOn';

export type LeftChip = LeftClimb & { at: Pt };
/** `at` is the piece's middle, where a cleared piece's check goes; each chip carries its own spot. */
export type LeftMark = { wallId: string; at: Pt; climbs: LeftChip[] };

const W = 21;
const H = 13;
const CHECK = 16;
/** A chip's touch target: 44 px across when its neighbours allow, never under the chip itself. */
const HIT = 22;
const HIT_MIN = 11;

/** Each chip's touch radius: half the way to its nearest neighbour (any wall), within HIT_MIN..HIT. */
export function hitRadii(at: Pt[]): number[] {
  return at.map((p, i) => {
    let near = Infinity;
    at.forEach((q, j) => {
      if (j !== i) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1]));
    });
    return Math.max(HIT_MIN, Math.min(HIT, near / 2));
  });
}

/** Dark text on a light hold colour, light on a dark one. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#171326';
  const n = parseInt(m[1]!, 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.58 ? '#171326' : '#FFFFFF';
}

/** `hot`: the climb whose chip is hidden while its press-and-hold menu is open (the menu draws it at the centre). */
export function ClimbsLeft({ marks, selected, hot = null }: { marks: LeftMark[]; selected: string | null; hot?: string | null }) {
  const all = marks.flatMap((m) => m.climbs);
  const radii = new Map(hitRadii(all.map((c) => c.at)).map((r, i) => [all[i]!.id, r]));
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible" data-climbs-left>
      {marks.map(({ wallId, at: [x, y], climbs }) => (
        <g
          key={wallId}
          data-left-wall={wallId}
          data-left={climbs.length}
          className="vekt-chips-in"
          opacity={selected === null ? 1 : selected === wallId ? 0 : 0.3}
          // The open wall's chips are hidden under its sheet's own list: they take no taps.
          pointerEvents={selected === wallId ? 'none' : undefined}
        >
          {climbs.length === 0 ? (
            <>
              <rect x={x - CHECK / 2} y={y - CHECK / 2} width={CHECK} height={CHECK} rx={5} fill="var(--tile)" stroke="var(--bg)" strokeWidth={1.5} />
              <path d={`M${x - 4} ${y + 0.5}l2.8 2.8l5.2 -6`} fill="none" stroke="var(--fg-muted)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </>
          ) : (
            climbs.map((c) => (
              <g key={c.id} data-left-climb={c.grade} data-climb-id={c.id} data-chip-wall={wallId} data-at={`${c.at[0].toFixed(1)} ${c.at[1].toFixed(1)}`} className="pointer-events-auto cursor-pointer" opacity={c.id === hot ? 0 : undefined}>
                <circle data-chip-hit cx={c.at[0]} cy={c.at[1]} r={radii.get(c.id) ?? HIT_MIN} fill="transparent" />
                <rect x={c.at[0] - W / 2} y={c.at[1] - H / 2} width={W} height={H} rx={4} fill={c.hex} stroke="var(--fg)" strokeWidth={1} />
                <text x={c.at[0]} y={c.at[1] + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={600} fill={inkOn(c.hex)}>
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

/**
 * The focused climb (owner 2026-12-11: "it should blimp up and close everything out around you"): its chip at twice
 * the size with a ring, springing up from its spot on the lifted wall. The rest of the map sits under a scrim.
 */
export function FocusChip({ at: [x, y], grade, hex, reduced, sent = false }: { at: Pt; grade: string; hex: string; reduced: boolean; sent?: boolean }) {
  const turned = useTurnedOn(sent);
  // A sent climb's chip carries the same check a cleared piece shows, ahead of its grade.
  const w = sent ? 62 : 44;
  const h = 28;
  const tx = sent ? 9 : 0;
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible" data-focus-chip={grade} data-focus-sent={sent || undefined}>
      <g transform={`translate(${x} ${y})`}>
        <g className={reduced ? undefined : 'vekt-focus-pop'}>
          <g className={turned && !reduced ? 'vekt-chip-sent' : undefined}>
            <rect x={-w / 2 - 4} y={-h / 2 - 4} width={w + 8} height={h + 8} rx={12} fill="none" stroke="var(--fg)" strokeWidth={2} />
            <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={9} fill={hex} stroke="var(--bg)" strokeWidth={1.5} />
            {sent && (
              <path
                d="M-24 0.5l3.6 3.6l6.6 -7.6"
                pathLength={1}
                className={turned && !reduced ? 'vekt-stroke-draw' : undefined}
                fill="none"
                stroke={inkOn(hex)}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <text x={tx} y={6.5} textAnchor="middle" fontSize={18} fontWeight={600} fill={inkOn(hex)}>
              {grade}
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}
