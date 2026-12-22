# Fix brief S1-setter-web-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-setter-1 (high, effort S)
**A look-only gym still opens the climb editor, and its Save goes through to the climber map**

- File: `apps/web/src/setter/ClimbScreen.tsx:27`
- What goes wrong: Bites on live today. ClimbScreen has no runByVekt check. Ways in while Plastic runs the gym: a dot on the 3D wall on a laptop (WallScreen.tsx:561 falls through to open), every card on the old map (GymScreen.tsx:276-279; Memorial on a phone), Reports climb links (ReportsScreen.tsx:303), the offline bar's Open. The server does not refuse it: worker/src/setter/climbs.ts:211 (PUT /climbs/:id), :103 (/climbs/tag), :298 (/climbs/edit-many) and ropes.ts PUT /climbs/:id/route never call requireVektRun, and mirrorStatement writes grade, color, spot and tags onto the live climbs row. A setter at Silver Street changes V4 to V6 and saves: climbers see V6 until the next copy from Plastic. Nothing is written to Plastic. STATUS says the server refuses these writes; for these four routes it does not.
- Suggested fix: Add requireVektRun to those four routes. In ClimbScreen pass readOnly and hide Save when !g.runByVekt. Make WallScreen.tsx:561 and GymScreen.tsx:276-279 follow the rule the wall cards already use (WallScreen.tsx:641).
- Second reader's note: Traced. ClimbScreen.tsx:27-235 never reads g.runByVekt (Save is disabled only for a stripped climb, :139). Server: PUT /climbs/:id (climbs.ts:211), POST /climbs/tag (:103) and /climbs/edit-many (:298) call requireStaff only, never requireVektRun (sets.ts:21); the PUT mirrors grade/color/spot/tags onto the live climbs row (climbs.ts:289, mirror.ts:29), edit-many does too (:358), and tag writes climbs.style_tags_json directly (:163-168). GET /walls/:id (wall.ts:59-66) builds the wall from setter_sets whatever run_by_vekt is, and Silver Street still has its setter sets from 12-11 to 12-19 (STATUS.md:32), so the stale setter climbs are shown and are editable. The Plastic copy later rewrites the row (sync/apply.ts:110), so 'until the next copy' is right. Corrections: (a) PUT /climbs/:id/route (ropes.ts:202) only writes anchor and lead_only on setter_climbs, so it never reaches the climber map, though it also lacks the guard; (b) the 'old map cards' way in (GymScreen WallCards) is not real at Silver Street, where the Map tab is DayScreen and cards only draw when a wall is picked on the non-list map (GymScreen.tsx:371), and a never-adopted gym such as Memorial has no setter_sets, so no cards. Real ways in at sst: the laptop wall dot (WallScreen.tsx:561 falls to open), Reports links (ReportsScreen.tsx:303), the offline bar, a typed URL. STATUS.md:11 says the server refuses these writes; for these routes it does not.

## fe-setter-5 (medium, effort S)
**Back to the wall from a planned climb shows the live set instead**

- File: `apps/web/src/setter/ClimbScreen.tsx:83`
- What goes wrong: Bites once a gym is VEKT-run. Back (:83) and the jump after Save (:106) go to /wall/<wall> with no ?set=, and shownOf (WallScreen.tsx:56) shows the set that is up whenever there is one. A wall has a set up and a planned set; the setter opens the planned set, taps a finished boulder, fixes its tags, saves. The wall page comes back on the live set, same layout, different climbs; the next tap edits a live climb.
- Suggested fix: Carry the set in the back target: when the climb's setId is the wall's pending set, add search { set: setId }.
- Second reader's note: wallTo (ClimbScreen.tsx:82) and the jump after Save (:106) carry no ?set=. shownOf (WallScreen.tsx:56-59) shows the pending set without ?set= only when nothing is current; the server does the same (wall.ts:66). A finished boulder in a planned set opens the full editor (WallScreen.tsx:201-205, quick() is false once status is past NOT_SET), so Back or Save from it lands on the set that is up. The header does say the set date instead of 'Planned for', and the set picker shows Current, but nothing calls out the switch. Only reachable in a VEKT-run gym with both a current and a planned set on one wall.

## hygiene-2 (medium, effort M)
**The live Silver Street setter map with the card belt has no test**

- File: `apps/web/src/setter/GymScreen.tsx:327`
- What goes wrong: On live, a setter opening the Map tab at Silver Street gets DayScreen with the belt (VITE_BELT=1). No e2e spec sets VITE_BELT, `?belt=1` or `vekt.mock.cards`, and setter/day (12 files, 3,084 lines: DayBoard, Belt, BeltInfo, lens/LensRow) has one unit test, line.test.ts. setting-day.spec.ts runs DayBoard with the belt off. A regression in the belt path ships unseen, on the screen setters open first.
- Suggested fix: Add a spec that opens /setter/sst with the belt on (after hygiene-1 the default build has it) and covers: tap zone, tap climb, swipe the belt, open the middle card, and the look-only state while Plastic runs the gym. Add unit tests for the belt's pure parts (card order round an island, clamp and snap).
- Second reader's note: GymScreen.tsx:327 sends sst to DayScreen when VITE_BELT=1; DayBoard.tsx:100 gates the belt on MOCK = BELT && slug==='sst'. grep of apps/web/e2e for belt / mock.cards returns nothing, and no test file imports Belt, BeltInfo, DayBoard, jobs, late, tagRows or lens; the only test in setter/day is line.test.ts. Folder is 2,640 lines plus lens/ (finder's 3,084 is close). Coverage gap on the live setter landing screen, not a defect a user hits today: medium.

