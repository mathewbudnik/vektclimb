// Lab prototype (throwaway, owner 2026-12-14): the map is the app. One full-screen gym; every climb is a mark on its
// wall in one of four states; hold a mark and flick to log; zoom is the navigation; You, Crew and Today are places on
// the floor. No backend and no sign-in: the gym is a copy of the e2e Silver Street fixture, and what you log lives in
// this component (and localStorage). Nothing here calls /api.
import { holdName, plasticName, structureOf, type GymClimb, type GymPayload, type GymWall } from '@vekt/shared';
import { AnimatePresence, motion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GradeSquircle, gradeInk } from '../../design/GradeSquircle';
import { pressFeedback } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { hitRadii } from '../../map/ClimbsLeft';
import { project } from '../../map/geometry';
import { PetalMenu } from '../../map/hold/PetalMenu';
import { pickPetal } from '../../map/hold/holdGesture';
import { petalLayout } from '../../map/hold/petalLayout';
import { useHoldMenu, type PetalAction } from '../../map/hold/useHoldMenu';
import type { MapLogClimb } from '../../map/hold/useMapLog';
import { climbsByWall, graded, shownGym, toScreen, type Box, type Pt } from '../../map/model';
import { PlacePetals, type PlaceItem, type PlaceMenu } from './PlacePetals';
import { WorldMap, type WorldApi, type WorldScene } from './WorldMap';
import fixture from './sst-gym.json';

const PAYLOAD = shownGym('sst', fixture as unknown as GymPayload);
const BY_WALL = climbsByWall(PAYLOAD.climbs);
const CLIMB = new Map(PAYLOAD.climbs.map((c) => [c.id, c]));
const WALL = new Map(PAYLOAD.walls.map((w) => [w.id, w]));
const STRUCTURE = new Map(PAYLOAD.walls.map((w) => [w.id, structureOf('sst', plasticName(w.name)).name]));

type MarkState = 'untouched' | 'tried' | 'sent' | 'flashed';
type Log = { state: MarkState; tries: number };
type Logs = Record<string, Log>;
const NONE: Log = { state: 'untouched', tries: 0 };
const DONE = (l: Log | undefined) => l?.state === 'sent' || l?.state === 'flashed';

/** About a third of the gym already has a state, the same third on every load. */
function seeded(): Logs {
  const out: Logs = {};
  for (const c of PAYLOAD.climbs) {
    let h = 2166136261;
    for (let i = 0; i < c.id.length; i++) h = Math.imul(h ^ c.id.charCodeAt(i), 16777619);
    const r = ((h >>> 0) % 1000) / 1000;
    const n = (h >>> 10) % 4;
    if (r < 0.13) out[c.id] = { state: 'tried', tries: 1 + n };
    else if (r < 0.27) out[c.id] = { state: 'sent', tries: 2 + n };
    else if (r < 0.34) out[c.id] = { state: 'flashed', tries: 1 };
  }
  return out;
}
const STORE = 'vekt.lab.world.v1';
function initialLogs(): Logs {
  try {
    return { ...seeded(), ...(JSON.parse(localStorage.getItem(STORE) ?? '{}') as Logs) };
  } catch {
    return seeded();
  }
}

