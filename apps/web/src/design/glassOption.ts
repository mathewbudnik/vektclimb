// The liquid glass pass's one dev switch (2026-12-18, owner rule: clickable options for a taste call). `?glass=a` or
// `?glass=b` picks how strong the moving lens is, and is stored in localStorage `vekt.glass` so it survives navigation.
//   a  (default) the iOS 26 tab-bar lens: lifts well clear of its track, magnifies 1.3x, rainbow fringe at the edge
//   b  a quieter lens: lifts less, magnifies 1.12x, a faint fringe
// It lands on <html data-glass>, which design/glass.css reads; design/lens.ts reads the magnification from here.
export type GlassOption = 'a' | 'b';
const KEY = 'vekt.glass';

export function readGlassOption(search = typeof window === 'undefined' ? '' : window.location.search): GlassOption {
  try {
    const asked = new URLSearchParams(search).get('glass');
    if (asked === 'a' || asked === 'b') {
      try {
        window.localStorage.setItem(KEY, asked);
      } catch {
        // Storage is off (private mode): the link still decides for this load.
      }
      return asked;
    }
    return window.localStorage.getItem(KEY) === 'b' ? 'b' : 'a';
  } catch {
    return 'a';
  }
}

/** The lens's look for each option: how far it grows past the item (px, x and y) and how much it magnifies. */
export const LENS_LOOK: Record<GlassOption, { grow: [number, number]; magnify: number }> = {
  a: { grow: [22, 24], magnify: 1.3 },
  b: { grow: [10, 10], magnify: 1.12 },
};

let current: GlassOption = 'a';
export const glassOption = (): GlassOption => current;

/** Paints the choice on <html>. Called once at start (main.tsx). */
export function installGlassOption(doc: Document = document): void {
  current = readGlassOption();
  doc.documentElement.dataset.glass = current;
}
