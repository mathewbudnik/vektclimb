// The setting day (docs/plan/setting-day.md; the owner's pick of 2026-12-19). One map for the whole day: tap the first and
// the last climb coming down, strip them, take a section, set your four, publish. The map says what is marked, down and
// set; one line at the top says where the day stands, with the way back under it; one bar at the foot has the next step.
// Nothing stripped is lost until Publish, every step can be undone, and the map is always free to pan, zoom and turn.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { isSpotSet, PER_SECTION, pieceName, type DownClimb, type GymPayload, type GymSlug, type JobEdit, type JobSpot, type NewJob, type ResetWall, type SetterColor, type SetterFloor, type SetterJob } from '@vekt/shared';
import { pressFeedback } from '../../design/haptics';
import { Glass } from '../../design/GlassButton';
import { RemixIcon } from '../../design/remixIcons';
import { ClimbRows } from '../../map/ClimbRows';
import type { MapOverlay } from '../../map/GymMap';
import { holdLook } from '../../map/holdLook';
import type { LeftClimb } from '../../map/leftClimbs';
import { liveAttrs, screenOf } from '../../map/liveOverlay';
import { markWidth, type Placed } from '../../map/rowLayout';
import { resetWords } from '../board/ResetPlan';
import { GymFloorMap } from '../GymFloorMap';
import { boardRows, hiddenFloor, shown as seenOf, squareness, type BoardRows } from './tagRows';
import { Brackets, OVER_MAP, PLATE_H, bitsOf, layZones, type Section } from './Brackets';
import { doneOf, emptySpots, groupOf, gymLine, heldBy, layOut, lineOf, partsFor, partsOf, placeAt, placesFor, shortNames, stretchOf, wallsFor, whyNot, type Part, type Place } from './line';
import { useJobs, type Change } from './jobs';
import { lateJobs } from './late';
import { LensRow } from './lens/LensRow';
import './day.css';

type Pt = [number, number];
const PINK = '#FF4FA3';
const TAKEN = '#FF5A4F';
const SOLID = '#26262A';
const INK = '#F2F2F3';
const HALO = '0 0 2px #121214, 0 0 4px #121214, 0 0 4px #121214, 0 0 10px #121214, 0 0 16px #121214';
/** V0 to V14, in rows of eight: eight 44 px buttons are as many as fit across a 390 px phone. */
const GRADES = Array.from({ length: 15 }, (_, g) => g);
const PER_ROW = 8;
const rowsOf = <T,>(l: T[]) => Array.from({ length: Math.ceil(l.length / PER_ROW) }, (_, k) => l.slice(k * PER_ROW, (k + 1) * PER_ROW));
const boulders = (n: number) => `${n} boulder${n === 1 ? '' : 's'}`;
const climbs = (n: number) => `${n} climb${n === 1 ? '' : 's'}`;
/** A boulder's id on the map, apart from a climb's. No colons: the map cuts its own ids at them. */
const sid = (j: SetterJob, i: number) => `n_${j.id}_${i}`;
const parse = (id: string): [string, number] => [id.split('_')[1]!, Number(id.split('_')[2])];
const isNew = (id: string) => id.startsWith('n_');

type Sel = { job: string; i: number };
type Ask = { job: string; kind: 'back' } | { job: string; kind: 'give'; i: number };
type Marks = { a: string | null; b: string | null };
/** Something done, and the one change that takes it back: undo never touches anyone else's work. */
type Act = { text: string; back: () => void; sel?: Sel | null; /** The job this act made: undoing it would take the whole job off. */ made?: string };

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
  not_yours: 'That section isn’t yours anymore.',
  full: 'That’s as many as one area holds.',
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
  /** Today was planned the old way: the old plans' reset waits for that board. */
  plans: boolean;
  /** Walls left with an earlier day's plan, or bare: reset from here. */
  old: ResetWall[];
  lookOld: () => Promise<ResetWall[]>;
  resetOld: (walls: ResetWall[]) => Promise<string | null>;
  desktop: boolean;
  onOpen: (open: boolean) => void;
  /** Other days: the list of set days, and planning ahead. */
  onDays?: () => void;
};