## fe-setter-12 (medium, effort M)
**Every Settings page on a phone runs the whole setting-day map behind it**

- File: `apps/web/src/setter/SettingsFrame.tsx:38`
- What goes wrong: Bites on live today at Silver Street. The frame mounts <GymScreen /> inert under the sheet. For sst that is DayBoard: the 3D map, the jobs poll every 3 s (day/jobs.ts:118), a DOM scan every 120 ms (DayBoard.tsx:223-236) and the floor poll, for as long as a head setter edits tags or users. Not measured.
- Suggested fix: Pause the board's polls and the scan while it is inert, or show a still backdrop.
- Second reader's note: SettingsFrame.tsx:36-38 mounts <GymScreen /> under the sheet on a phone. On a /manage path the view search is undefined, so for sst with VITE_BELT GymScreen.tsx:327 returns DayScreen and the full DayBoard: the 3D map, useJobs' 3 s poll (day/jobs.ts:118; refetchIntervalInBackground only stops it when the tab is hidden, not when the element is inert) and the 120 ms querySelectorAll + getBoundingClientRect scan (DayBoard.tsx:223-236). `inert` blocks input, not rendering or timers. The cost is not measured; a performance trace on a phone with Settings open would say how much it matters.

## motion-2 (medium, effort S)
**Closing a setter sheet eats the next tap for about a third of a second**

- File: `apps/web/src/setter/Sheet.tsx:136`
- What goes wrong: A setter taps Close (or the scrim) and at once taps a boulder, tab or button on the page behind. The scrim is a pointer-events-auto motion.button with a 200 ms exit, and AnimatePresence keeps every leaving child until all exits finish (framer-motion AnimatePresence/index.mjs:180-185), so the invisible scrim covers the page until the sheet's 340 ms spring ends; the tap lands on it and does nothing. Same bug class GlassMenu already fixed (rule 1: something closing takes no taps). The scrim also fades on motion's default / a 200 ms tween while the sheet uses the house spring, so they do not move together.
- Suggested fix: Give the scrim pointer-events: none while it is leaving (small child with useIsPresent, as GlassMenu does with `present`). Optionally drive its opacity from the sheet's progress.
- Second reader's note: setter/Sheet.tsx:131-142: the scrim is a motion.button with pointer-events-auto and a 200 ms opacity exit, inside the same AnimatePresence as the GlassSheet. Installed framer-motion 14.14.0 AnimatePresence/index.mjs keeps every exiting child rendered until all exits are complete (the exitingChildren.every(...) check and isEveryExitComplete in onExit). The GlassSheet only calls safeToRemove when its spring rests (about 400 ms with HOUSE_SPRING and the 1/1000 rest threshold). Until then the invisible scrim covers the whole screen and its onClick (shut) is a no-op, so a tap on the page behind is swallowed. GlassSheet itself sets pointer-events none while leaving (sheetKit.tsx:243), but nothing does that for the scrim.

## responsive-a11y-4 (medium, effort M)
**Modal sheets let Tab walk out into the dimmed page behind**

- File: `apps/web/src/setter/Sheet.tsx:128`
- What goes wrong: The setter Sheet is role=dialog aria-modal, takes focus and closes on Escape (lines 80-92), but has no Tab wrap and the page behind is only overflow:hidden (setter/sheetStack.ts:14). A setter on a laptop tabs through the entry sheet past Save: focus lands on the rail's links under the scrim, and Enter there navigates away from an unsaved sheet; on close, focus is not returned to the opener. Same gap in spray/SpraySheet.tsx:37-65 and safety/PersonMenu.tsx:189-200. gym/GymFirstRun.tsx:47-62 (shown to every new climber) never takes focus and has no Escape or wrap. climbsheet/ZoneCard.tsx:97-104 has one button, so Tab leaves at once. push/PushAskSheet.tsx:15-27 and sessions/GoalSheet.tsx:27-43 already do it right.
- Suggested fix: One shared useModalFocus(ref) hook (focus in, wrap Tab, restore on close) used by these five, or inert on the app root while a modal sheet is up.
- Second reader's note: setter/Sheet.tsx:80-92 focuses the panel and handles Escape only; no Tab handler, no focus restore in the cleanup; sheetStack.ts:14 only sets body overflow. SetterShell's only inert (line 370) is for float.focus, not for an open sheet. spray/SpraySheet.tsx:37-47 and safety/PersonMenu.tsx:189-199 are the same shape (focus heading + Escape, no wrap, no restore). gym/GymFirstRun.tsx:46-63 has aria-modal but no focus move, no Escape, no wrap. ZoneCard.tsx:60-69 focuses its one button, no Tab handling. Severity is fair for desktop setter use; on phones it only affects screen-reader/keyboard users.

