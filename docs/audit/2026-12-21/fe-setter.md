# Setter flows audit (fe-setter), 2026-12-21

Read-only audit of `apps/web/src/setter` on current main (worktree `audit-1221`). Nothing was run and nothing was
opened in a browser, so every visual claim below is from reading the code and is marked "not verified visually" where
that matters. Server files were opened only to settle whether a front-end control is really refused.

## 0. What is true on live today

- STATUS.md (lines 10-11, 32): Silver Street (`sst`) follows Plastic again since 2026-12-19 (`run_by_vekt = 0`), so its
  setter side is look-only on live. STATUS does not say what Memorial is; it says the Plastic copy runs "at both gyms",
  so Memorial is almost certainly look-only too. Katy has no climber map.
- The live build sets `VITE_BELT=1`. For `sst` only, the Map tab is the setting-day map with the card belt
  (`day/DayScreen` + `day/DayBoard` + `day/Belt`). Memorial and Katy keep the old Map tab (`OldGymScreen` in
  `GymScreen.tsx`).
- So today a setter on live sees: the belt map (sst) or the old map (others), the Gym list, read-only wall pages, the
  Setters page, past-day Assignment, Calendar, Reports, Print tags and Settings. The setting day's write paths
  (strip, take a section, publish), Plan a day, Reset wall and the map board only open once a gym is run by VEKT
  (staging today, the trial day later). Each finding says which case it bites in.

## 1. Flow map

Entry: `routes.tsx` (all under `/setter`, each screen its own lazy chunk; ten screens are preloaded 800 ms after the
first one draws). Frame: `SetterShell.tsx`.

### Frame (every screen)
- Phone: gym chip top left (`AccountMenu`: Climber side -> `/`, Switch gym -> `/setter` when more than one, Sign out),
  screen action top right, four-tab glass bar at the foot: Gym (`/setter/$gym?view=list`), Map (`/setter/$gym`),
  Setters (`/setter/$gym/setters`), Assignment (`/setter/$gym/assignment`). The Gym tab carries the unread dot.
- Laptop (`lg` up): left rail with Climber side, the four sections, email, Switch gym, Sign out.
- `OfflineBar` under the header: saves kept on the phone, and "Couldn't send" rows with Open / Dismiss. Hidden on the
  setting day (`float`).
- Signed out anywhere past `/setter`: redirected to `/setter` (the address asked for is not kept).

### Sign-in and gym pick: `/setter` (`SignIn.tsx`)
- Live: "Continue with Google" (`googleSignIn('/setter')`). Emailed code form when the server has it on; test accounts
  on test servers.
- Signed in: one gym -> straight to it; several -> list of gyms; none -> "isn't on a gym's setting team yet".
- Calls: `GET /api/setter/me`, auth providers.

### Map tab: `/setter/$gym` (`GymScreen.tsx`)
- **sst with VITE_BELT (live): `DayScreen` -> `DayBoard`** (title "Today"). Whole gym: tap a wall -> that zone opens
  (camera turns), tab bar and gym chip slide away, Back arrow top left. Tap a climb -> belt of grade cards at the foot;
  swipe the belt; tap the middle card -> `BeltInfo` (set date, days up, sends, climbers' grade; "Change" only when the
  gym is run by VEKT). Tap bare wall closes the belt, then (VEKT-run only) offers "New boulder here".
  - VEKT-run only: Change -> grade/color slider (`LensRow`); tap first and last climb -> "Strip N climbs"; a stripped
    stretch becomes a job with sections ("Open"/"You"), setters count and +/- boulders, grade then color per boulder,
    "Publish N boulders" (grey with the reason until every boulder has both), "Take it back", "Put climbs back",
    "Give up this section", "Free it up" (head setter), hold-and-drag swap, Undo (last 10 acts, in memory only),
    "N old plans to reset", late bar after 4 pm ("Open <wall>").
  - Calls: `GET gyms/:slug/floor` (30 s), `GET gyms/:slug` , climber `GET /api/gyms/:slug`, `GET gyms/:slug/jobs`
    (every 3 s), `GET gyms/:slug/day/:date` (once), `GET gyms/:slug/plans/reset` (60 s); writes
    `POST gyms/:slug/jobs`, `POST jobs/:id/{edit,off,open,publish}`, `POST gyms/:slug/climbs/:id/set`,
    `POST gyms/:slug/swap`, `POST gyms/:slug/plans/reset`. Unsent changes are kept in
    `localStorage['vekt:setting-day:<slug>']` for 12 h, tied to the setter's id.
