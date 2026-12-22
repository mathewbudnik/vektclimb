# Fix brief C1-climber-2

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## api-contract-4 (medium, effort M)
**No request has a timeout and queries never pass their abort signal**

- File: `apps/web/src/log/useLogQueue.tsx:30`
- What goes wrong: Gym wifi accepts the connection then stalls. POST /api/log hangs until the OS gives up (about a minute or more); the queue sends one request at a time (log/queue.ts:162,184), so every later LOG waits behind it and shows 'queued' even after signal returns. Same for tryQueue and the setter day queue. Only the spray photo upload and the beta XHR time out; no queryFn forwards TanStack's signal, so leaving a slow screen leaves its request running.
- Suggested fix: One small fetchWithTimeout (10 to 15 s for JSON calls) used by the write queues first, and pass ({ signal }) through in query functions.
- Second reader's note: A search of apps/web/src (tests and lab excluded) finds AbortController or a signal only in native/shim.ts:64 (pass-through), spray/api.ts:60-73, spray/StaffPhotoPanel.tsx:183 and beta/AddBetaSheet.tsx:95. No queryFn takes { signal }. postLog (log/useLogQueue.tsx:30), tryQueue's fetch (log/tryQueue.ts:63) and setter call() (setter/api.ts:59) have no timeout. The log queue chains flushes one at a time (log/queue.ts:184-188), so one stalled POST holds every later LOG until the OS gives up. How long that is on iOS and Android needs a device.

## responsive-a11y-5 (medium, effort M)
**A climb on the map cannot be opened without a pointer**

- File: `apps/web/src/map/ClimbRows.tsx:92`
- What goes wrong: Every climb mark sits under aria-hidden="true" as a plain div (lines 139, 153) with no tabIndex, role or name; taps are resolved from the pointer target (map/GymMap.tsx:209-211, 784-788). The map's key handler (GymMap.tsx:1378-1385) only acts on walls: Enter glides to the wall. Map-first has no wall sheet, and the gym sheet lists sets and walls, not climbs. A keyboard or VoiceOver user reaches "Hummingbird 8, 12 climbs" and cannot open any of the 12 or log a send from the map. The only other ways in are climbs they already have (Projects, lists, sends) and a climb sheet's "Other climbs on this wall" list, which needs one climb open first.
- Suggested fix: No visible change: drop the wrapper's aria-hidden, give each mark role="button", tabIndex=0 and an aria-label ("V4, orange, Hummingbird 8, sent"), and let Enter/Space call the same onSelectClimb. Or make Enter on an already-framed wall open its first climb.
- Second reader's note: map/ClimbRows.tsx:92 wraps all marks in aria-hidden="true"; marks at 139 and 148-158 are plain divs with no role/tabIndex/label. GymMap.tsx:1378-1385 keydown only resolves wallIdOf and calls onSelectWall. mapfirst/routes.ts has no wall or climb-list sheet; ZoneCard has a single 'show its climbs' button that glides the camera (SheetHost toWall/onWall), which still leaves the marks unreachable. So a non-pointer user cannot open a climb from the map.

## responsive-a11y-1 (medium, effort S)
**A setter's "Setter" pill runs into the Whole gym button once the map is zoomed in**

- File: `apps/web/src/map/MapFirstHud.tsx:84`
- What goes wrong: The top-left group (left-4, flex, no right limit) holds the place pill (lines 86-105, whitespace-nowrap, no max width) and the Setter pill (line 109, about 98 px). In the still climber-in-wall-focus-390.png the pill "Hummingbird 8 12 climbs" is 208 px and the Whole gym button (line 115, right-4) starts at x=330. For a setter at 390 px: 16+208+8+98 = 330, touching it. A two-digit zone, "· Being set", the Territory score line (two names up to 130 px each, line 100) or a 375/360 px phone puts the Setter pill under the Whole gym button, which is later in the DOM and takes the tap. At 320 px the pill runs off the screen. The still is of a non-setter, so the overlap itself is not pictured.
- Suggested fix: Hide the Setter pill while `place` is set (the gym pill is gone then too), or give the group max-w-[calc(100%-92px)] with min-w-0 and truncate on the place name.
- Second reader's note: MapFirstHud.tsx:84 group is left-4 flex with no right bound or max width; the place pill (86-105) is whitespace-nowrap with no truncate on place.name, and SetterSwitch (setter/SideSwitch.tsx:11, h-11 pill) is rendered beside it at line 109 whether or not place is set. The Whole gym button (115, right-4, same top) is later in the DOM so it wins the tap. Nothing limits the group. Even without the Setter pill the Territory score line (two names up to 130 px each, line 100) can pass x=330 at 390 px. Exact pixel widths come from a still and were not measured here, but the missing bound is real.

