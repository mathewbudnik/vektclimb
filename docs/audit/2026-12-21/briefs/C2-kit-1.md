# Fix brief C2-kit-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## motion-1 (medium, effort S)
**A sheet told to close while a finger still holds it stays on screen, dead**

- File: `apps/web/src/design/sheetKit.tsx:190`
- What goes wrong: A climber holds the grabber or is dragging the sheet's list, and the sheet is closed from elsewhere before they let go (Android back gesture, Escape mid-drag on a laptop, a second finger on Close, a route replace from a notification). The exit spring at :167 carries onDone: safeToRemove; the release calls settle() (:180-193, also via sheetGestures.ts:113), whose springTo retargets the same spring with onDone: land/back, so safeToRemove is never called. Released at the height it already had, the effect does not re-run: the sheet springs back up and stays with pointer-events none and data-closing, never removed; the next sheet opens over it. Not reproduced in a browser.
- Suggested fix: In settle(), when live.current.present is false, spring to full with onDone: removed.current instead of to a detent; clear start.current when present turns false. Add a sheetKit.test.tsx case for release-after-close.
- Second reader's note: Traced in apps/web/src/design/sheetKit.tsx and interruptible.ts. The exit effect (:166-168) starts springTo(y, full, onDone: safeToRemove). A release from a grabber drag (:224-231) or a content drag (sheetGestures.ts:113) calls settle (:180-193), and springTo on a running spring replaces run.opts (interruptible.ts:252-253), so the onDone becomes land (or back, which does nothing when not present). safeToRemove is then never called. The effect cannot re-run: its deps are [present, target, full, y, reduced], and an exiting child in AnimatePresence keeps its old props, so even a detent change never reaches it. The window is narrow: the release must come within about 400 ms of the outside close (if the finger holds longer, the exit spring finishes and the sheet is removed normally). Rare, but the result is bad: in the setter Sheet (setter/Sheet.tsx:129-155) AnimatePresence never completes, so slidAway never runs, the invisible pointer-events-auto scrim stays over the page and its click handler is a no-op (shown is already false); the setter is stuck until a reload. Not reproduced in a browser; no guard found.

## responsive-a11y-3 (medium, effort M)
**A climber sheet has no dialog role or name, takes no focus on open and returns none on close**

- File: `apps/web/src/design/sheetKit.tsx:237`
- What goes wrong: GlassSheet renders a bare <section>. Nothing in mapfirst/SheetHost.tsx, the sheets or settings/sheetStack.tsx moves focus. (a) A VoiceOver user taps You: nothing announces a sheet opened and focus stays on the now-invisible pill. (b) Close or Escape removes the sheet with focus inside it; focus falls to <body> and the next Tab starts from the top of the page. (c) A row pushes a page inside the sheet (settings/sheetStack.tsx:95-106): the focused row is removed, focus falls to <body>, the new title is not announced. On a phone the 25 map walls (map/IsoWall.tsx:209-211, role=button) stay reachable behind the sheet.
- Suggested fix: Give the section role="dialog" and aria-labelledby the header title (already marked data-sheet-title); focus the title (tabIndex -1) on mount and on each pushed page; on close, focus what was focused at open. No aria-modal on desktop, where it is a side panel.
- Second reader's note: design/sheetKit.tsx:237-245 renders a plain <section> with no role, label or tabIndex. No .focus() call exists in sheetKit, mapfirst/SheetHost.tsx, or settings/sheetStack.tsx (StackPage 66-110 only scrolls and animates); design/sheetGestures.ts:192 only reacts to focusin, it never moves focus. So open, close and pushed pages do no focus handling. IsoWall.tsx:209-211 walls keep role=button/tabIndex 0 under the sheet.

## responsive-a11y-8 (low, effort S)
**Tab leaves an open glass menu when it is a radio list**

- File: `apps/web/src/design/GlassMenu.tsx:132`
- What goes wrong: With kind="radio" every unpicked row has tabIndex -1 (line 195) and the Tab handler only wraps on the first or last row. Open Map layers with no layer on (map/MapFirstHud.tsx:186): focus is put on the first row, Tab is not on the last row, so the browser default runs and focus leaves the aria-modal menu for the page behind. Same from the picked gym in the gym switch menu (gym/GymPicker.tsx:57) unless it is the last row. Arrow keys and Escape still work.
- Suggested fix: On Tab always preventDefault and move to the next or previous row as the arrows do, or close the menu.
- Second reader's note: GlassMenu.tsx:195 gives radio rows without `on` tabIndex -1; the Tab handler at 132-137 only prevents default on the first row with Shift or the last row without. With no layer picked, focus lands on the first row (114-115), plain Tab is not intercepted, and no other row is tabbable, so focus leaves the portalled aria-modal menu. The scrim is a div and does not catch focus.

## responsive-a11y-9 (low, effort S)
**A glass menu taller than the window cannot be scrolled**

