# Fix brief C1-climber-4

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## fe-climber-5 (medium, effort S)
**A saved climb filter still hides climbs, and map-first has no filter control to see or clear it**

- File: `apps/web/src/screens/Map.tsx:498`
- What goes wrong: A tester who set 'V4 to V6' or 'Unsent' before the 2026-12-15 switch to map-first opens the app. useClimbFilter(slug) still feeds shown, so only those climbs draw on the map and in zone rows. The only openers of the filter sheet are the old tools (Map.tsx:782, inside !mapFirst) and the old Log list (Map.tsx:862). Nothing shows a filter is on and nothing clears it short of clearing site data.
- Suggested fix: Without changing the look: in map-first pass cleared(storedFilter) to effectiveFilter so nothing is narrowed. If the owner wants filters on the map-first map, that is a new control (dock or layers menu) and their choice.
- Second reader's note: Traced. The filter is read from localStorage per gym (filters/climbFilter.ts:111-118) and still feeds shown (Map.tsx:498-510), which goes to GymMap and MapFirstLayer (Map.tsx:754; MapFirstLayer.tsx:60). The only openers of FilterSheet are FilterButton inside the !mapFirst tools (Map.tsx:780-782) and LogList's onFilters (Map.tsx:862), which draws only when logging. The filter shipped 2026-12-09, before the switch. Extra: the stray Log list from finding 19 (/you?log=true) has onFilter, so a filter can still be set on the live build too. Affects few people, but for them climbs vanish with no clue; medium is fair.

## fe-climber-3 (medium, effort S)
**One failed /api/me makes a signed-in climber look signed out**

- File: `apps/web/src/session.ts:36`
- What goes wrong: The app opens on weak gym signal. /api/gyms gets through (it retries once) but /api/me times out or returns 500, and useMe has retry: false. Holding a climb then does nothing with no message (screens/Map.tsx:421 canLog null). The climb sheet says 'Sign in to log climbs' (climbsheet/ClimbSheet.tsx:300). The queue pill says 'Sign in to sync' (log/useLogQueue.tsx:315 treats no data as signed out). /onboarding shows the sign-in form. Staying on the map does not retry; only a new sheet mounting, window focus or reconnect does.
- Suggested fix: Retry /api/me two or three times with backoff on network and 5xx errors, never on 401. In the hold menu, the climb sheet's blocked note and the queue's blocked state, treat me.isError as 'Couldn't reach VEKT' with a retry instead of signed out.
- Second reader's note: Traced. useMe has retry:false (session.ts:36). With me.data undefined, Map.tsx:421 gives canLog null and useHoldMenu.ts:81 returns silently. ClimbSheet.tsx:239 sets signedIn=false so blocked() shows 'Sign in to log climbs' (line 300). useLogQueue.tsx:315 checks only isPending, so an errored me reads as 'signin'. Onboarding.tsx:675 falls to the SignIn form on !me.data. Nothing on the map refetches me except TanStack's default focus, reconnect or a new observer mounting.

## be-perf-10 (low, effort S)
**The map's gym query has no staleTime, so the full gym payload is refetched every time the app regains focus**

- File: `apps/web/src/screens/Map.tsx:114`
- What goes wrong: useQuery(['gym', slug]) with a default QueryClient (main.tsx:15) refetches on every window focus, remount and reconnect. A climber checks a text between attempts and comes back: the app pulls the ~110 KB gym payload again (12-16 D1 queries, no-store when signed in). The same query on the climb screens sets staleTime: 60_000; the setter uses (GymFloorMap.tsx:594, day/DayScreen.tsx:19, data/CardsScreen.tsx:240) do not. Set changes already arrive over the socket.
- Suggested fix: Set staleTime: 60_000 on the map's and the setter's gym queries, matching ClimbScreen.tsx:76.
- Second reader's note: main.tsx:15 is a bare new QueryClient() and nothing sets default options or a focusManager. screens/Map.tsx:114 has no staleTime, so that observer refetches on every focus and reconnect even though other observers on the same key (useGameOn.ts:8, useGymPayload.ts:8) set 60 s; React Query decides per observer. Setter uses at GymFloorMap.tsx:594, day/DayScreen.tsx:19 and data/CardsScreen.tsx:240 are the same. Low rather than medium: it costs one extra gym read per return to the app, and it also keeps the map fresh, so a 60 s staleTime is the right size of fix.

