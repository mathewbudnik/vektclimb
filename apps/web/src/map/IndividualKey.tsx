import type { LayerStateDTO } from '@vekt/shared';
import { useNameFor } from '../safety/useNameFor';
import { climberHex, type Viewer } from './print';

const MAX_ROWS = 8;
/** Standalone (not `bare`) on a phone: one line of names, so the legend never hides the top of the gym. */
const PHONE_ROWS = 4;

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

/** Who the inks are, for the tier on the map: one dot and name each. `bare` is for inside the Key card: no card chrome, every name (the card scrolls). Otherwise one line on a phone (4, then "+N more"), at most 8 on a wide screen. */
export function IndividualKey({ layers, viewer, bare = false }: { layers: LayerStateDTO[]; viewer: Viewer; bare?: boolean }) {
  const nameFor = useNameFor();
  const rows = climbers(layers, viewer, nameFor);
  if (rows.length === 0) return null;
  const shown = bare ? rows : rows.slice(0, MAX_ROWS);
  const more = (limit: number) => rows.length - Math.min(rows.length, limit);
  return (
    <div data-individual-key className={bare ? undefined : 'rounded-xl border border-hair bg-tile px-3 py-2 shadow-sm lg:max-w-[680px]'}>
      <ul aria-label="Climbers on this tier" className="flex flex-wrap gap-x-3 gap-y-0.5">
        {shown.map((r, i) => (
          <li key={r.userId} className={`flex items-center gap-1.5 text-[12.5px] ${!bare && i >= PHONE_ROWS ? 'max-lg:hidden' : ''}`}>
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full border border-hair-strong" style={{ background: r.hex }} />
            <span className={r.userId === viewer.userId ? 'font-semibold' : undefined}>{r.userId === viewer.userId ? `${r.name} (you)` : r.name}</span>
          </li>
        ))}
        {!bare && more(PHONE_ROWS) > 0 && <li className="text-[12.5px] text-fg-muted lg:hidden">+{more(PHONE_ROWS)} more</li>}
        {!bare && more(MAX_ROWS) > 0 && <li className="text-[12.5px] text-fg-muted max-lg:hidden">+{more(MAX_ROWS)} more</li>}
      </ul>
    </div>
  );
}
