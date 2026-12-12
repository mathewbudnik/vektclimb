import type { GymClimb, GymWall, Pads } from '@vekt/shared';
import { useMemo, useState } from 'react';
import { GradeSquircle } from '../design/GradeSquircle';
import { graded } from '../map/model';
import { zoneShapes } from '../map/zoneOutlines';

/**
 * The Log tab (owner 2026-12-11: "when I plus log in VEKT, it essentially is the exact same thing as the map"). Kaya's
 * fast log: pick a zone, see its walls with their climbs at a glance, tap a wall to open its climbs and log. The
 * wall's sheet is the same one the map opens, so logging works one way everywhere.
 */
export function LogPicker({
  walls,
  pads,
  byWall,
  sent,
  onWall,
}: {
  walls: GymWall[];
  pads?: Pads;
  byWall: Map<string, GymClimb[]>;
  sent?: ReadonlySet<string>;
  onWall: (id: string) => void;
}) {
  const zones = useMemo(() => {
    const names = new Map(zoneShapes(walls, pads).map((z) => [z.id, z.name]));
    const by = new Map<string, { id: string; name: string; walls: GymWall[] }>();
    for (const w of walls) {
      const id = w.regionId ?? `wall:${w.id}`;
      const z = by.get(id) ?? { id, name: (w.regionId && names.get(w.regionId)) || w.name, walls: [] };
      z.walls.push(w);
      by.set(id, z);
    }
    const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
    return [...by.values()].map((z) => ({ ...z, walls: z.walls.sort((a, b) => natural(a.name, b.name)) })).sort((a, b) => natural(a.name, b.name));
  }, [walls, pads]);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const shown = zoneId ? zones.filter((z) => z.id === zoneId) : zones;

  return (
    <div data-log-picker className="absolute inset-0 flex flex-col bg-bg">
      <div className="shrink-0 px-4 pt-3 pb-2 lg:px-8 lg:pt-6">
        <h2 className="text-[22px] leading-tight font-semibold">Log a climb</h2>
        <p className="mt-0.5 text-[15px] text-fg-muted">Pick the wall you climbed on.</p>
      </div>
      <div role="tablist" aria-label="Zones" className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3 lg:px-8 [scrollbar-width:none]">
        {[{ id: null, name: 'All' }, ...zones].map((z) => {
          const on = zoneId === z.id;
          return (
            <button
              key={z.id ?? 'all'}
              type="button"
              role="tab"
              aria-selected={on}
              data-log-zone={z.id ?? 'all'}
              onClick={() => setZoneId(z.id)}
              className={`vekt-press min-h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap ${on ? 'bg-fg text-bg' : 'border border-hair-strong text-fg'}`}
            >
              {z.name}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 lg:px-8">
        {shown.map((z) => (
          <section key={z.id} aria-label={z.name} className="lg:max-w-[720px]">
            {!zoneId && <h3 className="pt-4 pb-1 text-[13px] font-semibold tracking-wide text-fg-muted uppercase">{z.name}</h3>}
            <ul>
              {z.walls.map((w) => {
                const climbs = (byWall.get(w.id) ?? []).filter(graded).sort((a, b) => a.spatialIndex - b.spatialIndex);
                const done = climbs.filter((c) => sent?.has(c.id)).length;
                return (
                  <li key={w.id} className="border-t border-hair">
                    <button type="button" data-log-wall={w.id} onClick={() => onWall(w.id)} className="vekt-press flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left">
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-[16px] font-medium">{w.name}</span>
                          <span className="shrink-0 text-[13px] text-fg-muted tabular-nums">
                            {climbs.length === 0 ? 'No climbs' : sent ? `${done} of ${climbs.length} sent` : `${climbs.length} ${climbs.length === 1 ? 'climb' : 'climbs'}`}
                          </span>
                        </span>
                        {climbs.length > 0 && (
                          // Left to right as on the wall: the grades read like the wall itself.
                          <span aria-hidden="true" className="flex gap-1 overflow-hidden">
                            {climbs.map((c) => (
                              <GradeSquircle key={c.id} grade={/^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric ?? '?'}`} hold={c.holdColor} hold2={c.holdColor2} className={`!h-6 !min-w-[32px] !text-[12px] ${sent?.has(c.id) ? 'opacity-35' : ''}`} />
                            ))}
                          </span>
                        )}
                      </span>
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-fg-muted">
                        <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
