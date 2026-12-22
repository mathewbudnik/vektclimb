# Audit decisions, 2026-12-21

The owner handed these calls over on 2026-12-21: "research and make the calls based on the research and based on the information I gave you ... You can audit with separate agents to confirm those decisions." Each call below is Claude's, not the owner's, and can be reversed. Finding ids refer to REPORT.md and visual.md.

## What the calls are measured against (the owner's own words, earlier)

- The map is the phone app. "The more simple, the better." No nested pages, no stacks of buttons, no triple stacks.
- "Ideally, even if I didn't know how to set" a person could use the setter map.
- "You should be able to change anyone's climbs": nobody on the crew is restricted.
- "We would never publish half a set": whole sets only.
- Swapping is hold and drag; tapping to swap was scrapped.
- Plastic and Kaya must not break. In Plastic, VEKT does only what a wall reset does by hand.
- Not cheesy, not arcadey: no bounce, no wobble. One look everywhere (menus "all A": one menu layout, one full-width main button, Back beside the title).
- The main button is pink (2026-12-20), not turquoise or indigo.

## Privacy and safety

| # | Finding | Call | Why |
|---|---|---|---|
| D1 | sec-spray-feed-5, sec-routes-4: "Private account" hides only the climber page | Make the switch do what the policy says: sessions, milestones and lists are hidden from everyone but followers and crew. | Hidden should mean hidden; changing the code is safer than weakening the promise. |
| D2 | sec-routes-3: public league board carries account id and grade for hidden names | Keep the board public; drop the id and grade for rows whose name is hidden. | Same rule the feed already uses. |
| D3 | sec-routes-6, sec-spray-feed-6: three throwaway accounts can hide anything | Staff posts are never auto-hidden. A report counts toward auto-hide only from an account at least 7 days old or with a logged send. Suspended accounts cannot report. | Stops cheap abuse without removing reporting. |
| D4 | sec-platform-8: emailed-code limit keyed by email only | Add a per-IP limit beside it. | Stops locking a known person out. |
| D5 | sec-routes-18: missing caps (follows, import preview, crew invites) | Add sensible caps. | No visible change. |
| D6 | sec-routes-11: deleted send still lets its climber scout and name | Keep. | Decided on purpose in the K6 plan. |
| D7 | be-data-15: layer_events can never be pruned | Keep for now. | Territory history may be rebuilt from it; pruning is a risk with no gain yet. |

## Setter side

| # | Finding | Call | Why |
|---|---|---|---|
| D8 | fe-setter-13, vis-3: with the card belt on, strip and add cannot be started | The opened climb card gets one "more" menu in the standard menu layout: "Strip from here" (starts the existing first-and-last strip with this climb as the first) and "Add a boulder here". Changing grade and color stays the belt itself. | One control, no new buttons on the map, and the existing strip flow is kept. |
| D9 | fe-setter-3: a day planned ahead cannot be opened on its day | If a plan exists for today, the setting-day map opens it. No separate board to find. | The map is the screen. |
| D10 | fe-setter-4: Send to Plastic and Publish day have no way in | Both become rows in the setting day's menu at whole-gym view. Send to Plastic stays owner-only. Then the `?list=1` board route is removed. | They belong where the day is run; nothing else needs the list board. |
| D11 | fe-setter-10: three Publish rules on three screens | One rule everywhere: whole sets only, Publish gray until every boulder has a grade and color. | "We would never publish half a set." |
| D12 | fe-setter-14, hygiene-8: old and new boards all ship | Keep the old board only where the belt is off (Memorial, Katy). Remove routes nobody can reach at any gym. Full removal waits until the belt is on everywhere. | The belt is Silver Street only today; deleting the old board would strand the other gyms. |
| D13 | sec-setter-8, fe-setter-11: "Run this gym in VEKT" is one confirm from any head setter and stops the Plastic sync, with no way back | Owner-only, moved into Settings, with a typed confirmation. Add an owner-only "Hand back to Plastic". Fix adopt running twice first (sec-setter-3, in the defect fixes). | This is the one switch that can break the Plastic workflow. |
| D14 | sec-setter-9: who may put climbs live differs by route | One rule: any setter at that gym, when the gym is run by VEKT. | "Change anyone's climbs." |
| D15 | sec-setter-16: head setter can rename the gym and change its time zone | Owner-only. | Time zone moves week boundaries for every climber. |
| D16 | fe-setter-22, fe-setter-23, fe-spray-16, fe-climber-22: browser confirm/alert boxes, unsaved edits dropped silently, mixed confirm styles | One confirm everywhere: the kit's confirm. Leaving a climb page with unsaved edits asks first. Deleting a comment asks the same way on sessions and climbs. | One look; no browser pop-ups. |
| D17 | api-contract-14: a Plastic send that loses its connection says "Try again" | Say "Check Plastic before sending again" and do not auto-retry. | A blind retry could write to Plastic twice. |
| D18 | vis-1: setter map labels crowd each other on a phone | At whole-gym view on a phone show wall names only; dates and ages appear from the first zoom in. Find and remove the stray "8". | Mirrors the climber map's rule for its opening view. |
| D19 | style-9: the setting-day board draws its own buttons and colors | Move its colors and sizes onto the shared tokens; keep its solid look as a named variant. No redesign. | Consistency without changing what was approved on staging. |
| D20 | fe-setter-26: Settings is deep | Leave. | Not broken; a redesign needs the owner. |

