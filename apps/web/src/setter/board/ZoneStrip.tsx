// The zone switcher on the map board: one row of the day's zones over the bottom of the map; a tap opens that zone with
// its neighbours in the same structure, or makes it the zone being worked when they are already open. Its look is still
// the owner's pick (this strip, zone labels on the map only, or a slide-up list), so the board only hands it the zones
// (stripZones) and a tap: another switcher can take its place without touching the board.
import { useEffect, useRef } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import type { StripZone } from './zoneGroup';

type Props = { zones: StripZone[]; fillOf: (name: string) => string; onPick: (id: string) => void; bottom: number };

export function ZoneStrip({ zones, fillOf, onPick, bottom }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const active = zones.find((z) => z.active)?.id;
  // The zone being worked scrolls into view, so its progress shows on a phone.
  useEffect(() => {
    if (active) row.current?.querySelector(`[data-zone="${active}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [active]);
  return (
    <div data-zone-strip className="pointer-events-none absolute inset-x-0 z-[15] flex justify-center" style={{ bottom }}>
      <div ref={row} role="tablist" aria-label="Zones set this day" className="pointer-events-auto flex max-w-full gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none]">
        {zones.map((z) => (
          <button
            key={z.id}
            type="button"
            role="tab"
            aria-selected={z.active}
            data-zone={z.id}
            data-zone-active={z.active || undefined}
            data-zone-state={z.state}
            onClick={() => onPick(z.id)}
            className={`vekt-press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium whitespace-nowrap ${z.active ? 'bg-[#F2F2F3] text-[#121214]' : 'vekt-glass text-fg'}`}
          >
            {/* Wall colour on ticks only (owner 2026-12-15): a zone ready to publish or up carries a tick in its family colour. */}
            {z.state !== 'open' && (
              <span className="flex" style={{ color: z.active ? '#121214' : fillOf(z.name) }}>
                <RemixIcon name="check" className="size-[18px]" />
              </span>
            )}
            {z.label}
            {z.detail && <span className="font-normal text-[#46454C]">· {z.detail}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
