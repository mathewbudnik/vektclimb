# Audit 2026-12-21: climber flows (front end)

Reader: fe-climber. Read from code only. Nothing was run: no dev server, no tests, no browser. Every finding below is
"not verified in a browser"; line numbers are from this checkout (`apps/web/src/...`).

## What the live build is

`VITE_MAPFIRST_DEFAULT=1`, so `mapFirstOn()` is true. `router.tsx` `Shell` draws one `MapScreen` for `/` and for every
sheet path, outside the route outlet. The outlet is drawn only for paths that are not sheets. So on the live build:

- Live: `screens/Map.tsx` (map-first branch), `map/MapFirstHud.tsx`, `map/MapFirstLayer.tsx`, `map/hold/*` (petal menu,
  LogDock), `mapfirst/*`, `climbsheet/*`, `you/*`, `feed/glass/*` (session view, safety pages), `climber/SocialPages`,
  `gympage/GymSheetParts`, `settings/*` pages inside the Settings sheet, `inbox/Thread`, `lists/glass`, `projects/glass`,
  `design/sheetKit`, and the outlet pages `/onboarding`, `/welcome`, `/agree`, `/restore`, `/privacy`, `/terms`,
  `/link-kaya`, `/admin/reports`, `/spray/*`, not-found.
- Not reachable on the live build (code kept, switch off only): `screens/Profile|Settings|Inbox|Feed|Stack`,
  `projects/ProjectsScreen`, `lists/ListsScreen|ListPage`, `climb/ClimbScreen`, `sessions/SessionPage`,
  `climber/ClimberScreen`, `gympage/GymPage`, `screens/DeleteAccount` (the sheet takes `/settings/delete`),
  `map/WallSheet`, `map/GymSheet`, `log/LogList`, `log/TickMoment`, `map/hold/LogBar`, `replay/SinceLastVisit`,
  `filters/FilterSheet`, `missing/*`, `you/MapFirstAccount`. I checked the three ways into the old map UI:
  `selected` is a no-op in map-first (Map.tsx:150); `zonesOpen` can only be set from area markers, which `quiet`
  empties (GymMap.tsx:1138), and from the old tools; `logging` is the one leak (finding 19).
- Prototypes, not shipped: `lab/*`, `/mastery-proto`, `/dna-spike` (both DEV only), `docs/prototypes`. No live file
  imports from `lab/` (grep), so they do not sit in the main bundle. `/lab/world` and `/lab/halftone-map` have no DEV
  guard and open in production (finding 18).

## Flow map

How to read: screen, how you get there, how you get back, `/api` calls.

### The map (`/`)
- In: app open; any sheet closing; `/stack`, `/crew`, `/feed` (parked) redirect here; `/?log=true` redirects here.
- First visit, signed out, no gym stored: `WelcomeGate` replaces `/` with `/welcome`.
- Controls: gym pill top left (tap opens `/gym/$slug`, hold opens the gym switch menu); when zoomed in the pill names
  the wall being looked at and opens its zone card; setter switch (signed in); "Whole gym" button when off home; turn
  buttons with a mouse; dock: "Map layers" menu (Traffic, Territory if game on, Friends tonight, Mine, Projects) and
  "You" (`/you`); queue pill above the dock.
- Gestures: pan, pinch, twist; tap a wall or its name/count zooms to it; tap floor lets go; tap a climb mark opens
  `/climb/$id`; hold an unsent climb mark 220 ms opens the petal menu (Flash, Send, Try), release logs; hold a wall
  350 ms opens the zone card.
- After a flick log: LogDock replaces the dock for 6 s with Undo and "Add details" (posts now, opens `/climb/$id#rate`).
- States: loading (bundled floor + "still loading"), gym 404, no payload (offline notice with retry), no walls.
  With a payload and a failed refetch: walls dim, no words (finding 6).
- API: `GET /api/gyms/:slug`, `GET /api/me?gym=`, `GET /api/gyms/:slug/state` (game on only), `GET /api/me/sent?gym=`,
  `GET /api/me/climbs?gym=`, `GET /api/reports/mine`, `GET /api/gyms/:gym/popularity`, `/friends-tonight`,
  `GET /api/me/projects` (layers, on demand), `POST /api/log`, `POST /api/climbs/:id/tries`, push subscription calls.

