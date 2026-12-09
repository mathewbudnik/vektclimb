// The whole gym in 3D, the way Plastic's Map page shows it and the climber map draws it: Plastic's traced floor, every
// wall stood up, turned the way Plastic's plan is drawn so each wall sits where setters know it, and each wall labelled
// as Plastic labels a zone: its name, the date its set went up, and how old that set is. No climbs show until a wall is
// picked; then that wall's grade dots float above it (WallDots). Drag to move, pinch or the buttons to zoom, tap a
// wall to pick it.
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { buildFaces, projector, wallParts, type Face } from '@vekt/geometry';
import type { SetterColor, SetterFloor } from '@vekt/shared';
import { pill } from '../design/pill';
import { DEFAULT_ANGLE, SNAP } from '../map/camera';
import { WallDots, dotsHeight, pitchOf, rowsFor, type WallDot } from './GradeDots';

type Pt = [number, number];
type Wall = SetterFloor['walls'][number];

type Props = {
  floor: SetterFloor;
  colors: Map<string, SetterColor>;
  /** A climb's grade as the map writes it (V3, 5.10a). */
  label: (wallId: string, grade: number | null) => string;
  /**
   * The climber map's opening turn. Not used: the setter map always opens on Plastic's plan (PLASTIC_ANGLE), so walls
   * sit where setters know them. Kept so today's callers still compile; drop it from them when they are next touched.
   */
  angle?: number;
  /** A wall's name as the setter app writes it. */
  nameOf: (name: string) => string;
  /** Called with a wall's id when it is tapped. */
  onWall: (id: string) => void;
  /** Walls drawn as picked (indigo). */
  picked?: ReadonlySet<string>;
  /** The wall that's picked: it is tinted and its climbs' grade dots float above it. No wall, no dots. */
  selectedWallId?: string | null;
  /** The climb that stands out among the picked wall's dots (the rest fade). */
  selectedClimbId?: string | null;
  /** Called when one of the picked wall's dots is tapped. */
  onClimb?: (id: string) => void;
  /** Show the picked wall's grade dots; off, only walls and names. */
  chips?: boolean;
  /** Colours a wall's age line, as Plastic does (amber, red), when the caller knows the wall's rotation. */
  ageToneOf?: (wallId: string, ageDays: number) => AgeTone;
  /** Today, for the age lines (tests pin it). */
  now?: number;
  className?: string;
};

type AgeTone = 'none' | 'orange' | 'red';

/** Plastic's plan: plan x to the right and plan y down the screen (two 45° steps back from the climber map's default). */
export const PLASTIC_ANGLE = DEFAULT_ANGLE - 2 * SNAP;

const WALL_HEIGHT = 40;
const MARGIN = 20;
/** A dot's diameter on screen, in CSS pixels. */
const DOT_PX = 22;
/** Dots per row at most above a short wall, before a new row starts. */
const ROW_MAX = 10;
const DAY = 86_400_000;

/** A label's height on screen, in pixels, for its name plus 0 to 2 lines under it. */
const labelHeight = (lines: number) => 17 + (lines - 1) * 11;

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** A set's age the way Plastic writes it: "9+ weeks old"; under a week, in days. A plain fact. */
export function ageLine(setDate: number, now: number): string {
  const days = Math.max(0, Math.floor((now - setDate) / DAY));
  if (days < 7) return days === 0 ? 'Set today' : `${days} ${days === 1 ? 'day' : 'days'} old`;
  const weeks = Math.floor(days / 7);
  return `${weeks}+ ${weeks === 1 ? 'week' : 'weeks'} old`;
}

const TONE_FILL: Record<AgeTone, string> = { none: 'var(--color-fg-muted)', orange: 'var(--color-age-orange-text)', red: 'var(--color-age-red-text)' };

type Item = { kind: 'face'; wall: Wall; face: Face; depth: number };
type Box = [number, number, number, number];

