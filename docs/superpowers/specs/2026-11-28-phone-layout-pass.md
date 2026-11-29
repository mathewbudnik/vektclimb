# Phone layout pass (2026-11-28)

The owner tried VEKT on an iPhone and found mobile layout problems. Four sessions split the fix; this one covers every screen except the Divisions stack, the Mastery Helix, and the app shell/tab bar/router.

## How the audit was done

A Playwright script (kept outside the repo) opened every screen against a local worker (a copy of the local D1, a preview-login test account, no real accounts) at 320×568, 375×667, 390×844, 430×932, 1280×800 and 1920×1080, signed out and signed in. States: Map (Crew and Individual views, wall sheet, sections sheet, gym picker, tick moment after a real log), Crew, You, Inbox, Settings, Delete account, Onboarding, Agree, Privacy, Terms, the TV board. The script flagged: page horizontal scroll, elements past the viewport edge that no ancestor clips, clipped text, touch targets under 44 px, controls covered by the tab bar, sheets taller than the viewport, and text fields under 16 px (iOS zooms on focus). Then every screenshot was looked at by eye.

What was checked and found fine: the shell already uses `h-dvh` and the tab bar pads `env(safe-area-inset-bottom)`; the tick moment and sheets pad the safe areas; every text field is 16 px or larger; no screen except Crew scrolls sideways at any width; the wall sheet, sections sheet and gym picker fit a 375×667 phone; the "under the tab bar" hits were all content at the scroll fold, not covered controls.

## Defects to fix

| # | Screen | Width | Defect | Fix |
|---|---|---|---|---|
| D1 | Crew (signed in, in a crew) | 320 | The page lays out wider than the screen: "Leave", the quest count, the ink swatches and "Customize" are cut off at the right edge. Cause: the screen's one-column `grid` has an `auto` track, so the sub-tab row (`shrink-0` buttons in an `overflow-x-auto` nav) sets the column's minimum width. | Give the grid a `minmax(0,1fr)` column on phones (`grid-cols-1`; `lg:grid-cols-12` still wins on desktop). |
| D2 | Map, Individual view | all | The tier pills (Base/Core/Prime/Apex) are 36 px tall, under the 44 px touch rule, and shorter than the Crew/Individual pills right above them (44 px). | `h-9` → `min-h-11`, matching `ViewSwitch`. |
| D3 | Settings (Privacy switch, Notification switches) | all | The switches are 48×28 px: the touch target is 28 px tall. | Keep the drawn switch; add an invisible 44 px tall hit area (`after:` pseudo-element, `-inset-y-2`). |
| D4 | Tick moment, with a scout step | 375×667 | The 144 px badge and 24 px gaps push the scout step below Continue: the grade buttons are hidden until you scroll, so most players never see the scout. | On short screens (`max-height: 700px`) the badge drops to 96 px and the column gap to 16 px, so the scout's grade row sits above Continue on a 375×667 phone. |
| D5 | Inbox | 1280, 1920 | The rows stretch the full width of the content area: title at the far left, time and chevron 1,500 px away. Settings, Delete account and Privacy all cap their column. | Cap the list at 720 px with the same `lg:px-8` gutter Settings uses. |

## Parked, with reasons

- **320×568 tick moment, scout step still below the fold after D4.** A 568 px screen can't hold badge, headline, tiles, level bar, scout card and Continue. The column scrolls and starts at the top, which is the right fallback; shrinking further would make the payoff feel cramped on every SE-size phone for a step that is optional.
- **Crew map key wraps to two lines at 320.** It still reads and leaves the map usable; a 320 px phone is rare (first-gen SE) and the key is the map's own design.
- **Landscape phones with a notch** (`safe-area-inset-left/right`): not in this pass's widths, and the app is portrait-first.

## For other sessions (not fixed here: their files)

- **Helix** (`apps/web/src/profile/helix/`): the pillar pills (Terrain/Holds/Movement, `data-pillar-pill`) and the `Inspect` button (`data-helix-inspect`) are under 44 px tall at every width. The day-one hint (`data-day-one-hint`, "Scout a climb you sent to light its style…") is truncated with an ellipsis at 320–390.
- **Divisions stack, tab bar, router:** not audited here.