### First-run gym question (`gym/GymFirstRun.tsx`)
- In: no gym stored, at most twice, after the welcome poster. Out: pick a gym or "Not now". API: `POST /api/me/home-gym`.

### Zone card (`climbsheet/ZoneCard.tsx`)
- In: hold a wall, or the place pill. Own history entry (`map/backLayers.ts`). Out: Back, Escape, tap off,
  "Show its climbs" (closes, camera glides). API: none (cached gym).

### Climb sheet (`/climb/$id`, `climbsheet/ClimbSheet.tsx`)
- In: tap a mark; rows in Projects, lists, sessions, a profile's sends; inbox "Open the climb"; "Add details"; links.
- Main: Log a send (tap; hold for Flash/Send), Project, Beta (if on); send line with Undo; stats (week, you, rating);
  rows Your attempts, Rate, Comments, Beta video, Other climbs on this wall; More: Add to a list, Share, Report.
- Pages pushed inside: attempts, take, comments (+ delete/report/block steps), others, beta, lists, report, senders,
  person, people, session. Back button in header and Escape pop one page.
- Out: Close, drag down, Escape at root, Back (router) to the map entry.
- States: loading header, "Not found", error with retry, offline copy from the cached gym payload, "taken down".
- API: `GET /api/climbs/:id`, `GET /api/gyms/:slug`, `GET /api/me/sent`, `GET /api/me/climbs`, popularity,
  `GET /api/beta/status`, `POST /api/log`, `PUT /api/climbs/:id/project`, `POST /api/climbs/:id/tries`,
  `GET/POST/DELETE /api/climbs/:id/comments` and `/api/climb-comments/:id`, `PUT /api/climbs/:id/rating`,
  `GET /api/climbs/:id/senders`, `GET /api/me/lists?climb=`, `POST /api/lists...`, `POST /api/reports`, `POST /api/blocks`.

### You sheet (`/you`, `/profile`; `you/SheetPages.tsx`, `you/ProfilePage.tsx`)
- In: dock "You". Signed out or unfinished: half height, one line, Sign in pill, Settings row.
- Main: header (name, gym, level if game on), three numbers, last 8 weeks, Climber DNA, rows Projects, Sessions,
  (Feed if extras), Inbox, Settings. Projects, Inbox, Settings and Feed replace `/you` with their own path.
- Pages pushed inside: Sessions, a session, a session's report/block steps.
- Out: Close, drag down, Escape, Back.
- API: `GET /api/me`, `/api/me/profile` (game on), `/api/me/progress`, `/api/me/sessions`, `/api/me/projects`,
  `/api/me/inbox?gym=`, `/api/me/dna`.

### Another climber (`/climber/$id`)
- In: a name on a session, comment, senders list, follow list. Pages: followers/following, a session, a climb.
- API: `GET /api/climbers/:id`, `/api/climbers/:id/followers|following`, `POST/DELETE /api/follows/:id`.

### Session sheet (`/session/$id`, `feed/glass/SessionView.tsx`)
- In: inbox comment "open session", links, a session row replacing itself after an edit. Pages: report/block.
- API: session detail, comments, reactions, `/api/sessions/:gym/:day/privacy`, ascent edit/delete.

### Projects and lists (`/projects`, `/lists`, `/lists/$id`; `mapfirst/sheets/ProjectsSheet.tsx`)
- In: You row; links. Pages inside: one list, report a list. A climb row switches gym if needed, then `/climb/$id`.
- API: `GET /api/me/projects`, `GET /api/me/lists`, `GET/PATCH/DELETE /api/lists/:id`, list items, `POST /api/reports`.

### Inbox (`/inbox`, `mapfirst/sheets/InboxSheet.tsx`)
- In: You row; push taps. Marks all read on open. Pages inside: a comment thread (session or climb) with reply box.
  Other rows navigate to their href (`/?wall=`, `/gym/...`, `/climber/...`); feed/crew/stack rows are not tappable.
- States: loading, error with retry, signed out, unfinished, empty.
- API: `GET /api/me/inbox?gym=`, `POST /api/me/inbox/seen`, session detail, climb comments, comment posts.

