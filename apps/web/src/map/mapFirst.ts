import type { WallPaint } from './wallColours';

// The map-first switch (build step 4 to 13 of docs/plan/map-first-build-order.md). `?mapfirst=1` turns it on and
// `?mapfirst=0` off, and either is stored in localStorage `vekt.mapfirst` so it survives navigation. With nothing
// stored, a build made with VITE_MAPFIRST_DEFAULT=1 (the live deploy, owner 2026-12-15) starts on; other builds
// (dev, e2e) start off. Off, the app is as it was. Step 13 deletes this file.
const KEY = 'vekt.mapfirst';
export function mapFirstOn(): boolean {
  try {
    const asked = new URLSearchParams(window.location.search).get('mapfirst');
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
    return import.meta.env.VITE_MAPFIRST_DEFAULT === '1';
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
/**
 * The home view this much closer than "every wall on screen". It was 1.18 (the lab's round 5 to 9 value), which cut Arch
 * off at the left on phones; five of six testers flagged it, and the owner chose every wall on screen (2026-12-16).
 */
export const MAP_FIRST_CROP = 1;
