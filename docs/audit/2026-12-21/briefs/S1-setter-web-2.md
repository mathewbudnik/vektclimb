# Fix brief S1-setter-web-2

15 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-setter-15 (low, effort S)
**Look-only wall cards keep buttons that do nothing**

- File: `apps/web/src/setter/WallScreen.tsx:641`
- What goes wrong: Bites on live today (laptop, or a phone on the Wall or Setters tab of a wall page). In a Plastic-run gym each card's tap area, its ⋮ and its status pill are wired to an empty function (:622, :641-643). A past set in a VEKT-run gym has the same dead status pill. A wall with nothing up says 'Plan a reset to set it' (:659) where a reset cannot be planned.
- Suggested fix: Let ClimbCard leave out ⋮ and draw the status as plain text when its handlers are missing; drop the second sentence at :659 when !g.runByVekt.
- Second reader's note: WallScreen.tsx:622 defines idle = () => undefined and passes it as onOpen, onStatus and onMenu when !g.runByVekt (:641-643); onStatus is also idle for a past set (editable false). ClimbCard draws the ⋮ button and the status button unconditionally (ClimbCard.tsx:108, :121), so they look pressable and do nothing. :659 says 'Plan a reset to set it' with no runByVekt check, while the menu offers no reset there (zoneList.ts:94). Visible on live at Silver Street's wall pages on a laptop or the non-swipe tabs.

## fe-setter-16 (low, effort S)
**The wall keeps re-reading under the open ⋮ menu**

- File: `apps/web/src/setter/WallScreen.tsx:154`
- What goes wrong: `!menuAt !== null` is always true, so the 10 s poll that is meant to stop while something is open keeps running under the zone menu, and the list can move under a tap.
- Suggested fix: Change it to `menuAt === null`.
- Second reader's note: WallScreen.tsx:154: `!menuAt !== null` compares a boolean with null and is always true, so `still` ignores the open ⋮ menu and useSetterWall keeps its 10 s poll (the comment at :152 says it should stop). Every other term in the expression is written correctly. Effect is small: the list can re-sort under an open menu.

## api-contract-12 (low, effort M)
**Some responses are trusted with a cast instead of the shared schema**

- File: `apps/web/src/setter/api.ts:61`
- What goes wrong: A handler renames a field; the typed side compiles and the screen reads undefined. Casts: screens/Stack.tsx:25, live/useGymLive.ts:102, safety/api.ts:45,112,123, push/api.ts:9,28, log/TagStep.tsx:177, health/sync.ts:11, sessions/ascentApi.ts:32, session.ts:113,117, and 15 call<T>() sites in the setter app (ResetScreen.tsx:104, apiRopes.ts:22, TagsScreen.tsx:136,200,248, ColorsScreen.tsx:94). call() also returns null for any 2xx without a JSON body, which a cast hides.
- Suggested fix: Parse where a shared schema already exists; the rest is low priority.
- Second reader's note: setter/api.ts:59-67: call<T>() returns 'json as T', and json is null for any 2xx without a JSON body. Other casts seen while reading: session.ts:113,117 and setter/plastic/apiPlastic.ts:30. I did not open every site in the list. No wrong behavior exists today; this is a hardening note.

## api-contract-2 (low, effort S)
**Setter CSV downloads and setter media use bare /api links that fail in the native app**

- File: `apps/web/src/setter/apiData.ts:99`
- What goes wrong: A head setter opens Reports or Export in the iOS app and taps a CSV link (ReportsScreen.tsx:150,225; data/ExportScreen.tsx:45): <a href=/api/setter/.../export/x.csv download> resolves against capacitor://localhost and nothing downloads. Setter media puts the server's relative signed URL straight into img/video src (media/Thumb.tsx:14, RowThumb.tsx:22, ClimbMedia.tsx:100) instead of going through apiUrl() as beta clips do; latent while SETTER_MEDIA is unbound in production. Not verified on a device.
- Suggested fix: Use apiUrl() for media src; for CSV on native, fetch to a blob or open the page on vektclimb.com as account export does.
- Second reader's note: Real, but narrower than stated. csvHref (setter/apiData.ts:99-103) builds a bare /api path and every use is <a download>, which native/feel.ts:15 leaves to the WebView, so it resolves against capacitor://localhost. On a phone most CSV links are hidden: ReportsScreen.tsx:225 sits behind the phone branch (line 220) and 388 and FeedbackTab.tsx:109 are max-lg:hidden; ReportsScreen.tsx:150, EngagementTab.tsx:52 and ExportScreen.tsx:45,58 have no such guard. I did not trace whether the Export screen is linked at phone width. Media half is true and latent: the server returns a relative signed URL (apps/worker/src/setter/media.ts:79), Thumb.tsx:14,30, RowThumb.tsx:22 and ClimbMedia.tsx:100 use it raw, and the SETTER_MEDIA binding is commented out (apps/worker/wrangler.jsonc:27). Low because it only affects setters using the native app and nothing is lost.

