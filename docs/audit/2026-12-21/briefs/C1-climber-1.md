# Fix brief C1-climber-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-climber-4 (medium, effort M)
**A send logged in the climb sheet while offline is forgotten when the sheet closes**

- File: `apps/web/src/climbsheet/ClimbSheet.tsx:275`
- What goes wrong: No signal. Open a climb, tap Log a send; the line reads 'Saved on this phone'. Close the sheet. The sheet had its own useMapLog controller, whose localSent dies with it, and the held record was cleared when the send was queued (map/hold/useMapLog.ts:125). The mark on the map is not ticked; opening the climb again shows 'Log a send'. Tapping it queues a second send for the same climb, which the server files as a repeat.
- Suggested fix: Use one source for 'sent on this phone': add the climb ids of this player's rows in the log queue (logQueue.pending(), filtered by user and gym) to the sent set the map and the climb sheet read. Or have the climb sheet log through the map's controller by passing logSend, undo and bar down through SheetHost.
- Second reader's note: Traced. ClimbSheet.tsx:255 makes its own useMapLog controller. Queued outcome: settle() clears the held record (useMapLog.ts:125) and keeps localSent only in that controller, which is thrown away on close. sentHere flows only map to sheet (Map.tsx:987). log() in useLogQueue.tsx:277-305 writes no optimistic sent cache and does not dedupe by climb, and SENT_KEY is only invalidated after a real flush. So after closing, the map mark is unticked and the tile reads 'Log a send' again; a second tap queues a second send with a new clientId. I did not trace how the worker files the second one (apps/worker/src/routes/log.ts has an is_repeat kind, so 'repeat' is plausible).

## fe-climber-8 (medium, effort S)
**Report and Block on a session inside the climb sheet reopen the session instead of opening the report step**

- File: `apps/web/src/climbsheet/ClimbSheet.tsx:363`
- What goes wrong: Climb sheet > Who sent it > a person > a session > More > Report (or Block, or Report on a comment). SessionHead and SessionBody call onSafety({kind, id, step}) (feed/glass/SessionView.tsx:90 and 476), but the climb sheet ignores the argument and navigates to /session/$id (also at ClimbSheet.tsx:625). The climb sheet is replaced by the session sheet on the same session with no report form; the climber has to find More > Report a second time.
- Suggested fix: Add a 'safety' page to the climb sheet's Sub union and push it with SafetyBody and safetyHead, as you/SheetPages.tsx does.
- Second reader's note: Traced. SessionHead and SessionComments call onSafety with {kind,id,name,step} (SessionView.tsx:90, 476-477). In ClimbSheet.tsx:363 and :625 the handler ignores the argument and navigates to /session/$id; the Sub union (ClimbSheet.tsx:45-56) has no safety page. SheetHost then swaps the climb sheet for the session sheet with no report step open. you/SheetPages.tsx:152-194 shows the working pattern. Reporting still works on the second try, so medium at most (arguably low), but it is the report/block path.

## style-8 (medium, effort S)
**Four different reds; the one on destructive buttons is under 4.5:1**

- File: `apps/web/src/climbsheet/forms.tsx:22`
- What goes wrong: Words in var(--red) #F15060: climbsheet/forms.tsx:22 (Block), spray/glass.tsx:123 (confirm 'yes'), feed/glass/SessionView.tsx:266, lists/glass/ListView.tsx:146. About 4.3:1 on the sheet and lower on a flat glass button (hand-calculated). The tokens already hold the text-safe red (--ink-vermilion-text #FF6B7B) that the setter uses. Other reds: #FF6961 (settings/rows.tsx:159,170, settings/ImportRows.tsx:16, screens/AdminReports.tsx:54), #FFB4AB (screens/Onboarding.tsx:134,217,365), #FF5A4E and #FF5A4F (setter/board/MapBoard.tsx:56, setter/day/DayBoard.tsx:36).
- Suggested fix: Red words use --ink-vermilion-text, red marks use --red; replace the three stray hexes.
- Second reader's note: Conclusion holds, one number is wrong. Computed: --red #F15060 is 4.79:1 on the bare sheet (passes, not 4.3 as claimed), but every cited use is a word on a flat glass control (fill white 0.1 over the sheet, glass.css:106): climbsheet/forms.tsx:22 RED on PAIR buttons, spray/glass.tsx:123, SessionView.tsx:266, ListView.tsx:146, all 13 to 16 px. There it is 3.55:1, under 4.5. Caveat for the fix: --ink-vermilion-text #FF6B7B is only 4.47:1 on that same glass, so it is borderline too. The stray reds exist as listed: #FF6961 4 lines (4.51:1 on the danger fill at rows.tsx:159), #FFB4AB 3, #FF5A4E/#FF5A4F 2.

