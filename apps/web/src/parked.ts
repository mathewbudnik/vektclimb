// Parked means hidden from climbers, code kept (owner, 2026-12-14 scope cut; 2026-12-15 core plan: divisions, crews and
// the feed with fist bumps wait for Momentum's yes). The switch that brings crews, divisions and the feed back is
// `?extras=1` (`?extras=0` pauses again), stored in localStorage `vekt.extras`; with nothing stored, a build made with
// VITE_EXTRAS_DEFAULT=1 (the e2e server) starts with them on. The live deploy sets nothing, so it ships paused.
// Same shape as map/mapFirst.ts. `trophies` and `faNaming` have no switch.
const KEY = 'vekt.extras';

export function extrasOn(): boolean {
  try {
    const asked = new URLSearchParams(window.location.search).get('extras');
    if (asked === '1' || asked === '0') {
      try {
        window.localStorage.setItem(KEY, asked);
      } catch {
        // Storage is off (private mode): the link still decides for this load.
      }
      return asked === '1';
    }
    const stored = window.localStorage.getItem(KEY);
    if (stored === '1' || stored === '0') return stored === '1';
  } catch {
    // No window (a render outside the browser): the build default decides.
  }
  return import.meta.env.VITE_EXTRAS_DEFAULT === '1';
}

// Read each time, so a link that flips the switch takes effect without a reload of this module.
export const PARKED = {
  get crews() {
    return !extrasOn();
  },
  get divisions() {
    return !extrasOn();
  },
  get feed() {
    return !extrasOn();
  },
  trophies: true,
  faNaming: true,
} as { readonly crews: boolean; readonly divisions: boolean; readonly feed: boolean; readonly trophies: true; readonly faNaming: true };
