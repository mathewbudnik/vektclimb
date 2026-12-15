// Map-first climb marks (build step 5): at the wall and zone views each zone's graded climbs sit on its wall face in
// one row, in wall order (layout: rowLayout.ts). These replace ClimbsLeft's chips and carry the same data attributes, so
// a tap opens the climb, and press-and-hold opens the radial quick log, through the handlers GymMap already has.
// A row whose marks would touch shows its count instead. A mark looks as the mock-up's does (lab/halftone-map/HalftoneMap.tsx
// `Squircle4`, with the hold colours of holdLook.ts): a soft hold colour, a squircle 1.55 times as wide as tall, a small
// shadow, and a white badge for a climb you sent (a check) or flashed (a bolt). A climb already sent stays in its place
// and takes no touch (today's chips leave it out; the wall under it takes the tap, as before).
import type { GymPayload } from '@vekt/shared';
import { useMemo } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { hitRadii } from './ClimbsLeft';
import { holdLook } from './holdLook';
import { countSpots, layoutRows, markWidth, rowRuns, type Rows, type Run } from './rowLayout';
import type { MapOverlay } from './GymMap';
import { leftClimbs, type LeftClimb } from './leftClimbs';
import { climbsByWall, type Pt } from './model';

/** What the marks and the names share: every zone's run, the climbs' grades and colours, and where they lie on screen. */
export type RowLayout = { runs: Run[]; rows: Rows; info: Map<string, LeftClimb> };

/**
 * The rows at the drawn view; `null` at the gym view, while turning, or while a climb or the after-log moment has the map.
 * `focus`: the zone the climber tapped, which gets its room first.
 */
export function useRowLayout({ payload, overlay, shown, off = false, focus = null }: { payload: GymPayload; overlay: MapOverlay; shown?: ReadonlySet<string>; off?: boolean; focus?: string | null }): RowLayout | null {
  const { view, angle, size, turning, painted, level, focusing } = overlay;
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  const drawing = !(turning || off || focusing || level === 'gym');
  const info = useMemo(() => {
    const m = new Map<string, LeftClimb>();
    if (drawing) for (const [, list] of byWall) for (const c of leftClimbs(list, undefined) ?? []) m.set(c.id, c);
    return m;
  }, [drawing, byWall]);
  const runs = useMemo(() => (drawing ? rowRuns(payload.walls, byWall, painted, angle, (c) => !shown || shown.has(c.id)) : []), [drawing, payload, byWall, painted, angle, shown]);
  const rows = useMemo(() => (drawing ? layoutRows(runs, painted, angle, view, size, focus) : null), [drawing, runs, painted, angle, view, size, focus]);
  return useMemo(() => (rows ? { runs, rows, info } : null), [runs, rows, info]);
}

type Props = {
  payload: GymPayload;
  overlay: MapOverlay;
  layout: RowLayout | null;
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
};

/** The small white badge on a sent or flashed mark's corner. */
function Badge({ icon, h }: { icon: 'check' | 'flash'; h: number }) {
  return (
    <span className="absolute grid place-items-center rounded-full bg-[#F2F2F3] text-[#121214] shadow-[0_0_0_1.5px_#121214]" style={{ width: h * 0.56, height: h * 0.56, right: -h * 0.2, top: -h * 0.22 }}>
      <RemixIcon name={icon} className="size-[74%]" />
    </span>
  );
}