## style-6 (medium, effort S)
**Small pill buttons on climber sheets are 32 to 36 px, under the 40 px step**

- File: `apps/web/src/feed/glass/SessionView.tsx:232`
- What goes wrong: GlassTile pills at h-8 (32 px): Save the send (:232), Delete the send (:266), feed/glass/parts.tsx:132, lists/glass/ListView.tsx:146 (Delete the list). 34 px: settings/ImportRows.tsx:14. h-9 (36 px): climbsheet/SendLine.tsx:65 (Undo), climbsheet/pages.tsx:117 (Post) and :311, lists/AddToList.tsx:129, screens/AdminReports.tsx:52, setter/admin/WallsAdminScreen.tsx:156,159, setter/WallScreen.tsx:479. Spec is chip 40, button 44; a 32 px Delete next to a 32 px Save is a tight target on a phone.
- Suggested fix: Raise these to h-10 (chip step).
- Second reader's note: All cited sizes are as stated (SessionView.tsx:232,266 h-8; feed/glass/parts.tsx:132 h-8; lists/glass/ListView.tsx:146 h-8; settings/ImportRows.tsx:14 34 px; SendLine.tsx:65, climbsheet/pages.tsx:117,311 and lists/AddToList.tsx:129 h-9; setter/WallScreen.tsx:479 min-h-9; WallsAdminScreen.tsx:156 size-9). I looked for a hit-slop guard and found none: glass.css's ::after layers are light effects inside the control, not negative-inset tap areas. Some sites sit behind the paused feed (SessionView, feed/glass/parts), but Undo on the climb sheet, Post comment and Create list are live for every climber.

## motion-5 (medium, effort S)
**Three glass menus close with no animation and the map's dim snaps off**

- File: `apps/web/src/feed/glass/parts.tsx:250`
- What goes wrong: Open More on a list view or a session view (HeadMore, parts.tsx:250), or the send menu / comment menu in a session (feed/glass/SessionView.tsx:319 and :496), then pick a row or tap outside. These render `{menu && <GlassMenu>}` with no AnimatePresence, so the menu is removed in one frame and useDepthLayer's cleanup drops the map from 0.975 scale and 22% dim to nothing at once. Every other GlassMenu call site is wrapped and shrinks back into its button.
- Suggested fix: Wrap each in <AnimatePresence> with a key, as climbsheet/ClimbSheet.tsx:533-536 does.
- Second reader's note: feed/glass/parts.tsx:250-267 (HeadMore), feed/glass/SessionView.tsx:318-321 and :496-498 render `{menu && <GlassMenu>}` with no AnimatePresence; neither file imports AnimatePresence. GlassMenu's close relies on usePresenceSpring (design/GlassMenu.tsx:99), which only gets an exit when inside AnimatePresence, so the menu is removed in one frame and useDepthLayer's cleanup (design/depth.ts setMove(key, null, 0)) drops the backdrop depth at once. Reachable on the live build: HeadMore in lists/glass/ListView.tsx:103 and SessionView.tsx:109; SessionView is used by climbsheet/ClimbSheet.tsx and you/SheetPages.tsx (not only the paused feed). Other call sites (spray/ProblemSheet.tsx:406-408, SprayComments.tsx:240-259) are wrapped.

## api-contract-8 (low, effort S)
**Climb and session comments can post twice; spray comments carry an id and cannot**

- File: `apps/web/src/climb/useClimbComments.ts:20`
- What goes wrong: The comment post reaches the server, the answer is lost, the climber sees an error and presses Post again: two identical comments. The client sends only {body}; the handlers mint the id (routes/climbComments.ts:91, routes/sessionDetail.ts:221). Same for sessions/Comments.tsx:20.
- Suggested fix: Client-made id in the body with INSERT OR IGNORE, the pattern spray comments use.
- Second reader's note: Client sends only {body} (climb/useClimbComments.ts:24, sessions/Comments.tsx:24); the server mints the id (apps/worker/src/routes/climbComments.ts:91, routes/sessionDetail.ts:221). guardCommentPost (apps/worker/src/comments.ts:11-15) checks suspension and wording only, no duplicate check. singleFlight on the client stops a double tap, not a retry after a lost answer. Climb comments are on the shipped climb sheet (climbsheet/ClimbSheet.tsx:565). I did not check whether session comments are reachable without ?extras=1.

