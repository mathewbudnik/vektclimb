// One wall in 3D, drawn the way the climber map draws it (`buildFaces` at a 45° turn), with each climb as Plastic's
// grade dot floating above the wall's top edge, left to right in the order the climbs stand (WallDots). The picked
// climb's dot stays bright with the rest faded, and a small mark on the floor shows its spot. A tap on a face sets the
// spot at the foot of that face, on the side that was tapped; a tap on the floor sets it there. Turn buttons bring the
// far side of the wall round.
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { WallDots, dotsHeight, rowsFor } from './GradeDots';
import { buildFaces, projector, tapOnParts, wallParts, type Part } from '@vekt/geometry';
import { DEFAULT_ANGLE, SNAP } from '../map/camera';

type Pt = [number, number];

/** A climb as the wall draws it: its spot (none yet, before it's placed), hold colours and grade label. */
type DrawnClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };

type Props = {
  polyline: Pt[];
  zone: Pt[] | null;
  pads: Pt[][];
  /** The wall's 3D pieces when it has them (the Arch); otherwise its outline stands up as one block. */
  parts?: Part[] | null;
  climbs: DrawnClimb[];
  selectedId?: string;
  /** The climb whose dot stays bright, the rest faded (Plastic's Location view). Same as selectedId; this wins. */
  focusClimbId?: string | null;
  /** The turn it opens at; the climber map's opening turn for the gym, so the two match. */
  angle?: number;
  /** Called with the spot for a tap, in the gym-map frame. */
  onPick?: (pt: Pt) => void;
  /** Called when a dot is tapped (when there is no onPick). */
  onSelect?: (id: string) => void;
  /** Called when a dot is tapped (when there is no onPick). Same as onSelect; this wins. */
  onPickClimb?: (id: string) => void;
  /** A shorter drawing, for inside a sheet. */
  compact?: boolean;
};

const turnButton = 'vekt-press inline-flex size-11 items-center justify-center rounded-full border border-hair bg-bg text-fg shadow-sm';

/** A quarter-turn arrow, drawn on the 24 × 24 grid and 2 px line of the Remix Line icons; `dir` -1 turns it to the left. */
function TurnIcon({ dir }: { dir: 1 | -1 }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={dir < 0 ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v4h-4" />
    </svg>
  );
}

/** Wall height in plan units: the height the climber map stands every wall at (the worker's WALL_HEIGHT). */
const WALL_HEIGHT = 40;
const MARGIN = 14;

/** A grade pill's height on screen, in CSS pixels (its width is PILL_W times that): readable at phone width. */
const DOT_PX = 22;

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

/** The screen box around the wall's faces, its zone and its climbs' spots, as an SVG viewBox. */
function boxOf(points: Pt[]): [number, number, number, number] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - MARGIN;
  const y0 = Math.min(...ys) - MARGIN;
  return [x0, y0, Math.max(...xs) + MARGIN - x0, Math.max(...ys) + MARGIN - y0];
}

export function WallView3D({ polyline, zone, pads, parts, climbs, selectedId: selectedProp, focusClimbId, angle = DEFAULT_ANGLE, onPick, onSelect: selectProp, onPickClimb, compact = false }: Props) {
  const selectedId = focusClimbId ?? selectedProp ?? undefined;
  const onSelect = onPickClimb ?? selectProp;
  const [turn, setTurn] = useState(angle);
  // The drawing's size on screen, so the dots can be sized in pixels. Before it is measured (and in tests), a phone's.
  const frame = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<[number, number]>([390, compact ? 260 : 420]);
  useEffect(() => {
    const svg = frame.current?.querySelector('svg');
    if (!svg) return;
    const ro = new ResizeObserver(() => {
      const r = svg.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setScreen([r.width, r.height]);
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  const view = { angle: turn };
  const proj = projector(view);
  const pieces = wallParts({ polyline, parts });
  const faces = buildFaces(pieces, WALL_HEIGHT, view);
  const floor = (p: Pt): Pt => proj(p[0], p[1], 0);

  const placed = climbs.filter((c): c is DrawnClimb & { pin: Pt } => c.pin !== null);
  const selected = placed.find((c) => c.id === selectedId);
  const items = [...faces].sort((a, b) => a.depth - b.depth);

  const wallBox = boxOf([...faces.flatMap((f) => f.pts), ...(zone ?? []).map(floor), ...placed.map((c) => floor(c.pin))]);
  // The dots go above the wall's top edge, across the drawing's width. Their size is set in screen pixels, which
  // depends on the drawing's scale, which depends on the room the dots take: a few rounds settle it.
  const top = faces.length ? Math.min(...faces.flatMap((f) => f.pts.map((p) => p[1]))) : wallBox[1];
  const area = { left: wallBox[0], right: wallBox[0] + wallBox[2], bottom: top };
  let dot = 0;
  let box = wallBox;
  for (let i = 0; i < 4; i++) {
    const units = Math.max(box[2] / screen[0], box[3] / screen[1]);
    dot = DOT_PX * units;
    const above = dotsHeight(rowsFor(climbs.length, wallBox[2], dot), dot);
    const y0 = Math.min(wallBox[1], top - above - dot * 0.3);
    box = [wallBox[0], y0, wallBox[2], wallBox[1] + wallBox[3] - y0];
  }

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return;
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const { pin } = tapOnParts(pieces, WALL_HEIGHT, view, [p.x, p.y]);
    onPick([round1(pin[0]), round1(pin[1])]);
  };

  return (
    <div ref={frame} className="relative">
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
        {items.map((face) => (
          <g key={face.key} data-face={face.key}>
            <polygon points={poly(face.pts)} fill={face.cap && !face.floor ? 'var(--color-bg)' : 'var(--color-tile)'} />
            {/* lit faces lighter, shaded faces darker, in either theme; the Arch's deck takes a light screen */}
            {face.floor && <polygon points={poly(face.pts)} fill="var(--color-fg)" fillOpacity={0.08} />}
            {!face.cap && <polygon points={poly(face.pts)} fill="var(--color-fg)" fillOpacity={0.22 - face.shade * 0.16} />}
            <polygon points={poly(face.pts)} fill="none" stroke="var(--color-fg)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </g>
        ))}
        {/* The picked climb's spot on the floor stays on top, so it can be found even behind the wall. */}
        {selected && (() => {
          const at = floor(selected.pin);
          return <circle data-spot={selected.id} cx={at[0]} cy={at[1]} r={dot * 0.22} fill={selected.hex} stroke="var(--color-indigo)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />;
        })()}
        {/* While placing a spot, a tap on a dot does nothing: the dots float above the wall, not on a place to put a climb. */}
        <g onClick={onPick ? (e) => e.stopPropagation() : undefined}>
          <WallDots
            dots={climbs.map((c) => ({ id: c.id, hex: c.hex, hex2: c.hex2, label: c.label, x: c.pin ? floor(c.pin)[0] : null }))}
            area={area}
            size={dot}
            selectedId={selectedId}
            onSelect={onPick ? undefined : onSelect}
          />
        </g>
      </svg>
      {/* Round icon buttons in the drawing's corner, as the map's zoom buttons sit, instead of a row of text pills. */}
      <div className="absolute bottom-3 right-3 flex gap-2">
        <button type="button" className={turnButton} onClick={() => setTurn(turn - SNAP)} aria-label="Turn the wall left" title="Turn left">
          <TurnIcon dir={-1} />
        </button>
        <button type="button" className={turnButton} onClick={() => setTurn(turn + SNAP)} aria-label="Turn the wall right" title="Turn right">
          <TurnIcon dir={1} />
        </button>
      </div>
    </div>
  );
}
