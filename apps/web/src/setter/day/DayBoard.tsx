// The setting day (docs/plan/setting-day.md; the owner's pick of 2026-12-19). One map for the whole day: tap a climb to
// change it, or the first and the last coming down to strip them; take a section, set your four, publish; hold a climb and
// drag it onto another to swap the two. The map says what is marked, down and set; one line at the top says where the day stands, with the way back under it; one bar at the foot has the next step.
// Nothing stripped is lost until Publish, every step can be undone, and the map is always free to pan, zoom and turn.
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { isSpotSet, PER_SECTION, pieceName, type DownClimb, type GymPayload, type GymSlug, type JobEdit, type JobSpot, type NewJob, type ResetWall, type SetClimb, type SetterColor, type SetterFloor, type SetterJob, type SwapSide } from '@vekt/shared';
import { HOUSE_CURVE } from '../../design/curves';
import { haptic, haptics, pressFeedback } from '../../design/haptics';
import { Glass } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { ClimbRows } from '../../map/ClimbRows';
import type { MapOverlay } from '../../map/GymMap';
import { holdLook } from '../../map/holdLook';
import type { LeftClimb } from '../../map/leftClimbs';
import { liveAttrs, planAt3, screenOf, type Cam } from '../../map/liveOverlay';
import { markWidth, type Placed } from '../../map/rowLayout';
import { resetWords } from '../board/ResetPlan';
import { liftTarget } from '../board/useLift';
import { GymFloorMap } from '../GymFloorMap';
import { BehindContext } from '../frame';
import { boardRows, hiddenFloor, shown as seenOf, squareness, type BoardRows } from './tagRows';
import { Brackets, OVER_MAP, PLATE_H, bitsOf, layZones, type Section } from './Brackets';
import { doneOf, emptySpots, groupOf, gymLine, heldBy, layOut, lineOf, nextMarks, partsFor, partsOf, placeAt, placesFor, resized, shortNames, stretchOf, uOf, wallsFor, whyNot, type Marks, type Part, type Place } from './line';
import { applyToGym, useJobs, type Change } from './jobs';
import { lateJobs } from './late';
import { LensRow } from './lens/LensRow';
import { Belt } from './Belt';
import { BeltInfo } from './BeltInfo';
import './day.css';

/** The card belt: on in the builds that set VITE_BELT (live, staging, the apps), and nowhere else. */
export const BELT = import.meta.env.VITE_BELT === '1';
type Pt = [number, number];
// The board's colors are tokens (styles/tokens.css, --day-*). The hexes are for what can't read a CSS variable: the
// brackets' SVG, the map's outline, a tag's paint.
const PINK = 'var(--day-pink)';
const ON_PINK = 'var(--on-pink)';
const SOLID = 'var(--day-solid)';
const INK = 'var(--day-ink)';
const TAKEN = 'var(--taken)';
const HALO = 'var(--day-halo)';
const PINK_HEX = '#FF4FA3';
const TAKEN_HEX = '#FF5A4F';
const SOLID_HEX = '#26262A';
/** V0 to V14: most days live in the first nine, the rest are a swipe away. */
const GRADES = Array.from({ length: 15 }, (_, g) => g);
const boulders = (n: number) => `${n} boulder${n === 1 ? '' : 's'}`;
const climbs = (n: number) => `${n} climb${n === 1 ? '' : 's'}`;
/** A boulder's id on the map, apart from a climb's. No colons: the map cuts its own ids at them. */
const sid = (j: SetterJob, i: number) => `n_${j.id}_${i}`;
const parse = (id: string): [string, number] => [id.split('_')[1] ?? '', Number(id.split('_')[2])];
const isNew = (id: string) => id.startsWith('n_');

type Sel = { job: string; i: number };
type Ask = { job: string; kind: 'back' } | { job: string; kind: 'give'; i: number };
type Mode = 'grade' | 'color';
/** Something done, and the one change that takes it back: undo never touches anyone else's work. */
type Act = { text: string; back: () => void; sel?: Sel | null; mode?: Mode; /** The job this act made: undoing it would take the whole job off. */ made?: string; /** What it sent. */ does?: Change[] };

const REFUSED: Record<string, string> = {
  already_down: 'Someone already stripped part of that.',
  publishing: 'It’s going up right now. Try again in a moment.',
  is_up: 'It’s already up. Take it back to change that.',
  put_back: 'Those climbs were put back.',
  nothing_set: 'Nothing is set yet.',
  newer_climbs: 'Other boulders went up there since. Take those back first.',
  in_use: 'Some of those came down again. Put those back first.',
  changed: 'Someone changed it first. Try again.',
  started: 'Someone has started, so the count stays.',
  gone: 'That was taken off.',
  job_not_found: 'That was taken off.',
  climb_gone: 'That one just came down.',
  not_up: 'One of those isn’t up yet, so they can’t swap.',
  not_yours: 'That section isn’t yours anymore.',
  full: 'That’s as many as one area holds.',
  not_finished: 'Someone just changed a boulder. Every one needs a grade and a color first.',
  not_run_by_vekt: 'This gym’s climbs still come from Plastic.',
};

type Props = {
  slug: string;
  floor: SetterFloor;
  /** The climber map's gym, as last read. */
  gym: GymPayload;
  /** When it was read. */
  gymAt: number;
  colors: SetterColor[];
  boulder: (wallId: string) => boolean;
  /** The climbs as plan points, by id. */
  pins: Map<string, Pt>;
  /** Today was planned the old way, these walls: a link opens that board, and the old plans' reset waits for it. */
  plans: string[];
  onPlan: () => void;
  /** Walls left with an earlier day's plan, or bare: reset from here. */
  old: ResetWall[];
  lookOld: () => Promise<ResetWall[]>;
  resetOld: (walls: ResetWall[]) => Promise<string | null>;
  desktop: boolean;
  onOpen: (open: boolean) => void;
  /** Other days: the list of set days, and planning ahead. */
  onDays?: () => void;
  /** Plastic still runs this gym, and the server refuses changes: the map is to look at. */
  viewOnly?: boolean;
};

