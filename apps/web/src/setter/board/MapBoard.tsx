// The setting day as the map (docs/plan/setter-map-board.md; the flow is round 4 A, owner 2026-12-15). Today's walls are
// lit and each one's boulders sit in one row on its wall line, cut into sections. Tap a wall to open it: a long wall opens
// close enough for every grade to read, on your section (else its start), and you drag along it. Under each section is
// who holds it: tap "Open" to take it, "You" to give it back. Tap a boulder for its panel: grade buttons, colour taps and
// Finished. Hold a boulder and drag it onto another to swap the two (useLift). Nothing is ever written in words on the board: a refused write shakes the chip and the day is read again. The
// writes are the board's own routes (claim, release, take, pair, finished); the day re-reads itself every 4 s
// (useSetterDay), so what one setter does shows on everyone's phone.
// The controls sit in the shell's corners (owner 2026-12-17, corner buttons): top left, under the gym chip, the wall chip
// ("Comp Wall 17 ▾ / 0 of 15 placed", or the day with nothing open), whose menu switches between the day's zones and
// holds the day, Plan a day and the wall page; top right the pink Publish, with the views stack under it (Map, Wall,
// Setters, Tags). Nothing sits over the bottom of the map but the grade panel of a picked boulder.
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useMemo, useRef, useState } from 'react';
import { projector } from '@vekt/geometry';
import { SETTER_STATUS, SetterDaySchema, type SetterClimb, type SetterDay, type SetterFloor, type SetterRole, type SetterRopes } from '@vekt/shared';
import { ask } from '../../design/confirm';
import { GlassMenu, boxOf, type Box as MenuBox, type GlassMenuItem } from '../../design/GlassMenu';
import { pressFeedback } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { liveAttrs, planAt3, type Anchor } from '../../map/liveOverlay';
import { toScreen } from '../../map/model';
import { KEYS, SetterError, call, wallLabel } from '../api';
import { useGymTags } from '../apiTags';
import { Corner, CornerStack, PinkPill, WallChip, useCornerTop } from '../Corners';
import { notSetLine } from '../wallList';
import { SettersView } from '../zone/SettersTab';
import { WallTab } from '../zone/StatsTab';
import { TagsView } from '../zone/TagsTab';
import { setterCards, tagCounts } from '../zone/tabData';
import { dayTitle } from '../assignment';
import { kindOf } from '../apiRopes';
import { NotReadyError, publishFinishedWall, publishWall } from '../apiPublish';
import { changePair, markFinished, swapClimbs } from '../apiSwaps';
import { spotOnWall } from '../GradeDots';
import { GymFloorMap, type Stood } from '../GymFloorMap';
import type { Box } from '../gymFit';
import { GradePanel } from './GradePanel';
import { leftOverRows, resetRows, useResetPlan } from './ResetPlan';
import { markInk, markPaint } from '../Swatch';
import { finishedIn, initialsOf, isDark, placedIn, sectionsOf, slotFor, spotKey, spotsOf, toGiveBack, trayColors, type DayWall, type Spot } from './mapSpots';
import { fillFor, ON_ACCENT } from '../../climbsheet/zoneTint';
import { liftTarget, useLift } from './useLift';
import { readyToPublish, todayWalls, wallState, whiteboard } from './whiteboard';
import { dropsOn, groupOf, stripZones } from './zoneGroup';
import { usePlasticAccess, type PlasticAccess } from '../plastic/apiPlastic';

/** A chip's height on screen at its largest, px; it is 1.55 times as wide, as the climber map's marks are. */
const SPOT_H = 20;
const SPOT_W = Math.round(SPOT_H * 1.55);
/** The narrowest chip an opened wall shows (r4: below it the wall opens on your section and you drag along). */
const CHIP = 24;
/** The map's own margin round a wall it frames (GymMap's PAD). */
const PAD = 24;
const SCREEN = '#121214';
/** The ring of a chip whose boulder couldn't be placed: the pick stays on it until another tap places it. */
const FAILED = '#FF5A4E';
/** The rest of the gym, under a darker screen than the other setter maps': only today's walls (or the opened one) read. */
const DIM = 0.78;
/** How far down the corner's two chips reach from the corner's top (Corners useCornerTop), px, with a little room under them. */
const UNDER_CHIPS = 106;
/** Today's walls fill the map, clear of the gym chip and the wall chip under it, top left (`top`: the corner's top). */
const focusInset = (top: number): [number, number, number, number] => [24, top + UNDER_CHIPS, 24, 40];
/** An opened wall: framed whole and centred in the free space (owner 2026-12-17, mock B), clear of the chips and of the views stack on the right. */
const zoneInset = (top: number): [number, number, number, number] => [16, top + UNDER_CHIPS, 80, 40];
/** Where section labels may sit: this far in from each edge (left, top, right, bottom). */
const labelClear = (top: number): [number, number, number, number] => [12, top + UNDER_CHIPS, 64, 24];
/** The smallest chip drawn, px high: the narrowest chip an opened wall is framed for (CHIP wide), still big enough for "V13". */
export const PILL_MIN_H = Math.round(CHIP / 1.55);

/** What was tapped on a chip and isn't read back from the server yet: a draft grade, or a write on its way; `failed`: a boulder placed here was refused, and the pick stays for another tap. */
export type Local = { grade?: number | null; colorId?: string | null; done?: boolean; failed?: true };
export type Shown = { grade: number | null; colorId: string | null; done: boolean };

/** What a chip shows: the saved boulder, with anything tapped on it since over it. */
export const shownOf = (s: Spot, local?: Local): Shown => ({
  grade: local?.grade !== undefined ? local.grade : (s.climb?.grade ?? null),
  colorId: local?.colorId !== undefined ? local.colorId : (s.climb?.colorId ?? null),
  done: local?.done ?? (!!s.climb && s.climb.status >= SETTER_STATUS.COMPLETE),
});

/** Drops a chip's local values: those of one write (`mine`) once it is read back, unless newer ones were tapped since; all of them when `mine` is left out. */
export function settleLocal(local: Record<string, Local>, k: string, mine?: Local): Record<string, Local> {
  if (!(k in local) || (mine && local[k] !== mine)) return local;
  const { [k]: _gone, ...rest } = local;
  return rest;
}

/** A refusal from the server (or the board's own check before a write): the chip shakes and nothing is logged. */
const refused = (e: unknown) => e instanceof SetterError || e instanceof NotReadyError;

/** One write: on a refusal `onFail` (the chip shakes, its local values go), and either way the day is read again. No words. Anything that isn't a refusal is a bug: it is logged, and the chip still shakes. */
export async function commit(work: () => Promise<void>, h: { onFail: (e?: unknown) => void; refresh: () => Promise<unknown> }): Promise<void> {
  try {
    await work();
  } catch (e) {
    if (!refused(e)) console.error(e);
    h.onFail(e);
  }
  await h.refresh().catch(() => undefined);
}

/**
 * A chip's writes in a row. Each goes out at the boulder's version the setter saw when tapping, or, behind another write
 * of the same chip, at the version that write left: a change someone else made meanwhile is refused as stale, never
 * written over. Once one is refused, the chip's writes tapped before that are dropped.
 */
export type Chain = { epoch: number; pending: number; version: number | null };
export type Ticket = { epoch: number; version: number | null | 'chain' };
export const newChain = (): Chain => ({ epoch: 0, pending: 0, version: null });

/** A tap on the chip: `seen` is the boulder's version on screen (null for an empty place). */
export function ticketFor(c: Chain, seen: number | null): Ticket {
  const t: Ticket = { epoch: c.epoch, version: c.pending > 0 ? 'chain' : seen };
  c.pending++;
  return t;
}