## motion-15 (low, effort S)
**Shake and pop classes are removed by bare timers that are never cleared**

- File: `apps/web/src/setter/board/GradePanel.tsx:141`
- What goes wrong: In the setter's grade panel (also setter/board/StartDay.tsx:107-108 and MapBoard.tsx:529,739,771,1026), make the same mistake twice inside 400 ms: setShake(true) on a state that is already true does not replay the shake, and the first timer then ends the second early. The timers also fire after the panel has closed.
- Suggested fix: Restart the animation with a counter as the element's key (or clear the class in onAnimationEnd), and clear the timer on unmount.
- Second reader's note: setter/board/GradePanel.tsx:137-142, StartDay.tsx:107-108 and the MapBoard timers are bare setTimeouts as described. The effect is smaller than stated: a second press inside 400 ms does not replay the shake (state already true), and the first timer ends the class when the one animation would end anyway, so nothing is cut short; a state set after unmount is a silent no-op in React 19. The only visible result is that a quick second wrong press gets no fresh shake.

## fe-setter-2 (low, effort S)
**Look-only setting day still offers every job action**

- File: `apps/web/src/setter/day/DayBoard.tsx:1010`
- What goes wrong: Bites on live today only if a job was left open at Silver Street from 12-11 to 12-19 (not checked; needs a look at the data). viewOnly gates only add a boulder (:537), Change (:1039), hold-and-drag (:1109) and the old-plans link (:1154). The late bar (:1010), opening a job (:408), taking a section (:428), Publish (:955), Take it back and Put climbs back are not gated, and the server's loadJobs returns open jobs whatever run_by_vekt is. The Map tab would say '1 area open', 'Started Dec 18 and not up yet' and a pink 'Open Comp Wall 13'; every press is refused with 'That didn't go through. Try again.' It also polls jobs every 3 s and old plans every 60 s for nothing.
- Suggested fix: When viewOnly, show jobs read-only (no late bar, no job bar, no links), or do not load jobs at all.
- Second reader's note: The code paths are as described: viewOnly is read only at DayBoard.tsx:537 (bare-wall add), :1039 (Change), :1109 (hold) and :1154 (old plans). openJob (:400), claim (:428, reached from tapClimb :454), the late bar (:1010), publishing (:952-955) and the link rows (:918-924) are not gated, and loadJobs (worker jobs.ts:35-39) returns open jobs without looking at run_by_vekt; every write is refused by jobOf/requireVektRun (jobs.ts:179) and shows the generic line (DayBoard.tsx:141, 'not_run_by_vekt' is not in REFUSED). useJobs polls every 3 s regardless (day/jobs.ts:118). Whether it shows on live depends on an open setter_jobs row at Silver Street, which cannot be settled from code: needs a read of the live D1 (SELECT from setter_jobs WHERE state='open'). The setting day went live 12-19, the same day the gym went back to Plastic, and STATUS.md:38 says the full day was run on staging only, so a leftover row is unlikely. Severity lowered for that.

## fe-setter-17 (low, effort S)
**After 4 pm an unready Publish turns pink**

- File: `apps/web/src/setter/day/DayBoard.tsx:955`
- What goes wrong: Bites once a gym is VEKT-run. The button is pink when `ready || lateHere`. Late and not ready, it looks ready and a press only repeats the reason shown above it.
- Suggested fix: Pass `ready` alone.
- Second reader's note: DayBoard.tsx:955 passes `ready || lateHere` as the pink flag while the press handler only repeats `why` when not ready. lateHere (:936) is true for an open job past 4 pm or from an earlier day (late.ts). This reads like a leftover from before the 12-20 'a set goes up whole' change, when a late publish could still go ahead; worth a one-line check with the owner that pink-when-late is not wanted, but as the code stands a pink button that cannot publish is a mismatch.

## fe-setter-19 (low, effort S)
**Undo stays armed after a refused action**