/** Remix Line `time` (the app's icon file has no clock yet). Drawn the way design/remixIcons draws its own. */
const TIME = 'M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM13 12H17V14H11V7H13V12Z';
const TimeIcon = ({ className }: { className: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d={TIME} />
  </svg>
);

type PlaceId = 'you' | 'crew' | 'today';
/** Where each place sits on the floor, in plan units: open floor near the gym's edges, clear of every wall. */
const PLACES: { id: PlaceId; name: string; plan: Pt }[] = [
  { id: 'you', name: 'You', plan: [385, 150] },
  { id: 'crew', name: 'Crew', plan: [257, 96] },
  { id: 'today', name: 'Today', plan: [605, 68] },
];
const PLACE_PLANS = PLACES.map((p) => p.plan);
const ME = { name: 'Mathew', level: 14, skills: [['Crimps', 82], ['Slab', 74], ['Overhang', 61]] as const };
const CREW = [['Dani', 31], ['Moss', 24], ['Tay', 19]] as const;
const placeIcon = (id: PlaceId, className: string): ReactNode =>
  id === 'you' ? <span className={`grid place-items-center font-semibold ${className}`}>{ME.name[0]}</span> : id === 'crew' ? <RemixIcon name="crew" className={className} /> : <TimeIcon className={className} />;
/** The floor menu's petals, top to bottom. You is the middle one: the straight flick. */
const PETAL_PLACES: [PlaceItem, PlaceItem, PlaceItem] = [
  { id: 'crew', name: 'Crew', icon: placeIcon('crew', 'size-[26px]') },
  { id: 'you', name: 'You', icon: <RemixIcon name="you" className="size-[26px]" /> },
  { id: 'today', name: 'Today', icon: placeIcon('today', 'size-[26px]') },
];

type Panel = { kind: 'climb'; id: string } | { kind: 'place'; id: PlaceId } | null;

/** The map scale at which a mark is big enough to carry its grade and be held (19 px across). */
const GRADES_AT = 2.3;
const MARK_PER_K = 8.5;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
/** A hold colour as it prints on the dark floor: black holds come up to a grey that can be seen. */
const ink = (hex: string) => (lum(hex) < 0.14 ? '#7C7B85' : hex);
const gradeOf = (c: GymClimb) => (/^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric ?? '?'}`);
const STATE_WORD: Record<MarkState, string> = { untouched: 'Not tried', tried: 'Tried', sent: 'Sent', flashed: 'Flashed' };
const SPRING = { type: 'spring', bounce: 0.3, visualDuration: 0.3 } as const;
const UNFOLD = { type: 'spring', bounce: 0.12, visualDuration: 0.24 } as const;
/** A short tick in the hand: a petal chosen, a mark changing state, the camera landing on a place. */
const buzz = () => navigator.vibrate?.(8);
const HALO = '0 0 3px #121214, 0 0 3px #121214, 0 1px 6px #121214';

// ----- marks -----

type Placed = { climb: GymClimb; wallId: string; at: Pt };

const Mark = memo(function Mark({ climb, wallId, x, y, d, hit, log, pulse, hot, open }: { climb: GymClimb; wallId: string; x: number; y: number; d: number; hit: number; log: Log; pulse: number; hot: boolean; open: boolean }) {
  const hex = climb.holdColor;
  const c = ink(hex);
  const { state } = log;
  const detail = d >= 19;
  // An untouched climb is a speck from far off and grows into a dim disc; the rest keep the mark's full size.
  const size = state === 'untouched' ? lerp(3.5, d, Math.min(1, Math.max(0, (d - 5.5) / 13.5))) : d;
  const solid = state === 'sent' || state === 'flashed';
  const style: React.CSSProperties =
    state === 'untouched'
      ? { background: detail ? `color-mix(in srgb, ${c} 36%, #1C1C1F)` : c, opacity: detail ? 1 : 0.6, color: '#C9C8CF' }
      : state === 'tried'
        ? { background: '#121214', boxShadow: `inset 0 0 0 ${Math.max(1.5, d * 0.11).toFixed(1)}px ${c}`, color: '#F2F2F3' }
        : { background: hex, boxShadow: `inset 0 0 0 1px rgb(255 255 255 / 0.34)${state === 'flashed' && !detail ? ', 0 0 0 1px #F2F2F3' : ''}`, color: gradeInk(hex) };
  const body = (
    <span data-mark className="relative grid place-items-center rounded-full" style={{ width: size, height: size, ...style }}>
      {detail && <span className="text-[9.5px] leading-none font-semibold tabular-nums">{gradeOf(climb)}</span>}
      {state === 'flashed' && d >= 12 && (
        <span className="absolute grid place-items-center rounded-full bg-[#F2F2F3] text-[#121214]" style={{ width: d * 0.5, height: d * 0.5, right: -d * 0.16, top: -d * 0.16 }}>
          <RemixIcon name="flash" className="size-[72%]" />
        </span>
      )}
      {open && <span className="absolute rounded-full" style={{ inset: -4, boxShadow: '0 0 0 1.5px #F2F2F3' }} />}
    </span>
  );
  return (
    <div
      data-chip-wall={detail ? wallId : undefined}
      data-climb-id={climb.id}
      data-state={state}
      className={`absolute grid place-items-center rounded-full ${detail ? 'pointer-events-auto cursor-pointer' : ''}`}
      style={{ left: x - hit, top: y - hit, width: hit * 2, height: hit * 2, zIndex: solid ? 2 : state === 'tried' ? 1 : 0, opacity: hot ? 0 : 1 }}
    >
      {pulse > 0 ? (
        <motion.span key={pulse} className="grid place-items-center" initial={{ scale: 1.7 }} animate={{ scale: 1 }} transition={SPRING}>
          {body}
        </motion.span>
      ) : (
        body
      )}
    </div>
  );
});