/** Runs one queued write: `work` gets the version to send and answers the version it leaves. */
export async function runTicket(
  c: Chain,
  t: Ticket,
  work: (version: number | null) => Promise<number | null>,
  h: { onFail: () => void; refresh: () => Promise<unknown> },
): Promise<'done' | 'failed' | 'dropped'> {
  if (t.epoch !== c.epoch) return 'dropped';
  const version = t.version === 'chain' ? c.version : t.version;
  let failed = false;
  await commit(
    async () => {
      c.version = await work(version);
    },
    {
      onFail: () => {
        failed = true;
        c.epoch++;
        c.pending = 0;
        h.onFail();
      },
      refresh: h.refresh,
    },
  );
  // Out of line only once the day is read again: a tap before that goes out at the version this write left, not at the
  // one still in the cache (which the server would refuse as stale).
  if (!failed) c.pending--;
  return failed ? 'failed' : 'done';
}

/**
 * One write of two chips (a swap): queued in both chips' chains. It is dropped if either chain was refused since it was
 * queued (the other chain gets its place in line back); refused, both chains drop what was queued behind it.
 */
export async function runPair(
  pair: readonly (readonly [Chain, Ticket])[],
  work: (versions: (number | null)[]) => Promise<[number, number]>,
  h: { onFail: () => void; refresh: () => Promise<unknown> },
): Promise<'done' | 'failed' | 'dropped'> {
  if (pair.some(([c, t]) => t.epoch !== c.epoch)) {
    for (const [c, t] of pair) if (t.epoch === c.epoch) c.pending--;
    return 'dropped';
  }
  const versions = pair.map(([c, t]) => (t.version === 'chain' ? c.version : t.version));
  let failed = false;
  await commit(
    async () => {
      const after = await work(versions);
      pair.forEach(([c], i) => (c.version = after[i]!));
    },
    {
      onFail: () => {
        failed = true;
        for (const [c] of pair) {
          c.epoch++;
          c.pending = 0;
        }
        h.onFail();
      },
      refresh: h.refresh,
    },
  );
  // As runTicket: out of line only once the day is read again.
  if (!failed) for (const [c] of pair) c.pending--;
  return failed ? 'failed' : 'done';
}

/** What a pair write talks to: the day as it stands now, the server's take (of a pool slot into the chip's place) and pair, and a fresh read of the day. */
export type PairIO = {
  now: () => { w: DayWall | undefined; climb: SetterClimb | null };
  take: (slotId: string) => Promise<SetterClimb | null>;
  pair: (climbId: string, b: Parameters<typeof changePair>[1]) => Promise<SetterClimb>;
  reread: () => Promise<unknown>;
};

/**
 * Writes a chip's grade and colour (`mine`) at `version` (null: the place was empty when tapped) and answers the version
 * it leaves. An empty place first takes a slot of the plan (slotFor its grade); if another setter got that slot first
 * (409 taken), it tries the next slot once. A colour picked before any grade sends no grade: the slot's planned grade is
 * not the setter's, so the boulder has none until one is picked.
 */
export async function pairWork(mine: Local, version: number | null, io: PairIO): Promise<number | null> {
  let { w, climb } = io.now();
  let grade = mine.grade;
  if (version === null) {
    // An empty place when tapped: if a boulder has landed there since, that tap was about something else.
    if (climb) throw new SetterError(409, 'placed_meanwhile');
    if (!w || mine.colorId == null) return null;
    const lost = new Set<string>();
    for (;;) {
      const slot = slotFor(w, mine.grade ?? null, lost);
      if (!slot) throw new SetterError(409, 'nothing_left');
      try {
        climb = await io.take(slot.id);
        break;
      } catch (e) {
        if (lost.size > 0 || !(e instanceof SetterError && e.code === 'taken')) throw e;
        lost.add(slot.id);
        await io.reread().catch(() => undefined);
        w = io.now().w ?? w;
      }
    }
    if (!climb) throw new SetterError(409, 'not_placed');
    version = climb.version;
    grade ??= null;
  } else if (!climb) throw new SetterError(409, 'stale');
  const colorId = mine.colorId ?? climb.colorId;
  if (colorId == null) return version;
  return (await io.pair(climb.id, { version, colorId, grade: grade !== undefined ? grade : climb.grade })).version;
}

/** Whether a tap moves the selection to your next spot: only when it gives a boulder still missing its grade or colour both. Re-grading or re-colouring one stays on it. */
export const completes = (before: Shown, after: Shown): boolean => (before.grade == null || before.colorId == null) && after.grade != null && after.colorId != null;

/** Your next spot along the wall (after `from`, then round from the start) still missing a grade or a colour; null when there is none. */
export function nextSpot(spots: Spot[], from: string, me: string, shown: (s: Spot) => Shown): string | null {
  const i = spots.findIndex((s) => spotKey(s) === from);
  const open = (s: Spot) => {
    if (s.holder !== me || spotKey(s) === from) return false;
    const sh = shown(s);
    return sh.grade == null || sh.colorId == null;
  };
  const next = spots.slice(i + 1).find(open) ?? spots.slice(0, Math.max(0, i)).find(open);
  return next ? spotKey(next) : null;
}

/**
 * Whether section `n` of wall `w` holds a finished boulder, as the server last said or as tapped here and not written yet
 * (`shown`): such a section is never given back (a give-back would clear its boulders' finished).
 */
export const holdsFinished = (w: DayWall, n: number, spots: Spot[], shown: (s: Spot) => Shown): boolean =>
  finishedIn(w, n) || spots.some((s) => s.wallId === w.id && s.stretch === n && shown(s).done);

/** The question before a section with `n` boulders in it goes back to the pool. */
export const giveBackAsk = (n: number): string => `Give back this section? ${n === 1 ? 'Its boulder goes' : `Its ${n} boulders go`} back to the pool.`;

/** A chip can be selected (its grade panel opened) only on a wall still being set; on a wall that is up, `k` gives way to nothing. */
export const selectionOn = (w: DayWall | undefined, k: string | null): string | null => (w?.set?.status === 'pending' ? k : null);

/** A boulder that can be swapped now: placed, on the open wall, on a set not yet up, and with no write or draft of its own on the way (`busy`). */
export const swappableOn = (s: Spot, zone: string | null, w: DayWall | undefined, busy: boolean): boolean =>
  !!s.climb && zone === s.wallId && w?.set?.status === 'pending' && !busy;

/**
 * Which of one wall's chips draw, by their heights on screen. There is one chip, the grade pill, and it draws only when it
 * is big enough to carry its grade. On a wall that isn't opened that is all of the wall's chips or none (its pin speaks for
 * it); on the opened wall, each one that fits.
 */
export function chipsDrawn(heights: number[], opened: boolean): boolean[] {
  const fits = heights.map((h) => h >= PILL_MIN_H);
  return opened || fits.every(Boolean) ? fits : fits.map(() => false);
}

/** The room each chip has on screen: the gap to its nearest neighbour on the same wall, along the row (`points` in wall order). */
export function chipRoom(points: { k: string; wallId: string; x: number; y: number }[]): Map<string, number> {
  const room = new Map<string, number>();
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    if (a.wallId !== b.wallId) continue;
    const gap = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * (SPOT_W / SPOT_H));
    for (const k of [a.k, b.k]) room.set(k, Math.min(room.get(k) ?? Infinity, gap));
  }
  return room;
}

/**
 * A chip's size on screen, as big as its `room` allows. `full`: the selected chip or the one held up, always full size.
 * `kept`: a placed boulder (or a refused pick) on an opened wall, which never drops out at any zoom: a chip that disappears
 * looks like a deleted boulder (owner 2026-12-17). Squeezed, it is drawn at the smallest readable size, over its neighbours.
 */
export function chipSize(room: number, full: boolean, kept: boolean): [number, number] {
  const w = full ? SPOT_W : Math.max(0, Math.min(SPOT_W, Math.floor(room - 3)));
  if (w >= SPOT_W) return [SPOT_W, SPOT_H];
  const h = Math.round(w / 1.55);
  return kept && h < PILL_MIN_H ? [CHIP, PILL_MIN_H] : [w, h];
}

