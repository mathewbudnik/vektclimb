# Press-depth buttons and Remix UI icons (2026-12-06)

## Why
The owner felt the buttons were boring and the icons "off". A graded comparison found the real fault: one screen used four shape languages (3D iso Map tab, flat grey duotone tabs, a rounded glowing Log, round map buttons, a cut-corner Sign in). The owner picked **Remix Fill** icons and **cut-corner buttons with press depth**, and asked for a click that feels like a click. They approved the tappable demo: https://claude.ai/artifact/JukrYq9u7LY767R1RcSvPe

## What changes
- **Primary button (`.vekt-cta`)**: 45° cut corners (top-left, bottom-right, 9 px) on a darker 6 px base. On press the face drops into the base in 60 ms (`--press-ms`); on release it springs back with the house spring (`--spring`, 290 ms, ~6 % overshoot). Disabled: flat, no base. Every `.vekt-cta` gets this from one CSS change.
- **Quiet button (`.vekt-key`, new)**: same shape and press, tile-coloured face on a muted base. Used by the map's corner tools (`ToolButton`), which stop being round.
- **Tab bar**: Remix Fill icons (map-2, trophy, team, user-3); no 3D iso Map glyph. The icon squeezes while held and pops (scale 1.18, then settles) when its tab becomes active. Log uses add-box.
- **UI icons**: `close`, `arrowLeft`, `caretDown`, `dotsThree`, `bell`, `calendarPlus`, `fit`, `sections`, `key` draw Remix Fill paths (24 viewBox, one colour).
- Haptics and the click sound stay as they are (`pressFeedback`).
- Reduced motion: no sink, spring or pop.

## Not changing (Claude's calls)
- The faceted VEKT glyphs for game marks (send, flash, contested, emblems, crew-send kinds) stay. They are game pieces, not chrome; swapping them is a separate art question.
- `.vekt-press` rows and chips keep their scale press.
- `LogButton` (the "Log 3" in sheets) keeps the send glyph but gains the new shape through `.vekt-cta`.

## Approaches considered
1. CSS-only on the existing classes (picked): one place, every caller updates, no markup churn.
2. A new `<Button>` component and migrating callers: cleaner API, but touches dozens of files for the same look.
3. An icon package dependency (remixicon npm): 2 MB font for 14 icons; inline paths are lighter.

Remix Icon is Apache-2.0; paths are copied with attribution in `design/remixIcons.tsx`.
