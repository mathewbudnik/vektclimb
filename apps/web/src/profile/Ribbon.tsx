// STYLE // RIBBON: five interwoven bands, vermilion and cobalt, each as thick as its style's share of your sends.
import type { StyleName } from '@vekt/shared';
import { STYLE_NAMES } from '@vekt/shared';

const W = 340;
const H = 270;
const LANE = 46;
const TOP = 40;
const STEP = 4; // path sample spacing

type Points = Record<StyleName, number>;

/** Centerline of band `i`: a slow wave whose neighbours run in antiphase, so they cross. */
const wave = (i: number, x: number) => TOP + i * LANE + 33 * Math.sin((x / W) * Math.PI * 2 + i * Math.PI * 0.9);

const pathOf = (i: number) => {
  const pts: string[] = [];
  for (let x = -STEP; x <= W + STEP; x += STEP) pts.push(`${x === -STEP ? 'M' : 'L'}${x},${wave(i, x).toFixed(1)}`);
  return pts.join(' ');
};
/** x where neighbouring bands cross: the weave switches over/under there. */
const CUTS = (() => {
  const xs = [0];
  for (let i = 0; i < STYLE_NAMES.length - 1; i++) {
    for (let x = 0; x < W; x += 1) if ((wave(i, x) - wave(i + 1, x)) * (wave(i, x + 1) - wave(i + 1, x + 1)) < 0) xs.push(x + 0.5);
  }
  return [...xs, W].sort((a, b) => a - b);
})();
const PATHS = STYLE_NAMES.map((_, i) => pathOf(i));
const COLOR = ['var(--vermilion)', 'var(--cobalt)', 'var(--vermilion)', 'var(--cobalt)', 'var(--vermilion)'];

/** Band widths in user units: 3 to 57, by share of all style points. Equal hairlines when there are none. */
export function widths(points: Points): number[] {
  const total = STYLE_NAMES.reduce((s, n) => s + points[n], 0);
  return STYLE_NAMES.map((n) => (total === 0 ? 14 : 3 + 54 * (points[n] / total)));
}

type Props = { points: Points; selected: StyleName | null; onSelect: (s: StyleName) => void };

export function Ribbon({ points, selected, onSelect }: Props) {
  const w = widths(points);
  const empty = STYLE_NAMES.every((n) => points[n] === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[760px] text-fg" role="img" aria-label="Style ribbon" data-ribbon={empty ? 'empty' : 'drawn'}>
      <defs>
        {/* Over/under: band i is redrawn on top inside alternating windows, offset per band. */}
        {STYLE_NAMES.map((_, i) => (
          <clipPath key={i} id={`ribbon-over-${i}`}>
            {CUTS.slice(0, -1).map((x0, k) =>
              (k + i) % 2 === 0 ? <rect key={k} x={x0 - 0.01} y="0" width={(CUTS[k + 1] ?? W) - x0 + 0.02} height={H} /> : null,
            )}
          </clipPath>
        ))}
      </defs>
      {/* Registration ticks along the top edge, like a ruler. */}
      <g stroke="var(--hair-strong)" vectorEffect="non-scaling-stroke">
        {Array.from({ length: 18 }, (_, k) => (
          <line key={k} x1={k * 20} y1="0" x2={k * 20} y2={k % 5 === 0 ? 10 : 5} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {[false, true].map((over) =>
        STYLE_NAMES.map((name, i) => {
          const wi = w[i] ?? 14;
          const dim = selected !== null && selected !== name;
          const common = { d: PATHS[i], fill: 'none', strokeLinejoin: 'round' as const };
          const layer = (
            <g key={`${over}-${name}`} clipPath={over ? `url(#ribbon-over-${i})` : undefined}>
              {empty ? (
                <>
                  <path {...common} stroke="var(--hair-strong)" strokeWidth={wi} />
                  <path {...common} stroke="var(--bg)" strokeWidth={wi - 1.5} />
                </>
              ) : (
                <>
                  <path {...common} stroke="var(--bg)" strokeWidth={wi + 5} />
                  <path
                    {...common}
                    stroke={dim ? `color-mix(in oklab, ${COLOR[i]}, var(--bg) 70%)` : COLOR[i]}
                    strokeWidth={wi}
                    className="ribbon-breathe"
                    style={{ '--w': wi, animationDelay: `${-i * 1.4}s` } as React.CSSProperties}
                  />
                </>
              )}
            </g>
          );
          return layer;
        }),
      )}
      {/* One band per style for hit-testing and for tests. */}
      {STYLE_NAMES.map((name, i) => (
        <path
          key={name}
          data-band={name}
          d={PATHS[i]}
          fill="none"
          stroke="transparent"
          strokeWidth={Math.max(w[i] ?? 0, 26)}
          style={{ cursor: 'pointer' }}
          onClick={() => onSelect(name)}
        />
      ))}
    </svg>
  );
}