- File: `apps/web/src/design/GlassMenu.tsx:53`
- What goes wrong: menuPlace clamps top to 10 px but the menu keeps its full height (rows*44 + gaps + 10) with overflow-hidden (line 164). The spray problem's More menu for staff (spray/ProblemSheet.tsx:262-273, up to 8 rows in 4 groups = 389 px) on a phone in landscape (390 px tall, 360 on most Android phones) or a short desktop window: the last row ("Report") is cut or off the bottom with no way to scroll. Portrait phones are fine.
- Suggested fix: Cap the height at vh - 20 and let the inner list scroll (overflow-y: auto).
- Second reader's note: GlassMenu.tsx:53-59 computes full height and clamps top to max(10, ...); the container at :164 is overflow-hidden with a fixed height from `place`, and the inner list has no overflow-y. spray/ProblemSheet.tsx:261-274 can produce 8 rows in 4 groups for staff viewing another's problem. Only reachable in a window under ~410 px tall (landscape phone on web/Android, short desktop window); iOS app is portrait only.

## motion-14 (low, effort M)
**Durations and curves outside the three-duration, two-curve token set**

- File: `apps/web/src/design/glass.css:134`
- What goes wrong: tokens.css:25-32 says three durations and two curves app-wide (60 / 200 / 300 ms, --spring, --ease-out). Off it with no owner date: glass.css:33,82,93,134-172,306,312 (160, 220, 110, 200, 50 ms and an unnamed cubic-bezier(.2,.8,.2,1)); tokens.css:337 (240 ms ease-out), :500 (120 ms ease), :534 (420 ms), :892 (0.2 s ease); petal.css:32 (280 ms); day.css:37 (160 ms); GymMap.tsx:333,1396 (150 ms); MapFirstHud.tsx:80,118 (150 / 100 ms); setter.css:66,86,92 (400 / 500 ms, two ad-hoc beziers). The same kind of fade is 150, 160, 200 or 220 ms depending on the file.
- Suggested fix: Map each to --press-ms / --fade-ms / --move-ms and the two curves in one pass; name any that must stay different in DESIGN.md.
- Second reader's note: Spot-checked: design/glass.css:33 (160 ms), :82 (220 ms), :306 (200 ms literal), :312 (50 ms), the 110 ms cubic-bezier(0.2,0.8,0.2,1) and 120 ms ease lines in :139-172; tokens.css:337 (240 ms ease-out), :500 (120 ms ease), :534 (420 ms); map/hold/petal.css:32 (280 ms; the path is map/hold/petal.css, not petal.css at the root); setter/setter.css:66,86,92 (400/500 ms, two ad-hoc beziers). tokens.css:25-32 does state three durations and two curves. glass.css:93 is 60 ms, the press value written as a literal, so not really off-token. No user-facing failure; a tidy-up.

## fe-perf-14 (low, effort M)
**The icon sets are two big lookup tables that load whole**

- File: `apps/web/src/design/remixIcons.tsx:9`
- What goes wrong: REMIX (41 KB of source) and ICONS in design/icons.tsx:7 (31 KB) each hold every icon path as a property of one object, so no icon can be left out of the first load. Every climber downloads every icon the setter app uses. Small but permanent.
- Suggested fix: Only act if the build report from fe-perf-3 shows these among the larger pieces; then move setter-only icons into a table that the setter chunk imports.
- Second reader's note: Measured in apps/web/dist: remixIcons-BMRrRkDD.js is 39 KB and icons-DfWO01KI.js is 27 KB, and both are modulepreloaded from index.html, so every climber gets every icon. About 66 KB minified (perhaps 20 KB compressed) out of a first load of several hundred KB. Real but small; the finder's own advice to act only if it ranks high in the build report is right, and it ranks below react, GymMap, motion, Map, tanstack, src and zod.

## style-1 (low, effort M)
**The kit itself introduces extra greys, copied about 50 times**

- File: `apps/web/src/design/sheetKit.tsx:266`
- What goes wrong: DESIGN says text has two levels (--fg, --fg-muted), no third grey. sheetKit hard-codes #D9D8DE (line 266, every sheet header icon), #C9C8CE (354, a copy of --gk-icon), #E4E3E8 (374) and #8E8D95 (402). Screens copied them: text-[#8E8D95] 26 times (settings/rows.tsx:15,21; climbsheet/ClimbSheet.tsx:483,491; climbsheet/forms.tsx:24; spray/ProblemSheet.tsx:361,578,592; gympage, lists, inbox, legal, feed/glass), #D9D8DE 11, #C9C8CE 5, #A9A8B0 3, plus you/sheetParts.tsx:15 MUTED='#9A99A2' (one digit off --fg-muted). Result: in the Settings sheet the group labels are a different grey from the row values beside them.
- Suggested fix: Replace quiet-text hexes with text-fg-muted and icon hexes with var(--gk-icon), in the kit first, then the copies.
- Second reader's note: Real. design/sheetKit.tsx:266 (#D9D8DE), :354 (#C9C8CE, a copy of --gk-icon at tokens.css:101), :374 (#E4E3E8), :402 (#8E8D95) are hard-coded, and DESIGN.md Core look says text is --fg or --fg-muted, no third grey. Counts outside lab: #8E8D95 26, #D9D8DE 13 (not 11), #C9C8CE 6 (not 5), #A9A8B0 3; you/sheetParts.tsx:15 MUTED is #9A99A2 vs --fg-muted #9A99A1. Settings example holds: GroupLabel/GroupNote (settings/rows.tsx:15,21) are #8E8D95 while SheetRow values (sheetKit.tsx:323) are text-fg-muted. #8E8D95 still measures 5.05:1 on the sheet, so this is consistency only, not legibility: low, not medium.