// ----- the small glass panels -----

/** Where a panel goes: beside a mark, or above (else below) a place. Sizes are close estimates, enough to keep it on screen. */
function panelBox(anchor: Pt, size: [number, number], side: 'beside' | 'above'): { left: number; top: number; w: number; h: number; origin: string } {
  const [w, h] = side === 'beside' ? [172, 148] : [196, 150];
  const gap = side === 'beside' ? 20 : 34;
  if (side === 'beside') {
    const right = anchor[0] + gap + w <= size[0] - 10;
    const left = right ? anchor[0] + gap : anchor[0] - gap - w;
    const top = Math.min(size[1] - h - 14, Math.max(14, anchor[1] - h / 2));
    return { left, top, w, h, origin: `${right ? 0 : 100}% ${Math.round(((anchor[1] - top) / h) * 100)}%` };
  }
  const up = anchor[1] - gap - h >= 14;
  const left = Math.min(size[0] - w - 10, Math.max(10, anchor[0] - w / 2));
  const top = up ? anchor[1] - gap - h : anchor[1] + gap;
  return { left, top, w, h, origin: `${Math.round(((anchor[0] - left) / w) * 100)}% ${up ? 100 : 0}%` };
}

function Glass({ name, anchor, size, side, children }: { name: string; anchor: Pt; size: [number, number]; side: 'beside' | 'above'; children: ReactNode }) {
  const { left, top, w, h, origin } = panelBox(anchor, size, side);
  return (
    <motion.div
      data-panel={name}
      className="vekt-petal-glass pointer-events-auto absolute flex flex-col justify-center gap-1.5 rounded-[20px] px-4 py-3.5 text-fg"
      style={{ left, top, width: w, minHeight: side === 'above' ? h : undefined, transformOrigin: origin, zIndex: 10 }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, y: 10, transition: { duration: 0.14 } }}
      transition={UNFOLD}
    >
      {children}
    </motion.div>
  );
}

const Row = ({ a, b }: { a: string; b: string | number }) => (
  <div className="flex items-baseline justify-between gap-3 text-[15px] leading-[1.35]">
    <span>{a}</span>
    <span className="font-semibold tabular-nums">{b}</span>
  </div>
);

function ClimbPanel({ climb, log }: { climb: GymClimb; log: Log }) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <GradeSquircle grade={gradeOf(climb)} hold={climb.holdColor} hold2={climb.holdColor2} />
        <span className="text-[15px] font-semibold">{holdName(climb.holdColor)}</span>
      </div>
      <div className="flex items-center gap-1.5 text-[15px]">
        {log.state === 'flashed' && <RemixIcon name="flash" className="size-4" />}
        {log.state === 'sent' && <RemixIcon name="check" className="size-4" />}
        <span data-panel-state>{STATE_WORD[log.state]}</span>
      </div>
      <div className="text-[13px] text-fg-muted">{log.tries === 0 ? 'No tries yet' : `${log.tries} ${log.tries === 1 ? 'try' : 'tries'}`}</div>
      <div className="text-[13px] text-fg-muted">{WALL.get(climb.wallId)?.name}</div>
      <div className="text-[13px] font-semibold">Hold it to log</div>
    </>
  );
}

function PlacePanel({ id, today }: { id: PlaceId; today: { minutes: number; sends: number; walls: string[] } }) {
  if (id === 'you')
    return (
      <>
        <div className="text-[17px] leading-tight font-semibold">{ME.name}</div>
        <div className="mb-0.5 text-[13px] text-fg-muted">Level {ME.level}</div>
        {ME.skills.map(([a, b]) => (
          <Row key={a} a={a} b={b} />
        ))}
      </>
    );
  if (id === 'crew')
    return (
      <>
        <div className="mb-0.5 text-[13px] text-fg-muted">Sends this week</div>
        {CREW.map(([a, b]) => (
          <Row key={a} a={a} b={b} />
        ))}
      </>
    );
  return (
    <>
      <Row a="Session" b={`${today.minutes} min`} />
      <Row a="Sends" b={today.sends} />
      <div className="text-[13px] leading-[1.35] text-fg-muted">{today.walls.join(', ')}</div>
    </>
  );
}