- **Other gyms (and sst without the belt): `OldGymScreen`.** Plastic-style map: first tap on a wall picks it (chip
  under the gym chip, its climbs as cards under the map with Sort / Asc / Hide completed), second tap opens the wall
  page. Filter (top right) -> `MapFilterSheet`; from there (VEKT-run only) Strip by color / by tag -> `MapStripSheet`
  -> browser confirm -> `POST climbs/strip`. A card tap, its status button and its menu all open the climb page.
  Plastic-run: an admin sees the "Run this gym in VEKT" card (`Adopt`); a setter sees a one-line note.

### Gym tab: `/setter/$gym?view=list` (`OldGymScreen`, list branch)
- Notices (`live/NoticesSheet.tsx`: newest first, Mark all read, a notice opens its link; push settings sheet).
- `GymLinks`: Open tasks (when any) -> `/tasks`; Calendar -> `/calendar`; Reports -> `/reports`; Print tags ->
  `/cards`; Settings -> `/manage`.
- Today card (when the day has a plan) -> `/day/$date`; Fix list link -> `/fix/$date`.
- `GymOverview`: stats and one card per wall (-> wall page; a pending date chip -> `/day/$date`); an admin's card opens
  the rotation / stretch-size sheet (`PUT walls/:id/settings`).

### Wall (zone) page: `/setter/$gym/wall/$wall?set=` (`WallScreen.tsx` `ZonePage`)
- Reached from the old map, the Gym overview cards, the map board's menu, Assignment (embedded), Back from a climb.
  Back always goes to the Map tab.
- Phone, Map tab of the page: the wall in 3D with `WallSwipe` (swipe along the climbs, "Mark complete", status sheet);
  header + (add one climb) and ⋮; "Publish" at the foot for a planned set. ⋮ holds Select climbs, Tag climbs, the
  spread / setters / tags / photo tabs, Refresh, Print climb cards, Strip by color / tag, Reset wall, Fill-in, Planned
  set, Edit set, Delete (admin), split behind "More" when long.
- Laptop: progress bar, set date, select / tag / refresh icons, +, ⋮, six tabs (Map, Wall, Gym, Setters, Tags, Photo),
  notes box, Filter / Sort / Hide completed bar, climb cards (open, ⋮ -> open / strip / delete, status button, setter
  avatar), select bar (Tag, Strip, Delete, Edit picked), tag mode bar.
- Sheets: `EntrySheet` (a not-set slot of a planned set: spot, tags, camera, Done), `StatusSheet`, `SetEditSheet`,
  `FilterSheet`, `StripSheet`, `TagSheet`, `DeleteSheet`, `AddClimbDialog`, `BulkEditSheet`.
- Plastic-run: "Read only" note; +, select, tag, strip, reset, fill-in, edit set and notes are hidden; ⋮ keeps the
  tabs, Refresh and Print. Cards still show ⋮ and the status button (they do nothing), and the 3D wall's dots still
  open the climb page (finding 1).
- Calls: `GET walls/:id` (10 s poll), `GET sets/:id/media`, `PUT climbs/:id` (status, Done; queued offline),
  `POST climbs/tag` (queued offline), `POST climbs/strip`, `DELETE climbs/:id`, `POST sets/:id/publish`,
  `PUT sets/:id`, `POST climbs/edit-many`.

### Climb page: `/setter/$gym/climb/$climb?row=` (`ClimbScreen.tsx`)
- Every field of one climb (`climb/ClimbRows`), media, feedback, rope fields, "Save climb" at the foot. Conflict
  cards ("Someone else changed this climb": Load theirs / Keep editing; "their version with your changes on top").