## style-20 (low, effort S)
**Curly and straight apostrophes are mixed in UI copy**

- File: `apps/web/src/climbsheet/ClimbSheet.tsx:437`
- What goes wrong: 'Couldn't load this climb' (straight, ClimbSheet.tsx:437) vs 'Couldn’t delete. Try again.' (curly, climbsheet/pages.tsx:251) in the same sheet. Setter strings use the curly form 246 times; spray uses straight throughout.
- Suggested fix: Pick one (curly) and sweep the string literals.
- Second reader's note: Same sheet mixes them: ClimbSheet.tsx:437 "Couldn't load this climb" (straight) and climbsheet/pages.tsx:251 'Couldn’t delete' (curly); lists/glass/ListView.tsx:144 is straight too. One correction: spray is not 'straight throughout'. It has 18 lines with the curly form, so spray is mixed within itself.

## style-10 (low, effort S)
**Words on the pink fill are three different near-blacks**

- File: `apps/web/src/climbsheet/zoneTint.ts:9`
- What goes wrong: Kit and setter: --on-select #1A0B3D (design/sheet.css:11). Climb sheet and spray: ON_ACCENT '#101113' (zoneTint.ts:9). Day board: '#121214' (setter/day/DayBoard.tsx:941). The same pink button has three ink colors depending on the screen.
- Suggested fix: Use var(--on-select) where the fill is the app pink (keep #101113 only on wall-color fills, if those stay).
- Second reader's note: Verified: --on-select #1A0B3D (tokens.css:60, design/sheet.css:11), ON_ACCENT '#101113' (climbsheet/zoneTint.ts:9, applied on the pink fill at Memorial and on spray via KIT_ACCENT), and '#121214' on the day board's pink button (DayBoard.tsx:941). Three near-blacks on the same pink; the difference is barely visible, so low is right.

## style-19 (low, effort S)
**UK spelling 'Grey' in visible color names**

- File: `apps/web/src/feed/glass/parts.tsx:30`
- What goes wrong: A grey-hold climb is titled 'Grey' (feed/glass/parts.tsx:30, climbsheet/climbFacts.ts:8), and a tag color is named 'Grey' (setter/TagBadge.tsx:103); packages/shared/src/holdName.ts:12 and setterColorNames.ts:28 return 'Grey' too. The rest of the UI copy is American ('Strip by color', 'Accent color').
- Suggested fix: Change the display strings to 'Gray'; check first whether 'Grey' is stored as a key in setter color data before touching the shared names.
- Second reader's note: 'Grey' is a display string at feed/glass/parts.tsx:30, climbsheet/climbFacts.ts:8, setter/TagBadge.tsx:103 and packages/shared/src/holdName.ts:12, while UI copy elsewhere is American ('Accent color (beta)', SettingsSheet.tsx:275). The finder's caution stands: holdName.ts returns the name from a lookup table, so check for stored or compared 'Grey' strings before changing the shared one.

## motion-11 (low, effort S)
**The Projects and Feed sheets' header line folds by animating height**

- File: `apps/web/src/feed/glass/parts.tsx:276`
- What goes wrong: Open Projects (mapfirst/sheets/ProjectsSheet.tsx:75; also FeedSheet.tsx:68, paused) and scroll the list past the tuck point: TuckLine springs `height: auto -> 0` and marginTop, re-laying out the sheet header and the list under the finger on each frame of the scroll. DESIGN.md:78 rules out animating height on sheets.
- Suggested fix: Change the layout in one step and fade the line with opacity, with no height spring.
- Second reader's note: feed/glass/parts.tsx:273-283 springs height auto<->0 and marginTop; mapfirst/sheets/ProjectsSheet.tsx:75 uses it with `tucked` from useSheetScroll (parts.tsx:164-192), which flips once when scrollTop crosses TUCK_PX. So the layout animation runs for one spring (about 300 ms) per crossing, not on every frame of the scroll as the wording suggests, but during that time the header and the scroller under the finger are re-laid out each frame. Small, real, low.

