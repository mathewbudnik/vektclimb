// A problem drawn over the photo: one SVG in photo pixels. Roles go by shape first and colour second:
//   hand   a plain outline            foot    the outline filled
//   start  an outline, one tail down (two for a single start hold, both hands), and an S
//   finish a double outline and a T
// Strokes are a black line under a coloured one, both non-scaling, so they read on any wall and keep their width when zoomed.
import type { PhotoSize, Pt, SprayHold, SprayRole } from '@vekt/shared';
import { useId } from 'react';
import { HALO_DARK, HALO_LIGHT, DIM_OPACITY, ROLE_INK } from './problemInk';
import { NUMBER_PX, badgeAt, finishRing, numberAt, tails } from './problemMarks';

export type ProblemHold = { id: string; role: SprayRole; points: Pt[]; removed: boolean; n?: number };

type Props = {
  holds: ProblemHold[];
  /** The picker draws every live hold of the wall faint, so each can be tapped. */
  allHolds?: SprayHold[];
  photo: PhotoSize;
  /** Screen pixels per photo pixel: tails and badges are a fixed size on screen. */
  k: number;
  /** Dim the photo outside the problem's holds. */
  dim: boolean;
  /** The hold picked in the keyboard picker. */
  chosen: string | null;
};

const DASH = '6 4';

const attr = (points: readonly Pt[], photo: PhotoSize) => points.map((p) => `${(p[0] * photo.width).toFixed(1)},${(p[1] * photo.height).toFixed(1)}`).join(' ');

/** Three strokes, widest first: a light halo, a dark halo, then the ink, so the ink keeps its contrast on any wall. */
function Outline({ points, photo, ink, width, fill, dashed }: { points: readonly Pt[]; photo: PhotoSize; ink: string; width: number; fill?: boolean; dashed?: boolean }) {
  const a = attr(points, photo);
  const dash = dashed ? { strokeDasharray: DASH } : {};
  const common = { points: a, strokeLinejoin: 'round' as const, vectorEffect: 'non-scaling-stroke' as const, ...dash };
  return (
    <>
      <polygon {...common} fill="none" stroke={HALO_LIGHT} strokeWidth={width + 4} />
      <polygon {...common} fill="none" stroke={HALO_DARK} strokeWidth={width + 2} />
      <polygon {...common} fill={fill ? ink : 'none'} {...(fill ? { fillOpacity: 0.45 } : {})} stroke={ink} strokeWidth={width} />
    </>
  );
}

function Badge({ letter, at, photo, k }: { letter: 'S' | 'T'; at: Pt; photo: PhotoSize; k: number }) {
  const cx = at[0] * photo.width;
  const cy = at[1] * photo.height;
  return (
    <>
      <circle data-badge={letter} cx={cx} cy={cy} r={9 / k} fill={ROLE_INK[letter === 'S' ? 'start' : 'finish']} stroke="black" strokeOpacity={0.6} strokeWidth={1 / k} />
      <text x={cx} y={cy} dy={4.5 / k} textAnchor="middle" fontSize={12 / k} fontWeight={700} fill="black" fontFamily="system-ui, sans-serif">{letter}</text>
    </>
  );
}

