import type { WallPaint } from './wallColours';

// The map-first switch (build step 4 to 13 of docs/plan/map-first-build-order.md): on with `?mapfirst=1` or
// localStorage `vekt.mapfirst` = `1`. Seeing `?mapfirst=1` also stores it, so it survives navigation; `?mapfirst=0` clears it.
// Off, the app is as it was. Step 13 deletes this file.
const KEY = 'vekt.mapfirst';
export function mapFirstOn(): boolean {
  try {
    const asked = new URLSearchParams(window.location.search).get('mapfirst');
    if (asked === '1' || asked === '0') {
      try {
        if (asked === '1') window.localStorage.setItem(KEY, '1');
        else window.localStorage.removeItem(KEY);
      } catch {
        // Storage is off (private mode): the link still decides for this load.
      }
      return asked === '1';
    }
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Every wall's paint on the map-first map: flat dark faces, a lighter top (WALLS_DARK in lab/halftone-map/HalftoneMap.tsx). */
export const MAP_FIRST_PAINT: WallPaint = {
  base: ['#3A3A41', '#2A2A30'],
  cap: '#5E5E66',
  seed: 0,
};
/** The home view this much closer than "every wall on screen" (the lab's round 5 to 9 value). */
export const MAP_FIRST_CROP = 1.18;
