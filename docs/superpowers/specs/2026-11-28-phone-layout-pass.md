# Phone layout pass (2026-11-28)

The owner tried VEKT on an iPhone and found mobile layout problems. Four sessions split the fix; this one covers every screen except the Divisions stack, the Mastery Helix, and the app shell/tab bar/router.

## How the audit was done

A Playwright script (kept outside the repo) opened every screen against a local worker (a copy of the local D1, a preview-login test account, no real accounts) at 320×568, 375×667, 390×844, 430×932, 1280×800 and 1920×1080, signed out and signed in. States: Map (Crew and Individual views, wall sheet, sections sheet, gym picker, tick moment after a real log), Crew, You, Inbox, Settings, Delete account, Onboarding, Agree, Privacy, Terms, the TV board. The script flagged: page horizontal scroll, elements past the viewport edge that no ancestor clips, clipped text, touch targets under 44 px, controls covered by the tab bar, sheets taller than the viewport, and text fields under 16 px (iOS zooms on focus). Then every screenshot was looked at by eye.

What was checked and found fine (first pass; the second pass below corrects it — the sections-sheet title does wrap): the shell already uses `h-dvh` and the tab bar pads `env(safe-area-inset-bottom)`; the tick moment and sheets pad the safe areas; every text field is 16 px or larger; no screen except Crew scrolls sideways at any width; the wall sheet, sections sheet and gym picker fit a 375×667 phone; the "under the tab bar" hits were all content at the scroll fold, not covered controls.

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

## Second pass: the group's mobile UI plan (2026-11-28)

The starting session walked the signed-in app and wrote `docs/superpowers/specs/2026-11-28-mobile-ui-plan-design.md` (main checkout). It gives this session the shared pieces (chip-row scroller, segmented control, header, sheets, map HUD) and system rules 2–10 on Map, onboarding, Crew, Inbox, Settings and Privacy. The audit script gained the states it had missed (fresh account with no gym, signed in with no crew, an unverified log, the Key open); their before shots were taken at 375, 390 and 1280.

| # | Screen | Defect | Fix |
|---|---|---|---|
| D6 | Shared | No shared horizontal scroller: tier rows overflow (Divisions), wrap (crew legend) or sit in ad-hoc `overflow-x-auto` (tier pills, crew sub-tabs) | `design/ChipRow.tsx`: scrolls, snaps, centres the active item, fades the edges, hides the scrollbar. Tier pills and crew sub-tabs use it. Folds in D2 (pills 44 px). |
| D7 | Crew, no crew / signed out | Twelve empty grey lines and "No climbers yet" push Start and Join to the bottom | One line of copy, then Start a crew and Join with a code at the top. No placeholder lines. |
| D8 | Map | Crew / Individual are two separate bordered pills | `design/Segmented.tsx`: one track, two segments, 44 px. `ViewSwitch` uses it. |
| D9 | Map HUD | About 200 px of HUD (switch, status pill, legend, tier pills) plus an unclear ↗ north arrow and text-only Key/Fit next to a pill Sections | At most two rows: row 1 the segmented switch and the status as plain text; row 2 the tier ChipRow (Individual) or the crew legend as one scrolling line (Crew). The Individual climber list moves into the Key popover. Key, Fit and Sections become a bottom-right stack of 44 px round icon buttons. The north arrow goes; Fit also turns the map back to its opening angle. The HUD steps aside while the sections sheet is open on a phone, as it already does for a wall. |
| D10 | Map Key | The Key still explains "Pins", which no longer exist | Drop the Pins rows; the popover can carry the Individual climber list. |
| D11 | Sheets | The sections sheet title "Momentum Silver Street" wraps to two lines; the unverified notice sits between the climb rows and the footer, eating the list | Title on one line with an ellipsis (full name in `title`). The notice moves into the scrolling list, above the rows. |
| D12 | Onboarding | The gym question opens as a dialog over the profile form and blocks Save; the tab bar shows; the form sits at the bottom of a tall empty screen | Picking the gym is the first step, a full-screen list in the onboarding flow (no dialog on `/onboarding`). Onboarding covers the tab bar as a full-screen layer. Content starts at the top; the step's main action is pinned above the safe area. |
| D13 | All framed screens | Header bar is 48 px and ignores the top safe area | 56 px bar plus `env(safe-area-inset-top)` (rule 2). |
| D14 | Map, wall open at 390 | The climb tile collides with the wall's focus tag ("Portside, base 57% held") | While the tile is up, the tag's text moves into the tile header and the floating tag is hidden. |

### Rulings on the second pass

- **Tab bar hidden in onboarding** is done by onboarding covering it, not by editing `TabBar.tsx`/`router.tsx`: nav-speed is working in those files now and my original brief forbids them. Cost if wrong: one `pathname` check moves into the shell later.
- **The map keeps its title bar** (gym picker and bell). The UI plan says the HUD is the map's header, but the gym picker and the bell would need a new home; the HUD itself drops to two rows. Cost: 56 px.
- **"Individual" keeps its name** (the plan says Solo). Renaming is copy, not layout, and it runs through DESIGN.md and many e2e specs.
- **Parked: draggable 40%/90% sheets.** The sheets have their own sizes from the owner's 2026-11-28 map decision; a drag model is a behaviour change, not a layout fix.
- **Parked: moving section badges off the walls.** Badge placement (`areaPlacement.ts`) is the map's composition, which the owner set on 2026-11-28; changing it is a map design call for the owner.
- **Kept D4 (tick moment) despite "leave it".** The UI plan's walk was at 390, where nothing changes; at 375×667 the scout step was hidden.