## Climber side

| # | Finding | Call | Why |
|---|---|---|---|
| D21 | fe-climber-1, fe-spray-7: pages inside a sheet and the spray setter's steps are not in history | Each pushed page and each step is a history entry, so Back (and Android Back) goes one step. | Back should undo one step everywhere. |
| D22 | fe-climber-9: terms gate and name-reset have no way out | Add a quiet "Sign out" to both, and let account deletion through the gate. | App Store rule, and nobody should be trapped. |
| D23 | fe-climber-10: "A climb is missing" cannot be reached | A plain last row in the zone's climb list. | That is where you notice a missing climb. |
| D24 | native-ready-17, fe-climber-6: nothing says when the connection drops | A small glass pill on the map: "Offline". No web offline shell for now. | One quiet control; the offline shell is a bigger project. |
| D25 | native-ready-5: a crash shows the router's stock error page | A plain page in the app's look with one Reload button; a broken sheet closes instead of taking the map down; a sheet that failed to load can be retried. | Recoverable, and looks like the app. |
| D26 | native-ready-13: an Apple-only account cannot reach its data export | The app writes the file and opens the iPhone share sheet. | App Store rule; no new sign-in needed. |
| D27 | vis-5: after a quick log the bar grows into a seven-line paragraph | One line: "Saved. No territory: location not confirmed", with the detail one tap away. | The map should stay clear. |
| D28 | api-contract-3: an old installed app cannot be told it is too old | Make the app tolerate values it does not know (treat an unreadable success on logging as saved). An "Update the app" screen can wait. | Removes the real risk without a new screen. |

## Look and motion

| # | Finding | Call | Why |
|---|---|---|---|
| D29 | style-4, style-5, vis-4, hygiene-10: main button differs by screen; DESIGN.md says indigo | The main button is pink and 48 px on every screen, including the climb sheet's "Log a send". The welcome and sign-up screens keep the look the owner picked. DESIGN.md is corrected to say pink. | Owner's 2026-12-20 call; wall color is for ticks and icons only. |
| D30 | style-14 to style-17, vis-6, vis-7: three text-field looks, mixed row heights, two section-head styles, spray titles centered, tabs filled on one side and text-only on another | One of each, the kit's: rows 50/60, section heads 17/600, titles 22/800 left with Back beside them, one tab style, one "Try again". | "All A": one look. |
| D31 | motion-9, motion-10: a bouncing tab pill and springs outside the named set | No bounce; use the named springs. | "Cheesy" was the owner's word for bounce. |
| D32 | motion-13: camera glide runs outside the documented range | Leave the motion; correct the document. | The owner approved this movement on staging. |
| D33 | fe-spray-15, responsive-a11y-16, vis-11: on a laptop, full pages are a phone column parked at the left | Center the column. No new desktop layouts. | Cheap and clearly better; real desktop layouts need the owner. |
| D34 | vis-9: text under 12 px | Setter tab labels go to 12 px. Map grade chips stay. | Chips are sized for the map. |
| D35 | motion-6, motion-8 | Leave. | Low value, or needs measuring on a phone first. |

## Back end and app

| # | Finding | Call | Why |
|---|---|---|---|
| D36 | native-ready-4: nothing records errors | Turn on Cloudflare's own logging, log every server error with its route, and add a small rate-limited endpoint the app reports its own errors to. No outside service. | A bad deploy must be noticeable; no new vendor, no new data leaving. |
| D37 | be-perf-5, be-perf-13, be-perf-3, be-perf-2: map open, logging a send, the setter poll and the push sweep do far more database work than needed | Do all four, each as its own change with tests: cache the part of the gym that is the same for everyone for 30 s; move work the answer does not need to after the answer; answer "nothing changed" from two or three cheap reads; only sweep players with something new. | The app's most-used paths. |
| D38 | be-perf-11: three database reads before every signed-in request | Not now. | The fix keeps a signed-out session usable for minutes; not worth it yet. |
| D39 | sec-routes-8, native-ready-19: the live server also answers on workers.dev and preview addresses; staging and preview builds differ from live | Turn both off for live, after checking nothing (the phone app, sign-in) uses those addresses. One shared list of build flags for live, staging and the phone builds. | Staging exists for previews; one flag list stops live and staging drifting. |
| D40 | native-ready-15, sec-platform-5: the phone app keeps the sign-in token in plain preferences | Move it to the Keychain, carrying an existing sign-in over. Cannot be checked without a phone build. | Standard practice; App Review looks for it. |
| D41 | native-ready-9: the iPhone build number and team live on one local branch | Put the team id on main and set the build number from a script. | The build should not depend on one laptop branch. |
| D42 | hygiene-7, fe-perf-7: the old climber app still ships behind `?mapfirst=0` | Load it only when asked for now. Remove it in its own change once the browser tests run against the live flags (hygiene-1). | The tests still lean on it; removing it first would cut coverage. |
| D43 | native-ready-6: TestFlight cannot sign in against live | Owner's steps (Apple secrets, email sending) in docs/testflight.md. Nothing to decide here. | Needs the owner's Apple account. |
| D44 | native-ready-20, native-ready-16: Android sign-in and push; links opening the app | Not now. | Android is not shipping; both need owner setup. |
