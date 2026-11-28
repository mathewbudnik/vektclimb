import type { CrewMapDTO } from '@vekt/shared';
import { crewLegend } from './crewMapView';
import type { Sides } from './territoryCopy';

/** The one line over the map: "Low Tide holds 3 of 6 sections" on the Crew Map, "4 held · 2 contested" on the Individual Map. */
export function MapHeader({ text }: { text: string }) {
  return (
    <p data-map-header role="status" className="rounded-full border border-hair-strong bg-bg px-3.5 py-1.5 text-[13px] font-semibold shadow-sm">
      {text}
    </p>
  );
}

/** The crews on the Crew Map: a dot in each crew's ink, its name, and how many sections it holds. */
export function CrewLegend({ map, viewerSide, sides }: { map: CrewMapDTO; viewerSide: string | null; sides: Sides }) {
  const rows = crewLegend(map, sides, viewerSide);
  if (rows.length === 0) return null;
  return (
    <div data-crew-legend className="rounded-xl border border-hair bg-bg px-3 py-2 shadow-sm lg:max-w-[680px]">
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
        {rows.map((r) => (
          <li key={r.side} data-legend-side={r.side} className="flex items-center gap-1.5 text-[12.5px]">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-hair-strong" style={{ background: r.ink }} />
            <span className={r.side === viewerSide ? 'font-semibold' : undefined}>{r.side === viewerSide ? `${r.name} (you)` : r.name}</span>
            <span className="tabular-nums text-fg-muted">{r.held}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