export function ProblemLayer({ holds, allHolds, photo, k, dim, chosen }: Props) {
  const maskId = `dim${useId().replace(/:/g, '')}`;
  const starts = holds.filter((h) => h.role === 'start').length;
  const used = new Set(holds.map((h) => h.id));
  const chosenAttr = (hid: string) => (hid === chosen ? { 'data-chosen': hid } : {});
  return (
    <svg viewBox={`0 0 ${photo.width} ${photo.height}`} width={photo.width} height={photo.height} className="absolute top-0 left-0" aria-hidden="true">
      {dim && (
        <>
          <defs>
            <mask id={maskId}>
              <rect width={photo.width} height={photo.height} fill="white" />
              {holds.map((h) => (
                <polygon key={h.id} data-dim-hole points={attr(h.points, photo)} fill="black" />
              ))}
            </mask>
          </defs>
          <rect data-dim width={photo.width} height={photo.height} fill="black" fillOpacity={DIM_OPACITY} mask={`url(#${maskId})`} />
        </>
      )}
      {allHolds
        ?.filter((h) => !used.has(h.id))
        .map((h) => (
          <g key={h.id} data-hold={h.id} data-faint="true" {...chosenAttr(h.id)}>
            <polygon points={attr(h.points, photo)} fill="none" stroke={HALO_DARK} strokeOpacity={0.6} strokeWidth={3.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <polygon points={attr(h.points, photo)} fill="none" stroke={HALO_LIGHT} strokeOpacity={h.id === chosen ? 1 : 0.7} strokeWidth={h.id === chosen ? 2.5 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      {holds.map((h) => {
        const ink = ROLE_INK[h.role];
        const badge = h.role === 'start' || h.role === 'finish' ? badgeAt(h.points, photo, k) : null;
        return (
          <g key={h.id} data-hold={h.id} data-role={h.role} data-removed={h.removed ? 'true' : 'false'} {...chosenAttr(h.id)}>
            {h.id === chosen && <polygon data-chosen-ring points={attr(h.points, photo)} fill="none" className="stroke-yours" strokeWidth={7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            <Outline points={h.points} photo={photo} ink={ink} width={h.role === 'foot' ? 2 : 2.5} fill={h.role === 'foot'} dashed={h.removed} />
            {h.role === 'finish' && (
              <g data-finish-ring>
                <Outline points={finishRing(h.points, photo)} photo={photo} ink={ink} width={2.5} dashed={h.removed} />
              </g>
            )}
            {h.role === 'start' &&
              tails(h.points, photo, starts === 1 ? 2 : 1, k).map(([a, b], i) => (
                <g key={i} data-tail>
                  {[[HALO_LIGHT, 7.5], [HALO_DARK, 5.5], [ink, 3.5]].map(([stroke, w]) => (
                    <line key={stroke} x1={a[0] * photo.width} y1={a[1] * photo.height} x2={b[0] * photo.width} y2={b[1] * photo.height} stroke={stroke as string} strokeWidth={w as number} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  ))}
                </g>
              ))}
            {badge && <Badge letter={h.role === 'start' ? 'S' : 'T'} at={badge} photo={photo} k={k} />}
          </g>
        );
      })}
      {/* After every outline, so no neighbouring hold is drawn over a number. */}
      {holds.map((h) => {
        if (h.n === undefined) return null;
        const badged = (h.role === 'start' || h.role === 'finish') && badgeAt(h.points, photo, k) !== null;
        const [x, y] = numberAt(h.role === 'finish' ? finishRing(h.points, photo) : h.points, photo, k, badged);
        return (
          <text key={h.id} data-number={h.n} x={x} y={y} textAnchor="middle" fontSize={NUMBER_PX / k} fontWeight={600} fill="white" stroke="black" strokeWidth={3 / k} strokeLinejoin="round" paintOrder="stroke">
            {h.n}
          </text>
        );
      })}
    </svg>
  );
}

const SWATCH = 28;
/** The four marks, small, on a dark tile so the white one shows on any page. */
function Swatch({ role }: { role: SprayRole }) {
  const ink = ROLE_INK[role];
  const hold = '6,6 22,6 22,18 6,18';
  const ring = '3,3 25,3 25,21 3,21';
  return (
    <svg viewBox={`0 0 ${SWATCH} ${SWATCH}`} width={SWATCH} height={SWATCH} className="shrink-0 rounded-md bg-[#1c1c1e]" aria-hidden="true">
      {role === 'finish' && <polygon points={ring} fill="none" stroke={ink} strokeWidth={1.5} />}
      <polygon points={role === 'finish' ? '8,8 20,8 20,16 8,16' : hold} fill={role === 'foot' ? ink : 'none'} fillOpacity={0.45} stroke={ink} strokeWidth={role === 'foot' ? 1.5 : 2} />
      {role === 'start' && (
        <>
          <line x1={11} y1={18} x2={11} y2={25} stroke={ink} strokeWidth={2} />
          <line x1={17} y1={18} x2={17} y2={25} stroke={ink} strokeWidth={2} />
        </>
      )}
    </svg>
  );
}

const WORD: Record<SprayRole, string> = { start: 'Start', hand: 'Hand', foot: 'Foot', finish: 'Finish' };
const NOTE: Record<SprayRole, string> = { start: 'S, tails', hand: 'plain outline', foot: 'filled', finish: 'T, double outline' };

/** The key under the photo: each mark with its word. */
export function Legend() {
  return (
    <ul data-legend className="flex flex-wrap gap-x-4 gap-y-2 px-4 py-2 text-[13px] text-fg-muted">
      {(['start', 'hand', 'foot', 'finish'] as const).map((r) => (
        <li key={r} className="flex items-center gap-2" title={NOTE[r]}>
          <Swatch role={r} />
          <span>{WORD[r]}</span>
        </li>
      ))}
    </ul>
  );
}

