// Map-first climb marks (build step 5): at the wall and zone views each zone's graded climbs sit on its wall face in
// one row, in wall order (layout: rowLayout.ts). These replace ClimbsLeft's chips and carry the same data attributes, so
// a tap opens the climb, and press-and-hold opens the radial quick log, through the handlers GymMap already has.
// A row with no room for full marks shows smaller ones, then the smallest packed edge over edge, each with a dark rim so the
// stack reads as separate marks (rowLayout.ts; owner 2026-12-15: squircles, never dots). A mark looks as the mock-up's does (lab/halftone-map/HalftoneMap.tsx
// `Squircle4`, with the hold colours of holdLook.ts): a soft hold colour, a squircle 1.55 times as wide as tall, a small
// shadow, and for a climb you sent a white ring and check badge, for a flash an amber ring and bolt badge. A climb already sent stays in its place
// and opens on a tap like any other; a hold on it logs nothing (GymMap's hold leaves it out), as in its sheet.
import type { GymPayload } from '@vekt/shared';
import { Fragment, useMemo } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { hitRadii } from './ClimbsLeft';
import { holdLook } from './holdLook';
import { layoutRows, markWidth, rowRuns, type Rows, type Run } from './rowLayout';
import type { MapOverlay } from './GymMap';
import { leftClimbs, type LeftClimb } from './leftClimbs';
import { liveAttrs } from './liveOverlay';
import { climbsByWall } from './model';

/** What the marks and the names share: every zone's run, the climbs' grades and colours, and where they lie on screen. */
export type RowLayout = { runs: Run[]; rows: Rows; info: Map<string, LeftClimb> };

/**
 * The rows at the settled view (a turn keeps them, moved by map/liveOverlay.ts); `null` at the gym view, or while a climb or the after-log moment has the map.
 * `focus`: the zone the climber tapped, which gets its room first.
 */
export function useRowLayout({ payload, overlay, shown, off = false, focus = null }: { payload: GymPayload; overlay: MapOverlay; shown?: ReadonlySet<string>; off?: boolean; focus?: string | null }): RowLayout | null {
  const { view, angle, size, painted, level, focusing } = overlay;
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  const drawing = !(off || focusing || level === 'gym');
  const info = useMemo(() => {
    const m = new Map<string, LeftClimb>();
    if (drawing) for (const [, list] of byWall) for (const c of leftClimbs(list, undefined) ?? []) m.set(c.id, c);
    return m;
  }, [drawing, byWall]);
  const runs = useMemo(() => (drawing ? rowRuns(payload.walls, byWall, painted, angle, (c) => !shown || shown.has(c.id)) : []), [drawing, payload, byWall, painted, angle, shown]);
  const rows = useMemo(() => (drawing ? layoutRows(runs, painted, angle, view, size, focus) : null), [drawing, runs, painted, angle, view, size, focus]);
  return useMemo(() => (rows ? { runs, rows, info } : null), [runs, rows, info]);
}

export type ClimbTries = { of: (climbId: string) => number; as: 'notch' | 'count' } | null;

type Props = {
  layout: RowLayout | null;
  /** The wall being looked at (lookedAt.ts): the other walls' climbs dim, and still take a tap or a hold. */
  at: string | null;
  /** The open wall: its row is hidden under its sheet's own list, the rest dim. */
  selected: string | null;
  /** The climb whose mark is hidden while its radial menu is open (the menu draws it at the centre). */
  hot: string | null;
  /** Climbs the viewer has sent, and the ones among them sent first try. */
  sent?: ReadonlySet<string>;
  flashed?: ReadonlySet<string>;
  /** A layer that picks climbs (Mine, Projects, Friends tonight) is on: the picked ones stay, the rest fade to 0.3 (lab `markEmphasis4`). */
  picked?: ReadonlySet<string> | null;
  /** Friends tonight: how many of the people you follow sent each climb today; a small round count at the mark's corner (lab `CrewMarks`, initials there). */
  friends?: Readonly<Record<string, number>>;
  /** The tapped zone's wall lifts (GymMap LIFT_PX): its marks ride up with it, on the same spring. */
  lift?: { wallId: string; px: number } | null;
  /** PROTOTYPE (?dial=b): a mark gives under the finger, and shows the tries on a climb not sent yet, as notches or a number. */
  tries?: ClimbTries;
};