## fe-climber-19 (low, effort S)
**?log=true on a sheet path hides the map's controls and draws the old Log list**

- File: `apps/web/src/screens/Map.tsx:204`
- What goes wrong: An old link or typed address such as /you?log=true. logging is read from any path, but the redirect that drops the param runs only on '/' (router.tsx:214). With logging true the map-first HUD is not drawn (Map.tsx:968) and the old LogList is, under the You sheet.
- Suggested fix: const logging = !mapFirst && useRouterState(...), or strip log in the shell for every path when map-first is on.
- Second reader's note: Traced. logging reads logFromSearch(s.location.search) on any path (Map.tsx:204); the stripping redirect is the beforeLoad of '/' only (router.tsx:212-216). In the map-first branch the HUD is skipped when logging (Map.tsx:966-968) and body still draws LogList when logging (Map.tsx:847-849), under whichever sheet the path opens. Needs a hand-typed or stale link, so low. Note it also gives a way to set the climb filter from finding 5.

## fe-perf-5 (low, effort M)
**Every pan or pinch re-renders the whole map screen at its first frame and again at settle**

- File: `apps/web/src/screens/Map.tsx:448`
- What goes wrong: GymMap reports the camera starting to move through onMoving, which calls setCalm(false) on MapScreen. That renders the 1,000-line screen, then GymMap (not memoized, and handed new inline props such as the overlay closure at Map.tsx:748), then MapFirstLayer and its row-layout hooks; the same happens 300 ms after the settle. The wall SVG is memoized and is not redrawn. The render lands on the first frame of a drag, where the code's own comments record 60-90 ms first-frame costs on iPhone. Not measured.
- Suggested fix: Keep calm and away out of MapScreen's state: a small store that only MapFirstHud and TerritoryBar subscribe to, or write data-calm on the HUD by ref. Also give IsoWall a stable empty array instead of 'byWall.get(w.id) ?? []' (GymMap.tsx:1403). No change in look or timing.
- Second reader's note: Code path is real: GymMap.tsx:541-547 reports a move once per gesture and every settle; Map.tsx:448-459 answers with setCalm(false), then setAway and setCalm(true) 300 ms after settle. calm and away are MapScreen state, GymMap is a plain function (GymMap.tsx:430, not memo) and receives a fresh overlay closure each render (Map.tsx:750), and GymMap.tsx:1403 passes a new [] for walls with no climbs. So each gesture costs two or three full MapScreen + GymMap + MapFirstLayer renders, one of them on the first frame of the drag. How many milliseconds that takes on a phone is not measured; a React profile on a device would settle whether it is worth the refactor.

## fe-perf-8 (low, effort S)
**The gym payload is refetched and re-validated on every return to the app**

- File: `apps/web/src/screens/Map.tsx:114`
- What goes wrong: The map's query for ['gym', slug] has no staleTime, while useGameOn (gym/useGameOn.ts:8) and useGymPayload set 60 s on the same key with a comment saying it is there so the gym is not refetched on each focus. With map-first the map is always mounted, so a climber who switches to another app and back triggers a full gym fetch, a zod parse of the whole payload and a deep compare.
- Suggested fix: Give the map's query staleTime: 60_000 like the other two. If per-focus freshness is wanted at gyms with the game off (no live socket there), keep it and say so in a comment.
- Second reader's note: Map.tsx:114 has no staleTime and main.tsx:15 is a bare new QueryClient() (staleTime 0, refetch on window focus on). useGameOn.ts:8 sets 60 s on the same key, but TanStack judges staleness per observer, so the always-mounted map observer refetches on every focus regardless. No focusManager override or refetchOnWindowFocus:false covers this key. One fetch per return, not several (same key dedupes). It may be partly wanted: at game-off gyms there is no live socket, so this is how a returning climber sees a new set; the fix should say which is intended.

## fe-climber-15 (low, effort S)
**Close on onboarding and 'skip' on the welcome poster push the map, so Back returns to them**

