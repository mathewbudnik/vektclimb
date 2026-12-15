// The gym from above, flat, in the gym-map frame: pads, floor lines and every wall's outline as a backdrop, the new wall's
// line on top. Each tap adds a point where it landed.
import { useRef, type MouseEvent } from 'react';
import type { GymDrawing as Drawing } from '@vekt/shared';

type Pt = [number, number];

/** The part of the frame worth showing: everything drawn, plus a margin, kept inside the frame. */
export function viewOf(d: Drawing, extra: Pt[] = []): { x: number; y: number; w: number; h: number } {
  const pts = [...d.walls.flatMap((w) => w.polyline), ...d.pads.flat(), ...d.floorLines.flat(), ...extra];
  const [fw, fh] = d.frame;
  if (pts.length === 0) return { x: 0, y: 0, w: fw, h: fh };
  const m = 20;
  const x0 = Math.max(0, Math.min(...pts.map((p) => p[0])) - m);
  const y0 = Math.max(0, Math.min(...pts.map((p) => p[1])) - m);
  const x1 = Math.min(fw, Math.max(...pts.map((p) => p[0])) + m);
  const y1 = Math.min(fh, Math.max(...pts.map((p) => p[1])) + m);
  return { x: x0, y: y0, w: Math.max(50, x1 - x0), h: Math.max(50, y1 - y0) };
}

const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
const centre = (pts: Pt[]): Pt => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

/** `ghost` is a line shown faintly behind (the wall's saved line while it is redrawn); `startLabel` names the line's first point. */
export function GymDrawing({ drawing, line, onTap, ghost, startLabel }: { drawing: Drawing; line: Pt[]; onTap: (p: Pt) => void; ghost?: Pt[]; startLabel?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const v = viewOf(drawing, ghost);
  const unit = v.w / 100; // sizes scale with the part of the gym shown, so they read the same on a phone and a laptop
  const tap = (e: MouseEvent<SVGSVGElement>) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onTap([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
  };
  return (
    <svg
      ref={svg}
      viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`}
      className="block w-full cursor-crosshair touch-manipulation select-none rounded-lg border border-hair bg-tile"
      role="img"
      aria-label="Gym floor. Tap to add points to the new wall’s line."
      onClick={tap}
    >
      {drawing.pads.map((p, i) => (
        <path key={`p${i}`} d={`${path(p)} Z`} className="fill-bg stroke-hair" strokeWidth={unit * 0.15} />
      ))}
      {drawing.floorLines.map((l, i) => (
        <path key={`f${i}`} d={path(l)} fill="none" className="stroke-hair-strong" strokeWidth={unit * 0.2} />
      ))}
      {drawing.walls.map((w) =>
        w.polyline.length > 1 ? (
          <g key={w.id} opacity={w.retired ? 0.4 : 1}>
            <path d={path(w.polyline)} fill="none" className="stroke-fg-muted" strokeWidth={unit * 0.5} strokeLinejoin="round" />
            <text x={centre(w.polyline)[0]} y={centre(w.polyline)[1]} fontSize={unit * 1.8} textAnchor="middle" dominantBaseline="middle" className="fill-fg-muted" style={{ paintOrder: 'stroke' }} stroke="var(--color-tile, #f4f4f5)" strokeWidth={unit * 0.5}>
              {w.shown}
            </text>
          </g>
        ) : null,
      )}
      {ghost && ghost.length > 1 && <path d={path(ghost)} fill="none" className="stroke-fg-muted" opacity={0.35} strokeWidth={unit * 0.9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${unit * 1.5} ${unit * 1.5}`} />}
      {line.length > 1 && <path d={path(line)} fill="none" className="stroke-[var(--setter-accent)]" strokeWidth={unit * 0.9} strokeLinecap="round" strokeLinejoin="round" />}
      {line.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={unit * (i === line.length - 1 ? 1.2 : 0.9)} className="fill-[var(--setter-accent)] stroke-bg" strokeWidth={unit * 0.3} />
      ))}
      {startLabel && line.length > 0 && (
        <text x={line[0]![0]} y={line[0]![1] - unit * 2} fontSize={unit * 1.8} fontWeight={600} textAnchor="middle" className="fill-[var(--setter-accent)]" style={{ paintOrder: 'stroke' }} stroke="var(--color-tile, #f4f4f5)" strokeWidth={unit * 0.5}>
          Start
        </text>
      )}
    </svg>
  );
}
