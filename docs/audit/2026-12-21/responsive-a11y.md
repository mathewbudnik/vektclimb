# Responsive layout and accessibility: audit notes (responsive-a11y), 2026-12-21

Read-only pass over the shells, the sheet and menu kit, the map's controls, the setter frame and the tokens.
Nothing was run: no dev server, no tests, no browser. Every finding is from reading code, so each one is
"not verified in a browser". Where a layout claim needed a picture I used the stills already in
`docs/audit/2026-12-21/shots/` (390 px and 1280 px, climber side only; there are no setter stills). Widths I quote
for text are measured off those stills where I could (2x images) and estimated otherwise; I say which.

The live build is map-first, so the map-first branches are what I hunted in. The old shell (`.vekt-shell`,
`design/TabBar.tsx`, `screens/Settings.tsx`, `map/WallSheet.tsx`, `map/GymSheet.tsx`, `filters/FilterSheet.tsx`,
`log/LogList.tsx`, `stack/*`, `design/PlayerCard.tsx`) only shows with `?mapfirst=0`; I read parts of it and report
nothing from it.

## What I read

Read in full: `apps/web/index.html`, `design/sheetKit.tsx`, `design/GlassMenu.tsx`, `design/GlassButton.tsx`
(first 120 lines), `design/sheet.css`, `design/sheetDetents.ts` (first 60 lines), `design/sheetContext.ts`,
`design/foot.tsx`, `mapfirst/SheetHost.tsx`, `mapfirst/routes.ts`, `mapfirst/registry.ts`, `mapfirst/README.md`,
`map/MapFirstHud.tsx`, `map/dockFaces.tsx`, `map/TerritoryBar.tsx`, `gym/GymPicker.tsx`, `setter/SetterShell.tsx`,
`setter/Sheet.tsx`, `setter/sheetStack.ts`, `setter/SideSwitch.tsx`, `setter/usePhone.ts`, `stack/useWide.ts`,
`setter/setter.css`, `setter/Corners.tsx` (first 80 lines), `settings/sheetStack.tsx`, `settings/rows.tsx`,
`climbsheet/ZoneCard.tsx`, `capacitor.config.ts`, the iOS `Info.plist` orientation keys.