### Settings (`/settings`, `/settings/delete`; `mapfirst/sheets/SettingsSheet.tsx`)
- In: You row. Root groups: Account (name, email, height and reach, ink if game on, setter tools, delete, sign out),
  Map (territory fact, log menu side, accent), Notifications, Privacy and safety (two switches, blocked, following,
  your data, Apple Health in the app), About and legal.
- Pages inside: name, body, delete, ink, petal, accent, notifications, blocked, following, data, health, privacy, terms.
- API: `/api/me`, `/api/auth/get-session`, `POST /api/me/profile`, `/api/me/ink`, `/api/me/privacy`, private account,
  `/api/blocks`, `/api/me/following`, `/api/me/export*`, `/api/me/imports*`, `POST /api/me/delete`,
  `POST /api/auth/sign-out`, push calls, setter `me`.

### Gym sheet (`/gym/$slug`)
- In: gym pill tap. Title switches gym (menu). Body: numbers, grade spread, spray walls (signed in), recent sets,
  hours, last reset per wall (tap glides the map for the gym on the map), follow row.
- API: `GET /api/gyms/:slug` (payload and page), spray list, `PUT follow`.

### Outlet pages
- `/welcome`: poster. Get started and "I have an account" to `/onboarding`; skip to `/`.
- `/onboarding`: gym step (if none stored), sign in (Google redirect, email code, native Apple/Google, test sign-in),
  profile (name, birth year, terms). Ends with a replace to `?next=` or `/`. Close top right.
  API: `/api/auth/*`, `POST /api/me/profile`, `POST /api/me/home-gym`.
- `/agree`: gate when terms not accepted. One button. API: `POST /api/me/terms`.
- `/restore`: gate for a deleted account. Restore or keep deleted (signs out). API: `POST /api/me/restore`, sign-out.
- `/privacy`, `/terms`, `/link-kaya`, not found: plain page with a glass Back (history back, or the map).
- `/spray/*`: another reader's area. Reached from the gym sheet's spray rows.

### Gates (router.tsx)
DeletedGate -> `/restore`; NameResetGate -> `/onboarding`; TermsGate -> `/agree`; WelcomeGate -> `/welcome`.

## Findings

Severity as defined in the brief. "defect" = fixable without changing look or flow; "design-choice" = owner decides.

### fe-climber-1 (high, design-choice) Pages pushed inside a sheet are not in history
- Where: `you/SheetPages.tsx:91` (push is local state), `settings/sheetStack.tsx:17` (usePageStack),
  `mapfirst/sheets/ProjectsSheet.tsx:35`, `climbsheet/ClimbSheet.tsx:189`; `native/backButton.ts:12` calls
  `window.history.back()`. This is the written contract today (`mapfirst/README.md`: sub-pages are pushed "not through
  the router"), so changing it is the owner's call; the effect on Android is why it is rated high.
- Scenario A (Android): You > Settings > Notifications, press the phone's Back. The router goes back one entry, which
  is the map. The whole Settings sheet closes instead of going back to the Settings list. Same for You > Sessions > a
  session, a list inside Projects, a thread inside Inbox, any page inside the climb sheet. Browser Back and the iOS
  edge swipe in a browser do the same.
- Scenario B (all platforms): Projects > a list > tap a climb. The climb sheet opens at `/climb/x`. Back returns to
  `/projects`, which mounts fresh on the Projects root, not the list. Same for You > Sessions > session > a climber,
  and Inbox > thread > "Open the session".
- Fix: give each pushed page a history entry with the existing `useBackLayers(level, onPop)` (the zone card already
  uses it), called with the stack depth in SheetPages, usePageStack, ProjectsSheet and ClimbSheet. `SheetHost.close`
  already computes steps from the router index, so it keeps landing on the map. For B, keep the stack in
  `history.state` of the sheet's entry, or accept it once A is fixed.

### fe-climber-2 (medium, defect) Sign-out leaves the last player's data in memory, and keys are not per player
- Where: `mapfirst/sheets/SettingsSheet.tsx:254` (sign-out removes only the email query and refreshes `me`),
  `session.ts:14-18` (a 401 removes only my-climbs, projects, spray), keys `['profile']`, `['sessions']`, `['weeks']`,
  `['inbox', gym]`, `['sent', gym]`, `['progress']`, `['lists']` carry no user id; `screens/Map.tsx:492-495`
  (`sentOnMap` uses `sent.data` with no signed-in check, while the filter two lines below does check).
- Scenario: A signs out in Settings. The map still draws A's sent marks (a disabled query keeps returning its cached
  data, and `mapLog.localSent` is never cleared). B then signs in with an email code or the native Apple/Google sheet
  (no page reload): B's You sheet, Sessions and Inbox first paint A's cached rows, and keep them if B's fetch fails.
