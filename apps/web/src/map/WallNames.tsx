// The map-first view's wall names (owner 2026-12-14). At the gym view one name per structure (Arch, Wave Wall, Hummingbird, ...);
// closer in, one per zone (no count: the climbs are on screen there, and a bare number read as nothing, owner 2026-12-15);
// a name with no clear spot is left out. Each name sits beside its own wall's
// top edge (namePlacement.ts). Drawn through GymMap's overlay slot, in screen space at the drawn view.
import type { GymPayload } from '@vekt/shared';
import { useMemo } from 'react';
import type { MapOverlay } from './GymMap';
import type { Box } from './model';
import type { RowLayout } from './ClimbRows';
import { markWidth } from './rowLayout';
import { labelWidth, placeNames, type NameLabel } from './namePlacement';

export type { NameLabel } from './namePlacement';

const INK = '#F2F2F3';
const HALO_COLOUR = '#121214';
const HALO = `0 0 3px ${HALO_COLOUR}, 0 0 3px ${HALO_COLOUR}, 0 1px 6px ${HALO_COLOUR}`;

/** A name's tap area on screen (the text, its padding and the 32 px minimum height), for what has to keep clear of it (the zone counts). */
export const nameBox = (l: NameLabel): Box => [l.at[0] - labelWidth(l.name) / 2, l.at[1] - 16, l.at[0] + labelWidth(l.name) / 2, l.at[1] + 16];

/** The names that fit, where they go. */
/** `focus`: the tapped zone, whose name is placed first. */
export function useWallLabels({ payload, overlay, layout, focus = null }: { payload: GymPayload; overlay: MapOverlay; layout?: RowLayout | null; focus?: string | null }): NameLabel[] {
  const { view, size, level, painted, angle } = overlay;
  // Piece names once the camera has come in; at the gym view one name per structure.
  const pieces = level !== 'gym';

  return useMemo<NameLabel[]>(() => {
    // Close in, the climbs' marks (lab: hx = 0.78 d + 4, a few px above and below) are kept clear too.
    // Each mark at its own size (smaller, or packed, in a crowded row).
    const marks: Box[] = (layout?.rows.placed ?? []).map((m): Box => {
      const half = Math.max(4, m.d / 2);
      const hx = markWidth(m.d) / 2 + 4;
      return [m.at[0] - hx, m.at[1] - half - 3, m.at[0] + hx, m.at[1] + half + 3];
    });
    return placeNames({ payload, painted, view, angle, size, pieces, marks, first: focus });
  }, [pieces, payload, painted, view, angle, size, layout, focus]);
}

/** Opacity of the other names while a zone is tapped: they step back with their walls. */
const DIM = 0.35;

export function WallNames({ overlay, labels, focus = null }: { overlay: MapOverlay; labels: NameLabel[]; focus?: string | null }) {
  const { level, turning } = overlay;
  if (turning) return null;
  return (
    <div data-wall-names={level}>
      {labels.map((l) => (
        <div
          key={l.key}
          data-wall-name={l.wallId ?? undefined}
          data-structure={l.wallId ? undefined : l.name}
          data-zoom-wall={l.wallId ?? undefined}
          data-zoom-structure={l.wallId ? undefined : l.name}
          aria-hidden="true"
          className="pointer-events-auto absolute cursor-pointer flex min-h-8 -translate-x-1/2 -translate-y-1/2 items-center px-1.5 text-[12px] leading-none font-semibold whitespace-nowrap"
          data-focused={focus && l.wallId === focus ? '' : undefined}
          style={{ left: l.at[0], top: l.at[1], color: INK, textShadow: HALO, zIndex: 5, opacity: focus && l.wallId !== focus ? DIM : 1, transition: 'opacity 200ms' }}
        >
          {l.name}
        </div>
      ))}
    </div>
  );
}
