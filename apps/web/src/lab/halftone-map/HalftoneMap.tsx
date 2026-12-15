// Lab prototype (throwaway, owner 2026-12-14): the gym map is the app, printed in halftone. `?v=` switches between
// takes so the owner can compare them; `&m=` picks the heat question, `&theme=light` the light version. The walls and
// climbs are the real Silver Street ones; popularity, live sends, the logbook, crews and profile numbers are invented
// from a fixed seed (data.ts). Nothing here calls /api and nothing is kept between loads.
import type { GymClimb, GymWall } from '@vekt/shared';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gradeInk } from '../../design/GradeSquircle';
import { pressFeedback } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { hitRadii } from '../../map/ClimbsLeft';
import { floorOf } from '../../map/geometry';
import { PetalMenu } from '../../map/hold/PetalMenu';
import { pickPetal } from '../../map/hold/holdGesture';
import { petalLayout } from '../../map/hold/petalLayout';
import { useHoldMenu, type PetalAction } from '../../map/hold/useHoldMenu';
import type { MapLogClimb } from '../../map/hold/useMapLog';
import { graded, toScreen, type Box, type Pt } from '../../map/model';
import type { WallPaint } from '../../map/wallColours';
import { PlacePetals, type PlaceItem, type PlaceMenu } from '../world/PlacePetals';
import { BY_WALL, CLIMB, HELD, HOLDERS, MINE, NOW, PAYLOAD, SPOTS, STRUCTURE, WALL, WEEK, WEEK_MAX, gradeOf, type Mine } from './data';
import { Halftone, type FacePrint, type FaceScreen, type FieldPoint, type Print } from './Halftone';
import { HtMap, type WorldApi, type WorldScene } from './HtMap';
import { YouSheet } from './YouSheet';
import './halftone-map.css';
import { edgePrint, heatInk, hotStretches, markLook, radiatePrint, stretchHeat, type Heat, type Indicator, type Palette, type R2 } from './round2';
import { project } from '../../map/geometry';
import { CREW } from './data';
import { R4Hud, readR4 } from './R4';
import { holdLook, type PaletteId } from './palette4';
import { evenSpots } from './layout4';
import { R7Hud, readR7, rectOf, useZoneHold, type ZoneHold } from './R7';
import { readR6, tintOf, type Edge6 } from './colour6';
import { COUNT, ZONE_INDEX, layoutZones, zoomFor, type Zoned } from './layout5';
import { Zones5, readR5, type ZoneHoldHandlers, type ZoneLook } from './R5';
import { R3Hud, R3_WALL, SELECT_ID, layerPicks, readR3, type Layer, type Panel } from './R3';

const R2_IR: R2 = { heat: 'infrared', ind: 'none', pal: 'calm' };
const R2_MINE: R2 = { heat: 'indigo', ind: 'none', pal: 'calm' };