- Fix: on sign-out, on delete, and whenever `me.data.id` changes, clear every query except `['gym', *]` and
  `['auth-providers']` (or `qc.clear()` then refetch `me`); guard `sentOnMap` with `signedIn`; reset the map log's
  `localSent` on a player change.

### fe-climber-3 (medium, defect) One failed `/api/me` makes a signed-in climber look signed out
- Where: `session.ts:36` (`retry: false`), `screens/Map.tsx:421` (`canLog: null` so a hold does nothing, no message),
  `climbsheet/ClimbSheet.tsx:300` ("Sign in to log climbs"), `log/useLogQueue.tsx:315` (`blocked = 'signin'`
  whenever there is no data, error included), `screens/Onboarding.tsx` (`!me.data` shows the sign-in form).
- Scenario: the app opens on weak gym signal; `/api/gyms` gets through (it retries once) but `/api/me` times out or
  returns 500. Holding a climb does nothing. The climb sheet says "Sign in to log climbs". The queue pill says
  "Sign in to sync". Staying on the map or holding climbs does not retry; it retries only when a new sheet mounts,
  the window regains focus or the network comes back.
- Fix: retry `/api/me` two or three times with backoff on network and 5xx errors (never on 401); in the three places
  above treat `me.isError` as "Couldn't reach VEKT" with a retry, not as signed out.

### fe-climber-4 (medium, defect) A send logged in the climb sheet while offline is forgotten when the sheet closes
- Where: `climbsheet/ClimbSheet.tsx:245-275` (the sheet has its own `useMapLog` controller; "sent" comes from the
  server list, the map's `sentHere`, this controller's `localSent`, or a held record), `map/hold/useMapLog.ts:125`
  (the held record is cleared once the send is queued).
- Scenario: no signal. Open a climb, tap Log a send. The line reads "Saved on this phone". Close the sheet. The mark
  on the map is not ticked. Open the climb again: the tile reads "Log a send" again. Tapping it queues a second send
  for the same climb (the server will file it as a repeat). The flick log on the map does not have this problem while
  the map stays mounted, because the map's own controller keeps `localSent`.
- Fix: one source for "sent on this phone": add the climb ids of the player's rows in the log queue
  (`logQueue.pending()`, filtered by user and gym) to the sent set used by the map and the climb sheet; or have the
  climb sheet log through the map's controller (pass `logSend`/`undo`/`bar` down through SheetHost).

### fe-climber-5 (medium, defect) A saved filter still hides climbs, and map-first has no filter control
- Where: `screens/Map.tsx:498-513` (`useClimbFilter(slug)` feeds `shown` in map-first too); the only openers of the
  filter sheet are the old tools (`Map.tsx:782`, inside `!mapFirst`) and the old Log list (`Map.tsx:862`).
- Scenario: a tester who set "V4 to V6" or "Unsent" before the 2026-12-15 switch opens the app. Only those climbs
  draw on the map and in zone rows. No control shows a filter is on and none clears it. Clearing site data is the
  only way out.
- Fix (no look change): in map-first use the cleared filter (`cleared(storedFilter)`) for `shown`. Owner's choice
  instead: bring a filter control into the dock or layers menu.

### fe-climber-6 (medium, design-choice) Offline with a map already loaded: the walls dim and nothing says why
- Where: `screens/Map.tsx:598-605` (comment: "Map-first has no offline notice yet"), `map/GymMap.tsx:1396`
  (`stale` sets the walls to 45 % opacity).
- Scenario: signal drops and a refetch fails. The whole map goes dim. No words, no retry. It comes back by itself on
  reconnect or focus.
- Fix: a quiet glass pill in the queue pill's place ("Offline. Showing the map from 6:12 PM" + Retry), or drop the dim.

