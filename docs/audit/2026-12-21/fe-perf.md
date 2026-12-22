# Front-end speed audit, 2026-12-21

Read-only pass over `apps/web` on current main. Nothing was built, served or run, so every size below is **source bytes**
(an upper bound on what ships), and every "re-renders" claim is from reading the code, not from a profiler. Where a claim
needs a build report or a trace to confirm, it says "not measured".

## How this was checked

- Read: `apps/web/vite.config.ts`, `index.html`, `src/main.tsx`, `src/router.tsx`, `src/earlyFetch.test.ts`, `public/sw.js`,
  `public/manifest.webmanifest`, `src/mapfirst/registry.ts`, `src/design/idle.ts`, `src/map/mapFirst.ts`, `src/native/shim.ts`
  (install part), `src/native/fonts.ts`, `src/design/tilt.ts`, `src/design/GlassButton.tsx`, `src/design/glass.css`,
  the glass tokens in `src/styles/tokens.css`, `src/design/aceternity/liquid-glass.tsx`, `src/session.ts`, `src/gym/fetchGym.ts`,
  `src/gym/useGymPayload.ts`, `src/gym/useGameOn.ts`, `src/live/useGymLive.ts` (fetch part), `src/log/useLogQueue.tsx` (provider),
  `src/map/liveOverlay.ts`, `src/map/MapFirstLayer.tsx`, `src/helix/MiniHelix.tsx`, `src/setter/routes.tsx`, `src/parked.ts`,
  `packages/shared/package.json` and `src/index.ts`, `apps/worker/wrangler.jsonc` (config only).
- Read in part (the frame, gesture and render paths): `src/map/GymMap.tsx` (430-700, 1180-1440), `src/screens/Map.tsx`
  (100-190, 425-485, 720-1020), `src/setter/day/DayBoard.tsx` (200-240, 690-725), `src/setter/day/lens/LensRow.tsx`,
  `src/setter/board/MapBoard.tsx` (806-824), `src/profile/helix/HelixCanvas.tsx` (frame loop and Canvas props).
- Grepped for layout reads, timers, frames and listeners (and their cleanups) in: GymMap, useCamera, turnDom, Map, WallSheet,
  sheetGestures, sheetKit, liquid-glass, HeatCanvas, WallNames, loadIn, DayBoard, MapBoard, GymFloorMap, WallView3D, Belt, LensRow, bend.
- Import graph: a small throwaway Python script (kept outside the repo, in the session scratchpad) walked static `import`
  lines from an entry file and summed source sizes. It treats `import { type A, b }` as a value import and skips whole
  `import type` lines; each chain reported below was then checked by opening the import line. This is a step beyond the
  grep/sed/cat the task allowed; it only read files.
- Cloudflare's default headers for Worker static assets were checked against Cloudflare's docs (Workers > Static Assets > Headers).

Not read: most of `WallSheet.tsx`, `GymFloorMap.tsx`, `MapBoard.tsx`, `useCamera.ts` beyond the greps; the spray screens;
`setter/WallView3D.tsx`; the Capacitor shells; no real bundle, no network trace, no device.

## Map of what loads when

**First load of `/` (static import closure of `src/main.tsx`): 339 files, about 1.93 MB of source.**

| Part | Source bytes |
|---|---|
| `src/map` (GymMap 84 KB, WallSheet 53 KB, GymSheet 32 KB, useCamera 29 KB, ...) | 671 KB |
| `packages/shared` (all 52 modules, through the barrel) | 290 KB |
| `src/design` (remixIcons 41 KB, icons 31 KB, sheetKit 24 KB, liquid-glass 13 KB, ...) | 219 KB |
| `src/log` | 165 KB |
| `src/spray` (via `SprayWallLinks` in Map.tsx, the log queue and the loading screens) | 56 KB |
| `screens/Map.tsx` | 55 KB |
| `packages/engine` | 53 KB |
| `styles` (tokens.css 39 KB) | 43 KB |
| `src/setter` (routes.tsx, SideSwitch, api, apiAdmin, media/downscale) | 29 KB |
| everything else | about 350 KB |

