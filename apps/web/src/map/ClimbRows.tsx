// Map-first climb marks (build step 5): at the wall and zone views each zone's graded climbs sit on its wall face in
// one row, in wall order (layout: rowLayout.ts). These replace ClimbsLeft's chips and carry the same data attributes, so
// a tap opens the climb, and press-and-hold opens the radial quick log, through the handlers GymMap already has.
// A row whose marks would touch shows its count instead. A climb already sent stays in its place, muted with a check,
// and takes no touch (today's chips leave it out; the wall under it takes the tap, as before).
import type { GymPayload } from '@vekt/shared';
import { useMemo } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { inkOn, hitRadii } from './ClimbsLeft';
import { countSpot, layoutRows, markWidth, rowRuns, type Run } from './rowLayout';
import type { MapOverlay } from './GymMap';
import { leftClimbs, type LeftClimb } from './leftClimbs';
import { climbsByWall, type Pt } from './model';

type Props = {
  payload: GymPayload;
  overlay: MapOverlay;
  /** The open wall: its row is hidden under its sheet's own list, the rest dim. */
  selected: string | null;
  /** The climb whose mark is hidden while its radial menu is open (the menu draws it at the centre). */
  hot: string | null;
  /** Climbs the viewer has sent. */
  sent?: ReadonlySet<string>;
  /** The climber's filter: marks for the rest are not drawn. Every climb when absent. */
  shown?: ReadonlySet<string>;
  /** The after-log moment is on screen: the marks stay off the map behind it. */
  off?: boolean;
};

export function ClimbRows({ payload, overlay, selected, hot, sent, shown, off = false }: Props) {
  const { view, angle, size, turning, painted, level, focusing } = overlay;
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  // Nothing is built at the gym view, while turning, or while a climb or the after-log moment has the map.
  const drawing = !(turning || off || focusing || level === 'gym');
  const info = useMemo(() => {
    const m = new Map<string, LeftClimb>();
    if (drawing) for (const [, list] of byWall) for (const c of leftClimbs(list, undefined) ?? []) m.set(c.id, c);
    return m;
  }, [drawing, byWall]);
  const runs = useMemo(() => (drawing ? rowRuns(payload.walls, byWall, painted, angle, (c) => !shown || shown.has(c.id)) : []), [drawing, payload, byWall, painted, angle, shown]);
  const rows = useMemo(() => (drawing ? layoutRows(runs, painted, angle, view, size) : null), [drawing, runs, painted, angle, view, size]);
  if (!rows) return null;

  const placedBy = new Map<string, typeof rows.placed>();
  for (const p of rows.placed) placedBy.set(p.run, [...(placedBy.get(p.run) ?? []), p]);
  const radii = new Map(hitRadii(rows.placed.map((p) => p.at)).map((r, i) => [rows.placed[i]!.id, r]));
  const heights = new Map(payload.walls.map((w) => [w.id, w.prism.height]));
  const zoneOf = new Map(payload.walls.flatMap((w) => (w.regionId ? [[w.id, w.regionId] as const] : [])));
  const w = markWidth(rows.d);
  const d = rows.d;
  const dim = (wallId: string) => (selected === null ? 1 : selected === wallId ? 0 : 0.3);
  const open = (r: Run) => !(selected === r.wallId);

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
              const style = { left: m.at[0] - w / 2, top: m.at[1] - d / 2, width: w, height: d };
              const face = { background: c.hex, color: inkOn(c.hex), boxShadow: '0 0 0 1px var(--bg)', fontSize: Math.round(d * 0.5) };
              if (done)
                return (
                  <div key={m.id} data-sent-climb={c.grade} className="pointer-events-none absolute" style={{ ...style, opacity: 0.4 }}>
                    <span className="flex size-full items-center justify-center gap-px rounded-[7px] font-semibold tabular-nums" style={face}>
                      <RemixIcon name="check" className="size-3" />
                      {c.grade}
                    </span>
                  </div>
                );
              const r = radii.get(m.id) ?? 11;
              return (
                <div
                  key={m.id}
                  data-left-climb={c.grade}
                  data-climb-id={c.id}
                  data-chip-wall={run.wallId}
                  data-at={`${m.at[0].toFixed(1)} ${m.at[1].toFixed(1)}`}
                  className={`absolute ${open(run) ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                  style={{ ...style, opacity: c.id === hot ? 0 : undefined }}
                >
                  {/* The touch target: up to 44 px across, less where a neighbour is closer. */}
                  <span data-chip-hit="" className="absolute rounded-full" style={{ left: w / 2 - r, top: d / 2 - r, width: 2 * r, height: 2 * r }} />
                  <span className="pointer-events-none flex size-full items-center justify-center rounded-[7px] font-semibold tabular-nums" style={face}>
                    {c.grade}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
      {rows.counted.map((run) => {
        const at: Pt | null = countSpot(run, angle, view, heights.get(run.wallId) ?? 0);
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
            {zoneOf.get(run.wallId) && <span data-count-zone={zoneOf.get(run.wallId)} className="pointer-events-auto absolute -inset-3.5 cursor-pointer" />}
          </div>
        ) : null;
      })}
    </div>
  );
}
