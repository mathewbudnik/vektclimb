// The Territory map's words: the score over a wall being fought for, and the moment a send lands (owner 2026-12-29: "I want
// claiming a wall to feel extremely rewarding"). Drawn in the map's overlay, so it follows the camera. The score takes a tap: it
// opens into everybody's points on that wall.
import type { GymPayload, GymWall, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptics } from '../../design/haptics';
import { armSounds, pickRate, playSound, TAKE_LEAD } from '../../design/sound';
import type { MapOverlay } from '../GymMap';
import { holdLook } from '../holdLook';
import { liveAttrs, planAt3 } from '../liveOverlay';
import { climbsByWall, toScreen, type Box, type Pt } from '../model';
import { centroid } from '../zoneOutlines';
import { pinSpot } from '../viewWalls';
import { readableInk } from '../print';
import { markWidth } from '../rowLayout';
import type { Eyes } from '../territoryView';
import { fightOn, inkPaint, myInk, pointsOn, scoreOn, type Scorer } from '../wallLook';
import { axisOf, type Stretch } from '../wallCut';
import { frontLeft } from './dialPreview';
import { settle, sweepOn } from './sweep';

/** One send playing on the map. `points` null: it is logged, but nothing says it counts for the wall. */
export type SendMoment = {
  id: number;
  wallId: string;
  climbId: string;
  grade: string;
  flash: boolean;
  points: number | null;
  before: LayerStateDTO | undefined;
  after: LayerStateDTO | undefined;
  /** How many walls I hold once it counts. */
  walls: number;
};

/** The climbs to send, all of them together; or the choice under the finger already takes it. */
export type Guide = 'takes' | readonly { id: string; grade: string; hex: string }[];

type Props = { payload: GymPayload; layers: readonly LayerStateDTO[]; overlay: MapOverlay; eyes: Eyes; /** The wall whose score shows: the one being looked at, else my closest fight. */ at: string | null; moment: SendMoment | null; /** The wall I took last: its score says so (owner 2026-12-29; modeled on KYRO's "Captured" line over the area). */ won: string | null; /** `took`: the wall the send took, if it did. */ onDone: (id: number, took: string | null) => void; /** The dial is open on `at`: I am in its score from 0. */ dialing?: boolean; /** What wins me that wall, under its score. */ guide?: Guide | null };

/** Half the widest a score can be, and the room it needs over a wall: it stays on the screen. */
const HALF = 128;
const SCORE_H = 62;
/** The line under the score. */
const LINE_H = 22;
const TOP = 74;
/** The times below run this much faster: the slam lands about half a second after the send, as in the film the owner approved (2026-12-29). */
const SPEED = 2;
/** Seconds between two climbs picked up: a full wall takes about a second, a short one keeps the same beat. */
const PICK_ALL = 0.95;
const PICK_MIN = 0.06;
const PICK_MAX = 0.085;
/** Half the widest "V10 flash +180" can be. */
const POP = 100;

/** Whether the wall's first end is on the left as it is drawn now, so the score reads the way the wall does. */
const firstOnLeft = (w: GymWall, angle: number) => {
  const [ux, uy] = axisOf(w).u;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return ux * c - uy * s - (ux * s + uy * c) >= 0;
};

/** Rows of points shown before the list scrolls (my own row always stays in sight), and its size. */
const ROWS = 6;
const LIST_HALF = 124;
const listH = (n: number) => 54 + Math.min(n, ROWS) * 26;

/** A climb named under the score, as its mark looks on the wall (ClimbRows.tsx). */
const TAG = 18;
function Tag({ grade, hex }: { grade: string; hex: string }) {
  const look = holdLook(hex);
  return <span data-send className="grid place-items-center text-[11px] font-semibold tabular-nums" style={{ width: markWidth(TAG), height: TAG, borderRadius: TAG * 0.34, background: look.background, color: look.color, boxShadow: `inset 0 0 0 1px ${look.edge}` }}>{grade}</span>;
}