npm packages in the first load: react, react-dom, @tanstack/react-router, @tanstack/react-query, motion, gsap, zod, idb,
@capacitor/core. gsap and motion are used by the map itself (GymMap, useCamera, loadIn), so they belong there.

**Not in the first load (checked):** three.js and @react-three/fiber (only `profile/helix/HelixCanvas.tsx`, `profile/dna/DnaHelix3d.tsx`,
`stack/Planes.tsx`, each behind `lazy()` or a lazy route); none of the nine idle-preloaded sheets pulls three.js; `src/lab` and
`lab/world/sst-gym.json` (111 KB) are only reached from two lazy routes; every setter screen is a lazy route; the service worker
has no fetch handler and caches nothing, by design.

**Lazy routes:** every screen except the map (router.tsx 32-72). **Idle after load:** `preloadSheets` fetches all nine sheet chunks
(climb, zone, profile, session, feed, projects, inbox, settings, gym).

**Early fetch:** `index.html` preloads `/api/me?gym=`, `/api/gyms/:g`, `/api/gyms/:g/state` when the path is exactly `/`. The app's
own `fetch` calls use the same URLs and same-origin credentials (`session.ts:12`, `gym/fetchGym.ts:11`, `live/useGymLive.ts:97`),
so the preloads should be reused.

**Things that are already right** (so nobody re-does them): camera pans and pinches move two stages by CSS transform with no React
render per frame; turns write the SVG in place once per frame; the wall SVG (`IsoWall`, `FloorLayer`, patterns) is memoized; overlay
layout reads happen once at settle, not per frame; the three providers at the root memoize their values; glass-on-glass is already
switched off inside sheets and menus (`glass.css:103`); the helix canvas stops its frame loop when off screen; listeners and frames
in the files grepped are paired with cleanups.

## Findings

### fe-perf-1 (medium, defect) Hashed JS and CSS are re-checked with the server on every open
- Where: `apps/web/public/` has no `_headers` file; `apps/worker/wrangler.jsonc:6` serves `../web/dist` as static assets.
- Evidence: Cloudflare serves Worker static assets with `Cache-Control: public, max-age=0, must-revalidate` unless a `_headers`
  file says otherwise. The service worker (`public/sw.js:1`) deliberately has no cache.
- Scenario: a climber opens vektclimb.com for the second time. The browser has every chunk, but must send a conditional request
  for the entry chunk, each named vendor chunk (react, tanstack, motion, gsap, zod), the stylesheet, then the nine sheet chunks at
  idle, and wait for each 304 before using it. On gym Wi-Fi that is a round trip per file before the map can start. The same
  applies to the up-to-35 mini-helix frames after a send and to the halftone photos.
- Fix: add `apps/web/public/_headers` with a long `immutable` rule for Vite's hashed files. Careful: `public/assets/helix-mini`
  and `public/assets/sprites` also live under `/assets/` and are **not** hashed, so either move them out of `/assets/` first or
  give them their own shorter rule. `index.html` must stay at max-age 0. The native apps are not affected (files are local).
- Effort: S.

### fe-perf-2 (medium, defect) First paint waits on Google Fonts
- Where: `apps/web/index.html:79-81`.
- Evidence: a cross-origin `<link rel="stylesheet">` in the head blocks rendering until it answers; `display=swap` only covers the
  font file that the stylesheet then points to. The same font is already in the repo as `@fontsource-variable/bricolage-grotesque`
  and is bundled for the app builds (`src/native/fonts.ts`, `vite.config.ts:8-16`).
- Scenario: first open on slow or filtered Wi-Fi (or with Google blocked): the page stays blank until `fonts.googleapis.com`
  answers or times out, even though the app's own files have arrived. Two extra hosts to connect to on every cold load.
- Fix: load the bundled font on the web too (the same CSS import the native build uses, or one preloaded woff2), and remove the three
  link tags. Same typeface, so no change in look.