## fe-setter-6 (low, effort S)
**Back from Calendar and Reports, and Close on Settings, land on the Map tab instead of the Gym tab**

- File: `apps/web/src/setter/CalendarScreen.tsx:232`
- What goes wrong: Bites on live today. Calendar (:232), Reports (ReportsScreen.tsx:443) and Settings close (SettingsFrame.tsx:40) all go to /setter/<gym>, which is the Map. All three are opened from the Gym tab's list (GymScreen.tsx:294-303). Gym tab -> Calendar -> Back puts the setter on the Map tab. On a phone the Settings sheet also draws the Map behind it, not the Gym list it was opened from. data/CardsScreen.tsx:250 does it right.
- Suggested fix: Add search { view: 'list' } to the three targets.
- Second reader's note: Two of the three stand. Calendar (CalendarScreen.tsx:232) and Reports (ReportsScreen.tsx:443) both use back={{ to: `/setter/${slug}`, label: 'Back to the gym' }} with no search, and the Gym tab is that path with view=list (SetterShell.tsx:59), so Back lands on the Map tab; CardsScreen.tsx:250 passes search { view: 'list' } and gets it right. The Settings part is not a defect: SettingsFrame.tsx:1-3 records the owner's 2026-12-20 choice that Settings is a sheet over the gym's map and Close goes to the map, so changing it is the owner's call. Severity lowered: one extra tap, nothing lost.

## fe-setter-18 (low, effort S)
**'Couldn't send' rows cannot be seen on the setting day**

- File: `apps/web/src/setter/SetterShell.tsx:361`
- What goes wrong: OfflineBar is hidden whenever float is set, which is Silver Street's Map tab and today's Assignment. DayBoard only speaks for its own queue, so a Done from a wall page that the server refused on replay is invisible until another tab is opened.
- Suggested fix: On float screens show the failed rows (not the waiting line) in the board's note line, or keep the bar for failed rows.
- Second reader's note: SetterShell.tsx:361 wraps OfflineBar in `hidden={!!float}`, and DayScreen always passes float (DayScreen.tsx:33). DayBoard's own line (:937) speaks only for useJobs' queue. So failed or waiting rows from the wall-page queue (offlineQueue) are not shown on Silver Street's Map tab or today's Assignment until another screen is opened. The Settings sheet path does render OfflineBar (:300).

## fe-setter-24 (low, effort S)
**A deep link is lost at sign-in**

- File: `apps/web/src/setter/SetterShell.tsx:284`
- What goes wrong: A signed-out visit past /setter is sent to /setter, and Google returns to /setter (SignIn.tsx:45). A push notice that opens a wall, tapped with an expired session, ends on the map after sign-in.
- Suggested fix: Keep the asked-for path and pass it to googleSignIn.
- Second reader's note: SetterShell.tsx:284 redirects any signed-out path to /setter with `replace` and no record of the asked-for path, and SignIn.tsx:45 calls googleSignIn('/setter'). So a notice link to a wall opened with an expired session ends on the gym's first screen after sign-in. The dev and code sign-in forms were not checked but the redirect loses the path before they run.

## style-12 (low, effort S)
**Page and surface colors written as hex, some not matching their surface**

- File: `apps/web/src/setter/Sheet.tsx:151`
- What goes wrong: The setter sheet's sticky foot is bg-[#1C1C21] while the sheet is rgb(30 30 35), so the foot is a slightly different color from the sheet it sits in. Also bg-[#121214] (setter/PlanScreen.tsx:373, setter/board/MapBoard.tsx:1152, setter/data/CardsScreen.tsx:166), #26262A (CardsScreen.tsx:175), #1C1C20 five times (setter/day/DayBoard.tsx:947-1050), bg-[#2B2B31] (setter/board/useDrag.tsx:149), bg-[#1c1c1e] (spray/ProblemLayer.tsx:116), bg-[#2a2a2e] and bg-[#1C1C1F] (beta/BetaPlayer.tsx:210,250).
- Suggested fix: bg-bg, bg-tile, or bg-[var(--gk-sheet-fill)] as fits.
- Second reader's note: setter/Sheet.tsx:151 foot is bg-[#1C1C21] = rgb(28,28,33) inside a GlassSheet (Sheet.tsx:145) whose fill is rgb(30 30 35 / 0.985) (tokens.css:97; solid rgb(30 30 35) in glass.css:120). A 2-step difference per channel: real, but not something a person will see. setter/PlanScreen.tsx:373 bg-[#121214]/90 equals --bg, so that one is a token-hygiene point only. Low, bottom of the list.

