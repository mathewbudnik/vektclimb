// The app's one text field (D30): a rounded, lightly lit well, 48 px for one line, 17 px words, a white ring on focus.
// Settings, the climb sheet, the spray sheets and the setter side all draw their inputs, selects and note boxes with it.
// A textarea adds `h-auto` (and its own padding) so its rows set the height.

/** A text field, select or note box. */
export const fieldInput =
  'h-12 w-full rounded-[14px] border-0 bg-white/[0.07] px-4 text-[17px] text-fg outline-none placeholder:text-fg-muted focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-[#FF6961]/70';
/** The quiet label over a field. */
export const fieldLabel = 'type-label text-fg-muted';