### fe-climber-7 (medium, defect) No error boundary and no styled error page; a failed sheet chunk stays failed
- Where: `main.tsx` (no boundary), `router.tsx:365` (`createRouter` with no `defaultErrorComponent`),
  `mapfirst/registry.ts:25` (`React.lazy` under `Suspense fallback={null}` in `SheetHost.tsx:131`).
- Scenario A: any throw while rendering (a sheet reading a field a response lacks, for instance) is caught by the
  router's root boundary, which replaces the whole app, map included, with TanStack's default unstyled error text.
  There is no Reload button and no way back.
- Scenario B: the app loads, signal drops before the idle warm-up fetches the sheet chunks, the climber taps You.
  `lazy` caches the rejected import, so that sheet throws on every open until a full reload, and A applies.
  The commoner trigger is a tab or installed web app left open across a deploy: the old chunk names are gone, and
  `public/sw.js` caches nothing (its first line says so). Route chunks reload themselves once in that case
  (lazyRouteComponent); the registry's sheets and their inner dynamic imports do not.
- Fix: set `defaultErrorComponent` to a PlainPage with "Reload" and "Open the map"; wrap `RouteSheet` in a small
  error boundary keyed by the sheet key that shows "Couldn't open this. Try again" inside a GlassSheet; make the
  registry's loader retry (build a new `lazy` after a failed `warm`). Also listen for `vite:preloadError` and reload once.

### fe-climber-8 (medium, defect) Report and Block on a session inside the climb sheet open the session again instead
- Where: `climbsheet/ClimbSheet.tsx:363` and `:625`. `SessionHead`/`SessionBody` call `onSafety({kind, id, step})`
  (`feed/glass/SessionView.tsx:90, 476-477`); the climb sheet ignores the argument and navigates to `/session/$id`.
- Scenario: climb sheet > Who sent it > a person > a session > More > Report (or Block, or Report on a comment).
  The climb sheet is replaced by the session sheet showing the same session. No report form opens; the climber has to
  find More > Report a second time.
- Fix: add a `safety` page to the climb sheet's `Sub` union and push it (SafetyBody and safetyHead are already
  imported by SheetPages), or navigate with the step in the address and have SessionSheet open on it.

### fe-climber-9 (medium, design-choice) The terms gate and the name-reset step have no way to sign out or delete
- Where: `legal/Legal.tsx:99` (one button, `back={false}`), `router.tsx:135` (every path but five redirects
  to `/agree`, `/settings` included), `screens/Onboarding.tsx:682` (name reset: `closable = false`).
- Scenario: a climber who does not want the new terms, or whose name was removed, cannot sign out, export or delete
  the account from inside the app. The only exits are agreeing or clearing cookies.
- Fix: a quiet "Sign out" pill on both; consider letting `/settings/delete` through the terms gate.

### fe-climber-10 (medium, design-choice) "A climb is missing" cannot be reached on the live build
- Where: `missing/MissingClimbLink.tsx` is used only by `climb/ClimbScreen.tsx:515` (the old climb page).
- Scenario: a climber sees a climb on the wall that is not on the map. Nothing in the map-first app offers a report.
- Fix: a row in the zone card or under "Other climbs on this wall" in the climb sheet that opens MissingClimbSheet.

### fe-climber-11 (low, defect) You sheet reads a failed load as zero
- Where: `you/ProfilePage.tsx:218` (`progress`, `sessions`, `projects` errors are not read on the main page).
- Scenario: `/api/me/sessions` fails. "Sends this month" shows a dash for good, the chart shows eight empty weeks and
  "0 this week". No retry. The Sessions page inside does show a retry.
- Fix: when `sessions.isError` or `progress.isError`, show the existing `Retry` part in place of the numbers/chart.

### fe-climber-12 (low, defect) Switching gym in the gym sheet pushes history; Back shows the old gym's sheet over the new gym's map
- Where: `gym/GymPicker.tsx:38-39` (`setGym(next)` then a pushing navigate).
- Scenario: gym sheet at Silver Street > title > Memorial. Back: the sheet says Silver Street, the map is Memorial,
  and the wall rows are no longer tappable (`route.slug !== slug`).
- Fix: `replace: true` on that navigate.

