# Where VEKT stands

Read this first when you come back. Update it whenever a task lands or starts.
Last updated: 2026-12-16.

## Live now

vektclimb.com runs `main` at `cf992fc4`, deployed 2026-12-16 (version `6de2214b`): the live map tweaks (#156: climb counts, "Being reset" walls, wall-hugging Traffic, wall tops that stay on the wall, the opening view fits every wall, a one-tap gym sheet with a grade spread) and the signed-out onboarding fixes (#154). Checked signed out on vektclimb.com at 390 px and desktop. Before that: `main` at `3ec5e3d1`, deployed 2026-12-16 overnight (version `7abc6d8f`). Since the 12-15 deploy it adds: the climb page as plain rows (#110), setter glass buttons (#131), glass that tips toward the finger and Traffic (#130), the map's Plastic-style padded floor and steady marks (#137), Send to Plastic, owner only (#138, its own deploy `5e3cd544`), the desktop map opening on the gym view (#142), and divisions, crews and the feed paused for climbers (#144; `?extras=1` brings them back). Notes: `docs/overnight/2026-12-16-cohesion.md`.

vektclimb.com runs `main` at `ef9377be`, deployed 2026-12-15 (version `379f385f`). That deploy made the map-first app the default for every climber (#128): the live build is made with `VITE_MAPFIRST_DEFAULT=1`, and `?mapfirst=0` now stores an opt-out that sticks. The one before it (`52009da5`, version `edb6794d`, same day) brought the map-first climber app and the liquid-glass restyle (#126, below). The one before it (`420c8d91`, version `1533253f`, 2026-12-13) brought everything under "Deployed 2026-12-13" and turned the territory game on at Silver Street (#107); the one before that (`721d1044`, version `715360ad`) brought the setter map's wall colours (#108) and the docs PR #106; the one before it (`d34dd79e`, version `bccee96c`) brought the wall colours (#105) and the docs PR #104; the one before that (`e599f125`, version `1af9c91c`) brought the twist-start change (#103) and the docs PR #102; the one before that (`1df7ae49`, version `61ea34fc`) brought the territory-core work (#91), the `CLAUDE.md` rewrite (#99) and the docs PRs #97, #100 and #101. Every migration in `apps/worker/migrations/` is applied on the live database, up to 0079. 0042 stays off `main` for the setter history import. Production runs with `GAME_OFF_GYMS="memorial,katy"`, so the territory game is on at Silver Street only (owner, 2026-12-13). To turn it off again, set `"*"` back in `apps/worker/wrangler.jsonc` and deploy.

### Deployed 2026-12-15

- **Map-first climber app and liquid glass (#126, owner's yes 2026-12-15):** the wave-1 and wave-2 glass branches merged as `claude/glass-w2-all`. Since #128 it is the default for everyone (`?mapfirst=0` opts a device out). The climber app is the map with a gym pill and a Map layers + You dock, and everything opens as a glass sheet over it: climb sheet with Your take, zone card, You, session, Feed, Projects, Settings, Inbox, gym sheet and spray. Thermal (was Popularity) heats the floor; the old floor and mat outlines sit under the new walls; the camera's missed-lift freeze is fixed. The setter side is on the same glass kit for every setter, switch or not. No migrations; the worker changes only add routes. Merge report and tour: `docs/prototypes/glass-2026-12-14/tour/`.
- Checked on the live site signed out, phone and desktop width: Silver Street and Memorial maps load with live data, zooming in shows grade marks, a climb opens its glass sheet, the You sheet asks to sign in, and `?mapfirst=0` shows the old app. Console: the signed-out 401 and the built-in browser's service-worker message seen on 12-13. Not checked: anything signed in, the setter side live, and a real phone.
- Open: one worker test flakes (`spray-lists-route.test.ts:670`, same-millisecond saves); 14 desktop-width e2e tests fail with the switch on (12 from the 1920 px framing); purple left on the log bar's check and the Accent setting; `pendingWall` can still open the old wall sheet with the switch on.

### Deployed 2026-12-13

Checked on the live site signed out, at phone and desktop width: the map loads with the glass gym capsule and tab bar, Silver Street shows the Crew and Individual switch and "Crown open", Memorial City shows neither, and `/welcome` shows the poster. The console shows the signed-out 401 from `/api/me` and one "unknown error occurred when fetching the script" in the built-in browser, cause not found (`/sw.js` answers 200). Nothing was checked signed in or on a real phone: the race line, result line, goals and a petal send with the game on are unverified on the live site.

- **Territory game on at Silver Street (#107):** config only. The race line above Log send, the result line after a send, wall races on the Log list, today's three goals, and takes on the map and feed. Memorial City and Katy stay off.

- **shadcn tool for sessions (#113):** `.mcp.json` at the repo root. Not confirmed to connect.
- **Petal hold menu (#114):** press and hold a climb on the map to open a three-petal menu (Send, Flash, Try) and flick to log. This is the climber quick log only. A map send skips the full-screen send moment, so there is no first-ascent naming, tags or note from it. It logs through the same queue as the wall sheet, so XP and takes are paid. Not tried on a real phone.
- **Accent switch (#115):** Settings, Appearance, "Accent colour (beta)": Indigo, Momentum orange or Momentum soft. Glass tab bar.
- **Halftone photo set (#116):** nine generated climbing pictures in `apps/web/public/halftone/`, light and dark, with the mock-up rounds in `docs/prototypes/halftone/`.
- **End-to-end fixes (#117):** the suite went from 43 failed to none that fail every time. Two app fixes (the gym picker gets keyboard focus back; the check-in date field is 44 px tall), and the send sheet keeps the wall in view on a phone before the level loads too (owner, 2026-12-13). Two tests fail now and then: `spray-reset.spec.ts:250` and `map.spec.ts:366`, both at phone width.
- **Restyle (#118):** the welcome poster as the front door; halftone photos on the poster, the empty Feed, You and Gym; the map's gym name and "Today" count in glass capsules; division ranks in neutral grey (owner, 2026-12-13); the Momentum mark traced as an outline. Screenshots and the calls made are in `docs/screenshots/restyle-2026-12-13/`. Full suite on the merged branch: 1,088 passed, 1 failed (the `map.spec.ts:366` one above, which passed 8 of 8 on repeat). Not checked on a real phone; Feed with cards, the week result and crew settings were not opened by hand.

### Shipped 2026-12-10 to 2026-12-12

- **Release 2026-12-10 (#83):**
  - the Kaya and Stōkt climber rebuild (K1–K25, S1–S7: climb page, filters, log any day, edit and delete sends, stars and grade votes, comments, profiles, lists, CSV export and import, gym page, new-set pushes, rest timer, and spray walls with holds, problems, logging and resets)
  - climber navigation: Map, Gym, Log, Feed, You
  - the setter "Later" tasks: gym info menu, contacts, automated reports and the wall line editor
  - Plan a day with auto pool from the grade curve, drag on the setting-day board, dragging a climb's dot, and colours in the map filter
  - zone sections, gym tags with tag mode, zone polish, and the comments and ratings row
  - the staging test site
- **Setter entry (#84):** a "Setter tools" row on You for staff and owners, and "Back to VEKT" at the top of the setter menu. The owner's Google account is a setter admin at Silver Street and Memorial City.
- **Map fixes (#85):**
  - plain walls, with grades and walls you can tap
  - dashed zone outlines with names
  - a tapped climb grows while the rest fade
  - grade icons placed along each wall face
  - a light vibration on taps
- **Log tab lit on the Log screen (#86):** Log, not Map, is highlighted on `/?log=true`.
- **Spray walls laid out like Stōkt (#87):**
  - one Spray walls section on the Gym page
  - Liked, Sent, Saved, My climbs, Lists and Leaderboard pages
  - plain wall and problem pages
  - a spray line on the session post
  - optional hold numbers
- **Log flow copied from Kaya (#88), from the owner's screen recording:**
  - the gym map on top, with the gym's climbs listed below and Filters, New, Grades and Colour chips
  - a climb page with Log send and one-tap Try
  - a send sheet with Sent or Flash and the Softer / As set / Harder vote
  - a session pill counting today's logs
- **Send motions and motion step 1 (#92), on our own icons, in code:**
  - the check on Log send draws itself, the climb's chip on the map pulses and turns to sent, the Sent mark ticks in, and the session count rolls up
  - shared timings (60, 200 and 300 ms) and two curves in `tokens.css`
  - chips spring back, and the crown line, the Climber DNA bars and the inline Check in link now respond to a press
  - a light haptic on toggles, a firmer one on main actions and a success haptic on a send, routed through the iOS haptics engine in the iPhone app
  - the audit and the seven-step plan are in `docs/motion-audit-2026-12-12.md`

- **Spray wall holds (#90):**
  - a tap in the hold editor takes the hold's real shape; the round outline stays when none is found
  - chosen holds stay bright over a dimmed wall, while picking a climb's holds and while marking
  - a second tap on a picked hold adds a hold sitting on it
  - deploy now fetches the hold-detection files (about 29 MB) with `tools/fetch-hold-model.mjs`

- **Setter sign-in with Google (#95):** the setter sign-in screen shows Continue with Google when emailed codes are off, as they are on the live site, and returns to `/setter` afterwards. Each setter needs a Google account under the email they were added with.

- **Territory at the core (#91)**, plan `docs/superpowers/specs/2026-12-12-territory-core-design.md`. The game drives the logbook (owner, 2026-12-12).
  - with the game on: the climb page says what a send did (+XP, which wall it took), the Log list shows each wall's race, a race line sits above Log send, and today's three goals show on the session pill, after Done and on today's session page
  - with the game on or off: a grade path on You (Sent, 5 sends and Flash per grade, with the next step lit)
  - the game went on at Silver Street on 2026-12-13 (#107, plan step 6)

- **Wall colours (#105):** on the plain (game-off) climber map, each wall is painted in its real colour, picked from the owner's photos, with smaller white and grey shapes: Hummingbird and Wave Wall blue; Comp Wall, Geo and Arch green; Pearl white. The floor dots, grid, floor lines, dashed zone outlines and paper grain are gone; each zone sits on a flat pad. The setter gym map (Map and Plan pages) is painted the same way (#108); a picked wall there stays indigo. Not looked at on the live setter map (needs a sign-in) or for Memorial.

- **Map gestures (#98):** the climber map and the setter gym map move on one shared camera (`apps/web/src/map/camera.ts`, `useCamera.ts`).
  - one-finger pan with momentum, pinch toward the fingers, and a two-finger twist through a full 360°; desktop mouse controls are kept
  - the climber map rests at the angle the fingers leave it (it used to need a 14° twist and snapped to 45° steps); arrow keys and Shift-drag still land on 45° steps
  - the setter map rotates, carries momentum and zooms in until one wall fills the phone
  - the hidden flip-wipe layer on each wall is out of the drawing except while a flip plays; in Safari's engine on a Mac a twist went from 20–27 fps to 60 fps
  - #103: the climber map keeps the turned-away sides of each wall in the page (not displayed), so a twist starts without redrawing every wall. In Safari's engine on a Mac the first frame of a twist went from about 40 ms to about 30 ms; the frame after release is about 3 ms slower. Checked live at desktop width signed out (the map turns with the arrow keys, no console errors); not checked at 390 px on the live site or on an iPhone

For #91, the live site serves the new climb page and grade path code, and a climb page loaded signed out with no console errors and no race line. The grade path was not seen on the live site (needs sign-in); everything was clicked through signed in locally at 390 px and desktop.

For #98, the live climber map loaded at 390 px signed out and moved with a mouse drag and scroll. Touch gestures, rotation and the signed-in setter map were not checked on the live site; frame rates were measured on a Mac, not an iPhone.

For #95, the live screen showed the Google button at 390 px and the button's request handed off to Google; nobody has signed in through it yet, so the signed-in setter screens are still unchecked on the live site.

For #90, the live model files match the build and the detection ran on vektclimb.com on a drawn test shape; the live hold editor was not opened.

Checked on the live site at 390 px, signed out: the Log screen and a climb page opened from it. Signed-in logging and the spray pages have not been checked on the live site. For #92, the live stylesheet has the new motion styles; the motions were checked signed in locally at 390 px and desktop, not on the live site or a real iPhone.

### Earlier

- **Climber DNA on You:** the 3D cable helix, built from your own sends. Tap it to unravel it into one bar per skill; tap a skill to see its next step and links.
- **DNA names:** each climber is named after their strongest skill (Undertow, Fine Print, Stillwater...), or Compass when no skill leads.
- **Signed-out You:** shows the DNA of an example climber with a Sign in link.
- **Map:** each grade chip sits at its climb's Plastic spot. A climb the setter left ungraded shows the climbers' grade (V1), not V?.
- **Pad floors:** Silver Street and Memorial City draw their traced pads (imported to D1 on 2026-12-05). Pads are data in `gyms.pads_json`, not code: a deploy doesn't change them.
- **Memorial's 45 walls:** the two plain walls Plastic leaves out (Right 45 to Left Wing, Left 45 to Right Cave) draw as parts of the 45s (`walls.parts_json`, imported 2026-12-05).
- **Crew Map badges:** each section's badge stays on its own pad or floor, tested against the real wall shapes.
- **App icon:** the white 3D launch tick (a V that is also a tick and an arrow) on indigo, with a flat favicon for browser tabs. Sources are the SVGs in `apps/web/public/icons/`; `node tools/render-icons.mjs` re-renders the PNGs. Phones that already added VEKT keep the old icon until it's re-added.
- **Crown the gym, step 1:** every wall has one holder, and all climbers race for it on one map (tier only scores the send; tier pills gone). Spec `docs/superpowers/specs/2026-12-05-crown-the-gym-design.md`.
- **Strava pass, foundations (PR #22):** white / `#121214` pages, one rationed indigo, Chivo capped at 600, indigo pill buttons, Remix Line icons (Fill on the active tab). Replaces the press-depth buttons. Spec `docs/superpowers/specs/2026-12-06-strava-pass-design.md`.
- **Divisions in the pass (PR #24):** crest + league header, plain stats, This week / Last week tabs, plain ranked rows.
- **Progress on You (PR #21):** grade pyramid and personal bests.
- **Projects and tries (PR #23):** + Try, Project bookmark, "Sent on the Nth try", `/projects`.
- **Feed + session page (PR #26):** Strava-style feed in Crew's old tab slot, a page per gym session.
- **iOS app groundwork (PR #25):** emailed-code sign-in with rate limits, native push tables. App Store submission still needs the owner's accounts, secrets and signing (spec §10).
- **You in the pass (PR #29):** plain identity and stats, the division as one row that opens Divisions, banded sections.
- **Weekly goal + streak on You (PR #34):** a sessions-per-week goal ring, a Monday-to-Sunday day strip, this week against last, and a 12-week chart. Migration 0034.
- **Beta video (PR #32):** merged and deployed but switched off. Every beta surface stays hidden until the owner turns on R2: enable R2 in the dashboard, `npx wrangler r2 bucket create vektclimb-assets`, uncomment the `BETA` binding in `apps/worker/wrangler.jsonc`, `npm run deploy`. Migration 0033 is already applied.
- **Strava pass, step 4 (PRs #39, #40, #42, #43):** wall sheet and log-a-climb flow, Crew roster, Settings switches, and the map's top bar (Crew/Individual is a raised thumb with indigo text). The whole app is now in the pass.
- **Apple Health (PR #38):** iPhone app only. An opt-in switch saves each gym session as a Climbing workout, and your session page shows heart rate from Health. Health data never reaches the worker. The privacy policy has an Apple Health section (PR #41), so `TERMS_VERSION` is now 2026-12-06 and signed-in players agree once more.
- **Set dates (PR #37):** the wall sheet's set date uses the gym's time zone, so evening sets no longer show tomorrow's date.
- **Reload guard (PR #36):** if a deploy removes the page's main script while an old copy of the page is loading, the page reloads once instead of staying blank. Screens loaded later already reload through TanStack Router.
- **Crown the gym, step 2 (PRs #47, #48):** the capture moment when a log takes a wall from a real climber, and the crown line on the map (who holds the most walls, sends to pass them). Checked live signed out; the capture moment only shows signed in.
- **Climber leftovers (PR #49):** Remix icons in the person menu and All divisions sheet, `LogButton` removed, tries and `sentOnTry` in the Sessions list, and a tries-only day counts as a session.
- **Apple Watch mode (PR #35) and TestFlight run sheet (PRs #45, #46):** merged; the Watch app ships in the first TestFlight build.
- **Accent colour kept (owner, 2026-12-06):** electric indigo `#6F00FF` stays after the Grape, Send green and no-accent boards. Findings and a token-rename plan in `docs/superpowers/specs/2026-12-06-accent-colour-decision.md`.
- **Test account removed (2026-12-07):** the demo "Smoke Log Tester" held live Silver Street territory; it was purged through the worker's own purge (deleted_at backdated), and territory rebuilt. The crown reads "Crown open".
- **Setter tool (PRs #30, #31, #51, #52, #54):** `/setter`, a phone-first Plastic replacement for setters. Rounds 1 to 3: due list, walls and stretches, colour families, claims, grade targets, tasks, admin, ropes with anchors and set-age colours (none under 4 weeks, orange 4–8, red 8+), media, notifications, and what climbers see. Migrations 0035–0041 and 0043–0047 applied 2026-12-07. Checked live signed out only (sign-in screen). Setters first signed in with the emailed code, which is off on the live site; since #95 they sign in with Google there.
- **Setter tool, Plastic baseline and round 4 (PRs #58–#66, deployed 2026-12-08):** the setter app laid out like Plastic. The map shows 3D walls with grades above them and VEKT wall names, and a wall page lists its climbs left to right. + adds a climb, and there are Assignment and Gym overview pages. Round 4 adds wall sections, two statuses (Not set, Complete) with Publish day, duplicate and neighbour checks, grade and colour swaps, rope 5.x grades, and plain wall ages with no "due" wording. The cleanup pass (#66) added quieter charts, 3D walls on the wall cards, and one Gym list. Migration 0055 (planned climbs moved to the two statuses) was applied 2026-12-08. Checked live signed out only; setter sign-in came on with #95.
- **Setter tool, Plastic rebuild map PRs (#68–#79, deployed 2026-12-09):** the rebuild map itself (`docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md`, #68); move a climb to another wall set the same day (#70); zone page tabs Map, Wall, Gym, Setters, Tags, Photo (#69); the sidebar's Setters opens setter stats (#71); map marks at each climb's own spot (#72); progress bar and grade and status filters on the zone page (#73); sections replace (#74); small fixes (#75); change the live set from wall settings (#76); the map filter and strip by colour or tag across the filtered walls (#77); reset parity with Plastic's counts and projected charts (#78); hide grades separately for boulders and ropes, migration 0057 (#79).
- **Climber fixes (PR #53):** the reload guard reloads once more 5 s later if the first reload is also stale, and + Try / Undo work offline (queued in IndexedDB `vekt-tries`, sent in order when back online).
- **e2e (PR #27):** the signed-in mock answers climbs, projects and progress, and the theme checks use the pass colours. `log-anywhere`, `crew-map` and `multi-gym-fixes` hard-code `localhost:4173`, so run them on the default port.

## In progress

| Work | Branch / session | State |
|---|---|---|
| Setter-side plan (owner, 2026-12-12): every setter screen and flow with its reference and state, the rules for the setter side (the map is the interface, every setter can edit everything, only inviting and removing people is admin-only), the states every screen needs, the Plastic and Kaya must-not-break guard rails with five transition steps, ten gaps that are not screens, and an eleven-step build order ending in a trial setting day. Plan `docs/plan/screen-inventory.md`. | merged as #97, 2026-12-12 | Plan only; nothing in it is built, and no "built" row has been checked signed in. The sketches were shown in chat and are not in the repo. Sections 1e and 1g hold calls Claude made that the owner has not read through. |
| Map-first climber app (owner, 2026-12-14): the climber app becomes one map with glass controls; everything else opens as sheets and menus. Dark only, accent follows the wall, zone edges and counts instead of climbs at gym zoom, a Popularity layer, You in Strava's structure. Design calls in `DESIGN.md` ("2026-12-14: map-first climber app"); 13-step build order in `docs/plan/map-first-build-order.md`. | docs on branch `claude/docs-map-first`; glass kit on `claude/glass-kit`; mock-up on `claude/map-halftone-mockups` | Step 1 (docs) only. Nothing of it is live and no app code is written; the app still has the tab bar and light mode. Memorial's wall colours and structure names are not known yet. |
| Map-first map port (2026-12-14): the lab's rest view on the real screen behind `?mapfirst=1` (dark flat walls, no floor, home framing, wall names, gym pill and a two-pill dock, no bars). Round 2 (owner's wall-top change): each zone's own wall top is filled in its wall colour (even thickness, 8 px gaps between zones, Pearl keeps its light top with a coloured rim) instead of a stroked line, in `map/wallTops.ts` and `IsoWall`'s `CapTop`; zoomed in, marks in the mock-up's soft colours with sent and flashed badges, count and name taps glide as the mock-up's `toWalls`, names are tappable, the HUD fades while the camera moves, a round recentre button shows once the map is moved, rows replace counts from the mock-up's zoom (k 1.4). `?mapfirst=1` is also stored. Proof: `docs/prototypes/map-port-2026-12-14/rest/` and `.../tops/`. | branch `claude/map-port` | Committed, not pushed. Switch off is unchanged. Map layers opens nothing yet. The mock-up's outlined "tried" marks are not built (no source of tried climbs in the app yet). Layers menu (round 3): the Map layers pill opens a compact glass menu above the dock (Popularity, Friends tonight, Mine, Projects; one at a time, tap the active row to turn it off, off on every app open, signed out shows Popularity only). Popularity is the mock-up's infrared halftone fed by `/api/gyms/:slug/popularity`, fetched only once first turned on (`map/HeatCanvas.tsx`, `mapLayers.ts`, `useMapLayers.ts`); Mine and Projects fade the rest of the marks as the mock-up does; Friends tonight reads the new `GET /api/gyms/:slug/friends-tonight` (follows table, counts only, no migration) and shows count bubbles on the marks. Zone counts now sit clear of every wall top, name and other count at all four turns (`map/countPlacement.ts`). Proof in `docs/prototypes/map-port-2026-12-14/layers/`. Not done: Back button closing the menu (Escape and tap outside do); "tried" outlines; initials on Friends tonight. |
| Member app and territory game plan, the other half of the screen inventory. File `docs/plan/screen-inventory-member.md`. | session `plan-the-member-app-and`, branch `claude/musing-jepsen-09e617` | Draft, not committed. Waits on the owner. |
| Spray wall hold detection, what is left: outline the whole wall, combine photos, and a dim-and-light picking screen like the mockup. Test photos: steep wall IMG_8319, less steep IMG_8320. | session `spray-wall-detect-holds` | Tap-for-shape is live (#90). Not tried on a real phone, in the native app or with full-size photos. The steep wall has more holds (about 800) than the 600 limit. |
| Setter plan-a-day redesign: the map in selection, clear zone names, no screens inside screens, a whiteboard-simple day | session `map-and-simplify-the-set` | Waits on the owner's round-4 answers. Direction from 2026-12-11: "an overglorified spreadsheet with buttons". |
| Momentum business case: pricing research, a business case draft and a what-to-avoid list | `docs/research/momentum-business-case-2026-12-11/` | Drafts, not committed. Waits on Momentum's real spend and a timed reset. A cost story for the director and GMs is drafted from it in `docs/plan/cost-story.md` (session `plan-cost-story`, branch `claude/lucid-hofstadter-d0fd19`, not committed); it waits on facts only the owner has. |
| Halftone and glass restyle, finishing pass (owner, 2026-12-13): the welcome poster opens once for a new signed-out visitor, real halftone photos (poster, Feed empty state, You, Gym page), gym-name and today's-sends capsules on the map, the round map buttons move clear of the after-send bar, and the photos take an amber wash in the two Momentum accents. Calls made and what is not done: the 2026-12-13 section of `docs/screenshots/restyle-2026-12-13/README.md`. | branch `claude/restyle-finish` | Committed, not pushed. Waits on the owner's look at the screenshots. |
| Liquid glass swarm, wave 2 (2026-12-15): the glass kit's content gestures, AvatarChip, GradeChip and page spring; the hybrid map floor, Thermal and the camera's missed-lift fix; the log bar over the dock and the queue pill; You and /profile as one sheet; Your take, Report, Block and lists inside the climb sheet; the gym sheet and spray on the kit; account pages and onboarding's ?next=; the setter side on the kit. All behind `?mapfirst=1` except the setter side. A tour of the merged build, 22 stills with a line each, is in `docs/prototypes/glass-2026-12-14/tour/`. | merged in #126 | Live since 2026-12-15 (see "Deployed 2026-12-15"). Not tried on a real phone. |
| Plastic setter history import | session `import-plastic-setter-hi` | Holds migration 0042; no commits yet. |
| Send to Plastic (row 1.31, gap G1): an owner-only page on the setter day sends the climbs the crew took into Plastic, one wall per press, as a new pending set (published by hand in Plastic) or added to what's up (up to 10). Silver Street is run by VEKT on live, so the copy from Plastic already skips it. Plan, guards and G1 in `docs/plan/plastic-send.md`. | branch `claude/priceless-carson-c66ec6` | Not pushed or deployed; needs migration 0080 remote (owner's yes). Tested against a fake Plastic and in the browser with a faked API only. First real test 2026-12-15: 5 ungraded boulders on Portside with Plastic's + and dots (ids 2294893-97, Not set); nothing else changed. `createWallSet` never tried on real Plastic: first press should be one small wall. |
| Calm motion (owner, 2026-12-16, iPhone: the map "snap zooms out extremely far away", wants everything "gradual, responsive, but not jarringly snappy"): a map size change keeps the camera's view (it used to jump to the whole gym), camera moves glide 0.55–0.8 s eased in and out, the house spring, sheets and sheet pages are k 200 / c 26 (about 450 ms, no bounce). | branch `claude/calm-motion` | PR open, not merged or deployed. Left for later: Board's day-walls framing on a phone lands on the whole-gym zoom (the setter map board branch rewrites those lines); the focus-climb glide and the deselect ease-back stay 0.45 s / 0.3 s (same reason); tab slide (700/53, ~320 ms), glass menu morph (420/32) and SPRING_IN (700/30, 11% overshoot) not retuned. |
| "I have an account" goes straight to Sign in (AI testers, 2026-12-16): it used to open the 6-step sign-up. It now opens `/onboarding?account=1`, Sign in first, then the map with the account's own home gym; works in both the map-first and the old design. The testers' wall-sheet and Key findings were about the old design (staging builds without `VITE_MAPFIRST_DEFAULT=1`), so those fixes were dropped. | branch `claude/signed-out-fixes` | PR open, not merged or deployed. Checked in headless Chromium against a mocked API at 320, 390 and desktop; the real Google round trip is unchecked. |
| Traffic heat follows the walls (owner 2026-12-16: "a shape that spreads along the walls"): the heat is worked out from each wall's footprint (`map/wallHeat.ts`), spreads along the wall and fades within half to one wall height, and climbs the busy wall faces. Three styles shot side by side (`?heat=band`, `face`, `wash`), `face` is the default; old radial heat as `before-*`. Screenshots `docs/screenshots/heat-walls/`. Owner picked `face`, then asked for more contrast (2026-12-16): stretches under a quarter of the busiest one's sends (or under 2 sends) show nothing, middling ones print faint, the busiest spread further and burn brighter. Before/after on a whole-gym week of mock traffic in `docs/screenshots/heat-walls/gym-traffic/`. | branch `claude/heat-follows-walls` | PR open, not merged or deployed. Waits on the owner's look at the screenshots. Checked in Playwright Chromium with a mocked API only. |
| Live map tweaks with the owner (2026-12-16, browser pane against staging): zone counts read "12 climbs" and wait for the first zoom (names only at the opening view); a stripped zone stays solid with a grey top and "Being reset"; Traffic keeps PR #147's reach but a lone send hugs its wall instead of a disc; a structure's name stays beside its own walls and off the bar and dock; the coloured wall tops are drawn in map units so they stay on the wall at every zoom; a tap on the gym pill opens the gym sheet (its title switches gyms, a hold on the pill still opens the switch menu); the gym sheet shows the hardest grade and a grade spread in hold colours; dev builds can sign in through `API_PROXY` against a remote worker. Screenshots were sent in chat. | merged as #156 | Live since 2026-12-16. Not fixed: Zone 13/14 and Pearl Starboard hide most climb marks when tapped (faces nearly edge-on, `coveredBy` in `rowLayout.ts` needs 4 px; turn the camera to face the zone or relax it). The opening view now fits every wall (`MAP_FIRST_CROP` 1.18 → 1, owner's call after five of six testers saw Arch cut off). |
| TestFlight beta for 5–20 Silver Street climbers. Run sheet `docs/testflight.md` | none | Waits on the owner: Apple Developer enrollment (owner will pay when ready), then App IDs, signing, a .p8 key, App Store Connect. Live sign-in is still off (`apple:false, emailOtp:false`). Cloudflare Email Sending is on hold under the no-paid-services rule. |

## Next

- **Core plan (owner, 2026-12-15): `docs/plan/core-plan.md`.** The Plastic, Kaya (gym) and Stōkt replacements are the floor. Built extras (territory, Traffic, the helix, goals) are kept and finished, each with its business reason. Only divisions, crews and the feed are paused. It adds a consistency pass to one core look (the halftone title screen and the helix go to glass) and an engineering flow (board, small PRs, CI, reviewer, weekly release). It waits on the owner's answers in its section 6.
- **Divisions, crews and the feed are paused (branch `claude/pause-extras`, not deployed):** hidden from climbers with the code kept (`apps/web/src/parked.ts`); `?extras=1` (stored in `vekt.extras`) or a build made with `VITE_EXTRAS_DEFAULT=1` brings them back, e2e builds have it on. It goes live with the next deploy.
- Motion plan steps 2 to 7 (`docs/motion-audit-2026-12-12.md`): one enter and exit for sheets, screen transitions, icon state changes, loading skeletons, clean-up, then the setter side. Not approved yet.
- Map gestures (#98): the owner tries both maps on a phone, and the twist gate (about 6°), momentum length and zoom limits get tuned from their notes. Left over: one slow frame as a twist starts, the setter wall page (`WallView3D`) still turns with buttons only, and the setter map opens cut off at the right edge.
- Feel the haptics from #92 on a real iPhone; the iOS app needs a new build first.
- Setter build, from the plan's build list (`docs/plan/screen-inventory.md`): step 1 is getting in (Google, then password; invite only), then the practice copy of the gym, then undo and bringing climbs back. Before the trial day: stop the copy from Plastic overwriting a day run in VEKT (gap G1), and a one-wall send test with the owner watching.
- Setter tool: the owner goes through the Plastic baseline and picks what to change. The setter-side branches #58–#66 are merged and can be deleted.
- Setter sign-in is on (Google, #95). Next: the owner signs in on the live site, adds the first setter, and the signed-in setter screens get checked on a phone.
- Rope walls still show V grades in the log sheet (`EntrySheet`) and climb screen.
- Reload guard's second retry: it can only be seen on the next deploy (pages from before 2026-12-07's deploy still run the old guard). On that deploy, check a stale tab recovers on its own.
- Offline + Try on a real phone in the gym: checked locally and in e2e with the network faked off, not on a phone losing signal.
- Check Crown the gym signed in on the live site: take a wall and see the capture moment (checked signed in locally only).
- Katy in the climber app: the Plastic sync skips rope walls, grades read V only, and there is no ropes map, so rope sets published from the setter tool don't reach climbers.
- Check signed-in You on a real phone: the DNA should replace the old helix.
- Feel the new pill buttons and the raised Crew/Individual switch on a real phone.
- Check signed in on the live site: the goal ring and streak, the Crew roster's highlighted row, the Settings switches.
- Owner calls from the pass: the tick moment's gauge numbers (kept as is).
- Decide whether ties at the top of the DNA should break by strand instead of naming the climber Compass.
