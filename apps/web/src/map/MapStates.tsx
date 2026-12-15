import { useEffect, useMemo, useRef, useState } from 'react';
import { BUNDLED_FLOOR, type BundledFloor } from './bundledFloor';
import { FloorLayer, MapPatterns, transformOf } from './GymMap';
import { GYM_SHEET_FRAC } from './GymSheet';
import { DEFAULT_ANGLE } from './camera';
import { GRID, RESERVE_BOTTOM, project, viewsFor } from './geometry';
import { mapFirstOn } from './mapFirst';
import type { Pt } from './model';

export { BUNDLED_FLOOR };

/** The bundled floor is Silver Street's; every other gym draws no floor until its payload arrives. */
export const bundledFloorFor = (slug: string): BundledFloor | null => (slug === 'sst' ? BUNDLED_FLOOR : null);

/** A floor from a payload's traced outlines alone (no walls to size it by): the plate snaps to the grid around them. */
export function floorFromLines(name: string, lines: Pt[][], angle = DEFAULT_ANGLE): BundledFloor | null {
  const all = lines.flat();
  if (all.length === 0) return null;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const plate = {
    x0: Math.floor((Math.min(...xs) - 12) / GRID) * GRID,
    y0: Math.floor((Math.min(...ys) - 12) / GRID) * GRID,
    x1: Math.ceil((Math.max(...xs) + 12) / GRID) * GRID,
    y1: Math.ceil((Math.max(...ys) + 12) / GRID) * GRID,
  };
  const at = project({ angle });
  const c = [[plate.x0, plate.y0], [plate.x1, plate.y0], [plate.x1, plate.y1], [plate.x0, plate.y1]].flatMap(([x, y]) => [at(x!, y!), at(x!, y!, 40)]);
  const world: BundledFloor['world'] = [Math.min(...c.map((p) => p[0])) - 16, Math.min(...c.map((p) => p[1])) - 24, Math.max(...c.map((p) => p[0])) + 16, Math.max(...c.map((p) => p[1])) + 16];
  return { name, plate, world, lines, zones: [], angle };
}

/** The same phone sheet the loaded map keeps the gym clear of. */
const reserveFor = (size: [number, number]) => (size[0] < 1024 ? Math.max(0, size[1] * GYM_SHEET_FRAC - RESERVE_BOTTOM) : 0);

/**
 * The gym floor on its own: grid, pad and building outlines, wall zones. It draws from the bundled floor
 * (or the cached payload's), so loading and no-connection start from a map and never from a blank screen.
 */
export function FloorOnly({ floor }: { floor: BundledFloor }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize([e!.contentRect.width, e!.contentRect.height]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const view = useMemo(() => (size ? viewsFor(floor.world, size, false, reserveFor(size)).open : null), [size, floor]);
  const zones = useMemo(() => floor.zones.map((zone, i) => ({ id: `zone-${i}`, zone })), [floor]);
  const emphasis = useMemo(() => new Map<string, 'hover' | 'muted'>(), []);
  const liveRef = useRef<((a: number | null) => void) | null>(null);
  // The map-first map's floor (HybridFloor) while it loads, so the floor does not change look when the walls arrive.
  const hybrid = useMemo(mapFirstOn, []);
  return (
    <div ref={box} data-floor-only aria-hidden="true" className="absolute inset-0 overflow-hidden">
      {view && (
        <svg className="absolute inset-0 size-full overflow-visible" style={{ ['--ik' as string]: String(1 / view.k) }}>
          <MapPatterns k={view.k} />
          <g transform={transformOf(view)}>
            <FloorLayer floor={floor.plate} lines={floor.lines} walls={zones} emphasis={emphasis} dimmed={false} areaDim={false} angle={floor.angle ?? DEFAULT_ANGLE} liveRef={liveRef} hybrid={hybrid} />
          </g>
        </svg>
      )}
    </div>
  );
}

/** The same place the gym sheet takes: under the map on a phone, down the right edge on a wide screen. */
export function StatePanel({ name, busy, children }: { name: string; busy?: boolean; children?: React.ReactNode }) {
  // Map-first: the glass type scale's title weight (800), at this panel's size.
  const glass = useMemo(mapFirstOn, []);
  return (
    <section
      aria-label="Gym"
      aria-busy={busy || undefined}
      className="absolute inset-x-0 bottom-0 z-10 flex h-[40%] flex-col border-t border-hair-strong bg-tile lg:inset-y-0 lg:right-0 lg:left-auto lg:h-auto lg:w-[440px] lg:border-t-0 lg:border-l"
    >
      <header className="shrink-0 px-4 pt-3 pb-2 lg:px-6 lg:pt-6">
        <h2 className={glass ? 'type-title text-[22px] leading-[1.2]' : 'text-[22px] leading-[1.2] font-semibold'}>{name}</h2>
        {children}
      </header>
    </section>
  );
}

/** After 2 s still pending, one line under the gym name. No spinner. */
export function StillLoading() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 2000);
    return () => clearTimeout(t);
  }, []);
  return (
    <p data-still-loading className="mt-1 min-h-[21px] text-[15px] leading-[1.4] text-fg-muted">
      {late ? 'Still loading the map' : ''}
    </p>
  );
}