/** The score over a wall: one line, or everybody with points on it once it is tapped. */
export function Score({ name, took, ends, all, open, guide = null }: { name: string; /** I have just taken it, and am still here. */ took: boolean; ends: Scorer[]; all: Scorer[]; open: boolean; guide?: Guide | null }) {
  if (open) {
    return (
      <div data-wall-points className="vekt-glass-menu flex w-[248px] flex-col rounded-[18px] px-4 pt-3 pb-3.5">
        <span className="pb-1 text-center text-[15px] font-bold">{name}</span>
        <ol className="max-h-[156px] touch-pan-y overflow-y-auto overscroll-contain [scrollbar-width:none]">
          {all.map((p) => (
            <li key={p.id} className={`${p.own && all.length > ROWS ? 'sticky top-0 bottom-0 bg-[#28282d]' : ''} grid h-[26px] grid-cols-[64px_1fr_auto] items-center gap-2.5 text-[14px] leading-none font-bold`}>
              <span className="truncate" style={{ color: p.own ? readableInk(p.hex) : undefined }}>{p.name}</span>
              <span className="h-2 rounded-full" style={{ width: `max(8px, ${(100 * p.points) / all[0]!.points}%)`, background: p.hex }} />
              <span className="min-w-[30px] text-right tabular-nums">{p.points}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  const [l, r] = ends;
  const side = (p: Scorer, right: boolean) => (
    <span className={`flex items-baseline gap-1.5 ${right ? 'flex-row-reverse' : ''}`}>
      <span className="max-w-[68px] truncate font-bold" style={{ color: readableInk(p.hex) }}>{p.name}</span>
      <span data-score={p.own ? 'mine' : 'theirs'} className="font-bold text-fg tabular-nums">{p.points}</span>
    </span>
  );
  return (
    <div data-fight className="vekt-glass-menu flex flex-col items-center gap-1 rounded-[18px] px-4 py-2 whitespace-nowrap">
      <span data-took={took ? '' : undefined} className={`${took ? 'text-[17px]' : 'text-[15px]'} leading-tight font-bold text-fg`}>{took ? `You took ${name}` : name}</span>
      <span className="flex items-center gap-2 text-[14px] leading-tight">
        {side(l!, false)}
        {r && (
          <>
            <span className="flex h-2 w-14 overflow-hidden rounded-full">
              <span data-score-bar style={{ width: `${(l!.points / (l!.points + r.points || 1)) * 100}%`, background: l!.hex }} />
              <span className="w-0.5 shrink-0 bg-white" />
              <span className="flex-1" style={{ background: r.hex }} />
            </span>
            {side(r, true)}
          </>
        )}
      </span>
      {guide !== null && (
        <span data-to-take className="flex h-[18px] items-center gap-1.5 text-[14px] leading-none font-medium text-fg-muted">
          {guide === 'takes' ? 'Takes it' : <>Send {guide.map((c, i) => <Fragment key={c.id}>{i > 0 && '+'}<Tag {...c} /></Fragment>)} to take it</>}
        </span>
      )}
    </div>
  );
}

/** The score takes a tap of its own: the map under it must not pan, zoom or pick a wall from it. */
const OWN = ['pointerdown', 'mousedown', 'touchstart', 'touchmove', 'wheel'] as const;
function useTap(on: boolean, tap: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const now = useRef(tap);
  now.current = tap;
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const stop = (e: Event) => e.stopPropagation();
    const click = (e: Event) => { e.stopPropagation(); now.current(); };
    for (const t of OWN) el.addEventListener(t, stop, { passive: true });
    el.addEventListener('click', click);
    return () => { for (const t of OWN) el.removeEventListener(t, stop); el.removeEventListener('click', click); };
  }, [on]);
  return ref;
}

/** The turn buttons a computer shows down the right edge: the score keeps out from under them. */
const sideRoom = () => (window.matchMedia('(pointer: fine)').matches ? 64 : 0);

/** Where a wall's score stands: over the middle of the wall, kept on the screen. `off`: the wall itself is not. `h`: its height. */
function scoreAt(o: MapOverlay, wall: GymWall, half = HALF, h = SCORE_H) {
  const [x0, y0, x1] = wall.iso.bbox;
  const [mx, my] = toScreen(o.view, [(x0 + x1) / 2, y0]);
  const at = (tall: number) => Math.max(TOP + tall, Math.min(o.size[1] - 110, my - 14));
  const y = at(h);
  const x = Math.max(half + 8, Math.min(o.size[0] - half - 8 - (y - h < 180 ? sideRoom() : 0), mx));
  return { x, y, off: mx < 0 || mx > o.size[0] || Math.abs(at(SCORE_H) - my + 14) > 40 };
}

/** The room the score takes on the screen, or null when none shows: the walls' names keep out of it. */
export function scoreBox(o: MapOverlay, layers: readonly LayerStateDTO[], eyes: Eyes, at: string | null, line = false): Box | null {
  const wall = o.painted.find((p) => p.wall.id === at)?.wall;
  if (!wall || o.focusing || !scoreOn(layers.find((l) => l.unit === wall.id), eyes).length) return null;
  const h = SCORE_H + (line ? LINE_H : 0);
  const { x, y, off } = scoreAt(o, wall, HALF, h);
  return off ? null : [x - HALF, y - h, x + HALF, y];
}

export function TerritoryLayer({ payload, layers, overlay: o, eyes, at, moment, won, onDone, dialing = false, guide = null }: Props) {
  // The wall whose list is open; looking at another wall, a send, or a tap anywhere else closes it.
  const [opened, setOpened] = useState<string | null>(null);
  const wall = o.painted.find((p) => p.wall.id === (moment?.wallId ?? at))?.wall;
  const layer = moment ? moment.before : layers.find((l) => l.unit === wall?.id);
  const ends = scoreOn(layer, eyes, dialing || moment?.points != null);
  const open = !moment && wall !== undefined && opened === wall.id;
  const all = open ? pointsOn(layer, eyes) : [];
  const place = wall && scoreAt(o, wall, open ? LIST_HALF : HALF, open ? listH(all.length) : SCORE_H + (guide !== null ? LINE_H : 0));
  const shown = ends.length > 0 && wall !== undefined && (moment !== null || (!o.focusing && !place!.off));
  const tap = useTap(shown && !moment, () => setOpened(open ? null : wall!.id));
  useEffect(() => { if (opened && opened !== wall?.id) setOpened(null); }, [opened, wall?.id]);
  useEffect(() => { if (moment) setOpened(null); }, [moment]);
  useEffect(armSounds, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!tap.current?.contains(e.target as Node)) setOpened(null); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  if (!wall || (!shown && !moment)) return null;
  const { x, y } = place!;
  const anchor = (px: number, py: number, key: string) => ({ ...liveAttrs(planAt3({ view: o.view, angle: o.angle }, [px, py], 0), key), style: { left: px, top: py } });
  const [l, r] = firstOnLeft(wall, o.angle) ? ends : [...ends].reverse();
  return (
    <>
      <div className={`absolute ${open ? 'z-30' : ''}`} {...anchor(x, y, `fight:${wall.id}`)}>
        {shown && (
          <div ref={tap} data-moment-score="" role="button" tabIndex={moment ? -1 : 0} aria-expanded={open} aria-label={`${wall.name} points${guide && guide !== 'takes' ? `, send ${guide.map((c) => c.grade).join(' and ')} to take it` : ''}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpened(open ? null : wall.id); } }} className={`absolute bottom-0 left-0 -translate-x-1/2 ${moment ? '' : 'pointer-events-auto cursor-pointer'}`}>
            <div key={`${wall.id}:${open ? 'all' : 'one'}`} className={open ? 'origin-bottom transition-[opacity,scale] duration-200 ease-out motion-reduce:transition-none starting:scale-95 starting:opacity-0' : ''}>
              <Score name={wall.name} took={!moment && won === wall.id && layer?.holder?.userId === eyes.me?.id} ends={r ? [l!, r] : [l!]} all={all} open={open} guide={guide} />
            </div>
          </div>
        )}
      </div>
      {moment && <Moment key={moment.id} m={moment} wall={wall} payload={payload} o={o} eyes={eyes} x={x} y={y} anchor={anchor} onDone={(id) => onDone(id, takes(moment, eyes) ? moment.wallId : null)} />}
    </>
  );
}

/** A send that takes the wall: it counts, and it was not mine before. */
const takes = (m: SendMoment, eyes: Eyes) => m.points !== null && m.before?.holder?.userId !== eyes.me?.id && m.after?.holder?.userId === eyes.me?.id;
const myPoints = (l: LayerStateDTO | undefined, me: string) => Math.round(l?.standings.find((s) => s.userId === me)?.live ?? 0);
/** My stretch of a wall as it is drawn, or null when none of it is mine. */
function mine(layer: LayerStateDTO | undefined, eyes: Eyes): Stretch | null {
  const fight = fightOn(layer, eyes);
  if (fight?.ends[0].own) return [0, fight.share];
  if (fight?.ends[1].own) return [fight.share, 1];
  return layer?.holder && layer.holder.userId === eyes.me?.id ? [0, 1] : null;
}

function Moment({ m, wall, payload, o, eyes, x, y, anchor, onDone }: { m: SendMoment; wall: GymWall; payload: GymPayload; o: MapOverlay; eyes: Eyes; x: number; y: number; anchor: (x: number, y: number, key: string) => object; onDone: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion() ?? false;
  const me = eyes.me!;
  const ink = myInk(eyes);
  const { walls } = payload;
  const taken = takes(m, eyes);
  const from = taken && m.before?.holder ? m.before.holder : null;
  const spot = (climbsByWall(payload.climbs).get(wall.id) ?? []).findIndex((c) => c.id === m.climbId);
  const pin = wall.iso.pins[spot];
  const [cx, py] = pin ? toScreen(o.view, pin) : [x, y + 40];
  // The words stay on the screen when the climb is near its edge.
  const px = Math.max(POP + 8, Math.min(o.size[0] - POP - 8, cx));

  // Where the dial left the front on a wall this send does not take: it goes on from there. Read once, before the dial lets go of it.
  const left = useRef(taken ? null : frontLeft(wall.id)).current;

  useLayoutEffect(() => {
    const root = box.current?.closest<HTMLElement>('[data-map-viewport]');
    if (!root || !box.current) return;
    const words = box.current.parentElement!;
    const q = <T extends Element = HTMLElement>(s: string) => words.querySelector<T & HTMLElement>(s);
    const [pop, plus, score, title, num] = [q('[data-moment-pop]'), q('[data-moment-plus]'), q('[data-moment-score]'), q('[data-moment-title]'), q('[data-score="mine"]')];
    const sweep = m.points === null || m.after === undefined ? null : sweepOn(root, wall, inkPaint(ink));
    const els = [...root.querySelectorAll<SVGGElement>(`[data-walls] > [data-wall-id="${CSS.escape(wall.id)}"], [data-react="lift"]`)].filter((e) => !e.matches('[data-react="lift"]') || e.closest('[data-layer]')?.getAttribute('data-wall') === wall.id);
    let cleared = false;
    const marks: Element[] = [];
    // A capture has its own sounds: one pop per climb, then the wall's.
    const playing = taken ? [] : [playSound('send')];
    /** Undone, or another send: what is still ringing stops. A moment that ran to its end rings out. */
    const hush = () => { if (!cleared) playing.forEach((stop) => stop()); };
    const finish = () => {
      if (cleared) return;
      cleared = true;
      if (taken && score) gsap.fromTo(score, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: 'opacity' });
      settle(els);
      gsap.set(root, { clearProps: 'transform,transformOrigin,willChange' });
      // React draws the wall in its new colour first; then this drawing of it can go.
      requestAnimationFrame(() => requestAnimationFrame(() => sweep?.clear()));
    };
    const tl = gsap.timeline({ onComplete: () => { finish(); onDone(m.id); } }).timeScale(SPEED);

    const start = mine(m.before, eyes);
    const end = mine(m.after, eyes);
    const c = Math.max(0.04, Math.min(0.96, axisOf(wall).shareAt((pinSpot(walls.find((w) => w.id === wall.id)!, spot)?.slice(0, 2) as Pt | undefined) ?? centroid(wall.polyline))));
    // Nobody's wall fills from the climb outward; somebody's fills from my end of it.
    const rival = m.before?.holder;
    const myEnd: Stretch = rival && me.id > rival.userId ? [1, 1] : [0, 0];
    const s0: Stretch = start ?? (rival ? myEnd : [c, c]);
    const band = { lo: s0[0], hi: s0[1], thick: 1.6 };
    const draw = () => sweep?.to([band.lo, band.hi], band.thick);
    if (left) Object.assign(band, { lo: left.lo, hi: left.hi });
    const [n0, n1] = [left ? left.n : myPoints(m.before, me.id), myPoints(m.after, me.id)];
    const other = Math.max(0, ...(m.before?.standings ?? []).filter((s) => s.userId !== me.id).map((s) => s.live));
    const count = { n: n0 };
    const tell = () => {
      // Looked up each time: turning the map can swap the two sides.
      const [num, bar] = [q('[data-score="mine"]'), q('[data-score-bar]')];
      if (bar) bar.dataset.mine = bar.closest('[data-fight]')?.querySelector('[data-score]')?.getAttribute('data-score') === 'mine' ? '1' : '0';
      if (num) num.textContent = String(Math.round(count.n));
      if (num && bar) bar.style.width = `${(bar.dataset.mine === '0' ? 1 - count.n / (count.n + other) : count.n / (count.n + other)) * 100}%`;
    };
    tell();
    /** The count is written over React's own number: put that back, or an undone send leaves its points on the wall. */
    const restore = () => { count.n = myPoints(m.before, me.id); tell(); };

    if (reduced) {
      // No movement: the words fade in and out, and the wall changes under them.
      if (end) Object.assign(band, { lo: end[0], hi: end[1], thick: 0 });
      draw();
      if (taken) playing.push(playSound('take'));
      if (taken && score) score.style.opacity = '0';
      count.n = n1;
      tell();
      tl.fromTo([pop, title].filter(Boolean), { opacity: 0 }, { opacity: 1, duration: 0.15 }).to({}, { duration: 1.6 }).to([pop, title, taken && score].filter(Boolean), { opacity: 0, duration: 0.15 });
      return () => { hush(); tl.kill(); restore(); finish(); };
    }

    // The press: the climb's own mark pops, big, where the finger was.
    tl.fromTo(pop, { scale: 0.4, opacity: 0 }, { scale: 1.12, opacity: 1, duration: 0.11, ease: 'power3.out' }, 0).to(pop, { scale: 1, duration: 0.12, ease: 'power2.inOut' });
    if (plus) tl.fromTo(plus, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.14, ease: 'power3.out' }, 0.1);
    if (els.length) {
      gsap.set(els, { transformOrigin: '50% 100%' });
      tl.to(els, { scaleY: 0.92, duration: 0.08, ease: 'power2.out' }, 0).to(els, { scaleY: 1, duration: 0.16, ease: 'power2.out' }, 0.08);
    }
    if (!sweep || !end) {
      if (num) tl.to(count, { n: n1, duration: 0.35, ease: 'power2.out', onUpdate: tell }, 0.15);
      tl.to(pop, { opacity: 0, y: -14, duration: 0.2, ease: 'power2.in' }, 0.95);
      return () => { hush(); tl.kill(); restore(); finish(); };
    }

    draw();
    if (!taken) {
      // Closer, or safer: the front shoves over and stops there.
      tl.to(count, { n: n1, duration: 0.42, ease: 'power3.out', onUpdate: tell }, 0.16);
      tl.to(band, { lo: end[0], hi: end[1], duration: 0.42, ease: 'power3.out', onUpdate: draw }, 0.16);
      tl.to(band, { thick: 3.4, duration: 0.1, onUpdate: draw }, 0.16).to(band, { thick: end[0] <= 0 && end[1] >= 1 ? 0 : 1.6, duration: 0.3, onUpdate: draw }, 0.4);
      tl.to(pop, { opacity: 0, y: -14, duration: 0.2, ease: 'power2.in' }, 1);
      return () => { hush(); tl.kill(); restore(); finish(); };
    }

    // The capture. My colour runs along the wall at one steady beat, from my end of it, and picks up each climb as it passes.
    const flip = rival && start ? start[1] >= 1 && start[0] > 0 : !firstOnLeft(wall, o.angle);
    // Where each climb's mark stands on the wall now (rows of marks are spread out, so not where its pin is).
    const run = (climbsByWall(payload.climbs).get(wall.id) ?? []).flatMap((climb) => {
      const spot = root.querySelector(`[data-live-key="m:${CSS.escape(climb.id)}"]`)?.getAttribute('data-live-at')?.split(' ').map(Number);
      if (!spot) return [];
      const at = axisOf(wall).shareAt([spot[0]!, spot[1]!]);
      return [{ id: climb.id, at: flip ? 1 - at : at }];
    }).sort((p, q) => p.at - q.at);
    const BEAT = SPEED * Math.max(PICK_MIN, Math.min(PICK_MAX, PICK_ALL / Math.max(1, run.length)));
    const FIRST = SPEED * 0.3;
    const LAND = FIRST + BEAT * run.length + SPEED * 0.07;
    const last = FIRST + BEAT * Math.max(0, run.length - 1);
    const had = start ? (flip ? 1 - start[0] : start[1]) : 0;
    const front = { at: had };
    const wash = () => { Object.assign(band, flip ? { lo: 1 - front.at, hi: 1 } : { lo: 0, hi: front.at }); draw(); };
    band.thick = 1.8;
    wash();
    const ticks = haptics.selectionRun();
    tl.to(count, { n: n1, duration: LAND - FIRST, ease: 'none', onUpdate: tell }, FIRST);
    run.forEach((climb, i) => {
      const when = FIRST + BEAT * i;
      tl.to(front, { at: Math.max(had, climb.at), duration: i ? BEAT : FIRST * 0.6, ease: 'none', onUpdate: wash }, i ? when - BEAT : FIRST * 0.4);
      tl.call(() => {
        ticks.tick();
        playing.push(playSound('pick', pickRate(i)));
        const mark = root.querySelector(`[data-live-key="m:${CSS.escape(climb.id)}"] [data-mark]`);
        if (!mark) return;
        marks.push(mark);
        gsap.timeline().to(mark, { y: -11, scale: 1.45, duration: 0.07, ease: 'power3.out' }).to(mark, { y: 0, scale: 1, duration: 0.2, ease: 'power2.inOut', clearProps: 'transform' });
      }, [], when);
    });
    tl.to(front, { at: 1, duration: LAND - last, ease: 'power2.in', onUpdate: wash }, last);
    // All of it is mine: the wall lifts once, and its name comes up.
    tl.call(() => { playing.push(playSound('take')); }, [], LAND - SPEED * TAKE_LEAD);
    tl.call(() => { ticks.end(); haptics.impactHeavy(); }, [], LAND);
    tl.set(band, { thick: 0, onComplete: draw }, LAND).call(draw, [], LAND);
    const lit = { o: 0.45 };
    tl.to(lit, { o: 0, duration: 0.6, ease: 'power2.out', onStart: () => sweep.flash(0.45), onUpdate: () => sweep.flash(lit.o) }, LAND);
    // The same few pixels on a tall wall as on a low one.
    const lift = 1 + Math.min(0.06, 6 / Math.max(1, ...els.map((e) => e.getBoundingClientRect().height)));
    if (els.length) tl.to(els, { scaleY: lift, y: -2, duration: 0.14, ease: 'power3.out' }, LAND).to(els, { scaleY: 1, y: 0, duration: 0.4, ease: 'power3.inOut' }, LAND + 0.14);
    if (pop) tl.to(pop, { opacity: 0, y: -14, duration: 0.2, ease: 'power2.in' }, SPEED * 0.36);
    if (score) tl.to(score, { opacity: 0, duration: 0.12 }, LAND - 0.1);
    tl.fromTo(title, { scale: 1.18, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.26, ease: 'power3.out' }, LAND - 0.02);
    tl.fromTo(q('[data-moment-under]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.24, ease: 'power3.out' }, LAND + 0.24);
    tl.to(title, { opacity: 0, y: -12, duration: 0.25, ease: 'power2.in' }, LAND + 2);
    return () => { hush(); ticks.end(); tl.kill(); gsap.killTweensOf(marks); gsap.set(marks, { clearProps: 'transform' }); root.querySelectorAll('path[data-sweep], polygon[data-sweep]:not([data-fk] *)').forEach((el) => el.remove()); restore(); finish(); };
  }, []);

  return (
    <>
      <div ref={box} className="absolute z-20" {...anchor(px, py, `send:${m.id}`)}>
        <div className="absolute bottom-5 left-0 -translate-x-1/2">
          <div data-moment-pop="" className="flex items-baseline gap-2 rounded-[18px] px-4 py-2 text-[24px] leading-none font-extrabold tracking-[-0.008em] whitespace-nowrap text-[#121214] will-change-transform" style={{ background: ink }}>
            <span>{m.grade} {m.flash ? 'flash' : 'sent'}</span>
            {m.points !== null && <span data-moment-plus="">+{m.points}</span>}
          </div>
        </div>
      </div>
      {taken && (
        <div className="absolute z-20" {...anchor(x, y, `taken:${m.id}`)}>
          <div className="absolute bottom-1 left-0 -translate-x-1/2">
            <div data-moment-title="" role="status" className="flex flex-col items-center whitespace-nowrap opacity-0 will-change-transform">
              <span className="text-[38px] leading-none font-extrabold tracking-[-0.008em] [word-spacing:-0.05em]" style={{ color: readableInk(ink), textShadow: '0 2px 14px rgb(0 0 0 / .7)' }}>{wall.name}</span>
              <span data-moment-under="" className="mt-1.5 text-[16px] font-semibold text-fg/75" style={{ textShadow: '0 1px 8px rgb(0 0 0 / .8)' }}>
                {from ? `Taken from ${eyes.nameFor(from.userId, from.displayName).replace(' (game character)', '')}` : 'Yours'} · {m.walls} {m.walls === 1 ? 'wall' : 'walls'}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