## responsive-a11y-2 (medium, effort S)
**The map's controls are hidden by opacity only, so the keyboard and screen readers still reach them**

- File: `apps/web/src/map/MapFirstHud.tsx:151`
- What goes wrong: While a sheet is open or the camera moves, the gym pill (line 84), turn buttons (128-134), queue pill (143-147) and dock (151-158) get opacity 0 and pointer-events none, with no inert or aria-hidden. Open Settings from You and press Tab: focus walks through "Gym: Silver Street", "Setter tools", "Map layers" and "You", all invisible, and Enter on "You" navigates away from the sheet. VoiceOver reads the same buttons under the sheet. map/TerritoryBar.tsx:28 already uses inert={!show}.
- Suggested fix: Add inert={!show} to those four wrappers (and inert={barOn} in place of the [&_*]:pointer-events-none at line 160).
- Second reader's note: MapFirstHud.tsx:84,128-134,143-147,151-158 hide with opacity 0 + pointer-events none only; no inert/aria-hidden. screens/Map.tsx:723 makes the map region inert only when the old `wall` selection is set (not on map-first), and the HUD sits outside that region anyway (Map.tsx:969). SheetHost adds no inert. So hidden pills stay in Tab order and the accessibility tree while a sheet is up. TerritoryBar.tsx:28 does use inert, showing the intended pattern.

## api-contract-1 (medium, effort S)
**Recap links do not work in the iOS/Android app**

- File: `apps/web/src/map/WallSheet.tsx:995`
- What goes wrong: A Silver Street climber with a banked set taps 'New set recap' on the wall sheet in the native app. The link is a plain <a href=/api/recap/:setId download>; the shim only wraps fetch, and externalHref steps aside for download links (native/feel.ts:15), so the WebView navigates to capacitor://localhost/api/recap/... which does not exist. The Trophy case link (profile/TrophyCase.tsx:67, target=_blank) opens vektclimb.com in the in-app browser with no token, so the answer is raw {"error":"unauthorized"}. Not verified on a device.
- Suggested fix: On native, fetch the SVG through fetch (which carries the bearer token) and show it from a blob URL or the share sheet; export already special-cases native the same way.
- Second reader's note: Traced by reading. apps/web/src/map/WallSheet.tsx:993-996 is a plain <a href=/api/recap/:id download>; native/feel.ts:15 returns null for any link with a download attribute, so the click handler steps aside and the WebView handles a relative /api URL against capacitor://localhost (the shim in native/shim.ts only wraps fetch and WebSocket). profile/TrophyCase.tsx:66-67 has target=_blank, so feel.ts:26 sends it to the in-app browser at vektclimb.com, which has no bearer token; requirePlayer answers {error:'unauthorized'} (apps/worker/src/auth.ts:260). The recap row shows for any signed-in climber with a banked set (WallSheet.tsx:539), and TrophyCase is used by you/YouView.tsx. The account export already special-cases native (settings/PrivacyPages.tsx:130). The exact on-device symptom (blank page, router 404 or nothing) needs a phone, but no path leads to the card.

## fe-climber-20 (medium, effort S)
**A send deleted in Sessions still reads 'sent' on the map and cannot be logged again until reload**

- File: `apps/web/src/map/hold/useMapLog.ts:130`
- What goes wrong: Flick-log the wrong climb and miss the 6 second Undo. Open You > Sessions > that session > Delete the send. The server lists refresh, but the map's controller only removes an id from localSent on Undo or a failed post, and the map never unmounts in map-first. sentOnMap (screens/Map.tsx:492) still includes the climb: the mark stays ticked, holding it opens no menu (map/GymMap.tsx:778), and the climb sheet's tile reads 'Sent' through sentHere (climbsheet/ClimbSheet.tsx:249). The climb cannot be logged again until the app is reloaded.
- Suggested fix: Drop an id from localSent once its send has synced and ['sent', gym] has refetched, so the server list is the truth; or clear localSent whenever the sent query gets new data.
- Second reader's note: Traced. localSent only loses an id in undo(), on a failed post, or on a gym/player mismatch (useMapLog.ts:128, 144, 235). refreshAfterAscentChange (sessions/ascentApi.ts:37-39) invalidates SENT_KEY but nothing touches the map controller, and the map never unmounts in map-first (router.tsx MapUnderSheets). Map.tsx:492 keeps the id in sentOnMap, GymMap.tsx:778 excludes sent chips from the hold menu, and ClimbSheet.tsx:249/307 treats sentHere as sent, so the Log tile opens 'attempts' and the hold menu is refused (line 311). No log-again path exists in the sheet. Holds until a reload (a gym switch does not clear localSent either).