/** Tries on a climb not sent yet: a notch each, up to three; past that, or as a count, the number. */
function Tries({ n, as, d }: { n: number; as: 'notch' | 'count'; d: number }) {
  if (as === 'notch' && n <= 3)
    return (
      <span data-tries={n} className="absolute inset-x-0 flex justify-center gap-[3px]" style={{ top: d + 4 }}>
        {Array.from({ length: n }, (_, i) => <i key={i} className="h-[3px] origin-left rounded-full bg-fg shadow-[0_0_0_1.5px_#121214] transition-[scale] duration-[120ms] ease-out motion-reduce:transition-none starting:scale-x-0" style={{ width: Math.max(6, d * 0.32) }} />)}
      </span>
    );
  return (
    <span data-tries={n} className="absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#121214] px-1 text-[12px] leading-none font-semibold text-fg tabular-nums transition-opacity duration-[120ms] starting:opacity-0" style={{ right: -9, top: -9 }}>
      {n}
    </span>
  );
}

/** Sent and flashed read apart at a glance (owner 2026-12-15: "hard to see what I sent or flashed"): white for sent, amber for a flash. */
export const DONE_INK = { sent: '#F2F2F3', flash: '#FFC53D' } as const;

/** The badge on a sent or flashed mark's corner: a check on white, or a bolt on amber, big enough to read at arm's length. */
function Badge({ icon, h }: { icon: 'check' | 'flash'; h: number }) {
  const size = Math.max(16, h * 0.7);
  return (
    <span
      data-done-badge={icon}
      className="absolute grid place-items-center rounded-full text-[#121214] shadow-[0_0_0_2px_#121214,0_1px_4px_rgb(0_0_0/0.5)]"
      style={{ width: size, height: size, right: -size * 0.72, top: -size * 0.58, background: icon === 'flash' ? DONE_INK.flash : DONE_INK.sent }}
    >
      <RemixIcon name={icon} className="size-[78%]" />
    </span>
  );
}

/** A wall beside the one being looked at (owner's pick 2026-12-19, "Other walls dim"). */
const BESIDE = 0.28;

