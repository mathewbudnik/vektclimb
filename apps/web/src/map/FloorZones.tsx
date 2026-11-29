import type { GymWall } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { mutedOpacity, type Pt } from './model';
import { blendStops } from './print';

/** A side's ink in crew view, or a climber's own colour in individual view. */
export type ZoneInk = 'c' | 'v' | 'both' | { hex: string };

const ZONE_FILL: Record<'c' | 'v' | 'both', string> = {
  c: 'var(--ink-cobalt)',
  v: 'var(--ink-vermilion)',
  both: 'var(--ink-vermilion)',
};

/** A section floor's ink on the Crew Map: the holder's, plus the challenger's when the section is contested. */
export type FloorFill = { ink: string; challengerInk?: string; share?: number };

/** A section's floor is mostly hidden under its own walls: its ink also shows this far (screen px) outside the footprint. */
export const FLOOR_OUTSET = 6;
const GRID = 3;
const DOT = 1.15;
const hexKey = (hex: string) => hex.replace(/[^0-9a-z]/gi, '');
export const floorScreenId = (hex: string) => `floor-ht-${hexKey(hex)}`;
export const floorBlendId = (regionId: string) => `floor-blend-${regionId}`;

/** Each wall's floor footprint, drawn under the walls; reflects claimed/contested territory in VEKT indigo/red. */
export function FloorZones({
  walls,
  emphasis,
  dimmed = false,
  areaDim = false,
  zoneInk,
  fills,
  k = 1,
  blank = false,
  at,
}: {
  walls: (Pick<GymWall, 'id' | 'zone'> & { regionId?: string | null })[];
  emphasis: Map<string, 'hover' | 'muted'>;
  dimmed?: boolean;
  areaDim?: boolean;
  zoneInk?: Map<string, ZoneInk>;
  /** The Crew Map: each section's floor tinted in the holding crew's ink (a blend of both inks when contested), by region id. */
  fills?: Record<string, FloorFill>;
  /** The camera zoom: the halftone counter-scales so its dots keep one size on screen. */
  k?: number;
  /** The Individual Map: floors stay paper with only their faint outline, no halftone. */
  blank?: boolean;
  at: (x: number, y: number) => Pt;
}) {
  const reduced = useReducedMotion() ?? false;
  const filled = walls.filter((w) => w.zone && w.regionId && fills?.[w.regionId]);
  const screens = [...new Set(filled.flatMap((w) => (fills![w.regionId!]!.challengerInk ? [] : [fills![w.regionId!]!.ink])))];
  // A contested section's blend runs across the width of its floor, one gradient per section.
  const blends = [...new Set(filled.filter((w) => fills![w.regionId!]!.challengerInk).map((w) => w.regionId!))].map((id) => {
    const xs = filled.filter((w) => w.regionId === id).flatMap((w) => w.zone!.map(([x, y]) => at(x, y)[0]));
    return { id, x0: Math.min(...xs), x1: Math.max(...xs), fill: fills![id]! };
  });
  // One floor per held section (per opacity, so a muted wall can still fade on its own).
  const sections = [...filled.reduce((m, w) => {
    const e = emphasis.get(w.id);
    const opacity = e === 'muted' ? mutedOpacity(dimmed) : 1;
    const key = `${w.regionId}-${opacity === 1 ? 'on' : 'muted'}`;
    const s = m.get(key) ?? { key, id: w.regionId!, fill: fills![w.regionId!]!, ws: [] as typeof filled, opacity };
    s.ws.push(w);
    return m.set(key, s);
  }, new Map<string, { key: string; id: string; fill: FloorFill; ws: typeof filled; opacity: number }>()).values()];
  return (
    <g aria-hidden="true">
      {(screens.length > 0 || blends.length > 0) && (
        <defs>
          {screens.map((hex) => (
            <pattern key={hex} id={floorScreenId(hex)} width={GRID} height={GRID} patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / k}) rotate(45)`}>
              <circle cx={GRID / 2} cy={GRID / 2} r={DOT} fill={hex} />
              {[0, GRID].flatMap((x) => [0, GRID].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={DOT * 0.6} fill={hex} />))}
            </pattern>
          ))}
          {blends.map((b) => {
            const [s0, s1] = blendStops(b.fill.share ?? 0.5);
            return (
            <linearGradient key={b.id} id={floorBlendId(b.id)} gradientUnits="userSpaceOnUse" x1={b.x0} y1={0} x2={b.x1} y2={0}>
              <stop offset={s0} stopColor={b.fill.ink} />
              <stop offset={s1} stopColor={b.fill.challengerInk} />
            </linearGradient>
            );
          })}
        </defs>
      )}
      {sections.map(({ key, id, fill: f, ws, opacity }) => {
        const paint = f.challengerInk ? `url(#${floorBlendId(id)})` : f.ink;
        const polys = ws.map((w) => ({ w, pts: w.zone!.map(([x, y]) => at(x, y)) }));
        const pts = (q: Pt[]) => q.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const all = polys.flatMap((q) => q.pts);
        const pad = (FLOOR_OUTSET + 4) / k;
        const box = { x: Math.min(...all.map((q) => q[0])) - pad, y: Math.min(...all.map((q) => q[1])) - pad };
        const size = { width: Math.max(...all.map((q) => q[0])) + pad - box.x, height: Math.max(...all.map((q) => q[1])) + pad - box.y };
        const edgeId = opacity === 1 ? `floor-edge-${id}` : `floor-edge-${id}-muted`;
        return (
          <g key={key} data-floor-section={id} style={{ opacity, transition: reduced ? 'none' : `opacity ${areaDim ? 350 : 150}ms` }}>
            <defs>
              {/* The section's one outer edge: the outset union one px wider, minus the outset union. */}
              <mask id={edgeId} maskUnits="userSpaceOnUse" {...box} {...size}>
                {polys.map(({ w, pts: q }) => (
                  <polygon key={w.id} points={pts(q)} fill="#fff" stroke="#fff" strokeWidth={FLOOR_OUTSET * 2 + 2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
                {polys.map(({ w, pts: q }) => (
                  <polygon key={w.id} points={pts(q)} fill="#000" stroke="#000" strokeWidth={FLOOR_OUTSET * 2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
              </mask>
            </defs>
            {/* Footprints plus their outset, opaque inside one translucent group: one even tint, no stacking, no seams. */}
            <g data-floor-tint="" opacity={f.challengerInk ? 0.4 : 0.26}>
              {polys.map(({ w, pts: q }) => (
                <polygon
                  key={w.id}
                  data-zone-of={w.id}
                  data-emphasis={emphasis.get(w.id)}
                  data-floor-ink={f.ink}
                  data-floor-challenger={f.challengerInk}
                  points={pts(q)}
                  fill={paint}
                  stroke={paint}
                  strokeWidth={FLOOR_OUTSET * 2}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
            {!f.challengerInk && polys.map(({ w, pts: q }) => <polygon key={w.id} points={pts(q)} fill={`url(#${floorScreenId(f.ink)})`} />)}
            <rect data-floor-edge="" {...box} {...size} fill={paint} mask={`url(#${edgeId})`} />
          </g>
        );
      })}
      {walls.map((w) => {
        if (!w.zone || (w.regionId && fills?.[w.regionId])) return null;
        const e = emphasis.get(w.id);
        const ink = zoneInk?.get(w.id);
        const points = w.zone
          .map(([x, y]) => at(x, y))
          .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ');
        const hex = typeof ink === 'object' ? ink.hex : undefined;
        const fill = hex ?? (typeof ink === 'string' ? ZONE_FILL[ink] : blank ? 'none' : e === 'hover' ? 'url(#map-ink-3)' : 'url(#map-ink-1)');
        const fillOpacity = ink === 'both' ? 0.16 : ink ? 0.11 : 0.55;
        const stroke = hex ?? (ink === 'c' || ink === 'both' ? 'var(--ink-cobalt)' : ink === 'v' ? 'var(--ink-vermilion)' : 'var(--fg)');
        const strokeOpacity = ink === 'both' ? 0.85 : ink ? 0.45 : 0.2;
        return (
          <polygon
            key={w.id}
            data-zone-of={w.id}
            data-emphasis={e}
            data-zone-ink={hex ?? ink}
            points={points}
            fill={fill}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={ink === 'both' ? 1.5 : 1}
            strokeDasharray={ink === 'both' ? '4 3' : undefined}
            vectorEffect="non-scaling-stroke"
            style={{ opacity: e === 'muted' ? mutedOpacity(dimmed) : 1, transition: reduced ? 'none' : `opacity ${areaDim ? 350 : 150}ms` }}
          />
        );
      })}
    </g>
  );
}