export function DayBoard({ slug, floor, gym, gymAt, colors, boulder, pins, plans, old, lookOld, resetOld, desktop, onOpen, onDays }: Props) {
  const reduced = useReducedMotion() ?? false;
  const [marks, setMarks] = useState<Marks>({ a: null, b: null });
  const [wall, setWall] = useState<string | null>(null);
  const [near, setNear] = useState<{ points: Pt[]; atLeast: number; angle: number; n: number } | null>(null);
  const [takenBy, setTakenBy] = useState<Sel | null>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [selected, setSel] = useState<Sel | null>(null);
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
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const refused = (c: Change, code: string) => {
    if (code === 'taken' && c.do === 'edit' && c.edit.op === 'claim') {
      navigator.vibrate?.([20, 40, 20]);
      setSel(null);
      return setTakenBy({ job: c.job, i: c.edit.section * PER_SECTION });
    }
    if (c.do === 'new' || c.do === 'off') calm();
    setNote(code === 'taken' ? 'Someone else has that section now.' : (REFUSED[code] ?? 'That didn’t go through. Try again.'));
  };
  const { data, failed, change, offline } = useJobs(slug, refused);
  const me = data?.me ?? '';
  const jobs = useMemo(() => data?.jobs ?? [], [data]);
  const short = useMemo(() => shortNames(data?.names ?? {}), [data?.names]);
  const hexOf = useMemo(() => new Map(colors.map((c) => [c.id, c.hex])), [colors]);

  // ----- the gym: one copy for the map, so a climb coming down never moves the camera -----
  const [climber, setClimber] = useState(gym);
  /** Old climbs went back up on a bare wall: the map takes the gym's next read, so the wall stands full again. */
  const refill = useRef(0);
  useEffect(() => {
    if (!refill.current || gymAt <= refill.current) return;
    refill.current = 0;
    setClimber(gym);
  }, [gym, gymAt]);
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
  const baseKey = base.map((c) => `${c.id}${c.index}`).sort().join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt when the climbs change, not on every read of the same ones
  const line = useMemo(() => gymLine(climber, base, boulder), [climber, baseKey, boulder]);
  const regionOf = useMemo(() => new Map(line.walls.map((w) => [w.id, w.region])), [line]);
  const nameOf = (id: string) => pieceName(slug as GymSlug, climber.walls.find((w) => w.id === id)?.name ?? '');

  const gone = useMemo(() => new Set(jobs.flatMap((j) => j.down)), [jobs]);
  const stretch = useMemo(() => stretchOf(line, marks.a, marks.b, gone), [line, marks, gone]);
  const marked = useMemo(() => new Set(stretch.map((c) => c.id)), [stretch]);
  const job = jobs.find((j) => j.id === cur) ?? null;
  // Someone may have taken the section, or put the climbs back, since it was picked.
  const selJob = selected ? jobs.find((j) => j.id === selected.job) : undefined;
  const sel = selected && selJob && heldBy(selJob, selected.i) === me && selJob.spots[selected.i] && (selJob.state === 'open' || isSpotSet(selJob.spots[selected.i]!)) ? selected : null;
  /** It went up from another phone with this setter's boulder still to do. */
  const cutOff = !sel && !!selected && selJob?.state === 'up';
  const spot = sel ? selJob!.spots[sel.i]! : undefined;
  const open = jobs.filter((j) => j.state === 'open');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const late = data ? lateJobs(open, now, data.timezone) : { jobs: [], text: '' };

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);

  // The words sit straight on the map: whatever slides under them, or under a corner button, fades out (day.css).
  useEffect(() => {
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
  }, []);

  // ----- doing and undoing -----
  const act = (text: string, does: Change[], back: () => void, undoSel?: Sel | null, made?: string) => {
    if (does.length) change(...does);
    setActs((l) => [...l.slice(-9), { text, back, sel: undoSel, made }]);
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
    setSel(last.sel ?? null);
    if (last.sel) setCur(last.sel.job);
    setNote(`Undid: ${last.text}`);
    last.back();
  };

  // The last of the crew finished (or someone published) while it asked whether to wait: nothing left to ask.

  // ----- the camera: it moves when you open something, then it is yours -----
  /** The smallest turn, either way, that shows these bits of wall well enough to work on. None if they already are. */
  const facingAngle = (list: Part[]) => {
    const long = (p: Part) => line.faces.get(p.wallId)!.length * (p.to - p.from);
    const all = list.reduce((s, p) => s + long(p), 0) || 1;
    const score = (a: number) => list.reduce((s, p) => s + squareness(line.faces.get(p.wallId)!, a, p.from, p.to) * long(p), 0) / all;
    const seen = (a: number) => list.reduce((s, p) => s + seenOf(line.faces.get(p.wallId)!, a, p.from, p.to) * long(p), 0) / all;
    const from = over.current?.angle ?? 0;
    const turns = Array.from({ length: 121 }, (_, i) => from + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 60);
    // Every boulder in sight first, then square enough to read; the nearest such turn wins.
    const most = Math.max(...turns.map(seen)) - 0.02;
    const good = turns.filter((a) => seen(a) >= most);
    const enough = Math.min(0.6, 0.9 * Math.max(...good.map(score)));
    return good.find((a) => score(a) >= enough) ?? from;
  };
  const look = (bits: Part[], fits = false) => {
    const some = bits.filter((p) => line.faces.get(p.wallId)?.segs.length);
    if (!some.length) return;
    // A bit of wall too short to place in the gym shows some wall either side of it.
    const list = some.length > 1 ? some : some.map((p) => { const pad = Math.max(0, 0.4 - (p.to - p.from)) / 2; return { ...p, from: Math.max(0, p.from - pad), to: Math.min(1, p.to + pad) }; });
    const angle = facingAngle(list);
    const room = needAt.current(angle);
    setNear({ points: list.flatMap((p) => lineOf(line.faces.get(p.wallId)!, p.from, p.to)), atLeast: fits ? 1.5 : Math.min(5.5, Math.max(...list.map((p) => room.get(p.wallId)?.k19 ?? 1.5))), angle, n: ++glides.current });
    setWall(list[0]!.wallId);
  };
  /** The bits of wall under some of a job's boulders. */
  const under = (j: SetterJob, is: number[]): Part[] => {
    const at = placesFor(line, j);
    const by = new Map<string, number[]>();
    for (const i of is) if (at[i]) by.set(at[i]!.wallId, [...(by.get(at[i]!.wallId) ?? []), at[i]!.u]);
    return [...by].map(([wallId, us]) => ({ wallId, from: Math.max(0, Math.min(...us) - 0.06), to: Math.min(1, Math.max(...us) + 0.06) }));
  };
  const offScreen = (j: SetterJob, i: number) => {
    const [o, p] = [over.current, placesFor(line, j)[i]];
    const q = p && lineOf(line.faces.get(p.wallId)!, p.u, Math.min(1, p.u + 1e-3))[0];
    if (!o || !q) return false;
    const s = screenOf({ view: o.view, angle: o.angle }, [q[0], q[1], 0]);
    return s[0] < 10 || s[0] > o.size[0] - 10 || s[1] < 90 || s[1] > o.size[1] - EDIT;
  };
  const calm = () => (clearTimeout(timer.current), setTakenBy(null), setSel(null), setAsk(null), setAdding(null));
  const openJob = (j: SetterJob, wallId = wallsFor(j)[0]!) => {
    calm();
    setCur(j.id);
    const parts = partsFor(line, j);
    look(parts.length ? parts : [{ wallId, from: 0, to: 1 }]);
  };
  const go = (id: string) => {
    if (!line.faces.get(id)?.segs.length) return;
    const j = marks.a ? undefined : [...jobs].reverse().find((x) => x.state === 'open' && wallsFor(x).includes(id));
    if (j) return openJob(j, id);
    calm();
    setCur(null);
    look([{ wallId: id, from: 0, to: 1 }]);
  };

  // ----- taps -----
  const choose = (j: SetterJob, i: number) => {
    calm();
    setCur(j.id);
    setSel({ job: j.id, i });
  };
  const claim = (j: SetterJob, i: number) => {
    const section = Math.floor(i / PER_SECTION);
    act('your section', [ed(j, { op: 'claim', section })], () => change(ed(j, { op: 'release', section, clear: false })));
    pressFeedback('tick');
    const g = groupOf(j, i);
    choose(j, g.find((k) => !isSpotSet(j.spots[k]!)) ?? i);
    look(under(j, g), true);
  };
  const tapClimb = (id: string) => {
    if (id === 'add') return setAdding(null);
    if (isNew(id)) {
      const [jid, i] = parse(id);
      const j = jobs.find((x) => x.id === jid);
      if (!j) return;
      const who = heldBy(j, i);
      if (who && who !== me) {
        calm();
        setCur(jid);
        if (j.state === 'up') return setNote(`${short(who)} set this one`);
        navigator.vibrate?.([20, 40, 20]);
        return setTakenBy({ job: jid, i });
      }
      if (!who) return j.state === 'up' ? calm() : claim(j, i);
      if (sel?.job !== jid || sel.i !== i) return (choose(j, i), offScreen(j, i) && look(under(j, groupOf(j, i)), true));
      // The same spot again: lets go of a section with nothing in it.
      return j.state === 'open' && j.kind === 'strip' && !groupOf(j, i).some((k) => started(j.spots[k]!)) ? giveUp(j, i, true) : calm();
    }
    const c = line.byId.get(id);
    if (!c) return;
    const was = marks;
    // A stretch stays on one feature: a climb somewhere else starts a new one.
    const region = (x: string) => regionOf.get(line.byId.get(x)!.wallId);
    const at = (x: string) => line.at.get(x)!;
    const next: Marks =
      !was.a || !line.byId.has(was.a) || region(id) !== region(was.a)
        ? { a: id, b: null }
        : !was.b
          ? { a: was.a, b: id }
          : was.a === id && was.b === id
            ? { a: null, b: null }
            : Math.abs(at(id) - at(was.a)) <= Math.abs(at(id) - at(was.b))
              ? { a: id, b: was.b }
              : { a: was.a, b: id };
    calm();
    setCur(null);
    pressFeedback('tick');
    setMarks(next);
    act('that climb', [], () => setMarks(was));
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
    if (far || !wall) return;
    if (takenBy) return setTakenBy(null);
    if (sel || ask || adding) return calm();
    if (marks.a) return;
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
    act(`strip ${climbs(stretch.length)}`, [{ do: 'new', job: body.id, body, climbs: stretch }], () => (change({ do: 'off', job: body.id }), setMarks(was)), undefined, body.id);
    calm();
    setMarks({ a: null, b: null });
    setCur(body.id);
    look(parts);
  };
  const cancel = (j: SetterJob) => {
    act(j.kind === 'strip' ? 'putting climbs back' : 'taking those off', [{ do: 'off', job: j.id }], () => (change({ do: 'open', job: j.id, was: j }), setCur(j.id)));
    calm();
    setCur(null);
  };
  const started = (s: JobSpot) => s.grade !== null || s.colorId !== null;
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
      else act('that boulder', [{ do: 'new', job: id, body: { id, kind: 'fill', down: [], setters: 1, spots: [s] }, climbs: [] }], () => change({ do: 'off', job: id }), undefined, id);
      setAdding(null);
      setCur(id);
      return setSel({ job: id, i: j?.spots.length ?? 0 });
    }
    if (!sel || !spot || !job) return;
    const was = spot;
    const next = { ...spot, ...patch };
    const graded = 'grade' in patch;
    act(graded ? `V${patch.grade}` : 'that color', [ed(job, { op: 'set', id: was.id, ...patch })], () => change(ed(job, { op: 'set', id: was.id, grade: was.grade, colorId: was.colorId })), sel);
    if (!isSpotSet(next)) return;
    if (isSpotSet(was)) return; // A change to a finished boulder: stay on it.
    const rest = job.spots.map((s, k) => (k === sel.i ? next : s));
    const g = groupOf(job, sel.i);
    const n = g.find((k) => !isSpotSet(rest[k]!) && heldBy(job, k) === me) ?? rest.findIndex((s, k) => !isSpotSet(s) && heldBy(job, k) === me);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (n < 0) return setSel(null);
      setSel({ job: job.id, i: n });
      if (!g.includes(n)) look(under(job, groupOf(job, n)), true);
    }, 260);
  };
  const swap = (j: SetterJob, x: number, y: number) => {
    const [a, b] = [j.spots[x]!, j.spots[y]!];
    const held = (s: JobSpot) => ({ grade: s.grade, colorId: s.colorId });
    act('the swap', [ed(j, { op: 'swap', a: a.id, b: b.id, first: held(a) })], () => change(ed(j, { op: 'swap', a: a.id, b: b.id, first: held(b) })), { job: j.id, i: x });
    setSel({ job: j.id, i: y });
  };

  const pill = desktop ? { min: 18, max: 26 } : { min: 13, max: 24 };
  // ----- the map layer -----
  const layer = (o: MapOverlay) => {
    over.current = o;
    const whole = o.level === 'gym';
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
    const first = new Set([marks.a, marks.b, 'add', ...stretch.map((c) => c.id), ...jobs.flatMap((j) => j.spots.map((_, i) => sid(j, i)))].filter((x): x is string => !!x));
    const opts = { first, fit, safe: [-400, -400, SW + 400, SH + 400] as [number, number, number, number], pill };
    const R = boardRows(o, line.faces, list, { ...opts, only: near1 });
    needAt.current = (angle) => boardRows({ ...o, angle }, line.faces, list, opts).need;
    const shown = whole ? [] : R.rows.placed;
    const info = new Map<string, LeftClimb>(line.all.map((c) => [c.id, { id: c.id, grade: c.grade, hex: c.hex }]));
    for (const j of jobs) j.spots.forEach((s, i) => isSpotSet(s) && info.set(sid(j, i), { id: sid(j, i), grade: `V${s.grade}`, hex: hexOf.get(s.colorId!) ?? '#888888' }));
    const empty = shown.filter((m) => !info.has(m.id));
    const picked = marks.a ? new Set([...info.keys()].filter((id) => !marked.has(id))) : null;
    const box = (m: Placed) => ({ left: m.at[0] - markWidth(m.d) / 2, top: m.at[1] - m.d / 2, width: markWidth(m.d), height: m.d, borderRadius: m.d * 0.34 });
    const rings = new Set([marks.a, marks.b, sel && selJob ? sid(selJob, sel.i) : null]);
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
                const p = ends.get(w) ?? { from: 0, to: 1 };
                const f = line.faces.get(w);
                return f ? bitsOf(f, w, Math.max(0, edge(a, a - 1, p.from)), Math.min(1, edge(z, z + 1, p.to)), hidden) : [];
              }),
            };
          });
        });
    const plates = secs.length ? layZones({ view: o.view, angle: o.angle }, o.size, secs).plates : [];
    const node = (
      <>
        {!whole && <Brackets o={o} secs={secs} pink={PINK} red={TAKEN} />}
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 4 }}>
          <ClimbRows layout={{ runs: R.runs, rows: { ...R.rows, placed: shown.filter((m) => info.has(m.id)) }, info }} at={null} selected={null} hot={null} picked={picked} />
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
          {shown
            .filter((m) => rings.has(m.id))
            .map((m) => (
              <div key={m.id} data-ring={m.id} {...liveAttrs(m.p, `r:${m.id}`, m.n)} className="absolute" style={{ ...box(m), outline: `3px solid ${PINK}`, outlineOffset: 2 }} />
            ))}
        </div>
        {/* What takes the taps: at least 44 px a side (a fingertip), over the tags; where two overlap, nearestTag picks. */}
        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 6 }}>
          {shown.map((m) => {
            const [w, h] = [Math.max(markWidth(m.d) + 2, 44), Math.max(m.d + 16, 44)];
            return <div key={m.id} {...liveAttrs(m.p, `h:${m.id}`, m.n)} data-tap={m.id} data-climb-id={m.id} data-chip-wall={m.wallId} className="pointer-events-auto absolute cursor-pointer" style={{ left: m.at[0] - w / 2, top: m.at[1] - h / 2, width: w, height: h }} />;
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
  const whole = (far || !wall) && !marks.a && !sel && !ask && !adding && !takenBy && !clearing;
  useEffect(() => onOpen(!whole), [whole, onOpen]);
  // Out to the whole gym, as the corner button does; the tab bar and gym chip come back. No work changes.
  const zoomOut = () => (calm(), setCur(null), root.current?.querySelector<HTMLElement>('[data-control="whole-gym"]')?.click(), setWall(null));
  // Marking a stretch and clearing old plans have their own way out (Start over, Cancel).
  const canOut = !whole && !marks.a && !clearing;
  let status: string;
  let hint: string | null = null;
  let link: { text: string; on: () => void } | null = null;
  if (!data) status = failed ? 'The day didn’t load' : '';
  else if (clearing) {
    status = `${clearing.walls.length} old ${clearing.walls.length === 1 ? 'plan' : 'plans'}`;
    hint = clearing.walls.length > 1 ? 'Tap a wall to leave it out' : null;
    link = { text: 'Cancel', on: () => setClearing(null) };
  } else if (marks.a) {
    status = marks.b ? `${climbs(stretch.length)} marked` : 'Now tap the last one';
    if (!marks.b) hint = 'Or tap it again for just one';
    const was = marks;
    link = { text: 'Start over', on: () => (setMarks({ a: null, b: null }), act('starting over', [], () => setMarks(was))) };
  } else if (adding) {
    status = 'New boulder here';
    link = { text: 'Cancel', on: calm };
  } else if (whole) {
    status = open.length ? `${open.length} ${open.length === 1 ? 'area' : 'areas'} open, ${sum(open, doneOf)} of ${sum(open, (j) => j.spots.length)} set` : upNow ? `${boulders(upNow)} up today` : 'Tap the wall you’re working on';
  } else if (job) {
    const n = doneOf(job);
    status = job.state === 'up' ? `${boulders(n)} up` : job.kind === 'fill' ? `${boulders(job.spots.length)} to add` : `Stripped ${job.down.length}, ${n} of ${job.spots.length} set`;
    if (takenBy) link = null;
    else if (ask) link = { text: 'Cancel', on: () => setAsk(null) };
    else if (job.state === 'up') link = { text: 'Take it back', on: () => takeBack(job) };
    else if (sel && job.kind === 'fill') link = { text: 'Take this one off', on: () => removeOne(job, sel.i) };
    else if (sel) link = { text: 'Give up this section', on: () => (groupOf(job, sel.i).some((k) => started(job.spots[k]!)) ? setAsk({ job: job.id, kind: 'give', i: sel.i }) : giveUp(job, sel.i, true)) };
    else link = { text: job.kind === 'fill' ? 'Take them off' : 'Put climbs back', on: () => (job.spots.some(started) || others(job).length ? setAsk({ job: job.id, kind: 'back' }) : cancel(job)) };
    if (job.state === 'open' && !sel && !ask && !takenBy) hint = job.kind === 'fill' ? 'Tap bare wall to add more' : job.who.includes(null) ? 'Tap an open section to take it' : null;
    if (cutOff) hint = 'It went up before you finished. Take it back to keep setting.';
  } else {
    status = 'Tap the first climb coming down';
    hint = 'Or bare wall, to add a boulder';
  }
  const lateHere = whole ? late.jobs.length > 0 : !!job && !sel && late.jobs.some((j) => j.id === job.id);
  const said = offline ? 'No connection. It’s saved here and sends when you’re back.' : (note ?? (lateHere ? late.text : hint));

  // ----- the bar at the foot -----
  const main = (text: string, on: () => void, pink = true) => (
    <button type="button" data-main onClick={on} className="vekt-press h-[50px] rounded-full px-6 text-[16px] font-semibold whitespace-nowrap" style={{ background: pink ? PINK : SOLID, color: pink ? '#121214' : INK }}>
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
  /** `fixed`: in a boulder's panel the reason keeps one height, there or not, so the panel's top row (Done) never moves. */
  const publishing = (j: SetterJob, fixed = false) => {
    const ready = doneOf(j) === j.spots.length;
    const why = ready ? null : whyNot(j, me, short);
    const button = main(`Publish ${boulders(j.spots.length)}`, () => (why ? setNote(why) : publish(j)), ready || lateHere);
    const said = why && (
      <span data-why className={`max-w-[calc(100vw-24px)] rounded-[18px] px-4 text-center font-medium ${fixed ? 'line-clamp-2 py-[5px] text-[13px] leading-tight' : 'py-[9px] text-[14px] leading-snug'}`} style={{ background: '#1C1C20' }}>{why}</span>
    );
    return fixed ? (
      <div className="flex flex-col items-center gap-2">
        <div className="flex h-[42px] items-center">{said}</div>
        {button}
      </div>
    ) : said ? (
      <div className="flex flex-col items-center gap-2">
        {said}
        {button}
      </div>
    ) : button;
  };
  const face = (g: number) => <span className="text-[17px] font-semibold tabular-nums"><span className="opacity-50">V</span>{g}</span>;
  const dot = (hex: string) => <span data-keep className="block size-[26px] rounded-full" style={{ background: holdLook(hex).background, boxShadow: `inset 0 0 0 1px ${holdLook(hex).edge}` }} />;
  // Grade and color at once, no steps: two rows of grades over the colors, the boulder's own lit in each.
  const picker = (
    <div data-picker className="flex flex-col items-center gap-[6px]">
      {rowsOf(GRADES).map((row, k) => (
        <LensRow key={`g${k}`} kind="grades" height={48} barClass="vekt-glass g6-nav" itemW={44} selected={spot?.grade != null ? String(spot.grade) : null} items={row.map((g) => ({ key: String(g), label: `V${g}`, face: face(g) }))} onPick={(g) => put({ grade: Number(g) })} />
      ))}
      {rowsOf(colors).map((row, k) => (
        <LensRow key={`c${k}`} kind="colors" height={48} barClass="vekt-glass g6-nav" itemW={44} selected={spot?.colorId ?? null} items={row.map((c) => ({ key: c.id, label: c.name, face: dot(c.hex) }))} onPick={(id) => put({ colorId: id })} />
      ))}
    </div>
  );

  let bar: { key: string; node: ReactNode } | null = null;
  if (!data) bar = null;
  else if (marks.a) bar = marks.b && stretch.length ? { key: 'strip', node: main(`Strip ${climbs(stretch.length)}`, strip) } : null;
  else if (adding) bar = { key: 'grade', node: picker };
  else if (takenBy && job && heldBy(job, takenBy.i) && heldBy(job, takenBy.i) !== me) {
    const g = groupOf(job, takenBy.i);
    const todo = job.spots.findIndex((v, k) => heldBy(job, k) === me && !isSpotSet(v));
    const mine = todo >= 0 ? todo : job.spots.findIndex((_, k) => heldBy(job, k) === me);
    const free = job.kind === 'strip' ? job.spots.findIndex((_, k) => !heldBy(job, k)) : -1;
    bar = {
      key: 'taken',
      node: (
        <div className="flex flex-col items-center gap-3">
          <div data-taken role="alert" className="flex flex-col items-center rounded-[16px] px-5 py-[10px] text-center" style={{ background: TAKEN, color: '#121214' }}>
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
  } else if (sel && job && spot) {
    const mine = groupOf(job, sel.i).filter((k) => heldBy(job, k) === me);
    const named = colors.find((c) => c.id === spot.colorId)?.name;
    const todo = spot.grade === null ? (spot.colorId === null ? 'pick a grade and color' : 'pick a grade') : spot.colorId === null ? 'pick a color' : `V${spot.grade}${named ? ` ${named}` : ''}`;
    bar = {
      key: 'boulder',
      node: (
        <div className="flex flex-col items-center gap-2">
          {/* Which boulder the rows change, and the way to put it down: always here, at the top of the panel. */}
          <div data-picking className="flex w-[366px] max-w-[calc(100vw-24px)] items-center justify-between rounded-full pl-4" style={{ background: '#1C1C20' }}>
            <span data-picking-says className="truncate text-[15px] font-semibold">{`Boulder ${mine.indexOf(sel.i) + 1}: ${todo}`}</span>
            <button type="button" data-done onClick={calm} className="vekt-press h-[44px] shrink-0 rounded-full px-5 text-[15px] font-semibold" style={{ color: PINK }}>Done</button>
          </div>
          <Four job={job} is={mine} on={sel.i} hexOf={hexOf} pick={(i) => i !== sel.i && (choose(job, i), offScreen(job, i) && look(under(job, groupOf(job, i)), true))} swap={(x, y) => swap(job, x, y)} />
          {picker}
          {job.state === 'open' && publishing(job, true)}
        </div>
      ),
    };
  }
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
  // A question waits over whatever else is open.
  if (clearing) {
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

  const top = (whole && !desktop) || canOut ? 64 : 14;
  return (
    <div ref={root} data-day-board data-far={far || undefined} data-job={job?.id ?? ''} className="absolute inset-0 overflow-hidden" onPointerDownCapture={(e) => { const r = root.current!.getBoundingClientRect(); tapped.current = [e.clientX - r.x, e.clientY - r.y]; }}>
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
        // A boulder's panel covers more of the foot: the camera keeps the wall clear of it.
        wallInset={sel || adding ? [...(desktop ? DESK : PHONE).slice(0, 3), EDIT] as typeof PHONE : desktop ? DESK : PHONE}
        cornerTop={12}
        className="h-full"
      />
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
      <motion.div initial={false} animate={{ top }} transition={{ duration: reduced ? 0 : 0.25 }} className="pointer-events-none absolute left-4 z-20 mt-[env(safe-area-inset-top)] flex flex-col items-start" style={{ textShadow: HALO, maxWidth: `calc(100% - ${acts.length || desktop ? 140 : 86}px)` }}>
        <div data-day-line className="text-[17px] leading-tight font-semibold tabular-nums">{status}</div>
        {said && <div data-note role="status" className="mt-1 text-[14px]" style={{ color: note || offline || lateHere || cutOff ? INK : '#A9A8B0' }}>{said}</div>}
        {link && (
          <button type="button" data-back onClick={link.on} className="vekt-press pointer-events-auto -ml-2 flex h-[44px] items-center text-[14px] font-medium" style={{ color: PINK, textShadow: 'none' }}>
            <span className="rounded-full px-3 py-[7px]" style={{ background: SOLID }}>{link.text}</span>
          </button>
        )}
        {whole && !plans && old.length > 0 && (
          <button type="button" data-back data-old-plans onClick={() => void askOld()} className="vekt-press pointer-events-auto -ml-2 flex h-[44px] items-center text-[14px] font-medium" style={{ color: PINK, textShadow: 'none' }}>
            <span className="rounded-full px-3 py-[7px]" style={{ background: SOLID }}>{`${old.length} old ${old.length === 1 ? 'plan' : 'plans'} to reset`}</span>
          </button>
        )}
      </motion.div>
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pb-[max(22px,env(safe-area-inset-bottom))] ${whole && !desktop ? 'mb-[78px]' : ''}`}>
        <AnimatePresence mode="popLayout" initial={false}>
          {bar && (
            <motion.div key={bar.key} data-bar={bar.key} className="pointer-events-auto" initial={{ opacity: 0, scale: reduced ? 1 : 0.94, y: reduced ? 0 : 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: reduced ? 1 : 0.94, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
              {bar.node}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const NO_COLORS = new Map<string, SetterColor>();
const DESK: [number, number, number, number] = [60, 130, 90, 180];
const PHONE: [number, number, number, number] = [24, 130, 24, 220];
/** How much of the foot a boulder's panel covers: its name, your four, the grade and color rows, and Publish. */
const EDIT = 400;

/** The boulders in your hands, as the same tags the wall wears. Tap one to go to it; drag one onto another to swap them. */
function Four({ job, is, on, hexOf, pick, swap }: { job: SetterJob; is: number[]; on: number; hexOf: Map<string, string>; pick: (i: number) => void; swap: (x: number, y: number) => void }) {
  const [W, G] = [54, 8];
  const moved = useRef(false);
  return (
    <div data-four className="flex" style={{ gap: G }}>
      {is.map((i, n) => {
        const s = job.spots[i]!;
        const paint = s.colorId ? holdLook(hexOf.get(s.colorId) ?? '#888888') : null;
        return (
          <motion.button
            key={s.id}
            type="button"
            data-tile={i}
            aria-label={`Boulder ${n + 1}${s.grade === null ? '' : `, V${s.grade}`}`}
            drag={s.grade !== null ? 'x' : false}
            dragSnapToOrigin
            dragElastic={0.1}
            whileDrag={{ scale: 1.08, zIndex: 5 }}
            onDragStart={() => (moved.current = true)}
            onDragEnd={(_, e) => {
              const to = Math.max(0, Math.min(is.length - 1, n + Math.round(e.offset.x / (W + G))));
              if (to !== n) swap(i, is[to]!);
              setTimeout(() => (moved.current = false), 50);
            }}
            onClick={() => !moved.current && pick(i)}
            className="relative grid h-[44px] touch-none place-items-center text-[17px] font-semibold tabular-nums"
            style={{ width: W, borderRadius: 14, background: paint?.background ?? '#1C1C20', color: paint?.color ?? INK, boxShadow: paint ? 'none' : `inset 0 0 0 1.5px ${PINK}`, outline: i === on ? `3px solid ${PINK}` : 'none', outlineOffset: 2 }}
          >
            {s.grade === null ? '' : `V${s.grade}`}
          </motion.button>
        );
      })}
    </div>
  );
}