export function ClimbRows({ layout, at, selected, hot, sent, flashed, picked, friends, lift = null, tries = null }: Props) {
  if (!layout) return null;
  const { runs, rows, info } = layout;

  const placedBy = new Map<string, typeof rows.placed>();
  for (const p of rows.placed) placedBy.set(p.run, [...(placedBy.get(p.run) ?? []), p]);
  const radii = new Map(hitRadii(rows.placed.map((p) => p.at)).map((r, i) => [rows.placed[i]!.id, r]));
  const dim = (wallId: string) => (selected !== null ? (selected === wallId ? 0 : 0.3) : at === null || at === wallId ? 1 : BESIDE);
  const open = (r: Run) => !(selected === r.wallId);
  const fade = (id: string): number | undefined => (picked ? (picked.has(id) ? 1 : 0.3) : undefined);

  return (
    <div data-climbs-left="" data-mark-size={rows.d} aria-hidden="true">
      {runs.map((run) => {
        const marks = placedBy.get(run.key);
        if (!marks) return null;
        const left = marks.filter((m) => !sent?.has(m.id)).length;
        return (
          <div
            key={run.key}
            data-left-wall={run.wallId}
            data-left={left}
            data-map-climb-row={run.key}
            data-beside={at !== null && at !== run.wallId ? '' : undefined}
            style={{ opacity: dim(run.wallId), transform: lift?.wallId === run.wallId ? `translateY(${lift.px}px)` : undefined, transition: 'transform var(--spring-ms) var(--spring), opacity 200ms' }}
          >
            {marks.map((m) => {
              const c = info.get(m.id);
              if (!c) return null;
              const done = sent?.has(m.id) ?? false;
              const first = done && (flashed?.has(m.id) ?? false);
              const look = holdLook(c.hex);
              const d = m.d;
              const w = markWidth(d);
              // --face: set while the map turns, as the mark's side turns away from the camera (map/liveOverlay.ts).
              const style = { left: m.at[0] - w / 2, top: m.at[1] - d / 2, width: w, height: d, zIndex: done ? 2 : 1, opacity: `calc(var(--face, 1) * ${fade(m.id) ?? 1})`, transition: 'opacity 200ms' };
              const anchor = liveAttrs(m.p, `m:${m.id}`, m.n);
              const face = {
                borderRadius: d * 0.34,
                background: look.background,
                color: look.color,
                // A done mark wears a ring in its ink (white sent, amber flash), outside a dark gap so it reads on any wall.
                boxShadow: done ? `0 0 0 1.5px #121214, 0 0 0 3.5px ${first ? DONE_INK.flash : DONE_INK.sent}, 0 1px 4px rgb(0 0 0 / 0.5)` : m.packed ? `inset 0 0 0 1px ${look.edge}, 0 0 0 1.5px #121214` : `inset 0 0 0 1px ${look.edge}, 0 1px 3px rgb(0 0 0 / 0.45)`,
                fontSize: Math.max(10, d * 0.46),
              };
              const body = (
                <span data-mark data-press={tries ? '' : undefined} data-packed={m.packed ? '' : undefined} className="pointer-events-none relative flex size-full items-center justify-center font-semibold tabular-nums" style={face}>
                  {c.grade}
                  {!done && tries && !m.packed && tries.of(m.id) > 0 && <Tries n={tries.of(m.id)} as={tries.as} d={d} />}
                  {done && !m.packed && <Badge icon={first ? 'flash' : 'check'} h={d} />}
                </span>
              );
              const r = radii.get(m.id) ?? 11;
              // The touch target: up to 44 px across, less where a neighbour is closer.
              const hit = <span data-chip-hit="" className="absolute rounded-full" style={{ left: w / 2 - r, top: d / 2 - r, width: 2 * r, height: 2 * r }} />;
              const touch = `absolute ${open(run) ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`;
              if (done)
                return (
                  <Fragment key={m.id}>
                    {/* Its touch lies under every other mark, so where rows cross the climb still to be logged takes the tap. */}
                    <div {...liveAttrs(m.p, `h:${m.id}`, m.n)} data-sent-hit="" data-climb-id={c.id} data-chip-wall={run.wallId} className={touch} style={{ ...style, zIndex: 0 }}>
                      {hit}
                    </div>
                    <div {...anchor} data-sent-climb={c.grade} data-state={first ? 'flashed' : 'sent'} className="pointer-events-none absolute" style={style}>
                      {body}
                    </div>
                  </Fragment>
                );
              return (
                <div
                  key={m.id}
                  {...anchor}
                  data-left-climb={c.grade}
                  data-climb-id={c.id}
                  data-chip-wall={run.wallId}
                  data-state="untouched"
                  data-at={`${m.at[0].toFixed(1)} ${m.at[1].toFixed(1)}`}
                  className={touch}
                  style={{ ...style, opacity: c.id === hot ? 0 : style.opacity }}
                >
                  {hit}
                  {body}
                </div>
              );
            })}
          </div>
        );
      })}
      {friends &&
        rows.placed.map((m) => {
          const n = friends[m.id];
          return n ? (
            <span
              key={`friends-${m.id}`}
              {...liveAttrs(m.p, `f:${m.id}`, m.n)}
              data-friend-sends={m.id}
              className="pointer-events-none absolute grid size-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ECEBF0] text-[11px] font-semibold text-[#121214] tabular-nums shadow-[0_0_0_2px_#121214]"
              style={{ left: m.at[0] + m.d * 0.5 + 6, top: m.at[1] - m.d * 0.5 - 8, zIndex: 7, opacity: 'var(--face, 1)' }}
            >
              {n}
            </span>
          ) : null;
        })}
    </div>
  );
}
