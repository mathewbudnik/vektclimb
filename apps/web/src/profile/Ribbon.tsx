// STYLE // RIBBON: five interwoven bands, vermilion and cobalt, each as thick as its style's share of your sends.
import type { StyleName } from '@vekt/shared';
import { STYLE_NAMES } from '@vekt/shared';
import { ditherFill } from '../design/patterns';

const W = 340;
const H = 190;
const LANE = 34;
const TOP = 30;
const AMP = 21;
const MAX_W = 26; // below the lane pitch, so bands cross rather than smother each other
const MIN_W = 3;
const GAP = 2.5; // paper kept open around the band that passes over

type Points = Record<StyleName, number>;

/** Centerline of band `i`: a slow wave whose neighbours run in antiphase, so they cross. */
const wave = (i: number, x: number) => TOP + i * LANE + AMP * Math.sin((x / W) * Math.PI * 2 + i * Math.PI * 0.9);

const pathOf = (i: number) => {
  const pts: string[] = [];
  for (let x = -4; x <= W + 4; x += 4) pts.push(`${x === -4 ? 'M' : 'L'}${x},${wave(i, x).toFixed(1)}`);
  return pts.join(' ');
};
const PATHS = STYLE_NAMES.map((_, i) => pathOf(i));
const COLOR = ['var(--vermilion)', 'var(--cobalt)', 'var(--vermilion)', 'var(--cobalt)', 'var(--vermilion)'] as const;

/** Every place neighbours i and i+1 cross, with the x-window around it where they overlap. */
type Crossing = { pair: number; k: number; x0: number; x1: number };
const CROSSINGS: Crossing[] = (() => {
  const out: Crossing[] = [];
  for (let i = 0; i < STYLE_NAMES.length - 1; i++) {
    let k = 0;
    for (let x = 0; x < W; x += 0.5) {
      const a = wave(i, x) - wave(i + 1, x);
      const b = wave(i, x + 0.5) - wave(i + 1, x + 0.5);
      if (a * b < 0) {
        const slope = Math.max(0.25, Math.abs(b - a) / 0.5);
        const r = Math.min(64, (MAX_W + GAP * 2 + 4) / slope);
        out.push({ pair: i, k: k++, x0: x - r, x1: x + r });
      }
    }
  }
  return out;
})();

/** Band widths in user units, 3 to 26 by share of all style points. Equal hairlines when there are none. */
export function widths(points: Points): number[] {
  const total = STYLE_NAMES.reduce((s, n) => s + points[n], 0);
  return STYLE_NAMES.map((n) => (total === 0 ? 12 : MIN_W + (MAX_W - MIN_W) * Math.min(1, (points[n] / total) * 2.2)));
}

type Props = { points: Points; selected: StyleName | null; onSelect: (s: StyleName) => void };

export function Ribbon({ points, selected, onSelect }: Props) {
  const w = widths(points);
  const empty = STYLE_NAMES.every((n) => points[n] === 0);

  const stroke = (i: number) => {
    const dim = selected !== null && selected !== STYLE_NAMES[i];
    return dim ? `color-mix(in oklab, ${COLOR[i]}, var(--bg) 65%)` : COLOR[i];
  };
  const body = (i: number, key: string, breathe: boolean) => {
    const wi = w[i] ?? 12;
    const common = { d: PATHS[i], fill: 'none', strokeLinejoin: 'round' as const };
    const click = { onClick: () => onSelect(STYLE_NAMES[i]!), style: { cursor: 'pointer' } as React.CSSProperties };
    if (empty) {
      return (
        <g key={key}>
          <path {...common} data-band={breathe ? STYLE_NAMES[i] : undefined} stroke="var(--hair-strong)" strokeWidth={wi} />
          <path {...common} stroke="var(--bg)" strokeWidth={wi - 1.5} />
        </g>
      );
    }
    return (
      <g key={key} {...click}>
        <path
          {...common}
          data-band={breathe ? STYLE_NAMES[i] : undefined}
          stroke={stroke(i)}
          strokeWidth={wi}
          className={breathe ? 'ribbon-breathe' : undefined}
          style={breathe ? ({ '--w': wi, animationDelay: `${-i * 1.4}s`, cursor: 'pointer' } as React.CSSProperties) : { cursor: 'pointer' }}
        />
        <path {...common} stroke={ditherFill('ink', 0.125)} strokeWidth={Math.max(1, wi * 0.3)} pointerEvents="none" />
      </g>
    );
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[640px] text-fg" role="img" aria-label="Style ribbon" data-ribbon={empty ? 'empty' : 'drawn'}>
      <defs>
        {CROSSINGS.map((c) => (
          <clipPath key={`${c.pair}-${c.k}`} id={`ribbon-x-${c.pair}-${c.k}`}>
            <rect x={c.x0} y="0" width={c.x1 - c.x0 + 0.5} height={H} />
          </clipPath>
        ))}
      </defs>
      <g stroke="var(--hair-strong)">
        {Array.from({ length: 18 }, (_, k) => (
          <line key={k} x1={k * 20} y1="0" x2={k * 20} y2={k % 5 === 0 ? 10 : 5} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {STYLE_NAMES.map((_, i) => body(i, `base-${i}`, true))}
      {/* At each crossing one band is drawn again on top, inside the crossing's own window, with a paper gap. */}
      {CROSSINGS.map((c) => {
        const i = (c.k + c.pair) % 2 === 0 ? c.pair : c.pair + 1;
        const wi = w[i] ?? 12;
        return (
          <g key={`${c.pair}-${c.k}`} clipPath={`url(#ribbon-x-${c.pair}-${c.k})`}>
            <path d={PATHS[i]} fill="none" stroke="var(--bg)" strokeWidth={wi + GAP * 2} />
            {body(i, 'over', false)}
          </g>
        );
      })}
    </svg>
  );
}
