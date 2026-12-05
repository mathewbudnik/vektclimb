// On each wall piece of the Individual Map, one chip per climb in your bracket you have not sent there (owner
// 2026-12-04): its grade, on its hold colour. A check when none are left. The map shows none of this with the whole
// gym on screen: the chips appear once you zoom in (GymMap decides when).
import type { LeftClimb } from './leftClimbs';
import type { Box, Pt } from './model';

export type LeftMark = { wallId: string; at: Pt; climbs: LeftClimb[] };

const W = 21;
const H = 13;
const GAP = 1.5;
const CHECK = 16;
/** Chips per row: a piece's chips stay a compact block, no wider than three. */
const colsOf = (n: number) => (n <= 3 ? n : n === 4 ? 2 : 3);
function sizeOf(n: number): Pt {
  if (n === 0) return [CHECK, CHECK];
  const cols = colsOf(n);
  const rows = Math.ceil(n / cols);
  return [cols * W + (cols - 1) * GAP, rows * H + (rows - 1) * GAP];
}
const boxAt = ([x, y]: Pt, [w, h]: Pt): Box => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
const hit = (a: Box, b: Box) => a[0] < b[2] + 2 && b[0] < a[2] + 2 && a[1] < b[3] + 2 && b[1] < a[3] + 2;

/** Each block sits on its own piece; one that would touch another block or a bounty badge slides to the nearest clear spot. */
export function spreadLeftMarks(marks: LeftMark[], taken: Box[], width: number): LeftMark[] {
  const used = [...taken];
  const dirs: Pt[] = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const steps: Pt[] = [[0, 0], ...[10, 18, 26, 36, 48].flatMap((d) => dirs.map(([dx, dy]) => [dx * d, dy * d] as Pt))];
  return marks.map((m) => {
    const size = sizeOf(m.climbs.length);
    // Kept on screen: a block on a piece at the map's edge moves in.
    const home: Pt = [Math.min(width - size[0] / 2 - 6, Math.max(size[0] / 2 + 6, m.at[0])), m.at[1]];
    const at = steps.map(([dx, dy]) => [home[0] + dx, home[1] + dy] as Pt).filter((p) => p[0] >= size[0] / 2 + 6 && p[0] <= width - size[0] / 2 - 6).find((p) => !used.some((u) => hit(boxAt(p, size), u))) ?? home;
    used.push(boxAt(at, size));
    return { ...m, at };
  });
}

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
      {marks.map(({ wallId, at: [x, y], climbs }) => {
        const [w, h] = sizeOf(climbs.length);
        const cols = colsOf(climbs.length);
        return (
          <g key={wallId} data-left-wall={wallId} data-left={climbs.length} className="vekt-chips-in" opacity={selected === null ? 1 : selected === wallId ? 0 : 0.3}>
            {climbs.length === 0 ? (
              <>
                <rect x={x - CHECK / 2} y={y - CHECK / 2} width={CHECK} height={CHECK} rx={5} fill="var(--tile)" stroke="var(--bg)" strokeWidth={1.5} />
                <path d={`M${x - 4} ${y + 0.5}l2.8 2.8l5.2 -6`} fill="none" stroke="var(--fg-muted)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              climbs.map((c, i) => {
                const cx = x - w / 2 + (i % cols) * (W + GAP);
                const cy = y - h / 2 + Math.floor(i / cols) * (H + GAP);
                return (
                  <g key={c.id} data-left-climb={c.grade}>
                    <rect x={cx} y={cy} width={W} height={H} rx={4} fill={c.hex} stroke="var(--fg)" strokeWidth={1} />
                    <text x={cx + W / 2} y={cy + H / 2 + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={800} fill={inkOn(c.hex)}>
                      {c.grade}
                    </text>
                  </g>
                );
              })
            )}
          </g>
        );
      })}
    </svg>
  );
}
