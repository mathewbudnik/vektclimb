import type { LayerStateDTO } from '@vekt/shared';
import { useNameFor } from '../safety/useNameFor';
import { climberHex, type Viewer } from './print';

const MAX_ROWS = 8;

type Row = { userId: string; name: string; hex: string };

/** Everyone holding or standing in these layers, once each: you first, then in the order the layers list them. */
function climbers(layers: LayerStateDTO[], viewer: Viewer, nameFor: (id: string, shown: string) => string): Row[] {
  const seen = new Map<string, Row>();
  const add = (p: { userId: string; displayName: string; ink?: LayerStateDTO['standings'][number]['ink'] }) => {
    if (!seen.has(p.userId)) seen.set(p.userId, { userId: p.userId, name: nameFor(p.userId, p.displayName), hex: climberHex(p.userId, p.ink, viewer) });
  };
  for (const l of layers) {
    if (l.holder) add(l.holder);
    for (const s of l.standings) add(s);
  }
  const rows = [...seen.values()];
  return [...rows.filter((r) => r.userId === viewer.userId), ...rows.filter((r) => r.userId !== viewer.userId)];
}

/** Who the inks are, for the tier on the map: one dot and name each, at most 8 then "+N more". */
export function IndividualKey({ layers, viewer }: { layers: LayerStateDTO[]; viewer: Viewer }) {
  const nameFor = useNameFor();
  const rows = climbers(layers, viewer, nameFor);
  if (rows.length === 0) return null;
  const shown = rows.slice(0, MAX_ROWS);
  const more = rows.length - shown.length;
  return (
    <div data-individual-key className="rounded-xl border border-hair bg-bg px-3 py-2 shadow-sm lg:max-w-[680px]">
      <p className="text-[11px] font-semibold text-fg-muted">Climbers on this tier</p>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        {shown.map((r) => (
          <li key={r.userId} className="flex items-center gap-1.5 text-[12.5px]">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-hair-strong" style={{ background: r.hex }} />
            <span className={r.userId === viewer.userId ? 'font-semibold' : undefined}>{r.userId === viewer.userId ? `${r.name} (you)` : r.name}</span>
          </li>
        ))}
        {more > 0 && <li className="text-[12.5px] text-fg-muted">+{more} more</li>}
      </ul>
    </div>
  );
}
