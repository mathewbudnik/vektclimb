// What the map's two dock pills say. Shared by the dock (map/MapFirstHud.tsx) and the log that grows out of it
// (map/hold/LogDock.tsx), which has to start and end looking exactly like it.
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { useMe } from '../session';
import { IR_BAR, type MapLayer } from './mapLayers';

/** One row of the layers menu: the mock-up's label on the left, a quiet detail and an icon on the right. */
export type LayerRow = { id: MapLayer; label: string; detail?: string; swatch?: boolean; icon: RemixName };

export const Swatch = ({ className = '' }: { className?: string }) => <span aria-hidden="true" data-ir-swatch className={`inline-block rounded-full align-middle ${className}`} style={{ background: IR_BAR }} />;

/** The dock's foot and height. */
export const DOCK_BOTTOM = 'max(20px,env(safe-area-inset-bottom))';
export const DOCK_H = 50;
/** Each pill's own box, around its face. Medium is what the glass kit gives a button's words (design/glass.css). */
export const LAYERS_PILL = 'h-[50px] gap-2 pr-5 pl-4 text-[15px] font-medium whitespace-nowrap text-fg';
export const YOU_PILL = 'h-[50px] gap-2 pr-5 pl-2 text-[15px] font-medium whitespace-nowrap text-fg';

export function LayersFace({ rows, layer }: { rows: readonly LayerRow[]; layer: MapLayer | null }) {
  return (
    <>
      {layer === 'popularity' ? <Swatch className="h-[6px] w-6" /> : <RemixIcon name="sections" className="size-5" />}
      {rows.find((r) => r.id === layer)?.label ?? 'Map layers'}
    </>
  );
}

export function YouFace() {
  const initial = useMe().data?.displayName?.trim().charAt(0).toUpperCase() ?? '';
  return (
    <>
      <span className="grid size-[34px] place-items-center rounded-full bg-white/[0.14] text-[13px]">{initial || <RemixIcon name="you" className="size-4" />}</span>
      You
    </>
  );
}