/** How much of `a` lies over `b`, px². */
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const LABEL_H = 30;
const labelWidth = (name: string) => Math.max(64, name.length * 7.4 + 12);
/** The spot for a label near `box` (above it, below it, or to a side) that covers the least of what is already there. */
function placeLabel(box: Box, w: number, taken: Box[], size: [number, number]): Pt {
  const [x0, y0, x1, y1] = box;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const h = LABEL_H;
  const spots: Pt[] = [[cx, y0 - 16], [cx, y1 + 18], [x0 + w / 2, y0 - 16], [x1 - w / 2, y0 - 16], [x1 + w / 2 + 6, cy], [x0 - w / 2 - 6, cy], [cx, y0 - 38], [x0 + w / 2, y1 + 18], [x1 - w / 2, y1 + 18]];
  let best = spots[0]!;
  let least = Infinity;
  spots.forEach(([px, py], i) => {
    const x = Math.min(size[0] - w / 2 - 4, Math.max(w / 2 + 4, px));
    const y = Math.min(size[1] - h / 2 - 4, Math.max(h / 2 + 4, py));
    const r: Box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    // Earlier spots win ties: above the wall is where a name is looked for first.
    const cost = taken.reduce((n, t) => n + overlap(r, t), 0) + i * 12 + (Math.abs(x - px) + Math.abs(y - py)) * 20;
    if (cost < least) [best, least] = [[x, y], cost];
  });
  return best;
}

// ----- the layer over the walls -----