- Effort: S.

### fe-perf-3 (medium, defect) The whole shared package, setter and spray schemas included, most likely sits in the first-load chunk
- Where: `packages/shared/src/index.ts:1` (a barrel of 52 `export *`), `packages/shared/package.json` (no `sideEffects` field),
  and the stated intent at `apps/web/src/gym/fetchGym.ts:17-19` and `apps/web/src/session.ts:8`.
- Evidence: `fetchGym.ts` says "The schemas load as their own chunk ... so zod stays out of the main bundle" and uses
  `import('@vekt/shared')`. But first-load modules import values from the same barrel statically, for example
  `screens/Map.tsx:1` (`plasticName`, `structureOf`), `log/queue.ts:3` (`LogResponse`, `LogSend`, which are zod schemas),
  `log/TagStep.tsx:7` (`MyTagsSchema`), `gym/GymContext.tsx:3`. A module that is both statically and dynamically imported stays in
  the static chunk. The barrel's modules build their schemas with top-level `z.object(...)` calls (about 315 in `api.ts`, 165 in
  `setter.ts`, 45 in `setterData.ts`, and so on through 18 setter and 9 spray files); a bundler cannot drop those without a
  `sideEffects: false` hint. `vite.config.ts` also names `zod` as a first-load vendor chunk.
- Scenario: a signed-out climber opening the map downloads, parses and runs the setter-side and spray-side schema definitions
  (about 290 KB of source for the package) before first paint. **Not measured**: needs one production build and a look at the chunk list.
- Fix: add `"sideEffects": false` to `packages/shared`, `packages/engine` and `packages/geometry`, build once and read the chunk
  report. If schema files are still kept, import the plain helpers (names, gym info, levels) from sub-paths instead of the barrel,
  so only the schemas the map needs come with it. Then fix or delete the two comments.
- Effort: M.

### fe-perf-4 (medium, defect) The setting day measures every chip on the map eight times a second, forever
- Where: `apps/web/src/setter/day/DayBoard.tsx:224-236`.
- Evidence: `setInterval(look, 120)` runs for as long as the day board is mounted. Each run does two `querySelectorAll` and a
  `getBoundingClientRect` on every spot, climb chip and setter label, whether or not anything moved.
- Scenario: a setter leaves the day board open on a phone while working a wall. With a few hundred chips, that is a few thousand
  layout reads a second with the screen idle: battery, heat, and dropped frames when it lands in the middle of a pan or drag.
- Fix: run `look` when something can actually have moved: from the map's move and settle callbacks and after a render that
  changes the chips, at most once per frame, and not while `document.hidden`.
- Effort: S to M.

### fe-perf-5 (low, defect) Every pan or pinch re-renders the whole map screen at its first frame and again when it settles
- Where: `apps/web/src/screens/Map.tsx:444-460` (`calm`, `away` state and `onMoving`), with `GymMap` un-memoized
  (`map/GymMap.tsx:430`) and given new inline props each time (`Map.tsx:724-760`, the `overlay` closure).
- Evidence: `GymMap.setMoving(true)` calls `onMoving`, which calls `setCalm(false)` on `MapScreen`. That renders the 1,000-line
  screen, then `GymMap` (its memo checks, then `live.afterRender()` re-reading the overlay), then `MapFirstLayer` and its row layout
  hooks. The same happens 300 ms after the settle. The wall SVG itself is memoized and is not redrawn.
- Scenario: a climber starts dragging the map; the first frame of the drag carries a React render of the screen. The code's own
  comments record fighting 60-90 ms first-frame costs on iPhone (`GymMap.tsx:686-689`). **Not measured.**
- Fix: keep `calm` and `away` out of `MapScreen`'s state: a small store that only `MapFirstHud` and `TerritoryBar` subscribe to,
  or write `data-calm` on the HUD by ref. No change in look or timing.
- Effort: M.

