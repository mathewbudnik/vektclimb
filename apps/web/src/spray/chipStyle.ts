// Classes for the toggle chips (style tags, hold roles). A pressed chip is filled with the text colour, so the usual inset outline in
// that colour would vanish into it: pressed + focused swaps the outline to the page colour and adds an outer ring in the text colour.
export const FOCUS_RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const PRESSED = 'aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-bg aria-pressed:focus-visible:outline-bg aria-pressed:focus-visible:ring-2 aria-pressed:focus-visible:ring-fg';
export const CHIP = `vekt-press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-hair-strong px-4 text-[15px] font-semibold disabled:opacity-40 ${FOCUS_RING} ${PRESSED}`;