/** A pill's face: the hold colour with its grade; a grade with no colour yet, light grey; nothing yet, a quiet empty pill (no text). */
export function pillFace(hex: string | null, grade: number | null): { background: string; ink: string; edge: string | null; text: string | null } {
  const text = grade == null ? null : `V${grade}`;
  if (hex) return { background: markPaint(hex), ink: markInk(hex), edge: isDark(hex) ? 'inset 0 0 0 1.5px rgb(255 255 255 / 0.6)' : null, text };
  if (grade != null) return { background: '#D9D8DE', ink: '#16141C', edge: null, text };
  return { background: 'rgb(255 255 255 / 0.09)', ink: '#16141C', edge: 'inset 0 0 0 1px rgb(255 255 255 / 0.22)', text: null };
}

/** The gym view's header: how many walls are lit today. */
export const wallsText = (n: number): string => `${n} wall${n === 1 ? '' : 's'}`;

/** The head's first line: the day ("Today", or its date on another day), its walls, and how many are up. */
export const headLine = (date: string, today: string | undefined, walls: number, up: number): string =>
  `${dayTitle(date, today ?? date)} · ${wallsText(walls)}${up ? ` · ${up} up` : ''}`;

type Section = ReturnType<typeof sectionsOf>[number];
type At = { x: number; y: number; h: number };

/** A wall's section labels (by each section's boulders: You, Open or the holder's initials) and the dividers between sections, on screen. */
export function sectionMarks(sections: Section[], at: (s: Spot) => At, me: string, initials: (id: string) => string) {
  const labels = sections.map((sec) => {
    const [a, b] = [at(sec.from), at(sec.to)];
    const kind = sec.holder === null ? ('open' as const) : sec.holder === me ? ('you' as const) : ('them' as const);
    // Below the boulders on a wall that runs across the screen, beside them on one that runs down it.
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const len = Math.hypot(dx, dy);
    let [nx, ny] = len > 0 ? [-dy / len, dx / len] : [0, 1];
    if (Math.abs(dy) > Math.abs(dx) ? nx < 0 : ny < 0) [nx, ny] = [-nx, -ny];
    const h = Math.max(a.h, b.h);
    const off = Math.abs(ny) * (h / 2 + 14) + Math.abs(nx) * (h * 0.78 + 26);
    return { n: sec.n, x: (a.x + b.x) / 2 + nx * off, y: (a.y + b.y) / 2 + ny * off, kind, text: kind === 'open' ? 'Open' : kind === 'you' ? 'You' : initials(sec.holder!) };
  });
  // Across the wall line, halfway between the two neighbouring boulders, long enough to cross them.
  const dividers = sections.slice(1).map((sec, i) => {
    const [p, c] = [at(sections[i]!.to), at(sec.from)];
    const [dx, dy] = [c.x - p.x, c.y - p.y];
    const d = Math.hypot(dx, dy) || 1;
    const h = Math.max(p.h, c.h);
    const len = Math.abs(dy / d) * h * (SPOT_W / SPOT_H) + Math.abs(dx / d) * h + 8;
    return { x: (p.x + c.x) / 2, y: (p.y + c.y) / 2, deg: (Math.atan2(dy, dx) * 180) / Math.PI + 90, len };
  });
  return { labels, dividers };
}

/**
 * Where an opened wall is framed: the longest run of spots around `anchor` (your section, else the wall's start) that fits
 * the frame at the zoom where its closest two chips have room to be 24 px wide (`atLeast`, px per projected unit); the
 * whole wall when it fits. `at` places a spot as the map draws it, before the zoom; `size` is the frame's width and height
 * in px. Null for a wall of one spot.
 */
export function frameOf(spots: Spot[], anchor: string[], at: (s: Spot) => [number, number], size: [number, number]): { points: [number, number][]; atLeast: number } | null {
  if (spots.length < 2) return null;
  const P = spots.map(at);
  // The zoom a run of spots needs: its closest two neighbours get 27 px of room (a 24 px chip and a gap).
  const need = (a: number, b: number) => {
    let gap = Infinity;
    for (let i = a + 1; i <= b; i++) gap = Math.min(gap, Math.max(Math.abs(P[i]![0] - P[i - 1]![0]), Math.abs(P[i]![1] - P[i - 1]![1]) * (SPOT_W / SPOT_H)));
    return gap > 0 && gap < Infinity ? (CHIP + 3) / gap : Infinity;
  };
  const [W, H] = [size[0] - 2 * PAD, size[1] - 2 * PAD];
  const fits = (a: number, b: number) => {
    const k = need(a, b);
    const run = P.slice(a, b + 1);
    const xs = run.map((p) => p[0]);
    const ys = run.map((p) => p[1]);
    return k < Infinity && (Math.max(...xs) - Math.min(...xs)) * k <= W && (Math.max(...ys) - Math.min(...ys)) * k <= H;
  };
  const idx = anchor.map((k) => spots.findIndex((s) => spotKey(s) === k)).filter((i) => i >= 0);
  let [a, b] = idx.length ? [Math.min(...idx), Math.max(...idx)] : [0, 0];
  if (a === b) [a, b] = b + 1 < P.length ? [a, b + 1] : [a - 1, b];
  // Grow the run along the wall while it still fits at the zoom it needs (a tight pair further on stays out of frame).
  for (let grew = true; grew; ) {
    grew = false;
    if (b + 1 < P.length && fits(a, b + 1)) [b, grew] = [b + 1, true];
    if (a > 0 && fits(a - 1, b)) [a, grew] = [a - 1, true];
  }
  const atLeast = need(a, b);
  if (atLeast === Infinity) return null;
  return { points: spots.slice(a, b + 1).map((s) => s.at), atLeast };
}

const secKey = (wallId: string, n: number) => `sec:${wallId}:${n}`;
/** Names show alone on the board (no date or age lines), and a tap on one opens its wall. */
/** Over plan, in the amber the mock-up uses. */
const AMBER = '#FFB020';

/**
 * What a wall's pin says beside its name, one thing at a time: up (published today) over ready to publish over your own
 * progress over sections nobody has taken. A wall with none of these says nothing.
 */
export function pinText(s: ReturnType<typeof wallState>, up: boolean): string {
  if (up) return 'up';
  if (s.ready) return 'ready';
  if (s.mine) return `you · ${s.finished}/${s.total} ✓`;
  return s.open > 0 ? `${s.open} open` : '';
}

/**
 * The Publish pill's wall: the zone open while its set is not up yet, finished or not (publishing all is allowed with Not set
 * climbs). A set goes up whole (D11): `why` names what is left while a climb has no grade or color, and the pill is grey.
 */
export const publishPillFor = (w: DayWall | undefined): { setId: string; n: number; finished: boolean; why: string | null } | null =>
  w?.set?.status === 'pending'
    ? { setId: w.set.id, n: wallState(w, '').total, finished: readyToPublish(w), why: notSetLine(w.set.climbs.filter((c) => !c.stripped)) }
    : null;

/**
 * One press of Publish. Up: `onUp` (back to the gym). Refused for any reason: `onFail` with the refusal (the pill shakes).
 * Either way the day is read again.
 */
export const pressPublish = (setId: string, h: { publish?: (id: string) => Promise<unknown>; onUp: () => void; onFail: (e?: unknown) => void; refresh: () => Promise<unknown> }) =>
  commit(
    async () => {
      await (h.publish ?? publishFinishedWall)(setId);
      h.onUp();
    },
    { onFail: h.onFail, refresh: h.refresh },
  );

/** Send to Plastic, for the owner only (anyone else's access read is a 404) and only once the gym is run by VEKT. */
export const plasticRows = (access: PlasticAccess | null | undefined): GlassMenuItem[] =>
  access?.runByVekt ? [{ id: 'plastic', label: 'Send to Plastic', icon: 'arrowRightS' }] : [];

/** The views of the open zone, in the stack under Publish: the map, then the wall page's Wall, Setters and Tags tabs. */
const VIEWS = [
  { id: 'map', label: 'Map', icon: 'map' },
  { id: 'wall', label: 'Wall', icon: 'layoutRow' },
  { id: 'setters', label: 'Setters', icon: 'group' },
  { id: 'tags', label: 'Tags', icon: 'tag' },
] as const;
type View = (typeof VIEWS)[number]['id'];

