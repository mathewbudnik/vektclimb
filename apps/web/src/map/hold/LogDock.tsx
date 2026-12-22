// Map-first: after a quick log the dock itself says what was logged (owner's pick, 2026-12-19, over a separate bar).
// Map layers stretches into "Sent V4" and You turns into Undo; when the log is done both turn back. Same glass, same
// height, nothing new on the map. The left side opens the climb's details; Undo goes back to You once it is too late.
//
// It is drawn over the real dock, which the map hides while this is up (map/MapFirstHud.tsx `barUp`), and starts and ends
// as an exact copy of it (map/dockFaces.tsx). With no dock on screen to grow from (a sheet is open, the map is moving) it
// rises from the foot of the screen instead, over the sheet (screens/Map.tsx puts its layer above them; owner 2026-12-19).
// The dot is the climb's own colour, as its mark is on the map (owner 2026-12-19); a failed send's is red.
// Rule 1 of docs/plan/apple-motion-rules.md: every move is a springTo, so a new log while it leaves turns it round from
// where it is. It is all drawn by the compositor (design/interruptible.ts usePaintAll): a pill takes the size it is heading
// for at once and is scaled back to the one it has, and its words are scaled the other way, so they keep their shape. Rule 2: it can be flicked down; that keeps the send and gives up Undo (useMapLog `dismiss`).
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { motion, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode, type Ref } from 'react';
import { isSpringing, springTo, stopSpring, usePaintAll, type Paint } from '../../design/interruptible';
import { SLOP_PX, pressedAttr, usePress } from '../../design/press';
import { addSample, project, releaseVelocity } from '../../design/release';
import { RemixIcon } from '../../design/remixIcons';
import { sheetOf } from '../../mapfirst/routes';
import { holdLook } from '../holdLook';
import { DOCK_BOTTOM, DOCK_H, LAYERS_PILL, LayersFace, YOU_PILL, YouFace, type LayerRow } from '../dockFaces';
import type { MapLayer } from '../mapLayers';
import { iconOf, textOf } from './LogBar';
import type { Bar } from './useMapLog';
import './petal.css';

/** Let go further down than this (px), glide included, and it is put away. */
const AWAY_PX = 50;
/** How quickly a release glides to a stop: far shorter than a sheet's, so a nudge on something this small springs back. */
const GLIDE = 0.99;
/** It has turned back into the dock once it is dragged this far down. */
const DRAG_FADE_PX = 90;

/** Whether a release `y` px down at `v` px per ms puts the log away. Never on the way up. */
export const putsAway = (y: number, v: number): boolean => v >= 0 && y + project(v, GLIDE) > AWAY_PX;
/** Follows the finger down; resists going up. */
export const pull = (dy: number): number => (dy > 0 ? dy : -12 * (1 - Math.exp(dy / 40)));

/** What the log side says. `details`: a tap on it opens the climb to rate it. */
export function dockWords(bar: Bar): { title: string; sub: string | null; details: boolean; failed: boolean } {
  const { title, sub } = textOf(bar);
  if (bar.kind !== 'send') return { title, sub, details: false, failed: false };
  if (bar.phase === 'failed') return { title, sub: bar.notice?.replace(/^Not saved\.\s*/, '').replace(/^Try again\.$/, 'Log it again.') || null, details: false, failed: true };
  // True whatever held the send (no signal, or a sign-in that the queue pill above asks for).
  if (bar.phase === 'queued') return { title, sub: 'On this phone, not synced yet', details: true, failed: false };
  if (bar.phase === 'saved') {
    // The points go up beside the send and the wall's line loses who is next (the zone's card says that), so it stays
    // as low as the dock. A notice is its short form, so the map stays clear.
    const line = [bar.line?.replace(/ · .+ needs \d+ sends?$/, ''), bar.short ?? bar.notice].filter(Boolean).join(' · ');
    return { title: bar.xp === null ? title : `${title} · +${bar.xp} XP`, sub: line || 'Add details', details: true, failed: false };
  }
  return { title, sub: 'Add details', details: true, failed: false };
}

const canUndo = (bar: Bar) => bar.kind === 'try' || (bar.kind === 'send' && bar.phase === 'held');

/** A face `v` of the way in: a blur goes with the fade, and it shows only in the second half. */
function faded(v: number): Paint {
  const o = Math.min(1, Math.max(0, v * 2 - 1));
  return { opacity: String(o), filter: o > 0 && o < 1 ? `blur(${(4 * (1 - o)).toFixed(2)}px)` : 'none' };
}