### fe-climber-13 (low, defect) An open sheet does not follow a window resize or rotation
- Where: `design/sheetKit.tsx:150-151` (`vh` read from `window.innerHeight` during render; no resize listener).
- Scenario: a sheet is open; the browser window is made shorter, the phone is rotated, or an Android keyboard shrinks
  the web view. The sheet keeps its old pixel height until something re-renders it; at full height its header and
  Close can sit above the screen.
- Fix: keep `vh` in state updated from `resize` (and `visualViewport` resize), then re-target the spring.

### fe-climber-14 (low, defect) Escape while typing a comment closes the page and drops the draft
- Where: `mapfirst/SheetHost.tsx:120-124`, `climbsheet/ClimbSheet.tsx:349-354`, `you/SheetPages.tsx:113-122`,
  `settings/sheetStack.tsx:38-43`: none checks whether focus is in a text field or an IME composition is open.
- Scenario: desktop, typing in the climb comments box or an inbox reply; Escape (also used to cancel IME input) pops
  the page or closes the sheet and the text is gone.
- Fix: in those handlers, when `e.isComposing` return; when the target is a textarea/input with text, blur it first
  and only close on the next Escape.

### fe-climber-15 (low, defect) Close on onboarding and "skip" on the poster push the map, so Back returns to them
- Where: `screens/Onboarding.tsx:763` (`<Link to="/">`), `screens/Welcome.tsx:177`.
- Scenario: hold a climb signed out > "Sign in" > Close. Android Back from the map goes to onboarding again; after
  the poster's skip, Back shows the poster again instead of leaving the app.
- Fix: `replace` on those three links.

### fe-climber-16 (low, defect) Opening Terms or Privacy during sign-up loses what was typed
- Where: `legal/Legal.tsx:63` (router links to `/terms`, `/privacy`), used on the sign-in and profile steps.
- Scenario: type a name and birth year, tap Terms, press Back: the profile step remounts empty. On the email step the
  code entry is gone and a new code has to be sent.
- Fix: open the two documents in an in-page sheet on onboarding (the Settings sheet already has `LegalBody inSheet`),
  or keep the fields in sessionStorage.

### fe-climber-17 (low, defect) Every sheet path still downloads an old page's chunk that is never drawn
- Where: `router.tsx:33-43` and the routes at 262-282: `/profile`, `/climb/$id`, `/session/$id`, `/climber/$id`,
  `/inbox`, `/projects`, `/lists`, `/lists/$id`, `/gym/$slug`, `/settings`, `/settings/delete` keep their
  `lazyRouteComponent`. As I understand the router (not confirmed in its source), it loads the matched route's
  component chunk during navigation and on intent preload, but the shell does not render the outlet on these paths.
- Scenario: first tap on a climb fetches the old ClimbScreen chunk on the gym's signal for nothing; same for each sheet.
- Fix: when `mapFirstOn()`, register those routes with `component: () => null`.

### fe-climber-18 (low, defect) Lab prototypes open in production
- Where: `router.tsx:351-352`: `/lab/world` and `/lab/halftone-map` have no `import.meta.env.DEV` guard (the three
  routes around them do). They are lazy chunks, so no bundle cost until opened.
- Fix: the same DEV guard.

### fe-climber-19 (low, defect) `?log=true` on a sheet path hides the map's controls
- Where: `screens/Map.tsx:204` reads `log` from any path; the redirect that drops it runs only on `/`
  (`router.tsx:214-218`). With `logging` true the HUD is not drawn (`Map.tsx:968-969`) and the old Log list is.
- Scenario: an old link or typed address such as `/you?log=true`. Under the You sheet the map has the old Log list
  and no dock; closing the sheet by Back to an entry that still carries the param keeps it that way.
- Fix: `const logging = !mapFirst && ...`.

### fe-climber-20 (medium, defect) A send deleted in Sessions still reads "sent" on the map and cannot be logged again
- Where: `map/hold/useMapLog.ts:88` and `:130` (`localSent` only loses an id on Undo or a failed post),
  `screens/Map.tsx:492-495` (`sentOnMap` = server list plus `localSent`), `climbsheet/ClimbSheet.tsx:249`
  (`sentHere` from the map feeds `isSent`), `map/GymMap.tsx:778` (a sent mark takes no hold).
