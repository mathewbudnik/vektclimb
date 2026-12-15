// Round 5 (owner 2026-12-14): the map only. At the whole gym no climbs, just walls and their zones, in one of three
// treatments behind ?z=a|b|c. Close in, a zone's climbs sit on its face in one row in wall order (layout5.ts).
import { memo } from 'react';
import { project } from '../../map/geometry';
import { toScreen, type Pt } from '../../map/model';
import { PAYLOAD, STRUCTURE } from './data';
import type { WorldScene } from './HtMap';
import { tintOf, type Edge6 } from './colour6';
import { BOUNDARIES, COUNT, midOf, runsOf, zoneTag, type Zoned } from './layout5';

export type ZoneLook = 'a' | 'b' | 'c';
export type ZoneHoldHandlers = { onPointerDown: (e: React.PointerEvent<HTMLElement>) => void; onPointerUp: (e: React.PointerEvent<HTMLElement>) => void; onPointerLeave: (e: React.PointerEvent<HTMLElement>) => void; onPointerMove?: (e: React.PointerEvent<HTMLElement>) => void };
export type R5State = { s: string; zones: ZoneLook };

export function readR5(q: URLSearchParams): R5State {
  const z = q.get('z');
  return { s: q.get('s') ?? 'rest', zones: z === 'b' || z === 'c' ? z : 'a' };
}

const INK = '#F2F2F3';
const HALO = '0 0 3px #121214, 0 0 3px #121214, 0 1px 5px #121214';
const H = PAYLOAD.walls[0]!.prism.height;

/** Trim a screen polyline by `cut` px at both ends, so neighbouring zones' top edges leave a gap between them. */
function trim(line: Pt[], cut: number): Pt[] {
  const d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const cutStart = (l: Pt[]): Pt[] => {
    let u = cut;
    for (let i = 0; i < l.length - 1; i++) {
      const L = d(l[i]!, l[i + 1]!);
      if (u < L) {
        const f = u / L;
        return [[l[i]![0] + (l[i + 1]![0] - l[i]![0]) * f, l[i]![1] + (l[i + 1]![1] - l[i]![1]) * f], ...l.slice(i + 1)];
      }
      u -= L;
    }
    return [];
  };
  const a = cutStart(line);
  return a.length > 1 ? cutStart([...a].reverse()).reverse() : [];
}

function Tag({ at, text, strong, colour, hold }: { at: Pt; text: string; strong?: boolean; colour?: string; hold?: { id: string; on: ZoneHoldHandlers } }) {
  return (
    <div
      data-zone-tag
      data-zone-hold={hold?.id}
      {...hold?.on}
      className={`absolute ${hold ? 'p-2' : ''} -translate-x-1/2 -translate-y-1/2 leading-none font-semibold whitespace-nowrap tabular-nums ${colour ? 'text-[12px]' : 'text-[10px]'}`}
      style={{ left: at[0], top: at[1], color: colour ?? (strong ? INK : 'rgb(242 242 243 / 0.72)'), textShadow: HALO }}
    >
      {text}
    </div>
  );
}

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

/**
 * The zones layer. At the gym view: (a) a line down the wall at each zone boundary and the zone's number on its top
 * edge; (b) the top edge drawn per zone with a gap at each boundary and the zone's count; (c) the zone tones are the
 * walls' own paint (HtMap paintOf), so only the numbers are drawn here. Close in: the boundary lines, a count where a
 * zone's climbs do not fit yet, and how many are on the far side of a wall.
 */