export function GymFloorMap({ floor, colors, label, nameOf, onWall, picked, selectedWallId, selectedClimbId, onClimb, chips = true, ageToneOf, now = Date.now(), className = '' }: Props) {
  const angle = PLASTIC_ANGLE;
  const view = { angle };
  const proj = projector(view);
  const flat = (p: Pt): Pt => proj(p[0], p[1], 0);

  const { items, full, labels } = useMemo(() => {
    const items: Item[] = [];
    const labels: { wall: Wall; at: Pt }[] = [];
    const pts: Pt[] = [];
    for (const wall of floor.walls) {
      if (wall.polyline.length < 2) continue;
      const faces = buildFaces(wallParts({ polyline: wall.polyline, parts: wall.parts }), WALL_HEIGHT, view);
      for (const face of faces) {
        items.push({ kind: 'face', wall, face, depth: face.depth });
        pts.push(...face.pts);
      }
      labels.push({ wall, at: proj(wall.labelAt[0], wall.labelAt[1], WALL_HEIGHT) });
    }
    for (const l of floor.floorLines) pts.push(...l.map(flat));
    items.sort((a, b) => a.depth - b.depth);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const full: Box = pts.length
      ? [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN, Math.max(...xs) - Math.min(...xs) + MARGIN * 2, Math.max(...ys) - Math.min(...ys) + MARGIN * 2]
      : [0, 0, 100, 100];
    return { items, full, labels };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floor, angle]);

  const [box, setBoxRaw] = useState<Box | null>(null);
  // The view's centre stays over the gym, so a drag can't lose the map off the screen.
  const setBox = (b: Box | null) => {
    if (!b) return setBoxRaw(null);
    const cx = Math.min(full[0] + full[2], Math.max(full[0], b[0] + b[2] / 2));
    const cy = Math.min(full[1] + full[3], Math.max(full[1], b[1] + b[3] / 2));
    setBoxRaw([cx - b[2] / 2, cy - b[3] / 2, b[2], b[3]]);
  };
  const vb = box ?? full;
  const svg = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, Pt>());
  // Plan units per screen pixel, so names keep one size on screen at any zoom.
  const [px, setPx] = useState(400);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPx(el.getBoundingClientRect().width || 400));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const u = vb[2] / px;

  // The picked wall's dots: centred over the wall, as wide as the wall (or ROW_MAX dots, if the wall is shorter), right
  // on top of the wall with its label lifted above them (so the dots never read as a neighbour's), and kept inside the view, so a wall at the edge doesn't push them off the screen. Their size
  // is in screen pixels, so they read the same at any zoom.
  const selected = chips && selectedWallId ? floor.walls.find((w) => w.id === selectedWallId) : undefined;
  const selectedLabel = selected ? labels.find((l) => l.wall.id === selected.id) : undefined;
  const dotSize = DOT_PX * u;
  const dotsBlock = (() => {
    if (!selected || selected.climbs.length === 0) return null;
    const pts = items.filter((it) => it.wall.id === selected.id).flatMap((it) => it.face.pts);
    if (pts.length === 0) return null;
    const xs = pts.map((p) => p[0]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const n = selected.climbs.length;
    const viewL = vb[0] + 6 * u;
    const viewR = vb[0] + vb[2] - 6 * u;
    const width = Math.min(Math.max(x1 - x0, dotSize + (Math.min(n, ROW_MAX) - 1) * pitchOf(dotSize)), viewR - viewL);
    // Into the view, but never so far that the block stops overlapping its wall (a wall panned off screen keeps its dots).
    const inView = Math.min(viewR - width / 2, Math.max(viewL + width / 2, (x0 + x1) / 2));
    const mid = Math.min(x1 + width / 2 - dotSize, Math.max(x0 - width / 2 + dotSize, inView));
    const bottom = Math.min(...pts.map((p) => p[1])) - 4 * u;
    const area = { left: mid - width / 2, right: mid + width / 2, bottom };
    const height = dotsHeight(rowsFor(n, width, dotSize), dotSize);
    const dots: WallDot[] = selected.climbs.map((c) => {
      const col = colors.get(c.colorId ?? '');
      return { id: c.id, hex: col?.hex ?? '#888888', hex2: col?.hex2 ?? null, label: label(selected.id, c.grade), x: c.pin ? flat(c.pin)[0] : null };
    });
    return { area, dots, box: [area.left, bottom - height, width, height] as Box };
  })();

  // Labels that would overlap one already placed are left off, the age line first, then the date: zooming in brings
  // them back. The picked wall's label and dots go first, so they always show.
  const shownLabels = (() => {
    const taken: Box[] = dotsBlock ? [dotsBlock.box] : [];
    const hits = (b: Box) => taken.some((t) => b[0] < t[0] + t[2] && t[0] < b[0] + b[2] && b[1] < t[1] + t[3] && t[1] < b[1] + b[3]);
    const out: { wall: Wall; at: Pt; lines: number }[] = [];
    const ordered = selectedLabel ? [selectedLabel, ...labels.filter((l) => l !== selectedLabel)] : labels;
    for (const raw of ordered) {
      // The picked wall's label sits on top of its dots.
      const l = raw === selectedLabel && dotsBlock ? { ...raw, at: [dotsBlock.box[0] + dotsBlock.box[2] / 2, dotsBlock.box[1] - 2 * u] as Pt } : raw;
      const most = l.wall.setDate == null ? 2 : 3;
      const w = (Math.max(nameOf(l.wall.name).length * 7, most === 3 ? 82 : 0) + 6) * u;
      const boxFor = (lines: number): Box => [l.at[0] - w / 2, l.at[1] - labelHeight(lines) * u, w, labelHeight(lines) * u];
      const picked = raw === selectedLabel;
      let lines = most;
      while (lines > 1 && !picked && hits(boxFor(lines))) lines--;
      if (!picked && hits(boxFor(lines))) continue;
      taken.push(boxFor(lines));
      out.push({ ...l, lines });
    }
    return out;
  })();
  const moved = useRef(0);

  const zoom = (k: number, about?: Pt) => {
    const [x, y, w, h] = vb;
    const nw = Math.min(full[2] * 1.2, Math.max(full[2] / 8, w * k));
    const nh = (nw / w) * h;
    const c = about ?? [x + w / 2, y + h / 2];
    setBox([c[0] - ((c[0] - x) / w) * nw, c[1] - ((c[1] - y) / h) * nh, nw, nh]);
  };
  const toPlan = (clientX: number, clientY: number): Pt => {
    const m = svg.current?.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 1) moved.current = 0;
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !svg.current) return;
    const scale = vb[2] / svg.current.getBoundingClientRect().width;
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev[0];
      const dy = e.clientY - prev[1];
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) {
        if (!svg.current.hasPointerCapture(e.pointerId)) svg.current.setPointerCapture(e.pointerId);
        setBox([vb[0] - dx * scale, vb[1] - dy * scale, vb[2], vb[3]]);
      }
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (!other) return;
      const before = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
      const after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      moved.current += 100;
      if (before > 0 && after > 0) zoom(before / after, toPlan((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2));
    }
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
  };
  const tapWall = (id: string) => {
    if (moved.current > 6) return;
    onWall(id);
  };

  return (
    <div className={`relative ${className}`}>
      <svg
        ref={svg}
        viewBox={vb.join(' ')}
        className="absolute inset-0 block h-full w-full touch-none select-none bg-tile"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, toPlan(e.clientX, e.clientY))}
        role="img"
        aria-label="The gym map"
      >
        {floor.pads.map((p, i) => (
          <polygon key={i} points={poly(p.map(flat))} fill="var(--color-hair)" stroke="none" />
        ))}
        <g fill="none" stroke="var(--color-fg)" strokeOpacity={0.28} strokeWidth={0.6} vectorEffect="non-scaling-stroke">
          {floor.floorLines.map((l, i) => (
            <polyline key={i} points={poly(l.map(flat))} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        {items.map((it) => {
          const on = picked?.has(it.wall.id) ?? false;
          const chosen = it.wall.id === selectedWallId;
          return (
            <g key={`${it.wall.id}-${it.face.key}`} data-wall={it.wall.id} data-picked-wall={chosen || undefined} className="cursor-pointer" onClick={() => tapWall(it.wall.id)}>
              <polygon points={poly(it.face.pts)} fill={on ? 'var(--color-indigo)' : it.face.cap && !it.face.floor ? 'var(--color-bg)' : 'var(--color-tile)'} fillOpacity={on ? 0.85 : 1} />
              {!on && !it.face.cap && <polygon points={poly(it.face.pts)} fill="var(--color-fg)" fillOpacity={0.22 - it.face.shade * 0.16} />}
              {chosen && !on && <polygon points={poly(it.face.pts)} fill="var(--color-indigo)" fillOpacity={0.3} />}
              <polygon points={poly(it.face.pts)} fill="none" stroke={chosen ? 'var(--color-indigo)' : 'var(--color-fg)'} strokeWidth={chosen ? 1.6 : 0.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
        {shownLabels.map(({ wall, at, lines }) => {
          const age = wall.setDate == null ? null : Math.max(0, Math.floor((now - wall.setDate) / DAY));
          // Lines stack up from the label's foot: the name on top, then the date, then the age.
          const baseline = (i: number) => at[1] - (3 + (lines - 1 - i) * 11) * u;
          const halo = { stroke: 'var(--color-tile)', strokeWidth: 3 * u, paintOrder: 'stroke' as const };
          return (
            <g key={wall.id} data-label={wall.id} className="cursor-pointer" onClick={() => tapWall(wall.id)}>
              <text x={at[0]} y={baseline(0)} textAnchor="middle" fontSize={12 * u} fontWeight={600} fill="var(--color-fg)" {...halo}>
                {nameOf(wall.name)}
              </text>
              {lines > 1 && (
                <text x={at[0]} y={baseline(1)} textAnchor="middle" fontSize={10 * u} fill="var(--color-fg-muted)" {...halo}>
                  {wall.setDate == null ? 'Nothing up' : shortDate(wall.setDate)}
                </text>
              )}
              {lines > 2 && wall.setDate != null && age != null && (
                <text data-age-line x={at[0]} y={baseline(2)} textAnchor="middle" fontSize={10 * u} fontWeight={600} fill={TONE_FILL[ageToneOf?.(wall.id, age) ?? 'none']} {...halo}>
                  {ageLine(wall.setDate, now)}
                </text>
              )}
            </g>
          );
        })}
        {dotsBlock && <WallDots dots={dotsBlock.dots} area={dotsBlock.area} size={dotSize} selectedId={selectedClimbId} onSelect={onClimb} />}
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-2">
        <button type="button" className={`${pill} min-w-11 bg-bg`} onClick={() => zoom(1 / 1.4)} aria-label="Zoom in">+</button>
        <button type="button" className={`${pill} min-w-11 bg-bg`} onClick={() => zoom(1.4)} aria-label="Zoom out">−</button>
        {box && <button type="button" className={`${pill} bg-bg`} onClick={() => setBox(null)}>Whole gym</button>}
      </div>
    </div>
  );
}
