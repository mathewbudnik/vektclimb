// One wall in 3D, drawn the way the climber map draws it (`buildFaces` at a 45° turn), with each climb as a grade pill
// at its own spot on the wall's footprint, where Plastic's zone plan puts its dot (SpotPills); on the Arch, a climb on a
// rib sits up on the rib, its roof (spotOnWall). The picked climb's pill stays bright with the rest faded. A climb with
// no spot yet has no pill until it is placed. A tap on a face sets the spot at the foot of that face, on the side that
// was tapped; a tap on the floor sets it there. Turn buttons bring the far side of the wall round.
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { SpotPills, spotOnWall } from './GradeDots';
import { buildFaces, projector, tapOnParts, wallParts, type Part } from '@vekt/geometry';
import { DEFAULT_ANGLE, SNAP } from '../map/camera';
import { dragSpot } from './zone/dotDrag';
import { useDotDrag } from './zone/useDotDrag';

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
const DOT_PX = 20;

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
  // The drawing's size on screen, so the pills can be sized in pixels. Before it is measured (and in tests), a phone's.
  const frame = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<[number, number]>([390, compact ? 260 : 420]);
  // Measured before the first paint, so the pills don't flash at the wrong size.
  useLayoutEffect(() => {
    const svg = frame.current?.querySelector('svg');
    if (!svg) return;
    const measure = () => {
      const r = svg.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setScreen([r.width, r.height]);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);
  const view = { angle: turn };
  const proj = projector(view);
  const pieces = wallParts({ polyline, parts });
  const faces = buildFaces(pieces, WALL_HEIGHT, view);
  const floor = (p: Pt): Pt => proj(p[0], p[1], 0);

  const svgRef = useRef<SVGSVGElement>(null);
  // Where a screen point lands on the wall: the same spot a tap gives, and on a plain wall kept on its line.
  const spotAt = (clientX: number, clientY: number): Pt | null => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    const { pin } = tapOnParts(pieces, WALL_HEIGHT, view, [p.x, p.y]);
    const spot: Pt = [round1(pin[0]), round1(pin[1])];
    return parts?.length ? spot : dragSpot(polyline, [pin[0], pin[1]]);
  };
  const drag = useDotDrag({ spotAt, onDrop: (spot) => onPick?.(spot) });
  // The picked climb's dot can be dragged along the wall when the drawing takes a pick; it follows the finger until it is let go.
  const dragId = onPick ? selectedId : undefined;
  const placed = climbs.filter((c): c is DrawnClimb & { pin: Pt } => c.pin !== null).map((c) => (c.id === dragId && drag.spot ? { ...c, pin: drag.spot } : c));
  const grabbed = dragId ? placed.find((c) => c.id === dragId) : undefined;
  const items = [...faces].sort((a, b) => a.depth - b.depth);

  const box = boxOf([...faces.flatMap((f) => f.pts), ...(zone ?? []).map(floor), ...placed.map((c) => proj(...spotOnWall(c.pin, parts, WALL_HEIGHT)))]);
  // Pills are sized in screen pixels, so they read the same however big the wall is drawn.
  const dot = DOT_PX * Math.max(box[2] / screen[0], box[3] / screen[1]);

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
        ref={svgRef}
        viewBox={box.join(' ')}
        className={`block ${compact ? 'h-[32dvh] max-h-[300px]' : 'h-[50dvh] max-h-[460px]'} w-full touch-manipulation bg-tile ${onPick ? 'cursor-crosshair' : ''}`}
        onClick={pick}
        onClickCapture={drag.handle.onClickCapture}
        role={onPick ? 'button' : 'img'}
        aria-label={onPick ? 'The wall in 3D: tap a face or the floor where the climb starts, or drag its dot along the wall' : 'The wall in 3D'}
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
        <SpotPills
          dots={placed.map((c) => {
            const [x, y] = proj(...spotOnWall(c.pin, parts, WALL_HEIGHT));
            return { id: c.id, hex: c.hex, hex2: c.hex2, label: c.label, x, y };
          })}
          size={dot}
          selectedId={selectedId}
          onSelect={onPick ? undefined : onSelect}
        />
        {grabbed && (
          <circle
            data-dot-handle
            cx={proj(...spotOnWall(grabbed.pin, parts, WALL_HEIGHT))[0]}
            cy={proj(...spotOnWall(grabbed.pin, parts, WALL_HEIGHT))[1]}
            r={dot * 1.1}
            fill="transparent"
            className="cursor-grab"
            style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={drag.handle.onPointerDown}
          />
        )}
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
