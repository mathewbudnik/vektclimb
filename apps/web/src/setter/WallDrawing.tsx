// A wall seen from above, in the gym-map frame: the pads around it, the wall line, its zone and a dot per climb in
// its hold colour. The climber map turns the same coordinates into its 3D pins, so a dot placed here lands there.
import type { MouseEvent } from 'react';

type Pt = [number, number];
export type DrawnClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };

type Props = {
  polyline: Pt[];
  zone: Pt[] | null;
  pads: Pt[][];
  climbs: DrawnClimb[];
  selectedId?: string;
  /** Called with the tapped point in the gym-map frame. */
  onPick?: (pt: Pt) => void;
  /** Called when a dot is tapped (when there is no onPick). */
  onSelect?: (id: string) => void;
};

const MARGIN = 40;

/** The wall's bounding box (line and zone) plus a margin, as [x, y, width, height]. */
export function fitBox(points: Pt[]): [number, number, number, number] {
  if (points.length === 0) return [0, 0, 100, 100];
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - MARGIN;
  const y0 = Math.min(...ys) - MARGIN;
  return [x0, y0, Math.max(...xs) + MARGIN - x0, Math.max(...ys) + MARGIN - y0];
}

const path = (pts: Pt[], close = false) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ') + (close ? ' Z' : '');

/** Light hold colours get dark text. */
const textOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 160 ? '#121214' : '#ffffff';
};

export function WallDrawing({ polyline, zone, pads, climbs, selectedId, onPick, onSelect }: Props) {
  const box = fitBox([...polyline, ...(zone ?? []), ...climbs.flatMap((c) => (c.pin ? [c.pin] : []))]);
  const size = Math.max(box[2], box[3]);
  const r = size * 0.028;

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return;
    const svg = e.currentTarget;
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onPick([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
  };

  return (
    <svg
      viewBox={box.join(' ')}
      className={`block h-auto max-h-[50dvh] w-full touch-manipulation bg-tile ${onPick ? 'cursor-crosshair' : ''}`}
      onClick={pick}
      role={onPick ? 'button' : 'img'}
      aria-label={onPick ? 'Wall drawing: tap where the climb starts' : 'Wall drawing'}
    >
      {pads.map((p, i) => (
        <path key={i} d={path(p, true)} fill="var(--color-hair)" stroke="none" />
      ))}
      {zone && <path d={path(zone, true)} fill="none" stroke="var(--color-fg-muted)" strokeWidth={size * 0.004} strokeDasharray={`${size * 0.012} ${size * 0.008}`} />}
      <path d={path(polyline)} fill="none" stroke="var(--color-fg)" strokeWidth={size * 0.012} strokeLinecap="round" strokeLinejoin="round" />
      {climbs.map((c) =>
        c.pin ? (
          <g
            key={c.id}
            data-climb={c.id}
            onClick={onPick || !onSelect ? undefined : () => onSelect(c.id)}
            className={onSelect && !onPick ? 'cursor-pointer' : undefined}
          >
            {c.id === selectedId && <circle cx={c.pin[0]} cy={c.pin[1]} r={r * 1.45} fill="none" stroke="var(--color-indigo)" strokeWidth={r * 0.3} />}
            <circle cx={c.pin[0]} cy={c.pin[1]} r={r} fill={c.hex} stroke={c.hex2 ?? 'var(--color-fg)'} strokeWidth={r * (c.hex2 ? 0.35 : 0.08)} />
            <text x={c.pin[0]} y={c.pin[1]} dy="0.35em" textAnchor="middle" fontSize={r * 0.95} fontWeight={600} fill={textOn(c.hex)} pointerEvents="none">
              {c.label}
            </text>
          </g>
        ) : null,
      )}
    </svg>
  );
}