/** `today`: the gym's own today, so another day reads as its date; `onPickDay` puts the date list in the wall chip's menu and `onPlanDay` Plan a day (Assignment). `role`: only an admin's board asks whether to offer Send to Plastic. */
type Props = { slug: string; day: SetterDay; floor: SetterFloor; ropes?: SetterRopes; today?: string; role?: SetterRole; onPickDay?: () => void; onPlanDay?: () => void };

export function MapBoard({ slug, day, floor, ropes, today, role, onPickDay, onPlanDay }: Props) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const gymTags = useGymTags(slug).data ?? [];
  const plastic = usePlasticAccess(slug, role === 'admin').data;
  /** The open zone's view (the stack under Publish), and the wall chip's menu. */
  const [view, setView] = useState<View>('map');
  const [tagGroup, setTagGroup] = useState('all');
  const [menuFrom, setMenuFrom] = useState<MenuBox | null>(null);
  /** What the chip's menu lists: the day's walls and actions, or the other walls left to reset. */
  const [menuOf, setMenuOf] = useState<'walls' | 'resets'>('walls');
  const resets = useResetPlan(slug, day.date, today);
  const top = useCornerTop();
  const key = KEYS.day(slug, day.date);
  const me = day.me;
  const [selected, setSelected] = useState<string | null>(null);
  /**
   * The zone being worked. It opens with the day's other zones in its structure (Comp Wall 13, 14 and 15 together): all
   * of them lit, their boulders and sections drawn, the camera close on your section and dragged along across them.
   */
  const [zone, setZoneRaw] = useState<string | null>(null);
  const setZone = (id: string | null) => {
    if (id === null) setView('map');
    setZoneRaw(id);
  };
  const [local, setLocal] = useState<Record<string, Local>>({});
  const [shaking, setShaking] = useState<string[]>([]);
  const [pop, setPop] = useState<string | null>(null);
  /** Two boulders just swapped: each slides in from the other's place (`d`: b's place less a's, px). */
  const [flip, setFlip] = useState<{ a: string; b: string; d: [number, number] } | null>(null);
  const [inFlight, setInFlight] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [publishShake, setPublishShake] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  /** The map's pan, for a lifted boulder near the edge. */
  const pan = useRef<((dx: number, dy: number) => [number, number]) | null>(null);
  /** Writes go out one after another. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  const isRope = (id: string) => kindOf(ropes, id) === 'rope';
  const walls: DayWall[] = useMemo(() => day.walls.filter((w) => w.set), [day.walls]);
  const wallIds = walls.map((w) => w.id).join(' ');
  const lit = useMemo(() => new Set(wallIds.split(' ').filter(Boolean)), [wallIds]);
  const groupIds = zone ? groupOf(walls, zone).join(' ') : '';
  const group = useMemo(() => new Set(groupIds.split(' ').filter(Boolean)), [groupIds]);
  const together = group.size > 1;
  /** Whether wall `id` is open: in the zone's group, or the zone itself when it opened alone. */
  const opened = (id: string) => !!zone && (together ? group.has(id) : id === zone);
  // Today's walls by the names the day gives them; the floor keeps only what the map needs.
  const boardFloor = useMemo(() => {
    const named = new Map(walls.map((w) => [w.id, w.name]));
    return { ...floor, walls: floor.walls.map((w) => (named.has(w.id) ? { ...w, name: named.get(w.id)! } : w)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the walls' names, not each poll's new array
  }, [floor, walls.map((w) => `${w.id}:${w.name}`).join(' ')]);
  const colors = useMemo(() => new Map(day.colors.map((c) => [c.id, c])), [day.colors]);
  const tray = useMemo(() => {
    const t = trayColors(day.colors);
    return [...t.warm, ...t.rest];
  }, [day.colors]);
  const board = useMemo(() => whiteboard(day, isRope), [day, ropes]); // eslint-disable-line react-hooks/exhaustive-deps
  const upCount = day.walls.filter((w) => !isRope(w.id) && w.set?.status === 'current').length;
  const todayCount = todayWalls(day, isRope).length + upCount;
  /** The status tag beside a wall's name on the gym view: ringed in the wall's colour when ready, filled in it when up. */
  const pinTag = (id: string) => {
    const w = wallOf(id);
    if (zone || !w?.set || isRope(id)) return null;
    const up = w.set.status === 'current';
    const text = pinText(wallState(w, me), up);
    if (!text) return null;
    const kind = up ? 'up' : text === 'ready' ? 'ready' : text.startsWith('you') ? 'mine' : 'open';
    const fill = fillFor(slug, w.name);
    return {
      chars: text.length + 1,
      node: (
        <span
          data-pin={kind}
          className="ml-1 rounded-full px-[6px] py-[1px] text-[11px] font-medium"
          style={{
            textShadow: 'none',
            color: up ? ON_ACCENT : kind === 'open' ? '#46454C' : '#121214',
            background: up ? fill : undefined,
            boxShadow: kind === 'ready' ? `inset 0 0 0 1.5px ${fill}` : undefined,
          }}
        >
          {text}
        </span>
      ),
    };
  };
  const nameOf = (id: string) => day.names[id] ?? 'Someone';

  const lines = useMemo(() => new Map(floor.walls.map((w) => [w.id, w.polyline as [number, number][]])), [floor.walls]);
  const spots = useMemo(() => new Map(walls.map((w) => [w.id, spotsOf(w, lines.get(w.id) ?? [])])), [walls, lines]);
  const byKey = useMemo(() => new Map([...spots.values()].flat().map((s) => [spotKey(s), s])), [spots]);
  const wallOf = (id: string) => walls.find((w) => w.id === id);
  // A wall published while its panel was open closes the panel: an up wall takes no writes.
  const sel = (() => {
    const s = selected ? byKey.get(selected) : undefined;
    return s && selectionOn(wallOf(s.wallId), selected) ? s : null;
  })();
  const selKey = sel ? spotKey(sel) : null;
  const holdsAny = walls.some((w) => w.set?.status === 'pending' && w.stretches.some((s) => s.staffId === me));
  const shown = (s: Spot) => shownOf(s, local[spotKey(s)]);

  const shake = (k: string) => {
    setShaking((list) => [...list, k]);
    setTimeout(() => setShaking((list) => list.filter((x) => x !== k)), 400);
  };
  /** One write that answers with the day: the day is put in place at once (no wait for the next poll). */
  const writeDay = async (method: 'POST' | 'PUT', path: string, body: unknown = {}): Promise<SetterDay> => {
    await qc.cancelQueries({ queryKey: key });
    const fresh = SetterDaySchema.parse(await call(method, path, body));
    await qc.cancelQueries({ queryKey: key });
    qc.setQueryData(key, fresh);
    return fresh;
  };
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  /** A boulder's write answers the boulder: it goes in the cached day at once, so a tap before the re-read lands (or when it fails) sees its new version. */
  const putClimb = (c: SetterClimb): SetterClimb => {
    qc.setQueryData<SetterDay>(key, (d) =>
      d && { ...d, walls: d.walls.map((w) => (w.set?.climbs.some((x) => x.id === c.id) ? { ...w, set: { ...w.set, climbs: w.set.climbs.map((x) => (x.id === c.id ? c : x)) } } : w)) },
    );
    return c;
  };
  /** The boulder on spot `k` as the day stands now (after the writes before this one). */
  const climbAt = (d: SetterDay, k: string): { w: DayWall | undefined; climb: SetterClimb | null } => {
    const [wallId, stretch, pos] = k.split('|');
    const w = d.walls.find((x) => x.id === wallId);
    return { w, climb: w?.set?.climbs.find((c) => !c.stripped && c.stretch === Number(stretch) && c.pos === Number(pos)) ?? null };
  };
  const now = (k: string) => climbAt(qc.getQueryData<SetterDay>(key) ?? day, k);
  /** Queues a section's write (take or give back): `k` shakes if it is refused. */
  const run = (k: string, work: () => Promise<void>) => {
    setInFlight((n) => n + 1);
    queue.current = queue.current.then(async () => {
      await commit(work, { onFail: () => shake(k), refresh });
      setInFlight((n) => n - 1);
    });
  };
  /** Each chip's writes in a row (Chain). */
  const chains = useRef(new Map<string, Chain>());
  /**
   * Queues a write of chip `k`'s boulder at the version on screen now; `mine` are the chip's local values it writes, cleared
   * once read back. Refused, they go too (the chip shows the boulder as the server has it), unless `keep()` says so after
   * the refusal: a boulder that couldn't be placed for want of a slot keeps the pick on the chip, marked failed.
   */
  const write = (k: string, work: (version: number | null) => Promise<number | null>, mine: Local, keep: () => boolean = () => false) => {
    let c = chains.current.get(k);
    if (!c) chains.current.set(k, (c = newChain()));
    const chain = c;
    const ticket = ticketFor(chain, now(k).climb?.version ?? null);
    setInFlight((n) => n + 1);
    queue.current = queue.current.then(async () => {
      const outcome = await runTicket(chain, ticket, work, {
        onFail: () => {
          setLocal((l) => (keep() && l[k] ? { ...l, [k]: { ...l[k], failed: true } } : settleLocal(l, k)));
          shake(k);
        },
        refresh,
      });
      if (outcome === 'done') setLocal((l) => settleLocal(l, k, mine));
      setInFlight((n) => n - 1);
    });
  };

  const openWall = (id: string, select: string | null) => {
    setZone(id);
    setSelected(selectionOn(wallOf(id), select));
  };
  /** Your first spot on the wall still missing a grade or a colour. */
  const firstOpen = (id: string) => (spots.get(id) ?? []).find((s) => s.holder === me && (shown(s).grade == null || shown(s).colorId == null));

  /** A section going back to the pool takes its chips' drafts with it. */
  const forget = (wallId: string, n: number) =>
    setLocal((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !k.startsWith(`${wallId}|${n}|`))));

  const take = (w: DayWall, n: number) => {
    pressFeedback('tick');
    setZone(w.id);
    run(secKey(w.id, n), async () => {
      const fresh = await writeDay('POST', `/sets/${w.set!.id}/stretches/${n}/claim`);
      setSelected(spotKey({ wallId: w.id, stretch: n, pos: 0 }));
      // Taking a second section gives back the ones you had only while nothing is placed in them (nor a grade tapped
      // there); if a boulder there was finished since the day was read, the server keeps the section (has_finished) too.
      for (const r of toGiveBack(fresh, me, { wallId: w.id, n }, new Set(Object.keys(local).map((x) => x.slice(0, x.lastIndexOf('|')))))) {
        try {
          await writeDay('POST', `/sets/${r.setId}/stretches/${r.n}/release`, { unlessFinished: true });
        } catch (e) {
          if (e instanceof SetterError && e.code === 'has_finished') continue;
          throw e;
        }
        const gone = fresh.walls.find((x) => x.set?.id === r.setId);
        if (gone) forget(gone.id, r.n);
      }
    });
  };
  const giveBack = (w: DayWall, n: number) => {
    pressFeedback('tick');
    setSelected((k) => (k?.startsWith(`${w.id}|${n}|`) ? null : k));
    forget(w.id, n);
    run(secKey(w.id, n), async () => {
      // A boulder in it finished by a write ahead in the queue, or by a re-read since the tap: kept.
      const cur = (qc.getQueryData<SetterDay>(key) ?? day).walls.find((x) => x.id === w.id);
      if (cur && finishedIn(cur, n)) throw new SetterError(409, 'has_finished');
      // The server keeps it too when someone else finished a boulder in it that this board hasn't read yet.
      await writeDay('POST', `/sets/${w.set!.id}/stretches/${n}/release`, { unlessFinished: true });
    });
  };
  const tapSection = (wallId: string, n: number) => {
    const w = wallOf(wallId);
    if (w?.set?.status !== 'pending') return;
    const holder = w.stretches.find((s) => s.n === n)?.staffId ?? null;
    if (holder === null) return take(w, n);
    if (holder !== me) return;
    if (holdsFinished(w, n, spots.get(wallId) ?? [], shown)) return shake(secKey(wallId, n));
    // With boulders in it, it goes back only after a question that says how many (as the list board asks).
    const placed = placedIn(w, n);
    if (placed === 0) return giveBack(w, n);
    void ask(giveBackAsk(placed), { yes: 'Give it back', no: 'Cancel', destructive: true }).then((yes) => yes && giveBack(w, n));
  };

  const tapSpot = (k: string) => {
    const s = byKey.get(k);
    // The release of a lift reaches the map as a tap on the boulder: it opens nothing.
    if (!s || lift.dropped()) return;
    // On the whole gym a chip only opens its wall (a stray tap there never takes or gives back a section).
    if (!opened(s.wallId)) {
      pressFeedback('tick');
      const first = firstOpen(s.wallId);
      return openWall(s.wallId, s.climb || s.holder === me ? k : first ? spotKey(first) : null);
    }
    // A chip on an open zone beside the one being worked makes its zone the one worked (its progress and Publish).
    setZone(s.wallId);
    // On a wall that is up nothing is selected or written.
    if (!selectionOn(wallOf(s.wallId), k)) return;
    // A boulder place in an open section: the tap takes the section.
    if (!s.climb && s.holder === null) return tapSection(s.wallId, s.stretch);
    // Someone else's empty place has nothing to change.
    if (!s.climb && s.holder !== me) return;
    pressFeedback('tick');
    setSelected(selected === k ? null : k);
  };

  const onWall = (raw: string) => {
    if (raw.startsWith('sec:')) {
      const at = raw.lastIndexOf(':');
      return tapSection(raw.slice(4, at), Number(raw.slice(at + 1)));
    }
    const id = raw.replace(/^name:/, '');
    if (!lit.has(id)) {
      setSelected(null);
      return setZone(null);
    }
    if (opened(id)) {
      setZone(id);
      // A tap on an open wall takes its first open section when you hold none there (no Open labels to tap: owner
      // 2026-12-17), else picks your next place to fill.
      const w = wallOf(id);
      const mine = w?.stretches.some((x) => x.staffId === me);
      const free = w?.set?.status === 'pending' && !mine ? [...w.stretches].sort((a, b) => a.n - b.n).find((x) => x.staffId === null) : undefined;
      if (free) return tapSection(id, free.n);
      const next = firstOpen(id);
      return setSelected(next ? selectionOn(w, spotKey(next)) : null);
    }
    pressFeedback('tick');
    const first = firstOpen(id);
    openWall(id, first ? spotKey(first) : null);
  };

  /** Writes spot `k`'s grade and colour (`mine`) (pairWork): an empty place takes a slot of the plan first. */
  const writePair = (k: string, mine: Local) => {
    const [, stretch, pos] = k.split('|').map(Number);
    let noSlot = false;
    write(
      k,
      (version) =>
        pairWork(mine, version, {
          now: () => now(k),
          take: async (id) => climbAt(await writeDay('POST', `/climbs/${id}/take`, { stretch, pos, tag: null }), k).climb,
          pair: async (id, b) => putClimb(await changePair(id, b)),
          reread: refresh,
        }).catch((e: unknown) => {
          // Lost the slot race twice, or nothing left in the pool: the pick stays (failed) for another tap.
          noSlot = e instanceof SetterError && (e.code === 'taken' || e.code === 'nothing_left');
          throw e;
        }),
      mine,
      () => noSlot,
    );
  };

  /** A grade or colour tapped on the selected chip: shown at once and written (a grade before any colour stays a draft). The selection moves on only when it completes a boulder. */
  const pick = (change: Local) => {
    if (!sel) return;
    const k = spotKey(sel);
    pressFeedback('tick');
    const { failed: _failed, ...prev } = local[k] ?? {};
    // A colour on an empty place with no grade tapped: the grade is held empty, not the pool slot's once it is taken.
    const mine: Local = { ...(!now(k).climb && prev.grade === undefined && { grade: null }), ...prev, ...change };
    setLocal((l) => ({ ...l, [k]: mine }));
    const [before, after] = [shownOf(sel, local[k]), shownOf(sel, mine)];
    if (after.colorId != null) writePair(k, mine);
    if (sel.holder !== me || !completes(before, after)) return;
    const next = nextSpot(spots.get(sel.wallId) ?? [], k, me, (s) => shownOf(s, spotKey(s) === k ? mine : local[spotKey(s)]));
    if (next) setSelected(next);
  };
  const pickGrade = (grade: number) => pick({ grade });
  const pickColour = (colorId: string) => pick({ colorId });
  const finish = () => {
    if (!sel) return;
    const k = spotKey(sel);
    const mine: Local = { ...local[k], done: !shownOf(sel, local[k]).done };
    setLocal((l) => ({ ...l, [k]: mine }));
    if (mine.done) {
      pressFeedback('commit');
      setPop(k);
      setTimeout(() => setPop((p) => (p === k ? null : p)), 600);
      setSelected(null);
    }
    write(
      k,
      async (version) => {
        const { climb } = now(k);
        if (!climb || version === null) throw new SetterError(409, 'stale');
        return putClimb(await markFinished(climb.id, { version, finished: !!mine.done })).version;
      },
      mine,
    );
  };

  /** A boulder that can be swapped now: placed on the open wall of a set not yet up, with no write of its own on the way and no draft on it. */
  const swappable = (s: Spot) => swappableOn(s, opened(s.wallId) ? s.wallId : null, wallOf(s.wallId), !!chains.current.get(spotKey(s))?.pending || !!local[spotKey(s)]);
  /** Swaps boulders `a` and `b` (grade, colour and finished) in one write; they slide into each other's places. */
  const swap = (a: string, b: string) => {
    const [sa, sb] = [byKey.get(a), byKey.get(b)];
    // Never across two walls: each wall's set keeps its own climbs.
    if (!sa || !sb || sa.wallId !== sb.wallId || !swappable(sa) || !swappable(sb)) return;
    const centre = (k: string): [number, number] => {
      const el = root.current?.querySelector<HTMLElement>(`[data-spot="${k}"]`);
      return el ? [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2] : [0, 0];
    };
    const [ca, cb] = [centre(a), centre(b)];
    const [sha, shb] = [shown(sa), shown(sb)];
    const mineA: Local = { grade: shb.grade, colorId: shb.colorId, done: shb.done };
    const mineB: Local = { grade: sha.grade, colorId: sha.colorId, done: sha.done };
    pressFeedback('tick');
    setLocal((l) => ({ ...l, [a]: mineA, [b]: mineB }));
    setFlip({ a, b, d: [cb[0] - ca[0], cb[1] - ca[1]] });
    setTimeout(() => setFlip((f) => (f?.a === a && f.b === b ? null : f)), 650);
    const pair = [a, b].map((k) => {
      let c = chains.current.get(k);
      if (!c) chains.current.set(k, (c = newChain()));
      return [c, ticketFor(c, now(k).climb?.version ?? null)] as const;
    });
    setInFlight((n) => n + 1);
    queue.current = queue.current.then(async () => {
      const outcome = await runPair(
        pair,
        async ([va, vb]) => {
          const [x, y] = [now(a).climb, now(b).climb];
          if (!x || !y || va == null || vb == null) throw new SetterError(409, 'stale');
          const r = await swapClimbs({ a: { id: x.id, version: va }, b: { id: y.id, version: vb }, what: 'all' });
          return [putClimb(r.a).version, putClimb(r.b).version];
        },
        {
          onFail: () => {
            // The slide gives way to the shake (both are animations on the chip).
            setFlip(null);
            setLocal((l) => settleLocal(settleLocal(l, a), b));
            shake(a);
            shake(b);
          },
          refresh,
        },
      );
      if (outcome !== 'failed') setLocal((l) => settleLocal(settleLocal(l, a, mineA), b, mineB));
      setInFlight((n) => n - 1);
    });
  };
  const lift = useLift({
    hold: 320,
    slop: 8,
    onDrop: swap,
    // Empty places, open sections and boulders with no grade stay put.
    canLift: (k) => {
      const s = byKey.get(k);
      return !!s && swappable(s) && shown(s).grade != null;
    },
    onLift: () => setSelected(null),
    targetAt: ([x, y], self, home) => {
      const els = root.current?.querySelectorAll<HTMLElement>('[data-swap-ok]') ?? [];
      const chips = [...els].map((el) => {
        // The lifted chip counts at its own place, not under the finger.
        if (el.dataset.spot === self) return { key: self, x: home[0], y: home[1], w: el.offsetWidth };
        const r = el.getBoundingClientRect();
        return { key: el.dataset.spot!, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
      });
      return liftTarget({ x, y }, chips, self);
    },
    edge: { box: () => root.current?.getBoundingClientRect() ?? null, panBy: (dx, dy) => pan.current?.(dx, dy) ?? [0, 0] },
  });

  const layer = (o: { view: Parameters<typeof toScreen>[0]; angle: number; size: [number, number] }, stood: Stood[]) => {
    const proj = projector({ angle: o.angle });
    const heights = new Map(stood.map(({ wall, height }) => [wall.id, { parts: wall.parts, height }]));
    // `p`: the chip's plan point and height, so it can follow the camera while the map moves (map/liveOverlay.ts).
    const placed: { s: Spot; x: number; y: number; p: Anchor }[] = [];
    for (const { wall, height } of stood) {
      for (const s of spots.get(wall.id) ?? []) {
        const p = spotOnWall(s.at, wall.parts, height);
        const [sx, sy] = toScreen(o.view, proj(...p));
        placed.push({ s, x: sx, y: sy, p });
      }
    }
    // Each chip as big as the room to its neighbours on the wall allows, so grades read wherever the wall is close enough.
    const room = chipRoom(placed.map(({ s, x, y }) => ({ k: spotKey(s), wallId: s.wallId, x, y })));
    const sizeOf = (s: Spot): [number, number] => {
      const k = spotKey(s);
      // The selected chip, and the one held up to swap (its selection drops when it lifts), keep their full size; a placed
      // boulder or a refused pick on an opened wall is never squeezed out (chipSize).
      return chipSize(room.get(k) ?? Infinity, k === selKey || k === lift.lifted, opened(s.wallId) && (!!s.climb || !!local[k]?.failed));
    };
    // Placed boulders draw; an empty place only when it is the next one to fill in a section you hold, or one you are
    // working on. No rows of empty boxes (owner 2026-12-17): "0 of 15 placed" on the wall chip says what is left.
    const nextMine = new Set<string>();
    for (const [, list] of spots) {
      const seenSec = new Set<number>();
      for (const s of list) if (!s.climb && s.holder === me && !seenSec.has(s.stretch)) (seenSec.add(s.stretch), nextMine.add(spotKey(s)));
    }
    const shows = (s: Spot) => !!s.climb || nextMine.has(spotKey(s)) || spotKey(s) === selKey || spotKey(s) in local;
    // With a zone opened only its group's chips draw; on the gym view, today's walls whose chips are big enough for their grades.
    const drawn = [...new Set(placed.map((p) => p.s.wallId))].flatMap((id) => {
      if (zone && !opened(id)) return [];
      const row = placed.filter((p) => p.s.wallId === id && shows(p.s));
      const on = chipsDrawn(row.map((p) => sizeOf(p.s)[1]), opened(id));
      // A held chip never disappears under the finger, whatever the zoom; nor does a refused pick's red ring.
      return row.filter((p, i) => on[i] || spotKey(p.s) === lift.lifted || !!local[spotKey(p.s)]?.failed);
    });
    const at = new Map(placed.map(({ s, x, y }) => [spotKey(s), { x, y, h: sizeOf(s)[1] }]));
    // Each open zone still being set has its own sections, labelled under its own boulders.
    const all = walls
      .filter((w) => opened(w.id) && w.set?.status === 'pending')
      .map((w) => ({ wallId: w.id, ...sectionMarks(sectionsOf(w, spots.get(w.id) ?? []), (s) => at.get(spotKey(s))!, me, (id) => initialsOf(nameOf(id))) }));
    // Labels stay clear of the gym bar and the map's corner buttons at the top, and of the nav at the bottom.
    const [left, labelTop, right, bottom] = labelClear(top);
    // The section labels and dividers follow the camera from their own wall's chips' mean height.
    const zOf = (wallId: string) => {
      const zs = placed.filter((p) => p.s.wallId === wallId).map((p) => p.p[2]);
      return zs.length ? zs.reduce((a, b) => a + b, 0) / zs.length : 0;
    };
    const marks = {
      dividers: all.flatMap((m) => m.dividers.map((d) => ({ ...d, wallId: m.wallId }))),
      labels: all.flatMap((m) => m.labels.filter((l) => l.kind !== 'open').map((l) => ({ ...l, wallId: m.wallId }))).filter((l) => l.x > left && l.x < o.size[0] - right && l.y > labelTop && l.y < o.size[1] - bottom),
    };
    const LABEL_H = 20;
    const labelW = (text: string) => Math.max(32, text.length * 7 + 16);
    const taken: Box[] = [
      ...drawn.map(({ s, x, y }): Box => {
        const [w, h] = sizeOf(s);
        return [x - w / 2, y - h / 2, w, h];
      }),
      ...marks.labels.map((l): Box => [l.x - labelW(l.text) / 2, l.y - LABEL_H / 2, labelW(l.text), LABEL_H]),
    ];
    const node = (
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: lift.lifted ? 8 : 4 }}>
        {marks.dividers.map((d, i) => (
          <div
            key={i}
            {...liveAttrs(planAt3(o, [d.x, d.y], zOf(d.wallId)), `v:${i}`, null, 'translate')}
            data-section-divider
            aria-hidden="true"
            className="absolute border-t-[1.2px] border-dashed border-white/[0.28]"
            style={{ left: d.x - d.len / 2, top: d.y, width: d.len, transform: `rotate(${d.deg}deg)` }}
          />
        ))}
        {drawn.map(({ s, x, y, p }) => {
          const k = spotKey(s);
          const sh = shown(s);
          const col = sh.colorId ? colors.get(sh.colorId) : undefined;
          const face = pillFace(col ? col.hex : null, sh.grade);
          const mine = s.holder === me;
          const on = k === selKey;
          const openSec = !s.climb && s.holder === null;
          const [w, h] = sizeOf(s);
          const failed = !!local[k]?.failed;
          const ring = failed
            ? `0 0 0 2px ${SCREEN}, 0 0 0 ${on ? 4.4 : 3.6}px ${FAILED}`
            : on
              ? `0 0 0 2px ${SCREEN}, 0 0 0 4.4px #FFFFFF`
              : mine
                ? `0 0 0 2px ${SCREEN}, 0 0 0 3.2px rgb(255 255 255 / 0.5)`
                : null;
          const up = lift.lifted === k;
          const over = lift.over === k;
          const fl = flip?.a === k ? flip.d : flip?.b === k ? ([-flip.d[0], -flip.d[1]] as const) : null;
          return (
            <div
              key={k}
              {...lift.handlers(k)}
              {...liveAttrs(p, `b:${k}`, null, 'translate')}
              data-spot={k}
              data-chip-wall={s.wallId}
              data-climb-id={k}
              data-spot-mine={mine || undefined}
              data-spot-open={!s.climb || undefined}
              data-section-open={openSec || undefined}
              data-spot-selected={on || undefined}
              data-spot-grade={sh.grade ?? undefined}
              data-spot-colour={col?.name ?? undefined}
              data-spot-done={sh.done || undefined}
              data-spot-failed={failed || undefined}
              data-spot-w={w}
              data-swap-ok={(lift.lifted && swappable(s) && dropsOn(lift.lifted, s.wallId)) || undefined}
              data-lifted={up || undefined}
              data-lift-over={over || undefined}
              aria-hidden="true"
              className={`pointer-events-auto absolute grid cursor-pointer place-items-center leading-none font-semibold tabular-nums transition-[transform] duration-300 ${shaking.includes(k) ? 'vekt-shake' : ''} ${fl ? 'vekt-flip' : ''}`}
              style={{
                ...(fl && { ['--fx' as string]: `${fl[0]}px`, ['--fy' as string]: `${fl[1]}px` }),
                left: x - w / 2,
                top: y - h / 2,
                width: w,
                height: h,
                borderRadius: Math.round(h * 0.35),
                fontSize: Math.round(h * 0.55),
                // Lifted: drawn on top, a size up with a shadow; useLift moves it under the finger.
                transform: up ? 'scale(1.3)' : on ? 'scale(1.22)' : undefined,
                transition: up ? 'none' : undefined,
                filter: up ? 'drop-shadow(0 8px 10px rgb(0 0 0 / 0.6))' : undefined,
                cursor: up ? 'grabbing' : undefined,
                zIndex: up ? 10 : on ? 3 : mine ? 2 : 1,
                // Wide enough to show round the lifted boulder (1.3 times this one) when it sits right on top.
                outline: over ? '2px solid #FFFFFF' : undefined,
                outlineOffset: over ? 6 : undefined,
                touchAction: 'none',
                WebkitTouchCallout: 'none',
                background: face.background,
                color: face.ink,
                boxShadow: [face.edge, ring].filter(Boolean).join(', ') || undefined,
              }}
            >
              {face.text}
              {sh.done && (
                <span data-tick className={`absolute -top-[5px] -right-[5px] grid size-[12px] place-items-center rounded-full bg-fg text-bg ${pop === k ? 'vekt-pop' : ''}`} style={{ boxShadow: `0 0 0 1px ${SCREEN}` }}>
                  <RemixIcon name="check" className="size-[10px]" />
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
    // The section labels over the boulders, so a tap on "You" or "Open" never lands on one.
    const labels = (
      <div className="pointer-events-none absolute inset-0" style={{ zIndex: 7 }}>
        {marks.labels.map((l) => (
            <div
              key={`${l.wallId}:${l.n}`}
              {...liveAttrs(planAt3(o, [l.x, l.y], zOf(l.wallId)), `l:${l.wallId}:${l.n}`)}
              data-wall-id={secKey(l.wallId, l.n)}
              data-section={l.kind}
              aria-hidden="true"
              className={`pointer-events-auto absolute grid h-[20px] -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full px-2 text-[11.5px] leading-none font-medium whitespace-nowrap ${l.kind === 'you' ? 'bg-fg text-bg' : l.kind === 'them' ? 'bg-white/[0.14] text-[#E8E7EC]' : 'border-[1.1px] border-dashed border-white/55 text-[#E8E7EC]'} ${l.kind === 'open' && !holdsAny ? 'vekt-breathe' : ''} ${shaking.includes(secKey(l.wallId, l.n)) ? 'vekt-shake' : ''}`}
              style={{ left: l.x, top: l.y, minWidth: 32 }}
            >
              {l.text}
            </div>
          ))}
      </div>
    );
    return {
      node: (
        <>
          {node}
          {labels}
        </>
      ),
      taken,
    };
  };

  const zoneWall = zone ? wallOf(zone) : undefined;
  const pill = publishPillFor(zoneWall);
  /**
   * Publishes the open zone, whole: the pill is grey until every climb has a grade and a color (D11). All finished: as the
   * finished-wall tile did (allFinished). Not all finished: the wall page's Publish all. Neither asks first. Up, the board
   * goes back to the gym; refused, the pill shakes and the day is read again.
   */
  const publish = async () => {
    if (!pill || !zoneWall || pill.why || publishing || inFlight > 0) return;
    setPublishing(true);
    pressFeedback('commit');
    await pressPublish(pill.setId, {
      publish: pill.finished ? publishFinishedWall : publishWall,
      onUp: () => {
        setSelected(null);
        // Its neighbours stay open: the crew goes on with them.
        if (together) return;
        setZone(null);
      },
      onFail: () => {
        setPublishShake(true);
        setTimeout(() => setPublishShake(false), 400);
      },
      refresh,
    });
    setPublishing(false);
  };

  const zones = stripZones(walls, zone);
  /** The walls Reset plan takes: the open one, else every wall of the day still being set. */
  const resettable = (zoneWall ? [zoneWall] : day.walls).filter((w) => w.set?.status === 'pending').map((w) => w.id);
  const menu: GlassMenuItem[][] = menuOf === 'resets' ? [leftOverRows(resets.others)] : [
    onPickDay ? [{ id: 'day', label: dayTitle(day.date, today ?? day.date), detail: wallsText(todayCount), icon: 'calendar' as const }] : [],
    [
      ...zones.map((z) => ({ id: `zone:${z.id}`, label: wallLabel(slug, z.name), detail: z.detail, on: z.id === zone })),
      ...(zone ? [{ id: 'all', label: 'All of the day’s walls', icon: 'fit' as const }] : []),
    ],
    [
      ...(onPlanDay ? [{ id: 'plan', label: 'Plan a day', icon: 'calendarPlus' as const }] : []),
      ...(zoneWall ? [{ id: 'page', label: 'Wall page', detail: 'List, add, tools', icon: 'arrowRightS' as const }] : []),
      ...plasticRows(plastic),
    ],
    resetRows(resettable.length, resets.others.length),
  ].filter((g) => g.length > 0);
  const openMenu = (el: Element) => {
    setMenuOf('walls');
    setMenuFrom(boxOf(el));
  };
  const pickMenu = (id: string) => {
    if (id === 'reset-others') return setMenuOf('resets');
    setMenuFrom(null);
    if (id === 'reset') {
      void resets.reset(resettable).then((gone) => {
        if (!gone) return;
        setSelected(null);
        setZone(null);
      });
      return;
    }
    if (id.startsWith('reset:')) return void resets.resetOthers(id);
    if (id === 'day') onPickDay?.();
    else if (id === 'plan') onPlanDay?.();
    else if (id === 'all') {
      setSelected(null);
      setZone(null);
    } else if (id === 'page' && zoneWall) void navigate({ to: '/setter/$gym/wall/$wall', params: { gym: slug, wall: zoneWall.id }, search: zoneWall.set ? { set: zoneWall.set.id } : {} });
    else if (id === 'plastic') void navigate({ to: '/setter/$gym/plastic/$date', params: { gym: slug, date: day.date } });
    else if (id.startsWith('zone:')) {
      setView('map');
      onWall(id.slice(5));
    }
  };
  const progress = zoneWall ? zones.find((z) => z.id === zoneWall.id)?.detail : null;
  const chip = zoneWall ? (
    <WallChip title={wallLabel(slug, zoneWall.name)} sub={progress} open={!!menuFrom} onClick={openMenu} />
  ) : (
    <WallChip
      title={headLine(day.date, today, todayCount, upCount)}
      sub={
        <>
          {board.stillNeeded} still needed
          {board.overPlan ? (
            <>
              {' · '}
              <span style={{ color: AMBER }}>{board.overPlan} over plan</span>
            </>
          ) : null}
        </>
      }
      open={!!menuFrom}
      onClick={openMenu}
    />
  );
  const viewClimbs = (zoneWall?.set?.climbs ?? []).filter((c) => !c.stripped);
  const kind = zoneWall ? kindOf(ropes, zoneWall.id) : 'boulder';
  /** The map's own corner buttons (whole gym, turn) sit under the corner's Publish and stack while a zone is open. */
  const cornerTop = zone ? top + (pill ? 52 : 0) + 180 + 8 : undefined;

  const selClimb = sel?.climb ?? null;
  const selLocal = sel ? local[spotKey(sel)] : undefined;
  const selShown = sel ? shownOf(sel, selLocal) : null;
  const panelClimb: SetterClimb | null =
    selClimb && selShown
      ? { ...selClimb, grade: selShown.grade, colorId: selShown.colorId, status: selLocal?.done === undefined ? selClimb.status : selShown.done ? SETTER_STATUS.COMPLETE : SETTER_STATUS.NOT_SET }
      : null;

  return (
    <div ref={root} className="relative h-full" data-map-board>
      <Corner slot="under">{chip}</Corner>
      {pill && (
        <Corner slot="action">
          <PinkPill attr={{ 'data-pill': 'publish' }} gray={!!pill.why} disabled={publishing || inFlight > 0} shaking={publishShake} onClick={() => void publish()}>
            Publish {pill.n}
          </PinkPill>
        </Corner>
      )}
      {zone && (
        <Corner slot="side">
          <CornerStack kind="views" label="Views of the wall" items={VIEWS.map((v) => ({ ...v, on: v.id === view }))} onPick={(id) => setView(id as View)} />
        </Corner>
      )}
      <AnimatePresence>{menuFrom && <GlassMenu key={menuOf} from={menuFrom} label={menuOf === 'resets' ? 'Other walls to reset' : 'Walls of the day'} groups={menu} onPick={pickMenu} onClose={() => setMenuFrom(null)} />}</AnimatePresence>
      <div className="absolute inset-0">
        <GymFloorMap
          floor={boardFloor}
          slug={slug}
          mapFirst
          focus={lit}
          chips={false}
          colors={colors}
          label={(_w, g) => (g === null ? 'V?' : `V${g}`)}
          nameOf={(n) => n}
          onWall={onWall}
          onClimb={tapSpot}
          onBare={() => (selKey ? setSelected(null) : setZone(null))}
          selectedWallId={zone}
          alsoLit={together ? group : undefined}
          wallInset={zoneInset(top)}
          nameTag={pinTag}
          layer={layer}
          focusInset={focusInset(top)}
          dim={DIM}
          onReady={(api) => (pan.current = api.panBy)}
          cornerTop={cornerTop}
          className="h-full"
        />
      </div>
      {zoneWall && view !== 'map' && (
        // The wall page's tabs for the open zone, over the dimmed map, clear of the chips and of the stack.
        <div data-view-panel={view} className="absolute inset-x-0 top-0 bottom-0 z-[15] overflow-y-auto bg-bg/85 pr-[52px] pb-4 pl-0 backdrop-blur-md lg:pr-[80px] lg:pl-8" style={{ paddingTop: top + UNDER_CHIPS }}>
          {view === 'wall' && <WallTab slug={slug} wallId={zoneWall.id} climbs={viewClimbs} colors={day.colors} kind={kind} />}
          {view === 'setters' && <SettersView cards={setterCards(viewClimbs, new Map(Object.entries(day.names)), day.colors)} kind={kind} />}
          {view === 'tags' && <TagsView counts={tagCounts(viewClimbs, gymTags)} group={tagGroup} onGroup={setTagGroup} />}
        </div>
      )}
      {pill?.why && view === 'map' && !sel && (
        // Why the pill is grey, at the foot as the setting day says it (D11).
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-[10px] pb-[max(12px,env(safe-area-inset-bottom))]">
          <span data-why className="max-w-[calc(100vw-24px)] rounded-[18px] px-4 py-[9px] text-center text-[14px] leading-snug font-medium" style={{ background: '#1C1C20' }}>
            {pill.why}
          </span>
        </div>
      )}
      {sel && selShown && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-[10px] pb-[max(12px,env(safe-area-inset-bottom))]">
          <GradePanel
            spot={sel}
            climb={panelClimb}
            draftGrade={selShown.colorId == null ? selShown.grade : null}
            left={board.left}
            over={board.over}
            colors={tray}
            holderInitials={sel.holder && sel.holder !== me ? initialsOf(nameOf(sel.holder)) : null}
            busy={inFlight > 0}
            onGrade={pickGrade}
            onColour={(c) => pickColour(c.id)}
            onFinished={finish}
          />
        </div>
      )}
    </div>
  );
}
