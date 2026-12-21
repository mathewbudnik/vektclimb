// Plastic's grade dots, drawn as squircle pills (owner, 2026-12-09): a soft-cornered pill in the hold colour with the
// grade inside, one per climb. On a drawing (the gym map, a wall) each pill sits at its climb's own spot on the wall's
// footprint, exactly where Plastic puts its dot; close climbs overlap, as they do there. With a climb picked, its pill
// stays bright and the rest fade, as in Plastic's Location view. `SpotPills` draws them inside an SVG, in its units;
// `GradeDots` is the same pills as a plain row, for anywhere outside a drawing.
import { useId } from 'react';
import { pinOnParts, snapToParts, type Part } from '@vekt/geometry';
import { liveAttrs, type Anchor } from '../map/liveOverlay';
import { REMIX } from '../design/remixIcons';
import { markInk, markPaint } from './Swatch';

/** A climb as its pill: hold colours and grade label. */
export type GradeDot = { id: string; hex: string; hex2: string | null; label: string };
/**
 * A pill on a drawing: plus where its climb's spot lands, in the drawing's units. `p`: on the map, the spot's plan point
 * and height, so the pill can follow the camera while the map moves (map/liveOverlay.ts).
 */
export type SpotDot = GradeDot & { x: number; y: number; p?: Anchor };

type Pt = [number, number];

/**
 * Where a climb's pill goes, in plan units plus height: its spot on the floor, where Plastic puts the dot. The one
 * exception is a climb on an Arch rib: Plastic marks it on the mats under the rib, but the rib is the Arch's roof, so
 * the pill goes up on the rib, at the middle of its face (the climber map does the same). Climbs on the Arch's feet
 * (its blocks) and on every other wall stay on the floor at their spot.
 */
export function spotOnWall(pin: Pt, parts: Part[] | null | undefined, height: number): [number, number, number] {
  const ribs = (parts ?? []).filter((p) => p.kind === 'rib');
  if (ribs.length === 0) return [pin[0], pin[1], 0];
  const blocks = (parts ?? []).filter((p) => p.kind === 'block');
  const off = (q: Pt) => Math.hypot(q[0] - pin[0], q[1] - pin[1]);
  const toRib = off(snapToParts(pin, ribs));
  const toBlock = blocks.length ? off(snapToParts(pin, blocks)) : Infinity;
  return toRib < toBlock ? pinOnParts(pin, ribs, height) : [pin[0], pin[1], 0];
}

/** A pill's width as a share of its height (`size` is always the height). Wide enough for "V10" and "10a". */
export const PILL_W = 1.6;
/** A pill's corner radius as a share of its height: soft squircle corners, short of a full round end. */
const CORNER = 0.38;
/** The extra tap room round a pill, as a share of its height. */
const GAP = 0.12;