- File: `apps/web/src/setter/day/DayBoard.tsx:239`
- What goes wrong: Bites once a gym is VEKT-run. act pushes the undo entry before the server answers and refused (:134) never takes it off. 'Strip 5 climbs' is refused because someone stripped part of it; the Undo button still says 'Undo strip 5 climbs', and pressing it sends off for a job that never existed and shows 'That was taken off.'
- Suggested fix: In refused, drop the newest act whose change was the refused one.
- Second reader's note: act pushes the undo entry before the server answers (DayBoard.tsx:239-242) and refused (:134-142) never touches acts; calm() (:399) does not either. For a refused strip the entry's back is change({ do: 'off', job: body.id }) (:582); the job was never created, so jobOf answers 404 job_not_found and the note becomes 'That was taken off.' (REFUSED, :67), replacing 'Undid: strip N climbs'. Harmless but confusing.

## fe-setter-21 (low, effort S)
**'MOCK' names and switches left in the shipped belt**

- File: `apps/web/src/setter/day/DayBoard.tsx:30`
- What goes wrong: MOCK, vekt.mock.cards and ?belt=1 (which writes localStorage for good, in production) at DayBoard.tsx:30-33 and :100; the ['mock-belt'] query key at day/BeltInfo.tsx:12; MOCK headers in day/Belt.tsx:1, BeltInfo.tsx:1, day/day.css:53. GymScreen.tsx:327 and DayBoard.tsx:32-33 read localStorage with no try/catch before the env check, so a browser with storage blocked throws and the Map tab does not draw. GymScreen.tsx:327 also takes today from the phone's clock, not the gym's, and mounts the old map screen and its reads until the gym read lands, then swaps.
- Suggested fix: Rename to belt, drop the localStorage and ?belt switch from the production path (keep VITE_BELT), wrap what is left, and take today from due.today.
- Second reader's note: All as cited: DayBoard.tsx:30-33 (MOCK comment, ?belt=1 writing localStorage 'vekt.mock.cards' at module load in any build, bare localStorage.getItem), :100 (MOCK const), BeltInfo.tsx:12 (['mock-belt', id] query key), GymScreen.tsx:327 (bare localStorage.getItem evaluated before the env check, today from the phone's clock via new Date().toLocaleDateString('en-CA'), and OldGymScreen mounted until gym.data lands). The storage-blocked crash is real in principle (a SecurityError at DayBoard's module load would fail the lazy chunk), but other parts of the app read localStorage too, so this is not the only place it would break; confirming it needs a browser with site storage blocked.

## fe-perf-4 (low, effort M)
**The setting day measures every chip on the map eight times a second, forever**

- File: `apps/web/src/setter/day/DayBoard.tsx:234`
- What goes wrong: setInterval(look, 120) runs for as long as the day board is mounted. Each run does two querySelectorAll calls and a getBoundingClientRect on every spot, climb chip and setter label, whether or not anything moved. A setter who leaves the board open on a phone gets a few thousand layout reads a second with the screen idle: battery drain, heat, and dropped frames when a run lands mid-pan or mid-drag.
- Suggested fix: Call look only when something can have moved: from the map's move and settle callbacks and after a render that changes the chips, at most once per frame, and skip it while document.hidden.
- Second reader's note: DayBoard.tsx:225-236 is as described: setInterval(look, 120) with no dependency, no visibility check and no pause, for as long as the board is mounted. It is live: GymScreen.tsx:327 shows DayScreen at sst when VITE_BELT=1 (the deploy sets it) and BoardScreen.tsx:325 shows it for today. Severity lowered: look() does all its reads first and its attribute writes after, so it never forces layout twice; with nothing moving the layout is clean and each getBoundingClientRect is cheap, and browsers throttle timers in hidden tabs. The honest cost is a timer that never lets the page idle (some battery) and a possible jank frame if a run lands mid-drag. 'A few thousand layout reads a second' holds only with several hundred chips.

## style-11 (low, effort S)
**Pink is hard-coded instead of read from the token**

- File: `apps/web/src/setter/day/DayBoard.tsx:35`
- What goes wrong: PINK = '#FF4FA3' (DayBoard.tsx:35), KIT_ACCENT (climbsheet/zoneTint.ts:7), accent-[#FF4FA3] (setter/data/CardsScreen.tsx:210), and #ff6fb5 for the press color (setter/setter.css:19,21). The accent has changed three times in a month; the next change will miss these.
- Suggested fix: Replace with var(--select) / var(--ink-yours-text).
- Second reader's note: Facts hold: DayBoard.tsx:35 PINK = '#FF4FA3', zoneTint.ts:7 KIT_ACCENT = '#FF4FA3', setter/setter.css:19,21 press color #ff6fb5. Nothing renders wrong today because the hexes equal --select; it is a maintenance risk only (and is the direct cause of style-3's pink leftovers under the beta accent).

## motion-7 (low, effort S)
**The setter day board's status line animates `top`**

- File: `apps/web/src/setter/day/DayBoard.tsx:1146`
- What goes wrong: On the setter's day map, anything that moves the status line (the zoom-out button appearing, a change of view) runs `animate={{ top }}` for 250 ms: a layout property laid out by the page each frame, on the screen that also carries the map and the belt, so it can stutter while the map redraws.
- Suggested fix: Fix `top` and animate `y` (transform) by the same distance; the look is unchanged.
- Second reader's note: setter/day/DayBoard.tsx:1146 does animate `top` over 250 ms on a small absolutely positioned text block. The code is as described, but the harm is overstated: the element is a short status line with no children that depend on its layout, and DESIGN.md's ban on top/height is written for sheets, menus, the zone card and the map behind them. A stutter is speculation until seen on a device. Fine to fix with a transform, but it is polish, not a medium.

## responsive-a11y-7 (low, effort S)
**The setter day's colour row is sized for a 390 px phone and is wider than a 360 or 320 px one**

- File: `apps/web/src/setter/day/DayBoard.tsx:974`
- What goes wrong: On a phone colorW = min(44, floor(352 / colors.length)) whatever the screen width, and setter/day/lens/LensRow.tsx:78 makes the bar 22 + n*colorW = 366 to 374 px for a gym with 8 or more hold colours. The bar is centred (DayBoard.tsx:1160) and does not scroll (only the grade row does, line 965). On a 360 px Android phone the bar's ends and about 7 px of the first and last colour are off both edges; at 320 px about 27 px a side, so the outer colours are half cut. At 375 it fits with 1 px to spare.
- Suggested fix: Size from the screen as the grade row does: floor((innerWidth - 16 - 22) / n), capped at 44.
- Second reader's note: DayBoard.tsx:974 uses the constant 352 regardless of screen width; LensRow.tsx:78 W = pad*2 + n*itemW with pad=11 (DayBoard:977), so 8 colors -> 374 px, 9 -> 373. The color row is not wrapped in the scroller (only grades at 968-972) and the bar is centered at :1160. On a 360 px phone that is ~7 px cut each side. Only bites when the gym has 8 or more hold colors; the color count for Silver Street was not checked here.

## hygiene-18 (low, effort S)
**Live setter code is named MOCK and has two back-door switches**

- File: `apps/web/src/setter/day/DayBoard.tsx:100`
- What goes wrong: The belt is live at Silver Street, but its files open with 'MOCK' (Belt.tsx:1, BeltInfo.tsx:1) and DayBoard gates it on a variable called MOCK (lines 30, 100, 458, 468, 750, 757, 928). It also turns on from localStorage `vekt.mock.cards` or any URL whose query contains the text `belt=1` (GymScreen.tsx:327 uses `location.search.includes`), so `?nobelt=10` would match. The next person reading it will treat live code as throwaway.
- Suggested fix: Rename the flag (for example BELT_ON), drop the MOCK headers, and remove the localStorage and substring switches once the flag is settled (or parse the param properly).
- Second reader's note: Belt.tsx:1 and BeltInfo.tsx:1 open with 'MOCK'; DayBoard.tsx:30-33,100 name the live gate MOCK and turn it on from localStorage vekt.mock.cards. GymScreen.tsx:327 uses location.search.includes('belt=1'), which matches ?nobelt=10. Worse than reported: DayBoard.tsx:32 stores the flag when the `belt` param has any value, so ?belt=0 also turns it on for good. No user harm on live since VITE_BELT=1 already has it on; the back doors only matter on staging/dev.

## api-contract-15 (low, effort S)
**Three day-board refusals have no words and fall to 'Try again'**

- File: `apps/web/src/setter/day/DayBoard.tsx:55`
- What goes wrong: Two setters on one wall: one clears a boulder's grade while the other presses Publish. The server answers 409 not_finished (setter/jobs.ts:569); REFUSED has no entry, so the publisher reads 'That didn't go through. Try again.' and trying again is refused again. Same for busy (jobs.ts:232,270,375) and not_run_by_vekt.
- Suggested fix: Add the three lines to REFUSED.
- Second reader's note: Partly. not_finished: the server answers 409 (apps/worker/src/setter/jobs.ts:569), REFUSED (setter/day/DayBoard.tsx:55-71) has no entry, and DayBoard.tsx:141 falls to 'Try again'; the Publish button is guarded on the client (DayBoard.tsx:955), so it takes two setters racing, and trying again keeps failing. That part is real. busy (jobs.ts:232,270,375) also has no entry, but 'Try again' is the right advice for it, so that part is not a defect. not_run_by_vekt is not in jobs.ts at all (it is in sets.ts:23, plasticSend.ts:205, autoReports.ts:229); I did not find a day-board call that reaches it, so treat that part as unproven.