### fe-perf-6 (low, design-choice) Sheets and menus pay for a heavy blur that barely shows
- Where: `apps/web/src/styles/tokens.css:97-98` (`--gk-sheet-fill: rgb(30 30 35 / 0.985)`, `--gk-sheet-blur: blur(40px) saturate(220%)`),
  `tokens.css:89-91` (menu: 95% fill, `blur(28px)`), applied at `design/glass.css:318-326` and `:254-261`.
- Scenario: any sheet sliding up, being dragged between detents, or sitting over a map that is still animating: the phone blurs
  the map behind a surface that is 98.5% opaque, every frame the sheet or the map moves.
- Fix (owner's choice, it can change the look very slightly): drop the backdrop blur on sheets and make the fill solid, keeping
  real glass for the floating controls; or keep it only on wide screens.
- Effort: S.

### fe-perf-7 (low, defect) The old pre-map-first shell still ships in the first-load chunk
- Where: `apps/web/src/screens/Map.tsx:65` (`WallSheet`, 53 KB source), `:62` (`LogList`), `router.tsx:13` (`TabBar`),
  `router.tsx:15` (`QueueBanner`), `Map.tsx:873` (`SinceLastVisit`); switch at `map/mapFirst.ts:8-25`.
- Evidence: `mapFirstOn()` is a runtime switch, so both shells are statically imported. The live build defaults it on; the
  map-first branch never opens the wall sheet (`Map.tsx:153-155`) or the tab bar (`router.tsx:207-222`).
- Scenario: every climber downloads and parses screens that the live app cannot show.
- Fix: finish step 13 of the map-first build order (delete the switch and the old branch), or load the old branch lazily until then.
  The e2e suite runs with the switch off, so this is tied to moving those tests.
- Effort: L.

### fe-perf-8 (low, defect) The gym payload is refetched and re-validated on every return to the app
- Where: `apps/web/src/screens/Map.tsx:114` (no `staleTime`), against `gym/useGameOn.ts:8` and `gym/useGymPayload.ts:8` (60 s).
- Evidence: `useGameOn`'s comment says the freshness window is there "so this check on every route doesn't refetch the gym on each
  focus", but the map's own observer of the same query has none, and with map-first the map is always mounted.
- Scenario: a climber switches to another app and back: the full gym payload is fetched again and run through zod, then deep-compared.
- Fix: give the map's query the same `staleTime: 60_000` (the live socket and the cron already carry changes). If per-focus
  freshness at game-off gyms is wanted, say so in a comment instead.
- Effort: S.

### fe-perf-9 (low, defect) The idle preload fetches sheets a climber cannot open
- Where: `apps/web/src/mapfirst/registry.ts:54-56`, called from `router.tsx:185`.
- Evidence: all nine sheets are warmed for everyone. The feed is parked in the live build (`parked.ts`), and signed-out visitors
  cannot open inbox, projects, session or settings.
- Scenario: a first-time visitor on mobile data downloads the feed sheet and its cards for nothing; with fe-perf-1 unfixed, each
  of the nine is also re-checked on every later open.
- Fix: skip `feed` when `PARKED.feed`, and warm the signed-in sheets only once `/api/me` says someone is signed in.
- Effort: S.

### fe-perf-10 (low, defect) Deep links to a sheet skip the early API calls
- Where: `apps/web/index.html:25` (`location.pathname === '/'`).
- Evidence: map-first draws the map for `/` and every sheet path (`router.tsx:180`), but the preload only runs on `/`.
- Scenario: a tapped push notification or a shared link opens `/inbox`, `/you` or `/climb/x`: the map's three API calls start only
  after the JS has downloaded and run, instead of alongside it.
- Fix: run the preload for the sheet paths too (the same short list as `mapfirst/routes.ts`), and extend `earlyFetch.test.ts`.
- Effort: S.

### fe-perf-11 (low, defect) About 10 MB of unreferenced images ship in the build and in both phone apps
- Where: `apps/web/public/tex/` (4.0 MB, 9 files), `apps/web/public/assets/sprites/` (6.1 MB), the `*-light.jpg` and other unused
  files in `public/halftone/`, and `public/print/paper-grain.png` duplicated as `public/tex/paper-grain.png`.
- Evidence: no file under `apps/web/src` or `apps/worker/src` refers to `/tex/` or `/assets/sprites/`; of `public/halftone` only
  the `-dark` files are referenced.
- Scenario: Vite copies `public/` into `dist`, so every deploy uploads them and `cap sync` puts them inside the iOS and Android
  apps (larger download from the stores). They cost nothing on a web page load.
- Fix: move them out of `public/` (to `docs/` or a design folder) after the owner confirms nothing outside the repo links to them.
  Also `apps/web/src/map/wallTops.ts.bak` is a tracked backup file; it is not bundled, just stray.
- Effort: S.

### fe-perf-12 (low, defect) The halftone header photos are far larger than the space they fill
- Where: `apps/web/public/halftone/*.jpg` (900 px wide baseline JPEGs, 130-370 KB each), used at `styles/tokens.css:559-562`,
  `mapfirst/sheets/InboxSheet.tsx:120` (a 168 px tall header), `screens/Welcome.tsx:146`, `screens/Onboarding.tsx:622`.
- Scenario: a new visitor's first screen is the welcome poster; its 305 KB picture is only discovered after the JS, the CSS and
  the welcome chunk have loaded, so the poster shows its plain wash first. Opening the inbox sheet pulls 357 KB for a small strip.
- Fix: re-encode (WebP or AVIF at the displayed size, likely under 60 KB each) and preload the welcome picture from the welcome route.
- Effort: S.

### fe-perf-13 (low, defect) Two lab prototypes are reachable on the live site
- Where: `apps/web/src/router.tsx:351-352` (`/lab/world`, `/lab/halftone-map`), unlike `/mastery-proto`, `/dna-spike` and
  `/lab/preview/*`, which are behind `import.meta.env.DEV`.
- Evidence and scope: they are lazy chunks and are not in the first load; `lab/world/sst-gym.json` (111 KB) rides only in those
  chunks. Listed once as **not shipped**; not reviewed further.
- Fix: gate both routes with `import.meta.env.DEV`, which also drops their chunks and the JSON from the production build.
- Effort: S.

### fe-perf-14 (low, defect) The icon sets are two big lookup tables that load whole
- Where: `apps/web/src/design/remixIcons.tsx:9` (`REMIX`, 41 KB source) and `apps/web/src/design/icons.tsx:7` (`ICONS`, 31 KB).
- Evidence: every icon path is a property of one object, so no icon can be left out of the first load, setter-only ones included.
- Scenario: small but permanent: every climber downloads every icon the setter app uses.
- Fix: only worth doing if the build report (see fe-perf-3) shows these among the larger pieces; then move setter-only icons to a
  table the setter chunk imports.
- Effort: M.

## Looked at and not reported

- The early-fetch `crossorigin=anonymous` preloads match the app's same-origin fetches, so they are reused; `no-store` on `/api/me`
  does not stop a preload being used once.
- `await installNativeShim()` before render returns at once on the web.
- `installGlassTilt` and `installTouchFeedback` are single passive document listeners; the layout read is one per press.
- The paper-grain blend layer (`Map.tsx:1011`) is not drawn in map-first.
- The liquid-glass lens component is in the first load (13 KB source) although the lens is off by default; too small to list.
- `IsoWall` gets `climbs={byWall.get(w.id) ?? []}` (`GymMap.tsx:1403`), a new empty array each render for a wall with no climbs,
  which defeats its memo for those walls only; folded into fe-perf-5 rather than listed.
- `LensRow.tsx:213` runs a frame loop with no cancel on unmount; it stops by itself when the spring settles.
- `@fontsource/hanken-grotesk` is a dependency nothing imports (no bundle cost).
- The setter board's drag (`DayBoard.tsx:694-723`, `MapBoard.tsx:812-821`) reads every chip's box each frame, but only while a chip
  is being dragged.
