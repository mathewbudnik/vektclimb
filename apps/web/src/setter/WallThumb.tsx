// A wall as a small 3D picture, for a card: the same stood-up faces the wall page draws (WallView3D), at the setter
// map's turn so it faces the way setters see it on the map, with no dots, floor or controls. Lit faces lighter,
// shaded faces darker, one hairline round each face.
import { buildFaces, wallParts, type Part } from '@vekt/geometry';
import { PLASTIC_ANGLE } from './GymFloorMap';

type Pt = [number, number];
const WALL_HEIGHT = 40;
const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

export function WallThumb({ polyline, parts, className = 'h-16 w-24' }: { polyline: Pt[]; parts?: Part[] | null; className?: string }) {
  if (polyline.length < 2 && !parts?.length) return null;
  const view = { angle: PLASTIC_ANGLE };
  const faces = buildFaces(wallParts({ polyline, parts }), WALL_HEIGHT, view).sort((a, b) => a.depth - b.depth);
  if (faces.length === 0) return null;
  const pts = faces.flatMap((f) => f.pts);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(1, Math.max(...xs) - x);
  const h = Math.max(1, Math.max(...ys) - y);
  const m = Math.max(w, h) * 0.08;
  return (
    <svg viewBox={`${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`} className={`shrink-0 ${className}`} aria-hidden="true" data-outline data-wall-thumb>
      {faces.map((face) => (
        <g key={face.key}>
          <polygon points={poly(face.pts)} fill={face.cap && !face.floor ? 'var(--color-bg)' : 'var(--color-tile)'} />
          {!face.cap && <polygon points={poly(face.pts)} fill="var(--color-fg)" fillOpacity={0.22 - face.shade * 0.16} />}
          <polygon points={poly(face.pts)} fill="none" stroke="var(--color-fg)" strokeOpacity={0.7} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </g>
      ))}
    </svg>
  );
}