## fe-climber-12 (low, effort S)
**Switching gym in the gym sheet pushes history, so Back shows the old gym's sheet over the new gym's map**

- File: `apps/web/src/gym/GymPicker.tsx:39`
- What goes wrong: Gym sheet at Silver Street > title > Memorial: setGym(memorial) then a pushing navigate to /gym/memorial. Back: the sheet says Silver Street while the map is Memorial, and its wall rows are no longer tappable because route.slug !== slug.
- Suggested fix: Pass replace: true on that navigate.
- Second reader's note: Traced. GymPicker.tsx:36-40: setGym(next) then navigate to /gym/$slug with no replace. gymFromUrl (gym/GymContext.tsx:18-21) only reads /tv/ and ?gym, so Back to /gym/sst does not move the map back; SheetHost.tsx:133 then withholds onWall because route.slug !== slug, so the wall rows are inert.

## be-perf-16 (low, effort S)
**The map asks for live state twice on open: /state and the socket's first snapshot**

- File: `apps/web/src/live/useGymLive.ts:180`
- What goes wrong: startPolling() fetches /api/gyms/:slug/state, then open() connects the WebSocket whose first message is the same snapshot (gym-room.ts:893-907). Every map open at Silver Street makes two room calls and downloads the layers, territory and crew map twice.
- Suggested fix: Fetch /state only if the socket has not delivered a snapshot within about a second (keep the 30 s fallback poll while the socket is down).
- Second reader's note: Facts are right: useGymLive.ts:180-181 calls startPolling() (immediate fetchState, line 117) then open(), and gym-room.ts:893-907 sends a full snapshot on connect. But it is intentional: the comment at line 180 says first paint must not wait for the socket, and on '/' that first /state is the index.html preload already in flight. The proposed fix (wait about a second for the socket) would delay first paint and waste the preload. Recommend leaving it as is.

## responsive-a11y-12 (low, effort S)
**No left or right safe-area inset anywhere**

- File: `apps/web/src/map/MapFirstHud.tsx:84`
- What goes wrong: Grep for safe-area-inset-(left|right) over shipped src: no hits. The map's controls are left-4/right-4 (lines 84, 115, 130), the setter corners px-4 (setter/SetterShell.tsx:328, 342), the Territory bar left-5 (map/TerritoryBar.tsx:29). iOS is portrait only, so this is the web app in Safari and the Android app (no screenOrientation lock) turned to landscape on a phone with a notch or camera hole: the gym pill and the setter's gym chip sit under it.
- Suggested fix: Use left-[max(16px,env(safe-area-inset-left))] (and right) on those few wrappers, or lock Android to portrait like iOS.
- Second reader's note: grep for safe-area-inset-(left|right) in apps/web/src is empty; index.html:5 sets viewport-fit=cover so the page does draw under side cutouts; AndroidManifest has no screenOrientation lock while iOS Info.plist:67-70 is portrait only. So landscape on Android/web is the only exposure. Note: whether the Android WebView reports non-zero env(safe-area-inset-left) needs a device check, so the CSS fix may not help there; locking Android to portrait is the surer fix.

## responsive-a11y-13 (low, effort S)
**A few touch targets are under 44 px**

- File: `apps/web/src/map/TerritoryBar.tsx:48`
- What goes wrong: Each name under the Territory bar is a 32 px tall button (h-8) with 14 px between neighbours, so a thumb can pick the wrong climber. On the setter side: Move up / Move down are 36 px and adjacent (setter/admin/WallsAdminScreen.tsx:156, 159); the small icon button is 36 px (setter/fields.tsx:109); anchor buttons are 40 px (setter/ropes/AnchorBoard.tsx:85-96); two pills are 36 px (setter/WallScreen.tsx:479, setter/board/WallBoard.tsx:250). The rest of the climber side is at 44 px or carries a larger invisible hit area.
- Suggested fix: Add the same after:absolute after:-inset-* hit area the switches use (settings/rows.tsx:94), so nothing looks different.
- Second reader's note: TerritoryBar.tsx:48 name buttons are h-8 with gap-x-3.5 and no enlarged hit area. WallsAdminScreen.tsx:156,159 are size-9; fields.tsx:109 small variant is size-9; AnchorBoard.tsx:85-96 are min-h-10. WallScreen.tsx:479 and WallBoard.tsx:250 were not opened. All are polish-level.

