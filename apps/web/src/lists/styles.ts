// Shared classes for the lists screens. Focus rings sit inside the box: the screens scroll in an overflow container that would clip an outer ring.
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
export const TEXT_BUTTON = `vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4 ${FOCUS}`;
export const FIELD = `h-11 w-full rounded-xl border border-hair bg-tile px-3.5 text-[16px] text-fg ${FOCUS}`;
export const MUTED = 'text-[13px] text-fg-muted';
