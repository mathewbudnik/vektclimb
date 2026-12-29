import type { Bounty, CrewMapDTO, GymPayload, GymSlug, GymWall, LayerStateDTO, Pads, Territory } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { DITHER_LEVELS, INKS, bayerPattern, type Ink } from '../design/patterns';
import { Payoff, type PayoffRun } from '../log/Payoff';
import { endLog, playLog } from './logReaction';
import { SPRING_S, springEase } from '../design/spring';
import { ToolButton } from './ToolButton';
import { FloorLines } from './FloorLines';
import { FloorZones, type FloorFill, type ZoneInk } from './FloorZones';
import { FloorScreen } from './FloorScreen';
import { IsoWall } from './IsoWall';
import { wallPaint, type WallPaint } from './wallColours';
import { paintOrder } from './paintOrder';
import { dividerPaths, dividersOf, withDividers, type Divider } from './dividers';
import { Slab } from './Slab';
import type { WallLook } from './wallLook';
import { RESET_TOP, wallTops } from './wallTops';
import { SNAP, openingAngle, cameraOf, clampCamera, fitTo, hold, nearestFor, viewOf, zoomLevel, type Camera, type ZoomLevel } from './camera';
import { GRID, RESERVE_BOTTOM, SLAB, floorOf, labelBounds, project, viewsFor, worldAt, type FloorBox } from './geometry';
import { COLOR, PrintPatterns as PrintPatternsRaw, inkFor, type MapView, type Viewer } from './print';
import { wallParts } from '@vekt/geometry';
import { indexWalls, restoreOrder, writeTurn, type TurnIndex } from './turnDom';
import { IDLE_DRAW_MS, STAGE_REST, stageTransform, useCamera, type CameraHandle } from './useCamera';
import { GLIDE_EASE, cameraForSize, glideSeconds } from './camera';
import { pinSpot, placeWall, type PlacedWall } from './viewWalls';
import { GLIDE_MS, LiveOverlay } from './liveOverlay';
import { metricsFor, type PlacedLabel } from './labels';
import { StateGlyph } from './StateGlyph';
import { placeTags } from './tags';
import {
  climbsByWall,
  emphasisFor,
  graded,
  toScreen,
  mutedOpacity,
  wallReadout,
  type Box,
  type Pt,
  type View,
} from './model';
import { freeRect, sheetRect, useWide } from './WallSheet';
import { ClimbTile } from './ClimbTile';
import { holdGroups, placeTile, tileRoom, tileSize } from './tilePlacement';
import { MapKey } from './MapKey';
import { AreaMarkers, BADGE_ANCHOR_Y, markerSize, type PlacedBadge } from './AreaMarkers';
import { BountyMarkers, bountyBox, type BountyMarker } from './BountyMarkers';
import { ClimbsLeft, FocusChip, type LeftMark } from './ClimbsLeft';
import { pressFeedback } from '../design/haptics';
import { centroid, zoneShapes, type ZoneShape } from './zoneOutlines';
import { HybridFloor } from './HybridFloor';
import { leftClimbs, narrowLeft, pinsById } from './leftClimbs';
import { sectionBadge, sectionInk, type SectionBadge } from './crewMapView';
import { sectionShare } from './sectionStats';
import type { Sides } from './territoryCopy';
import { placeAreaLabels, type AreaLabelInput } from './areaPlacement';
import { GYM_SHEET_FRAC, gymFreeRect, gymSheetRect } from './GymSheet';

type Props = {
  payload: GymPayload;
  layers: LayerStateDTO[];
  /** Per layer key: bumps when its holder flips. */
  flips?: Map<string, number>;
  selectedWallId: string | null;
  onSelectWall: (id: string | null) => void;
  /** A grade chip was tapped: open its wall with that climb picked. */
  onSelectClimb?: (wallId: string, climbId: string) => void;
  /** The LOG payoff playing on a wall, if any. */
  payoff?: PayoffRun | null;
  onPayoffDone?: () => void;
  /** A log on this wall settled (its POST answered, and the layers were refetched when it synced). */
  settled?: { seq: number; wallId: string } | null;
  /** The climb picked in the sheet: its tick is emphasised on the wall. */
  pickedClimbId?: string | null;
  /** The picked climb is sent: its chip shows the check (and pulses as it turns). */
  pickedSent?: boolean;
  /** Read-only TV mode: no gestures, no FIT control, fitted to its whole box. */
  tv?: boolean;
  /** Who is looking: decides cobalt (you, your crew) or vermilion (anyone else). */
  viewer?: Viewer;
  /** The gym's areas: each gets a marker with its holder and state. */
  territory?: Territory;
  /** Display names of the sides in `territory`, for the markers' initials and words. */
  sides?: Sides;
  /** The area the camera is framing: the walls outside it drop back. */
  selectedAreaId?: string | null;
  onSelectArea?: (id: string | null) => void;
  /** A zone's name was tapped (the camera closes in on it either way). */
  onZone?: (id: string) => void;
  /** The part of the screen a framed wall or focused climb is fitted into; default: what the wall sheet leaves free. */
  freeArea?: (size: [number, number], top: number) => Box;
  /** A sheet that always covers this share of a phone's map (the Log list): the whole gym is fitted above it. */
  coverFrac?: number;
  /** A zone the map opens closed in on (the Log list's zone, coming Back to it). */
  openZone?: string | null;
  /** A picture, not a control (the climb page's close-up): no tools and no hints. */
  still?: boolean;
  /** No connection: the walls are the last map loaded, shown at 45 %. */
  stale?: boolean;
  /** Bounties to mark, already narrowed to the viewer's tier. */
  bounties?: Bounty[];
  /** The gym sheet is up over the map: the gym is fitted above it and area names keep clear of it. */
  sheetUp?: boolean;
  /** Crew (the default) is the Crew Map: plain walls, section floors in crew ink, one badge per section. Individual prints each holder's own ink on the walls. The TV is always crew, and prints its own way. */
  view?: MapView;
  /** The Crew Map's sections. While it is missing the Crew Map has no floors or badges. */
  crewMap?: CrewMapDTO;
  /** How far down the screen the map's own controls reach, in px from the map's top. */
  hudBottom?: number;
  /** The screen's own tools (Sections), at the top of the corner stack above Key and Fit. */
  tools?: ReactNode;
  /** Shown at the top of the Key card (the Individual Map's climbers). */
  keyExtra?: ReactNode;
  /** Climbs the viewer has sent: they come off the Individual Map's "left to send" chips. */
  sentIds?: ReadonlySet<string>;
  /** The climbs the climber's filter leaves; chips for the rest are not drawn. Every climb when absent. */
  shown?: ReadonlySet<string>;
  /** The after-log moment is on screen: the chips stay off the map behind it. */
  chipsOff?: boolean;
  /** Plain, clean walls with no print screens (the game-off climber map, owner 2026-12-11). */
  flatWalls?: boolean;
  /** Each zone's outline on the floor, and its name while the whole gym is in view (owner 2026-12-11). */
  zoneLines?: boolean;
  /** Press-and-hold on a grade chip. Left out: no hold. */
  hold?: {
    onOpen: (climbId: string, wallId: string, chip: DOMRect, at: Pt) => void | false;
    onMove: (at: Pt) => void;
    onEnd: (at: Pt | null) => void;
  };
  /** The climb whose chip is hidden while its menu is open (the menu draws it at the centre). */
  hotClimbId?: string | null;
  /** Layers drawn over the map in screen space at the drawn view, so they move with the camera like the labels do. Left out: none. */
  overlay?: (o: MapOverlay) => ReactNode;
  /** An overlay layer draws the climb marks (map-first): the map's own grade chips stay off. */
  rowMarks?: boolean;
  // ----- the map-first look (owner 2026-12-14; from lab/halftone-map/HtMap.tsx). All off by default: the map is as it was. -----
  /** No floor at all (no outline, no zone pads): the walls stand on the page. */
  bare?: boolean;
  /** One flat paint for every wall, over the gym's own colours. */
  paint?: WallPaint;
  /** Open at the eighth turn of the gym that fills the screen best (a tall phone takes the gym on its long side). */
  fill?: boolean;
  /** The home view this much closer than "every wall on screen", about the middle of the screen: the gym runs a little past the sides. */
  crop?: number;
  /** The map's own names, section badges, hover readout, bounty badges, hint and tools stay off: the screen draws its own. */
  quiet?: boolean;
  /** Each zone's wall top in its wall's colour, drawn in the wall itself (wallTops.ts). Off by default. */
  zoneTops?: boolean;
  /** Territory: wall id to the ink its top takes instead (territoryView.ts). A wall being reset stays grey. */
  topInks?: ReadonlyMap<string, string>;
  /** The Territory map (wallLook.ts): each wall in its holder's colour, with a divider wherever two zones meet. Left out: the plain grey walls. */
  looks?: ReadonlyMap<string, WallLook>;
  /** Map-first: a handle to glide the camera (home, or frame some walls: from lab/halftone-map/HtMap.tsx). */
  api?: Ref<MapApi>;
  /** Map-first: the camera began to move (true) or settled (false). `away`: it settled somewhere other than the home view; `k`: the zoom it settled at. */
  onMoving?: (moving: boolean, away: boolean, k?: number) => void;
  /** Map-first: a wall's count or name (`wall`, a wall id) or a structure's name (`structure`, its name) was tapped, to close in on it. */
  onZoom?: (kind: 'wall' | 'structure', key: string) => void;
  /** Map-first: the zone the climber tapped. It lifts as a selected wall does and the rest dim, with no sheet and no glide of its own. */
  focusWallId?: string | null;
};

/** What the map-first screen can ask the camera to do. */
export type MapApi = {
  /** Glide back to the home view (every wall on screen, the opening turn). `swoop`: as one smooth pan, zoom and turn. */
  home(swoop?: boolean, /** The way they are facing: the opening turn or the one from the other side, whichever is nearer, as both fill the screen. */ from?: number): void;
  /** Glide to frame these walls in a screen rect (px from the map's top left), at least this close. `nearer`: `atLeast` may pass the usual closest zoom (the setter board's opened wall only). `angle`: turn to it on the way, as one move. */
  toWalls(list: GymWall[], rect: Box, atLeast?: number, opts?: { nearer?: boolean; angle?: number }): void;
  /** Slide the drawing (dx, dy) px at once; answers how far it really moved. */
  panBy(dx: number, dy: number): Pt;
  /** Turn one 45° step about the middle of the screen (1 = clockwise). */
  turn(dir: 1 | -1): void;
};

/**
 * What an overlay layer gets: the zoom level, the view the map settled at (plan to screen with `project({ angle })` then
 * `toScreen(view, ...)`), the walls and the size. `turning`: the map is mid-turn. The overlay stays up while the camera
 * moves: an element with a plan anchor (`liveAttrs`, map/liveOverlay.ts) is moved to follow it every frame, and `live`
 * hands each frame to what draws for itself (the heat).
 */
export type MapOverlay = {
  level: ZoomLevel;
  view: View;
  angle: number;
  size: [number, number];
  turning: boolean;
  /** Every wall placed at this angle with all its faces, in paint order (later covers earlier). */
  painted: PlacedWall[];
  /** A picked climb has the camera's focus: the marks give way to it. */
  focusing: boolean;
  /** The zoom the whole gym opens at on this screen (the gym level starts from it). */
  open: number;
  live: LiveOverlay;
};

