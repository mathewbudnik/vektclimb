// The whole gym in 3D, the way Plastic's Map page shows it and the climber map draws it: Plastic's traced floor, every
// wall stood up at the gym's opening turn, each current climb as a grade chip on its hold colour at its spot, and each
// wall's name with the date its set went up. Drag to move, pinch or the buttons to zoom, tap a wall to pick it.
import { inkOn } from './Swatch';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { buildFaces, depthAt, projector, wallParts, type Face } from '@vekt/geometry';
import type { SetterColor, SetterFloor } from '@vekt/shared';
import { pill } from '../design/pill';

type Pt = [number, number];
type Wall = SetterFloor['walls'][number];

type Props = {
  floor: SetterFloor;
  colors: Map<string, SetterColor>;
  /** A climb's grade as the map writes it (V3, 5.10a). */
  label: (wallId: string, grade: number | null) => string;
  angle: number;
  /** A wall's name as the setter app writes it. */
  nameOf: (name: string) => string;
  /** Called with a wall's id when it is tapped. */
  onWall: (id: string) => void;
  /** Walls drawn as picked (indigo). */
  picked?: ReadonlySet<string>;
  /** Show the climbs' grade chips; off, only walls and names. */
  chips?: boolean;
  className?: string;
};

const WALL_HEIGHT = 40;
const MARGIN = 20;
const CHIP_H = 11;
const CHIP_W = CHIP_H * (21 / 13);

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const textOn = (hex: string) => inkOn(hex);
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

type Item = { kind: 'face'; wall: Wall; face: Face; depth: number } | { kind: 'chip'; wall: Wall; id: string; at: Pt; hex: string; hex2: string | null; text: string; depth: number };
type Box = [number, number, number, number];

export function GymFloorMap({ floor, colors, label, nameOf, angle, onWall, picked, chips = true, className = '' }: Props) {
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
      if (chips) {
        for (const c of wall.climbs) {
          if (!c.pin) continue;
          const col = colors.get(c.colorId ?? '');
          items.push({ kind: 'chip', wall, id: c.id, at: flat(c.pin), hex: col?.hex ?? '#888888', hex2: col?.hex2 ?? null, text: label(wall.id, c.grade), depth: depthAt(view, c.pin[0], c.pin[1]) });
        }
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
  }, [floor, colors, label, angle, chips]);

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
  // Names that would overlap one already placed are left off (and dates first): zooming in brings them back.
  const shownLabels = (() => {
    const taken: Box[] = [];
    const hits = (b: Box) => taken.some((t) => b[0] < t[0] + t[2] && t[0] < b[0] + b[2] && b[1] < t[1] + t[3] && t[1] < b[1] + b[3]);
    const out: { wall: Wall; at: Pt; date: boolean }[] = [];
    for (const l of labels) {
      const w = (nameOf(l.wall.name).length * 7 + 6) * u;
      const name: Box = [l.at[0] - w / 2, l.at[1] - 26 * u, w, 15 * u];
      if (hits(name)) continue;
      const withDate: Box = [name[0], name[1], name[2], 27 * u];
      const date = !hits(withDate);
      taken.push(date ? withDate : name);
      out.push({ ...l, date });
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
          if (it.kind === 'chip')
            return (
              <g key={it.id} pointerEvents="none">
                <rect x={it.at[0] - CHIP_W / 2} y={it.at[1] - CHIP_H / 2} width={CHIP_W} height={CHIP_H} rx={CHIP_H * 0.3} fill={it.hex} stroke={it.hex2 ?? 'var(--color-fg)'} strokeWidth={it.hex2 ? 1.6 : 0.6} />
                <text x={it.at[0]} y={it.at[1]} dy="0.35em" textAnchor="middle" fontSize={CHIP_H * 0.73} fontWeight={600} fill={textOn(it.hex)}>
                  {it.text}
                </text>
              </g>
            );
          return (
            <g key={`${it.wall.id}-${it.face.key}`} data-wall={it.wall.id} className="cursor-pointer" onClick={() => tapWall(it.wall.id)}>
              <polygon points={poly(it.face.pts)} fill={on ? 'var(--color-indigo)' : it.face.cap && !it.face.floor ? 'var(--color-bg)' : 'var(--color-tile)'} fillOpacity={on ? 0.85 : 1} />
              {!on && !it.face.cap && <polygon points={poly(it.face.pts)} fill="var(--color-fg)" fillOpacity={0.22 - it.face.shade * 0.16} />}
              <polygon points={poly(it.face.pts)} fill="none" stroke="var(--color-fg)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
        {shownLabels.map(({ wall, at, date }) => (
          <g key={wall.id} className="cursor-pointer" onClick={() => tapWall(wall.id)}>
            <text x={at[0]} y={at[1] - 14 * u} textAnchor="middle" fontSize={12 * u} fontWeight={600} fill="var(--color-fg)" stroke="var(--color-tile)" strokeWidth={3 * u} paintOrder="stroke">
              {nameOf(wall.name)}
            </text>
            {date && (
              <text x={at[0]} y={at[1] - 3 * u} textAnchor="middle" fontSize={10 * u} fill="var(--color-fg-muted)" stroke="var(--color-tile)" strokeWidth={3 * u} paintOrder="stroke">
                {wall.setDate == null ? 'Nothing up' : shortDate(wall.setDate)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="absolute bottom-3 right-3 flex gap-2">
        <button type="button" className={`${pill} min-w-11 bg-bg`} onClick={() => zoom(1 / 1.4)} aria-label="Zoom in">+</button>
        <button type="button" className={`${pill} min-w-11 bg-bg`} onClick={() => zoom(1.4)} aria-label="Zoom out">−</button>
        {box && <button type="button" className={`${pill} bg-bg`} onClick={() => setBox(null)}>Whole gym</button>}
      </div>
    </div>
  );
}
