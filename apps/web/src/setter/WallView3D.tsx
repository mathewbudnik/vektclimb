// One wall in 3D, drawn the way the climber map draws it (`buildFaces` at a 45° turn), with each climb as the map's
// grade chip (its grade on its hold colour) on the floor at its spot, where the map puts it. A tap on a face sets the
// spot at the foot of that face, on the side that was tapped; a tap on the floor sets it there. Turn buttons bring the
// far side of the wall round.
import { useState, type MouseEvent } from 'react';
import { buildFaces, depthAt, projector, tapOnParts, wallParts, type Face, type Part } from '@vekt/geometry';
import { pill } from '../design/pill';
import { DEFAULT_ANGLE, SNAP } from '../map/camera';

type Pt = [number, number];

/** A climb as the wall draws it: its spot (none yet, before it's placed), hold colours and grade label. */
export type DrawnClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };

type Props = {
  polyline: Pt[];
  zone: Pt[] | null;
  pads: Pt[][];
  /** The wall's 3D pieces when it has them (the Arch); otherwise its outline stands up as one block. */
  parts?: Part[] | null;
  climbs: DrawnClimb[];
  selectedId?: string;
  /** The turn it opens at; the climber map's opening turn for the gym, so the two match. */
  angle?: number;
  /** Called with the spot for a tap, in the gym-map frame. */
  onPick?: (pt: Pt) => void;
  /** Called when a dot is tapped (when there is no onPick). */
  onSelect?: (id: string) => void;
  /** A shorter drawing, for inside a sheet. */
  compact?: boolean;
};

/** Wall height in plan units: the height the climber map stands every wall at (the worker's WALL_HEIGHT). */
export const WALL_HEIGHT = 40;
const MARGIN = 14;

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

/** Light hold colours get dark text. */
const textOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 160 ? '#121214' : '#ffffff';
};

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

/** The screen box around the wall's faces, its zone and its climbs' spots, as an SVG viewBox. */
export function boxOf(points: Pt[]): [number, number, number, number] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - MARGIN;
  const y0 = Math.min(...ys) - MARGIN;
  return [x0, y0, Math.max(...xs) + MARGIN - x0, Math.max(...ys) + MARGIN - y0];
}

type Item = { kind: 'face'; face: Face; depth: number } | { kind: 'climb'; climb: DrawnClimb & { pin: Pt }; at: Pt; depth: number };

export function WallView3D({ polyline, zone, pads, parts, climbs, selectedId, angle = DEFAULT_ANGLE, onPick, onSelect, compact = false }: Props) {
  const [turn, setTurn] = useState(angle);
  const view = { angle: turn };
  const proj = projector(view);
  const pieces = wallParts({ polyline, parts });
  const faces = buildFaces(pieces, WALL_HEIGHT, view);
  const floor = (p: Pt): Pt => proj(p[0], p[1], 0);

  const placed = climbs.filter((c): c is DrawnClimb & { pin: Pt } => c.pin !== null);
  // Spots and faces share one painter's order, so a spot behind the wall is hidden by it, as it would be in the gym.
  const items: Item[] = [
    ...faces.map((face): Item => ({ kind: 'face', face, depth: face.depth })),
    ...placed.map((climb): Item => ({ kind: 'climb', climb, at: floor(climb.pin), depth: depthAt(view, climb.pin[0], climb.pin[1]) })),
  ].sort((a, b) => a.depth - b.depth);

  const box = boxOf([...faces.flatMap((f) => f.pts), ...(zone ?? []).map(floor), ...placed.map((c) => floor(c.pin))]);
  const size = Math.max(box[2], box[3]);
  // The map's chip is 21 × 13 with a 4 corner; here it scales with the drawing.
  const h = size * 0.05;
  const w = h * (21 / 13);
  const selected = placed.find((c) => c.id === selectedId);

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return;
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const { pin } = tapOnParts(pieces, WALL_HEIGHT, view, [p.x, p.y]);
    onPick([round1(pin[0]), round1(pin[1])]);
  };

  const dot = (c: DrawnClimb & { pin: Pt }, at: Pt) => (
    <g
      key={c.id}
      data-climb={c.id}
      onClick={onPick || !onSelect ? undefined : () => onSelect(c.id)}
      className={onSelect && !onPick ? 'cursor-pointer' : undefined}
    >
      <rect x={at[0] - w / 2} y={at[1] - h / 2} width={w} height={h} rx={h * 0.3} fill={c.hex} stroke={c.hex2 ?? 'var(--color-fg)'} strokeWidth={c.hex2 ? h * 0.16 : 1} vectorEffect={c.hex2 ? undefined : 'non-scaling-stroke'} />
      <text x={at[0]} y={at[1]} dy="0.35em" textAnchor="middle" fontSize={h * 0.73} fontWeight={600} fill={textOn(c.hex)} pointerEvents="none">
        {c.label}
      </text>
    </g>
  );

  return (
    <div>
      <svg
        viewBox={box.join(' ')}
        className={`block ${compact ? 'h-[32dvh] max-h-[300px]' : 'h-[50dvh] max-h-[460px]'} w-full touch-manipulation bg-tile ${onPick ? 'cursor-crosshair' : ''}`}
        onClick={pick}
        role={onPick ? 'button' : 'img'}
        aria-label={onPick ? 'The wall in 3D: tap a face or the floor where the climb starts' : 'The wall in 3D'}
        data-turn={Math.round((turn - angle) / SNAP)}
      >
        {pads.map((p, i) => (
          <polygon key={i} points={poly(p.map(floor))} fill="var(--color-hair)" stroke="none" />
        ))}
        {zone && (
          <polygon
            points={poly(zone.map(floor))}
            fill="none"
            stroke="var(--color-fg-muted)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="5 4"
          />
        )}
        {items.map((it) =>
          it.kind === 'climb' ? (
            dot(it.climb, it.at)
          ) : (
            <g key={it.face.key} data-face={it.face.key}>
              <polygon points={poly(it.face.pts)} fill={it.face.cap && !it.face.floor ? 'var(--color-bg)' : 'var(--color-tile)'} />
              {/* lit faces lighter, shaded faces darker, in either theme; the Arch's deck takes a light screen */}
              {it.face.floor && <polygon points={poly(it.face.pts)} fill="var(--color-fg)" fillOpacity={0.08} />}
              {!it.face.cap && <polygon points={poly(it.face.pts)} fill="var(--color-fg)" fillOpacity={0.22 - it.face.shade * 0.16} />}
              <polygon points={poly(it.face.pts)} fill="none" stroke="var(--color-fg)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          ),
        )}
        {/* The selected climb's ring stays on top, so its spot can be found even behind the wall. */}
        {selected && (() => {
          const at = floor(selected.pin);
          const pad = h * 0.3;
          return <rect data-selected x={at[0] - w / 2 - pad} y={at[1] - h / 2 - pad} width={w + pad * 2} height={h + pad * 2} rx={h * 0.45} fill="none" stroke="var(--color-indigo)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />;
        })()}
      </svg>
      <div className={`flex justify-end gap-2 px-4 pt-2 ${compact ? '' : 'lg:px-0'}`}>
        <button type="button" className={pill} onClick={() => setTurn(turn - SNAP)} aria-label="Turn the wall left">
          Turn left
        </button>
        <button type="button" className={pill} onClick={() => setTurn(turn + SNAP)} aria-label="Turn the wall right">
          Turn right
        </button>
      </div>
    </div>
  );
}