const SIGNED_OUT: Viewer = { userId: null, crewUserIds: new Set() };
const TV_VIEWER: Viewer = { ...SIGNED_OUT, tv: true };

/** Half degrees in a radian. */
const HALF_DEGREES = 360 / Math.PI;
/** How far a selected (or tapped) wall lifts on screen, px: what sits on it (its climb marks) lifts with it. */
export const LIFT_PX = -6;
const SHADOW: Pt = [4, 4];
/** A zoom that changed the scale by less than this lands without the crossfade: its lines hardly changed. */
const GHOST_FROM = 0.05;
const CELL = 2;
/** Clear space around a wall the camera glides to, px. */
const PAD = 24;

/** The wall an element belongs to: a wall itself, or the floor zone under it. */
const wallIdOf = (el: Element | null): string | null =>
  el?.closest('[data-wall-id]')?.getAttribute('data-wall-id') ?? el?.closest('[data-zone-of]')?.getAttribute('data-zone-of') ?? null;

/** What a tap landed on: a grade chip (`climb:<wall>:<climb>`), an area's name (`area:<id>`), or the wall or zone under it. */
const tapTarget = (el: Element | null): string | null => {
  const chip = el?.closest('[data-chip-wall]');
  if (chip) return `climb:${chip.getAttribute('data-chip-wall')}:${chip.getAttribute('data-climb-id')}`;
  // A zone's name, or a count on the map-first view (its touch target carries the zone's id): both close in on the zone.
  // Map-first: a count or a name closes in on its wall or structure (`zoom:`), through the screen's own framing.
  const zoomWall = el?.closest('[data-zoom-wall]')?.getAttribute('data-zoom-wall');
  if (zoomWall) return `zoomwall:${zoomWall}`;
  const zoomStructure = el?.closest('[data-zoom-structure]')?.getAttribute('data-zoom-structure');
  if (zoomStructure) return `zoomstructure:${zoomStructure}`;
  const zone = el?.closest('[data-zone-label]')?.getAttribute('data-zone-label') ?? el?.closest('[data-count-zone]')?.getAttribute('data-count-zone');
  if (zone) return `zone:${zone}`;
  const area = el?.closest('[data-area-id]')?.getAttribute('data-area-id');
  return area ? `area:${area}` : wallIdOf(el);
};

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const INK_VAR: Record<Ink, string> = {
  vermilion: 'var(--ink-vermilion)',
  cobalt: 'var(--ink-cobalt)',
  ink: 'var(--ink-ink)',
};


/** The floor plate: grid, outline, and the slab's visible sides, wherever the map is turned to. */
function Floor({ f, at, plain = false }: { f: FloorBox; at: (x: number, y: number) => Pt; plain?: boolean }) {
  const grid: string[] = [];
  for (let x = f.x0 + GRID; x < f.x1; x += GRID) {
    const [a, b] = [at(x, f.y0), at(x, f.y1)];
    grid.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  for (let y = f.y0 + GRID; y < f.y1; y += GRID) {
    const [a, b] = [at(f.x0, y), at(f.x1, y)];
    grid.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  const ring = [at(f.x0, f.y0), at(f.x1, f.y0), at(f.x1, f.y1), at(f.x0, f.y1)];
  const mid: Pt = [ring.reduce((n, p) => n + p[0], 0) / 4, ring.reduce((n, p) => n + p[1], 0) / 4];
  const down = (p: Pt): Pt => [p[0], p[1] + SLAB];
  // A side shows when its outward normal points down the screen; the left-leaning ones print lighter.
  const sides = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % 4]!;
    const nx = b[1] - a[1];
    const ny = a[0] - b[0];
    const out = (nx * ((a[0] + b[0]) / 2 - mid[0]) + ny * ((a[1] + b[1]) / 2 - mid[1])) >= 0 ? 1 : -1;
    return ny * out > 1e-3 ? [{ a, b, left: nx * out < -1e-3 }] : [];
  });
  const hair = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
  if (plain) return <polygon aria-hidden="true" data-floor-plate points={pts(ring)} stroke="var(--hair-strong)" strokeWidth={1} {...hair} />;
  return (
    <g aria-hidden="true">
      {sides.map(({ a, b, left }, i) => (
        <polygon key={i} points={pts([a, b, down(b), down(a)])} fill={left ? 'url(#map-ink-2)' : 'url(#map-ink-4)'} />
      ))}
      <path d={grid.join('')} stroke="var(--grid)" strokeWidth={1} {...hair} />
      <polygon points={pts(ring)} stroke="var(--hair-strong)" strokeWidth={1} {...hair} />
      {sides.map(({ a, b }, i) => (
        <polyline key={i} points={pts([a, down(a), down(b), b])} stroke="var(--fg)" strokeWidth={1} {...hair} />
      ))}
    </g>
  );
}

