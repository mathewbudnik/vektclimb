// Plastic's grade dots, floated above a wall: a filled circle in the hold colour with the grade inside, one per
// climb, left to right in the order the climbs stand along the wall. They sit above the wall's top edge, never on
// it, and never on each other: when one row can't hold them, a second row goes above it (every other dot moves up,
// so each dot stays near its climb). With a climb picked, its dot stays bright and the rest fade, as in Plastic's
// Location view. `WallDots` draws them inside the wall's SVG, in its units (WallView3D and GymFloorMap use it);
// `GradeDots` is the same dots as a plain row, for anywhere outside a drawing.
import { inkOn } from './Swatch';

/** A climb as its dot: hold colours and grade label. */
export type GradeDot = { id: string; hex: string; hex2: string | null; label: string };
/** A dot above a wall: plus the screen x of its climb's spot (null before it has one). */
export type WallDot = GradeDot & { x: number | null };

/** Where the dots may go: between `left` and `right`, upward from `bottom` (the wall's top edge, screen y). */
export type DotArea = { left: number; right: number; bottom: number };

export type PlacedDot = { id: string; x: number; y: number; row: number };

/** The space between two dots, as a share of the diameter. */
const GAP = 0.12;
/** The space between the wall and the first row, as a share of the diameter. */
const LIFT = 0.35;

/** The distance from one dot's centre to the next. */
export const pitchOf = (size: number) => size * (1 + GAP);

/** How many dots one row of this width holds (at least one). */
export const perRow = (width: number, size: number) => Math.max(1, Math.floor((width - size) / pitchOf(size)) + 1);

/** How many rows `count` dots need across this width. */
export const rowsFor = (count: number, width: number, size: number) => (count === 0 ? 0 : Math.ceil(count / perRow(width, size)));

/** The height the rows take above the wall's top edge, lift included. */
export const dotsHeight = (rows: number, size: number) => (rows === 0 ? 0 : size * LIFT + size + (rows - 1) * pitchOf(size));

/**
 * Each dot's centre. Dots are ordered by their spot's x (a dot with no spot keeps its place after the one before it, or
 * goes first), dealt into rows (dot i to row i mod rows), then each row is packed: as near its spots as it can be,
 * one pitch apart at least, inside the area. Row 0 sits just above the wall; each next row a pitch higher.
 */
export function layoutDots(dots: readonly Pick<WallDot, 'id' | 'x'>[], area: DotArea, size: number): PlacedDot[] {
  if (dots.length === 0) return [];
  const r = size / 2;
  const lo = area.left + r;
  const hi = Math.max(lo, area.right - r);
  const pitch = pitchOf(size);
  const rows = rowsFor(dots.length, area.right - area.left, size);

  // A dot with no spot takes the x of the one before it, so it sorts right after it.
  let last = -Infinity;
  const keyed = dots.map((d, i) => {
    if (d.x != null) last = d.x;
    return { d, i, key: d.x ?? last };
  });
  const ordered = keyed.sort((a, b) => a.key - b.key || a.i - b.i);

  const out: PlacedDot[] = [];
  for (let row = 0; row < rows; row++) {
    const mine = ordered.filter((_, j) => j % rows === row);
    const xs = mine.map((m) => (Number.isFinite(m.key) ? m.key : lo));
    // Forward: no dot left of the area or closer than a pitch to the one before. Back: none past the right edge.
    for (let j = 0; j < xs.length; j++) xs[j] = Math.max(xs[j]!, lo, j > 0 ? xs[j - 1]! + pitch : lo);
    for (let j = xs.length - 1; j >= 0; j--) xs[j] = Math.min(xs[j]!, j < xs.length - 1 ? xs[j + 1]! - pitch : hi);
    const y = area.bottom - size * LIFT - r - row * pitch;
    mine.forEach((m, j) => out.push({ id: m.d.id, x: xs[j]!, y, row }));
  }
  return out;
}

type WallDotsProps = {
  dots: readonly WallDot[];
  area: DotArea;
  size: number;
  /** The climb that stands out; the others fade. None picked, all are bright. */
  selectedId?: string | null;
  onSelect?: (id: string) => void;
};