export function DayBoard({ slug, floor, gym: gymRead, gymAt, colors, boulder, pins, plans, onPlan, old, lookOld, resetOld, desktop, onOpen, onDays, viewOnly = false }: Props) {
  // Silver Street only until it has been tried at the other gyms.
  const beltOn = BELT && slug === 'sst';
  const reduced = useReducedMotion() ?? false;
  /** One climb marked and no second: it is picked, to change it, and may be where a strip starts. */
  const [marks, setMarks] = useState<Marks>(none);
  /** Strip climbs was pressed: the next climb tapped is the first coming down, with no card over it. */
  const [arming, setArming] = useState(false);
  /** The picked climb was changed: the next tap opens another climb, and strips nothing. */
  const [edited, setEdited] = useState(false);
  const [card, setCard] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  /** Which way along the line is to the right, for someone facing the wall: fixed while the belt is up. */
  const [flip, setFlip] = useState(false);
  /** A climb held off the wall, the one it would trade places with, and whether that one can't. */
  const [lift, setLift] = useState<{ id: string; to: string | null; no: boolean } | null>(null);
  const [wall, setWall] = useState<string | null>(null);
  const [near, setNear] = useState<{ points: Pt[]; atLeast: number; angle?: number; n: number } | null>(null);
  const [takenBy, setTakenBy] = useState<Sel | null>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [selected, setSel] = useState<Sel | null>(null);
  const [mode, setMode] = useState<Mode>('grade');
  const [adding, setAdding] = useState<Place | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** Clearing old plans: the walls as they stood when asked, and those the setter left out. */
  const [clearing, setClearing] = useState<{ walls: ResetWall[]; not: Set<string>; busy?: boolean } | null>(null);
  const [acts, setActs] = useState<Act[]>([]);
  const [far, setFar] = useState(true);
  const glides = useRef(0);
  const needAt = useRef<(angle: number) => BoardRows['need']>(() => new Map());
  const over = useRef<MapOverlay | null>(null);
  const tapped = useRef<Pt>([0, 0]);
  const touching = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const behind = useContext(BehindContext);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const refused = (c: Change, code: string) => {
    // What was refused never happened: there is nothing to undo.
    setActs((l) => {
      const k = l.map((a) => !!a.does?.includes(c)).lastIndexOf(true);
      return k < 0 ? l : l.filter((_, i) => i !== k);
    });
    if (code === 'taken' && c.do === 'edit' && c.edit.op === 'claim') {
      navigator.vibrate?.([20, 40, 20]);
      setSel(null);
      return setTakenBy({ job: c.job, i: c.edit.section * PER_SECTION });
    }
    if (c.do === 'new' || c.do === 'off') calm();
    setNote(code === 'taken' ? 'Someone else has that section now.' : (REFUSED[code] ?? 'That didn’t go through. Try again.'));
  };
  // Plastic runs the gym: any job left open is only in the way, as every change to it is refused. None is shown or polled.
  const { data, waiting, failed, change, offline, stuck } = useJobs(slug, refused, !viewOnly);
  const gym = useMemo(() => waiting.reduce(applyToGym, gymRead), [waiting, gymRead]);
  const me = data?.me ?? '';
  const jobs = useMemo(() => (viewOnly ? [] : (data?.jobs ?? [])), [data, viewOnly]);
  const short = useMemo(() => shortNames(data?.names ?? {}), [data?.names]);
  const hexOf = useMemo(() => new Map(colors.map((c) => [c.id, c.hex])), [colors]);

  // ----- the gym: one copy for the map, so a climb coming down never moves the camera -----
  const [climber, setClimber] = useState(gymRead);
  /** Old climbs went back up on a bare wall: the map takes the gym's next read, so the wall stands full again. */
  const refill = useRef(0);
  useEffect(() => {
    if (!refill.current || gymAt <= refill.current) return;
    refill.current = 0;
    setClimber(gymRead);
  }, [gymRead, gymAt]);
  const mapFloor = useMemo(() => floor, [floor.walls.map((w) => `${w.id}${w.setDate}`).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Climbs put back a moment ago, until the gym's next read has them again. */
  const lag = useRef(new Map<string, { c: DownClimb; at: number }>());
  const downNow = useRef(new Map<string, DownClimb>());
  /** Boulders of today's jobs as the gym map knows them: drawn from the job, never as a second tag. */
  const ours = useRef(new Set<string>());
  const base = useMemo(() => {
    const down = new Map(jobs.flatMap((j) => j.climbs.map((c) => [c.id, c] as const)));
    for (const [id, c] of downNow.current) if (!down.has(id)) lag.current.set(id, { c, at: Date.now() });
    downNow.current = down;
    for (const [id, l] of lag.current) if (down.has(id) || l.at < gymAt) lag.current.delete(id);
    for (const j of jobs) for (const id of Object.values(j.live)) ours.current.add(id);
    const list = new Map<string, DownClimb>();
    for (const c of gym.climbs) {
      const pin = pins.get(c.id);
      if (pin && !c.isFeature) list.set(c.id, { id: c.id, wallId: c.wallId, grade: c.grade, hex: c.holdColor, pin, index: c.spatialIndex });
    }
    for (const [id, c] of down) list.set(id, c);
    for (const [id, l] of lag.current) if (!list.has(id)) list.set(id, l.c);
    for (const id of ours.current) if (!down.has(id)) list.delete(id);
    return [...list.values()];
  }, [gym, gymAt, jobs, pins]);
  const baseKey = base.map((c) => `${c.id} ${c.wallId} ${c.index} ${c.grade}${c.hex}`).sort().join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt when the climbs change, not on every read of the same ones
  const line = useMemo(() => gymLine(climber, base, boulder), [climber, baseKey, boulder]);
  const regionOf = useMemo(() => new Map(line.walls.map((w) => [w.id, w.region])), [line]);
  const nameOf = (id: string) => pieceName(slug as GymSlug, climber.walls.find((w) => w.id === id)?.name ?? '');

  const gone = useMemo(() => new Set(jobs.flatMap((j) => j.down)), [jobs]);
  const stretch = useMemo(() => stretchOf(line, marks, gone), [line, marks, gone]);
  const picked = marks.a && !marks.b ? (line.byId.get(marks.a) ?? null) : null;
  const marked = useMemo(() => new Set(stretch.map((c) => c.id)), [stretch]);
  const job = jobs.find((j) => j.id === cur) ?? null;
  // Someone may have given the section up, or put the climbs back, since it was picked.
  const selJob = selected ? jobs.find((j) => j.id === selected.job) : undefined;
  const sel = selected && selJob?.spots[selected.i] && (selJob.state === 'open' ? !!heldBy(selJob, selected.i) : isSpotSet(selJob.spots[selected.i]!)) ? selected : null;
  /** It went up from another phone with this setter's boulder still to do. */
  const cutOff = !sel && !!selected && selJob?.state === 'up';
  const spot = sel ? selJob!.spots[sel.i]! : undefined;
  /** What the slider lights: the climb's own grade and color. A grade climbers don't see yet comes from the setters' floor. */
  const own = useMemo(() => {
    if (!picked) return null;
    const known = floor.walls.flatMap((w) => w.climbs).find((c) => c.live === picked.id);
    const like = colors.filter((c) => c.hex.toLowerCase() === picked.hex.toLowerCase());
    return { grade: /^V\d+$/.test(picked.grade) ? Number(picked.grade.slice(1)) : (known?.grade ?? null), colorId: (like.find((c) => c.id === known?.colorId) ?? like[0])?.id ?? known?.colorId ?? null };
  }, [picked, floor, colors]);
  const open = jobs.filter((j) => j.state === 'open');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const late = data ? lateJobs(open, now, data.timezone) : { jobs: [], text: '' };

  // The picked climb was stripped on another phone: there is nothing left to change.
  useEffect(() => {
    if (marks.a && !marks.b && gone.has(marks.a)) setMarks(none);
  }, [marks, gone]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);

  // The words sit straight on the map: whatever slides under them, or under a corner button, fades out (day.css).
  // Behind the Settings sheet nothing moves, so nothing is looked at.
  useEffect(() => {
    if (behind) return;
    const look = () => {
      if (!root.current) return;
      const words = [...root.current.querySelectorAll(OVER_MAP)].map((e) => e.getBoundingClientRect());
      const hits = [...root.current.querySelectorAll<HTMLElement>('[data-spot],[data-climb-id][data-chip-wall],[data-setter-label]')].map((e) => {
        const a = e.getBoundingClientRect();
        return [e, a.width > 0 && words.some((b) => a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 4 && a.bottom > b.top - 4)] as const;
      });
      for (const [e, hit] of hits) if (hit !== e.hasAttribute('data-under')) e.toggleAttribute('data-under', hit);
    };
    const t = setInterval(look, 120);
    return () => clearInterval(t);
  }, [behind]);

  // ----- doing and undoing -----
  const act = (text: string, does: Change[], back: () => void, undoSel?: Sel | null, was?: Mode, made?: string) => {
    if (does.length) change(...does);
    setActs((l) => [...l.slice(-9), { text, back, sel: undoSel, mode: was, made, does }]);
  };
  /** Everyone else with a section of it, or a boulder to their name. */
  const others = (j: SetterJob) => [...new Set(j.who.filter((w): w is string => !!w && w !== me))];
  const ed = (j: SetterJob, edit: JobEdit): Change => ({ do: 'edit', job: j.id, edit });
  const undo = () => {
    const last = acts.at(-1);
    if (!last) return;
    clearTimeout(timer.current);
    // Others have started in it since: taking it all off is asked about first, never done by an undo.
    const made = jobs.find((j) => j.id === last.made);
    if (made && others(made).length) {
      setActs((l) => l.slice(0, -1));
      calm();
      setCur(made.id);
      return setAsk({ job: made.id, kind: 'back' });
    }
    setActs((l) => l.slice(0, -1));
    setAsk(null);
    setAdding(null);
    setTakenBy(null);
    if (last.sel || picked) setMarks(none);
    setSel(last.sel ?? null);
    if (last.sel) setCur(last.sel.job);
    setMode(last.mode ?? 'grade');
    setNote(`Undid: ${last.text}`);
    last.back();
  };

  // The last of the crew finished (or someone published) while it asked whether to wait: nothing left to ask.

  // ----- the camera: it moves when you open something, then it is yours -----
  /** The turn the map itself last made: anything past it is theirs. */
  const aimed = useRef(0);
  /** The camera as it stands this frame, mid-glide too: `over` is only where it last came to rest. */
  const camNow = useRef<{ from: MapOverlay['live']; at: Cam; rest: Cam['view'] } | null>(null);
  const seeLive = (o: MapOverlay) => {
    const at = { view: o.view, angle: o.angle };
    // Drawn again part way through a glide, `o` still holds the last rest: only a new rest counts.
    if (camNow.current?.from === o.live && camNow.current.rest === o.view) return;
    if (camNow.current?.from === o.live) Object.assign(camNow.current, { at, rest: o.view });
    else {
      const mine = (camNow.current = { from: o.live, at, rest: o.view });
      o.live.subscribe(({ cam }) => {
        mine.at = cam;
        if (import.meta.env.DEV) (window as unknown as { cam: Cam }).cam = cam;
      });
    }
    if (import.meta.env.DEV) (window as unknown as { cam: Cam }).cam = at;
  };
  /** The smallest turn, either way, that shows these bits of wall well enough to work on. None if they already are. */
  const facingAngle = (list: Part[]) => {
    const long = (p: Part) => line.faces.get(p.wallId)!.length * (p.to - p.from);
    const all = list.reduce((s, p) => s + long(p), 0) || 1;
    const score = (a: number) => list.reduce((s, p) => s + squareness(line.faces.get(p.wallId)!, a, p.from, p.to) * long(p), 0) / all;
    const seen = (a: number) => list.reduce((s, p) => s + seenOf(line.faces.get(p.wallId)!, a, p.from, p.to) * long(p), 0) / all;
    const from = camNow.current?.at.angle ?? 0;
    const turns = Array.from({ length: 121 }, (_, i) => from + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 60);
    // Every boulder in sight first, then square enough to read; the nearest such turn wins.
    const most = Math.max(...turns.map(seen)) - 0.02;
    const good = turns.filter((a) => seen(a) >= most);
    const enough = Math.min(0.6, 0.9 * Math.max(...good.map(score)));
    // Of those, the first where the whole stretch fits on screen with its grades readable; else the one that comes nearest to it.
    const clear = good.filter((a) => score(a) >= enough);
    let best = clear[0] ?? from;
    let least = Infinity;
    for (const a of clear.filter((_, i) => i % 4 === 0)) {
      const over = closeAt(list, a) / fitAt(list, a);
      if (over <= 1) return a;
      if (over < least - 0.05) [best, least] = [a, over];
    }
    return best;
  };
  /** The zoom that fits this stretch in the free part of the screen, and the one its grades need to be readable. */
  const spread = (list: Part[], angle: number) => {
    const at = list.flatMap((p) => lineOf(line.faces.get(p.wallId)!, p.from, p.to)).map((q) => screenOf({ view: { k: 1, x: 0, y: 0 }, angle }, [q[0], q[1], 0]));
    const [xs, ys] = [at.map((q) => q[0]), at.map((q) => q[1])];
    return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] as const;
  };
  const fitAt = (list: Part[], angle: number) => {
    const [w, h] = spread(list, angle);
    const [sw, sh] = over.current?.size ?? [390, 844];
    const inset = desktop ? DESK : PHONE;
    return Math.min((sw - inset[0] - inset[2]) / (w || 1), (sh - inset[1] - inset[3]) / (h || 1));
  };
  const closeAt = (list: Part[], angle: number) => {
    const need = needAt.current(angle);
    return Math.max(...list.map((p) => need.get(p.wallId)?.k19 ?? 1.5));
  };
  const look = (bits: Part[], fits = false) => {
    const some = bits.filter((p) => line.faces.get(p.wallId)?.segs.length);
    if (!some.length) return;
    // A bit of wall too short to place in the gym shows some wall either side of it.
    const list = some.length > 1 ? some : some.map((p) => { const pad = Math.max(0, 0.4 - (p.to - p.from)) / 2; return { ...p, from: Math.max(0, p.from - pad), to: Math.min(1, p.to + pad) }; });
    const angle = facingAngle(list);
    // This turn is the map's, not theirs.
    if (gymAngle.current !== undefined && camNow.current) gymAngle.current += camNow.current.at.angle - aimed.current;
    aimed.current = angle;
    setNear({ points: list.flatMap((p) => lineOf(line.faces.get(p.wallId)!, p.from, p.to)), atLeast: fits ? 1.5 : Math.min(5.5, closeAt(list, angle)), angle, n: ++glides.current });
    setWall(list[0]!.wallId);
  };
  /** The way the whole gym was facing when they went in, plus any turn of their own since: going back out keeps to it. */
  const gymAngle = useRef<number | undefined>(undefined);
  const goHome = () => setNear({ points: [], atLeast: 0, angle: gymAngle.current === undefined || !camNow.current ? undefined : gymAngle.current + camNow.current.at.angle - aimed.current, n: ++glides.current });
  /** Brings one climb into sight above the belt, with as much of its zone as fits. Already in sight: the map stays put. */
  const reach = (p: Place) => {
    const f = line.faces.get(p.wallId);
    const o = over.current;
    if (!f || !o || !camNow.current) return;
    const inSight = (a: number) => seenOf(f, a, Math.max(0, p.u - 0.03), Math.min(1, p.u + 0.03)) >= 0.5;
    // Another zone comes into view whole, not hanging off the edge.
    const there = Array.from({ length: 11 }, (_, i) => i / 10).filter((u) => !offScreen({ wallId: p.wallId, u }, 12, 200)).length;
    if (inSight(camNow.current.at.angle) && !offScreen(p, 30, 230) && (p.wallId === wall || there >= 10)) return setWall(p.wallId);
    // It faces them already: the map only slides, at the zoom and turn they have, to the whole zone or, too long for the
    // screen, to the climb.
    const { at } = camNow.current;
    const k = at.view.k;
    const whole: Part[] = [{ wallId: p.wallId, from: 0, to: 1 }];
    if (inSight(at.angle)) {
      const on = (q: Pt) => screenOf(at, [q[0], q[1], 0]);
      const ends = lineOf(f, 0, 1).map(on);
      const mid = (i: 0 | 1) => (Math.min(...ends.map((q) => q[i])) + Math.max(...ends.map((q) => q[i]))) / 2;
      const [x, y] = fitAt(whole, at.angle) >= k ? [mid(0), mid(1)] : on(lineOf(f, p.u, Math.min(1, p.u + 1e-3))[0]!);
      const inset = desktop ? DESK : PHONE;
      const [w, h] = [(o.size[0] - inset[0] - inset[2]) / 2, (o.size[1] - inset[1] - inset[3]) / 2];
      const points = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Pt => { const q = planAt3(at, [x + i * w, y + j * h], 0); return [q[0], q[1]]; });
      setNear({ points, atLeast: k, angle: at.angle, n: ++glides.current });
      return setWall(p.wallId);
    }
    const bits = [1, 0.7, 0.5, 0.4].map((w): Part => { const from = Math.max(0, Math.min(1 - w, p.u - w / 2)); return { wallId: p.wallId, from, to: from + w }; });
    const fits = bits.find((b) => {
      const angle = facingAngle([b]);
      return inSight(angle) && closeAt([b], angle) <= fitAt([b], angle) * 1.05;
    });
    look([fits ?? bits.at(-1)!]);
  };
  // Pinched all the way out: nothing is open any more, so nothing old is waiting when the next zone opens.
  useEffect(() => {
    if (!far) return;
    setCard(null);
    setInfo(false);
    setWall(null);
  }, [far]);
  /** The bits of wall under some of a job's boulders. */
  const under = (j: SetterJob, is: number[]): Part[] => {
    const at = placesFor(line, j);
    const by = new Map<string, number[]>();
    for (const i of is) if (at[i]) by.set(at[i]!.wallId, [...(by.get(at[i]!.wallId) ?? []), at[i]!.u]);
    return [...by].map(([wallId, us]) => ({ wallId, from: Math.max(0, Math.min(...us) - 0.06), to: Math.min(1, Math.max(...us) + 0.06) }));
  };
  /** Off the screen, or under the row at the foot. */
  const offScreen = (p: Place | undefined, side = 10, foot = 150) => {
    const o = over.current;
    const q = p && lineOf(line.faces.get(p.wallId)!, p.u, Math.min(1, p.u + 1e-3))[0];
    if (!o || !q || !camNow.current) return false;
    const s = screenOf(camNow.current.at, [q[0], q[1], 0]);
    return s[0] < side || s[0] > o.size[0] - side || s[1] < 90 || s[1] > o.size[1] - foot;
  };
  const calm = () => (clearTimeout(timer.current), setTakenBy(null), setSel(null), setAsk(null), setAdding(null));
  const openJob = (j: SetterJob, wallId = wallsFor(j)[0]!) => {
    calm();
    setCard(null);
    setInfo(false);
    setCur(j.id);
    const parts = partsFor(line, j);
    look(parts.length ? parts : [{ wallId, from: 0, to: 1 }]);
  };
  const go = (id: string) => {
    if (!line.faces.get(id)?.segs.length) return;
    const j = marks.a ? undefined : [...jobs].reverse().find((x) => x.state === 'open' && wallsFor(x).includes(id));
    if (j) return openJob(j, id);
    calm();
    setCard(null);
    setInfo(false);
    setCur(null);
    look([{ wallId: id, from: 0, to: 1 }]);
  };

  // ----- taps -----
  /** Always opens on the grades, its own lit: a wrong one is put right by tapping the boulder off and on. */
  const choose = (j: SetterJob, i: number) => {
    calm();
    setMarks(none);
    setCur(j.id);
    setSel({ job: j.id, i });
    setMode('grade');
  };
  const claim = (j: SetterJob, i: number) => {
    const section = Math.floor(i / PER_SECTION);
    act('your section', [ed(j, { op: 'claim', section })], () => change(ed(j, { op: 'release', section, clear: false })));
    pressFeedback('tick');
    const g = groupOf(j, i);
    choose(j, g.find((k) => !isSpotSet(j.spots[k]!)) ?? i);
    look(under(j, g), true);
  };
  /** Whether the line's order runs right to left on the screen along this wall, as the camera stands. */
  const leftward = (wallId: string) => {
    const o = camNow.current?.at;
    const f = line.faces.get(wallId);
    const x = (u: number) => { const q = lineOf(f!, u, u + 1e-3)[0]!; return screenOf(o!, [q[0], q[1], 0])[0]; };
    return !!o && !!f && x(0.02) > x(0.97);
  };
  const arm = () => (calm(), setCard(null), setInfo(false), setCur(null), setArming(true), pressFeedback('tick'));
  const toBelt = (id: string) => {
    const c = cardOf.get(id);
    if (!c) return;
    calm();
    setCur(null);
    setInfo(false);
    pressFeedback('tick');
    if (!cardAt || regionOf.get(cardOf.get(cardAt)!.wallId) !== regionOf.get(c.wallId)) setFlip(leftward(c.wallId));
    setCard(id);
    reach(c);
  };
  const tapClimb = (id: string) => {
    if (id === 'add') return setAdding(null);
    if (arming && isNew(id)) return;
    if (isNew(id)) {
      const [jid, i] = parse(id);
      const j = jobs.find((x) => x.id === jid);
      if (!j) return;
      if (beltOn && j.state === 'up' && isSpotSet(j.spots[i]!) && !marks.a) return toBelt(id);
      const who = heldBy(j, i);
      if (!who && j.state === 'open') return claim(j, i);
      // Anyone's boulder: changing it for them leaves their section theirs.
      if (sel?.job !== jid || sel.i !== i) return (choose(j, i), offScreen(placesFor(line, j)[i]) && look(under(j, groupOf(j, i)), true));
      // The same spot again: puts it down, nothing more.
      return calm();
    }
    const c = line.byId.get(id);
    if (!c) return;
    // The first of a strip, as a stretch of one: the next tap on a climb is the last, or plus and minus count from here.
    if (arming) {
      setArming(false);
      calm();
      setCur(null);
      setEdited(false);
      setMarks({ a: id, b: id });
      return pressFeedback('tick');
    }
    if (beltOn && !marks.a && (!job || job.state === 'up')) return toBelt(id);
    const was = marks;
    calm();
    setCur(null);
    setEdited(false);
    pressFeedback('tick');
    // It was changed, so it was not the start of a strip: it is put down, or another is picked.
    if (picked && edited) return setMarks(id === was.a ? none : pick(c));
    // A stretch stays on one feature: a climb somewhere else starts a new one.
    const next = nextMarks(line, was, id);
    if (next.a && !next.b) return setMarks(pick(c));
    setMarks(next);
    act('that climb', [], () => setMarks(was));
  };
  /** Picks one climb that is up: the slider opens on its grade. */
  const pick = (c: DownClimb): Marks => {
    setMode('grade');
    const u = uOf(line, c.wallId, c.index);
    if (offScreen({ wallId: c.wallId, u })) look([{ wallId: c.wallId, from: Math.max(0, u - 0.06), to: Math.min(1, u + 0.06) }], true);
    return { a: c.id, b: null };
  };
  /** Where two walls meet, finger-sized targets overlap: the tag whose middle is nearest the finger is the one meant. */
  const nearestTag = (id: string): string => {
    const r = root.current!.getBoundingClientRect();
    const [x, y] = [tapped.current[0] + r.x, tapped.current[1] + r.y];
    const off = (e: HTMLElement) => {
      const b = e.getBoundingClientRect();
      return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y);
    };
    const hit = document.elementsFromPoint(x, y).filter((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.tap);
    return hit.sort((m, n) => off(m) - off(n))[0]?.dataset.tap ?? id;
  };
  /** On the whole gym, finger-sized names overlap too: the name whose words are nearest the finger is the one meant. */
  const nearestName = (id: string): string => {
    const r = root.current!.getBoundingClientRect();
    const [x, y] = [tapped.current[0] + r.x, tapped.current[1] + r.y];
    const off = (e: Element) => {
      const b = (e.firstElementChild ?? e).getBoundingClientRect();
      return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y);
    };
    const hit = document.elementsFromPoint(x, y).filter((e) => e instanceof HTMLElement && !!e.dataset.setterLabel);
    return hit.sort((m, n) => off(m) - off(n))[0]?.getAttribute('data-setter-label') ?? id;
  };
  /** The spot on a wall's foot nearest the last tap. */
  const spotAt = (ids: string[], reach: number): Place | null => {
    const o = over.current;
    if (!o) return null;
    let best: (Place & { d: number }) | null = null;
    for (const wallId of ids)
      for (let k = 0; k <= 80; k++) {
        const u = 0.01 + (k / 80) * 0.98;
        const f = line.faces.get(wallId);
        const q = f && lineOf(f, u, u + 1e-4)[0];
        if (!q) continue;
        const s = screenOf({ view: o.view, angle: o.angle }, [q[0], q[1], 0]);
        const d = Math.hypot(s[0] - tapped.current[0], s[1] - tapped.current[1] + 14);
        if (d < reach && (!best || d < best.d)) best = { wallId, u, d };
      }
    const b = best;
    if (!b || open.some((j) => partsFor(line, j).some((p) => p.wallId === b.wallId && b.u > p.from && b.u < p.to))) return null;
    return { wallId: b.wallId, u: b.u };
  };
  /** A tap on bare wall or floor: closes what is open, else offers a new boulder there. */
  const bare = (id?: string) => {
    if (far || !wall || arming) return;
    if (takenBy) return setTakenBy(null);
    if (sel || ask || adding) return calm();
    if (picked) return setMarks(none);
    if (cardAt) return info ? setInfo(false) : setCard(null);
    if (marks.a || viewOnly) return;
    const at = spotAt(id ? [id] : line.walls.filter((w) => w.region === regionOf.get(wall)).map((w) => w.id), id ? 1e4 : 36);
    if (at) setAdding(at);
  };
  const tapWall = (raw: string) => {
    const id = nearestName(raw.replace(/^name:/, ''));
    if (clearing) {
      const w = clearing.walls.find((x) => x.wallId === id);
      if (!w || clearing.busy) return;
      if (!w.allowed) return setNote('A head setter has to reset that one');
      const not = new Set(clearing.not);
      if (!not.delete(id)) not.add(id);
      return setClearing({ ...clearing, not });
    }
    return id === wall && !far ? bare(id) : go(id);
  };

  // ----- plans left from an earlier day -----
  const askOld = async () => {
    try {
      const walls = await lookOld();
      if (walls.length) setClearing({ walls, not: new Set(walls.filter((w) => !w.allowed).map((w) => w.wallId)) });
      else setNote('Someone reset those already');
    } catch {
      setNote('That didn’t go through. Try again.');
    }
  };
  const toClear = clearing ? clearing.walls.filter((w) => !clearing.not.has(w.wallId)) : [];
  const clearOld = async () => {
    if (!clearing || clearing.busy) return;
    setClearing({ ...clearing, busy: true });
    if (toClear.some((w) => w.restore)) refill.current = Date.now();
    const why = await resetOld(toClear);
    if (why) refill.current = 0;
    setClearing(null);
    setNote(why ?? (toClear.length === 1 ? `${toClear[0]!.name} reset` : `${toClear.length} walls reset`));
  };

  // ----- acts -----
  const strip = () => {
    const was = marks;
    const count = Math.min(16, stretch.length);
    const parts = partsOf(line, stretch);
    const body: NewJob = { id: crypto.randomUUID(), kind: 'strip', down: stretch.map((c) => c.id), setters: Math.max(1, Math.min(4, Math.ceil(stretch.length / PER_SECTION))), spots: emptySpots(line, layOut(line, parts, count)) };
    pressFeedback('tick');
    act(`strip ${climbs(stretch.length)}`, [{ do: 'new', job: body.id, body, climbs: stretch }], () => (change({ do: 'off', job: body.id }), setMarks(was)), undefined, undefined, body.id);
    calm();
    setMarks(none);
    setCur(body.id);
    look(parts);
  };
  const cancel = (j: SetterJob) => {
    act(j.kind === 'strip' ? 'putting climbs back' : 'taking those off', [{ do: 'off', job: j.id }], () => (change({ do: 'open', job: j.id, was: j }), setCur(j.id)));
    calm();
    setCur(null);
  };
  const started = (s: JobSpot | undefined): s is JobSpot => !!s && (s.grade !== null || s.colorId !== null);
  const giveUp = (j: SetterJob, i: number, clear: boolean) => {
    const section = Math.floor(i / PER_SECTION);
    const spots = groupOf(j, i).map((k) => ({ id: j.spots[k]!.id, grade: j.spots[k]!.grade, colorId: j.spots[k]!.colorId }));
    act('giving up your section', [ed(j, { op: 'release', section, clear })], () => change(ed(j, { op: 'claim', section, spots })));
    calm();
  };
  const removeOne = (j: SetterJob, i: number) => {
    if (j.spots.length === 1) return cancel(j);
    act('taking that boulder off', [ed(j, { op: 'remove', id: j.spots[i]!.id })], () => change(ed(j, { op: 'add', spot: j.spots[i]!, at: i })));
    calm();
  };
  const publish = (j: SetterJob) => {
    pressFeedback('tick');
    act(`publishing ${boulders(doneOf(j))}`, [{ do: 'publish', job: j.id }], () => change({ do: 'open', job: j.id }));
    calm();
  };
  const takeBack = (j: SetterJob) => {
    act('taking it back', [{ do: 'open', job: j.id }], () => change({ do: 'publish', job: j.id }));
    const mine = cutOff ? selected : null;
    calm();
    if (mine) setSel(mine); // straight back to the boulder it cut off
  };
  const size = (j: SetterJob, count: number, setters: number) =>
    act('that change', [ed(j, { op: 'resize', setters, spots: emptySpots(line, layOut(line, partsFor(line, j), count)) })], () => change(ed(j, { op: 'resize', setters: j.setters, spots: j.spots })));
  const put = (patch: { grade: number } | { colorId: string }) => {
    if (adding) {
      const s: JobSpot = { ...placeAt(line, adding), id: crypto.randomUUID(), grade: null, colorId: null, ...patch };
      const j = job?.kind === 'fill' && job.state === 'open' ? job : null;
      const id = j?.id ?? crypto.randomUUID();
      if (j) act('that boulder', [ed(j, { op: 'add', spot: s })], () => change(ed(j, { op: 'remove', id: s.id })));
      else act('that boulder', [{ do: 'new', job: id, body: { id, kind: 'fill', down: [], setters: 1, spots: [s] }, climbs: [] }], () => change({ do: 'off', job: id }), undefined, undefined, id);
      setAdding(null);
      setCur(id);
      setSel({ job: id, i: j?.spots.length ?? 0 });
      return setMode('color');
    }
    const graded = 'grade' in patch;
    if (picked && own) {
      const id = picked.id;
      const now = { ...own, ...patch };
      if (now.grade !== own.grade || now.colorId !== own.colorId) {
        const to = (set: SetClimb, look: { grade?: string; hex?: string }): Change => ({ do: 'climb', id, set, look });
        const [does, back] = 'grade' in patch
          ? [to(patch, { grade: `V${patch.grade}` }), to({ grade: own.grade }, { grade: picked.grade })]
          : [to(patch, { hex: hexOf.get(patch.colorId) }), to({ colorId: own.colorId }, { hex: picked.hex })];
        act('grade' in patch ? `V${patch.grade}` : 'that color', [does], () => (change(back), setMarks({ a: id, b: null }), setEdited(edited)), undefined, graded ? 'grade' : 'color');
        setEdited(true);
      }
      return graded ? setMode('color') : undefined;
    }
    if (!sel || !spot || !job) return;
    const was = spot;
    const next = { ...spot, ...patch };
    if (next.grade === was.grade && next.colorId === was.colorId) return graded ? setMode('color') : undefined; // The same one again: nothing to save.
    act(graded ? `V${patch.grade}` : 'that color', [ed(job, { op: 'set', id: was.id, ...patch })], () => change(ed(job, { op: 'set', id: was.id, grade: was.grade, colorId: was.colorId })), sel, graded ? 'grade' : 'color');
    if (graded) return setMode('color');
    if (!isSpotSet(next)) return setMode('grade');
    if (isSpotSet(was) || heldBy(job, sel.i) !== me) return; // A change to a finished boulder, or to someone else's: stay on it.
    const rest = job.spots.map((s, k) => (k === sel.i ? next : s));
    const g = groupOf(job, sel.i);
    const n = g.find((k) => !isSpotSet(rest[k]!) && heldBy(job, k) === me) ?? rest.findIndex((s, k) => !isSpotSet(s) && heldBy(job, k) === me);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (n < 0) return setSel(null);
      setSel({ job: job.id, i: n });
      setMode(rest[n]!.grade === null ? 'grade' : 'color');
      if (!g.includes(n) || offScreen(placesFor(line, job)[n])) look(under(job, groupOf(job, n)), true);
    }, 260);
  };

  // ----- holding a climb and dragging it onto another -----
  type Held = { side: SwapSide; live: string | null; up: boolean; tag: { text: string; hex: string } | null; place: Place };
  const heldOf = (id: string): Held | null => {
    if (isNew(id)) {
      const [jid, i] = parse(id);
      const j = jobs.find((x) => x.id === jid);
      const s = j?.spots[i];
      return j && s ? { side: { job: j.id, id: s.id, wallId: s.wallId, order: s.order, pin: s.pin }, live: j.live[s.id] ?? null, up: j.state === 'up', tag: started(s) ? { text: s.grade === null ? '' : `V${s.grade}`, hex: hexOf.get(s.colorId ?? '') ?? SOLID_HEX } : null, place: placesFor(line, j)[i]! } : null;
    }
    const c = line.byId.get(id);
    return c ? { side: { job: null, id: c.id, wallId: c.wallId, order: c.index, pin: c.pin }, live: c.id, up: true, tag: { text: c.grade, hex: c.hex }, place: { wallId: c.wallId, u: uOf(line, c.wallId, c.index) } } : null;
  };
  const swap = (from: Held, to: Held) => {
    const [a, b] = [from.side, to.side];
    const live = { a: from.live, b: to.live };
    // The way back: each from where it is now. Between two jobs, each boulder is in the other's job by then.
    const at = (s: SwapSide, p: SwapSide): SwapSide => ({ ...p, id: s.id, job: a.job && b.job ? p.job : s.job });
    act('the swap', [{ do: 'swap', swap: { a, b }, live }], () => change({ do: 'swap', swap: { a: at(a, b), b: at(b, a) }, live }));
    haptic('commit');
    calm();
    setMarks(none);
    setEdited(false);
    if (wall && regionOf.get(b.wallId) !== regionOf.get(wall)) look([{ wallId: b.wallId, from: Math.max(0, to.place.u - 0.1), to: Math.min(1, to.place.u + 0.1) }], true);
  };
  const drag = useRef<{ from: Held; id: string; start: Pt; at: Pt; to: string | null; no: boolean; /** Since when it has been at an edge. */ edgeAt: number; raf: number } | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const pan = useRef<((dx: number, dy: number) => Pt) | null>(null);
  const live = useRef({ heldOf });
  live.current = { heldOf };
  /** Every frame it is held: the tag goes under the finger, the map slides along near an edge, and the nearest climb is the one it lands on. */
  const carry = () => {
    const d = drag.current;
    const box = root.current?.getBoundingClientRect();
    if (!d || !box) return;
    const [x, y] = [d.at[0] - box.x, d.at[1] - box.y];
    if (ghost.current) ghost.current.style.transform = `translate(${x}px, ${y}px)`;
    // A climb picked up near an edge stays put until the finger heads for that edge.
    const toward = (k: 0 | 1, size: number) => {
      const [v, by] = [k ? y : x, d.at[k] - d.start[k]];
      return v < EDGE && by < -8 ? 1 : v > size - EDGE && by > 8 ? -1 : 0;
    };
    const edge = [toward(0, box.width), toward(1, box.height)] as const;
    const now = performance.now();
    if (!edge[0] && !edge[1]) d.edgeAt = 0;
    else if (!d.edgeAt) d.edgeAt = now;
    // A moment first, so a climb right at the edge can be dropped on.
    else if (now - d.edgeAt > EDGE_WAIT_MS) pan.current?.(edge[0] * EDGE_STEP, edge[1] * EDGE_STEP);
    const tags = [...root.current!.querySelectorAll<HTMLElement>('[data-tap]:not([data-under])')].map((e) => {
      const r = e.getBoundingClientRect();
      return { key: e.dataset.tap!, x: r.x + r.width / 2, y: r.y + r.height / 2, w: 0 };
    });
    const to = liftTarget({ x: d.at[0], y: d.at[1] }, tags, d.id);
    const no = !!to && live.current.heldOf(to)?.up !== d.from.up;
    if (to !== d.to || no !== d.no) {
      [d.to, d.no] = [to, no];
      if (to && !no) haptics.selectionChanged();
      setLift({ id: d.id, to, no });
    }
    d.raf = requestAnimationFrame(carry);
  };
  useEffect(() => () => cancelAnimationFrame(drag.current?.raf ?? 0), []);
  const hold = {
    onOpen: (raw: string, _wall: string, _tag: DOMRect, at: Pt) => {
      const near = nearestTag(raw);
      const [id, from] = [near, raw].map((k) => [k, heldOf(k)] as const).find(([, h]) => h?.tag) ?? [raw, null];
      if (!from || ask || clearing) return false as const;
      haptic('commit');
      drag.current = { from, id, start: at, at, to: null, no: false, edgeAt: 0, raf: requestAnimationFrame(carry) };
      setLift({ id, to: null, no: false });
    },
    onMove: (at: Pt) => {
      if (drag.current) drag.current.at = at;
    },
    onEnd: (at: Pt | null) => {
      const d = drag.current;
      if (!d) return;
      cancelAnimationFrame(d.raf);
      drag.current = null;
      setLift(null);
      const to = at && d.to ? heldOf(d.to) : null;
      if (!to) return;
      if (d.no) return setNote(REFUSED.not_up!);
      swap(d.from, to);
    },
  };

  // The belt: every climb of the feature, left to right for someone facing it; round an island it has no end.
  // Everything climbers have up, today's boulders with the rest, in the line's order.
  const cardOf = useMemo(() => {
    const today = jobs.filter((j) => j.state === 'up').flatMap((j) => placesFor(line, j).flatMap((p, i) => { const s = j.spots[i]!; return isSpotSet(s) ? [{ id: sid(j, i), live: j.live[s.id] ?? null, wallId: p.wallId, u: p.u, grade: `V${s.grade}`, hex: hexOf.get(s.colorId!) ?? '#888888' }] : []; }));
    const old = line.all.filter((c) => !gone.has(c.id)).map((c) => ({ id: c.id, live: c.id as string | null, wallId: c.wallId, u: uOf(line, c.wallId, c.index), grade: c.grade, hex: c.hex }));
    return new Map(line.walls.flatMap((w) => [...old, ...today].filter((c) => c.wallId === w.id).sort((a, b) => a.u - b.u)).map((c) => [c.id, c]));
  }, [line, jobs, gone, hexOf]);
  const cardAt = beltOn && !far && !job && !adding && card && cardOf.has(card) ? card : null;
  const cardRegion = cardAt ? regionOf.get(cardOf.get(cardAt)!.wallId) : undefined;
  const belt = useMemo(() => {
    if (!cardRegion) return null;
    const l = [...cardOf.values()].filter((c) => regionOf.get(c.wallId) === cardRegion);
    return { loop: line.loops.has(cardRegion) && l.length > 9, cards: (flip ? [...l].reverse() : l).map((c) => ({ id: c.id, grade: c.grade, hex: c.hex, zone: nameOf(c.wallId) })) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, cardOf, flip, cardRegion]);
  /** The belt came to rest: the map turns or slides only if the climb can't be seen from here. */
  const beltAt = (id: string, settled: boolean) => {
    setCard(id);
    if (!settled) return;
    reach(cardOf.get(id)!);
  };
  const pill = desktop ? { min: 18, max: 26 } : { min: 13, max: 24 };
  // ----- the map layer -----
  const layer = (o: MapOverlay) => {
    over.current = o;
    seeLive(o);
    const whole = o.level === 'gym';
    if (whole) gymAngle.current = aimed.current = o.angle;
    if (whole !== far) requestAnimationFrame(() => setFar(whole));
    const list = line.walls.map((w) => {
      const all = line.on(w.id);
      const kept = all.map((c, i) => ({ id: c.id, u: (i + 0.5) / all.length })).filter((c) => !gone.has(c.id));
      const fresh = jobs.flatMap((j) => placesFor(line, j).map((p, i) => ({ id: sid(j, i), u: p.u, wallId: p.wallId, show: j.state === 'open' || isSpotSet(j.spots[i]!) }))).filter((s) => s.wallId === w.id && s.show);
      const row = [...kept, ...fresh, ...(adding?.wallId === w.id ? [{ id: 'add', u: adding.u }] : [])].sort((x, y) => x.u - y.u);
      // Boulders added between climbs: the row makes room for them.
      const added = adding?.wallId === w.id || jobs.some((j) => j.kind === 'fill' && j.spots.some((s) => s.wallId === w.id));
      const even = added && !all.some((c) => gone.has(c.id));
      return { wallId: w.id, ids: row.map((r) => r.id), us: row.map((r, i) => (even ? (i + 0.5) / row.length : r.u)) };
    });
    const [SW, SH] = o.size;
    const area = wall ? regionOf.get(wall) : null;
    const mine = job?.kind === 'strip' && !marks.a ? new Set(wallsFor(job)) : null;
    const near1 = (id: string) => (mine ? mine.has(id) : !area || regionOf.get(id) === area);
    const fit = mine ?? new Set(stretch.length ? stretch.map((c) => c.wallId) : wall ? [wall] : []);
    const first = new Set([cardAt, marks.a, marks.b, 'add', ...stretch.map((c) => c.id), ...jobs.flatMap((j) => j.spots.map((_, i) => sid(j, i)))].filter((x): x is string => !!x));
    const opts = { first, fit, safe: [-400, -400, SW + 400, SH + 400] as [number, number, number, number], pill };
    const R = boardRows(o, line.faces, list, { ...opts, only: lift ? () => true : near1 });
    needAt.current = (angle) => boardRows({ ...o, angle }, line.faces, list, opts).need;
    const shown = whole ? [] : R.rows.placed;
    const info = new Map<string, LeftClimb>(line.all.map((c) => [c.id, { id: c.id, grade: c.grade, hex: c.hex }]));
    for (const j of jobs) j.spots.forEach((s, i) => isSpotSet(s) && info.set(sid(j, i), { id: sid(j, i), grade: `V${s.grade}`, hex: hexOf.get(s.colorId!) ?? '#888888' }));
    const empty = shown.filter((m) => !info.has(m.id));
    const faded = marks.b ? new Set([...info.keys()].filter((id) => !marked.has(id))) : null;
    const box = (m: Placed) => ({ left: m.at[0] - markWidth(m.d) / 2, top: m.at[1] - m.d / 2, width: markWidth(m.d), height: m.d, borderRadius: m.d * 0.34 });
    const rings = new Set([!marks.a && !sel && cardAt ? cardAt : null, marks.a, marks.b, sel && selJob ? sid(selJob, sel.i) : null]);
    // Each section's bracket: its share of the wall, up to half way to the next one, less a small gap.
    const hidden = hiddenFloor(o);
    const secs: Section[] = whole
      ? []
      : open.filter((j) => j.kind === 'strip' && (j.id === cur || cur === null)).flatMap((j) => {
          const at = placesFor(line, j);
          const ends = new Map(partsFor(line, j).map((p) => [p.wallId, p]));
          return j.who.map((who, s): Section => {
            const is = at.map((_, i) => i).filter((i) => Math.floor(i / PER_SECTION) === s);
            const hit = takenBy?.job === j.id && Math.floor(takenBy.i / PER_SECTION) === s;
            return {
              key: `${j.id}:${s}`,
              state: hit ? 'hit' : who === me ? 'me' : who ? 'them' : 'open',
              fill: hit || (who === me && sel?.job === j.id && Math.floor(sel.i / PER_SECTION) === s),
              name: who === me ? 'You' : who ? short(who) : 'Open',
              d: R.rows.d,
              tags: shown.filter((m) => isNew(m.id) && parse(m.id)[0] === j.id && Math.floor(parse(m.id)[1] / PER_SECTION) === s).map((m) => m.p),
              bits: [...new Set(is.map((i) => at[i]!.wallId))].flatMap((w) => {
                const on = is.filter((i) => at[i]!.wallId === w);
                const [a, z] = [on[0]!, on.at(-1)!];
                const edge = (i: number, n: number, end: number) => (at[n]?.wallId === w ? at[i]!.u + (at[n]!.u - at[i]!.u) * 0.43 : end);
                // A wall the job stripped nothing on: a boulder swapped over to it.
                const p = ends.get(w) ?? { from: at[a]!.u - 0.06, to: at[z]!.u + 0.06 };
                const f = line.faces.get(w);
                return f ? bitsOf(f, w, Math.max(0, edge(a, a - 1, p.from)), Math.min(1, edge(z, z + 1, p.to)), hidden) : [];
              }),
            };
          });
        });
    const plates = secs.length ? layZones({ view: o.view, angle: o.angle }, o.size, secs).plates : [];
    const node = (
      <>
        {!whole && <Brackets o={o} secs={secs} pink={PINK_HEX} red={TAKEN_HEX} />}
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 4 }}>
          <ClimbRows layout={{ runs: R.runs, rows: { ...R.rows, placed: shown.filter((m) => info.has(m.id) && m.id !== lift?.id) }, info }} at={null} selected={null} hot={null} picked={faded} />
        </div>
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 5 }}>
          {empty.map((m) => {
            const add = m.id === 'add';
            const [jid, i] = add ? ['', 0] : parse(m.id);
            const j = jobs.find((x) => x.id === jid);
            const who = add ? me : j ? heldBy(j, i) : null;
            const s = j?.spots[i];
            const paint = s?.colorId ? holdLook(hexOf.get(s.colorId) ?? '#888888') : null;
            return (
              <div
                key={m.id}
                {...liveAttrs(m.p, `o:${m.id}`, m.n)}
                data-spot={who === null ? 'free' : who === me ? 'me' : 'them'}
                className="absolute grid place-items-center font-semibold tabular-nums"
                style={{ ...box(m), fontSize: Math.max(9.5, m.d * 0.44), background: paint?.background ?? 'rgb(18 18 20 / 0.72)', color: paint?.color ?? (who === me ? PINK : INK), boxShadow: `inset 0 0 0 1.5px ${who === me ? PINK : who ? 'rgb(242 242 243 / 0.35)' : 'rgb(242 242 243 / 0.9)'}` }}
              >
                {s?.grade != null ? `V${s.grade}` : add ? '+' : ''}
              </div>
            );
          })}
          {/* Where the held climb came from, and the one it would trade places with. */}
          {lift && shown.filter((m) => m.id === lift.id).map((m) => <div key={m.id} {...liveAttrs(m.p, `l:${m.id}`, m.n)} className="absolute" style={{ ...box(m), background: 'rgb(18 18 20 / 0.72)', boxShadow: 'inset 0 0 0 1.5px rgb(242 242 243 / 0.35)' }} />)}
          {shown
            .filter((m) => (lift ? m.id === lift.to && !lift.no : rings.has(m.id)))
            .map((m) => (
              <div key={m.id} data-ring={m.id} {...liveAttrs(m.p, `r:${m.id}`, m.n)} className="absolute" style={{ ...box(m), outline: `3px solid ${PINK}`, outlineOffset: 2 }} />
            ))}
        </div>
        {/* What takes the taps: at least 44 px a side (a fingertip), over the tags; where two overlap, nearestTag picks. */}
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 6 }}>
          {shown.map((m) => {
            const [w, h] = [Math.max(markWidth(m.d) + 2, 44), Math.max(m.d + 16, 44)];
            return <div key={m.id} {...liveAttrs(m.p, `h:${m.id}`, m.n)} data-tap={m.id} data-sent-hit={info.has(m.id) || started(jobs.find((j) => j.id === parse(m.id)[0])?.spots[parse(m.id)[1]]) ? undefined : ''} data-climb-id={m.id} data-chip-wall={m.wallId} className="pointer-events-auto absolute cursor-pointer" style={{ left: m.at[0] - w / 2, top: m.at[1] - h / 2, width: w, height: h }} />;
          })}
        </div>
      </>
    );
    const taken: [number, number, number, number][] = [[0, 0, 290, top + 98], ...plates.map((p): [number, number, number, number] => [p.x - p.w / 2, p.y - PLATE_H / 2, p.w, PLATE_H]), ...shown.map((m): [number, number, number, number] => [m.at[0] - markWidth(m.d) / 2, m.at[1] - m.d / 2, markWidth(m.d), m.d])];
    return { node, taken };
  };

  // ----- words: where you are, and the way back, always in the same place -----
  const sum = (l: SetterJob[], f: (j: SetterJob) => number) => l.reduce((s, j) => s + f(j), 0);
  const upNow = sum(jobs.filter((j) => j.state === 'up'), doneOf);
  const whole = (far || !wall) && !marks.a && !arming && !sel && !ask && !adding && !takenBy && !clearing;
  useEffect(() => onOpen(!whole), [whole, onOpen]);
  // Out to the whole gym, as the corner button does; the tab bar and gym chip come back. No work changes.
  const zoomOut = () => (calm(), setCard(null), setInfo(false), setArming(false), picked && setMarks(none), setCur(null), goHome(), setWall(null));
  // Marking a stretch and clearing old plans have their own way out (Start over, Cancel).
  const canOut = !whole && (!marks.a || !!picked) && !clearing && !arming;
  let status: string;
  let hint: string | null = null;
  let link: { text: string; on: () => void } | null = null;
  if (!data) status = failed ? 'The day didn’t load' : '';
  else if (lift) status = 'Drag onto another climb to swap';
  else if (arming) {
    status = 'Tap the first climb coming down';
    link = { text: 'Cancel', on: () => setArming(false) };
  } else if (picked) {
    status = `${picked.grade}, already up`;
    hint = edited ? 'Tap another climb to change it' : 'To strip, tap the last one, or this one again';
  }
  else if (clearing) {
    status = `${clearing.walls.length} old ${clearing.walls.length === 1 ? 'plan' : 'plans'}`;
    hint = clearing.walls.length > 1 ? 'Tap a wall to leave it out' : null;
    link = { text: 'Cancel', on: () => setClearing(null) };
  } else if (marks.a) {
    status = `${climbs(stretch.length)} marked`;
    if (marks.b === marks.a) hint = 'Tap the last one, or count with + and −';
    const was = marks;
    link = { text: 'Start over', on: () => (setMarks(none), act('starting over', [], () => setMarks(was))) };
  } else if (adding) {
    status = 'New boulder here';
    link = { text: 'Cancel', on: calm };
  } else if (whole) {
    status = open.length ? `${open.length} ${open.length === 1 ? 'area' : 'areas'} open, ${sum(open, doneOf)} of ${sum(open, (j) => j.spots.length)} set` : upNow ? `${boulders(upNow)} up today` : (viewOnly ? 'Tap a wall' : 'Tap the wall you’re working on');
    if (viewOnly) hint = 'View only. This gym still follows Plastic.';
  } else if (job) {
    const n = doneOf(job);
    status = job.state === 'up' ? `${boulders(n)} up` : job.kind === 'fill' ? `${boulders(job.spots.length)} to add` : `Stripped ${job.down.length}, ${n} of ${job.spots.length} set`;
    if (takenBy) link = null;
    else if (ask) link = { text: 'Cancel', on: () => setAsk(null) };
    else if (job.state === 'up') link = { text: 'Take it back', on: () => takeBack(job) };
    else if (sel && heldBy(job, sel.i) && heldBy(job, sel.i) !== me) {
      hint = `${short(heldBy(job, sel.i)!)}’s ${job.kind === 'fill' ? 'boulder' : 'section'}`;
      if (data.admin && job.kind === 'strip') link = { text: 'Free it up', on: () => setAsk({ job: job.id, kind: 'give', i: sel.i }) };
    } else if (sel && job.kind === 'fill') link = { text: 'Take this one off', on: () => removeOne(job, sel.i) };
    else if (sel) link = { text: 'Give up this section', on: () => (groupOf(job, sel.i).some((k) => started(job.spots[k]!)) ? setAsk({ job: job.id, kind: 'give', i: sel.i }) : giveUp(job, sel.i, true)) };
    else link = { text: job.kind === 'fill' ? 'Take them off' : 'Put climbs back', on: () => (job.spots.some(started) || others(job).length ? setAsk({ job: job.id, kind: 'back' }) : cancel(job)) };
    if (job.state === 'open' && !sel && !ask && !takenBy) hint = job.kind === 'fill' ? 'Tap bare wall to add more' : job.who.includes(null) ? 'Tap an open section to take it' : null;
    if (cutOff) hint = 'It went up before you finished. Take it back to keep setting.';
  } else {
    status = beltOn && wall ? nameOf(cardAt ? cardOf.get(cardAt)!.wallId : wall) : 'Tap a climb to change or strip';
    if (beltOn && wall) {
      const on = cardAt ? cardOf.get(cardAt)!.wallId : wall;
      const l = [...cardOf.values()].filter((c) => c.wallId === on);
      const k = l.findIndex((c) => c.id === cardAt);
      hint = cardAt ? `${flip ? l.length - k : k + 1} of ${l.length}` : `${climbs(l.length)}. Tap one${viewOnly ? '' : ', or bare wall to add'}`;
    } else hint = 'Or bare wall, to add a boulder';
  }
  const lateHere = whole ? late.jobs.length > 0 : !!job && !sel && late.jobs.some((j) => j.id === job.id);
  const said = offline ? 'No connection. It’s saved here and sends when you’re back.' : stuck ? 'Not sent yet. It’s saved here and keeps trying.' : (note ?? (lateHere ? late.text : hint));

  // ----- the bar at the foot -----
  const main = (text: string, on: () => void, pink = true) => (
    <button type="button" data-main onClick={on} className="vekt-press h-[50px] rounded-full px-6 text-[16px] font-semibold whitespace-nowrap" style={{ background: pink ? PINK : SOLID, color: pink ? ON_PINK : INK }}>
      {text}
    </button>
  );
  const asks = (text: string, a: ReactNode, b: ReactNode) => (
    <div className="flex flex-col items-center gap-3">
      <span className="rounded-full px-4 py-[9px] text-[14px] font-medium" style={{ background: '#1C1C20' }}>{text}</span>
      <div className="flex gap-2">{a}{b}</div>
    </div>
  );
  // A set goes up whole (owner, 2026-12-20): until every boulder has a grade and a color, Publish is grey with the reason over it.
  const publishing = (j: SetterJob) => {
    const ready = doneOf(j) === j.spots.length;
    const why = ready ? null : whyNot(j, me, short);
    const button = main(`Publish ${boulders(j.spots.length)}`, () => (why ? setNote(why) : publish(j)), ready);
    return why ? (
      <div className="flex flex-col items-center gap-2">
        <span data-why className="max-w-[calc(100vw-24px)] rounded-[18px] px-4 py-[9px] text-center text-[14px] leading-snug font-medium" style={{ background: '#1C1C20' }}>{why}</span>
        {button}
      </div>
    ) : button;
  };
  const lit = picked ? own : spot;
  const face = (g: number) => <span className="text-[19px] font-semibold tabular-nums"><span className="opacity-50">V</span>{g}</span>;
  const gradeRow = <LensRow kind="grades" scroll={!desktop} barClass="vekt-glass g6-nav" height={ROW_H} itemW={desktop ? 50 : gradeW(innerWidth)} selected={lit?.grade != null ? String(lit.grade) : null} items={GRADES.map((g) => ({ key: String(g), label: `V${g}`, face: face(g) }))} onPick={(g) => put({ grade: Number(g) })} />;
  // 50 wide on a computer: all fifteen fit beside the menu on a 1024 px screen.
  // On a phone the glass runs on past the edge of the screen, cut through a number, so it is plain there is more.
  const grades = desktop ? gradeRow : (
    <div data-grade-scroll className="flex w-screen overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ paddingBlock: 20, marginBlock: -20 }}>
      <div className="shrink-0">{gradeRow}</div>
      <div aria-hidden className="w-2 shrink-0" />
    </div>
  );
  // On a phone the row fits the screen less 8 px a side and the bar's 22 px of ends; a screen wider than 390 px sizes as 390 does.
  const colorW = desktop ? 52 : Math.min(44, Math.floor((Math.min(innerWidth, 390) - 38) / Math.max(1, colors.length)));
  const dotW = Math.min(33, colorW - 10);
  const dot = (hex: string) => <span data-keep className="block rounded-full" style={{ width: dotW, height: dotW, background: holdLook(hex).background, boxShadow: `inset 0 0 0 1px ${holdLook(hex).edge}` }} />;
  const colorRow = <LensRow kind="colors" barClass="vekt-glass g6-nav" height={ROW_H} pad={11} itemW={colorW} selected={lit?.colorId ?? null} items={colors.map((c) => ({ key: c.id, label: c.name, face: dot(c.hex) }))} onPick={(id) => put({ colorId: id })} />;

  let bar: { key: string; node: ReactNode } | null = null;
  const slider = { key: 'boulder', node: <div data-mode={mode} key={mode}>{mode === 'grade' ? grades : colorRow}</div> };
  if (!data || lift) bar = null;
  else if (picked) bar = slider;
  else if (marks.a && stretch.length) {
    // The count moves the last mark along the wall; with one climb marked, plus runs to the right as the wall is seen.
    const sized = (n: number) => resized(line, marks, n, !leftward(line.byId.get(marks.a!)!.wallId));
    const [fewer, more] = [sized(stretch.length - 1), sized(stretch.length + 1)];
    const canMore = stretchOf(line, more, gone).length > stretch.length;
    // The last one marked stays in sight: the map moves when the count runs off the screen or onto the next wall.
    const count = (to: Marks) => {
      setMarks(to);
      pressFeedback('tick');
      const end = line.byId.get(to.b!)!;
      const on = line.on(end.wallId);
      if (offScreen({ wallId: end.wallId, u: (on.indexOf(end) + 0.5) / on.length }, 40, 230)) look(partsOf(line, stretchOf(line, to, gone)));
    };
    const stepper = (label: string, icon: 'subtract' | 'add', to: Marks, can: boolean) => (
      <button type="button" aria-label={label} disabled={!can} onClick={() => count(to)} className="vekt-press grid size-[44px] place-items-center disabled:opacity-30"><RemixIcon name={icon} className="size-[20px]" /></button>
    );
    bar = {
      key: 'strip',
      node: (
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-1 rounded-full text-[14px] font-medium" style={{ background: '#1C1C20' }}>
            {stepper('One climb fewer', 'subtract', fewer, stretch.length > 1)}
            <span data-strip-count className="tabular-nums">{climbs(stretch.length)}</span>
            {stepper('One climb more', 'add', more, canMore)}
          </div>
          {main(`Strip ${climbs(stretch.length)}`, strip)}
        </div>
      ),
    };
  } else if (marks.a) bar = null;
  else if (adding) bar = { key: 'grade', node: grades };
  else if (takenBy && job && heldBy(job, takenBy.i) && heldBy(job, takenBy.i) !== me) {
    const g = groupOf(job, takenBy.i);
    const todo = job.spots.findIndex((v, k) => heldBy(job, k) === me && !isSpotSet(v));
    const mine = todo >= 0 ? todo : job.spots.findIndex((_, k) => heldBy(job, k) === me);
    const free = job.kind === 'strip' ? job.spots.findIndex((_, k) => !heldBy(job, k)) : -1;
    bar = {
      key: 'taken',
      node: (
        <div className="flex flex-col items-center gap-3">
          <div data-taken role="alert" className="flex flex-col items-center rounded-[16px] px-5 py-[10px] text-center" style={{ background: TAKEN, color: ON_PINK }}>
            <span className="text-[17px] leading-tight font-semibold">{short(heldBy(job, takenBy.i)!)} has {job.kind === 'fill' ? 'this one' : 'this section'}</span>
            {job.kind === 'strip' && <span className="mt-[2px] text-[14px] tabular-nums">{g.filter((k) => isSpotSet(job.spots[k]!)).length} of {g.length} set</span>}
          </div>
          <div className="flex gap-2">
            {data.admin && job.kind === 'strip' && main('Free it up', () => setAsk({ job: job.id, kind: 'give', i: takenBy.i }), false)}
            {mine >= 0
              ? main('Back to mine', () => (choose(job, mine), look(under(job, groupOf(job, mine)), true)), false)
              : free >= 0
                ? main('Take an open one', () => claim(job, free))
                : main('OK', () => setTakenBy(null), false)}
          </div>
        </div>
      ),
    };
  } else if (sel && job && spot) bar = slider;
  else if (whole) bar = late.jobs[0] ? { key: 'late', node: main(`Open ${nameOf(wallsFor(late.jobs[0])[0]!)}`, () => openJob(late.jobs[0]!)) } : null;
  else if (job && job.state === 'open' && job.kind === 'strip' && !job.who.some(Boolean) && !job.spots.some(started))
    bar = {
      key: 'setters',
      node: (
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-1 rounded-full pl-4 text-[14px] font-medium" style={{ background: '#1C1C20' }}>
            <span>{job.setters} setting</span>
            <button type="button" aria-label="One boulder fewer" onClick={() => size(job, Math.max(1, job.spots.length - 1), job.setters)} className="vekt-press grid size-[44px] place-items-center"><RemixIcon name="subtract" className="size-[20px]" /></button>
            <span data-count className="tabular-nums">{boulders(job.spots.length)}</span>
            <button type="button" aria-label="One boulder more" onClick={() => size(job, Math.min(40, job.spots.length + 1), job.setters)} className="vekt-press grid size-[44px] place-items-center"><RemixIcon name="add" className="size-[20px]" /></button>
          </div>
          <LensRow kind="setters" barClass="vekt-glass g6-nav" itemW={desktop ? 46 : 42} selected={String(job.setters)} items={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ key: String(n), label: `${n} setting`, face: <span className="text-[18px] font-semibold tabular-nums">{n}</span> }))} onPick={(n) => size(job, Number(n) * PER_SECTION, Number(n))} />
        </div>
      ),
    };
  else if (job && job.state === 'open') bar = { key: 'publish', node: publishing(job) };
  else if (cardAt && belt) {
    const c = cardOf.get(cardAt)!;
    const fw = floor.walls.find((w) => w.id === c.wallId);
    const known = fw?.climbs.find((k) => k.live === c.live);
    const change = () => {
      setInfo(false);
      setEdited(false);
      if (!isNew(c.id)) return setMarks(pick(line.byId.get(c.id)!));
      const [jid, i] = parse(c.id);
      choose(jobs.find((j) => j.id === jid)!, i);
    };
    // The first of a strip, as a stretch of one: the next tap on a climb is the last.
    const stripFrom = () => {
      setInfo(false);
      setCard(null);
      setEdited(false);
      calm();
      setMarks({ a: c.id, b: c.id });
      pressFeedback('tick');
    };
    bar = info
      ? { key: 'info', node: <BeltInfo id={c.live ?? c.id} grade={c.grade} hex={c.hex} zone={nameOf(c.wallId)} setAt={known?.dateSet ?? fw?.setDate ?? null} onChange={viewOnly ? undefined : change} onStrip={viewOnly || isNew(c.id) ? undefined : stripFrom} onClose={() => setInfo(false)} /> }
      : { key: 'belt', node: <div style={{ width: root.current?.clientWidth ?? innerWidth }}><Belt key={cardRegion} cards={belt.cards} loop={belt.loop} at={cardAt} wide={(root.current?.clientWidth ?? innerWidth) >= 700} onAt={beltAt} onOpen={(id) => { setCard(id); setInfo(true); pressFeedback('tick'); }} /></div> };
  }
  // An open wall with nothing in hand: the way to start a strip is on the screen (owner, 2026-12-27).
  if (!bar && data && !viewOnly && wall && !far && !job && !marks.a && !arming && !adding && !sel && !takenBy) bar = { key: 'start', node: main('Strip climbs', arm) };
  // A question waits over whatever else is open.
  if (lift) bar = null;
  else if (clearing) {
    const { ask: question, says, back } = resetWords(toClear);
    bar = {
      key: 'old',
      node: (
        <div className="flex flex-col items-center gap-3">
          <span className="max-w-[340px] rounded-[22px] px-4 py-3 text-center text-[14px] leading-snug font-medium" style={{ background: '#1C1C20' }}>
            {toClear.length > 0 && <span className="mb-1 block text-[15px] font-semibold">{question}</span>}
            {toClear.length ? `${says}${back ? ' Climbers keep their sends.' : ''}` : clearing.walls.some((w) => w.allowed) ? 'Tap a wall to reset it' : 'A head setter has to reset these'}
          </span>
          {toClear.length > 0 && main(clearing.busy ? 'Resetting…' : toClear.length === 1 ? `Reset ${toClear[0]!.name}` : `Reset ${toClear.length} walls`, () => void clearOld())}
        </div>
      ),
    };
  } else if (ask && job && ask.job === job.id)
    bar = {
      key: 'ask',
      node:
        ask.kind === 'give'
          ? groupOf(job, ask.i).some((k) => started(job.spots[k]!))
            ? asks(`${boulders(groupOf(job, ask.i).filter((k) => started(job.spots[k]!)).length)} here. Leave for the next setter?`, main('Leave them', () => giveUp(job, ask.i, false)), main('Take them off', () => giveUp(job, ask.i, true), false))
            : asks(`Open ${short(heldBy(job, ask.i) ?? '')}’s section for someone else?`, main('Keep it', calm, false), main('Open it up', () => giveUp(job, ask.i, true)))
          : asks(job.spots.some(started) ? `${boulders(job.spots.filter(started).length)} already set will come off` : `${others(job).map(short).join(' and ')} ${others(job).length === 1 ? 'has' : 'have'} a section here`, main('Keep setting', () => setAsk(null), false), main(job.kind === 'strip' ? `Put ${job.down.length} back` : 'Take them off', () => cancel(job))),
    };

  const lifted = lift ? drag.current?.from.tag : null;
  const top = (whole && !desktop) || canOut ? 64 : 14;
  return (
    <div ref={root} data-day-board data-far={far || undefined} data-job={job?.id ?? ''} className="absolute inset-0 overflow-hidden" onPointerDownCapture={(e) => { const r = root.current!.getBoundingClientRect(); tapped.current = [e.clientX - r.x, e.clientY - r.y]; touching.current = e.pointerType !== 'mouse'; }}>
      {/* An open wall's name would sit under the status line; you just tapped it, so it goes. */}
      {/* On a phone, Back is the one way out of an open wall: the corner button stays in the page for Back to press, unseen. */}
      {canOut && !desktop && <style>{'[data-day-board] [data-control="whole-gym"]{display:none!important}'}</style>}
      {wall && !far && <style>{`${line.walls.filter((w) => w.id === wall || job || marks.a).map((w) => `[data-setter-label="${w.id}"]`).join(',')}{display:none!important}`}</style>}
      <GymFloorMap
        floor={mapFloor}
        slug={slug}
        climber={climber}
        mapFirst
        chips={false}
        colors={NO_COLORS}
        label={(_w, g) => (g === null ? 'V?' : `V${g}`)}
        nameOf={(n) => pieceName(slug as GymSlug, n)}
        // Where each open wall stands, in place of its date.
        picked={clearing ? new Set(toClear.map((w) => w.wallId)) : undefined}
        whoOf={(id) => {
          if (clearing) {
            const w = clearing.walls.find((x) => x.wallId === id);
            return w ? (clearing.not.has(id) ? 'Left as is' : w.restore ? 'No climbs up' : `Planned ${new Date(`${w.date!}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })}`) : null;
          }
          const l = open.filter((j) => wallsFor(j).includes(id));
          if (!l.length || (!far && wall)) return null;
          const of = l.flatMap((j) => j.spots.filter((s) => s.wallId === id));
          return l.every((j) => j.kind === 'fill') ? `${of.length} to add` : `${of.filter(isSpotSet).length} of ${of.length} set`;
        }}
        onWall={tapWall}
        onClimb={(id) => tapClimb(nearestTag(id))}
        onBare={() => bare()}
        layer={layer}
        selectedWallId={wall}
        alsoLit={wall ? new Set(climber.walls.map((w) => w.id)) : undefined}
        wallFocus={near}
        onWhole={goHome}
        outline={{ ids: new Set(job ? wallsFor(job) : wall ? [wall] : []), color: PINK_HEX }}
        wallInset={desktop ? DESK : PHONE}
        cornerTop={12}
        compact={!desktop}
        hold={viewOnly ? undefined : hold}
        onReady={(api) => (pan.current = api.panBy)}
        className="h-full"
      />
      {lifted && (
        // Under the finger, a size up and with a shadow; just over a fingertip, so the finger doesn't cover it.
        <div ref={ghost} data-lifted-tag className="pointer-events-none absolute top-0 left-0 z-10" style={{ transform: 'translate(-200px, -200px)' }}>
          <motion.div
            initial={reduced ? false : { scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={HOUSE_CURVE}
            className="absolute grid place-items-center font-semibold tabular-nums"
            style={{ width: markWidth(LIFT_D), height: LIFT_D, left: -markWidth(LIFT_D) / 2, top: -LIFT_D / 2 - (touching.current ? 34 : 0), borderRadius: LIFT_D * 0.34, fontSize: LIFT_D * 0.44, background: holdLook(lifted.hex).background, color: holdLook(lifted.hex).color, boxShadow: '0 10px 22px rgb(0 0 0 / 0.55)' }}
          >
            {lifted.text}
          </motion.div>
        </div>
      )}
      {canOut && (
        <div className="absolute top-[max(10px,env(safe-area-inset-top))] left-4 z-20">
          <Glass className="grid size-11 place-items-center rounded-full">
            <button type="button" data-zoom-out aria-label="Back to the whole gym" onClick={zoomOut} className="grid size-11 place-items-center rounded-full">
              <RemixIcon name="arrowLeftS" className="size-6" />
            </button>
          </Glass>
        </div>
      )}
      {acts.length > 0 && !clearing && (
        <button type="button" data-undo aria-label={`Undo ${acts.at(-1)!.text}`} onClick={undo} className="vekt-press absolute z-20 grid size-[44px] place-items-center rounded-full" style={{ top: 'calc(12px + env(safe-area-inset-top))', background: SOLID, color: INK, right: (whole && !onDays) || (canOut && !desktop) ? 12 : 64 }}>
          <RemixIcon name="arrowGoBack" className="size-[20px]" />
        </button>
      )}
      {whole && onDays && (
        <button type="button" data-days aria-label="Other days" onClick={onDays} className="vekt-press absolute right-3 z-20 grid size-[44px] place-items-center rounded-full" style={{ top: 'calc(12px + env(safe-area-inset-top))', background: SOLID, color: INK }}>
          <RemixIcon name="calendar" className="size-[20px]" />
        </button>
      )}
      <motion.div initial={false} animate={{ y: top - 14 }} transition={{ duration: reduced ? 0 : 0.25 }} className="pointer-events-none absolute left-4 z-20 mt-[env(safe-area-inset-top)] flex flex-col items-start" style={{ top: 14, textShadow: HALO, maxWidth: `calc(100% - ${acts.length || desktop ? 140 : 86}px)` }}>
        <div data-day-line className="text-[17px] leading-tight font-semibold tabular-nums">{status}</div>
        {said && <div data-note role="status" className="mt-1 text-[14px]" style={{ color: note || offline || stuck || lateHere || cutOff ? INK : '#A9A8B0' }}>{said}</div>}
        {link && (
          <button type="button" data-back onClick={link.on} className="vekt-press pointer-events-auto -ml-2 flex h-[44px] items-center text-[14px] font-medium" style={{ color: PINK, textShadow: 'none' }}>
            <span className="rounded-full px-3 py-[7px]" style={{ background: SOLID }}>{link.text}</span>
          </button>
        )}
        {whole && !viewOnly && plans.length > 0 && (
          <button type="button" data-back data-todays-plan onClick={onPlan} className="vekt-press pointer-events-auto -ml-2 flex h-[44px] max-w-full items-center text-[14px] font-medium" style={{ color: PINK, textShadow: 'none' }}>
            <span className="truncate rounded-full px-3 py-[7px]" style={{ background: SOLID }}>{`Today’s plan: ${plans.join(', ')}`}</span>
          </button>
        )}
        {whole && !viewOnly && !plans.length && old.length > 0 && (
          <button type="button" data-back data-old-plans onClick={() => void askOld()} className="vekt-press pointer-events-auto -ml-2 flex h-[44px] items-center text-[14px] font-medium" style={{ color: PINK, textShadow: 'none' }}>
            <span className="rounded-full px-3 py-[7px]" style={{ background: SOLID }}>{`${old.length} old ${old.length === 1 ? 'plan' : 'plans'} to reset`}</span>
          </button>
        )}
      </motion.div>
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pb-[max(22px,env(safe-area-inset-bottom))] ${whole && !desktop ? 'mb-[78px]' : ''}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          {bar && (
            <motion.div key={bar.key} data-bar={bar.key} className="pointer-events-auto" initial={{ opacity: bar.key === 'belt' ? 1 : 0, scale: reduced ? 1 : bar.key === 'info' ? 0.6 : 0.94, y: reduced ? 0 : bar.key === 'belt' ? 150 : 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: reduced ? 1 : 0.94, transition: { duration: 0.1 } }} transition={HOUSE_CURVE}>
              {bar.node}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const none: Marks = { a: null, b: null };
const NO_COLORS = new Map<string, SetterColor>();
const DESK: [number, number, number, number] = [60, 130, 90, 180];
const PHONE: [number, number, number, number] = [24, 130, 24, 220];
/** Near an edge of the screen a held climb slides the map along: how near and how far a frame, px, and after how long there. */
const EDGE = 32;
const EDGE_STEP = 7;
const EDGE_WAIT_MS = 300;
/** A held climb's height, px: a size up from the tags on the wall. */
const LIFT_D = 34;
/** The grade and color row: one height, so nothing moves when it swaps. */
const ROW_H = 62;
/** A grade's width on a phone: 50 px or a little more, so the edge of the screen (8 px margin, 7 px of bar) cuts through the middle of one. */
const gradeW = (screen: number) => Math.floor((screen - 15) / (Math.floor((screen - 15) / 50 - 0.5) + 0.5));