- Back and Save both go to `/wall/<wallId>` with no `?set=`.
- No look-only check (finding 1). Calls `GET climbs/:id` (10 s), `GET climbs/:id/walls`, `PUT climbs/:id`.

### Setters tab: `/setter/$gym/setters` (`setters/SettersScreen.tsx`)
- One card per setter; Boulders / Routes switch; admins get a link to `/users` (the team form).

### Assignment tab: `/setter/$gym/assignment?date=&zone=` (`AssignmentScreen.tsx`)
- VEKT-run, today or later -> `MapDay` (`BoardScreen.tsx`): today at a boulder gym is `DayScreen` again (the same
  screen as sst's Map tab, plus a calendar button for other days); a later day with a plan is the map board
  (`board/MapBoard.tsx`); a day with no plan is `NothingPlanned` / Start the day (`board/StartDay.tsx`).
- Plastic-run, or a past day -> the day chip ("Wall ▾ / date": another day, the day's walls, Plan a day when
  VEKT-run) over an embedded wall page for that day's set. `DateSheet`: upcoming, Today, past days five at a time,
  Plan a day.
- Plan a day -> `/setter/$gym/plan?date=` (`PlanScreen.tsx`, VEKT-run only): walls as tabs, color × grade grid,
  Save -> `PUT gyms/:slug/day/:date` -> `/day/$date`.

### Day boards: `/setter/$gym/day/$date?list=&board=` (`BoardScreen.tsx`), VEKT-run only
Three boards live side by side:
1. **Setting day** (`day/DayBoard`, jobs): today, boulder gyms. Also sst's Map tab.
2. **Map board** (`board/MapBoard`, planned sets with stretches and claims): later days with a plan, rope-only gyms,
   and today only with a hand-typed `?board=1`.
3. **List board** (`Board` in `BoardScreen.tsx`, `board/WallBoard`, `Hands`, `PoolSheet`): only with a hand-typed
   `?list=1`. It is the only screen with Publish day (`publishing/PublishDayButton` -> `PublishDaySheet`) and Send to
   Plastic (`plastic/PlasticSendLink`).
- Reached from: the Gym tab's Today card, a wall card's pending chip, Calendar, the wall page's "Planned for" chip,
  Plan a day's Save, the fix list. Plastic-run: "This gym's climbs still come from Plastic."

### Other screens
- `/wall/$wall/reset?mode=fill` (`ResetScreen.tsx`, VEKT-run only): count grid, "Set now" or keep pending.
- `/fix/$date` (`publishing/FixListScreen.tsx`): climbs not ready / not published; rows open the entry sheet, the plan
  or the climb page. Back -> `/day/$date`.
- `/plastic/$date` (`plastic/PlasticSendScreen.tsx`, owner only): send a day's walls to Plastic, one wall per press.
  Off while Plastic runs the gym. Back -> `/day/$date`.
- `/calendar?month=` (`CalendarScreen.tsx`), `/reports?tab=&from=&to=` (`ReportsScreen.tsx`), `/cards?wall=`
  (`data/CardsScreen.tsx`, weekly tag printing through the browser's print).
- Settings (`SettingsFrame.tsx`; on a phone one sheet over the map, on a laptop full pages): `/manage`
  (`ManageScreen.tsx`) -> Walls (`admin/WallsAdminScreen`, -> `/walls/new`, `/walls/$wall/line`), Colors, Tags,
  Targets, Gym settings, What climbers see, Gym info menu, Contacts, Users, Tasks, Sets by day (the Assignment tab),
  Export, Automated reports. Admin-only rows are left out for setters.

### Offline queue (`live/offlineQueue.ts`)
- Queued: Done in the entry sheet, a status change on a wall row, a tag-mode tap. Kept in IndexedDB `vekt-setter`,
  replayed oldest first on `online` and every 15 s. A 409 / 403 on replay becomes a "Couldn't send" row; a 5xx, 429 or
  401 keeps waiting.
- The setting day has its own queue (`day/jobs.ts`, localStorage).

## 2. Findings

Severity and kind as the brief defines them. "Live today" = bites on vektclimb.com now; "VEKT-run" = bites on staging
now and on live once a gym is switched to VEKT.

### fe-setter-1 (high, defect) A look-only gym still opens the climb editor, and its Save goes through
- `ClimbScreen.tsx:27-219` has no `runByVekt` check. Ways in while Plastic runs the gym: a dot on the 3D wall
  (`WallScreen.tsx:561`, falls through to `open`; laptop only, since a phone swipes there instead), every card on the old map
  (`GymScreen.tsx:276-279`: tap, status and menu all open it; Memorial on a phone), Reports' climb links (`ReportsScreen.tsx:303`), the offline
  bar's Open.
- The server does not refuse it: `apps/worker/src/setter/climbs.ts:211` (`PUT /climbs/:id`), `:103` (`/climbs/tag`),
  `:298` (`/climbs/edit-many`) and `ropes.ts` `PUT /climbs/:id/route` never call `requireVektRun`, and
  `mirrorStatement` then writes grade, color, spot and tags onto the live `climbs` row with `grade_source='setter'`.
- Scenario (live today): a setter at Silver Street on a laptop opens a wall, clicks a dot, changes V4 to V6, presses
  Save climb. The climber map shows V6 until the next copy from Plastic puts V4 back. STATUS says "the server refuses
  those writes too"; for these four routes it does not. Nothing is written to Plastic.
- Fix: add `requireVektRun` to those four routes; in `ClimbScreen` pass `readOnly` when `!g.runByVekt` and hide Save;
  make `WallScreen.tsx:561` and `GymScreen.tsx:276-279` follow the same rule the cards already use (`:641`).

### fe-setter-2 (medium, defect) Look-only setting day still offers every job action
- `DayBoard.tsx` gates only four things on `viewOnly`: add a boulder (`:537`), Change in the opened card (`:1039`),
  hold-and-drag (`:1109`) and the old-plans link (`:1154`). The late bar (`:1010`), opening a job (`go`, `:408`),
  taking a section (`:428`), Publish (`:955`), Take it back, Put climbs back and Give up are not gated.
  `loadJobs` (`worker/setter/jobs.ts:37`) returns open jobs whatever `run_by_vekt` is.
- Scenario (live today, if any job was left open at Silver Street between 12-11 and 12-19): the Map tab says "1 area
  open, 3 of 8 set", "Started Dec 18 and not up yet" and a pink "Open Comp Wall 13"; inside, "Publish 8 boulders" and
  the section brackets. Each press is refused (`not_run_by_vekt`) and shows "That didn't go through. Try again."
- Also: with `viewOnly` it still polls jobs every 3 s and old plans every 60 s for nothing.
- Fix: when `viewOnly`, treat `jobs` as read-only (no late bar, no job bar, no links), or do not load jobs at all.

### fe-setter-3 (medium, design-choice) A day planned ahead cannot be opened on its own day
- `BoardScreen.tsx:325`: today at a boulder gym is always the setting day (`DayScreen`) unless `plans` is true, and
  `plans` is only `?board=1` (`:363`), which no screen links to. `DayScreen.tsx:31` works out that today has planned
  sets, and `DayBoard` uses that only to hide the old-plans link (`:1154`). The comment at `BoardScreen.tsx:324` says
  the plan "is a link from there"; there is no such link.
- Scenario (VEKT-run): the head setter plans Friday on Thursday with Plan a day; Thursday it shows on the map board.
  On Friday the Assignment tab opens the setting day, which shows none of the planned boulders, stretches or claims.
  `PlanScreen.tsx:128` has the same problem the moment a plan for today is saved: Save lands on a board that does not
  show it. The plan is only reachable wall by wall (Gym tab -> wall card -> Planned set).
- The owner has to choose: drop Plan a day and the map board, or give today's plan a way in.

### fe-setter-4 (medium, design-choice) Send to Plastic and Publish day have no way in
- `PlasticSendLink` and `PublishDayButton` are only on the list board (`BoardScreen.tsx:202-203`), and that board only
  shows with `?list=1` (`routes.tsx:101`, "reachable for now"); nothing links to it.
- Scenario (VEKT-run): on the trial day the owner looks for Send to Plastic (STATUS row 1.31, "an owner-only page on the
  setter day"). It is not on the setting day, the map board, the Gym tab or Settings; only a typed address
  (`/setter/sst/plastic/2026-12-22`) opens it. The page also reads planned sets and claims, not the setting day's jobs,
  so whether it lists anything after a day run on the new board needs a check with the back-end reader.
- Fix needs a place for the link, so it is the owner's call.

### fe-setter-5 (medium, defect) Back to the wall from a planned climb shows the live set instead
- `ClimbScreen.tsx:83` (Back) and `:106` (after Save) go to `/setter/<gym>/wall/<wall>` with no `?set=`. `shownOf`
  (`WallScreen.tsx:56-60`) then shows the set that is up whenever there is one.
- Scenario (VEKT-run): Hummingbird 7 has a set up and a planned set. The setter opens the planned set from ⋮, taps a
  finished boulder, fixes its tags, saves. The wall page comes back on the set that is up, same layout, different
  climbs; the next tap edits a live climb.
- Fix: carry the set in the back target (the climb knows `setId`; the wall read knows which one is pending).

### fe-setter-6 (medium, defect) Back from Calendar and Reports, and Close on Settings, land on the Map tab
- `CalendarScreen.tsx:232` and `ReportsScreen.tsx:443` go back to `/setter/<gym>` (the Map); `SettingsFrame.tsx:40`
  closes to the same place and draws the Map behind the sheet. All three are opened from the Gym tab's list
  (`GymScreen.tsx:294-303`). `data/CardsScreen.tsx:250` does it right (`search: { view: 'list' }`).
- Scenario (live today): Gym tab -> Calendar -> Back: the setter is on the Map tab, and has to tap Gym again.
- Fix: add `search: { view: 'list' }` to the three targets (and show the Gym list behind the Settings sheet).

### fe-setter-7 (medium, defect) Offline saves have no owner
- `QueuedSave` (`live/offlineQueue.ts:11-27`) has no user, and sign-out (`SetterShell.tsx:74-82`) does not clear it.
  A 401 keeps a save waiting (`:101`), so it outlives the session. The setting day's queue does check who made it
  (`day/jobs.ts:102`).
- Scenario (VEKT-run): on a shared gym phone, setter A marks three climbs Done with no signal and signs out. Setter B
  signs in; the three saves are sent in B's session. A head setter's session lands them (the holder gets "B changed
  your climb"); a setter's session gets "Couldn't send ... on green V3" for climbs B never touched.
- Fix: store the setter's email with each save and replay only that setter's; or clear on sign-out after asking.

### fe-setter-8 (medium, defect) Two queued saves on one climb can report a false "Someone changed it"
- `replay` keeps the version an earlier save left only in memory (`offlineQueue.ts:111, 119`). If the connection drops
  between the two (`:123` breaks out), or the tab closes, the second save still holds the old version in the store.
- Scenario: offline, a setter presses Done on a climb and then changes its status. Signal comes back for a moment:
  the first is sent, the second is not. On the next replay the second is refused 409, the "did it already land" check
  (`:128-137`) does not match, and the bar says "Couldn't send: Status: Complete on green V3. Someone changed it."
  Nobody did.
- Fix: after each sent save, write the new version into the later waiting saves for that climb in the store.

### fe-setter-9 (medium, defect) The setting day throws a change away when the sign-in has run out
- `day/jobs.ts:151`: only no-connection and 5xx are retried. A 401 or 429 falls to `:159`, which drops the change (and,
  for a new strip, everything built on it) and shows "That didn't go through. Try again." `offlineQueue.ts:101` treats
  the same answers as "keep waiting".
- Scenario (VEKT-run): a setter's session expires mid-morning. They strip eight climbs and set three grades; each tap
  flashes and undoes itself with the same line. Nothing sends them to sign in (`me` is not re-read).
- Fix: on 401 keep the queue, re-read `KEYS.me` (the shell then shows sign-in), and send after sign-in; on 429 wait
  and retry.

### fe-setter-10 (medium, design-choice) Three different Publish rules
- Setting day: "a set goes up whole", Publish is grey with the reason until every boulder has a grade and a color
  (`DayBoard.tsx:952-962`).
- Wall page: "Publish all N" works while climbs are unfinished (`WallScreen.tsx:354, 462, 511`, after a browser
  confirm that does not mention them), and "Publish the N finished" (`:515`, ⋮ on a phone) removes the unfinished ones.
- Map board: the pink pill publishes an unfinished wall after a confirm (`board/MapBoard.tsx:1013-1017`).
- Scenario (VEKT-run): the same half-set wall can or cannot go up depending on which screen the setter is on.

### fe-setter-11 (medium, design-choice) "Run this gym in VEKT" is one confirm, with no way back in the app
- `GymScreen.tsx:78-104, 427`: every admin sees the card at the top of the Gym tab (and of the old Map) of a
  Plastic-run gym. One browser confirm calls `POST gyms/:slug/adopt`, which stops the copy from Plastic. There is no
  screen that switches a gym back (the owner did it by hand on 12-19).
- Scenario (live today): the owner or a head setter at Silver Street opens the Gym tab and presses it while showing
  the app. The crew keeps setting in Plastic and VEKT stops following.
- On the old Map (Memorial) the card or note is the first thing in a `bare` screen, so it sits under the floating gym
  chip and Filter button (`SetterShell.tsx:328`); not verified visually.
- Owner's call: move it into Settings behind a typed confirmation, or remove it until the switch is planned.

### fe-setter-12 (medium, defect) Every Settings page on a phone runs the whole setting-day map behind it
- `SettingsFrame.tsx:37-39` mounts `<GymScreen />` under the sheet, `inert`. For sst that is `DayBoard`: the 3D map,
  the jobs poll every 3 s (`day/jobs.ts:118`), a DOM scan every 120 ms (`DayBoard.tsx:223-236`), the floor poll.
- Scenario (live today): a head setter edits tags or users on a phone for ten minutes; the phone keeps drawing and
  polling a map nobody can touch. Not measured.
- Fix: show a still backdrop, or pause the board's polls and the scan while it is `inert`.

### fe-setter-13 (medium, design-choice) With the belt on, changing, stripping and adding are hidden
- `DayBoard.tsx:468`: with the belt (`MOCK`), a tap on a climb always opens the belt. Changing it is: tap the climb,
  tap the middle card, press Change (`:1031-1039`). Stripping is those three steps and then a tap on the last climb.
  The open zone's hint is only "N climbs. Tap one" (`:928-932`); the line that explains bare wall adds a boulder
  (`:934`) and "Tap a climb to change or strip" are not shown with the belt.
- Scenario (VEKT-run, sst): a setter who has not been shown cannot find how to strip a wall. STATUS already notes "what
  the opened card shows isn't settled".

### fe-setter-14 (medium, design-choice) Old and new versions of the same screen are all still in the build
- Setting day: three boards (section 1, "Day boards"); two of them only open with a typed `?list=1` / `?board=1`.
- Map tab: the belt map for sst and the old Plastic-style map for every other gym (`GymScreen.tsx:321-330`).
- At sst when VEKT-run, the Map tab and the Assignment tab are the same setting-day screen (`GymScreen.tsx:327` and
  `BoardScreen.tsx:325`); only the calendar button differs.
- Two planning systems under them: jobs (setting day) and planned sets with stretches and claims (Plan a day, Reset
  wall, map board, entry sheet, fix list, Publish day, Send to Plastic).
- Owner's call which stay; findings 3, 4 and 10 are the places where the overlap already breaks a flow.

### fe-setter-15 (low, defect) Look-only wall cards keep buttons that do nothing
- `WallScreen.tsx:622, 641-643`: in a Plastic-run gym a card's tap area, ⋮ and status button are wired to `idle`. A
  past set in a VEKT-run gym has the same dead status button.
- `:659`: a wall with nothing up says "Plan a reset to set it" where a reset cannot be planned.
- Scenario (live today, laptop, or a phone on the Wall / Setters tab): every card shows a pressable "Not set" pill
  and ⋮ that do nothing.

### fe-setter-16 (low, defect) The wall keeps re-reading under the open ⋮ menu
- `WallScreen.tsx:154`: `!menuAt !== null` is always true (it should be `menuAt === null`), so the 10 s poll that is
  meant to stop "while something is open" keeps running under the zone menu.

### fe-setter-17 (low, defect) After 4 pm an unready Publish turns pink
- `DayBoard.tsx:955`: the button is pink when `ready || lateHere`. Late and not ready, it looks ready, and a press only
  repeats the reason above it.

### fe-setter-18 (low, defect) "Couldn't send" rows cannot be seen on the setting day
- `SetterShell.tsx:361` hides `OfflineBar` whenever `float` is set, which is sst's Map tab and today's Assignment.
  `DayBoard` only speaks for its own queue. A failed Done from a wall page is invisible until another tab is opened.

### fe-setter-19 (low, defect) Undo stays armed after a refused action
- `DayBoard.tsx:239-242` pushes the act before the server answers; `refused` (`:134-142`) never takes it off.
- Scenario (VEKT-run): "Strip 5 climbs" is refused ("Someone already stripped part of that"). The Undo button still
  says "Undo strip 5 climbs"; pressing it sends `off` for a job that never existed and shows "That was taken off."
- The undo list is also lost on a reload or a tab switch (in memory only), which is expected but worth knowing.

### fe-setter-20 (low, defect) A queued tag tap the server skipped counts as sent
- `offlineQueue.ts:118-121`: any 200 deletes the save. `POST /climbs/tag` answers 200 with the climb in `skipped`
  (not yours, changed meanwhile). Online, tag mode shows a line for that (`zone/tagMode.ts:99`); on replay nothing is
  said and the tag is gone.

### fe-setter-21 (low, defect) "MOCK" names and switches left in the shipped belt
- `day/DayBoard.tsx:30-33, 100` (`MOCK`, `vekt.mock.cards`; `?belt=1` writes localStorage for good, in production),
  `day/BeltInfo.tsx:1, 12` (`['mock-belt', id]` query key), `day/Belt.tsx:1`, `day/day.css:53`, `GymScreen.tsx:327`.
- `GymScreen.tsx:327` and `DayBoard.tsx:32-33` read `localStorage` with no try/catch before the env check; a browser
  with storage blocked throws there and the Map tab does not draw (other reads in this folder are wrapped).
- `GymScreen.tsx:327` also takes "today" from the phone's clock, not the gym's (`due.today`), and until the gym read
  lands it mounts the old map screen and its reads, then swaps to the setting day.

### fe-setter-22 (low, design-choice) Seventeen browser confirm / alert boxes
- `WallScreen.tsx:288, 292, 298, 312`, `GymScreen.tsx:83, 409`, `ResetScreen.tsx:97`, `board/ResetPlan.ts:129, 132, 137`,
  `board/MapBoard.tsx:640, 1013`, `BoardScreen.tsx:121, 127, 141`, `admin/WallsAdminScreen.tsx:136, 140`.
- Strip, delete, publish and reset ask through the browser's own box (in the app, the system alert) while the setting
  day and the sheets ask in the glass kit.

### fe-setter-23 (low, design-choice) Leaving the climb page drops unsaved edits without asking
- `ClimbScreen.tsx`: no blocker on Back, the tab bar or the rail. The entry sheet asks "Close without saving?"
  (`EntrySheet.tsx:84-90`).

### fe-setter-24 (low, defect) A deep link is lost at sign-in
- `SetterShell.tsx:284` sends a signed-out visitor to `/setter`; `SignIn.tsx:45` returns from Google to `/setter`.
  A push notice that opens a wall, tapped with an expired session, ends on the map.

### fe-setter-25 (low, defect) "Is this me" compares emails exactly
- `UsersScreen.tsx:163` (`person.email === me.data?.email`) while `api.ts:225-226` lower-cases both. A head setter added as
  `Sam@...` who signs in as `sam@...` gets a Remove button on their own row.

### fe-setter-26 (low, design-choice) Settings is deep
- Gym tab -> Settings -> 13 pages in three groups (`ManageScreen.tsx:11-27`) -> a form sheet on most of them; on a
  phone that is a sheet over the Settings sheet (`UsersScreen.tsx:125`, Colors, Tags, Contacts, Tasks). The phone wall
  page's ⋮ can list 14 rows behind "More" (`zone/zoneList.ts:84-103`). The owner asked for no nested pages.

## 3. Not shipped / not polished
- Nothing in `setter/` imports `apps/web/src/lab`. `fields.tsx:2` only mentions the lab mock-up in a comment.
- The list board and `?board=1` (finding 14) are shipped code that nothing links to.

## 4. Dropped or folded in
- Folded into the findings above: the 3 s poll in look-only mode (2), the note under the floating corners (11), the
  device-clock "today" and the first-paint swap (21).
- Dropped (3, all low): test account emails (`@vekt.test`) sit in the production bundle (`SignIn.tsx:13-16`), unused
  unless the server turns test sign-in on; `/day/$date` links in a Plastic-run gym end on a one-line note; the phone
  grade row reads `innerWidth` once per draw (`DayBoard.tsx:965`).

## 5. Read / not read
- Read in full or nearly: `routes.tsx`, `SetterShell.tsx`, `SignIn.tsx`, `api.ts`, `GymScreen.tsx`, `WallScreen.tsx`,
  `ClimbScreen.tsx`, `AssignmentScreen.tsx`, `assignment.ts`, `BoardScreen.tsx` (most), `day/DayScreen.tsx`,
  `day/DayBoard.tsx`, `day/jobs.ts`, `day/late.ts`, `day/BeltInfo.tsx`, `live/offlineQueue.ts`, `live/OfflineBar.tsx`,
  `SettingsFrame.tsx`, `ManageScreen.tsx`, `frame.tsx`, `Sheet.tsx`, `sheetStack.ts`, `usePhone.ts`, `EntrySheet.tsx`,
  `entry.ts`, `apiPublish.ts`, `board/ResetPlan.ts`, `UsersScreen.tsx`, `zone/tagMode.ts`, `zone/PhotoTab.tsx`,
  `admin/WallHeaderActions.tsx`, `admin/WallSelectionActions.tsx`, `ClimbCard.tsx`.
- Read in part (heads, write paths, greps): `day/Belt.tsx`, `board/MapBoard.tsx`, `PlanScreen.tsx`, `ResetScreen.tsx`,
  `board/StartDay.tsx`, `zone/zoneList.ts`, `ColorsScreen.tsx`, `data/CardsScreen.tsx`, `live/NoticesSheet.tsx`,
  `admin/WallsAdminScreen.tsx`, `CalendarScreen.tsx`, `ReportsScreen.tsx`.
- Server, only to settle refusals: `worker/src/setter/access.ts`, `climbs.ts`, `mirror.ts`, `sets.ts` (guard), a grep of
  every write route for `requireVektRun`, `jobs.ts` (route list).
- Not read: `GymFloorMap.tsx` and `WallView3D.tsx` internals, `day/lens/*`, `day/line.ts`, `day/tagRows.ts`,
  `day/Brackets.tsx`, `board/WallBoard.tsx`, `board/useLift.ts`, `board/useDrag.tsx`, `ropes/*`, `swaps/*`, `media/*`,
  `TasksScreen.tsx`, `TargetsScreen.tsx`, `TagsScreen.tsx`, `data/*` other than Cards, `overview/*`, `publishing/*`
  bodies, `plastic/PlasticSendScreen.tsx` body, `autoPlan.ts`, `plan.ts`, `setter.css`, `day/day.css`, all tests.
  Gesture clashes on the belt and the map, motion, and 390 px layout need a browser and were not judged.