type Take = 'floor' | 'poster' | 'face' | 'modes' | 'wall' | 'territory' | 'hud' | 'you' | 'r2' | 'r3' | 'r4' | 'r5' | 'r6' | 'r7' | 'r8' | 'r9';
type Mode = 'week' | 'now' | 'mine';
const TAKES: Take[] = ['floor', 'poster', 'face', 'modes', 'wall', 'territory', 'hud', 'you', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9'];
const MODES: Mode[] = ['week', 'now', 'mine'];
const MODE_NAME: Record<Mode, string> = {
  week: 'This week',
  now: 'Right now',
  mine: 'Mine',
};

function readQuery() {
  const q = new URLSearchParams(window.location.search);
  const v = q.get('v') as Take | null;
  const m = q.get('m') as Mode | null;
  return {
    take: v && TAKES.includes(v) ? v : 'floor',
    mode: m && MODES.includes(m) ? m : 'week',
    light: q.get('theme') === 'light',
    open: q.get('open'),
    r2: {
      heat: (['indigo', 'orange', 'infrared', 'rings'].includes(q.get('heat') ?? '') ? q.get('heat') : 'indigo') as Heat,
      ind: (['rank', 'tick', 'edge'].includes(q.get('ind') ?? '') ? q.get('ind') : 'none') as Indicator,
      pal: (['raw', 'calm', 'ring', 'focus'].includes(q.get('pal') ?? '') ? q.get('pal') : 'calm') as Palette,
    } satisfies R2,
    wall: q.get('wall') === '1',
    r3: readR3(q),
    r4: readR4(q),
    r5: readR5(q),
    r6: readR6(q),
    r7: readR7(q),
  };
}

// ----- inks -----

type Inks = {
  paper: string;
  yours: string;
  floorBg: string;
  label: string;
  halo: string;
  dim: string;
};
const DARK: Inks = {
  paper: '#ECEAE4',
  yours: '#A88BFF',
  floorBg: '#121214',
  label: '#F2F2F3',
  halo: '#121214',
  dim: '#55545C',
};
const LIGHT: Inks = {
  paper: '#16141C',
  yours: '#6F00FF',
  floorBg: '#FFFFFF',
  label: '#16141C',
  halo: '#FFFFFF',
  dim: '#B9B8C0',
};
/** The welcome poster's wash and its near-black dots. */
const POSTER: Inks = {
  paper: '#0E0A1C',
  yours: '#0E0A1C',
  floorBg: '#4A1FC4',
  label: '#FFFFFF',
  halo: '#3A159E',
  dim: '#2B1380',
};

const WALLS_DARK: WallPaint = {
  base: ['#3A3A41', '#2A2A30'],
  cap: '#5E5E66',
  seed: 0,
};
/** Round 5, zone treatment (c): every other zone in a structure a step lighter. */
const WALLS_DARK_ALT: WallPaint = {
  base: ['#55555E', '#404047'],
  cap: '#8A8A93',
  seed: 0,
};
/** Round 6, strength 'top': the wall tops tinted in the structure's own colour, sides left neutral. */
const topTint = (id: string): WallPaint => ({ ...WALLS_DARK, cap: tintOf(id, 'top').top });
const zoneTone = (id: string) => ((ZONE_INDEX.get(id) ?? 0) % 2 ? WALLS_DARK_ALT : undefined);
const WALLS_LIGHT: WallPaint = {
  base: ['#E8E7EC', '#CFCED6'],
  cap: '#FFFFFF',
  seed: 0,
};
const WALLS_POSTER: WallPaint = {
  base: ['#F1EFF8', '#C7BFEA'],
  cap: '#FFFFFF',
  seed: 0,
};

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
/** A hold colour as it prints on a dark ground: black holds come up to a grey that can be seen. */
const holdInk = (hex: string, light: boolean) => (light ? (lum(hex) > 0.85 ? '#C9C46A' : hex) : lum(hex) < 0.14 ? '#8A8993' : hex);

// ----- the heat fields -----

type Logs = Record<string, Mine>;
const START_LOGS: Logs = Object.fromEntries(MINE);

/** Each heat question is a different shape of field, not only different numbers: broad, sharp clusters, patchy. */
function fieldFor(mode: Mode, logs: Logs, extra: Record<string, number>, light: boolean): { points: FieldPoint[]; sigma: number; gain: number; hold: boolean } {
  if (mode === 'week')
    return {
      points: SPOTS.map((s) => ({
        x: s.x,
        y: s.y,
        w: (((WEEK.get(s.climb.id) ?? 0) + (extra[s.climb.id] ?? 0)) / WEEK_MAX) ** 1.6,
      })),
      sigma: 9,
      gain: 0.9,
      hold: false,
    };
  if (mode === 'now') {
    const at = new Map(SPOTS.map((s) => [s.climb.id, s]));
    return {
      points: NOW.flatMap((n) => {
        const s = at.get(n.climbId);
        return s
          ? [
              {
                x: s.x,
                y: s.y,
                w: 1.25 - n.minutesAgo / 70,
                ink: holdInk(s.climb.holdColor, light),
              },
            ]
          : [];
      }),
      sigma: 8.5,
      gain: 2.6,
      hold: true,
    };
  }
  return {
    points: SPOTS.flatMap((s) => {
      const l = logs[s.climb.id];
      return l ? [{ x: s.x, y: s.y, w: l === 'tried' ? 0.35 : 1 }] : [];
    }),
    sigma: 5.2,
    gain: 3,
    hold: false,
  };
}

/** One climb's weight under a heat question, 0 to 1: what the halo round its mark shows once a wall is close. */
function climbWeight(mode: Mode, id: string, logs: Logs, extra: Record<string, number>): number {
  if (mode === 'week') return Math.min(1, ((WEEK.get(id) ?? 0) + (extra[id] ?? 0)) / WEEK_MAX);
  if (mode === 'now')
    return Math.min(
      1,
      NOW.filter((n) => n.climbId === id).reduce((a, n) => a + 1.2 - n.minutesAgo / 70, 0),
    );
  const l = logs[id];
  return l === undefined ? 0 : l === 'tried' ? 0.4 : 1;
}

// ----- marks (wall zoom) -----

const GRADES_AT = 2.3;
const MARK_PER_K = 8.5;
const SPRING = { type: 'spring', bounce: 0.3, visualDuration: 0.3 } as const;
const UNFOLD = { type: 'spring', bounce: 0.12, visualDuration: 0.24 } as const;
const buzz = () => navigator.vibrate?.(8);

type Placed = { climb: GymClimb; wallId: string; at: Pt };

const Mark = memo(function Mark({
  climb,
  wallId,
  x,
  y,
  d,
  hit,
  log,
  pulse,
  hot,
  light,
  pal,
  fade = 1,
  ring,
}: {
  fade?: number;
  ring?: string;
  pal?: Palette;
  climb: GymClimb;
  wallId: string;
  x: number;
  y: number;
  d: number;
  hit: number;
  log: Mine | undefined;
  pulse: number;
  hot: boolean;
  light: boolean;
}) {
  const hex = climb.holdColor;
  const c = holdInk(hex, light);
  const detail = d >= 19;
  const solid = log === 'sent' || log === 'flashed';
  const ground = light ? '#FFFFFF' : '#121214';
  const look = pal && pal !== 'raw' ? markLook(pal, hex, log, d, light) : null;
  const style: React.CSSProperties = look
    ? look.style
    : log === undefined
      ? {
          background: `color-mix(in srgb, ${c} ${detail ? 30 : 70}%, ${ground})`,
          color: light ? '#16141C' : '#D9D8DE',
          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 70%, transparent)`,
        }
      : log === 'tried'
        ? {
            background: ground,
            boxShadow: `inset 0 0 0 ${Math.max(1.5, d * 0.12).toFixed(1)}px ${c}`,
            color: light ? '#16141C' : '#F2F2F3',
          }
        : {
            background: hex,
            boxShadow: `inset 0 0 0 1px rgb(255 255 255 / 0.34)`,
            color: gradeInk(hex),
          };
  const body = (
    <span data-mark className="relative grid place-items-center rounded-full" style={{ width: d, height: d, ...style, boxShadow: [style.boxShadow, ring && `0 0 0 ${detail ? 3 : 1.5}px ${ring}`].filter(Boolean).join(', ') || undefined }}>
      {detail && <span className="text-[10px] leading-none font-semibold tabular-nums">{gradeOf(climb)}</span>}
      {log === 'flashed' && detail && (
        <span
          className="absolute grid place-items-center rounded-full bg-[#F2F2F3] text-[#121214]"
          style={{
            width: d * 0.5,
            height: d * 0.5,
            right: -d * 0.16,
            top: -d * 0.16,
          }}
        >
          <RemixIcon name="flash" className="size-[72%]" />
        </span>
      )}
      {log === 'sent' && detail && (
        <span
          className="absolute grid place-items-center rounded-full bg-[#F2F2F3] text-[#121214]"
          style={{
            width: d * 0.5,
            height: d * 0.5,
            right: -d * 0.16,
            top: -d * 0.16,
          }}
        >
          <RemixIcon name="check" className="size-[78%]" />
        </span>
      )}
    </span>
  );
  return (
    <div
      data-chip-wall={detail ? wallId : undefined}
      data-climb-id={climb.id}
      data-state={log ?? 'untouched'}
      className={`absolute grid place-items-center rounded-full ${detail ? 'pointer-events-auto cursor-pointer' : ''}`}
      style={{
        left: x - hit,
        top: y - hit,
        width: hit * 2,
        height: hit * 2,
        zIndex: solid ? 2 : 1,
        opacity: hot ? 0 : fade,
        transition: 'opacity 200ms',
      }}
    >
      {pulse > 0 ? (
        <motion.span key={pulse} className="grid place-items-center" initial={{ scale: 1.8 }} animate={{ scale: 1 }} transition={SPRING}>
          {body}
        </motion.span>
      ) : (
        body
      )}
    </div>
  );
});

// ----- wall names -----

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const LABEL_H = 20;
const labelWidth = (name: string) => Math.max(44, name.length * 7.2 + 8);
/** The spot near `box` (above, below, beside) that covers the least of what is already there. Copied from lab/world. */
function placeLabel(box: Box, w: number, taken: Box[], size: [number, number]): Pt {
  const [x0, y0, x1, y1] = box;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const h = LABEL_H;
  const spots: Pt[] = [
    [cx, y0 - 12],
    [cx, y1 + 12],
    [x0 + w / 2, y0 - 12],
    [x1 - w / 2, y0 - 12],
    [x1 + w / 2 + 6, cy],
    [x0 - w / 2 - 6, cy],
    [x0 + w / 2, y1 + 12],
    [x1 - w / 2, y1 + 12],
  ];
  let best = spots[0]!;
  let least = Infinity;
  spots.forEach(([px, py], i) => {
    const x = Math.min(size[0] - w / 2 - 4, Math.max(w / 2 + 4, px));
    const y = Math.min(size[1] - h / 2 - 4, Math.max(h / 2 + 4, py));
    const r: Box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    const cost = taken.reduce((n, t) => n + overlap(r, t), 0) + i * 12 + (Math.abs(x - px) + Math.abs(y - py)) * 20;
    if (cost < least) [best, least] = [[x, y], cost];
  });
  return best;
}

// ----- the layer over the walls -----

type OverlayProps = {
  r2: R2 | null;
  r3: { layer: Layer; selected: string | null; v4?: PaletteId; v5?: ZoneLook; v6?: Edge6; focus?: string | null; zoneHold?: (wallId: string, pass?: boolean) => ZoneHoldHandlers; accent?: boolean } | null;
  scene: WorldScene;
  take: Take;
  mode: Mode;
  logs: Logs;
  extra: Record<string, number>;
  pulse: { id: string; seq: number } | null;
  hot: string | null;
  moving: boolean;
  inks: Inks;
  light: boolean;
};

const FLOOR_BOX = (() => {
  const f = floorOf(PAYLOAD);
  return [f.x0, f.y0, f.x1, f.y1] as [number, number, number, number];
})();

function Overlay({ scene, take, mode: mode0, logs, extra, pulse, hot, moving, inks, light, r2: r2q, r3 }: OverlayProps) {
  // Round 3 reuses round 2's prints: infrared for Heat, indigo for Mine, nothing at all with no layer.
  const r2 = r3 ? (r3.layer === 'heat' ? R2_IR : r3.layer === 'mine' ? R2_MINE : null) : r2q;
  const mode: Mode = r3?.layer === 'mine' ? 'mine' : r3 ? 'week' : mode0;
  const { view, size, minK, walls, turning } = scene;
  const zoom = minK > 0 ? view.k / minK : 1;
  const d0 = Math.min(24, Math.max(5.5, view.k * MARK_PER_K));
  // Round 3: at the gym view the marks shrink to quiet specks, so a wall reads as a wall and not a string of beads.
  // Round 4: squircles a size up at the wall (19–26 tall), small and solid at the gym view.
  const dk = view.k * 9.2;
  // Round 5: no climbs at the gym view; close in, each zone's climbs in one row on its face, or its count.
  const zoned = useMemo<Zoned | null>(() => (r3?.v5 ? layoutZones(walls, scene.faces, scene.angle, view, size, r3.focus) : null), [r3?.v5, r3?.focus, walls, scene.faces, scene.angle, view, size]);
  const d = zoned ? zoned.d : r3?.v4 ? (dk >= 19 ? Math.min(26, dk) : Math.max(4, Math.min(12, dk * 0.62))) : r3 && d0 < 19 ? Math.max(3.5, d0 * 0.62) : d0;
  const detail = r3?.v5 ? d > 0 : d >= 19;
  // Piece names only once the camera has come in; at the whole-gym view (phone or desktop) one name per structure.
  const pieces = d >= 15;
  // Round 5: no climbs at the gym view; close in, each zone's climbs in one row on its face, or its count.


  // ----- what gets printed -----
  const r2heat = useMemo(() => (r2 ? stretchHeat(mode, logs, extra) : null), [r2, mode, logs, extra]);
  const prints = useMemo<Print[]>(() => {
    if (r2 && r2heat) {
      const ink = heatInk(r2.heat, light);
      const out: Print[] = [radiatePrint(r2, r2heat, light, 5.6)];
      if (r2.ind === 'edge' && !detail) out.push(edgePrint(r2heat, ink));
      if (!detail) return out;
      // Close in: a small halo of heat-ink dots round each busy climb's mark, smaller than the mark's own reach.
      const markD = Math.min(24, Math.max(5.5, view.k * MARK_PER_K));
      const halo: FacePrint = {
        kind: 'face',
        screenOf: (wall, toPx) => {
          const pins = (BY_WALL.get(wall.id) ?? []).flatMap((c, i) => {
            const p = wall.iso.pins[i];
            const w = r2heat.get(c.id) ?? 0;
            return p && graded(c) && w > 0.15 ? [{ at: toPx(p), w }] : [];
          });
          if (pins.length === 0) return null;
          return {
            ink,
            angle: 45,
            shape: 'dot',
            pitch: 3.8,
            level: (x, y) => {
              let best = 0;
              for (const p of pins) {
                // From the mark's edge outward: a ring of dots a quarter to most of a mark wide.
                const m = markD / 2;
                const r = m + markD * (0.2 + 0.55 * p.w);
                const dd = Math.hypot(p.at[0] - x, p.at[1] - y);
                if (dd < r) best = Math.max(best, (0.2 + 0.6 * p.w) * Math.min(1, 0.3 + (r - dd) / (r - m)));
              }
              return { v: best };
            },
          };
        },
      };
      return [...out, halo];
    }
    if (take === 'territory' || r3?.layer === 'territory') {
      const screen = (wall: GymWall): FaceScreen | null => {
        const held = HELD.get(wall.id);
        if (!held) return null;
        const i = HOLDERS.indexOf(held.holder);
        // Your crew: round dots at 45° in your ink. Dani's: a line screen at 15°. Moss's: squares at 75°, coarser.
        const looks: Omit<FaceScreen, 'level'>[] = [
          { ink: inks.yours, angle: 45, shape: 'dot', pitch: 4.6 },
          { ink: inks.paper, angle: 15, shape: 'line', pitch: 4.4 },
          { ink: inks.paper, angle: 75, shape: 'square', pitch: 6.2 },
        ];
        return {
          ...looks[i]!,
          level: () => ({ v: 0.12 + 0.36 * held.share }),
        };
      };
      return [{ kind: 'face', screenOf: (wall) => screen(wall) }];
    }
    if (r3) return [];
    if (take === 'face') {
      // The wall faces are screened in the colours of the climbs on them; the busier the stretch, the heavier the dots.
      const sx = 9 * view.k;
      return [
        {
          kind: 'face',
          screenOf: (wall, toPx) => {
            const pins = (BY_WALL.get(wall.id) ?? []).flatMap((c, i) => {
              const p = wall.iso.pins[i];
              return p && graded(c)
                ? [
                    {
                      at: toPx(p),
                      w: (((WEEK.get(c.id) ?? 0) + (extra[c.id] ?? 0)) / WEEK_MAX) ** 1.6,
                      ink: holdInk(c.holdColor, light),
                    },
                  ]
                : [];
            });
            return {
              ink: 'hold',
              angle: 45,
              shape: 'dot',
              pitch: Math.max(3.6, Math.min(7, 2.6 * view.k)),
              level: (x, y) => {
                let h = 0;
                let best = 0;
                let ink: string | undefined;
                for (const p of pins) {
                  const e = p.w * Math.exp(-((p.at[0] - x) ** 2) / (2 * sx * sx) - (p.at[1] - y) ** 2 / (2 * (sx * 2.5) ** 2));
                  h += e;
                  if (e > best) [best, ink] = [e, p.ink];
                }
                const v = 1 - Math.exp(-1.1 * h);
                // A quiet stretch keeps a faint grey screen, so the wall still reads as a wall.
                return v < 0.16 ? { v: 0.1, ink: inks.dim } : { v, ink };
              },
            };
          },
        },
      ];
    }
    const f = fieldFor(take === 'floor' || take === 'poster' ? 'week' : mode, logs, extra, light);
    // Close in, the heat of each climb comes apart into its own puddle at the foot of the wall.
    const base = take === 'poster' ? 13 : f.sigma;
    const sigma = take === 'wall' || detail ? Math.max(2.6, base / Math.max(1, zoom / 1.6)) : base;
    const ink = f.hold ? 'hold' : mode === 'mine' && take !== 'floor' && take !== 'poster' ? inks.yours : inks.paper;
    const floor: Print[] = [
      {
        kind: 'floor',
        points: f.points,
        sigma,
        gain: take === 'poster' ? 1.4 : f.gain,
        ink,
        pitch: take === 'poster' ? 6.5 : 5.6,
        angle: take === 'poster' ? 15 : 45,
        shape: 'dot',
        floorTone: take === 'poster' ? 0 : 0.05,
        toneInk: inks.dim,
        box: FLOOR_BOX,
      },
    ];
    if (!detail) return floor;
    // Close in, each climb gets its own heat: a halftone halo printed on the wall round its mark, in its hold colour,
    // as wide as the climb is busy.
    const markD = Math.min(24, Math.max(5.5, view.k * MARK_PER_K));
    const heatMode: Mode = take === 'floor' || take === 'poster' ? 'week' : mode;
    const halo: FacePrint = {
      kind: 'face',
      screenOf: (wall, toPx) => {
        const pins = (BY_WALL.get(wall.id) ?? []).flatMap((c, i) => {
          const p = wall.iso.pins[i];
          const w = climbWeight(heatMode, c.id, logs, extra);
          return p && graded(c) && w > 0.02
            ? [
                {
                  at: toPx(p),
                  w,
                  ink: heatMode === 'mine' ? inks.yours : holdInk(c.holdColor, light),
                },
              ]
            : [];
        });
        if (pins.length === 0) return null;
        return {
          ink: 'hold',
          angle: 45,
          shape: 'dot',
          pitch: 4.4,
          level: (x, y) => {
            let best = 0;
            let ink: string | undefined;
            for (const p of pins) {
              const r = markD * (0.6 + 2.4 * p.w);
              const dd = Math.hypot(p.at[0] - x, p.at[1] - y);
              if (dd > r) continue;
              const v = (1 - dd / r) ** 1.3;
              if (v > best) [best, ink] = [v, p.ink];
            }
            return { v: best, ink };
          },
        };
      },
    };
    return [...floor, halo];
  }, [take, mode, logs, extra, view.k, light, inks, detail, zoom, r2, r2heat, r3]);

  const showMarks = detail || r2q !== null || r3 !== null;
  const marks = useMemo<(Placed & { run?: string; index?: number; s?: number })[]>(() => {
    if (zoned) return zoned.placed.map((m) => ({ climb: CLIMB.get(m.id)!, wallId: m.wallId, at: m.at, run: m.run, index: m.index, s: m.s }));
    const placed: Placed[] = showMarks
        ? walls.flatMap((w) =>
            (BY_WALL.get(w.id) ?? []).flatMap((climb, i) => {
              const pin = w.iso.pins[i];
              if (r3?.v4) {
                const sp = evenSpots(WALL.get(w.id) ?? w, scene.angle, project({ angle: scene.angle })).spots.get(climb.id);
                return sp ? [{ climb, wallId: w.id, at: toScreen(view, project({ angle: scene.angle })(sp[0], sp[1], sp[2])) }] : [];
              }
              return pin && graded(climb) ? [{ climb, wallId: w.id, at: toScreen(view, pin) }] : [];
            }),
          )
        : [];
    // Round 4: the even layout is measured before zoom; this last pass nudges apart any two squircles that still touch
    // on screen (a corner where the wall turns toward the camera, two wall pieces meeting), so none overlap.
    return r3?.v4 ? relax(placed, Math.round(d * 1.55) + 6, d + 4, size) : placed;
  }, [walls, view, showMarks, r3?.v4, scene.angle, d, size, zoned]);
  const radii = useMemo(() => (detail ? hitRadii(marks.map((m) => m.at)).map((r) => Math.max(r, d / 2)) : null), [marks, detail, d]);

  const labels = useMemo(() => {
    const box = (b: Box): Box => [...toScreen(view, [b[0], b[1]]), ...toScreen(view, [b[2], b[3]])] as Box;
    const onScreen = (b: Box) => b[2] > 20 && b[0] < size[0] - 20 && b[3] > 100 && b[1] < size[1] - 110;
    const half = Math.max(4, d / 2);
    // Squircles (rounds 4 and 5) are 1.55 times as wide as they are tall, plus their badges.
    const hx = r3?.v4 ? d * 0.78 + 4 : half;
    const taken: Box[] = [...marks.map((m): Box => [m.at[0] - hx, m.at[1] - half - 3, m.at[0] + hx, m.at[1] + half + 3]), ...walls.map((w) => box(w.iso.bbox as Box))];
    const named: Box[] = [];
    const groups = new Map<string, GymWall[]>();
    for (const w of walls) {
      const key = pieces ? w.id : STRUCTURE.get(w.id)!;
      groups.set(key, [...(groups.get(key) ?? []), w]);
    }
    return [...groups].flatMap(([key, list]) => {
      const boxes = list.map((w) => box(w.iso.bbox as Box));
      const around: Box = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
      if (!onScreen(around)) return [];
      // Round 5: close in, each zone's name carries how many climbs it has (some may be on a face out of sight).
      const name = pieces ? (r3?.v5 ? `${list[0]!.name} · ${COUNT.get(list[0]!.id) ?? 0}` : list[0]!.name) : key;
      const lw = labelWidth(name);
      const at = placeLabel(around, lw, [...taken, [0, 0, size[0], 88], [0, size[1] - 96, size[0], size[1]]], size);
      const mine: Box = [at[0] - lw / 2, at[1] - LABEL_H / 2, at[0] + lw / 2, at[1] + LABEL_H / 2];
      // Round 5: a name with no clear spot is left out rather than drawn over a climb or another name.
      if (r3?.v5 && [...named, ...taken.slice(0, marks.length)].some((b) => b[0] < mine[2] && mine[0] < b[2] && b[1] < mine[3] && mine[1] < b[3])) return [];
      named.push(mine);
      taken.push(mine);
      return [{ key, wallId: pieces ? key : null, name, at }];
    });
  }, [pieces, walls, view, size, marks, d, r3?.v5, r3?.v4]);

  if (turning) return null;
  const halo = `0 0 3px ${inks.halo}, 0 0 3px ${inks.halo}, 0 1px 6px ${inks.halo}`;
  return (
    <div data-world-overlay data-zoom={detail ? 'wall' : 'gym'} data-k={view.k.toFixed(2)} className="absolute inset-0">
      <Halftone scene={scene} prints={prints} />
      {r3?.v5 && zoned && <Zones5 scene={scene} look={r3.v5} close={detail} zoned={zoned} edge={r3.v6} hold={r3.zoneHold} />}
      <div data-marks>
        {marks.map((m, i) =>
          r3?.v4 ? (
            <Squircle4
              key={m.climb.id}
              climb={m.climb}
              wallId={m.wallId}
              x={m.at[0]}
              y={m.at[1]}
              d={d}
              hit={radii ? radii[i]! : d / 2}
              log={logs[m.climb.id]}
              pulse={pulse?.id === m.climb.id ? pulse.seq : 0}
              hot={hot === m.climb.id}
              pal={r3.v4}
              selected={r3.selected === m.climb.id}
              ring={r3.accent ? tintOf(m.wallId, 'medium').edge : undefined}
              fade={markEmphasis4(r3, m.climb.id, m.wallId, logs, detail)}
              run={m.run}
              index={m.index}
              s={m.s}
            />
          ) : (
          <Mark
            key={m.climb.id}
            climb={m.climb}
            wallId={m.wallId}
            x={m.at[0]}
            y={m.at[1]}
            d={d}
            hit={radii ? radii[i]! : d / 2}
            log={logs[m.climb.id]}
            pulse={pulse?.id === m.climb.id ? pulse.seq : 0}
            hot={hot === m.climb.id}
            light={light}
            pal={r3 ? 'calm' : r2?.pal}
            {...(r3 ? markEmphasis(r3, m.climb.id, m.wallId, logs, detail) : {})}
          />
          ),
        )}
      </div>
      {r3?.layer === 'crew' && <CrewMarks marks={marks} d={d} moving={moving} />}
      {r2 && !detail && r2.ind !== 'none' && r2.ind !== 'edge' && <Indicators scene={scene} kind={r2.ind} extra={extra} inks={inks} ink={heatInk(r2.heat, light)} moving={moving} />}
      <motion.div animate={{ opacity: moving ? 0 : 1 }} transition={{ duration: moving ? 0.1 : 0.25 }}>
        {labels.map((l) => (
          <div
            key={l.key}
            data-label={l.key}
            data-wall-label={l.wallId ?? undefined}
            data-structure={l.wallId ? undefined : l.name}
            data-zone-hold={r3?.accent && l.wallId ? l.wallId : undefined}
            {...(r3?.accent && r3.zoneHold && l.wallId ? r3.zoneHold(l.wallId, true) : {})}
            className="pointer-events-auto absolute flex min-h-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center px-1.5 text-[12px] leading-none font-semibold whitespace-nowrap"
            style={{
              left: l.at[0],
              top: l.at[1],
              color: inks.label,
              textShadow: halo,
              zIndex: 5,
            }}
          >
            {l.name}
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ----- the screen -----

const tapTarget = (el: Element | null): string | null => {
  if (!el) return null;
  if (el.closest('[data-hud]')) return 'hud';
  const chip = el.closest('[data-chip-wall]');
  if (chip) return `climb:${chip.getAttribute('data-climb-id')}`;
  const label = el.closest('[data-label]');
  if (label) return label.hasAttribute('data-wall-label') ? `wall:${label.getAttribute('data-wall-label')}` : `structure:${label.getAttribute('data-structure')}`;
  const wall = el.closest('[data-wall-id]')?.getAttribute('data-wall-id') ?? el.closest('[data-zone-of]')?.getAttribute('data-zone-of');
  return wall ? `wall:${wall}` : null;
};

/** The wall the "wall" take opens on: Comp Wall 21, fifteen climbs. */
const CLOSE_WALL = 'sst-w4509';

export function HalftoneMapScreen() {
  const q = useMemo(readQuery, []);
  const { take, light } = q;
  const inks = take === 'poster' ? POSTER : light ? LIGHT : DARK;
  const paint = take === 'poster' ? WALLS_POSTER : light ? WALLS_LIGHT : WALLS_DARK;
  const r2 = take === 'r2' ? q.r2 : null;
  const r3on = take === 'r3';
  const r7on = take === 'r7' || take === 'r8' || take === 'r9';
  const r6on = take === 'r6' || r7on;
  const edge6 = r7on ? ('medium' as const) : q.r6;
  const r5on = take === 'r5' || r6on;
  const zonesLook = r6on ? ('b' as const) : q.r5.zones;
  const r4on = take === 'r4' || r5on;
  const rx = r3on || r4on;
  // Round 5 is the map only: dock A and the rich palette as round 4 left them, nothing selected, no sheet.
  const st = r5on
    ? { ...q.r4, pal: 'rich' as const, dock: 'a' as const, layer: q.r5.s === 'heat' ? ('heat' as const) : ('none' as const), panel: 'none' as const, wall: false, select: false, sheet: false, details: false }
    : r4on
      ? q.r4
      : q.r3;
  const [layer, setLayer] = useState<Layer>(st.layer);
  const [panel, setPanel] = useState<Panel>(st.panel);
  const [selected, setSelected] = useState<string | null>(rx && st.select ? SELECT_ID : null);
  const [details, setDetails] = useState<string | null>(rx && st.details ? SELECT_ID : null);

  useEffect(() => {
    const root = document.documentElement;
    const was = root.dataset.theme;
    root.dataset.theme = light ? 'light' : 'dark';
    return () => {
      if (was) root.dataset.theme = was;
    };
  }, [light]);

  const [mode, setMode] = useState<Mode>(q.mode);
  const [logs, setLogs] = useState<Logs>(rx && st.details ? { ...START_LOGS, [SELECT_ID]: 'sent' } : START_LOGS);
  const [extra, setExtra] = useState<Record<string, number>>({});
  const [sheet, setSheet] = useState(take === 'you');
  const [moving, setMoving] = useState(false);
  const [calm, setCalm] = useState(true);
  const [away, setAway] = useState(false);
  const calmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onMoving = useCallback((m: boolean, isAway: boolean) => {
    setMoving(m);
    clearTimeout(calmTimer.current);
    if (m) return setCalm(false);
    setAway(isAway);
    calmTimer.current = setTimeout(() => setCalm(true), 300);
  }, []);
  useEffect(() => () => clearTimeout(calmTimer.current), []);
  const stir = () => {
    clearTimeout(calmTimer.current);
    setCalm(false);
  };
  const [pulse, setPulse] = useState<{ id: string; seq: number } | null>(null);
  const [zoneHold, setZoneHold] = useState<ZoneHold | null>(null);
  const zoneHoldOn = useZoneHold((wallId, el) => setZoneHold({ wallId, from: rectOf(el) }));
  const api = useRef<WorldApi>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const logsRef = useRef(logs);
  logsRef.current = logs;

  const screen = (): [number, number] => {
    const r = layerRef.current?.getBoundingClientRect();
    return [r?.width ?? window.innerWidth, r?.height ?? window.innerHeight];
  };
  const goWalls = useCallback((list: GymWall[], atLeast?: number) => {
    const [w, h] = screen();
    stir();
    api.current?.toWalls(list, [14, 92, w - 14, h - 124], atLeast ?? (list.length === 1 ? GRADES_AT : 0));
  }, []);
  // Round 5: a zone opens close enough for all its climbs to sit in one row; a structure opens whole (zones and counts).
  const [focus, setFocus] = useState<string | null>(null);
  const goZone = useCallback(
    (wall: GymWall) => {
      setFocus(wall.id);
      goWalls([wall], r5on ? Math.max(GRADES_AT, zoomFor(wall) ?? GRADES_AT) : undefined);
    },
    [goWalls, r5on],
  );

  // The lab's overlap check frames each wall in turn (round 4 only; nothing else reads this).
  useEffect(() => {
    if (!r4on) return;
    (window as unknown as { __htmWall?: (id: string) => void }).__htmWall = (id) => {
      const w = WALL.get(id);
      if (w) goZone(w);
    };
    (window as unknown as { __htmZoom?: (id: string) => number | null }).__htmZoom = (id) => zoomFor(WALL.get(id)!);
    (window as unknown as { __htmStructure?: (name: string, k?: number) => void }).__htmStructure = (name, k) =>
      goWalls(PAYLOAD.walls.filter((w) => STRUCTURE.get(w.id) === name), k ?? 0);
  }, [r4on, goWalls, goZone]);

  // Round 5 stills: s=wall opens Geo 21; s=middle the whole of Geo; s=struct&name=Pearl&k=2 a structure at a zoom.
  useEffect(() => {
    if (!r5on || !['wall', 'middle', 'struct'].includes(q.r5.s)) return;
    const t = setTimeout(() => {
      const u = new URLSearchParams(window.location.search);
      if (q.r5.s === 'wall') return goZone(WALL.get(u.get('id') ?? R3_WALL)!);
      const name = q.r5.s === 'middle' ? STRUCTURE.get(R3_WALL)! : (u.get('name') ?? 'Pearl');
      goWalls(PAYLOAD.walls.filter((w) => STRUCTURE.get(w.id) === name), Number(u.get('k') ?? 0));
    }, 120);
    return () => clearTimeout(t);
  }, [r5on, goWalls, goZone]);

  // The wall take opens on one wall, close enough to log on.
  const opened = useRef(false);
  useEffect(() => {
    if (!(take === 'wall' || (take === 'r2' && q.wall) || (rx && st.wall)) || opened.current) return;
    const t = setTimeout(() => {
      opened.current = true;
      const wall = WALL.get(rx ? R3_WALL : CLOSE_WALL);
      if (wall) goWalls([wall]);
    }, 120);
    return () => clearTimeout(t);
  }, [take, goWalls]);

  const onPick = useCallback((action: PetalAction, climb: MapLogClimb) => {
    const was = logsRef.current[climb.id];
    const next: Mine = action === 'flash' ? 'flashed' : action === 'send' ? (was === 'flashed' ? 'flashed' : 'sent') : was === 'sent' || was === 'flashed' ? was : 'tried';
    setLogs((l) => ({ ...l, [climb.id]: next }));
    setExtra((e) => ({ ...e, [climb.id]: (e[climb.id] ?? 0) + 6 }));
    buzz();
    setPulse((p) => ({ id: climb.id, seq: (p?.seq ?? 0) + 1 }));
    if (take === 'r3' || take === 'r4' || take === 'r5' || take === 'r6' || take === 'r7' || take === 'r8' || take === 'r9') {
      // After a quick log the optional details rise, Kaya-style: rating, grade, comment, beta video. Done skips them.
      setSelected(null);
      setTimeout(() => setDetails(climb.id), 650);
    }
  }, [take]);

  const holdMenu = useHoldMenu({
    layerRef,
    side: 1,
    climbOf: (id, wallId) => {
      const c = CLIMB.get(id);
      return c
        ? {
            id,
            wallId,
            wallName: WALL.get(wallId)?.name ?? '',
            grade: gradeOf(c),
            hold: c.holdColor,
            hold2: c.holdColor2,
          }
        : null;
    },
    canFlash: (id) => logsRef.current[id] === undefined,
    canLog: true,
    onPick,
    onBlocked: () => {},
  });

  const holdOpts = useMemo(
    () => ({
      target: (el: Element | null) => el?.closest('[data-chip-wall]') ?? null,
      onOpen: (el: Element, at: Pt) => holdMenu.hold.onOpen(el.getAttribute('data-climb-id')!, el.getAttribute('data-chip-wall')!, el.querySelector('[data-mark]')!.getBoundingClientRect(), at),
      onMove: (at: Pt) => holdMenu.hold.onMove(at),
      onEnd: (at: Pt | null) => holdMenu.hold.onEnd(at),
    }),
    [holdMenu.hold],
  );

  const onTap = useCallback(
    (id: string | null) => {
      if (id === 'hud') return;
      if (take === 'r3' || take === 'r4' || take === 'r5' || take === 'r6' || take === 'r7' || take === 'r8' || take === 'r9') {
        setPanel('none');
        if (id?.startsWith('climb:')) {
          pressFeedback('tick');
          return setSelected(id.slice(6));
        }
        setSelected(null);
      }
      if (id?.startsWith('climb:')) return pressFeedback('tick');
      if (id?.startsWith('wall:')) {
        const wall = WALL.get(id.slice(5));
        if (wall) {
          pressFeedback('tick');
          goZone(wall);
        }
      } else if (id?.startsWith('structure:')) {
        pressFeedback('tick');
        setFocus(null);
        goWalls(PAYLOAD.walls.filter((w) => STRUCTURE.get(w.id) === id.slice(10)));
      }
    },
    [goWalls, goZone, take],
  );

  return (
    <div
      data-halftone-map={take}
      data-moving={moving || undefined}
      className="vekt-petals htm fixed inset-0 overflow-hidden"
      style={{ background: inks.floorBg, color: inks.label }}
      onFocusCapture={(e) => e.target instanceof SVGElement && e.target.blur()}
    >
      <div className={`absolute inset-0 ${take === 'poster' ? 'htm-poster' : light ? 'htm-light' : 'htm-dark'}`}>
        <HtMap payload={PAYLOAD} places={[]} holdOpts={holdOpts} tapTarget={tapTarget} onTap={onTap} onMoving={onMoving} api={api} paint={paint} fill bare={take === 'r2' || rx} crop={rx ? 1.18 : 1} paintOf={r6on && edge6 === 'top' ? topTint : r5on && zonesLook === 'c' ? zoneTone : undefined}>
          {(scene) => <Overlay scene={scene} take={take} mode={mode} logs={logs} extra={extra} pulse={pulse} hot={holdMenu.hotClimbId} moving={!calm} inks={inks} light={light} r2={r2} r3={rx ? { layer, selected, v4: r5on ? 'rich' : r4on ? q.r4.pal : undefined, v5: r5on ? zonesLook : undefined, v6: r6on ? edge6 : undefined, focus, zoneHold: r7on ? zoneHoldOn : undefined, accent: take === 'r8' || take === 'r9' } : null} />}
        </HtMap>
      </div>
      {r7on ? (
        <R7Hud
          st={q.r7}
          calm={calm}
          away={away}
          layer={layer}
          setLayer={setLayer}
          panel={panel}
          setPanel={setPanel}
          onHome={() => {
            stir();
            setFocus(null);
            setSelected(null);
            api.current?.home();
          }}
          selected={selected}
          setSelected={setSelected}
          logs={logs}
          extra={extra}
          onLog={(id) => {
            setLogs((l) => ({ ...l, [id]: l[id] === 'flashed' ? 'flashed' : 'sent' }));
            buzz();
            setPulse((p) => ({ id, seq: (p?.seq ?? 0) + 1 }));
          }}
          zoneHold={zoneHold}
          setZoneHold={setZoneHold}
          onZone={(id) => goZone(WALL.get(id)!)}
        />
      ) : r4on ? (
        <R4Hud
          st={r5on ? (st as typeof q.r4) : q.r4}
          calm={calm}
          away={away}
          layer={layer}
          setLayer={setLayer}
          panel={panel}
          setPanel={setPanel}
          onHome={() => {
            stir();
            setFocus(null);
            setSelected(null);
            api.current?.home();
          }}
          selected={selected}
          details={details}
          setDetails={setDetails}
          logs={logs}
          extra={extra}
        />
      ) : r3on ? (
        <R3Hud
          st={q.r3}
          calm={calm}
          away={away}
          layer={layer}
          setLayer={setLayer}
          panel={panel}
          setPanel={setPanel}
          onHome={() => {
            stir();
            setSelected(null);
            api.current?.home();
          }}
          selected={selected}
          details={details}
          setDetails={setDetails}
          logs={logs}
          extra={extra}
        />
      ) : (
      <Hud
        take={take}
        calm={calm && !sheet}
        away={away}
        mode={mode}
        setMode={setMode}
        inks={inks}
        openModes={q.open === 'modes'}
        onHome={() => {
          stir();
          api.current?.home();
        }}
        onYou={() => setSheet(true)}
      />
      )}
      <AnimatePresence>{sheet && <YouSheet key="you" light={light} onClose={() => setSheet(false)} />}</AnimatePresence>
      <div ref={layerRef} data-hold-layer className="pointer-events-none absolute inset-0 z-40">
        <PetalMenu menu={holdMenu.menu} hover={holdMenu.hover} />
      </div>
    </div>
  );
}

// ----- the HUD: the gym's name, the heat question, You -----

const MODE_ICON: Record<Mode, ReactNode> = {
  week: <RemixIcon name="crew" className="size-[22px]" />,
  now: <RemixIcon name="flash" className="size-[22px]" />,
  mine: <RemixIcon name="you" className="size-[22px]" />,
};
const MODE_ITEMS: [PlaceItem, PlaceItem, PlaceItem] = [
  { id: 'week', name: MODE_NAME.week, icon: MODE_ICON.week },
  { id: 'now', name: MODE_NAME.now, icon: MODE_ICON.now },
  { id: 'mine', name: MODE_NAME.mine, icon: MODE_ICON.mine },
];

function Hud({
  take,
  calm,
  away,
  mode,
  setMode,
  inks,
  openModes,
  onHome,
  onYou,
}: {
  take: Take;
  calm: boolean;
  away: boolean;
  mode: Mode;
  setMode: (m: Mode) => void;
  inks: Inks;
  openModes: boolean;
  onHome: () => void;
  onYou: () => void;
}) {
  const territory = take === 'territory';
  const showModes = !territory && take !== 'floor' && take !== 'poster' && take !== 'face';
  const halo = `0 0 3px ${inks.halo}, 0 0 6px ${inks.halo}`;
  return (
    <div data-hud className="pointer-events-none absolute inset-0 z-30">
      <AnimatePresence>
        {calm && (
          <motion.div
            key="name"
            data-hud-name
            className="absolute top-[max(18px,env(safe-area-inset-top))] left-5 leading-none"
            style={{ textShadow: halo }}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.12 } }}
            transition={UNFOLD}
          >
            <div className="text-[22px] font-extralight tracking-[-0.02em]">Silver Street</div>
            {territory && <TerritoryKey inks={inks} />}
          </motion.div>
        )}
        {calm && (
          <motion.div
            key="bottom"
            className="absolute inset-x-0 bottom-[max(22px,env(safe-area-inset-bottom))] flex items-end justify-between px-5"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18, transition: { duration: 0.12 } }}
            transition={UNFOLD}
          >
            {away ? (
              <button
                type="button"
                data-control="back"
                aria-label="Whole gym"
                onClick={onHome}
                className="vekt-glass pointer-events-auto grid size-12 cursor-pointer place-items-center rounded-full text-fg"
              >
                <RemixIcon name="fit" className="size-[22px]" />
              </button>
            ) : (
              <span className="size-12" />
            )}
            {showModes ? <ModeControl mode={mode} setMode={setMode} inks={inks} startOpen={openModes} /> : <span />}
            <button
              type="button"
              data-control="you"
              aria-label="You"
              onClick={onYou}
              className="vekt-glass pointer-events-auto grid size-12 cursor-pointer place-items-center rounded-full text-[17px] font-semibold text-fg"
            >
              M
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * The one control for the heat: a glass button that names the question the map is answering. Tap steps to the next;
 * hold opens the same three-petal flick the log uses, with the three questions on it.
 */
function ModeControl({ mode, setMode, inks, startOpen }: { mode: Mode; setMode: (m: Mode) => void; inks: Inks; startOpen: boolean }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{
    menu: PlaceMenu | null;
    hover: number | null;
  }>({ menu: null, hover: null });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  const openAt = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const origin: Pt = [r.left + r.width / 2, r.top + r.height / 2];
    held.current = true;
    pressFeedback('tick');
    setMenu({
      menu: {
        origin,
        layout: petalLayout(origin, [window.innerWidth, window.innerHeight], 1),
      },
      hover: MODES.indexOf(mode),
    });
  };
  useEffect(() => {
    if (!startOpen) return;
    const t = setTimeout(openAt, 400);
    return () => clearTimeout(t);
  }, [startOpen]);
  const pick = (x: number, y: number) => {
    const m = menu.menu;
    if (!m) return null;
    return pickPetal(
      [x - m.origin[0], y - m.origin[1]],
      m.layout.petals.map((p) => p.centre),
      [true, true, true],
    );
  };
  return (
    <>
      <button
        ref={btn}
        type="button"
        data-control="mode"
        data-mode={mode}
        className="vekt-glass pointer-events-auto flex h-12 cursor-pointer items-center gap-2.5 rounded-full pr-5 pl-2 text-[15px] font-semibold text-fg select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = false;
          timer.current = setTimeout(openAt, 300);
        }}
        onPointerMove={(e) => {
          if (!held.current) return;
          const hover = pick(e.clientX, e.clientY);
          if (hover !== menu.hover) {
            if (hover !== null) pressFeedback('tick');
            setMenu((m) => ({ ...m, hover }));
          }
        }}
        onPointerUp={(e) => {
          clearTimeout(timer.current);
          if (held.current) {
            const p = pick(e.clientX, e.clientY);
            if (p !== null) setMode(MODES[p]!);
            setMenu({ menu: null, hover: null });
            held.current = false;
            return;
          }
          setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]!);
          pressFeedback('tick');
        }}
        onPointerCancel={() => {
          clearTimeout(timer.current);
          setMenu({ menu: null, hover: null });
        }}
      >
        <span
          className={`htm-swatch htm-swatch-${mode} size-8 rounded-full`}
          style={{
            ['--ink' as string]: mode === 'mine' ? inks.yours : inks.label,
          }}
        />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={mode} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={UNFOLD}>
            {MODE_NAME[mode]}
          </motion.span>
        </AnimatePresence>
      </button>
      <div className="pointer-events-none fixed inset-0 z-50">
        <PlacePetals menu={menu.menu} hover={menu.hover} items={MODE_ITEMS} />
      </div>
    </>
  );
}

/** Territory's key: the three screens with whose they are, as one quiet line. No pills. */
function TerritoryKey({ inks }: { inks: Inks }) {
  const counts = HOLDERS.map((h) => [...HELD.values()].filter((x) => x?.holder.id === h.id).length);
  return (
    <div data-territory-key className="mt-3 flex items-center gap-3.5 text-[13px] font-semibold text-fg">
      {HOLDERS.map((h, i) => (
        <span key={h.id} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className={`htm-key htm-key-${h.id} size-[18px] rounded-[5px]`} style={{ ['--ink' as string]: h.you ? inks.yours : inks.label }} />
          <span className="tabular-nums">{h.you ? 'Yours' : h.name.split("'")[0]}</span>
          <span className="font-normal text-fg-muted tabular-nums">{counts[i]}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Which stretches are busy, said quietly on the floor. `rank`: a small 1, 2, 3 in the heat ink at the three busiest wall
 * pieces. `tick`: the busiest piece only, a thin line down to its sends this week.
 */
function Indicators({ scene, kind, extra, inks, ink, moving }: { scene: WorldScene; kind: 'rank' | 'tick'; extra: Record<string, number>; inks: Inks; ink: string; moving: boolean }) {
  const { view, angle } = scene;
  const top = useMemo(() => hotStretches(extra).slice(0, kind === 'rank' ? 3 : 1), [extra, kind]);
  const at = project({ angle });
  const halo = `0 0 3px ${inks.halo}, 0 0 3px ${inks.halo}, 0 0 8px ${inks.halo}`;
  return (
    <motion.div data-indicators={kind} className="pointer-events-none absolute inset-0" animate={{ opacity: moving ? 0 : 1 }} transition={{ duration: moving ? 0.1 : 0.25 }}>
      {top.map((s, i) => {
        const [x0, y0] = toScreen(view, at(s.plan[0], s.plan[1], 0));
        // Step off the wall onto the floor in front of it (the screen side below the wall's run).
        const [ax, ay] = toScreen(view, at(s.run[0][0], s.run[0][1], 0));
        const [bx, by] = toScreen(view, at(s.run[1][0], s.run[1][1], 0));
        const len = Math.hypot(bx - ax, by - ay) || 1;
        let [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
        if (ny < 0) [nx, ny] = [-nx, -ny];
        const [x, y] = kind === 'rank' ? [x0 + nx * 26, y0 + ny * 26] : [x0 + nx * 10, y0 + ny * 10];
        const lx = Math.min(scene.size[0] - 80, Math.max(80, x));
        if (kind === 'rank')
          return (
            <span key={s.wallId} data-rank={i + 1} className="absolute -translate-x-1/2 -translate-y-1/2 text-[22px] leading-none font-semibold tabular-nums" style={{ left: x, top: y, color: ink, textShadow: halo, zIndex: 6 }}>
              {i + 1}
            </span>
          );
        return (
          <div key={s.wallId} data-tick className="absolute" style={{ left: x, top: y, zIndex: 6 }}>
            <span className="absolute left-0 top-0 block w-px" style={{ height: 46, background: ink }} />
            <span className="absolute top-[46px] left-0 block size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: ink }} />
            <span className="absolute top-[54px] -translate-x-1/2 text-[13px] leading-tight font-semibold whitespace-nowrap" style={{ left: lx - x, color: inks.label, textShadow: halo }}>
              {s.sends} sends this week
            </span>
          </div>
        );
      })}
    </motion.div>
  );
}

/** Round 3: how much of each mark shows under the current layer, and the ring on the picked climb and on projects. */
function markEmphasis(r3: { layer: Layer; selected: string | null }, id: string, wallId: string, logs: Logs, detail: boolean): { fade: number; ring?: string } {
  if (r3.selected === id) return { fade: 1, ring: '#F2F2F3' };
  const on = layerPicks(r3.layer, id, wallId, logs);
  if (on === null) return { fade: detail ? (r3.selected ? 0.45 : 1) : r3.layer === 'none' ? 0.55 : 0.32 };
  return { fade: on ? 1 : detail ? 0.28 : 0.1, ring: on && r3.layer === 'projects' ? '#8D6BFF' : undefined };
}

/** Round 3, Crew tonight: a friend's initials at the climb they sent, fading as the evening goes on. */
function CrewMarks({ marks, d, moving }: { marks: Placed[]; d: number; moving: boolean }) {
  const at = new Map(marks.map((m) => [m.climb.id, m.at]));
  const wallOf = new Map(marks.map((m) => [m.climb.id, m.wallId]));
  // One face per friend per wall (their newest send there): a group sessioning a corner shows as one face, not a pile.
  const seen = new Set<string>();
  const shown = CREW.filter((s) => {
    const k = `${s.initials}:${wallOf.get(s.climbId)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return (
    <motion.div data-crew-marks className="pointer-events-none absolute inset-0" animate={{ opacity: moving ? 0 : 1 }}>
      {shown.map((s) => {
        const p = at.get(s.climbId);
        if (!p) return null;
        return (
          <span
            key={s.climbId}
            data-crew-send={s.initials}
            className="absolute grid size-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ECEBF0] text-[9px] font-semibold text-[#121214] shadow-[0_0_0_2px_#121214]"
            style={{ left: p[0] + d * 0.5 + 6, top: p[1] - d * 0.5 - 8, opacity: Math.max(0.35, 1 - s.minutesAgo / 80), zIndex: 7 }}
          >
            {s.initials}
          </span>
        );
      })}
    </motion.div>
  );
}

/** Round 4: how much of a mark shows. Fully opaque at the wall unless a layer sends it back. */
function markEmphasis4(r3: { layer: Layer; selected: string | null }, id: string, wallId: string, logs: Logs, detail: boolean): number {
  if (r3.selected === id) return 1;
  const on = layerPicks(r3.layer, id, wallId, logs);
  if (on === null) return detail ? 1 : r3.layer === 'none' ? 0.9 : 0.4;
  return on ? 1 : detail ? 0.3 : 0.14;
}

/**
 * Round 4's climb mark: the live map's grade squircle (map/ClimbsLeft chips and design/GradeSquircle: a rounded
 * rectangle about 1.55 wide to 1 high, corners a third of the height, grade in 600 weight). At rest it is the palette's
 * colour; the selected one goes to fuller chroma, a crisp double ring (the FocusChip's) and a heavier grade. No glow.
 */
const Squircle4 = memo(function Squircle4({
  climb,
  wallId,
  x,
  y,
  d,
  hit,
  log,
  pulse,
  hot,
  pal,
  selected,
  ring,
  fade,
  run,
  index,
  s,
}: {
  climb: GymClimb;
  wallId: string;
  x: number;
  y: number;
  d: number;
  hit: number;
  log: Mine | undefined;
  pulse: number;
  hot: boolean;
  pal: PaletteId;
  selected: boolean;
  /** Round 8: the selected mark's ring in its wall's colour. */
  ring?: string;
  fade: number;
  run?: string;
  index?: number;
  s?: number;
}) {
  const detail = d >= 15;
  const h = selected && detail ? d * 1.14 : d;
  const w = Math.round(h * 1.55);
  const look = holdLook(pal, climb.holdColor, selected);
  const tried = log === 'tried';
  const badge = (icon: 'check' | 'flash') => (
    <span className="absolute grid place-items-center rounded-full bg-[#F2F2F3] text-[#121214] shadow-[0_0_0_1.5px_#121214]" style={{ width: h * 0.56, height: h * 0.56, right: -h * 0.2, top: -h * 0.22 }}>
      <RemixIcon name={icon} className="size-[74%]" />
    </span>
  );
  const body = (
    <span
      data-mark
      data-squircle
      className="relative grid place-items-center tabular-nums"
      style={{
        width: w,
        height: h,
        borderRadius: h * 0.34,
        background: tried ? '#1C1C21' : look.background,
        color: tried ? '#ECEBF0' : look.color,
        boxShadow: [
          tried ? `inset 0 0 0 ${Math.max(1.5, h * 0.11).toFixed(1)}px ${holdLook(pal === 'lit' ? 'rich' : pal, climb.holdColor, true).background}` : `inset 0 0 0 1px ${look.edge}`,
          pal === 'lit' && !tried ? 'inset 0 1px 0 rgb(255 255 255 / 0.55)' : null,
          selected ? `0 0 0 2px #121214, 0 0 0 4px ${ring ?? '#F2F2F3'}` : detail ? '0 1px 3px rgb(0 0 0 / 0.45)' : null,
        ]
          .filter(Boolean)
          .join(', '),
        fontSize: Math.max(10, h * 0.46),
        fontWeight: selected ? 700 : 600,
        transition: 'width 220ms, height 220ms',
      }}
    >
      {detail && gradeOf(climb)}
      {detail && log === 'sent' && badge('check')}
      {detail && log === 'flashed' && badge('flash')}
    </span>
  );
  return (
    <div
      data-chip-wall={detail ? wallId : undefined}
      data-climb-id={climb.id}
      data-state={log ?? 'untouched'}
      data-selected={selected || undefined}
      data-run={run}
      data-index={index}
      data-s={s?.toFixed(1)}
      className={`absolute grid place-items-center ${detail ? 'pointer-events-auto cursor-pointer' : ''}`}
      style={{ left: x - hit, top: y - hit, width: hit * 2, height: hit * 2, zIndex: selected ? 4 : log === 'sent' || log === 'flashed' ? 2 : 1, opacity: hot ? 0 : fade, transition: 'opacity 200ms' }}
    >
      {pulse > 0 ? (
        <motion.span key={pulse} className="grid place-items-center" initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={SPRING}>
          {body}
        </motion.span>
      ) : selected ? (
        <motion.span className="grid place-items-center" initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={SPRING}>
          {body}
        </motion.span>
      ) : (
        body
      )}
    </div>
  );
});

/** Push overlapping w×h boxes apart along the axis they overlap least on, a few rounds. Only on-screen marks move. */
function relax(list: Placed[], w: number, h: number, size: [number, number]): Placed[] {
  const pts = list.map((m) => [m.at[0], m.at[1]] as Pt);
  const live = pts.map(([x, y], i) => (x > -w && x < size[0] + w && y > -h && y < size[1] + h ? i : -1)).filter((i) => i >= 0);
  for (let round = 0; round < 160; round++) {
    let moved = false;
    for (let a = 0; a < live.length; a++) {
      const p = pts[live[a]!]!;
      for (let b = a + 1; b < live.length; b++) {
        const q = pts[live[b]!]!;
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const ox = w - Math.abs(dx);
        const oy = h - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox / w < oy / h) {
          const m = (ox / 2 + 0.6) * (dx >= 0 ? 1 : -1);
          p[0] -= m;
          q[0] += m;
        } else {
          const m = (oy / 2 + 0.6) * (dy >= 0 ? 1 : -1);
          p[1] -= m;
          q[1] += m;
        }
      }
    }
    if (!moved) break;
  }
  return list.map((m, i) => ({ ...m, at: pts[i]! }));
}