export function ClimbRows({ payload, overlay, layout, selected, hot, sent, flashed, picked, friends }: Props) {
  const { view, angle } = overlay;
  if (!layout) return null;
  const { runs, rows, info } = layout;

  const placedBy = new Map<string, typeof rows.placed>();
  for (const p of rows.placed) placedBy.set(p.run, [...(placedBy.get(p.run) ?? []), p]);
  const radii = new Map(hitRadii(rows.placed.map((p) => p.at)).map((r, i) => [rows.placed[i]!.id, r]));
  const heights = new Map(payload.walls.map((w) => [w.id, w.prism.height]));
  const counts = countSpots(rows, angle, view, heights);
  const w = markWidth(rows.d);
  const d = rows.d;
  const dim = (wallId: string) => (selected === null ? 1 : selected === wallId ? 0 : 0.3);
  const open = (r: Run) => !(selected === r.wallId);
  const fade = (id: string): number | undefined => (picked ? (picked.has(id) ? 1 : 0.3) : undefined);

  return (
    <div data-climbs-left="" data-mark-size={d} aria-hidden="true">
      {runs.map((run) => {
        const marks = placedBy.get(run.key);
        if (!marks) return null;
        const left = marks.filter((m) => !sent?.has(m.id)).length;
        return (
          <div key={run.key} data-left-wall={run.wallId} data-left={left} data-map-climb-row={run.key} className="vekt-chips-in" style={{ opacity: dim(run.wallId) }}>
            {marks.map((m) => {
              const c = info.get(m.id);
              if (!c) return null;
              const done = sent?.has(m.id) ?? false;
              const first = done && (flashed?.has(m.id) ?? false);
              const look = holdLook(c.hex);
              const style = { left: m.at[0] - w / 2, top: m.at[1] - d / 2, width: w, height: d, zIndex: done ? 2 : 1, opacity: fade(m.id), transition: 'opacity 200ms' };
              const face = {
                borderRadius: d * 0.34,
                background: look.background,
                color: look.color,
                boxShadow: `inset 0 0 0 1px ${look.edge}, 0 1px 3px rgb(0 0 0 / 0.45)`,
                fontSize: Math.max(10, d * 0.46),
              };
              const body = (
                <span data-mark className="pointer-events-none relative flex size-full items-center justify-center font-semibold tabular-nums" style={face}>
                  {c.grade}
                  {done && <Badge icon={first ? 'flash' : 'check'} h={d} />}
                </span>
              );
              if (done)
                return (
                  <div key={m.id} data-sent-climb={c.grade} data-state={first ? 'flashed' : 'sent'} className="pointer-events-none absolute" style={style}>
                    {body}
                  </div>
                );
              const r = radii.get(m.id) ?? 11;
              return (
                <div
                  key={m.id}
                  data-left-climb={c.grade}
                  data-climb-id={c.id}
                  data-chip-wall={run.wallId}
                  data-state="untouched"
                  data-at={`${m.at[0].toFixed(1)} ${m.at[1].toFixed(1)}`}
                  className={`absolute ${open(run) ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                  style={{ ...style, opacity: c.id === hot ? 0 : style.opacity }}
                >
                  {/* The touch target: up to 44 px across, less where a neighbour is closer. */}
                  <span data-chip-hit="" className="absolute rounded-full" style={{ left: w / 2 - r, top: d / 2 - r, width: 2 * r, height: 2 * r }} />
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
              data-friend-sends={m.id}
              className="pointer-events-none absolute grid size-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ECEBF0] text-[11px] font-semibold text-[#121214] tabular-nums shadow-[0_0_0_2px_#121214]"
              style={{ left: m.at[0] + d * 0.5 + 6, top: m.at[1] - d * 0.5 - 8, zIndex: 7 }}
            >
              {n}
            </span>
          ) : null;
        })}
      {rows.counted.map((run) => {
        // Off every mark (rowLayout's countSpots): a count under a chip read as neither (Arch's 9 and 3 at a near zoom).
        const at: Pt | undefined = counts.get(run.key);
        return at ? (
          <div
            key={run.key}
            data-row-count={run.wallId}
            data-row-run={run.key}
            aria-hidden="true"
            className="absolute grid h-[22px] min-w-[30px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[8px] px-1.5 text-[12px] font-semibold tabular-nums"
            style={{ left: at[0], top: at[1], color: 'var(--fg)', background: 'rgb(18 18 20 / 0.62)', boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / 0.22)', opacity: dim(run.wallId) }}
          >
            {run.slots.length}
            <span data-zoom-wall={run.wallId} data-count-zone={payload.walls.find((x) => x.id === run.wallId)?.regionId ?? undefined} className="pointer-events-auto absolute -inset-3.5 cursor-pointer" />
          </div>
        ) : null;
      })}
    </div>
  );
}