Read in part (the lines a grep pointed at, with the code around them): `styles/tokens.css` (base layer, the
tab-bar block, the type scale, every colour token), `design/glass.css` (lines 1-200 and the row rules),
`screens/Map.tsx` (the map-first return and the body's wrapper), `router.tsx` (the shell and the lab routes),
`map/GymMap.tsx` (the viewport's key and pointer props, `tapTarget`), `map/IsoWall.tsx` (the wall's role and
label), `map/ClimbRows.tsx`, `map/useCamera.ts` (keys), `setter/day/DayBoard.tsx` (the bottom bar, the colour
and grade rows), `setter/day/lens/LensRow.tsx` (its width), `setter/GradeDots.tsx`, `setter/SpreadChart.tsx`,
`spray/SpraySheet.tsx`, `safety/PersonMenu.tsx`, `gym/GymFirstRun.tsx`, `push/PushAskSheet.tsx`,
`lists/AddToList.tsx`, `spray/ProblemSheet.tsx` (the lists page), `climbsheet/ClimbSheet.tsx` (layout classes only),
`climbsheet/climbFacts.ts`, `design/wallAccent.ts`, `climbsheet/zoneTint.ts`, the name limits in `packages/shared`.

Grep passes over all of `apps/web/src` outside `lab/`, tests, `tv/`, `MasteryProto` and `DnaSpike`:
`100vh` / `h-screen` / `dvh`; every `fixed|absolute|sticky ... bottom-*`; `safe-area`; `onClick` on non-buttons;
`role="dialog"`; `.focus(` / `autoFocus` / `inert`; `role="status|alert"` / `aria-live`; buttons and links with a
height or size under 44 px; `<input|select|textarea>` with no `aria-label`, `id` or spread (then spot-checked 14 of
the 93 hits for a wrapping `<label>`); icon-only buttons with no name; `group-hover` and other hover reveals;
fixed widths over 330 px; `w-screen` / `100vw`; text under 12 px; low-opacity and hard-coded text colours;
`resize` / `visualViewport` / `ResizeObserver`; `document.title`.

Not read: the worker, the spray screens beyond their sheet shell (another reader has them), the setter screens
one by one (I read the frame, the sheet and the day board's bottom bar; the rest only through the greps), the
feed, inbox, profile and session bodies, the old shell, the lab, the native iOS and Android projects beyond the
orientation keys.

## What is in good shape (checked, no finding)

- `index.html`: `lang="en"`, a `<title>`, `viewport-fit=cover`, and no `maximum-scale` or `user-scalable=no`.
  Pinch zoom is not turned off. The Safari fix in STATUS (2026-12-17, #168) is `touch-action: manipulation` on
  `html` plus 16 px form fields, kept by `styles/noTapZoom.test.ts`. Not a finding.
- `h-dvh` on both shells (`router.tsx:211,215`, `setter/SetterShell.tsx:321`). No `100vh` or `h-screen` anywhere
  shipped.
- Safe areas top and bottom: the map's pill and dock, the setter corners and tab bar, the sheet foot, the setter
  day board's bar and every old bottom sheet use `env(safe-area-inset-*)` with a floor. The bottom bars I found
  without it (`setter/PlanScreen.tsx:373`, `setter/zone/WallSwipe.tsx:128`, `setter/data/CardsScreen.tsx:175`)
  sit above the setter tab bar, which carries the inset.
- Focus ring: one `:focus-visible` ring in `--fg` (`tokens.css:313`), repeated for glass (`glass.css:176`) and
  given its own form for sheet rows (`glass.css:310-314`, since the row group clips an outline) and map walls
  (`tokens.css:628-641`).
- Form fields: every one I spot-checked sits in a `<label>` or has `aria-label`. Switches are `role="switch"`
  with `aria-labelledby`.
- Icon buttons: no icon-only `button`, `GlassButton`, `GlassTile` or `Link` without a name turned up.
- Hover: no control that only appears on hover. The setter spread chart's tooltip opens on a click too
  (`setter/SpreadChart.tsx:79-83`).
- Live regions: `role="status"` / `role="alert"` / `aria-live` are used throughout; the log bar, the queue pill, the offline
  notices and the form errors all have one.
- Reduced motion and reduced transparency are both honoured in the kit.
- The JS breakpoints (`setter/usePhone.ts`, `stack/useWide.ts`) are 64rem, the same as Tailwind's `lg`, and both
  listen for changes.
- The setter screen foot (`SetterShell.tsx:368`) has no bottom padding of its own on a phone, but every screen
  that draws a button there has a gym, so the tab bar under it supplies the inset.

## Contrast (computed, WCAG 2 relative luminance)

Surfaces: `--bg` #121214; `--tile` #1C1C1F; sheet = `--gk-sheet-fill` rgb(30 30 35); rows = a `SheetRows` group
(white 6% on the sheet); tile = a glass tile in a sheet (white 10% on the sheet); menu = `--gk-menu-fill`
rgb(40 40 47).

| Ink | bg | tile token | sheet | rows | sheet tile | menu |
| --- | --- | --- | --- | --- | --- | --- |
| `--fg-muted` #9A99A1 | 6.63 | 6.03 | 5.88 | 4.96 | 4.36 | 5.19 |
| #8E8D95 (sheet captions, placeholders) | 5.70 | 5.18 | 5.05 | 4.26 | 3.74 | 4.46 |
| wall accent turquoise #79C1B4 | 9.00 | 8.18 | 7.98 | 6.73 | 5.91 | 7.04 |
| wall accent sky #7FBAD9 | 8.85 | 8.04 | 7.85 | 6.62 | 5.81 | 6.92 |
| wall accent pearl #DBD7D2 | 13.06 | 11.87 | 11.59 | 9.77 | 8.59 | 10.22 |
| `--ink-vermilion-text` #FF6B7B | 6.81 | 6.19 | 6.04 | 5.09 | 4.47 | 5.33 |
| `--ink-yours-text` #FF6FB5 | 7.30 | 6.63 | 6.48 | 5.46 | 4.80 | 5.71 |
| pink `--select` / `--indigo` #FF4FA3 as text | 6.15 | 5.59 | 5.45 | 4.60 | 4.04 | 4.81 |
| `--gold-text` #E0A800 | 8.71 | 7.91 | 7.72 | 6.51 | 5.72 | 6.81 |

Also: `--on-select` #1A0B3D on pink 5.95; `--on-wall-accent` #101113 on turquoise 9.09; disabled CTA
(`--fg-muted` on `--tile`) 6.03; hairlines `--hair` 1.31 and `--hair-strong` 1.66 on `--bg` (decorative lines
only, as used). `--fg-muted` and all three wall accents pass 4.5:1 on `--bg` and `--tile`. The few places under
4.5 are in finding 15.

## Findings

Severity: critical / high / medium / low. Kind: defect (fixable with no change to look, motion or flow) or
design-choice (the owner decides). Nothing here is critical or high: the shells are careful, and what is left is
edge widths, keyboard and screen-reader gaps, and a few owner calls.

### responsive-a11y-1 (medium, defect) A setter's "Setter" pill runs into the Whole gym button once the map is zoomed in
`map/MapFirstHud.tsx:84-110`. The top-left group is `absolute ... left-4 flex gap-2` with no right limit. Zoomed in,
the gym pill is replaced by the place pill (`:86-105`), which is `whitespace-nowrap` with no max width, and
`<SetterSwitch />` (`:109`, `setter/SideSwitch.tsx:11`, about 98 px) still sits beside it. In the still
`shots/climber-in-wall-focus-390.png` the pill "Hummingbird 8 12 climbs" is 208 px wide and the Whole gym button
(`:115`, `right-4`, 44 px) starts at x = 330. So for a setter at 390 px: 16 + 208 + 8 + 98 = 330, touching it; a
two-digit zone ("Hummingbird 10"), "12 climbs · Being set" (`map/zoneText.ts:14`), the Territory score line
(two names of up to 130 px each, `:100`) or a 375 / 360 px phone puts the Setter pill under the Whole gym button,
which is later in the DOM and takes the tap. At 320 px the Setter pill runs off the screen. The still shows a
climber who is not a setter, so it does not show the overlap itself.
Fix: hide the Setter pill while `place` is set (the gym pill is gone then too), or give the group
`max-w-[calc(100%-92px)]` with `min-w-0` and `truncate` on the place name. Effort S.

### responsive-a11y-2 (medium, defect) The map's controls are hidden by opacity only, so the keyboard and screen readers still reach them
`map/MapFirstHud.tsx:84, 128-134, 143-147, 151-158`. While a sheet is open (`sheetUp`) or the camera moves, the
gym pill, the turn buttons, the queue pill and the dock go to `opacity: 0` with `pointer-events: none`. Nothing
sets `inert` or `aria-hidden`, so they stay in the Tab order and in the accessibility tree. Scenario: open
Settings from You, press Tab: focus goes through "Gym: Silver Street", "Setter tools", "Map layers" and "You",
all invisible, and Enter on "You" navigates away from the sheet you are in. With VoiceOver the same buttons are
read out under the sheet. `map/TerritoryBar.tsx:28` already does this right with `inert={!show}`.
Fix: `inert={!show}` on those four wrappers (and `inert={barOn}` in place of the `[&_*]:pointer-events-none`
at `:160`). Effort S.

### responsive-a11y-3 (medium, defect) A climber sheet has no dialog role or name, takes no focus when it opens and gives none back when it closes
`design/sheetKit.tsx:237-245` renders a bare `<section data-sheet=...>`. Nothing in `mapfirst/SheetHost.tsx`, the
sheets or `settings/sheetStack.tsx` moves focus (the only `.focus(` calls in those folders are menus, radios and
two text fields). Scenarios: (a) VoiceOver user taps "You": nothing announces that a sheet opened, focus stays on
the now-invisible You pill (finding 2); (b) Close or Escape removes the sheet while focus is inside it, focus
falls to `<body>`, and the next Tab starts from the top of the page instead of from the pill that opened it;
(c) a row pushes a page inside the sheet (`settings/sheetStack.tsx:95-106`): the row that had focus is removed,
focus falls to `<body>`, and the new page's title is not announced. On a phone the sheet covers the map but the
25 map walls (`map/IsoWall.tsx:209-211`, `role="button" tabIndex=0`) stay reachable behind it.
Fix: `role="dialog"` and `aria-labelledby` the header's title (the headers already mark it `data-sheet-title`);
focus the title (tabIndex -1) on mount and on each pushed page; on close, focus what was focused when it opened
(the setter `Sheet` and `GlassMenu` callers already do the second half). Not `aria-modal` on desktop, where it is
a side panel. Effort M.

### responsive-a11y-4 (medium, defect) Modal sheets let Tab walk out into the dimmed page behind
- `setter/Sheet.tsx:80-92, 128`: `role="dialog" aria-modal="true"`, focus moves in, Escape closes, but there is no
  Tab wrap and the page behind is only `overflow: hidden` (`setter/sheetStack.ts:14-15`), not inert. Scenario: a
  setter on a laptop tabs through the entry sheet's fields past Save: focus lands on the rail's links under the
  45% scrim, and Enter there navigates away from an unsaved sheet. On close, focus is not returned to the
  control that opened it.
- `spray/SpraySheet.tsx:37-47, 65` and `safety/PersonMenu.tsx:189-200`: the same (heading focused, Escape, no wrap).
- `gym/GymFirstRun.tsx:47-62`: `aria-modal` dialog shown to every new climber over the map; it never takes focus,
  has no Escape and no wrap (no `focus`, `keydown` or `Escape` anywhere in the file), so a keyboard user starts behind it.
- `climbsheet/ZoneCard.tsx:60-69, 97-104`: one button, so Tab leaves at once.
`push/PushAskSheet.tsx:15-27` and `sessions/GoalSheet.tsx:27-43` already have the wrap; it is twelve lines.
Fix: one shared `useModalFocus(ref)` (focus in, wrap Tab, restore on close) used by these five, or `inert` on the
app root while a modal sheet is up. Effort M.

### responsive-a11y-5 (medium, defect) A climb on the map cannot be opened without a pointer
`map/ClimbRows.tsx:92` wraps every climb mark in `aria-hidden="true"`; the marks are plain `div`s
(`:139, :153`) with no `tabIndex`, role or name, and a tap is resolved from the pointer target
(`map/GymMap.tsx:209-211, 784-788`). The keyboard handler on the map (`GymMap.tsx:1378-1385`) only acts on walls:
Enter on a wall glides the camera there, and `map/useCamera.ts:476` turns with the arrow keys. There is no wall
sheet in map-first (`mapfirst/README.md`), and the gym sheet's wall rows glide to the wall too. The gym sheet lists sets and
walls, not climbs. So a keyboard or VoiceOver user can reach a wall, hear "Hummingbird 8, 12 climbs", and then
cannot open any of the 12 or log a send from the map. The only other ways in are rows for climbs they already
have (Projects, lists, sends on You) and the climb sheet's "Other climbs on this wall" list, which needs one
climb open first. `map/MapFirstLayer.tsx:85` is where map-first mounts these marks.
Fix (no visible change): take the wrapper's `aria-hidden` off, give each mark `role="button"`, `tabIndex=0`, an
`aria-label` ("V4, orange, Hummingbird 8, sent") and let Enter / Space call the same `onSelectClimb`; or make
Enter on a wall that is already framed open its first climb. Effort M.

### responsive-a11y-6 (low, defect) A sheet's height comes from the window height at its last render, with no resize listener
`design/sheetKit.tsx:150-154`: `vh = window.innerHeight` is read during render, and `height: full` (`:243`) and
the spring target come from it. Nothing in the kit listens for `resize`. A sheet over the climber map probably
corrects itself: a new map size moves the camera, the map screen's `calm` state changes (`screens/Map.tsx:443-459`)
and the sheet re-renders with it (not confirmed, nothing was run). The sheets with no such path are the portalled
ones: the setter `Sheet` (`setter/Sheet.tsx:145`, which also reads `innerHeight` once for its fit check at `:99`)
and the spray sheet (`spray/SpraySheet.tsx:52, 67`). Scenario: a setter on a laptop has the entry sheet open at
full height in a 1000 px tall window and drags the window to 650 px: the panel is still 930 px tall and anchored
to the bottom, so its title and Close are about 250 px above the top of the window until something re-renders it
(Escape still closes). The same on the web or Android app turned to landscape with a sheet open (Android's
manifest has no `screenOrientation` and `src/native` sets no lock; iOS is portrait only, `Info.plist:67-70`).
Fix: read the height from a small `useSyncExternalStore` on `resize` in `GlassSheet`, so `full`, `target` and the
clamp follow the window everywhere. Effort S.

### responsive-a11y-7 (low, defect) The setter day's colour row is sized for a 390 px phone and is wider than a 360 or 320 px one
`setter/day/DayBoard.tsx:974` sets `colorW = Math.min(44, Math.floor(352 / colors.length))` on a phone, whatever
the screen's width, and `setter/day/lens/LensRow.tsx:78` makes the bar `pad * 2 + n * itemW` = 22 + up to 352 =
366 to 374 px for a gym with 8 or more hold colours. The bar is centred in a full-width row (`DayBoard.tsx:1160`)
and does not scroll (only the grade row gets `scroll`, `:965`). On a 360 px Android phone the bar's rounded ends
and about 7 px of the first and last colour are off both edges; on 320 px, about 27 px a side, so the outer
colours are half cut. At 375 it fits with 1 px to spare.
`DayBoard` is today's setting day (`setter/day/DayScreen.tsx:35`, `setter/BoardScreen.tsx:324`).
Fix: use the screen's width as the grade row does (`Math.floor((innerWidth - 16 - 22) / n)`, capped at 44).
Effort S.

### responsive-a11y-8 (low, defect) Tab leaves an open glass menu when it is a radio list
`design/GlassMenu.tsx:132-137, 195`. With `kind="radio"` every row that is not picked has `tabIndex=-1`, and the
Tab handler only wraps when focus is on the first or last row. Scenario: open Map layers with no layer on
(`map/MapFirstHud.tsx:186`): all rows are -1, focus is put on the first row, Tab is not on the last row so the
browser's default runs and focus leaves the `aria-modal` menu for the page (or the browser's own bar). The same
from the picked gym in the gym switch menu (`gym/GymPicker.tsx:57`) unless it is the last one. Arrow keys and
Escape still work, so it can be recovered.
Fix: on Tab always `preventDefault` and move to the next or previous row (as the arrows do), or close the menu.
Effort S.

### responsive-a11y-9 (low, defect) A glass menu taller than the window cannot be scrolled
`design/GlassMenu.tsx:53-59, 164`. `menuPlace` clamps `top` to 10 px but the menu keeps its full height
(`rows * 44 + gaps + 10`) with `overflow-hidden`. Scenario: the spray problem's More menu for
staff (`spray/ProblemSheet.tsx:262-273`, up to 8 rows in 4 groups = 389 px) on a phone in landscape (390 px tall, 360 on most Android phones) or in a short desktop window:
the last row ("Report") is cut or off the bottom, with no way to scroll to it. Portrait phones are fine (the
longest menu I found is 8 rows).
Fix: cap the height at `vh - 20` and let the inner list scroll (`overflow-y: auto`). Effort S.

### responsive-a11y-10 (low, defect) A kit row's title cannot shrink, so a long unbroken name pushes the check mark out of the row
`design/sheetKit.tsx:321` (`<span className="flex-1 text-[16px]">`, no `min-w-0`, no `truncate`) in a row of fixed
height (`:312`, `h-[50px]`). Names can be 40 characters (`LIST_NAME_MAX`, `SPRAY_LIST_NAME_MAX`). Scenario: a list
named with one 40-letter word, opened in "Add to list" (`lists/AddToList.tsx:115`, `spray/ProblemSheet.tsx:583,
596`): the title's minimum width is the whole word (about 330 px at 16 px, estimated) in a 292 px slot at 390 px,
so the check circle is pushed past the group's `overflow-hidden` edge and you cannot see whether the climb is in
that list. A 40-character name with spaces wraps to two lines (48 px in the 50 px row, tight but in); at 320 px a
name in capitals wraps to three and overlaps the next row. The settings rows (`settings/rows.tsx:31-32`) already
truncate the value side.
Fix: `min-w-0 truncate` on the title span (and on the `sub` variant's title at `:317`). Effort S.

### responsive-a11y-11 (low, defect) Every screen has the same page title
`apps/web/index.html:83` is the only title; nothing in `src` sets `document.title` (grep: no hits). Browser tabs,
history and a screen reader's "which page am I on" all say "VEKT" for the map, a climb, Settings, the setter's
Assignment and a spray wall alike.
Fix: set the title from the route (the sheet headers and `SetterShell`'s `title` prop already hold the words):
"Yellow V3 · VEKT", "Assignment · VEKT setter". Effort S.

### responsive-a11y-12 (low, defect) No left or right safe-area inset anywhere
Grep for `safe-area-inset-(left|right)` over `apps/web/src` outside `lab/`: no hits. The map's controls are `left-4` / `right-4`
(`map/MapFirstHud.tsx:84, 115, 130`), the setter corners `px-4` (`setter/SetterShell.tsx:328, 342`), the Territory
bar `left-5` (`map/TerritoryBar.tsx:29`). The iOS app is portrait only, so this is the web app in Safari and the
Android app (no `android:screenOrientation` in the manifest, no lock in `src/native`) turned to landscape on a phone with a notch or camera hole: the gym pill and
the setter's gym chip sit under it.
Fix: `left-[max(16px,env(safe-area-inset-left))]` (and right) on those few wrappers, or lock Android to portrait
like iOS. Effort S.

### responsive-a11y-13 (low, defect) A few touch targets are under 44 px
- `map/TerritoryBar.tsx:48`: each name under the Territory bar is a button 32 px tall (`h-8`), and they sit side by
  side 14 px apart.
- `setter/admin/WallsAdminScreen.tsx:156, 159`: Move up / Move down are 36 px (`size-9`) and stacked next to each
  other.
- `setter/fields.tsx:109` (`small` icon button, 36 px), `setter/ropes/AnchorBoard.tsx:85-96` (40 px, and the
  "release" text button), `setter/WallScreen.tsx:479` and `setter/board/WallBoard.tsx:250` (36 px pills).
The climber side is otherwise at 44 px or carries an invisible larger hit area (the switches,
`settings/rows.tsx:94`).
Fix: the same `after:absolute after:-inset-*` hit-area the switches use, so nothing looks different. Effort S.

### responsive-a11y-14 (low, design-choice) Clear glass controls have no backing of their own, so their words depend on what the map puts behind them
`styles/tokens.css:72-74` (`--gk-fill` is white at 3%) and `design/glass.css:23-38`. The dock's "Map layers" and
"You" (`map/dockFaces.tsx:16-17`, `--fg` text), the gym pill and the setter tab bar's 11 px `--fg-muted` labels
(`setter/SetterShell.tsx:113, 120`) sit on that fill. At the opening view they are over the dark floor and read
fine (stills). After a pan they can rest over Pearl's light top (#DBD7D2: `--fg` on it is about 1.3:1) or a row
of coloured marks; the blur softens that in Chromium, but the token file's own note at `tokens.css:89` says the
blur does not reach the map's layers in WebKit, which is every iPhone. The owner chose clear glass on
2026-12-15, so this is theirs to weigh: a slightly denser fill for controls that carry words (say 35-45% of
`--bg`, as the old tab bar's 84% did, `tokens.css:868`) would keep the look and hold 4.5:1 anywhere. Effort S.

### responsive-a11y-15 (low, design-choice) Two colour pairs sit just under 4.5:1
- Placeholder text #8E8D95 on the 6% and 8% field fills: 4.26 and about 4.0 (`climbsheet/forms.tsx:24`,
  `spray/GlassReport.tsx:17`, `lists/glass/ListView.tsx:44`, `feed/glass/SessionView.tsx:225, 439`).
- The kit's pink (#FF4FA3, `climbsheet/zoneTint.ts:7`) as the "Project" and "Beta" tile labels at gyms with no
  wall colours (Memorial City, Katy): 4.04 on the tile at 13 px (`climbsheet/ClimbSheet.tsx:461, 466`). Silver
  Street's turquoise and sky are 5.8 to 5.9 there.
Both are a shade away: `--fg-muted` #9A99A1 for placeholders (4.96 on the 6% fill), `--ink-yours-text` #FF6FB5
(4.80 on the tile) for the pink labels. Colour changes, so the owner's call. Effort S.
Checked and fine: the switch's white knob on the pink track is 3.04:1 (`settings/rows.tsx:77`), over the 3:1 the
token file asks of a knob (`tokens.css:141`).

### responsive-a11y-16 (low, design-choice) On a laptop the full-page screens are the phone column parked at the left, and the map's controls leave while a side panel is open
- Stills `climber-in-onboarding-profile-1280.png`, `climber-out-welcome-1280.png`, `climber-out-terms-1280.png`:
  Onboarding is a 420 px column at the left edge with Close at the far right corner 1,150 px away; Welcome's three
  buttons sit in a 520 px block bottom left with "Look at the map first" centred under two side-by-side pills;
  Legal is a left-anchored 640 px column. None is broken; all read as a phone layout on a wide screen.
- `map/MapFirstHud.tsx:77-78`: `show = calm && !sheetUp` also hides the turn buttons and Whole gym on a wide
  screen, where the sheet is a 400 px panel (`design/sheetKit.tsx:242`) and the map beside it is in full view and
  still pans. With a climb open you cannot turn the map by button or get back to the whole gym without closing
  it (the arrow keys still turn it).
Owner's call: centre those columns from `lg`, and keep the right-hand map buttons while a panel is open on `lg`.
Effort M.

## Not settled from code (needs a real phone)

- The keyboard over a sheet. `capacitor.config.ts` sets `Keyboard.resize: 'body'`, the shell is `h-dvh`, and the
  sheet is `position: fixed` with a height from `window.innerHeight`. The sheet's focus-in raise
  (`design/sheetGestures.ts:192`) only fires when the field is below `innerHeight`, which does not know about the
  keyboard. Sheets with fields low down: the climb sheet's comment and take forms, the session comment composer
  (`sessions/Comments.tsx:191`, `sticky bottom-0`), Settings name and height, new list. iOS usually scrolls a
  focused field into view by itself; whether the sticky composer and the sheet foot end up above the keyboard in
  the iOS app has to be looked at on an iPhone.
- The zone card's grade range with rope grades. `climbsheet/ZoneCard.tsx:22, 112-119`: three 75 px columns,
  19 px numbers, `whitespace-nowrap`. Boulder ranges fit ("V0–10"); "5.10a–5.12c" (about 115 px, estimated)
  would run under the set date. The Memorial fixture holds boulders only, so I could not see whether rope climbs
  reach the climber map today. Worth a look when ropes come to the climber side.
- Whether VoiceOver activates the hidden dock buttons of finding 2 (they have `pointer-events: none`).
- All widths marked "estimated".

## Not shipped (listed once)

`apps/web/src/lab`, `/mastery-proto`, `/dna-spike` and `docs/prototypes` are prototypes. `/mastery-proto`,
`/dna-spike` and `/lab/preview/*` are dev-only routes (`router.tsx:349-353`). `/lab/world` and
`/lab/halftone-map` are routed in production too (`router.tsx:351-352`), as lazy chunks, so they do not weigh on
the first load but anyone with the address can open them.

## Dropped

About 8 smaller things, not written up as findings: text sizes are fixed px so the phone's text-size setting does
not scale them (pinch zoom and browser zoom still work); `user-select: none` on touch screens means an email
address or a climb's name cannot be copied (the owner's call of 2026-12-18); the setter floor map's walls are
clickable SVG groups with no role (the Gym tab's list covers them); the setter modal sheet on a laptop is the
same bottom-left 400 px panel as the climber's; the Territory bar's names row and the turn button (already in
STATUS); `GlassMenu` wraps `role="menu"` in a `role="dialog"`; the hidden HUD's `aria-haspopup="dialog"` on a
menu opener; the old shell's own gaps.