/**
 * One of the two pills: the dock's face and the log's, one fading through to the other as `turn` goes 0 to 1. `back` is
 * how much of the log is left as it is dragged down by `y`. `box` is what the dock scales, `words` what it scales back.
 */
function Pill({ box, words, height, rise, turn, y, back, dock, log, tappable, children }: { box: Ref<HTMLDivElement>; words: Ref<HTMLDivElement>; height?: MotionValue<number>; rise: MotionValue<number>; turn: MotionValue<number>; y: MotionValue<number>; back: (y: number) => number; dock: ReactNode; log: ReactNode; tappable: boolean; children?: ReactNode }) {
  const press = usePress();
  const el = { glass: useRef<HTMLDivElement>(null), dock: useRef<HTMLDivElement>(null), log: useRef<HTMLDivElement>(null) };
  usePaintAll(el.glass, [rise], ([o]) => ({ opacity: String(o) }));
  usePaintAll(el.log, [turn, y], ([t, d]) => faded(t! * back(d!)));
  usePaintAll(el.dock, [turn, y], ([t, d]) => faded(1 - t! * back(d!)));
  return (
    <motion.div ref={box} className="shrink-0 origin-left will-change-transform" style={{ height: height ?? DOCK_H }}>
      <div ref={el.glass} className="vekt-glass size-full overflow-hidden rounded-[25px]" data-tilt-host={tappable ? '' : undefined} data-pressed={tappable ? pressedAttr(press.state) : undefined} {...press.handlers}>
        {/* One child: the glass kit lays a control's direct children out in flow (design/glass.css), and these overlap. */}
        <div ref={words} className="size-full origin-left">
          <div ref={el.dock} aria-hidden="true" className="absolute inset-0">
            {dock}
          </div>
          <div ref={el.log} className="absolute inset-0">
            {log}
          </div>
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/** A pill's tap target: over its words, so a screen reader hears the status and the button apart. */
const TARGET = 'absolute inset-0 z-[2] size-full cursor-pointer rounded-[25px]';

export function LogDock({ bar, calm, rows, layer, onUndo, onDetails, onDismiss, onUp, onSize }: {
  bar: Bar | null;
  /** The map's own dock would be showing now (the camera is at rest, no list or panel in the way). */
  calm: boolean;
  rows: readonly LayerRow[];
  layer: MapLayer | null;
  onUndo(): void;
  onDetails(): void;
  onDismiss(): void;
  /** True from when it shows; false once it has turned back into the dock, or left: the map shows its own dock again. */
  onUp(up: boolean): void;
  /** The height it is heading for. */
  onSize(height: number): void;
}) {
  const reduced = useReducedMotion() ?? false;
  const navigate = useNavigate();
  const sheetUp = useRouterState({ select: (s) => sheetOf(s.location.pathname) !== null });
  const home = calm && !sheetUp;
  // While it leaves there is no bar, and it keeps the last one's words. The Undo side keeps its own: a result has none.
  const last = useRef(bar);
  if (bar) last.current = bar;
  const shown = last.current;
  const lastAct = useRef(bar);
  const acts = bar !== null && (canUndo(bar) || (bar.kind === 'note' && bar.link !== undefined));
  if (acts) lastAct.current = bar;

  const turnL = useMotionValue(0);
  const turnR = useMotionValue(0);
  const wl = useMotionValue(0);
  const wr = useMotionValue(0);
  const hl = useMotionValue(DOCK_H);
  const y = useMotionValue(0);
  const rise = useMotionValue(1);
  const all = [turnL, turnR, wl, wr, hl, y, rise];
  const back = (v: number) => (home ? 1 - Math.min(1, Math.max(0, v / DRAG_FADE_PX)) : 1);

  /** The widths the two pills are laid out at: where each is heading. `wl` and `wr` are the widths they are drawn at. */
  const laid = useRef({ l: 1, r: 1 });
  const part = { row: useRef<HTMLDivElement>(null), l: useRef<HTMLDivElement>(null), r: useRef<HTMLDivElement>(null), lWords: useRef<HTMLDivElement>(null), rWords: useRef<HTMLDivElement>(null) };
  usePaintAll(part.row, [y, rise], ([d, up]) => ({ transform: `translateY(${d! + (1 - up!) * (DOCK_H + 30)}px)` }));
  // The pair stays centred, so each pill also moves by half of what the two have still to grow.
  const shift = (a: number, b: number) => (laid.current.l + laid.current.r - a - b) / 2;
  const redraw = [
    usePaintAll(part.l, [wl, wr], ([a, b]) => ({ transform: `translateX(${shift(a!, b!)}px) scaleX(${a! / laid.current.l})` })),
    usePaintAll(part.r, [wl, wr], ([a, b]) => ({ transform: `translateX(${shift(a!, b!) + a! - laid.current.l}px) scaleX(${b! / laid.current.r})` })),
    usePaintAll(part.lWords, [wl], ([a]) => ({ transform: `scaleX(${laid.current.l / (a || 1)})` })),
    usePaintAll(part.rWords, [wr], ([b]) => ({ transform: `scaleX(${laid.current.r / (b || 1)})` })),
  ];

  const el = { layers: useRef<HTMLDivElement>(null), log: useRef<HTMLDivElement>(null), you: useRef<HTMLDivElement>(null), act: useRef<HTMLDivElement>(null) };
  const now = useRef({ bar, onUp, onSize });
  now.current = { bar, onUp, onSize };
  /** After each spring lands: once nothing moves and nothing is being said, it is the dock again. */
  const landed = () => {
    if (!now.current.bar && !dragging.current && all.every((v) => !isSpringing(v))) now.current.onUp(false);
  };
  const started = useRef(false);

  useLayoutEffect(() => {
    const size = (r: { current: HTMLElement | null }) => [r.current?.offsetWidth ?? 0, r.current?.offsetHeight ?? DOCK_H] as const;
    const up = bar !== null;
    const asLog = up || !home; // with no dock to turn back into, it leaves as it is
    const [left, height] = size(asLog ? el.log : el.layers);
    const [right] = size(acts || (!up && !home && turnR.get() > 0.5) ? el.act : el.you);
    if (!started.current) {
      started.current = true;
      wl.set(home ? size(el.layers)[0] : left);
      wr.set(home ? size(el.you)[0] : right);
      if (!home) {
        turnL.set(1);
        turnR.set(acts ? 1 : 0);
        hl.set(height);
        rise.set(0);
      }
    }
    laid.current = { l: left || 1, r: right || 1 };
    if (part.l.current) part.l.current.style.width = `${left}px`;
    if (part.r.current) part.r.current.style.width = `${right}px`;
    redraw.forEach((again) => again());
    const go = (v: MotionValue<number>, to: number) => springTo(v, to, { reduced, onDone: landed });
    go(wl, left);
    go(wr, right);
    go(hl, asLog ? height : DOCK_H);
    go(turnL, asLog ? 1 : 0);
    if (up || home) go(turnR, acts ? 1 : 0);
    go(rise, up || home ? 1 : 0);
    if (!dragging.current && !isSpringing(y)) go(y, 0);
    if (up) now.current.onSize(height);
    // A change of words changes the size, so `bar` as a whole is what it follows.
  }, [bar, home]);
  // Taken off the screen while up (the map gives way to a panel on a gym switch), it is gone all the same, or the dock
  // would stay hidden for good.
  useEffect(() => {
    now.current.onUp(true);
    return () => {
      all.forEach(stopSpring);
      now.current.onUp(false);
    };
  }, []);

  // ----- the flick -----
  const finger = useRef<{ id: number; x: number; y: number; from: number; samples: { t: number; y: number }[] } | null>(null);
  const dragging = useRef(false);
  const swallow = useRef(false);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    swallow.current = false;
    if (e.button !== 0 || dragging.current) return; // a finger that slid off without dragging left no lift: start over
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, samples: [{ t: performance.now(), y: e.clientY }] };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || e.pointerId !== f.id) return;
    addSample(f.samples, performance.now(), e.clientY);
    if (!dragging.current) {
      if (Math.hypot(e.clientX - f.x, e.clientY - f.y) < SLOP_PX) return;
      dragging.current = true;
      stopSpring(y);
      f.from = y.get();
      f.y = e.clientY; // follows from here, so it does not jump by the slop
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    y.set(pull(f.from + e.clientY - f.y));
  };
  const lift = (e: PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || e.pointerId !== f.id) return;
    finger.current = null;
    if (!dragging.current) return;
    dragging.current = false;
    swallow.current = true; // the click that ends a drag is not a tap
    const v = e.type === 'pointercancel' ? 0 : releaseVelocity(f.samples, performance.now());
    const away = e.type !== 'pointercancel' && putsAway(y.get(), v);
    // Its speed is kept, but capped: it only has to get to the foot of the screen before it turns back.
    springTo(y, 0, { reduced, velocity: Math.min(v, away ? 0.6 : 2) * 1000, onDone: landed });
    if (away) onDismiss();
  };

  const you = () => {
    onDismiss();
    void navigate({ to: '/you' });
  };

  if (!shown) return null;
  const words = dockWords(shown);
  const icon = words.failed ? 'errorWarning' : iconOf(shown);
  const look = shown.climb && !words.failed ? holdLook(shown.climb.hold) : null;
  const act = lastAct.current;
  return (
    <div
      ref={part.row}
      data-log-dock
      data-glass-layer
      data-log-bar={bar?.kind}
      data-log-phase={bar?.kind === 'send' ? bar.phase : undefined}
      className={`absolute inset-x-0 mx-auto flex w-fit touch-none items-end gap-2 [&_*]:touch-none ${bar ? 'pointer-events-auto' : 'pointer-events-none'}`}
      style={{ bottom: DOCK_BOTTOM }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onClickCapture={(e) => {
        if (!swallow.current) return;
        swallow.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <Pill
        box={part.l}
        words={part.lWords}
        height={hl}
        rise={rise}
        turn={turnL}
        y={y}
        back={back}
        tappable={bar !== null && words.details}
        dock={<Face ref={el.layers} className={LAYERS_PILL}><LayersFace rows={rows} layer={layer} /></Face>}
        log={
          <div ref={el.log} className={`flex min-h-[50px] w-max min-w-[190px] items-center gap-2.5 py-1.5 pr-5 ${icon ? 'pl-2' : 'pl-5'} ${shown.kind === 'note' && shown.link ? 'max-w-[min(360px,calc(100vw-184px))]' : 'max-w-[min(360px,calc(100vw-128px))]'}`}>
            {icon && (
              <span
                data-log-dot
                className={`grid size-[34px] shrink-0 place-items-center rounded-full ${look ? '' : 'bg-[var(--red)] text-bg'}`}
                style={look ? { background: look.background, color: look.color, boxShadow: `inset 0 0 0 1px ${look.edge}` } : undefined}
              >
                <RemixIcon name={icon} className="size-5" />
              </span>
            )}
            <div role="status" className="min-w-0">
              <span key={`${words.title}|${words.sub}`} className="vekt-log-swap block">
                <b data-log-bar-title className="block text-[15px] leading-tight font-semibold text-fg">
                  {words.title}
                </b>
                {words.sub && (
                  <small className="flex items-center text-[12.5px] leading-[1.25] font-normal text-fg-muted tabular-nums">
                    <span data-log-bar-sub className="min-w-0 truncate">{words.sub}</span>
                    {words.details && <RemixIcon name="arrowRightS" className="-mr-1 size-4 shrink-0" />}
                  </small>
                )}
              </span>
            </div>
          </div>
        }
      >
        {bar && words.details && <button type="button" data-log-details aria-label="Add details" onClick={onDetails} className={TARGET} />}
      </Pill>
      <Pill
        box={part.r}
        words={part.rWords}
        rise={rise}
        turn={turnR}
        y={y}
        back={back}
        tappable={bar !== null}
        dock={<Face ref={el.you} className={YOU_PILL}><YouFace /></Face>}
        log={<Face ref={el.act} className="h-[50px] px-5 text-[15px] font-medium whitespace-nowrap text-fg">{act?.kind === 'note' ? act.link?.label : 'Undo'}</Face>}
      >
        {bar?.kind === 'note' && bar.link ? (
          <Link to={bar.link.to} aria-label={bar.link.label} className={TARGET} />
        ) : bar && canUndo(bar) ? (
          <button type="button" data-log-undo aria-label="Undo" onClick={onUndo} className={TARGET} />
        ) : (
          bar && <button type="button" data-log-you aria-label="You" onClick={you} className={TARGET} />
        )}
      </Pill>
    </div>
  );
}

/** A pill's words at their own width, which is what the pill is measured by. */
const Face = ({ ref, className, children }: { ref: Ref<HTMLDivElement>; className: string; children: ReactNode }) => (
  <div ref={ref} className={`flex w-max items-center ${className}`}>
    {children}
  </div>
);