## motion-4 (low, effort M)
**The main button at a sheet's foot jumps or drifts when the sheet changes height**

- File: `apps/web/src/design/sheetKit.tsx:256`
- What goes wrong: Settings > Name or Body size (settings/AccountPages.tsx:71,143) or the spray Add-a-wall sheet. The foot is lifted by `marginBottom: target`, a layout value that changes in one frame on a detent change and ignores drags. Drag the sheet down from full: Save rides under the screen's edge and only pops back on release. At half, a trackpad scroll or tabbing to a field steps the sheet to full: the margin goes to 0 at once, so Save drops 41% of the screen out of sight and rises back with the sheet over 340 ms.
- Suggested fix: Keep the margin for layout at rest and draw the foot from the sheet's y with usePaint (translateY(target - y)), so it stays at the screen's foot through drags and springs.
- Second reader's note: sheetKit.tsx:256 lifts the foot with marginBottom: target, a layout value tied to the detent state, while the sheet itself moves by transform y. During a drag the margin does not change, so the button rides with the sheet; on half to full the margin drops to 0 in one frame while y is still at the half offset, so the button sits below the screen edge and rises with the 340 ms spring. Real users: settings NamePage/BodyPage (AccountPages.tsx:71,143 via mapfirst/sheets/SettingsSheet.tsx) and spray/AddSprayWallSheet.tsx:70. Lowered to low: both sheets open at full (SettingsSheet.tsx:74, SpraySheet detent="full"), so the jump only shows after the user drags the sheet to half and then moves it again; dragging down from full just carries the button with the sheet, which reads as normal.

## responsive-a11y-6 (low, effort S)
**A sheet's height comes from the window height at its last render, with no resize listener**

- File: `apps/web/src/design/sheetKit.tsx:150`
- What goes wrong: vh = window.innerHeight is read during render and sets the sheet's height (line 243) and spring target. A sheet over the climber map probably corrects itself because a map resize changes the screen's calm state (screens/Map.tsx:443-459; not confirmed). The portalled sheets have no such path: setter/Sheet.tsx:145 (and its one-off fit check at :99) and spray/SpraySheet.tsx:52,67. A setter on a laptop with the entry sheet at full height in a 1000 px window drags it to 650 px: the panel is still 930 px tall, anchored to the bottom, so its title and Close are about 250 px above the window until something re-renders it (Escape still closes). Same on the web or Android app turned to landscape (Android has no screenOrientation lock; iOS is portrait only).
- Suggested fix: Read the height through a small useSyncExternalStore on window resize inside GlassSheet so full, target and the clamp follow the window.
- Second reader's note: sheetKit.tsx:150 reads window.innerHeight during render; height is set from it at :243 and the spring effect at :166-168 depends on target/full derived from it. No resize listener in design/, setter/Sheet.tsx or spray/SpraySheet.tsx (grep for 'resize' is empty; their ResizeObservers watch content elements whose width does not change when only window height changes). So a height change leaves the sheet stale until some other re-render. Whether the climber map re-renders it on resize was not traced. Low is right: desktop window drag or Android rotation only.

## responsive-a11y-10 (low, effort S)
**A kit row's title cannot shrink, so a long unbroken name pushes the check mark out of the row**

- File: `apps/web/src/design/sheetKit.tsx:321`
- What goes wrong: The title span is flex-1 with no min-w-0 or truncate in a 50 px fixed-height row (line 312). List names can be 40 characters. A list named with one 40-letter word, shown in Add to list (lists/AddToList.tsx:115, spray/ProblemSheet.tsx:583, 596): the title's minimum width is the whole word (about 330 px, estimated) in a 292 px slot at 390 px, so the check circle is pushed past the group's overflow-hidden edge and you cannot see whether the climb is in that list. At 320 px a 40-character name in capitals wraps to three lines and overlaps the next row.
- Suggested fix: Add min-w-0 truncate to the title span (and to the sub variant's title at line 317).
- Second reader's note: sheetKit.tsx:321 title span is `flex-1` with no min-w-0/truncate inside an h-[50px] row (:312); a flex item's min-width is its longest unbreakable word, so one long word cannot shrink and pushes the check circle (:325, not shrink-0 but already 22 px) out under SheetRows' overflow-hidden (:274). List names allow 40 characters (lists/ListsScreen.tsx:58 maxLength=40). Multi-word long names wrap and overflow the fixed 50 px height instead. Edge case, low.

