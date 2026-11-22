import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { Lede, Stage } from './Stage';

// Isometric floor plate (30°).
const CX = 180;
const CY = 140;
const HW = 150;
const HH = 87; // 150·tan30
const T = { x: CX, y: CY - HH };
const R = { x: CX + HW, y: CY };
const B = { x: CX, y: CY + HH };
const L = { x: CX - HW, y: CY };
const SLAB = 10;
const DIV = 10;

const lerp = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const pts = (...p: { x: number; y: number }[]) => p.map((q) => `${q.x},${q.y}`).join(' ');

function FloorPlate() {
  const grid: string[] = [];
  for (let i = 1; i < DIV; i++) {
    const t = i / DIV;
    const a = lerp(T, R, t), b = lerp(L, B, t);
    const c = lerp(T, L, t), d = lerp(R, B, t);
    grid.push(`M${a.x} ${a.y}L${b.x} ${b.y}`, `M${c.x} ${c.y}L${d.x} ${d.y}`);
  }
  const down = (p: { x: number; y: number }) => ({ x: p.x, y: p.y + SLAB });
  const anchor = lerp(lerp(T, R, 0.62), lerp(L, B, 0.62), 0.38);
  return (
    <svg viewBox="0 0 360 260" className="w-full max-w-[600px] text-fg" role="img" aria-label="Empty isometric floor of SST">
      <polygon points={pts(L, B, down(B), down(L))} fill={ditherFill('ink', 0.25)} />
      <polygon points={pts(B, R, down(R), down(B))} fill={ditherFill('ink', 0.625)} />
      <path d={grid.join('')} stroke="var(--hair-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none" />
      <polygon points={pts(T, R, B, L)} fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <polyline
        points={pts(L, down(L), down(B), down(R), R)}
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <line x1={B.x} y1={B.y} x2={B.x} y2={B.y + SLAB} stroke="currentColor" vectorEffect="non-scaling-stroke" />
      {/* Leader-line label, dimension style */}
      <circle cx={anchor.x} cy={anchor.y} r="2.5" fill="currentColor" />
      <polyline
        points={pts(anchor, { x: 262, y: 30 }, { x: 358, y: 30 })}
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <text x="358" y="23" textAnchor="end" className="vekt-mono" fontSize="12" fill="currentColor" letterSpacing="0.06em">
        FLOOR // NO WALLS YET
      </text>
    </svg>
  );
}

export function MapScreen() {
  return (
    <Frame title="MAP">
      <Stage figure={<FloorPlate />} caption="ISO 30° // GRID 10 × 10">
        <Lede>Walls rise here from the SST set data. Tap a wall to see its climbs and log your sends.</Lede>
      </Stage>
    </Frame>
  );
}
