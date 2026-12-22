# Where VEKT stands: older deploys

Moved out of STATUS.md on 2026-12-21 as written then. Newest first; what is live now is in [STATUS.md](STATUS.md).

The deploy before it, `e4983a53` on 2026-12-20 (version `bc906d16`, no migration): the phone wall page with climbs to swipe and a check on each finished one (#225), who sent it and climber pages (#223), and the privacy line for it with new terms, so everyone agrees again (#226; owner: "Add line, deploy"). Silver Street's setter side is view-only on live, so its wall page has no Mark complete button there. Checked signed out at 390 and 1280 px; agreeing as a returning climber only on a local copy; not tried on a real phone.

The deploy before it, `094c1225` on 2026-12-20 (version `54049e2e`, worker only, no migration): the copy from Plastic now carries grade, color and place changes to climbs still up (#221), at both gyms; a climb Plastic has no grade for keeps VEKT's. Its first run on real data, the 12:05 pm read on 2026-12-20, edited 154 of Silver Street's 289 climbs: four grades (one at Zone 13, three at Zone 12), 13 climbs moved more than 2 map units (Zones 12 to 14), and the rest the same colour stored once instead of twice or a spot about 1 unit off. No climb was added or lost. Memorial's first run is due about 2:05 pm.

The deploy before it, `7085e847` on 2026-12-19 (version `38985725`, web only, no migration): two bugs found while filming the setting day (#218). Pressing Publish while someone still has boulders to set no longer leaves the question up after they finish. A tapped wall showing less than half its climbs opens with the smallest turn that shows two in three, never past a quarter turn (Comp Wall 15 opened edge-on on phones). Checked on vektclimb.com signed out at 390 and 1280 px: Comp Wall 15 shows 8 of 8 climbs. The Publish fix was run with three setters on a local copy, not on live. Not checked on a real phone; not in TestFlight build 8.

Before that, `1ecab751` on 2026-12-19 (version `e206d7fb`, web only, no migration): a climb you've sent opens again from the map, and a hold never turns the page blue (#215). On vektclimb.com the four new tests pass with a pretend sign-in at 390 and 1280 px; signed out, the map loads and a climb opens, with no errors beyond the signed-out 401. Not checked with a real signed-in account or on a real iPhone.

Before that, `873be4e3` on 2026-12-19 (version `23168b6f`, migration 0081 applied): the setting day on the map (#214). A setter taps the first and last climb coming down, strips them, takes a section, sets each boulder's grade then color, and publishes; everything before Publish can be undone, and old plans are reset on the same map. Today's Assignment screen at boulder gyms is the new one; other dates and `?board=1` keep the old board. Tag colors are the Lime set. It also brought the smooth, soft motion (#211) to the site. Design: [docs/plan/setting-day.md](plan/setting-day.md). Checked on vektclimb.com signed out only, at 390 and 1280 px (the map opens, setter pages ask for sign-in); the full setting day was run on staging, not on live. Not checked: a real phone, the 4 pm reminder on screen, tag printing. A day run this way can't be sent to Plastic yet.

The one before that, `917bc375` on 2026-12-19 (version `58ed2fa7`): the Territory view and the calmer close-up (#206), and sheets and menus that open with far less redrawing (#205). Territory is a row in Map layers where the game is on (Silver Street): held walls take their holder's ink, a thin bar shows each climber's share of the gym, and its names fade after 4 seconds. Zoomed in, climbs on the other walls are dimmed and the top button says the wall and its climbs. The eight inks have new colours under the same stored ids. Checked on vektclimb.com signed out in Chromium, at 390 px (touch) and 1280 px: no errors beyond the signed-out 401. Not checked signed in on live or on a real iPhone. Both are in TestFlight build 6. Open: in WebKit under automation the signed-in map freezes unless notifications or service workers are off, before this change too; cause not found. At phone width with a mouse, the turn button covers the third name on the bar.

The deploy before it, `d7b9d581` on 2026-12-19 (version `dfc59413`): the dock turns into the log, also over an open sheet (#196, #197). On vektclimb.com the map opens signed out at 390 and 1280 px with no errors beyond the signed-out 401, and the log's 10 browser tests pass at both sizes with mocked data; not checked signed in with a real account or on a phone. Earlier the same day, `583666ac` (version `0a0f1de9`) added the iPhone app's Google client ID to the server (#198).

The deploy before those, `12b2660b` on 2026-12-18 (version `541fdc9f`): the pink welcome and sign-up screens and the matching phone launch screens (#194, the owner's picks), with the pink 3D side back on the VEKT word. Checked signed out on vektclimb.com in Chromium at 390 px and 1280 px (Get started opens sign-up, no sideways overflow, console shows only the signed-out 401); not checked on a real iPhone. The same screens are in TestFlight build 3, uploaded 2026-12-18 from the local branch `claude/ios-testflight`.

The deploy before it, `3a8dc144` on 2026-12-18 (version `24a24588`): starting a plan leaves the old climbs up, and a plan can be reset (#192, owner: "Label, climbs stay"). Climbers see "Being set" on a wall planned for today; Publish is what swaps the climbs. The setter day menu has Reset plan; a wall stripped with nothing published since gets its old set back (head setters only). Two publishes of one set can no longer both run. Checked live signed out at 390 and 1280 px; the signed-in setter menu was checked on a local copy only, and not on a real phone. Hummingbird 7 and 8 were still stripped at deploy time (15 and 12 climbs, all restorable): the owner resets them.

Before that, `603ad172` on 2026-12-18 (version `7e8f28b0`): Traffic heat blends round the walls with no hard cuts (#190, owner-approved). Heat walks out across the floor from the busy climbs and round the walls, so a little shows just behind a busy wall's free end and just past the Arch's zone, fading out within about one wall height; gaps inside Hummingbird and Geo stay dark. Heat dots no longer print on the Arch, and logging a send no longer rebuilds the Traffic heat. Checked signed out on vektclimb.com with Traffic on and that week's real sends (5 climbs), in WebKit at 390 px and Chromium at 1280 px: no page errors, no sideways overflow. Not checked: a real phone (building the heat takes longer than before, so turning Traffic on may hitch), and the Mine layer (needs sign-in).

Before that, `5dcf81f2` on 2026-12-18 (version `c0c1ecff`): the C2 Traffic heat (#186, the owner's pick). Heat is a floor band at the foot of each climbing face, reaching further out where a zone is busy, a round patch at the Arch, and never behind a wall or in the gaps inside Hummingbird and Geo; only the busiest fifth of the gym's climbs show heat (`HOT_SHARE` in `apps/web/src/map/mapLayers.ts`), so a busy week lights a few hotspots, not every wall; on a quiet week a single send gives a short full-width band (this replaces #156's wall-hugging heat). Checked signed out on vektclimb.com with Traffic on, in WebKit at 390 px and Chromium at 1280 px: no page errors, no sideways overflow; not checked on a real iPhone, and draw cost was only measured on a Mac.

Before that, `31e425ad` on 2026-12-17 (version `4e7be9ad`): the setter corner controls (#178, the owner's pick). The setter map has corner buttons and pink as its one accent; tapping a wall selects only your own next empty spot; placed boulders on an open zone always show, drawn smaller when the zone is framed whole on a phone; a refused pick keeps its red ring. It also brought in the work of #172–#174, which were closed. Known gap: a setter who already holds a section on a wall can't take a second section on that wall. Checked against a local mock in WebKit at 390 px and Chromium at 1280 px; on vektclimb.com only the signed-out map was checked (WebKit and Chromium at 390 px, no page errors, no sideways overflow), since the setter side needs a setter sign-in; not checked on a real iPhone.

Before that, `7ddac2aa` on 2026-12-17 (version `b633e2e6`): two setter fixes. Placed boulders no longer vanish: taking a new section gives back only your empty sections, tapping "You" on a section with boulders asks first, a quick second tap or a colour-first tap keeps its chip, and a slot another setter just took retries the next one (#181). The zone wall page now pans with one finger, pinches and twists with two, has a "Whole wall" button and fades out at its edges, and no longer scrolls or zooms the page (#180); the iOS app also stops its back swipe, but only once a new iOS build ships. Checked against a local mock in WebKit and Chromium; on vektclimb.com only the signed-out map was checked (WebKit and Chromium at 390 px, no page errors), since the setter side needs a setter sign-in; not checked on a real iPhone.

Before that again, `c78b898f` on 2026-12-17 (version `02cbac29`): pinch and pan follow the fingers without the marks drifting or jumping when the map settles, and the Traffic heat edge no longer shows mid-pan (#177). Checked on vektclimb.com in WebKit and Chromium at 390 px (zoom in and drag on Hummingbird: no page errors, no sideways overflow); not checked on a real iPhone.

Earlier, `375348be` on 2026-12-17 (version `c22dace9`): marks, wall names, counts and the Traffic heat stay on screen and move with the map while it turns, then settle, on the climber and setter maps (#175). Checked on vektclimb.com in WebKit at 390 px (turn button: wall names stay up mid-turn, no page errors, no sideways overflow); not checked on a real iPhone.

Earlier that day, `0fca86fc` on 2026-12-17 (version `6e1aa26c`): Safari no longer zooms the app by accident; double-tap zoom is off and form fields are 16 px (#168). Checked on vektclimb.com in Chromium and WebKit at 390 px; not checked on a real iPhone.

Earlier the same day, `9d7168b6` (version `0884a9fa`): tapping a zone on the climber map lifts it, dims the rest and shows only its climbs until a floor tap, Esc, Whole gym or zooming out (#139); the pink halftone app icon on web, iOS, Apple Watch and Android (#166); the petal flick (#164); spray foot presets keep their order (#161); the iOS and Android builds open the map-first app (#163, app stores not updated); staging notes (#152). Checked signed out on vektclimb.com at 390 px and 1280 px (zone focus on Hummingbird 10 and 7, Whole gym zooms back out); console shows only the signed-out 401 from `/api/me`.

Earlier, `0fd6e7a9` on 2026-12-16 (version `fdafb3e3`): the setter "map is the board" setting day (#153, now the setter side on live), Apple-style motion rules with sturdier sheets (#158), and on the climber and setter maps turn buttons with a mouse or trackpad, a steadier two-finger sideways swipe to turn, and a Setter / Climber switch top left for registered setters (#159). Checked signed out on vektclimb.com at 390 px and desktop (turn buttons turn 45°, hidden on a touch phone); the setter side was checked against staging data, not on live (needs a setter sign-in). Before that: `main` at `cf992fc4`, deployed 2026-12-16 (version `6de2214b`): the live map tweaks (#156: climb counts, "Being reset" walls, wall-hugging Traffic, wall tops that stay on the wall, the opening view fits every wall, a one-tap gym sheet with a grade spread) and the signed-out onboarding fixes (#154). Checked signed out on vektclimb.com at 390 px and desktop. Before that: `main` at `3ec5e3d1`, deployed 2026-12-16 overnight (version `7abc6d8f`). Since the 12-15 deploy it adds: the climb page as plain rows (#110), setter glass buttons (#131), glass that tips toward the finger and Traffic (#130), the map's Plastic-style padded floor and steady marks (#137), Send to Plastic, owner only (#138, its own deploy `5e3cd544`), the desktop map opening on the gym view (#142), and divisions, crews and the feed paused for climbers (#144; `?extras=1` brings them back). Notes: `docs/overnight/2026-12-16-cohesion.md`.

Earlier, `ef9377be` on 2026-12-15 (version `379f385f`). That deploy made the map-first app the default for every climber (#128): the live build is made with `VITE_MAPFIRST_DEFAULT=1`, and `?mapfirst=0` now stores an opt-out that sticks. The one before it (`52009da5`, version `edb6794d`, same day) brought the map-first climber app and the liquid-glass restyle (#126, below). The one before it (`420c8d91`, version `1533253f`, 2026-12-13) brought everything under "Deployed 2026-12-13" and turned the territory game on at Silver Street (#107); the one before that (`721d1044`, version `715360ad`) brought the setter map's wall colours (#108) and the docs PR #106; the one before it (`d34dd79e`, version `bccee96c`) brought the wall colours (#105) and the docs PR #104; the one before that (`e599f125`, version `1af9c91c`) brought the twist-start change (#103) and the docs PR #102; the one before that (`1df7ae49`, version `61ea34fc`) brought the territory-core work (#91), the `CLAUDE.md` rewrite (#99) and the docs PRs #97, #100 and #101. Every migration in `apps/worker/migrations/` is applied on the live database, up to 0079. 0042 stays off `main` for the setter history import. Production runs with `GAME_OFF_GYMS="memorial,katy"`, so the territory game is on at Silver Street only (owner, 2026-12-13). To turn it off again, set `"*"` back in `apps/worker/wrangler.jsonc` and deploy.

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
- **App icon (2026-12-17, owner's pick "Finer dots"; replaces the indigo tick of 2026-12-06):** the white 3D launch tick with solid pink sides on deep aubergine, over a halftone of pink dots that glows where the tick casts its shadow, the welcome poster's dot screen. One script renders every size: `node tools/render-icons.mjs` (web, iOS, Apple Watch and Android; the Android app had still shown Capacitor's default icon). The favicon stays flat (`apps/web/public/favicon.svg`) as dots blur below about 100 px. The welcome and sign-up photos (aubergine dots on magenta) and the iOS and Android launch screens match it since 2026-12-18, the owner's picks (`tools/halftone-photo.py`, `tools/render-launch.mjs`); checked in the iPhone simulator, not on an Android device. Phones that already added VEKT keep the old icon until it's re-added.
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
- **e2e (PR #27):** the signed-in mock answers climbs, projects and progress, and the theme checks use the pass colours. Pick the port with `E2E_PORT` (default 4173); a server already on it is only reused with `E2E_REUSE=1`.