/** Floor, outlines and zones at the live angle. A turn re-renders only this (a few hundred nodes), not the map. */
export const FloorLayer = memo(function FloorLayer({
  floor,
  lines,
  walls,
  emphasis,
  dimmed,
  areaDim,
  zoneInk,
  fills,
  pads,
  k,
  blank,
  angle,
  liveRef,
  zones,
  plain = false,
  hybrid = false,
}: {
  /** The plain map: no grid, floor screen, floor lines or footprint outlines; zones are flat pads. */
  plain?: boolean;
  /** The map-first map's floor (HybridFloor.tsx): a quiet plate that fades out, the mat outlines and the walls' zone outlines only. */
  hybrid?: boolean;
  /** The zones' outlines on the floor (the game-off climber map, owner 2026-12-11). */
  zones?: ZoneShape[];
  floor: FloorBox;
  lines: Pt[][];
  walls: (Pick<GymWall, 'id' | 'zone'> & { polyline?: Pt[]; regionId?: string | null })[];
  emphasis: Map<string, 'hover' | 'muted'>;
  /** A wall is selected: the muted walls recede to 32 %. */
  dimmed: boolean;
  areaDim: boolean;
  zoneInk?: Map<string, ZoneInk>;
  /** The Crew Map's section floors, by region id. */
  fills?: Record<string, FloorFill>;
  /** The gym's traced pads, drawn on the Crew Map only (they ride with `fills`). */
  pads?: Pads;
  /** The camera zoom, for the floor halftone. */
  k?: number;
  /** The Individual Map: zone floors are paper with a faint outline, no halftone. */
  blank?: boolean;
  angle: number;
  /** Receives a setter for the angle drawn mid-turn; `null` goes back to the settled one. */
  liveRef: React.MutableRefObject<((a: number | null) => void) | null>;
}) {
  const [live, setLive] = useState<number | null>(null);
  useLayoutEffect(() => {
    liveRef.current = (a) => (a === null ? setLive(null) : flushSync(() => setLive(a)));
    return () => {
      liveRef.current = null;
    };
  }, [liveRef]);
  const a = live ?? angle;
  const at = useMemo(() => project({ angle: a }), [a]);
  if (hybrid) return <HybridFloor floor={floor} lines={lines} walls={walls} at={at} />;
  return (
    <>
      <Floor f={floor} at={at} plain={plain} />
      {!plain && <FloorScreen floor={floor} walls={walls} at={at} />}
      {!plain && <FloorLines lines={lines} at={at} />}
      <FloorZones walls={walls} emphasis={emphasis} dimmed={dimmed} areaDim={areaDim} zoneInk={zoneInk} fills={fills} pads={pads} k={k} blank={blank} bare={plain} at={at} />
      {zones && (
        <g data-zone-lines aria-hidden="true" opacity={dimmed ? 0.45 : 1} style={{ transition: 'opacity 150ms' }}>
          {zones.map((z) => (
            <polygon
              key={z.id}
              data-zone-line={z.id}
              points={pts(z.outline.map(([x, y]) => at(x, y)))}
              fill={plain ? 'var(--tile)' : 'color-mix(in srgb, var(--fg) 4%, transparent)'}
              stroke={plain ? 'none' : 'var(--fg)'}
              strokeOpacity={0.6}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
        </g>
      )}
    </>
  );
});

const FRESH_PITCH = [14, 10, 7, 5];

export const MapPatterns = memo(function MapPatterns({ k }: { k: number }) {
  const t = `scale(${1 / k})`;
  return (
    <defs>
      {INKS.map((ink) =>
        DITHER_LEVELS.map((level) => (
          <pattern
            key={`${ink}-${level}`}
            id={`map-${ink}-${level}`}
            width={4 * CELL}
            height={4 * CELL}
            patternUnits="userSpaceOnUse"
            patternTransform={t}
          >
            {bayerPattern(level, 4).cells.map(([x, y]) => (
              <rect
                key={`${x}-${y}`}
                x={x * CELL}
                y={y * CELL}
                width={CELL}
                height={CELL}
                shapeRendering="crispEdges"
                style={{ fill: INK_VAR[ink] }}
              />
            ))}
          </pattern>
        )),
      )}
      {/* Fresh set: the rules close up as the break-in bar fills. */}
      {FRESH_PITCH.map((pitch, i) => (
        <pattern key={i} id={`map-hatch-fresh-${i}`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform={`${t} rotate(45)`}>
          <rect width={1.5} height={pitch} style={{ fill: 'var(--fg)' }} />
        </pattern>
      ))}
      {/* Stripped: sparse rules the other way. */}
      <pattern id="map-hatch-stripped" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform={`${t} rotate(-45)`}>
        <rect width={1} height={9} style={{ fill: 'var(--fg)' }} />
      </pattern>
    </defs>
  );
});

/** The screens depend on the zoom only, so a turn frame never rebuilds them. */
const PrintPatterns = memo(PrintPatternsRaw);

/** The wave's two rings on the floor: the plan circle at the wave's full radius, as dots that keep their size on screen. The log reaction scales them out. */
const WaveRings = memo(function WaveRings({ wave, angle }: { wave: Wave; angle: number }) {
  const at = project({ angle });
  const ring = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    const [x, y] = at(wave.centre[0] + wave.R * Math.cos(a), wave.centre[1] + wave.R * Math.sin(a));
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
  const dots = { d: `${ring}Z`, fill: 'none', strokeWidth: 4, strokeLinecap: 'round' as const, strokeDasharray: '0 7', vectorEffect: 'non-scaling-stroke' as const, opacity: 0, pointerEvents: 'none' as const };
  return (
    <g data-wave aria-hidden="true">
      <path data-wave-lead stroke={COLOR.c} {...dots} />
      <path data-wave-trail stroke="var(--fg)" {...dots} />
    </g>
  );
});

/** What the map keeps of the log reactions: the flood that stays until the server confirms a flip, and the wave in flight. */
type Wave = { R: number; centre: Pt };
type Reaction = { seq: number; flood: string[]; wave: Wave | null };

export const transformOf = (v: View) => `translate(${v.x} ${v.y}) scale(${v.k})`;

/**
 * The isometric SST floor. Layers, bottom to top: the drawing (the other walls drop to 32 % while
 * a wall is selected), the selected wall's hard shadow, the selected wall lifted 6 px, and the
 * callout labels. Gestures move the layers with a CSS
 * transform (compositor only) and commit to the SVG when they end.
 */
const NO_SLABS: readonly Divider[] = [];

export function GymMap({ payload, layers, flips, selectedWallId, onSelectWall, onSelectClimb, payoff = null, onPayoffDone, settled = null, tv = false, viewer: viewerProp, pickedClimbId = null, pickedSent = false, territory, sides, selectedAreaId = null, onSelectArea, stale = false, sheetUp = true, bounties, view: viewProp = 'crew', crewMap, hudBottom = 0, tools, keyExtra, sentIds, shown, chipsOff = false, flatWalls = false, zoneLines = false, hold: holdMenu, hotClimbId = null, overlay, rowMarks = false, bare = false, paint: onePaint, fill = false, crop = 1, quiet = false, zoneTops = false, topInks, looks, api, onMoving, onZoom, onZone, freeArea = freeRect, coverFrac, still = false, openZone = null, focusWallId = null }: Props) {
  /** Framing keeps clear of the map's controls: at least the old 64 px, more when the controls run lower. */
  const top = Math.max(64, hudBottom + 8);
  const wide = useWide();
  const viewer = viewerProp ?? (tv ? TV_VIEWER : SIGNED_OUT);
  const view: MapView = tv ? 'crew' : viewProp;
  const reduced = useReducedMotion() ?? false;
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageA = useRef<HTMLDivElement>(null);
  const stageB = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<SVGSVGElement>(null);
  const liftRef = useRef<SVGSVGElement>(null);
  /** Hold the drawing as a zoom left it, over the sharp one that replaces it, while it fades (see leaveGhost). */
  const ghostA = useRef<HTMLDivElement>(null);
  const ghostB = useRef<HTMLDivElement>(null);

  const [size, setSize] = useState<[number, number] | null>(null);
  /** The view the SVG is drawn at, and the angle it was projected at. Mid-gesture the stages move by CSS transform instead. */
  const [committed, setCommitted] = useState<View | null>(null);
  /**
   * The view the base SVG (walls and floor) is drawn at. A settle that only moved the map keeps it: the walls'
   * pixels are the same, so stage A keeps a translate and the heavy SVG isn't repainted (on an iPhone that
   * repaint froze the moment the finger lifted). A zoom or a turn redraws it.
   */
  const [baseView, setBaseView] = useState<View | null>(null);
  /** The view the overlay is laid out at: the last settled one (a turn that begins keeps it, and the overlay follows the camera from there). */
  const [settledView, setSettledView] = useState<View | null>(null);
  const live = useMemo(() => new LiveOverlay(), []);
  live.reduced = reduced;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const opening = openingAngle(payload.gym.slug);
  // With `fill`: the eighth turn of the gym (three steps of 15° each) that gets the biggest whole-gym view on this screen.
  const home = useMemo(() => {
    if (!fill || !size) return opening;
    const turns = Array.from({ length: 24 }, (_, i) => opening + (i * SNAP) / 3);
    return turns.reduce(
      (best, a) => (viewsFor(worldAt(payload.walls, { angle: a }), size, false).fit.k > viewsFor(worldAt(payload.walls, { angle: best }), size, false).fit.k + 1e-6 ? a : best),
      opening,
    );
  }, [fill, size, opening, payload]);
  const [angle, setAngle] = useState(opening);
  /** True while the map is turning: labels sit out until it settles. */
  const [turning, setTurning] = useState(false);
  const drawn = useRef<{ view: View; angle: number } | null>(null);

  const floor = useMemo(() => floorOf(payload), [payload]);
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  // The walls at the camera's angle: faces from buildFaces, pins, anchors and boxes re-projected to match.
  // A turn re-projects once per frame; a settled map reuses this. The turned-away sides are always in the drawing
  // (not displayed, in depth order with the rest): adding them when a turn began made its first frame slower (about 40 ms in
  // Safari's engine on the Silver Street map, against 30).
  const placed = useMemo(() => payload.walls.map((w) => placeWall(w, { angle }, { all: true })), [payload, angle]);
  const allWalls = useMemo(() => placed.map((p) => p.wall), [placed]);
  const facesOf = useMemo(() => new Map(placed.map((p) => [p.wall.id, p.faces])), [placed]);
  const paints = useMemo(() => new Map(payload.walls.map((w) => [w.id, onePaint ?? wallPaint(payload.gym.slug as GymSlug, w.name)])), [payload, onePaint]);
  const gymTops = useMemo(() => (zoneTops ? wallTops(payload.gym.slug as GymSlug, payload.walls) : undefined), [zoneTops, payload]);
  const tops = useMemo(() => (gymTops && topInks ? new Map([...gymTops].map(([id, t]) => [id, topInks.has(id) && t.colour !== RESET_TOP ? { ...t, colour: topInks.get(id)! } : t])) : gymTops), [gymTops, topInks]);
  /** Flat walls: the game-off map, or any map given one paint. */
  const flat = flatWalls || onePaint !== undefined;
  const walls = useMemo(() => paintOrder(allWalls, { angle }), [allWalls, angle]);
  const slabs = useMemo(() => (looks ? dividersOf(payload.walls) : NO_SLABS), [Boolean(looks), payload]);
  const slabsRef = useRef(slabs);
  slabsRef.current = slabs;
  const drawing = useMemo(() => withDividers(walls, slabs), [walls, slabs]);
  const slabPaths = useMemo(() => (slabs.length > 0 ? dividerPaths(slabs, placed, { angle }) : null), [slabs, placed, angle]);
  // Keyed on whether an overlay is on, not on the callback itself (a new arrow each render), so the rows' layout only recomputes with the camera, angle or walls.
  const hasOverlay = Boolean(overlay);
  const painted = useMemo<PlacedWall[]>(() => (hasOverlay ? walls.map((w) => ({ wall: w, faces: facesOf.get(w.id) ?? [] })) : []), [hasOverlay, walls, facesOf]);
  const paintedRef = useRef(painted);
  paintedRef.current = painted;
  /** The walls of each area, by region id, placed at the camera's angle. */
  const areaWalls = useMemo(() => {
    const m = new Map<string, GymWall[]>();
    for (const w of allWalls) if (w.regionId) m.set(w.regionId, [...(m.get(w.regionId) ?? []), w]);
    return m;
  }, [allWalls]);
  const areaIds = useMemo(() => (selectedAreaId ? (areaWalls.get(selectedAreaId) ?? []).map((w) => w.id) : null), [selectedAreaId, areaWalls]);
  const layerOf = useMemo(() => {
    const m = new Map<string, LayerStateDTO>();
    for (const l of layers) m.set(l.unit, l);
    return m;
  }, [layers]);
  const layerFor = useCallback((wallId: string) => layerOf.get(wallId), [layerOf]);
  // The TV prints each wall's floor in its crew's ink. The phone's maps keep floors for the Crew Map's sections (`fills`) or blank.
  const zoneInk = useMemo(() => {
    const m = new Map<string, ZoneInk>();
    if (!tv) return m;
    for (const w of allWalls) {
      const { top } = inkFor(w.setStatus === 'turf' ? layerFor(w.id) : undefined, viewer);
      if (top) m.set(w.id, top);
    }
    return m;
  }, [allWalls, layerFor, viewer, tv]);
  const sideNames = sides ?? {};
  const fills = useMemo<Record<string, FloorFill> | undefined>(() => {
    if (tv || view !== 'crew' || !crewMap) return undefined;
    const out: Record<string, FloorFill> = {};
    for (const sec of crewMap.sections) {
      const ink = sectionInk(sec.holder, viewer.sideId ?? null, sideNames);
      if (!ink) continue;
      const challengerInk = sec.contested ? sectionInk(sec.challenger, viewer.sideId ?? null, sideNames) : null;
      out[sec.regionId] = challengerInk ? { ink, challengerInk, share: sectionShare(sec) } : { ink };
    }
    return out;
  }, [tv, view, crewMap, viewer.sideId, sides]);

  // ----- view plumbing -----

  // A turn frame draws at most once per animation frame; a settle draws at once.
  const pending = useRef<{ view: View; angle: number; settled: boolean } | null>(null);
  const raf = useRef(0);
  const floorLive = useRef<((a: number | null) => void) | null>(null);
  const turnDom = useRef<{ ix: TurnIndex | null; cam: Camera | null; raf: number } | null>(null);

  // Map-first: tell the screen when the camera starts moving and when it settles (and whether it settled away from home).
  const moving = useRef(false);
  const onMovingRef = useRef(onMoving);
  onMovingRef.current = onMoving;
  const awayRef = useRef<(v: View, a: number) => boolean>(() => false);
  const setMoving = useCallback((m: boolean, view?: View, at?: number) => {
    // Every settle reports (a reduced-motion glide settles without ever moving); a move reports once.
    if (m && moving.current) return;
    moving.current = m;
    onMovingRef.current?.(m, !m && view !== undefined && at !== undefined && awayRef.current(view, at), m ? undefined : view?.k);
  }, []);

  /** The lifted wall and its shadow rise by a few screen px; inside a stage scaled by `s` that would grow with the zoom and drop back on landing. */
  const unscaleLift = (s: number) => {
    for (const el of [liftRef.current, shadowRef.current]) {
      if (!el?.parentElement) continue;
      const [x, y] = s === 1 || !liftRef.current?.dataset.wall ? [0, 0] : [Number(gsap.getProperty(el, 'x')), Number(gsap.getProperty(el, 'y'))];
      el.parentElement.style.transform = `translate(${x * (1 / s - 1)}px, ${y * (1 / s - 1)}px)`;
    }
  };
  const clearGhost = useCallback(() => {
    for (const g of [ghostA.current, ghostB.current]) {
      g?.getAnimations().forEach((a) => a.cancel());
      g?.replaceChildren();
    }
  }, []);
  /**
   * A zoom scales the drawing, its line widths too, and landing swaps it for a sharp one: in one frame the lines went from
   * thick to thin. A copy of the scaled drawing stays on top and fades instead, which costs one more paint, not one per
   * frame. Flat walls only: a print screen in the copy would take the new drawing's dots.
   */
  const leaveGhost = useCallback(
    (to: View, from: View) => {
      clearGhost();
      const base = baseRef.current;
      if (reduced || !flat || !base || Math.abs(to.k / base.k - 1) < GHOST_FROM) return;
      const copy = (el: Element | null, into: HTMLDivElement | null, transform: string) => {
        if (!el || !into) return;
        const box = document.createElement('div');
        box.style.cssText = `position:absolute;inset:0;transform-origin:0 0;transform:${transform}`;
        box.append(el.cloneNode(true));
        // Not a wall to tap or to look up.
        for (const e of box.querySelectorAll('[data-wall-id], [data-layer]')) for (const a of ['data-wall-id', 'data-layer', 'role', 'tabindex']) e.removeAttribute(a);
        into.append(box);
      };
      copy(stageA.current?.firstElementChild ?? null, ghostA.current, stageTransform(to, base));
      if (liftRef.current?.dataset.wall) copy(liftRef.current.parentElement, ghostB.current, stageTransform(to, from));
    },
    [clearGhost, reduced, flat],
  );

  const draw = useCallback(() => {
    raf.current = 0;
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    const before = drawn.current;
    drawn.current = { view: p.view, angle: p.angle };
    if (p.settled && before) leaveGhost(p.view, before.view);
    const keepBase = p.settled && before !== null && before.angle === p.angle;
    const set = () => {
      if (p.settled) setSettledView(p.view);
      setCommitted(p.view);
      setBaseView((b) => (keepBase && b !== null && b.k === p.view.k ? b : p.view));
      // A turn that begins leaves the walls as drawn: the frame that follows writes them in place.
      if (p.settled) setAngle(p.angle);
      setTurning(!p.settled);
    };
    if (p.settled) {
      floorLive.current?.(null);
      // Where the overlay is on screen now, so the settled layout can glide from there.
      live.snapshot();
      set();
      setMoving(false, p.view, p.angle);
    } else flushSync(set);
  }, [leaveGhost]);

  /** Stages follow the camera by CSS transform, each relative to the view its SVG was last drawn at. */
  const baseRef = useRef<View | null>(null);
  baseRef.current = baseView;
  /**
   * A pan or pinch at the drawn angle: the stages carry the drawing by a transform. The overlay (marks, names, counts,
   * heat) follows the camera too, at its own size: a mark stays the size it was drawn while the map under it scales.
   * Mid-turn, the turn's own frame does that (`follow` false).
   */
  const moveStages = useCallback((v: View, follow = true) => {
    const d = drawn.current;
    if (!d) return;
    if (stageA.current) stageA.current.style.transform = stageTransform(v, baseRef.current ?? d.view);
    if (stageB.current) stageB.current.style.transform = stageTransform(v, d.view);
    unscaleLift(v.k / d.view.k);
    if (follow) live.frame({ view: v, angle: d.angle }, { to: v, from: d.view }, () => paintedRef.current);
  }, [live]);

  /**
   * One turn frame: the stages, the walls and the overlay go to the camera together. It asks for the next frame itself, and
   * stops once the camera has: asked for by the camera's own frame instead, it ran every other one, and in between the
   * stages had zoomed on without the walls and names (names fluttered in size).
   */
  const turnFrame = useCallback(() => {
    const t = turnDom.current;
    if (!t) return;
    t.raf = 0;
    const c = t.cam;
    if (!c) return;
    t.cam = null;
    t.raf = requestAnimationFrame(turnFrame);
    t.ix ??= indexWalls(viewportRef.current!);
    const placedNow = payload.walls.map((w) => placeWall(w, { angle: c.angle }, { all: true }));
    if (t.ix) writeTurn(t.ix, placedNow, { angle: c.angle }, true, slabsRef.current);
    floorLive.current?.(c.angle);
    // The overlay (marks, names, counts, heat) turns with the walls.
    const sz = sizeRef.current;
    const d = drawn.current;
    if (sz && d) {
      const v = viewOf(c, sz);
      moveStages(v, false);
      const byId = new Map(placedNow.map((p) => [p.wall.id, p]));
      let order: PlacedWall[] | null = null;
      live.frame({ view: v, angle: c.angle }, { to: v, from: d.view }, () => (order ??= paintOrder(placedNow.map((p) => p.wall), { angle: c.angle }).map((w) => byId.get(w.id)!)));
    }
  }, [payload, live, moveStages]);

  /** Leave in-place mode: write the final frame, and hand React the DOM in the order it expects. */
  const endTurn = (final?: Camera) => {
    const t = turnDom.current;
    if (!t) return;
    cancelAnimationFrame(t.raf);
    turnDom.current = null;
    if (!t.ix) return;
    // The print screens come back with the final frame, so React's settle starts from them.
    t.ix.flat = false;
    if (final) writeTurn(t.ix, payload.walls.map((w) => placeWall(w, { angle: final.angle }, { all: true })), { angle: final.angle }, false, slabsRef.current);
    restoreOrder(t.ix);
  };

  /** A zoom's sharp redraw waiting for the fingers to pause. */
  const idleDraw = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The camera, for that redraw to ask whether a press is down (useCamera takes `paint`, so it comes after it). */
  const camera = useRef<CameraHandle | null>(null);

  /** Paint a camera. Moves at the drawn angle go to the stages as a CSS transform; turns and settles redraw. */
  const paint = useCallback(
    (c: Camera, settled: boolean, idle = false) => {
      if (!size) return;
      const v = viewOf(c, size);
      const d = drawn.current;
      clearTimeout(idleDraw.current);
      if (!settled) {
        setMoving(true);
        clearGhost();
      }
      if (settled && idle && !turnDom.current && d && Math.abs(c.angle - d.angle) < 1e-5 && v.k !== d.view.k) {
        // A pinch or wheel zoom let go: the scaled stages already show it, a little soft. The sharp redraw is the
        // costly part (Safari repaints every halftone at the new zoom), so it waits for a pause; a gesture that
        // starts first cancels it and carries on from the drawn view.
        moveStages(v);
        const redraw = () => {
          // A press that went down meanwhile (a tap or a hold on a mark does not move, so it paints nothing that would
          // cancel this) keeps the drawn marks until it lifts. Redrawn under it, the mark it is on could go (its row
          // counted at the new zoom, or every mark at the gym view), and its lift would go to whatever came over it.
          if (camera.current?.held()) {
            idleDraw.current = setTimeout(redraw, IDLE_DRAW_MS);
            return;
          }
          pending.current = { view: v, angle: c.angle, settled: true };
          cancelAnimationFrame(raf.current);
          draw();
        };
        idleDraw.current = setTimeout(redraw, IDLE_DRAW_MS);
        return;
      }
      if (settled) {
        endTurn(c);
        pending.current = { view: v, angle: c.angle, settled };
        cancelAnimationFrame(raf.current);
        draw();
        return;
      }
      const t = turnDom.current;
      if (t) {
        // Mid-turn: the SVG is rewritten in place, at most once per frame.
        t.cam = c;
        if (!t.raf) t.raf = requestAnimationFrame(turnFrame);
      } else if (d && Math.abs(c.angle - d.angle) < 1e-5) {
        moveStages(v);
      } else {
        // A turn begins: one render that takes the labels off, then in-place writes, the first before this frame paints.
        pending.current = { view: v, angle: c.angle, settled };
        draw();
        turnDom.current = { ix: null, cam: c, raf: requestAnimationFrame(turnFrame) };
      }
    },
    [size, payload, draw, moveStages, turnFrame, clearGhost],
  );
  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    clearTimeout(idleDraw.current);
    endTurn();
  }, []);

  // Whatever the SVG now shows, the stages sit at rest on it. At rest they hold an identity transform, never
  // none: WebKit (iPhone Safari) repaints a whole layer when its transform goes from none to a value, which
  // cost the first frame of every pan and pinch 60-90 ms.
  useLayoutEffect(() => {
    if (stageA.current) stageA.current.style.transform = committed && baseView ? stageTransform(committed, baseView) : STAGE_REST;
    if (stageB.current) stageB.current.style.transform = STAGE_REST;
    unscaleLift(1);
    // Opacity alone: shown by `visibility`, every copied node was restyled inside this commit (a 66-73 ms task on a phone at 4x; 52-59 this way).
    for (const g of [ghostA.current, ghostB.current]) {
      if (g?.firstChild) g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GLIDE_MS, easing: 'ease-out' }).onfinish = () => g.replaceChildren();
    }
  }, [committed, baseView]);
  // After every render: the overlay's anchors are read afresh, and a settle glides it from where it was to its new layout.
  useLayoutEffect(() => {
    live.at = settledView ?? committed ? { view: (settledView ?? committed)!, angle } : null;
    live.afterRender();
  });

  // The gym sheet stays up over the bottom of a phone's map, so the whole gym is fitted above it.
  const coverBy = coverFrac ?? (territory && sheetUp ? GYM_SHEET_FRAC : 0);
  const reserve = !tv && coverBy > 0 && size && size[0] < 1024 ? Math.max(0, size[1] * coverBy - RESERVE_BOTTOM) : 0;

  const homeView = (v: View, sz: [number, number]): View => {
    // Only a tall screen needs it: on a wide one the whole gym already fills the width.
    if (crop === 1 || sz[1] <= sz[0]) return v;
    // Zoom about a point right of centre: at Silver Street the busiest wall (Comp) runs down the right-hand side.
    const [cx, cy] = [sz[0] * 0.64, sz[1] * 0.52];
    return { k: v.k * crop, x: cx - (cx - v.x) * crop, y: cy - (cy - v.y) * crop };
  };

  awayRef.current = (v, a) => {
    if (!size) return false;
    const hv = homeView(viewsFor(worldAt(payload.walls, { angle: home }), size, tv, reserve).fit, size);
    // Away is zoomed in, turned, or panned off by more than a thumb's width of a few px.
    return v.k > hv.k * 1.06 || Math.abs(Math.sin((a - home) / 2)) > 1e-3 || Math.hypot(v.x - hv.x, v.y - hv.y) > 24;
  };

  // The smallest zoom keeps the whole gym on screen at every turn, so turning never needs a zoom.
  const minK = useMemo(() => {
    if (!size) return 0;
    // Every 15°: a twist leaves the map at any angle, and the gym's box is at its widest between the 45° steps.
    return Math.min(...Array.from({ length: 24 }, (_, i) => viewsFor(worldAt(payload.walls, { angle: (i * SNAP) / 3 }), size, tv, reserve).fit.k));
  }, [payload, size, tv, reserve]);

  // The world box per angle: a twist asks for it on every pointer move.
  // While a wall is selected the sheet covers part of the screen, so the middle of the screen may
  // sit that far past the gym's edge: otherwise a wall on the south or east edge couldn't be framed.
  const selectedNow = useRef(selectedWallId);
  selectedNow.current = selectedWallId ?? selectedAreaId;
  const wallNow = useRef(selectedWallId);
  wallNow.current = selectedWallId;
  /** How near an opened wall needs the camera (toWalls' `atLeast` with `nearer`); 0 everywhere else, which keeps the usual limit. */
  const nearest = useRef(0);
  const limitsAt = useMemo(() => {
    const worlds = new Map<number, Box>();
    return (at: number) => {
      // To the nearest half degree: a twist passes through a new angle on every finger move, and the box only keeps
      // the middle of the screen over the gym.
      const a = Math.round(at * HALF_DEGREES) / HALF_DEGREES;
      let world = worlds.get(a);
      if (!world) {
        if (worlds.size > 1024) worlds.clear();
        worlds.set(a, (world = worldAt(payload.walls, { angle: a })));
      }
      if (selectedNow.current && size && minK > 0) {
        const [fx0, fy0, fx1, fy1] = wallNow.current ? freeArea(size, top) : gymFreeRect(size, top);
        const cover: Pt = [size[0] / 2 - (fx0 + fx1) / 2, size[1] / 2 - (fy0 + fy1) / 2];
        world = [world[0] + Math.min(0, cover[0]) / minK, world[1] + Math.min(0, cover[1]) / minK, world[2] + Math.max(0, cover[0]) / minK, world[3] + Math.max(0, cover[1]) / minK];
      }
      return { world, min: minK, nearest: nearest.current };
    };
  }, [payload, minK, size, top]);

  /** A zone's name or count: the camera closes in on that zone, near enough for its grades to show. */
  const tapZone = (zoneId: string) => {
    const walls = areaWalls.get(zoneId) ?? [];
    onZone?.(zoneId);
    const target = size ? frame(walls, freeArea === freeRect ? [0, top, size[0], size[1] - (wide ? 0 : 72)] : freeArea(size, top)) : null;
    if (target) {
      pressFeedback('tick');
      const k = Math.max(target.k, levelFrom * 2.5);
      glide(k === target.k ? target : { ...target, k }, true);
    }
  };

  const { handle, bind, turnStep } = useCamera({
    viewportRef,
    screen: size,
    limitsAt,
    paint,
    wallOf: tapTarget,
    hold:
      holdMenu && !tv
        ? {
            // The chip's place comes from the DOM: the stage can carry a CSS transform mid-gesture, so `data-at` would be stale.
            // A climb already sent logs nothing on a hold: lifting opens it, as a tap does.
            target: (el) => el?.closest('[data-chip-wall]:not([data-sent-hit])') ?? null,
            onOpen: (el, at) => holdMenu.onOpen(el.getAttribute('data-climb-id')!, el.getAttribute('data-chip-wall')!, (el.querySelector('rect') ?? el).getBoundingClientRect(), at),
            onMove: holdMenu.onMove,
            onEnd: holdMenu.onEnd,
          }
        : undefined,
    onTap: (id) => {
      if (id?.startsWith('climb:')) {
        const [, wallId, climbId] = id.split(':');
        pressFeedback('tick');
        return onSelectClimb ? onSelectClimb(wallId!, climbId!) : onSelectWall(wallId!);
      }
      // Map-first: a count or a name closes in on its wall or structure, as the screen frames it (HtMap's toWalls).
      if (id?.startsWith('zoomwall:') || id?.startsWith('zoomstructure:')) {
        const wall = id.startsWith('zoomwall:') ? payload.walls.find((w) => w.id === id.slice(9)) : undefined;
        // The log flow picks its zone from the tap and frames it in the part the sheet leaves free: the older route.
        if (wall?.regionId && onZone) return tapZone(wall.regionId);
        pressFeedback('tick');
        return onZoom?.(wall ? 'wall' : 'structure', wall ? wall.id : id.slice(14));
      }
      // A zone's name: the camera closes in on that zone, near enough for its grades to show.
      if (id?.startsWith('zone:')) return tapZone(id.slice(5));
      if (id) pressFeedback('tick');
      if (id?.startsWith('area:')) return onSelectArea?.(id.slice(5));
      // A tap on the bare map lets go of the framed area.
      if (id === null && selectedAreaId && !selectedWallId) return onSelectArea?.(null);
      onSelectWall(id);
    },
    enabled: !tv,
    reduced,
    home,
  });
  camera.current = handle;
  /** Glide the camera to `to`: eased in and out, 0.55 to 0.8 s by how far it goes (camera.ts). `snapIfReduced`: under reduced motion it lands at once instead of cross-fading. */
  const glide = (to: Camera, snapIfReduced = false) =>
    handle.tween(to, { duration: snapIfReduced && reduced ? 0 : size ? glideSeconds(handle.get(), to, size) : 0, ease: GLIDE_EASE });

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      setSize([r.width, r.height]);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The first size, or another gym, fits the whole floor at whatever angle the map is turned to. After that a new size
  // (a button or a sheet changing the map's height, Safari's bar showing or hiding) keeps what the camera shows: it used
  // to fit the whole gym again at once (owner 2026-12-16: "snap zooms out extremely far away"). The gym sheet coming up
  // or going still frames the whole gym above it, as a glide.
  const fitted = useRef<{ gym: string; reserve: boolean } | null>(null);
  useLayoutEffect(() => {
    if (!size) return;
    const a = drawn.current?.angle ?? home;
    const fit = cameraOf(homeView(viewsFor(worldAt(payload.walls, { angle: a }), size, tv, reserve).open, size), a, size);
    const was = fitted.current;
    const gym = tv ? `${payload.gym.slug}:tv` : payload.gym.slug;
    fitted.current = { gym, reserve: reserve > 0 };
    if (was?.gym === gym && was.reserve !== reserve > 0) {
      glide(fit);
      return;
    }
    const c = handle.get();
    const { world, ...limits } = limitsAt(c.angle);
    // A glide in flight (its end is not where the camera stands) carries on; its next frame draws at the new size.
    const next = cameraForSize(was?.gym === gym ? c : null, handle.rest() !== c, fit, world, size, limits);
    if (next) handle.set(next);
  }, [size, payload, tv, handle, reserve > 0]);
  // Once, when the map first has its size: close in on the zone it opens on.
  const zoneOpened = useRef(false);
  useLayoutEffect(() => {
    if (!size || zoneOpened.current) return;
    zoneOpened.current = true;
    const target = openZone ? frame(areaWalls.get(openZone) ?? [], freeArea(size, top)) : null;
    // As near as a tap on the zone's name goes: its grades show.
    if (target) handle.set({ ...target, k: Math.max(target.k, levelFrom * 2.5) });
  }, [size]);

  /** Fit the whole floor and turn the map back to its opening angle, in one glide. */
  const fit = () => size && glide(cameraOf(viewsFor(worldAt(payload.walls, { angle: home }), size, tv, reserve).fit, home, size));

  /** One smooth pan, zoom and turn, a little longer the further it turns. */
  const swoopTo = (to: Camera) => {
    const turn = Math.abs(to.angle - handle.get().angle) % (2 * Math.PI);
    handle.tween(to, { duration: reduced ? 0 : 0.75 + 0.5 * (Math.min(turn, 2 * Math.PI - turn) / Math.PI), ease: 'sine.inOut', swoop: true });
  };

  useImperativeHandle(
    api,
    () => ({
      home(swoop, from = home) {
        const facing = home + Math.round((from - home) / Math.PI) * Math.PI;
        nearest.current = 0;
        if (!size) return;
        const to = cameraOf(homeView(viewsFor(worldAt(payload.walls, { angle: facing }), size, tv, reserve).fit, size), facing, size);
        if (swoop) swoopTo(to);
        else glide(to, true);
      },
      toWalls(list, rect, atLeast = 0, opts) {
        nearest.current = nearestFor(atLeast, opts?.nearer);
        const target = frame(list, rect, atLeast, opts?.angle);
        if (target && opts?.angle !== undefined) swoopTo(target);
        else if (target) glide(target, true);
      },
      panBy: (dx, dy) => handle.panBy(dx, dy),
      turn: (dir) => turnStep(dir),
    }),
    [size, payload, handle, home, tv, reserve, reduced, crop, limitsAt],
  );

  // ----- selection: lift, shadow, wash -----

  /** The wall that lifts: the open one, else the map-first screen's tapped zone. */
  const lifted = selectedWallId ?? focusWallId;
  const [liftId, setLiftId] = useState<string | null>(lifted);
  // The view the map was drawn at when a wall was tapped: the tile shows once the glide draws a new one.
  const [tileFrom, setTileFrom] = useState<View | null>(null);
  const committedRef = useRef(committed);
  committedRef.current = committed;
  useEffect(() => {
    if (lifted) setLiftId(lifted);
  }, [lifted]);

  useEffect(() => {
    const lift = liftRef.current;
    const shadow = shadowRef.current;
    if (!lift || !shadow) return;
    const on = lifted !== null;
    gsap.killTweensOf([lift, shadow]);

    if (reduced) {
      // No transforms: the lifted copy and its shadow cross-fade in place.
      gsap.set([lift, shadow], { clearProps: 'transform' });
      const fade = gsap.to([lift, shadow], {
        opacity: on ? 1 : 0,
        duration: 0.15,
        ease: 'none',
        onComplete: () => !on && setLiftId(null),
      });
      return () => {
        fade.kill();
        gsap.killTweensOf([lift, shadow]);
      };
    }

    performance.mark('wall-lift-start');
    const tl = gsap.timeline({
      onComplete: () => {
        performance.measure('wall-lift', 'wall-lift-start');
        if (!on) setLiftId(null);
      },
    });
    if (on) {
      tl.fromTo(lift, { y: 0, opacity: 1 }, { y: LIFT_PX, duration: SPRING_S, ease: springEase }, 0)
        .fromTo(shadow, { x: 0, y: 0, opacity: 0 }, { x: SHADOW[0], y: LIFT_PX + SHADOW[1], opacity: 1, duration: SPRING_S, ease: springEase }, 0);
    } else {
      tl.to([lift, shadow], { y: 0, x: 0, duration: 0.16, ease: 'power2.in' }, 0)
        .to([lift, shadow], { opacity: 0, duration: 0.08 }, 0.12);
    }
    return () => {
      tl.kill();
      gsap.killTweensOf([lift, shadow]);
    };
  }, [lifted, reduced]);

  /** The camera that frames these walls in the part of the map the sheet leaves free, at the current angle. */
  const frame = (list: GymWall[], rect: Box, atLeast = 0, at?: number): Camera | null => {
    if (!size) return null;
    const plan = list.flatMap((w) => wallParts(w).flatMap((p): Pt[] => (p.kind === 'block' ? p.poly : p.line)));
    if (plan.length === 0) return null;
    const [x0, y0, x1, y1] = rect;
    const [fw, fh] = [x1 - x0, y1 - y0];
    const angle = at ?? handle.get().angle;
    const view = { angle };
    // fitTo frames the floor outline and gives the centre; the walls also rise by their height, so the zoom leaves room for that.
    const proj = project(view);
    const xs = plan.map(([x, y]) => proj(x, y)[0]);
    const ys = plan.map(([x, y]) => proj(x, y)[1]);
    const [pw, ph] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    const height = Math.max(...list.map((w) => w.prism.height));
    const fit = { ...fitTo(plan, view, [fw, fh], PAD), k: Math.max(atLeast, Math.min((fw - 2 * PAD) / Math.max(pw, 1e-6), (fh - 2 * PAD) / Math.max(ph + height, 1e-6))) };
    const rise = height * fit.k;
    const mid: Pt = [(x0 + x1) / 2, (y0 + y1) / 2 + rise / 2];
    const { world, min, nearest: near } = limitsAt(angle);
    return clampCamera(hold(size, [fit.cx, fit.cy], mid, fit.k, angle), world, size, { min, nearest: near });
  };

  // The camera glides to the tapped wall, fitted into the part of the map the sheet leaves free.
  useEffect(() => {
    if (!size) return;
    if (!selectedWallId) {
      // The sheet is gone: if the glide left the middle of the screen past the gym's edge, ease back inside.
      // (A wall opened from an area hands the camera back to that area: the area effect below does it.)
      const c = handle.get();
      const { world, min, nearest: near } = limitsAt(c.angle);
      const inside = clampCamera(c, world, size, { min, nearest: near });
      if (inside !== c) handle.tween(inside, { duration: 0.3, ease: 'power2.inOut' });
      return;
    }
    const wall = payload.walls.find((w) => w.id === selectedWallId);
    // Frame the wall below room for its climb tile, so the tile sits above it.
    const free = size ? freeArea(size, top) : null;
    const room = tv || !wall || !free ? 0 : tileRoom(holdGroups((byWall.get(wall.id) ?? []).filter(graded)).length, free);
    const target = wall && free ? frame([wall], [free[0], free[1] + room, free[2], free[3]]) : null;
    if (target) glide(target);
    // The climb tile waits for the camera to land: placed mid-glide it can flash and then not fit.
    setTileFrom(target ? committedRef.current : null);
    // Only on selection change, or when the map first gets its size (a push link selects the wall before the
    // map has measured itself); later pans are the player's.
  }, [selectedWallId, Boolean(size)]);

  // A picked climb takes focus: the camera closes in on its chip in the part of the map the sheet leaves free.
  const focusIndex = useMemo(() => {
    if (tv || !selectedWallId || !pickedClimbId) return -1;
    return (byWall.get(selectedWallId) ?? []).findIndex((c) => c.id === pickedClimbId);
  }, [tv, selectedWallId, pickedClimbId, byWall]);
  const focusWas = useRef<{ wall: string | null; i: number }>({ wall: null, i: -1 });
  useEffect(() => {
    const was = focusWas.current;
    focusWas.current = { wall: selectedWallId, i: focusIndex };
    if (!size || !selectedWallId) return;
    if (focusIndex < 0) {
      // Let go of the climb, still on its wall: the camera glides back out to the whole wall.
      if (was.i < 0 || was.wall !== selectedWallId) return;
      const wall = payload.walls.find((w) => w.id === selectedWallId);
      const target = wall ? frame([wall], freeArea(size, top)) : null;
      if (target) glide(target, true);
      return;
    }
    const wall = payload.walls.find((w) => w.id === selectedWallId);
    const spot = wall ? pinSpot(wall, focusIndex) : undefined;
    if (!spot) return;
    const c = handle.get();
    const [x0, y0, x1, y1] = freeArea(size, top);
    const { world, min, nearest: near } = limitsAt(c.angle);
    // At least as near as the wall's own framing: a climb picked from the whole gym lands close in, not at the gym's zoom.
    const k = Math.max(c.k, min * 4, frame([wall!], [x0, y0, x1, y1])?.k ?? 0);
    // The chip sits `z` up its wall: its floor point goes that far below the middle of the free strip.
    const target = clampCamera(hold(size, [spot[0], spot[1]], [(x0 + x1) / 2, (y0 + y1) / 2 + spot[2] * k], k, c.angle), world, size, { min, nearest: near });
    handle.tween(target, { duration: reduced ? 0 : 0.45, ease: 'power2.inOut' });
  }, [focusIndex, selectedWallId, Boolean(size)]);
  const focusChip = useMemo(() => {
    if (focusIndex < 0 || !committed || turning || !selectedWallId) return null;
    const w = allWalls.find((x) => x.id === selectedWallId);
    const c = (byWall.get(selectedWallId) ?? [])[focusIndex];
    const pin = w?.iso.pins[focusIndex];
    if (!c || !pin) return null;
    const [x, y] = toScreen(committed, pin);
    return { at: [x, y + LIFT_PX] as Pt, grade: /^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric ?? '?'}`, hex: c.holdColor };
  }, [focusIndex, committed, turning, selectedWallId, allWalls, byWall]);

  // The camera glides to a tapped area (600 ms, ease-in-out), and back out to the whole gym when it is let go.
  // It also runs when a wall is let go with an area still selected (the camera goes back to the area), and when
  // an area is tapped while a wall's sheet is open on a wide screen (the camera leaves the wall for the area).
  const areaWas = useRef<string | null>(null);
  const wallWas = useRef<string | null>(selectedWallId);
  useEffect(() => {
    const was = areaWas.current;
    const wallBefore = wallWas.current;
    areaWas.current = selectedAreaId;
    wallWas.current = selectedWallId;
    if (!size) return;
    const areaChanged = was !== selectedAreaId;
    if (selectedWallId) {
      // The wall's glide wins, unless the area is what just changed: then the area is where the player is headed.
      if (areaChanged && selectedAreaId) {
        const target = frame(areaWalls.get(selectedAreaId) ?? [], freeRect(size, top));
        if (target) glide(target);
      }
      return;
    }
    if (selectedAreaId) {
      if (!areaChanged && !wallBefore) return;
      const target = frame(areaWalls.get(selectedAreaId) ?? [], gymFreeRect(size, top));
      if (target) glide(target);
    } else if (was && areaChanged) {
      const angle = handle.get().angle;
      glide(cameraOf(viewsFor(worldAt(payload.walls, { angle }), size, tv, reserve).open, angle, size));
    }
  }, [selectedAreaId, selectedWallId]);

  // ----- labels (screen space, laid out at the committed view) -----

  const labels = useMemo<PlacedLabel[]>(() => {
    if (quiet || !committed || !size || turning) return [];
    // Only the TV tags every wall. On the phone and desktop the map stays clean: tags wait until an area or a wall
    // is picked; then only that area's walls (or that wall) get them.
    const shown = tv ? walls : areaIds ? walls.filter((w) => areaIds.includes(w.id)) : selectedWallId ? walls.filter((w) => w.id === selectedWallId) : [];
    if (shown.length === 0) return [];
    return placeTags({
      walls: shown,
      layerFor,
      view: committed,
      bounds: labelBounds(size, tv),
      tv,
      viewer,
      selectedId: selectedWallId,
      avoid: selectedWallId ? [sheetRect(size)] : [],
      busy: (id) => (byWall.get(id) ?? []).filter(graded).length,
    });
    // layerFor reads layerOf, so listing layerOf covers it.
  }, [committed, size, walls, selectedWallId, areaIds, byWall, layerOf, tv, turning, viewer]);

  // Bounty badges sit at each wall's label anchor, over its tag and under the area names.
  const bountyMarkers = useMemo<BountyMarker[]>(() => {
    if (quiet || tv || !committed || turning || !bounties?.length) return [];
    return allWalls.flatMap((w) => {
      const here = bounties.filter((b) => b.wallId === w.id);
      if (here.length === 0) return [];
      const [x, y] = toScreen(committed, w.iso.labelAnchor);
      return [{ wallId: w.id, at: [x, y - 14] as Pt, hold: here.some((b) => b.kind === 'hold'), climb: here.some((b) => b.kind === 'climb'), sealed: here.some((b) => b.sealed && b.rewardXp === null) }];
    });
  }, [tv, committed, turning, bounties, allWalls]);

  // Graded climbs the viewer has left to send, each chip on its climb's own Plastic spot.
  /** The whole-gym view stays clean; the grade chips appear once the map is zoomed in on a few pieces, and only for the pieces in view. */
  // The levels count up from the smallest zoom; with `fill` from the zoom the gym opens at (a good deal nearer than the smallest one), so the opening view is the gym level.
  const levelFrom = useMemo(() => (fill && size ? viewsFor(worldAt(payload.walls, { angle: home }), size, false).fit.k * (size[1] > size[0] ? crop : 1) : minK), [fill, size, payload, home, crop, minK]);
  const level = committed ? zoomLevel(committed.k, levelFrom) : 'gym';
  const chipsOpen = level === 'zone';
  const zones = useMemo(() => (zoneLines && !tv ? zoneShapes(payload.walls, payload.gym.pads) : undefined), [zoneLines, tv, payload]);
  /** Zone names, zoomed out only: each on the middle of its own zone. */
  const zoneLabels = useMemo(() => {
    if (quiet || !zones || !committed || !size || turning || chipsOpen || selectedWallId) return [];
    const at = project({ angle });
    return zones.map((z) => {
      const scr = z.outline.map(([x, y]) => toScreen(committed, at(x, y)));
      const [cx, cy] = centroid(scr);
      return { id: z.id, name: z.name, at: [Math.min(size[0] - 48, Math.max(48, cx)), cy - 11] as Pt };
    });
  }, [zones, committed, size, turning, chipsOpen, selectedWallId, angle]);
  const leftMarks = useMemo<LeftMark[]>(() => {
    if (tv || rowMarks || view !== 'individual' || !committed || !size || turning || !chipsOpen || chipsOff) return [];
    const onScreen = ([x, y]: Pt) => x >= 0 && x <= size[0] && y >= 0 && y <= size[1];
    return allWalls.flatMap((w) => {
      const wallClimbs = byWall.get(w.id) ?? [];
      const climbs = leftClimbs(wallClimbs, sentIds);
      if (!climbs) return [];
      const [x, y] = toScreen(committed, w.iso.labelAnchor);
      const mid: Pt = [x, y + (w.prism.height * committed.k) / 2];
      const pins = pinsById(wallClimbs, w.iso.pins);
      // After the pins are paired with the whole wall, so a kept chip stays on its own climb's spot.
      const kept = narrowLeft(climbs, shown);
      if (!kept) return [];
      const chips = kept.flatMap((c) => {
        const pin = pins.get(c.id);
        const at = pin ? toScreen(committed, pin) : null;
        return at && onScreen(at) ? [{ ...c, at }] : [];
      });
      // A cleared piece shows its check while its middle is on screen; a piece whose chips are all off screen shows nothing.
      if (kept.length === 0 ? !onScreen(mid) : chips.length === 0) return [];
      return [{ wallId: w.id, at: mid, climbs: chips }];
    });
  }, [tv, rowMarks, view, committed, turning, allWalls, byWall, sentIds, shown, size, chipsOpen, chipsOff]);

  // Section badges (the Crew Map only), after the wall tags: each sits on its own section's floor, clear of every
  // other section's walls, and gives way to a tag. The Individual Map and the TV have none.
  const areaMarkers = useMemo<PlacedBadge[]>(() => {
    if (quiet || tv || view !== 'crew' || !committed || !size || turning || !crewMap) return [];
    const at = project({ angle });
    const wallBoxes = placed.flatMap((p) =>
      p.faces.filter((f) => !f.hidden && f.pts.length > 0).map((f) => {
        const scr = f.pts.map((pt) => toScreen(committed, pt));
        const xs = scr.map((pt) => pt[0]);
        const ys = scr.map((pt) => pt[1]);
        return { regionId: p.wall.regionId, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Box, shape: scr };
      }),
    );
    const byId = new Map<string, SectionBadge>();
    const items: AreaLabelInput[] = crewMap.sections.flatMap((sec) => {
      const members = areaWalls.get(sec.regionId) ?? [];
      if (members.length === 0) return [];
      const badge = sectionBadge(sec, viewer.sideId ?? null, sideNames);
      byId.set(sec.regionId, badge);
      const boxes = members.map((w) => w.iso.bbox as Box);
      const [x0, y0] = toScreen(committed, [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1]))]);
      const [x1, y1] = toScreen(committed, [Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]);
      // A traced pad is the section's whole floor; without one, the walls' zones are.
      const pad = payload.gym.pads?.[sec.regionId];
      const floor = pad
        ? [pad.outline.map(([x, y]) => toScreen(committed, at(x, y)))]
        : members.flatMap((w) => (w.zone ? [w.zone.map(([x, y]) => toScreen(committed, at(x, y)))] : []));
      return [{
        id: sec.regionId,
        text: badge.name,
        cluster: [x0, y0, x1, y1] as Box,
        size: markerSize(badge),
        floor: floor.length > 0 ? floor : undefined,
        anchorY: BADGE_ANCHOR_Y,
        own: wallBoxes.filter((b) => b.regionId === sec.regionId).map((b) => b.box),
        ownShapes: wallBoxes.filter((b) => b.regionId === sec.regionId).map((b) => b.shape),
      }];
    });
    const cover = selectedWallId ? [sheetRect(size)] : sheetUp ? [gymSheetRect(size)] : [];
    return placeAreaLabels(items, { bounds: labelBounds(size, tv), taken: [...labels.map((l) => l.box), ...bountyMarkers.map(bountyBox), ...cover], avoidWalls: wallBoxes.map((b) => b.box), wallShapes: wallBoxes.map((b) => b.shape), allowSidesAndBelow: true }).map((p) => ({ id: p.id, box: p.box, badge: byId.get(p.id)!, scale: p.scale }));
  }, [tv, view, committed, size, turning, crewMap, sides, viewer, areaWalls, angle, labels, bountyMarkers, selectedWallId, sheetUp, placed, payload.gym.pads]);

  // Pointer devices also get the full readout on hover (never on touch, never on the TV).
  const [hoverId, setHoverIdNow] = useState<string | null>(null);
  // Only a change renders: a finger's pointerover fires on every mark that slides under it while the map moves, and each
  // set, even to the same null, rendered the whole map.
  const hoverNow = useRef<string | null>(null);
  const setHoverId = useCallback((id: string | null) => {
    if (id === hoverNow.current) return;
    hoverNow.current = id;
    setHoverIdNow(id);
  }, []);
  const emphasis = useMemo(
    // The map-first screen (`quiet`) has no hover: the mock-up's walls stay as they are under a mouse.
    () => emphasisFor(tv || quiet ? null : hoverId, lifted, allWalls.map((w) => w.id), tv ? null : areaIds),
    [tv, quiet, hoverId, lifted, allWalls, areaIds],
  );
  const hover = useMemo(() => {
    if (quiet || !hoverId || hoverId === selectedWallId || tv || !committed) return null;
    const w = allWalls.find((x) => x.id === hoverId);
    if (!w) return null;
    const tag = labels.find((l) => l.id === hoverId);
    return { text: w.name, at: tag ? tag.box : null, anchor: toScreen(committed, w.iso.labelAnchor) };
  }, [hoverId, selectedWallId, tv, allWalls, labels, committed, layerOf]);

  // The selected wall's climbs by hold colour, in a tile over the lifted wall (walls carry no climb marks).
  const climbTile = useMemo(() => {
    if (tv || !selectedWallId || !committed || !size || turning || committed === tileFrom) return null;
    const w = allWalls.find((x) => x.id === selectedWallId);
    if (!w) return null;
    const here = (byWall.get(w.id) ?? []).filter(graded);
    const groups = holdGroups(here);
    const [bx0, by0] = toScreen(committed, [w.iso.bbox[0], w.iso.bbox[1]]);
    const [bx1, by1] = toScreen(committed, [w.iso.bbox[2], w.iso.bbox[3]]);
    const wallBox: Box = [bx0, by0 + LIFT_PX, bx1, by1 + LIFT_PX];
    const label = labels.find((l) => l.id === w.id && l.mode === 'focus')?.box ?? null;
    // The wall's focus tag moves into the tile: its readout, less the name the tile already carries.
    const readout = wallReadout(w, layerFor(w.id));
    const line = readout.startsWith(`${w.name}, `) ? readout.slice(w.name.length + 2) : undefined;
    const at = placeTile(wallBox, label, tileSize(groups.length, !!line), freeRect(size, top));
    if (!at) return null;
    const { box, stem } = at;
    return { name: w.name, line, total: here.length, groups, box, stem };
  }, [tv, selectedWallId, committed, size, turning, tileFrom, allWalls, byWall, labels, top, layerFor]);

  // ----- the log reaction -----

  const [rx, setRx] = useState<Reaction>({ seq: 0, flood: [], wave: null });
  const pendingRun = useRef<PayoffRun | null>(null);
  const centreOf = useCallback(
    (w: GymWall): Pt => [w.polyline.reduce((n, p) => n + p[0], 0) / w.polyline.length, w.polyline.reduce((n, p) => n + p[1], 0) / w.polyline.length],
    [],
  );
  /** Layer keys of flips this device predicted and is waiting on; and per key, flips already shown or absorbed. */
  const predicted = useRef(new Set<string>());
  const absorbed = useRef(new Map<string, number>());
  const reactedAt = useRef(new Map<string, number>());
  const lastFlips = useRef(flips);
  if (flips !== lastFlips.current) {
    // A server flip on a wall whose flip we already played is the same flip: no wipe. An unpredicted one just after a log here is a soft cross-fade.
    for (const [key, n] of flips ?? []) {
      const was = lastFlips.current?.get(key) ?? 0;
      if (n > was && predicted.current.delete(key)) absorbed.current.set(key, (absorbed.current.get(key) ?? 0) + (n - was));
    }
    lastFlips.current = flips;
  }
  const flipSeqOf = (key: string) => (flips?.get(key) ?? 0) - (absorbed.current.get(key) ?? 0);

  /** The flood that stayed gives way to the true render in a 150 ms cross-fade, never a replay. */
  const retireFlood = useCallback((wallId: string) => {
    const screens = [...(viewportRef.current?.querySelectorAll(`[data-wall-id="${CSS.escape(wallId)}"] [data-flood]`) ?? [])];
    const drop = () => setRx((r) => (r.flood.includes(wallId) ? { ...r, flood: r.flood.filter((x) => x !== wallId) } : r));
    if (screens.length === 0) return drop();
    gsap.to(screens, { opacity: 0, duration: 0.15, ease: 'none', overwrite: true, onComplete: drop });
  }, []);
  /** A reaction is playing; a flood to retire waits for its end. */
  const running = useRef(false);
  const retireAfter = useRef(new Set<string>());
  const lastRun = useRef(0);
  const floodTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => () => {
    endLog();
    floodTimers.current.forEach(clearTimeout);
  }, []);

  // A log arrives: note it in the map's data, then (next effect) play the timeline on the committed DOM.
  useLayoutEffect(() => {
    if (!payoff || !size) return;
    const wall = placed.find((p) => p.wall.id === payoff.wallId);
    if (!wall) return;
    const key = layerFor(wall.wall.id)?.key ?? wall.wall.id;
    reactedAt.current.set(key, Date.now());
    if (payoff.flip) predicted.current.add(key);
    pendingRun.current = payoff;
    setRx((r) => ({
      seq: r.seq + 1,
      flood: payoff.flip && !r.flood.includes(wall.wall.id) ? [...r.flood, wall.wall.id] : r.flood,
      wave: { R: payoff.flip ? 760 : 330, centre: centreOf(wall.wall) },
    }));
    if (payoff.flip) {
      // If the server never confirms the flip, the true render replaces the flood.
      clearTimeout(floodTimers.current.get(wall.wall.id));
      floodTimers.current.set(wall.wall.id, setTimeout(() => {
        predicted.current.delete(key);
        retireFlood(wall.wall.id);
      }, 8000));
    }
  }, [payoff?.id]);

  useLayoutEffect(() => {
    const run = pendingRun.current;
    pendingRun.current = null;
    const root = viewportRef.current;
    if (!run || !root || !committed) return;
    const wall = placed.find((p) => p.wall.id === run.wallId);
    if (!wall) return;
    const esc = CSS.escape(run.wallId);
    const all = <T extends Element>(sel: string) => [...root.querySelectorAll<T>(sel)];
    const wallEl = root.querySelector<SVGGElement>('[data-react="lift"]');
    if (!wallEl || liftId !== run.wallId) return;
    const [bx0, , bx1, by1] = wall.wall.iso.bbox;
    const lead = root.querySelector<SVGElement>('[data-wave-lead]');
    const trail = root.querySelector<SVGElement>('[data-wave-trail]');
    const c0 = centreOf(wall.wall);
    const here = project({ angle })(c0[0], c0[1]);
    lastRun.current = run.id;
    playLog({
      wallEl,
      follow: all<SVGGElement>('[data-react="shadow"]'),
      faces: wall.faces.filter((f) => !f.hidden),
      holdColor: run.holdColor,
      claim: run.claim,
      flip: run.flip,
      shareBefore: run.shareBefore,
      shareAfter: run.shareAfter,
      camera: handle,
      others: payload.walls.flatMap((w) => {
        const el = root.querySelector<SVGGElement>(`[data-walls] > [data-wall-id="${CSS.escape(w.id)}"]`);
        const c = centreOf(w);
        return w.id === run.wallId || !el ? [] : [{ el, dist: Math.hypot(c[0] - c0[0], c[1] - c0[1]) }];
      }),
      origin: toScreen(committed, [(bx0 + bx1) / 2, by1]),
      flood: { screens: all(`[data-wall-id="${esc}"] [data-flood]`), clips: all(`[data-wall-id="${esc}"] [data-flood-clip]`) },
      plates: all(`[data-wall-id="${esc}"] [data-fk][data-ink="both"] polygon[fill="url(#ht-d-c)"]`),
      rings: lead && trail ? { lead, trail, origin: here } : undefined,
      reduced,
      onDone: () => {
        // A newer reaction took over (this one was jumped to its end): its wave and its flood retires are still to come.
        const latest = lastRun.current === run.id;
        if (latest) running.current = false;
        setRx((r) => ({ ...r, wave: latest ? null : r.wave, flood: run.flip ? r.flood : r.flood.filter((x) => x !== run.wallId) }));
        if (latest) {
          for (const id of retireAfter.current) retireFlood(id);
          retireAfter.current.clear();
        }
      },
    });
    running.current = true;
  }, [rx.seq]);

  // The server answered: the flood that was only a prediction gives way to the true render (the live layers, already refetched), in 150 ms.
  useEffect(() => {
    if (!settled) return;
    const w = payload.walls.find((x) => x.id === settled.wallId);
    const key = w ? (layerFor(w.id)?.key ?? w.id) : '';
    predicted.current.delete(key);
    clearTimeout(floodTimers.current.get(settled.wallId));
    if (running.current) retireAfter.current.add(settled.wallId);
    else retireFlood(settled.wallId);
  }, [settled?.seq]);

  // The flood that stayed retires when the server's layer says you hold the wall (the same flip, no wipe).
  useEffect(() => {
    for (const id of rx.flood) {
      const w = payload.walls.find((x) => x.id === id);
      const l = w ? layerFor(w.id) : undefined;
      if (l?.holder && viewer.userId && l.holder.userId === viewer.userId) retireFlood(id);
    }
  }, [layerOf, rx.flood]);

  const liftWall = liftId ? allWalls.find((w) => w.id === liftId) : undefined;
  const payoffWall = payoff ? allWalls.find((w) => w.id === payoff.wallId) : undefined;
  const k = committed?.k ?? 1;
  /** The Crew Map draws its walls plain: the prize is the section floor, not the wall. The TV keeps its own crew print. */
  const plainWalls = !tv && view === 'crew';
  const worldStyle = { ['--ik' as string]: String(1 / k) };

  return (
    <div
      ref={viewportRef}
      data-map-viewport
      className="map-viewport relative h-full w-full touch-none overflow-hidden select-none focus-visible:-outline-offset-2"
      // Not while a press moves the map: what slides under the pointer then is not a hover.
      onPointerOver={tv ? undefined : (e) => !e.buttons && !moving.current && setHoverId(e.pointerType === 'mouse' ? wallIdOf(e.target as Element) : null)}
      onPointerLeave={tv ? undefined : () => setHoverId(null)}
      data-angle={Math.round((((angle * 180) / Math.PI) % 360 + 360) % 360)}
      tabIndex={tv ? undefined : 0}
      onPointerDown={tv ? undefined : bind.onPointerDown}
      onPointerMove={tv ? undefined : bind.onPointerMove}
      onPointerUp={tv ? undefined : bind.onPointerUp}
      onPointerCancel={tv ? undefined : bind.onPointerCancel}
      onContextMenu={holdMenu && !tv ? (e) => (e.target as Element).closest('[data-chip-wall]') && e.preventDefault() : undefined}
      style={holdMenu && !tv ? { WebkitTouchCallout: 'none' } : undefined}
      onKeyDown={(e) => {
        if (!tv) bind.onKeyDown(e);
        const id = wallIdOf(e.target as Element);
        if (id && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectWall(id);
        }
      }}
    >
      {committed && (
        <>
          <div ref={stageA} data-stage className="absolute inset-0 origin-top-left will-change-transform">
            <svg data-layer="base" className="absolute inset-0 size-full overflow-visible" style={worldStyle}>
              <MapPatterns k={k} />
              <PrintPatterns k={k} dots={view === 'individual'} />
              <g transform={transformOf(baseView ?? committed)}>
                <FloorLayer floor={floor} lines={payload.gym.floorLines} walls={walls} emphasis={emphasis} dimmed={lifted !== null || areaIds !== null} areaDim={lifted === null && areaIds !== null} zoneInk={zoneInk} fills={fills} pads={fills ? payload.gym.pads : undefined} k={k} blank={!tv && view === 'individual'} angle={angle} liveRef={floorLive} zones={zones} plain={flatWalls} hybrid={bare} />
                {rx.wave && <WaveRings wave={rx.wave} angle={angle} />}
                <g data-walls style={{ opacity: `calc(${stale ? 0.45 : 1} * var(--load, 1))`, transition: reduced ? 'none' : 'opacity 150ms' }}>
                {drawing.map((item) => {
                  if ('divider' in item) {
                    const d = slabPaths?.get(item.divider.id);
                    return d && <Slab key={item.divider.id} id={item.divider.id} paths={d} opacity={item.divider.walls.every((id) => emphasis.get(id) === 'muted') ? mutedOpacity(lifted !== null || areaIds !== null) : 1} />;
                  }
                  const w = item.wall;
                  return (
                  <IsoWall
                    key={w.id}
                    look={looks?.get(w.id)}
                    wall={w}
                    faces={facesOf.get(w.id) ?? []}
                    viewer={viewer}
                    climbs={byWall.get(w.id) ?? []}
                    layer={layerFor(w.id)}
                    mode="base"
                    emphasis={emphasis.get(w.id)}
                    dimmed={lifted !== null || areaIds !== null}
                    areaDim={lifted === null && areaIds !== null}
                    pickedClimbId={w.id === selectedWallId ? pickedClimbId : null}
                    flipSeq={flipSeqOf(layerFor(w.id)?.key ?? '')}
                    quietFlip={Date.now() - (reactedAt.current.get(layerFor(w.id)?.key ?? '') ?? 0) < 10_000}
                    flood={rx.flood.includes(w.id)}
                    view={view}
                    plain={plainWalls}
                    flat={flat}
                    paint={flat ? paints.get(w.id) : undefined}
                    top={tops?.get(w.id)}
                    k={tops ? (baseView ?? committed).k : undefined}
                  />
                  );
                })}
                </g>
              </g>
            </svg>
          </div>
          <div ref={ghostA} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-bg opacity-0" />
          <div ref={stageB} data-stage className="pointer-events-none absolute inset-0 origin-top-left will-change-transform">
            {/* Focus: everything but the lifted wall and the climb's chip falls back under a scrim. */}
            <div data-focus-scrim aria-hidden="true" className="absolute inset-0 bg-bg transition-opacity duration-200" style={{ opacity: focusIndex >= 0 ? 0.72 : 0 }} />
            <div className="absolute inset-0">
            <svg ref={shadowRef} data-shadow aria-hidden="true" className="absolute inset-0 size-full overflow-visible opacity-0" style={worldStyle}>
              <g data-react="shadow">
              <g transform={transformOf(committed)}>
                {liftWall && !looks && (
                  <IsoWall wall={liftWall} faces={facesOf.get(liftWall.id) ?? []} viewer={viewer} climbs={[]} layer={undefined} mode="shadow" />
                )}
              </g>
              </g>
            </svg>
            </div>
            <div className="absolute inset-0">
            <svg
              ref={liftRef}
              data-layer="lift"
              data-wall={liftId ?? ''}
              aria-hidden="true"
              className="absolute inset-0 size-full overflow-visible opacity-0 will-change-transform"
              style={worldStyle}
            >
              <g data-react="lift">
              <g transform={transformOf(committed)}>
                {liftWall && (
                  <IsoWall
                    wall={liftWall}
                    look={looks?.get(liftWall.id)}
                    faces={facesOf.get(liftWall.id) ?? []}
                    viewer={viewer}
                    climbs={byWall.get(liftWall.id) ?? []}
                    layer={layerFor(liftWall.id)}
                    mode="lift"
                    pickedClimbId={pickedClimbId}
                    flood={rx.flood.includes(liftWall.id)}
                    view={view}
                    plain={plainWalls}
                    flat={flat}
                    paint={flat ? paints.get(liftWall.id) : undefined}
                    top={tops?.get(liftWall.id)}
                    k={tops ? (baseView ?? committed).k : undefined}
                  />
                )}
              </g>
              </g>
            </svg>
            </div>
            <div ref={ghostB} aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0" />
            <Callouts labels={climbTile ? labels.filter((l) => l.id !== selectedWallId) : labels} selected={selectedWallId} tv={tv} hover={hover} bounds={size ? labelBounds(size, tv) : undefined} />
            {/* After the tags, so a tap on a name opens its area even where a tag's touch target reaches. */}
            <AreaMarkers markers={areaMarkers} selected={selectedAreaId} dimAll={selectedWallId !== null} onActivate={onSelectArea} />
            {overlay && committed && size && (
              <div data-map-overlay={level} ref={(el) => void (live.root = el)} className="pointer-events-none absolute inset-0">
                {overlay({ level, view: settledView ?? committed, angle, size, turning, painted, focusing: focusIndex >= 0, open: levelFrom, live })}
              </div>
            )}
            {zoneLabels.length > 0 && (
              <div data-zone-labels aria-hidden="true" className="pointer-events-none absolute inset-0">
                {zoneLabels.map((l) => (
                  // A 44 px touch target around a small pill: a tap zooms to the zone (handled by the camera's tap).
                  <span
                    key={l.id}
                    data-zone-label={l.id}
                    className="pointer-events-auto absolute flex h-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center px-1"
                    style={{ left: l.at[0], top: l.at[1] + 11 }}
                  >
                    <span className="rounded-full border border-hair-strong bg-bg px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap text-fg shadow-sm">{l.name}</span>
                  </span>
                ))}
              </div>
            )}
            {leftMarks.length > 0 && focusIndex < 0 && <ClimbsLeft marks={leftMarks} selected={selectedWallId} hot={hotClimbId} />}
            {bountyMarkers.length > 0 && <BountyMarkers markers={bountyMarkers} selected={selectedWallId} />}
            {climbTile && focusIndex < 0 && <ClimbTile {...climbTile} />}
            {focusChip && <FocusChip key={pickedClimbId} {...focusChip} reduced={reduced} sent={pickedSent} />}
            {payoffWall && payoff && (
              <Payoff
                key={payoff.id}
                run={payoff}
                wall={payoffWall}
                view={committed}
                lift={reduced ? 0 : LIFT_PX}
                reduced={reduced}
                onDone={() => onPayoffDone?.()}
              />
            )}
          </div>
        </>
      )}
      {!tv && !still && !quiet && <span className="pointer-events-none absolute bottom-6 left-8 hidden text-[13px] text-fg-muted lg:pointer-fine:inline">Drag to move · Scroll to zoom · Shift-drag to turn</span>}
      {!tv && !still && !quiet && (
        <div data-map-tools data-glass-layer className="absolute right-3 bottom-3 flex flex-col gap-2 lg:right-8 lg:bottom-6" onPointerDown={(e) => e.stopPropagation()}>
          {tools}
          {territory && <MapKey view={view} extra={keyExtra} />}
          <ToolButton icon="fit" label="Fit" onClick={fit} />
        </div>
      )}
    </div>
  );
}

type Hover = { text: string; at: Box | null; anchor: Pt } | null;

/** Short tags with a state glyph. The full readout shows only for the selected wall, and on hover. */
function Callouts({ labels, selected, tv, hover, bounds }: { labels: PlacedLabel[]; selected: string | null; tv: boolean; hover: Hover; bounds?: Box }) {
  const m = metricsFor(tv);
  const row = (l: PlacedLabel) => {
    const midY = (l.box[1] + l.box[3]) / 2;
    return { gx: l.box[0] + m.pad, tx: l.box[0] + m.pad + (l.glyph ? m.glyph + m.pad : 0), ty: midY + m.fontSize * 0.36, gy: midY - m.glyph / 2 };
  };
  return (
    <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
      {labels.map((l) => {
        const active = l.mode === 'focus';
        const dim = selected !== null && !active;
        const r = row(l);
        const midY = (l.box[1] + l.box[3]) / 2;
        return (
          <g
            key={`${l.id}:${l.mode}`}
            data-wall-id={l.id}
            data-label={l.mode}
            data-glyph={l.glyph ?? 'none'}
            opacity={dim ? 0.3 : 1}
            className={tv ? undefined : 'pointer-events-auto cursor-pointer'}
            pointerEvents={tv ? 'none' : undefined}
            style={{ transition: 'opacity var(--fade-ms) linear' }}
          >
            {/* Invisible touch target, at least 44 px square around the tag. */}
            <rect
              x={Math.min(l.box[0], (l.box[0] + l.box[2]) / 2 - 22)}
              y={midY - 22}
              width={Math.max(l.box[2] - l.box[0], 44)}
              height={44}
              fill="transparent"
            />
            {l.leader && <polyline points={pts(l.leader)} fill="none" stroke="var(--fg)" strokeWidth={0.75} />}
            {l.leader && <circle cx={l.anchor[0]} cy={l.anchor[1]} r={1.5} fill="var(--fg)" />}
            {l.glyph && <StateGlyph kind={l.glyph} ink={l.glyphInk} x={r.gx} y={r.gy} size={m.glyph} />}
            {/* Ink on a paper halo, so the text reads over halftone without a box behind it. */}
            <text
              x={r.tx}
              y={r.ty}
              fontSize={m.fontSize}
              fill="var(--fg)"
              stroke="var(--bg)"
              strokeWidth={3}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontWeight={active ? 600 : 500}
            >
              {l.text}
            </text>
          </g>
        );
      })}
      {hover && bounds && <HoverReadout hover={hover} bounds={bounds} m={m} />}
    </svg>
  );
}

function HoverReadout({ hover, bounds, m }: { hover: NonNullable<Hover>; bounds: Box; m: ReturnType<typeof metricsFor> }) {
  const w = hover.text.length * 7.5;
  const cx = hover.at ? (hover.at[0] + hover.at[2]) / 2 : hover.anchor[0];
  const top = hover.at ? hover.at[1] : hover.anchor[1];
  const x = Math.min(bounds[2] - w, Math.max(bounds[0], cx - w / 2));
  const y = Math.max(bounds[1] + 14, top - 8);
  return (
    <text
      data-label="hover"
      x={x}
      y={y}
      pointerEvents="none"
      fontSize={m.fontSize + 2}
      fontWeight={500}
      fill="var(--fg)"
      stroke="var(--bg)"
      strokeWidth={3}
      paintOrder="stroke"
    >
      {hover.text}
    </text>
  );
}