- Scenario: flick-log the wrong climb and miss the 6 s Undo. Open You > Sessions > the session > Delete the send. The
  server lists refresh, but the map's controller still has the climb in `localSent` (the map never unmounts in
  map-first). The mark stays ticked, holding it opens no menu, and its sheet's tile reads "Sent", so the climb
  cannot be logged again until the app is reloaded.
- Fix: drop an id from `localSent` once its send has synced and the sent list has refetched (the server list is then
  the truth), or clear `localSent` whenever `['sent', gym]` gets new data.

### fe-climber-21 (medium, defect) A sign-out that fails still closes Settings as if it worked
- Where: `mapfirst/sheets/SettingsSheet.tsx:248-258`: `try { await signOut() } finally { ...; onSignedOut() }`, no catch.
- Scenario: no signal (or a 5xx). Tap Sign out. The row says "Signing out", then the sheet closes with no message.
  The session cookie is still valid, so the next person on a shared phone is signed in as the first. The rejection
  is also unhandled.
- Fix: catch the error, keep the sheet open and show "Couldn't sign out. Try again." (the Restore screen already
  does this for its sign-out); only call `onSignedOut` on success.

### fe-climber-22 (low, design-choice) Deleting your comment on a session has no confirm; on a climb it has one
- Where: `feed/glass/SessionView.tsx:465-470` (menu pick deletes at once) vs `climbsheet/pages.tsx` DeleteStep
  ("This can't be undone", Delete / Keep).
- Scenario: a slip in the comment menu on a session deletes the comment for good.
- Fix: the same confirm step, pushed as a page (SheetPages already pushes safety steps).

## Checked and found fine (so nobody repeats it)
- Double submit on log: the tile's second tap sees `isSent` (state flushes between clicks), held sends are keyed by
  clientId and the server dedupes; a held send posts on dismiss, page hide, unmount, gym or player change.
- Flash offered before tries load: the server recomputes flash from its own tries (`worker routes/log.ts:363-366`).
- A hold on a sent mark opens no menu (`GymMap.tsx:778`), so the petal menu cannot double-log a sent climb.
- Tries and project toggles roll back by inverse patch (`projects/useClimbState.ts`); follow, gym follow and the
  settings switches revert on error.
- Zone hold vs climb hold vs pan: separate targets (`useZoneHold.heldWall` skips chips), movement cancels both.
- Listeners and timers in the live files I read all have cleanups (SheetHost, useZoneHold, SheetPages, sheetStack,
  sheetGestures, useMapLog, Map.tsx HUD backstop and toast).
- Area markers cannot open the old gym sheet in map-first (`quiet`).
- Sheet opened by direct link gets a map entry put under it; closing lands on the map.
- Escape is not handled twice: the sheets' own handlers mark the key handled before the host's window listener.
- Add to a list, ascent edit/delete, session comment post: busy guards and error lines are present.

## Smaller things not in the list (dropped, about 6)
- After sign-in from a sheet, history holds the sheet twice, so the first Back does nothing visible.
- Zone card > climb leaves a spare map entry (one dead Back).
- Reload on a sheet path, then Close, then Back reopens an older sheet (module `mapAt` is lost on reload).
- `GlassBack` uses `window.history.length`, which counts entries from before the app.
- Gym sheet says "Loading the gym page" for good while `/api/me` is in error (covered by finding 3).
- "Discard" for another player's queued sends deletes them on one tap with no confirm.

## Not covered
- `spray/*`, `setter/*`, `tv/*`, worker code (other readers).
- Not read: `climbsheet/forms.tsx`, `settings/AccountPages.tsx` Name and Body pages, `settings/PrivacyPages.tsx`,
  `settings/NotificationsPage.tsx`, `projects/glass/ProjectsBody.tsx`, `lists/glass/ListView.tsx`.
- `map/GymMap.tsx` and `map/useCamera.ts` gesture internals, `profile/dna` and `profile/helix`, `beta/*`,
  `safety/ImportCsvView`, `settings/NotificationsPage`, `push/*`, `health/*` beyond a skim, `feed/glass/SessionView`
  and `FeedSheet` beyond the parts named above, `lists/glass/ListView`, `projects/glass/ProjectsBody`.
- Nothing was run, so motion, layout at 390 px and real gesture clashes are not judged here.
