import type { CrewMapDTO } from '@vekt/shared';
import { ChipRow } from '../design/ChipRow';
import { crewLegend } from './crewMapView';
import type { Sides } from './territoryCopy';

/** The one line over the map, beside the view switch: "Low Tide holds 3 of 6 sections" on the Crew Map, "4 held · 2 contested" on the Individual Map. */
export function MapHeader({ text }: { text: string }) {
  return (
    <p data-map-header role="status" className="min-w-0 truncate text-[13px] text-fg-muted">
      {text}
    </p>
  );
}

/** The crews on the Crew Map: a dot in each crew's ink, its name, and how many sections it holds. One line; it scrolls sideways when the crews don't fit. */
export function CrewLegend({ map, viewerSide, sides }: { map: CrewMapDTO; viewerSide: string | null; sides: Sides }) {
  const rows = crewLegend(map, sides, viewerSide);
  if (rows.length === 0) return null;
  return (
    <ChipRow>
      <ul data-crew-legend className="flex h-8 shrink-0 items-center gap-x-3 rounded-full border border-hair bg-bg px-3 shadow-sm">
        {rows.map((r) => (
          <li key={r.side} data-legend-side={r.side} className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12.5px]">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-hair-strong" style={{ background: r.ink }} />
            <span className={r.side === viewerSide ? 'font-semibold' : undefined}>{r.side === viewerSide ? `${r.name} (you)` : r.name}</span>
            <span className="tabular-nums text-fg-muted">{r.held}</span>
          </li>
        ))}
      </ul>
    </ChipRow>
  );
}
