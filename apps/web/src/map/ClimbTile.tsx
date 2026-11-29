import type { Box, Pt } from './model';
import type { HoldGroup } from './tilePlacement';

/**
 * The selected wall's climbs by hold colour, in a tile over the map (DESIGN.md, 2026-11-28). Built like the
 * map's climber key card: paper, hairline, rounded-xl, small shadow, 12.5px rows of a hold dot and a name.
 */
export function ClimbTile({ name, line, total, tierLabel, groups, box, stem }: { name: string; line?: string; total: number; tierLabel: string; groups: HoldGroup[]; box: Box; stem: [Pt, Pt] }) {
  const [x0, y0, x1, y1] = box;
  return (
    <>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <line x1={stem[0][0]} y1={stem[0][1]} x2={stem[1][0]} y2={stem[1][1]} stroke="var(--fg)" strokeWidth={1.25} />
        <circle cx={stem[1][0]} cy={stem[1][1]} r={2.5} fill="var(--fg)" />
      </svg>
      <div
        data-climb-tile
        role="group"
        aria-label={`${name}: ${total} ${tierLabel} climbs`}
        className="pointer-events-none absolute rounded-xl border border-hair bg-tile px-3 pt-2 pb-2 shadow-sm"
        style={{ left: x0, top: y0, width: x1 - x0, minHeight: y1 - y0 }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-[14px] font-extrabold">{name}</span>
          <span className="shrink-0 text-[12.5px] text-fg-muted tabular-nums">
            {total} {total === 1 ? 'climb' : 'climbs'}
          </span>
        </div>
        {line && (
          <p data-tile-line className="mt-0.5 text-[12.5px] text-fg-muted">
            {line}
          </p>
        )}
        {groups.length === 0 ? (
          <p className="mt-1 text-[12.5px] text-fg-muted">No {tierLabel} climbs here.</p>
        ) : (
          <ul className="mt-1 grid gap-x-2" style={{ gridTemplateColumns: `repeat(${Math.min(3, groups.length)}, minmax(0, 1fr))` }}>
            {groups.map((g) => (
              <li key={g.name} data-hold-group={g.name} className="flex h-5 items-center gap-1.5 text-[12.5px]">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-hair-strong" style={{ background: g.hex }} />
                <span>
                  {g.name} <b className="font-bold tabular-nums">{g.count}</b>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