- File: `apps/web/src/screens/Onboarding.tsx:763`
- What goes wrong: Hold a climb signed out > 'Sign in' > Close (a plain Link to '/'). Android Back from the map goes to onboarding again. After the poster's skip link (screens/Welcome.tsx:177), Back from the map shows the poster again instead of leaving the app.
- Suggested fix: Add replace to those links.
- Second reader's note: Traced. Onboarding's CloseButton uses a plain <Link to="/"> when back is '/' (Onboarding.tsx:763) and the welcome skip is <Link to="/"> (Welcome.tsx:177), both pushes. Neither screen redirects a signed-out visitor away when revisited (WelcomeScreen only marks welcomed; onboarding shows SignIn on !me.data), so Back from the map returns to them.

## fe-climber-11 (low, effort S)
**The You sheet reads a failed load as zero**

- File: `apps/web/src/you/ProfilePage.tsx:218`
- What goes wrong: /api/me/sessions or /api/me/progress fails. MyProfile never reads isError: 'Sends this month' shows a dash for good, the chart shows eight empty weeks and '0 this week', and there is no retry. The Sessions page inside the same sheet does show a retry.
- Suggested fix: When sessions.isError or progress.isError, show the existing Retry part in place of the numbers and chart.
- Second reader's note: Traced. MyProfile (you/ProfilePage.tsx:215-248) reads only .data from useProgress and useSessions: the tiles show a dash, WeeksChart falls back to eight zero weeks and prints '0 this week' (lines 286-297, and its own comment says 'or if they fail'). No isError branch, while SessionsBody in the same file has Retry (lines 267-273). Both hooks use retry:false, so one failed call is enough.

## hygiene-20 (low, effort S)
**About 1,400 lines of files nothing in the app imports**

- File: `apps/web/src/you/YouView.tsx:1`
- What goes wrong: Not reachable from main.tsx: you/YouView.tsx (285 lines), profile/Ribbon.tsx (119), map/useCrewTonight.ts (19); imported only by their own tests: design/PlayerCard.tsx (370), design/identityCatalog.ts (303), design/useLoadout.ts (91), setter/sections/SectionStrip.tsx (105), profile/helix/fromProfile.ts (56), setter/media/RowThumb.tsx (24). They do not reach the bundle, but they are typechecked, tested and found by every search.
- Suggested fix: Delete them with their tests in one PR, after a last grep for string-built imports.
- Second reader's note: grep of apps/web/src for imports of each: you/YouView, profile/Ribbon and map/useCrewTonight have no importer at all; design/PlayerCard, design/useLoadout, setter/sections/SectionStrip, profile/helix/fromProfile and setter/media/RowThumb are imported only by their own tests; design/identityCatalog only by PlayerCard, useLoadout and the test. None is in the bundle. I did not check for string-built dynamic imports or recount lines.

## api-contract-9 (low, effort S)
**A failed profile read leaves You on 'Reading your trophies.'; a 401 on any read but /api/me is not treated as signed out**

- File: `apps/web/src/you/YouView.tsx:179`
- What goes wrong: The session is revoked or /api/me/profile errors while the app is open. useProfile has retry:false and throws a plain Error; the trophy block has no error branch, so it stays on 'Reading your trophies.' with no retry. Other reads (weeks, sessions, inbox) show a load error whose Retry fails again. Only GET /api/me treats 401 as signed out (session.ts:13) and only it clears the native token (native/shim.ts:73); nothing invalidates the me query.
- Suggested fix: Add an error branch with Retry to the trophy block, and a shared reader that invalidates ME_KEY on a 401.
- Second reader's note: you/YouView.tsx:179 shows 'Reading your trophies.' whenever profile.data is missing, with no error branch, and profileQuery has retry:false (profile/useProfile.ts:15). Overstated in two places: the QueryClient uses defaults (main.tsx:15), so a failed query refetches on window focus and on remount, and /api/me (staleTime 30 s) does the same, so an ended sign-in is noticed at the next focus; and the log queue does invalidate ME_KEY on a 401 (log/useLogQueue.tsx:227-230). What remains: a failed profile read looks like loading with no Retry until the climber leaves and comes back.