/** One pill: the colour (split on the diagonal for a two-colour hold) with the grade in the ink that reads on it. */
export function DotMark({ dot, x, y, size, faded, on, check = false, onSelect, chipWall, live }: { dot: GradeDot; x: number; y: number; size: number; faded: boolean; on: boolean; /** A finished climb's check, on the pill's corner. */ check?: boolean; onSelect?: (id: string) => void; chipWall?: string; live?: Anchor }) {
  const clip = useId();
  const w = size * PILL_W;
  const h = size;
  const rx = h * CORNER;
  const left = x - w / 2;
  const top = y - h / 2;
  const text = shortLabel(dot.label);
  const font = h * (text.length > 3 ? 0.42 : 0.54);
  const ring = size * 0.14;
  return (
    <g
      {...(live && liveAttrs(live, `d:${dot.id}`))}
      data-dot={dot.id}
      data-faded={faded || undefined}
      // On the map-first map the map itself answers the tap: it reads the climb from these (map/GymMap.tsx tapTarget).
      data-chip-wall={chipWall}
      data-climb-id={chipWall ? dot.id : undefined}
      pointerEvents={chipWall ? 'auto' : undefined}
      opacity={faded ? 0.3 : 1}
      onClick={onSelect ? (e) => (e.stopPropagation(), onSelect(dot.id)) : undefined}
      className={onSelect || chipWall ? 'cursor-pointer' : undefined}
    >
      <title>{dot.label}</title>
      {/* A target a gap wider all round, so a tap between two pills still lands on one. */}
      {(onSelect || chipWall) && <rect x={left - (h * GAP) / 2} y={top - (h * GAP) / 2} width={w + h * GAP} height={h + h * GAP} fill="transparent" />}
      <rect data-pill x={left} y={top} width={w} height={h} rx={rx} fill={markPaint(dot.hex)} stroke="var(--color-fg)" strokeOpacity={0.3} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {dot.hex2 && (
        <>
          <clipPath id={clip}>
            <rect x={left} y={top} width={w} height={h} rx={rx} />
          </clipPath>
          <polygon points={`${left + w},${top} ${left + w},${top + h} ${left},${top + h}`} fill={markPaint(dot.hex2)} clipPath={`url(#${clip})`} />
        </>
      )}
      <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={font} fontWeight={600} fill={markInk(dot.hex, dot.hex2)} pointerEvents="none" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {text}
      </text>
      {check && (
        <g data-done pointerEvents="none" transform={`translate(${left + w} ${top}) scale(${size / 40})`}>
          <circle r={13} fill="#fff" stroke="#121214" strokeWidth={3} />
          <path d={REMIX.check} fill="#121214" transform="scale(0.85) translate(-12 -12)" />
        </g>
      )}
      {on && <rect data-selected x={left - ring} y={top - ring} width={w + ring * 2} height={h + ring * 2} rx={rx + ring} fill="none" stroke="var(--setter-accent)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
    </g>
  );
}

/** A route's grade drops its "5." to fit in the circle. */
const shortLabel = (label: string) => label.replace(/^5\./, '');

/**
 * Each climb's pill at its own spot. The picked one is drawn last, so its ring is never under a neighbour; without
 * `onSelect` the pills take no taps, so a tap on one reaches the drawing under it (placing a spot). With `grow` the
 * picked pill is drawn larger instead, and every pill keeps its full colour.
 */
export function SpotPills({ dots, size, selectedId, grow = false, done, picked, onSelect, chipWall }: { dots: readonly SpotDot[]; size: number; selectedId?: string | null; grow?: boolean; done?: ReadonlySet<string>; /** Select mode: these carry the pink ring. */ picked?: ReadonlySet<string>; onSelect?: (id: string) => void; /** The pills are the map-first map's: each carries its wall and climb for the map's own tap. */ chipWall?: string }) {
  if (dots.length === 0) return null;
  const order = selectedId ? [...dots.filter((d) => d.id !== selectedId), ...dots.filter((d) => d.id === selectedId)] : dots;
  return (
    <g data-wall-dots pointerEvents={onSelect ? undefined : 'none'}>
      {order.map((d) => (
        <DotMark key={d.id} dot={d} x={d.x} y={d.y} size={grow && d.id === selectedId ? size * 1.5 : size} faded={!grow && !!selectedId && d.id !== selectedId} on={picked ? picked.has(d.id) : !grow && d.id === selectedId} check={done?.has(d.id)} onSelect={onSelect} chipWall={chipWall} live={d.p} />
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
            className={`inline-flex h-6 w-10 items-center justify-center rounded-[9px] border border-hair-strong font-semibold tabular-nums leading-none tracking-tight ${text.length > 3 ? 'text-[10px]' : 'text-[12px]'} ${d.id === focusId ? 'ring-2 ring-[color:var(--setter-accent)] ring-offset-1 ring-offset-bg' : ''}`}
            style={{ background: d.hex2 ? `linear-gradient(135deg, ${markPaint(d.hex)} 50%, ${markPaint(d.hex2)} 50%)` : markPaint(d.hex), color: markInk(d.hex, d.hex2) }}
          >
            {text}
          </span>
        );
        return (
          <li key={d.id} data-dot={d.id} data-faded={faded || undefined} className={faded ? 'opacity-30' : undefined}>
            {onPick ? (
              <button type="button" onClick={() => onPick(d.id)} aria-label={d.label} aria-pressed={d.id === focusId} className="inline-flex h-11 min-w-11 items-center justify-center rounded-[12px]">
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