export const Zones5 = memo(function Zones5({ scene, look, close, zoned, edge, hold }: { scene: WorldScene; look: ZoneLook; close: boolean; zoned: Zoned; edge?: Edge6; hold?: (wallId: string) => ZoneHoldHandlers }) {
  const { counted } = zoned;
  const { view, angle, walls } = scene;
  const proj = project({ angle });
  const sc = (x: number, y: number, z: number) => toScreen(view, proj(x, y, z));
  const path = (l: Pt[]) => l.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const lines = look === 'a' || close;
  // Round 6: edges, zone lines and counts in each wall's own colour, at the gym and close in alike.
  const tint = (id: string) => (edge ? tintOf(id, edge).edge : INK);
  const segs = look === 'b' && (!close || !!edge) && edge !== 'top'; // 'top': the tinted top face is the edge
  const segW = edge === 'soft' ? 1.6 : edge === 'medium' ? 2.6 : edge === 'top' ? 1.4 : 2;
  const zones = walls.map((w) => {
    const runs = runsOf(w, angle);
    const top = runs.flatMap((r) => r.top);
    const mid = midOf(top);
    return { w, runs, top, mid: mid ? sc(mid[0], mid[1], w.prism.height) : null };
  });
  // A boundary line is left out where a wall nearer the camera covers it.
  const order = new Map(scene.faces.map((f, i) => [f.wall.id, i]));
  const covered = (p: Pt, owners: string[]) => {
    const front = Math.max(...owners.map((id) => order.get(id) ?? -1));
    return scene.faces.some((f, i) => i > front && !owners.includes(f.wall.id) && f.faces.some((face) => inside(p, face.pts.map((q) => toScreen(view, q)))));
  };
  const bounds = BOUNDARIES.flatMap(({ at: [x, y], walls: owners }) => {
    const [a, b] = [sc(x, y, 0), sc(x, y, H)];
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return covered(m, owners) || covered(b, owners) ? [] : [{ a, b, id: owners[0]! }];
  });
  const tags = close
    ? [
        ...counted.flatMap((r) => {
          const m = midOf(r.face.length ? r.face : r.top);
          return m ? [{ key: r.key, at: sc(m[0], m[1], H / 2), text: String(r.slots.length), chip: true }] : [];
        }),
      ]
    : zones.flatMap(({ w, mid }) => (mid && !(look !== 'b' && w.name === STRUCTURE.get(w.id)) ? [{ key: w.id, at: [mid[0], mid[1] - (edge ? 11 : 9)] as Pt, text: look === 'b' ? String(COUNT.get(w.id) ?? 0) : zoneTag(w.name.replace(/^Pearl /, '')), colour: edge ? tint(w.id) : undefined }] : []));
  // Round 6: a count that would sit on another one is left out (the zone's edge still shows).
  if (edge) {
    const kept: Pt[] = [];
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i]!;
      if ('chip' in t) continue;
      if (kept.some((k) => Math.abs(k[0] - t.at[0]) < 22 && Math.abs(k[1] - t.at[1]) < 15)) tags.splice(i--, 1);
      else kept.push(t.at);
    }
  }
  return (
    <div data-zones={close ? 'close' : look} className="pointer-events-none absolute inset-0">
      <svg className="absolute inset-0 size-full overflow-visible">
        {segs &&
          zones.flatMap(({ w, top }) =>
            top.map((l, i) => {
              const t = trim(l.map(([x, y]) => sc(x, y, w.prism.height)), edge ? 4 : 3.5);
              return t.length > 1 ? <path key={`${w.id}${i}`} data-zone-edge={w.id} d={path(t)} fill="none" stroke={tint(w.id)} strokeOpacity={edge ? 1 : 0.7} strokeWidth={segW} strokeLinecap="round" strokeLinejoin="round" /> : null;
            }),
          )}
        {edge === 'top' &&
          BOUNDARIES.flatMap(({ pts }, i) => {
            // The tinted top face is cut at each zone boundary: a floor-coloured line across it.
            const far = pts.reduce((best, p) => (Math.hypot(p[0] - pts[0]![0], p[1] - pts[0]![1]) > Math.hypot(best[0] - pts[0]![0], best[1] - pts[0]![1]) ? p : best), pts[0]!);
            if (Math.hypot(far[0] - pts[0]![0], far[1] - pts[0]![1]) < 1) return [];
            const [a, b] = [sc(pts[0]![0], pts[0]![1], H), sc(far[0], far[1], H)];
            return [<line key={`g${i}`} data-zone-gap x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#121214" strokeWidth={3} strokeLinecap="butt" />];
          })}
        {lines &&
          bounds.map(({ a, b, id }, i) => {
            return <line key={i} data-zone-line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={tint(id)} strokeOpacity={close ? 0.8 : 0.65} strokeWidth={close ? 2 : 1.4} strokeLinecap="round" />;
          })}
      </svg>
      {tags.map((t) =>
        'chip' in t && t.chip ? (
          <div
            key={t.key}
            data-zone-count={t.key}
            className="absolute grid h-[22px] min-w-[30px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[8px] px-1.5 text-[12px] font-semibold tabular-nums"
            style={{ left: t.at[0], top: t.at[1], color: INK, background: 'rgb(18 18 20 / 0.62)', boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.22)' }}
          >
            {t.text}
          </div>
        ) : (
          <Tag key={t.key} at={t.at} text={t.text} colour={'colour' in t ? t.colour : undefined} hold={hold ? { id: t.key, on: hold(t.key) } : undefined} />
        ),
      )}
    </div>
  );
});
