// The hold outlines and, for the selected hold, its handles: one SVG in photo pixels. Strokes are two lines (black under white) with
// vector-effect non-scaling-stroke, so they read on any wall colour and keep their width when the photo is zoomed.
import type { PhotoSize, Pt, SprayHold } from '@vekt/shared';
import { memo } from 'react';
import { DimWall } from './DimWall';
import { handleSizes } from './holdEdits';

export type HoldStyle = 'plain' | 'selected' | (string & {});
/** S6: a style `heat-0` to `heat-4` shades the hold by how many problems use it (the hold use heatmap). One ink, five steps; 0 is a dashed outline with no fill. */
export const HEAT_OPACITY = [0, 0.2, 0.4, 0.6, 0.8] as const;
const heatBin = (style: HoldStyle): 0 | 1 | 2 | 3 | 4 | null => {
  const m = /^heat-([0-4])$/.exec(style);
  return m ? (Number(m[1]) as 0 | 1 | 2 | 3 | 4) : null;
};
export type HoldPreview = { id: string; points: Pt[]; bad?: boolean } | null;

type Props = {
  holds: SprayHold[];
  selected: string | null;
  point: number | null;
  preview: HoldPreview;
  photo: PhotoSize;
  /** Screen pixels per photo pixel: handles are drawn at a fixed size on screen. */
  k?: number;
  /** S3 adds role styles here without changing the other props. */
  styleOf?: (id: string) => HoldStyle;
  /** The holds to keep bright while the rest of the wall dims. None: no dim. */
  lit?: (id: string) => boolean;
};

const pointsAttr = (points: Pt[], photo: PhotoSize) => points.map((p) => `${(p[0] * photo.width).toFixed(1)},${(p[1] * photo.height).toFixed(1)}`).join(' ');

const Outline = memo(function Outline({ id, points, photo, style, bad }: { id: string; points: Pt[]; photo: PhotoSize; style: HoldStyle; bad: boolean }) {
  const attr = pointsAttr(points, photo);
  const accent = bad ? 'stroke-red' : style === 'selected' ? 'stroke-yours' : 'stroke-white';
  const heat = heatBin(style);
  const dash = heat === 0 ? '4 3' : undefined;
  return (
    <g data-hold={id} data-hold-style={bad ? 'error' : style}>
      {heat !== null && heat > 0 && <polygon points={attr} fill="white" fillOpacity={0.35} stroke="none" />}
      {heat !== null && heat > 0 && <polygon points={attr} fill="currentColor" fillOpacity={HEAT_OPACITY[heat]} className="text-fg" stroke="none" />}
      <polygon points={attr} fill="none" stroke="black" strokeOpacity={0.45} strokeWidth={3} strokeLinejoin="round" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      <polygon points={attr} fill="none" className={accent} strokeWidth={style === 'selected' || bad ? 2 : 1.5} strokeLinejoin="round" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
    </g>
  );
});

function Handles({ points, point, photo, k }: { points: Pt[]; point: number | null; photo: PhotoSize; k: number }) {
  const sizes = handleSizes(points, photo, k);
  const n = points.length;
  return (
    <g>
      {points.map((p, i) => {
        const q = points[(i + 1) % n]!;
        const mx = ((p[0] + q[0]) / 2) * photo.width;
        const my = ((p[1] + q[1]) / 2) * photo.height;
        return (
          <g key={`m${i}`} data-hold-mid={i}>
            <circle cx={mx} cy={my} r={sizes.mid[i]} fill="transparent" />
            <circle cx={mx} cy={my} r={sizes.midDot} className="fill-yours" />
          </g>
        );
      })}
      {points.map((p, i) => (
        <g key={`p${i}`} data-hold-point={i} data-selected={point === i ? 'true' : undefined}>
          <circle cx={p[0] * photo.width} cy={p[1] * photo.height} r={sizes.vertex[i]} fill="transparent" />
          <circle cx={p[0] * photo.width} cy={p[1] * photo.height} r={sizes.dot} className={point === i ? 'fill-yours stroke-bg' : 'fill-bg stroke-yours'} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </g>
  );
}

export function HoldLayer({ holds, selected, point, preview, photo, k = 1, styleOf, lit }: Props) {
  const shown = (h: SprayHold): Pt[] => (preview && preview.id === h.id ? preview.points : h.points);
  const sel = selected === null ? undefined : holds.find((h) => h.id === selected);
  const bright = lit ? holds.filter((h) => lit(h.id)) : [];
  return (
    <svg viewBox={`0 0 ${photo.width} ${photo.height}`} width={photo.width} height={photo.height} className="absolute top-0 left-0" aria-hidden="true">
      {bright.length > 0 && <DimWall photo={photo} lit={bright.map(shown)} rest={holds.filter((h) => !lit!(h.id)).map(shown)} />}
      {holds.map((h) => (
        <Outline key={h.id} id={h.id} points={shown(h)} photo={photo} style={h.id === selected ? 'selected' : (styleOf?.(h.id) ?? 'plain')} bad={preview?.id === h.id && preview.bad === true} />
      ))}
      {sel && <Handles points={shown(sel)} point={point} photo={photo} k={k} />}
    </svg>
  );
}
