import type { LayerStateDTO } from '@vekt/shared';
import type { Face } from '@vekt/geometry';

export type Ink = 'c' | 'v' | 'k';
export type Viewer = { userId: string | null; crewUserIds: Set<string> };
export type Inks = { faces: Ink | 'both'; top: 'c' | 'v' | 'both' | null };

/** Ink by holder, relative to the viewer: you or your crew cobalt, anyone else vermilion, contested both, open ink. */
export function inkFor(layer: LayerStateDTO | undefined, viewer: Viewer): Inks {
  if (!layer || (!layer.holder && !layer.contested)) return { faces: 'k', top: null };
  if (layer.contested) return { faces: 'both', top: 'both' };
  const mine = layer.holder !== null && (layer.holder.userId === viewer.userId || viewer.crewUserIds.has(layer.holder.userId));
  return mine ? { faces: 'c', top: 'c' } : { faces: 'v', top: 'v' };
}

const COLOR = { c: '#2B59C3', v: '#E84A27', k: '#141414' } as const;
const ANGLE = { c: 15, v: 75, k: 45 } as const;
const DENSE_R = { c: 1.25, v: 1.25, k: 0.85 } as const;

/** A halftone cell: one dot at the centre and four quarter dots at the corners, so the tile repeats seamlessly. */
function Halftone({ id, ink, r, grid }: { id: string; ink: Ink; r: number; grid: number }) {
  const q = r * 0.6;
  const fill = COLOR[ink];
  return (
    <pattern id={id} width={grid} height={grid} patternUnits="userSpaceOnUse" patternTransform={`rotate(${ANGLE[ink]})`}>
      <circle cx={grid / 2} cy={grid / 2} r={r} fill={fill} />
      {[0, grid].flatMap((x) => [0, grid].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={q} fill={fill} />))}
    </pattern>
  );
}

const MASKS = [
  { id: 'mUp', x1: 0, y1: 1, x2: 0, y2: 0, lo: 0.12 },
  { id: 'mDn', x1: 0, y1: 0, x2: 0, y2: 1, lo: 0.12 },
  { id: 'mL', x1: 0, y1: 0, x2: 1, y2: 0, lo: 0.2 },
  { id: 'mR', x1: 1, y1: 0, x2: 0, y2: 0, lo: 0.2 },
];

/** Halftone screens and the four gradient masks that fade them across a face. Mount once per map. */
export function PrintPatterns() {
  return (
    <defs>
      {(['c', 'v', 'k'] as const).map((k) => (
        <g key={k}>
          <Halftone id={`ht-d-${k}`} ink={k} r={DENSE_R[k]} grid={2.4} />
          <Halftone id={`ht-t-${k}`} ink={k} r={0.55} grid={2.4} />
        </g>
      ))}
      {(['c', 'v'] as const).map((k) => (
        <Halftone key={k} id={`ht-top-${k}`} ink={k} r={0.6} grid={2.2} />
      ))}
      {MASKS.map((m) => (
        <g key={m.id}>
          <linearGradient id={`${m.id}-g`} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}>
            <stop offset={0} stopColor="#fff" stopOpacity={1} />
            <stop offset={1} stopColor="#fff" stopOpacity={m.lo} />
          </linearGradient>
          <mask id={m.id} maskContentUnits="objectBoundingBox">
            <rect width={1} height={1} fill={`url(#${m.id}-g)`} />
          </mask>
        </g>
      ))}
    </defs>
  );
}

const pointsOf = (f: Face) => f.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** Right-facing: the projected first edge runs with dx·dy < 0. */
export const facesRight = (f: Face) => (f.pts[1]![0] - f.pts[0]![0]) * (f.pts[1]![1] - f.pts[0]![1]) < 0;

const EDGE = { stroke: '#141414', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
const multiply = { mixBlendMode: 'multiply' as const };

type FaceProps = { face: Face; ink: Inks['faces']; hover?: boolean; dash?: string };

/** One side face: thin screen, dense screen fading across it, the other ink overprinted when contested, a 1 px edge. */
export function PrintFace({ face, ink, hover = false, dash }: FaceProps) {
  const right = facesRight(face);
  const p = pointsOf(face);
  const main: Ink = ink === 'both' ? (right ? 'v' : 'c') : ink;
  const other: Ink = main === 'c' ? 'v' : 'c';
  const dense = Math.min(1, 0.85 + (hover ? 0.25 : 0));
  return (
    <>
      <polygon points={p} fill={`url(#ht-t-${main})`} />
      <polygon points={p} fill={`url(#ht-d-${main})`} mask={`url(#${right ? 'mUp' : 'mL'})`} opacity={dense} data-dense />
      {ink === 'both' && (
        <polygon points={p} fill={`url(#ht-d-${other})`} mask={`url(#${right ? 'mDn' : 'mR'})`} style={multiply} />
      )}
      <polygon data-face points={p} fill="none" strokeDasharray={dash} {...EDGE} />
    </>
  );
}

/** A top: paper underlay, the tint of the wall's own ink (contested splits both), then the edge. */
export function PrintTop({ face, top }: { face: Face; top: Inks['top'] }) {
  const p = pointsOf(face);
  return (
    <>
      <polygon points={p} fill="#F4F3EE" />
      {top === 'both' ? (
        <>
          <polygon points={p} fill="url(#ht-top-v)" mask="url(#mR)" />
          <polygon points={p} fill="url(#ht-top-c)" mask="url(#mL)" />
        </>
      ) : (
        top && <polygon points={p} fill={`url(#ht-top-${top})`} />
      )}
      <polygon points={p} fill="none" {...EDGE} />
    </>
  );
}