/** One dot: the colour (split on the diagonal for a two-colour hold) with the grade in the ink that reads on it. */
export function DotMark({ dot, x, y, size, faded, on, onSelect }: { dot: GradeDot; x: number; y: number; size: number; faded: boolean; on: boolean; onSelect?: (id: string) => void }) {
  const r = size / 2;
  const text = shortLabel(dot.label);
  const font = size * (text.length > 3 ? 0.32 : 0.42);
  const k = r * Math.SQRT1_2;
  return (
    <g
      data-dot={dot.id}
      data-faded={faded || undefined}
      opacity={faded ? 0.3 : 1}
      onClick={onSelect ? (e) => (e.stopPropagation(), onSelect(dot.id)) : undefined}
      className={onSelect ? 'cursor-pointer' : undefined}
    >
      <title>{dot.label}</title>
      {/* A pitch-wide target round each dot, so a tap between two dots still lands on one. */}
      {onSelect && <circle cx={x} cy={y} r={r * (1 + GAP)} fill="transparent" />}
      <circle cx={x} cy={y} r={r} fill={dot.hex} stroke="var(--color-fg)" strokeOpacity={0.3} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {dot.hex2 && <path d={`M${x + k} ${y - k}A${r} ${r} 0 0 1 ${x - k} ${y + k}Z`} fill={dot.hex2} />}
      <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={font} fontWeight={600} fill={inkOn(dot.hex, dot.hex2)} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {text}
      </text>
      {on && <circle data-selected cx={x} cy={y} r={r + size * 0.12} fill="none" stroke="var(--color-indigo)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
    </g>
  );
}

/** A route's grade drops its "5." to fit in the circle. */
const shortLabel = (label: string) => label.replace(/^5\./, '');

/** The dots inside a wall's SVG, above its top edge (see layoutDots). */
export function WallDots({ dots, area, size, selectedId, onSelect }: WallDotsProps) {
  const byId = new Map(dots.map((d) => [d.id, d]));
  const placed = layoutDots(dots, area, size);
  // The picked dot is drawn last, so its ring is never under a neighbour.
  const order = selectedId ? [...placed.filter((p) => p.id !== selectedId), ...placed.filter((p) => p.id === selectedId)] : placed;
  return (
    <g data-wall-dots>
      {order.map((p) => (
        <DotMark key={p.id} dot={byId.get(p.id)!} x={p.x} y={p.y} size={size} faded={!!selectedId && p.id !== selectedId} on={p.id === selectedId} onSelect={onSelect} />
      ))}
    </g>
  );
}

/**
 * The dots as a plain row that wraps, in the order given: for a dialog, a header or a list, outside a wall drawing.
 * With `focusId`, that dot is bright and the rest faded. Each dot is a 44 px tap target when `onPick` is given.
 */
export function GradeDots({ dots, focusId, onPick }: { dots: GradeDot[]; focusId?: string | null; onPick?: (id: string) => void }) {
  return (
    <ul data-grade-dots className="flex flex-wrap items-center gap-x-1 gap-y-1">
      {dots.map((d) => {
        const faded = !!focusId && d.id !== focusId;
        const text = shortLabel(d.label);
        const dot = (
          <span
            aria-hidden="true"
            className={`inline-flex size-7 items-center justify-center rounded-full border border-hair-strong font-semibold tabular-nums leading-none tracking-tight ${text.length > 3 ? 'text-[9px]' : 'text-[12px]'} ${d.id === focusId ? 'ring-2 ring-indigo ring-offset-1 ring-offset-bg' : ''}`}
            style={{ background: d.hex2 ? `linear-gradient(135deg, ${d.hex} 50%, ${d.hex2} 50%)` : d.hex, color: inkOn(d.hex, d.hex2) }}
          >
            {text}
          </span>
        );
        return (
          <li key={d.id} data-dot={d.id} data-faded={faded || undefined} className={faded ? 'opacity-30' : undefined}>
            {onPick ? (
              <button type="button" onClick={() => onPick(d.id)} aria-label={d.label} aria-pressed={d.id === focusId} className="inline-flex size-11 items-center justify-center rounded-full">
                {dot}
              </button>
            ) : (
              <span className="inline-flex p-0.5">
                {dot}
                <span className="sr-only">{d.label}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
