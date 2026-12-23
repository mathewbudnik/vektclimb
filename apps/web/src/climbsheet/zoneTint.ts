// A zone's colour on the glass screens (owner 2026-12-14): the wall's colour family at the dark map's medium accent, the
// same lookup map/wallTops.ts colours the wall tops with. Silver Street: Comp Wall, Geo and Arch turquoise, Hummingbird
// and Wave Wall sky, Pearl pearl. The climb sheet's ticks and icons, the zone card's dot and the radial flick read it.
// The climb sheet's 60 px Log a send tile is the main action's pink, not the wall's colour (2026-12-22).
import { accentFor, familyOfZone, isGymSlug, plasticName } from '@vekt/shared';

/** The glass kit's own fill (design/sheet.css .vekt-glass-fill), for a wall whose colours have not been given (Memorial). */
export const KIT_ACCENT = '#FF4FA3';
/** Text and icons on a filled accent control (the mock-up's tile text). */
export const ON_ACCENT = '#101113';

/** The zone's accent, or null when the gym has given no colour for it. Takes the shown name ("Comp Wall 13") or Plastic's ("Zone 13"). */
export function zoneAccent(slug: string, wallName: string): string | null {
  if (!isGymSlug(slug)) return null;
  const family = familyOfZone(slug, plasticName(wallName));
  return family ? accentFor(family, 'medium') : null;
}

/** The colour a filled control takes: the zone's accent, else the kit's own fill. */
export const fillFor = (slug: string, wallName: string): string => zoneAccent(slug, wallName) ?? KIT_ACCENT;