function Overlay({ scene, logs, pulse, hot, panel, moving, today }: { scene: WorldScene; logs: Logs; pulse: { id: string; seq: number } | null; hot: string | null; panel: Panel; moving: boolean; today: { minutes: number; sends: number; walls: string[] } }) {
  const { view, size, minK, walls, angle, turning } = scene;
  const zoom = minK > 0 ? view.k / minK : 1;
  // A mark's size follows the map's scale, so neighbours on a wall (about 8 plan units apart) crowd each other as
  // little as they can: a speck with the whole gym on a phone, a 24 px disc with its grade once a wall fills the screen.
  const d = Math.min(24, Math.max(5.5, view.k * MARK_PER_K));
  const detail = d >= 19;
  // Wall pieces get their own names only once a piece is wide enough on screen for one.
  const pieces = view.k >= 1.1;
  /** The camera has come in from the whole-gym view: the places show at full size, with their names. */
  const near = zoom >= 1.4;

  const marks = useMemo<Placed[]>(
    () =>
      walls.flatMap((w) =>
        // Pins pair with the wall's whole climb list in spatial order; ungraded climbs drop out afterwards.
        (BY_WALL.get(w.id) ?? []).flatMap((climb, i) => {
          const pin = w.iso.pins[i];
          return pin && graded(climb) ? [{ climb, wallId: w.id, at: toScreen(view, pin) }] : [];
        }),
      ),
    [walls, view],
  );
  const radii = useMemo(() => (detail ? hitRadii(marks.map((m) => m.at)).map((r) => Math.max(r, d / 2)) : null), [marks, detail, d]);
  const counts = useMemo(() => {
    const m = new Map<string, [number, number]>();
    for (const w of walls) {
      const list = (BY_WALL.get(w.id) ?? []).filter(graded);
      m.set(w.id, [list.filter((c) => DONE(logs[c.id])).length, list.length]);
    }
    return m;
  }, [walls, logs]);

  const places = useMemo(() => {
    const at = project({ angle });
    return PLACES.map((p) => ({ ...p, at: toScreen(view, at(p.plan[0], p.plan[1])) }));
  }, [angle, view]);

  // Far out, one name per structure (Comp Wall, Arch); close in, one per wall piece. Each goes where it covers least.
  const labels = useMemo(() => {
    const box = (b: Box): Box => [...toScreen(view, [b[0], b[1]]), ...toScreen(view, [b[2], b[3]])] as Box;
    const onScreen = (b: Box) => b[2] > 20 && b[0] < size[0] - 20 && b[3] > 40 && b[1] < size[1] - 40;
    const half = Math.max(4, d / 2);
    const placeBoxes = places.map((p): Box => [p.at[0] - 24, p.at[1] - 24, p.at[0] + 24, p.at[1] + (near ? 36 : 24)]);
    const taken: Box[] = [...marks.map((m): Box => [m.at[0] - half, m.at[1] - half, m.at[0] + half, m.at[1] + half]), ...placeBoxes];
    const groups = new Map<string, GymWall[]>();
    for (const w of walls) {
      const key = pieces ? w.id : STRUCTURE.get(w.id)!;
      groups.set(key, [...(groups.get(key) ?? []), w]);
    }
    // The walls themselves are in the way too: a name goes on the floor beside its wall.
    taken.push(...walls.map((w) => box(w.iso.bbox as Box)));
    return [...groups].flatMap(([key, list]) => {
      const boxes = list.map((w) => box(w.iso.bbox as Box));
      const around: Box = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
      const sum = list.reduce<[number, number]>((n, w) => [n[0] + counts.get(w.id)![0], n[1] + counts.get(w.id)![1]], [0, 0]);
      if (sum[1] === 0 || !onScreen(around)) return [];
      const name = pieces ? list[0]!.name : key;
      const lw = labelWidth(name);
      const at = placeLabel(around, lw, taken, size);
      const mine: Box = [at[0] - lw / 2, at[1] - LABEL_H / 2, at[0] + lw / 2, at[1] + LABEL_H / 2];
      // A name that would still sit under a place is left out: the place is the thing to tap there.
      if (placeBoxes.some((b) => overlap(mine, b) > 0)) return [];
      taken.push(mine);
      return [{ key, wallId: pieces ? key : null, name, done: sum[0], total: sum[1], at, box: mine }];
    });
  }, [pieces, near, walls, counts, view, size, marks, places, d]);

  const open = !moving && !turning ? panel : null;
  const openMark = open?.kind === 'climb' ? marks.find((m) => m.climb.id === open.id) : undefined;
  const openPlace = open?.kind === 'place' ? places.find((p) => p.id === open.id) : undefined;

  // An open panel takes the names under it off the map, so nothing shows through the glass.
  const cover = openMark ? panelBox(openMark.at, size, 'beside') : openPlace ? panelBox(openPlace.at, size, 'above') : null;
  const coverBox: Box | null = cover ? [cover.left - 6, cover.top - 6, cover.left + cover.w + 6, cover.top + cover.h + 6] : null;
  const shownLabels = coverBox ? labels.filter((l) => overlap(l.box, coverBox) === 0) : labels;

  if (turning) return null;
  return (
    <div data-world-overlay data-zoom={detail ? 'wall' : 'gym'} className="absolute inset-0">
      <div data-marks>
        {marks.map((m, i) => (
          <Mark key={m.climb.id} climb={m.climb} wallId={m.wallId} x={m.at[0]} y={m.at[1]} d={d} hit={radii ? radii[i]! : d / 2} log={logs[m.climb.id] ?? NONE} pulse={pulse?.id === m.climb.id ? pulse.seq : 0} hot={hot === m.climb.id} open={openMark?.climb.id === m.climb.id} />
        ))}
      </div>
      {shownLabels.map((l) => (
        <div
          key={l.key}
          data-label={l.key}
          data-wall-label={l.wallId ?? undefined}
          data-structure={l.wallId ? undefined : l.name}
          data-wall-count={`${l.done}/${l.total}`}
          className="pointer-events-auto absolute flex min-h-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center px-2 text-center whitespace-nowrap"
          style={{ left: l.at[0], top: l.at[1], textShadow: HALO, zIndex: 5 }}
        >
          <span className="text-[12px] leading-[1.15] font-semibold text-fg">{l.name}</span>
          <span className="flex gap-[3px] text-[11px] leading-[1.2] text-fg-muted tabular-nums">
            <motion.span key={l.done} className="font-semibold text-fg" initial={{ y: 7, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={SPRING}>
              {l.done}
            </motion.span>
            of {l.total}
          </span>
        </div>
      ))}
      {places.map((p) => (
        // A 44 px touch target; the disc itself is smaller while the whole gym is in view, so it covers no wall.
        <div key={p.id} data-place={p.id} className="pointer-events-auto absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center" style={{ left: p.at[0], top: p.at[1], zIndex: 6 }}>
          <span className={`vekt-petal-glass grid place-items-center rounded-full text-fg ${near ? 'size-11' : 'size-8'} ${p.id === 'you' ? (near ? 'text-[17px]' : 'text-[14px]') : ''}`}>
            {placeIcon(p.id, p.id === 'you' ? 'size-6' : near ? 'size-[22px]' : 'size-[17px]')}
          </span>
          {near && (
            <span className="absolute top-full mt-0.5 text-[11px] leading-none font-semibold text-fg" style={{ textShadow: HALO }}>
              {p.name}
            </span>
          )}
        </div>
      ))}
      <AnimatePresence>
        {openMark && open?.kind === 'climb' && (
          <Glass key={`climb-${open.id}`} name="climb" anchor={openMark.at} size={size} side="beside">
            <ClimbPanel climb={openMark.climb} log={logs[open.id] ?? NONE} />
          </Glass>
        )}
        {openPlace && open?.kind === 'place' && (
          <Glass key={`place-${open.id}`} name={open.id} anchor={openPlace.at} size={size} side="above">
            <PlacePanel id={open.id} today={today} />
          </Glass>
        )}
      </AnimatePresence>
    </div>
  );
}

// ----- the screen -----

const tapTarget = (el: Element | null): string | null => {
  if (!el) return null;
  if (el.closest('[data-panel]')) return 'panel';
  const chip = el.closest('[data-chip-wall]');
  if (chip) return `climb:${chip.getAttribute('data-climb-id')}`;
  const place = el.closest('[data-place]');
  if (place) return `place:${place.getAttribute('data-place')}`;
  const label = el.closest('[data-label]');
  if (label) return label.hasAttribute('data-wall-label') ? `wall:${label.getAttribute('data-wall-label')}` : `structure:${label.getAttribute('data-structure')}`;
  const wall = el.closest('[data-wall-id]')?.getAttribute('data-wall-id') ?? el.closest('[data-zone-of]')?.getAttribute('data-zone-of');
  return wall ? `wall:${wall}` : null;
};

export function WorldScreen() {
  // The prototype is dark whatever the phone is set to; the app's own theme comes back on the way out.
  useEffect(() => {
    const root = document.documentElement;
    const was = root.dataset.theme;
    root.dataset.theme = 'dark';
    return () => {
      if (was) root.dataset.theme = was;
    };
  }, []);

  const [logs, setLogs] = useState<Logs>(initialLogs);
  const [panel, setPanel] = useState<Panel>(null);
  const [moving, setMoving] = useState(false);
  // The controls step aside while the map is in the hand, and come back 300 ms after it stops (as a video player's do).
  const [calm, setCalm] = useState(true);
  const [away, setAway] = useState(false);
  const calmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const landing = useRef(false);
  const onMoving = useCallback((m: boolean, isAway: boolean) => {
    setMoving(m);
    clearTimeout(calmTimer.current);
    if (m) return setCalm(false);
    setAway(isAway);
    if (landing.current) buzz();
    landing.current = false;
    calmTimer.current = setTimeout(() => setCalm(true), 300);
  }, []);
  useEffect(() => () => clearTimeout(calmTimer.current), []);
  /** A glide is about to start: the controls go now, not a frame later when the camera first moves. */
  const stir = () => {
    clearTimeout(calmTimer.current);
    setCalm(false);
  };
  const [pulse, setPulse] = useState<{ id: string; seq: number } | null>(null);
  const [session, setSession] = useState<{ sends: number; walls: string[] }>({ sends: 0, walls: [] });
  const [started] = useState(() => Date.now());
  const api = useRef<WorldApi>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const panelRef = useRef(panel);
  panelRef.current = panel;

  const screen = (): [number, number] => {
    const r = layerRef.current?.getBoundingClientRect();
    return [r?.width ?? window.innerWidth, r?.height ?? window.innerHeight];
  };
  const goPlace = useCallback((id: PlaceId) => {
    const [w, h] = screen();
    stir();
    setPanel({ kind: 'place', id });
    landing.current = true;
    api.current?.toPlan(PLACES.find((p) => p.id === id)!.plan, [w / 2, h * 0.62], 1.7);
  }, []);
  const goWalls = useCallback((list: GymWall[]) => {
    const [w, h] = screen();
    stir();
    setPanel(null);
    // One wall always comes close enough for its grades to show and its marks to be held.
    api.current?.toWalls(list, [14, 92, w - 14, h - 124], list.length === 1 ? GRADES_AT : 0);
  }, []);

  const onPick = useCallback((action: PetalAction, climb: MapLogClimb) => {
    const was = logsRef.current[climb.id] ?? NONE;
    const state: MarkState = action === 'flash' ? 'flashed' : action === 'send' ? (was.state === 'flashed' ? 'flashed' : 'sent') : DONE(was) ? was.state : 'tried';
    const next = { state, tries: was.tries + 1 };
    setLogs((l) => {
      const out = { ...l, [climb.id]: next };
      try {
        const mine = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Logs;
        localStorage.setItem(STORE, JSON.stringify({ ...mine, [climb.id]: next }));
      } catch {
        /* storage blocked: the log lasts until reload */
      }
      return out;
    });
    buzz();
    setPulse((p) => ({ id: climb.id, seq: (p?.seq ?? 0) + 1 }));
    setSession((s) => ({ sends: s.sends + (action !== 'try' && !DONE(was) ? 1 : 0), walls: s.walls.includes(climb.wallName) ? s.walls : [...s.walls, climb.wallName] }));
  }, []);

  const holdMenu = useHoldMenu({
    layerRef,
    side: 1,
    climbOf: (id, wallId) => {
      const c = CLIMB.get(id);
      return c ? { id, wallId, wallName: WALL.get(wallId)?.name ?? '', grade: gradeOf(c), hold: c.holdColor, hold2: c.holdColor2 } : null;
    },
    canFlash: (id) => (logsRef.current[id] ?? NONE).tries === 0,
    canLog: true,
    onPick,
    onBlocked: () => {},
  });

  // The floor's own hold menu: the same petals, three places on them.
  const [placeMenu, setPlaceMenu] = useState<{ menu: PlaceMenu | null; hover: number | null }>({ menu: null, hover: null });
  const placeRef = useRef(placeMenu);
  placeRef.current = placeMenu;
  const held = useRef<'climb' | 'floor' | null>(null);
  const downAt = useRef<Pt>([0, 0]);
  const pickPlace = (at: Pt): number | null => {
    const { menu } = placeRef.current;
    const r = layerRef.current?.getBoundingClientRect();
    if (!menu || !r) return null;
    return pickPetal([at[0] - r.left - menu.origin[0], at[1] - r.top - menu.origin[1]], menu.layout.petals.map((p) => p.centre), [true, true, true]);
  };
  const holdOpts = useMemo(
    () => ({
      // A mark, or the bare floor (not a wall, a label, a place or a panel).
      // A mark, or the bare floor (not a wall, a label, a place or a panel). The floor is judged by what is drawn under
      // the finger, not by the event's target: Chrome hands a touch near a wall to the wall (it is a button), and a
      // hold beside a wall is still a hold on the floor.
      target: (el: Element | null) => {
        const chip = el?.closest('[data-chip-wall]');
        if (chip) return chip;
        const under = document.elementFromPoint(downAt.current[0], downAt.current[1]) ?? el;
        return under && !under.closest('[data-wall-id],[data-label],[data-place],[data-panel]') ? under.closest('[data-map-viewport]') : null;
      },
      onOpen: (el: Element, at: Pt) => {
        setPanel(null);
        if (el.hasAttribute('data-climb-id')) {
          held.current = 'climb';
          holdMenu.hold.onOpen(el.getAttribute('data-climb-id')!, el.getAttribute('data-chip-wall')!, el.querySelector('[data-mark]')!.getBoundingClientRect(), at);
          return;
        }
        const r = layerRef.current?.getBoundingClientRect();
        if (!r) return;
        held.current = 'floor';
        const origin: Pt = [at[0] - r.left, at[1] - r.top];
        pressFeedback('tick');
        setPlaceMenu({ menu: { origin, layout: petalLayout(origin, [r.width, r.height], 1) }, hover: null });
      },
      onMove: (at: Pt) => {
        if (held.current === 'climb') return holdMenu.hold.onMove(at);
        const hover = pickPlace(at);
        if (hover === placeRef.current.hover) return;
        if (hover !== null) pressFeedback('tick');
        setPlaceMenu((m) => ({ ...m, hover }));
      },
      onEnd: (at: Pt | null) => {
        const was = held.current;
        held.current = null;
        if (was === 'climb') return holdMenu.hold.onEnd(at);
        const picked = at ? pickPlace(at) : null;
        setPlaceMenu({ menu: null, hover: null });
        if (picked === null) return;
        buzz();
        goPlace(PETAL_PLACES[picked]!.id as PlaceId);
      },
    }),
    [holdMenu.hold, goPlace],
  );

  const onTap = useCallback(
    (id: string | null) => {
      if (id === 'panel') return;
      if (id?.startsWith('climb:')) {
        const climbId = id.slice(6);
        pressFeedback('tick');
        return setPanel((p) => (p?.kind === 'climb' && p.id === climbId ? null : { kind: 'climb', id: climbId }));
      }
      if (id?.startsWith('place:')) {
        pressFeedback('tick');
        const place = id.slice(6) as PlaceId;
        return panelRef.current?.kind === 'place' && panelRef.current.id === place ? setPanel(null) : goPlace(place);
      }
      // A tap anywhere else folds an open panel and does nothing more.
      if (panelRef.current) return setPanel(null);
      if (id?.startsWith('wall:')) {
        const wall = WALL.get(id.slice(5));
        if (wall) {
          pressFeedback('tick');
          goWalls([wall]);
        }
      } else if (id?.startsWith('structure:')) {
        pressFeedback('tick');
        goWalls(PAYLOAD.walls.filter((w) => STRUCTURE.get(w.id) === id.slice(10)));
      }
    },
    [goPlace, goWalls],
  );

  const today = useMemo(
    () => ({ minutes: 48 + Math.floor((Date.now() - started) / 60000), sends: 5 + session.sends, walls: session.walls.length > 0 ? session.walls.slice(-3) : ['Comp Wall 15', 'Arch'] }),
    [session, started, panel],
  );

  return (
    <div data-world data-moving={moving || undefined} className="vekt-petals fixed inset-0 overflow-hidden bg-bg text-fg" onPointerDownCapture={(e) => (downAt.current = [e.clientX, e.clientY])}
      // A tapped wall would take keyboard focus and draw its focus ring; this screen is touch only.
      onFocusCapture={(e) => e.target instanceof SVGElement && e.target.blur()}
    >
      <WorldMap payload={PAYLOAD} places={PLACE_PLANS} holdOpts={holdOpts} tapTarget={tapTarget} onTap={onTap} onMoving={onMoving} api={api}>
        {(scene) => (
          <Overlay scene={scene} logs={logs} pulse={pulse} hot={holdMenu.hotClimbId} panel={panel} moving={!calm} today={today} />
        )}
      </WorldMap>
      <Control kind={!calm ? null : panel ? 'close' : away ? 'back' : null} onClose={() => setPanel(null)} onHome={() => { stir(); api.current?.home(); }} />
      <div ref={layerRef} data-hold-layer className="pointer-events-none absolute inset-0 z-40">
        <PetalMenu menu={holdMenu.menu} hover={holdMenu.hover} />
        <PlacePetals menu={placeMenu.menu} hover={placeMenu.hover} items={PETAL_PLACES} />
      </div>
    </div>
  );
}

/**
 * The one pinned control, and only when there is something for it to do: nothing at the whole-gym view, "back out"
 * once the camera has left it, "close" while a panel is open. It slides away while the map is moving.
 */
function Control({ kind, onClose, onHome }: { kind: 'back' | 'close' | null; onClose: () => void; onHome: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[max(22px,env(safe-area-inset-bottom))] z-30 grid place-items-center">
      <AnimatePresence mode="popLayout">
        {kind && (
          <motion.button
            key={kind}
            type="button"
            data-control={kind}
            aria-label={kind === 'back' ? 'Whole gym' : 'Close'}
            className="vekt-petal-glass pointer-events-auto grid size-12 cursor-pointer place-items-center rounded-full text-fg"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18, transition: { duration: 0.14 } }}
            transition={UNFOLD}
            onClick={kind === 'back' ? onHome : onClose}
          >
            <RemixIcon name={kind === 'back' ? 'fit' : 'close'} className={kind === 'back' ? 'size-[22px]' : 'size-5'} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
