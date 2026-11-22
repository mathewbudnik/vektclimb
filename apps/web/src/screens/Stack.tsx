import { ditherFill } from '../design/patterns';
import { Frame } from '../design/Frame';
import { Lede, Stage } from './Stage';

// Exploded stack of the four tier planes, top (APEX) to bottom (BASE).
const TIERS = [
  { name: 'APEX', range: 'V8+' },
  { name: 'PRIME', range: 'V5–V7' },
  { name: 'CORE', range: 'V3–V4' },
  { name: 'BASE', range: 'V0–V2' },
] as const;

const CX = 250;
const HW = 130;
const HH = 75; // 130·tan30
const TOP = 90;
const GAP = 64;
const SLAB = 6;

function plane(cy: number) {
  return {
    top: `${CX},${cy - HH} ${CX + HW},${cy} ${CX},${cy + HH} ${CX - HW},${cy}`,
    left: `${CX - HW},${cy} ${CX},${cy + HH} ${CX},${cy + HH + SLAB} ${CX - HW},${cy + SLAB}`,
    right: `${CX},${cy + HH} ${CX + HW},${cy} ${CX + HW},${cy + SLAB} ${CX},${cy + HH + SLAB}`,
  };
}

function TierStack() {
  const ys = TIERS.map((_, i) => TOP + i * GAP);
  const last = ys[ys.length - 1]!;
  return (
    <svg viewBox="0 0 400 400" className="mx-auto w-full max-w-[560px] text-fg" role="img" aria-label="The four tiers, stacked">
      {/* Registration risers through the corners */}
      {[CX - HW, CX + HW].map((x) => (
        <line key={x} x1={x} y1={ys[0]} x2={x} y2={last} stroke="var(--hair-strong)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
      ))}
      <line x1={CX} y1={ys[0]! + HH} x2={CX} y2={last + HH} stroke="var(--hair-strong)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
      {[...TIERS].reverse().map((tier, ri) => {
        const i = TIERS.length - 1 - ri;
        const cy = ys[i]!;
        const p = plane(cy);
        const provisional = tier.name === 'BASE';
        return (
          <g key={tier.name}>
            <polygon points={p.left} fill={ditherFill('ink', 0.25)} stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <polygon points={p.right} fill={ditherFill('ink', 0.5)} stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <polygon points={p.top} fill="var(--bg)" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            {provisional && <polygon points={p.top} fill={ditherFill('ink', 0.125)} />}
            <polyline
              points={`${CX - HW},${cy} ${CX - HW - 14},${cy} ${CX - HW - 14},${cy - 22} 6,${cy - 22}`}
              fill="none"
              stroke="var(--hair-strong)"
              vectorEffect="non-scaling-stroke"
            />
            <text x="6" y={cy - 28} className="vekt-display" fontSize="17" fill="currentColor" letterSpacing="0.02em">
              {tier.name}
            </text>
            <text x="6" y={cy - 8} className="vekt-mono" fontSize="12" fill="var(--fg-muted)">
              {tier.range}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function StackScreen() {
  return (
    <Frame title="STACK">
      <Stage figure={<TierStack />} caption="TIERS // EXPLODED VIEW">
        <div className="flex items-end gap-3">
          <span className="vekt-mono text-[88px] leading-[0.8] font-light tracking-[-0.04em] lg:text-[144px]">0%</span>
          <span className="vekt-mono pb-1 text-[11px] tracking-[0.08em] text-fg-muted lg:text-[13px]">CONTROL // BASE</span>
        </div>
        <Lede>No sends logged yet. You start in BASE until your history places you.</Lede>
      </Stage>
    </Frame>
  );
}
