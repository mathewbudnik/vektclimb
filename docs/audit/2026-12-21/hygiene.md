# Repo health and test coverage (audit 2026-12-21)

Read-only pass over `main` at `9833906f`. Nothing was run: no tests, builds, servers or network calls. Counts come from grep and two small read-only scripts (route-to-test matching, web import graph).

## What I read

- Root, `apps/web`, `apps/worker`, `packages/{engine,geometry,shared}` package.json and tsconfig files; `tsconfig.base.json`.
- `playwright.config.ts`, `apps/web/vite.config.ts`, the four vitest configs, `.github/workflows/checks.yml` and `agent-testers.yml`, `.gitignore`, `.mcp.json`.
- `docs/STATUS.md` (all), `CLAUDE.md`, `DESIGN.md` headings and the "Core look" colours, `apps/web/src/styles/tokens.css` and `setter/setter.css` accent tokens.
- `apps/worker/src/index.ts`, `setter/routes.ts` (mounts), every route definition by script, the 168 files in `apps/worker/test` by name and by path strings.
- `apps/web/src/router.tsx`, `main.tsx`, `parked.ts`, `map/mapFirst.ts`, `setter/routes.tsx`, `setter/GymScreen.tsx` (entry), `screens/Map.tsx` (the map-first branches), `replay/SinceLastVisit.tsx`, `gym/GymContext.tsx`.
- e2e: `map.spec.ts` 1070-1250, `multi-gym-fixes.spec.ts` (all), `crew-map.spec.ts` 195-215, `mastery-helix.spec.ts` 1-30, `crew.fixture.ts`, every spec's screenshot paths and env gates, `tools/gym-fixture.ts`.
- `package-lock.json` (versions by script), git worktree and branch counts.

Not read: `apps/worker/.dev.vars` (off limits), the iOS/Android shells, `tools/agent-testers` scripts, most component bodies (other readers cover them).

## Repo health at a glance

- **TypeScript:** strict everywhere. `tsconfig.base.json` has `strict` and `noUncheckedIndexedAccess`. Zero `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck` in the whole repo. 12 `any` in shipped code (one per file), 22 `as never`, 18 `as unknown as`. This is clean.
- **Markers:** zero TODO / FIXME / HACK / XXX in shipped code. "MOCK" appears in 4 shipped setter files (below).
- **Lint:** there is no linter. No eslint config, no eslint dependency. 39 `eslint-disable` comments exist anyway (37 `react-hooks/exhaustive-deps`, 2 `jsx-a11y`).
- **Dependencies:** current and tidy. React 19.3, Vite 8, Vitest 5, TS 5.9, Hono 4.13, zod 4, wrangler 4.166, Playwright 1.65, Capacitor 9. No duplicate majors of any runtime library (only `@types/node`, `esbuild`, `fs-extra`, `kleur`, `xmlbuilder` and `emnapi` under tools). `better-auth` is pinned exactly (good). `@cloudflare/workers-types` is `"*"` in `apps/worker/package.json` (the lockfile pins it). No `engines` field or `.nvmrc`; CI uses Node 24. Two animation libraries ship (`gsap` in the map camera, `motion` for sheets): a size question for the performance reader.
- **Secrets:** pattern scan of tracked files found none. `apps/web/.env.ios` holds the public Google iOS client ID (documented as public in `wrangler.jsonc:50`). `tools/agent-testers/results_public.pem` is a public key. Private-key headers appear only in two worker tests (test keys).
- **Unit tests:** worker 168 test files; web 357; packages 57. STATUS says 7,599 pass.
- **CI:** `checks.yml` would run, on every PR into main: `npm ci`, typecheck (all workspaces), unit tests (all workspaces), then an e2e smoke of four specs (`map-zones mapfirst-shell onboarding setter-entry-close`) at phone width in Chromium with `E2E_NO_DEV=1`. No lint, no worker dry-run build, no desktop width. It is paused until 2027-01-01 (STATUS line 53); the pause is not in the file, so it was done in GitHub's settings and nothing in the repo turns it back on.
- **Git:** 83 worktrees (68 GB on disk under `.claude/worktrees`), 501 branches (295 local, 255 of them merged into `origin/main`; 206 remote, 194 merged). No stashes. Pack size 863 MiB; `docs/screenshots` is 1,787 tracked files (240 MB), `docs/prototypes` 912 files.

## Worker test coverage

The worker is well covered. 80 test files drive the real Hono app (`../src/index`). Of 301 route definitions, a path match finds a test for all but three:

| Route | File | Risk |
|---|---|---|
| `POST /api/setter/push/native` | `setter/notices.ts:90` | Medium-low. Upserts an APNs token with `ON CONFLICT (apns_token) DO UPDATE SET user_id`: the iPhone setter app's only way to get pushes. |
| `POST /api/setter/push/unsubscribe` | `setter/notices.ts:100` | Low. Two deletes scoped to the signed-in user. |
| `GET /api/gyms/:slug/live` | `routes/gym.ts:509` | Low. WebSocket upgrade; the room itself is tested in `gym-room.test.ts`. |

Every setter file has a test that reaches it through the app (`resetPlan`, `publishDay`, `adopt`, `swaps`, `jobs`, `plasticSend`, `strip`, `claims` included). The Plastic write path (`plastic/write.ts`, `proveOnlyAdded`, `sendWall`) and the `run_by_vekt` guard are tested in 14 files. `sync/plasticAuth.ts`, `push/apns.ts`, `apple.ts`, `recap/card.ts` and `sets/putBack.ts` all have tests.

One documented flake is real: `spray-lists-route.test.ts:662` saves three problems in the same millisecond and expects newest first; the query at `spray/lists.ts:823` breaks ties on `b.problem_id DESC`, a random UUID.

`tools/demo-league.test.ts` is picked up by no vitest config (tools is not a workspace), so it never runs.

## Web test coverage

- 219 of 678 shipped source files have no unit test importing them directly. The biggest: `setter/day/DayBoard.tsx` (1,187 lines), `setter/WallScreen.tsx` (824), `climbsheet/ClimbSheet.tsx` (650), `spray/ProblemSheet.tsx` (614), `screens/Settings.tsx` (596), `setter/day/lens/LensRow.tsx` (402), `setter/SetterShell.tsx` (405).
- `setter/day/` is the live setter map at Silver Street: 12 files, 3,084 lines, one unit test (`line.test.ts`).
- `mapfirst/` (the climber shell): 12 files, 1,205 lines, 2 unit tests; it is covered mainly by e2e.
- **The e2e suite builds a configuration that is not the live one.** See hygiene-1.

## The known-failing and port-bound e2e tests

- **`map.spec.ts:1180`** ("tapping an area glides the camera in..."). It opens the Zones sheet through `[data-open-zones]`, which `screens/Map.tsx:780-783` draws only when map-first is off. So it tests the old shell, which the live build shows only after `?mapfirst=0`. I could not tell from reading which assertion fails (candidates: the exact return position at line 1243, `shownAt` equal to one decimal place after the glide back, since #148 made the camera keep its view on a size change; or the 300 ms mid-glide sample at 1204-1206 against the 0.55 to 0.8 s eased glide in `map/camera.ts:153-166`). Verdict: the app is not wrong for anything shipped; the test guards a legacy screen. Fix: mark it `test.fixme` with that reason now, and delete it with the old shell.
- **`multi-gym-fixes.spec.ts:22` and `:50`.** Both have been "known" since 2026-11-29 as port artifacts: `stateAt` at line 8 hard-codes `http://localhost:4173`, so on any other port the stored gym never applies, the app shows Silver Street, and `[data-gym-missing]` (line 25) or the Memorial replay (line 67) never appears. STATUS now lists them as failing on the default port too. Both assert legacy-only UI: the bell in the old map header (`screens/Map.tsx:1000`, past the map-first early return at 959) and the since-last-visit replay (`Map.tsx:873`, `gameOn && !mapFirst`). Verdict: test wrong (port), and the screens under test are not in the live shell. Fix: build the storage origin from the project's `baseURL`; if either still fails on 4173, run it alone with a trace before touching app code.
- **`crew-map.spec.ts:206-207`** hard-codes `localhost:4173` for the second browser context. Test wrong. Fix: use `info.project.use.baseURL`.
- **`mastery-helix.spec.ts:7`** defaults to `http://localhost:5173` (override `HELIX_BASE_URL`). It tests `/mastery-proto`, a dev-only prototype. It is the only reason the full suite starts a second (dev) server.
- `log-anywhere.spec.ts` no longer hard-codes a port; STATUS line 189 still says it does.

## Test runs that rewrite tracked files

Ten spec files write PNGs (and two JSON files) under `docs/` on every ordinary run, with no opt-in:

- `check-in.spec.ts:336, 347, 364, 431` and `log.spec.ts:1086` -> `docs/screenshots/check-in-2026-12-03/`
- `inbox.spec.ts:99`, `log-anywhere.spec.ts:137`, `stack.spec.ts:311, 323, 331` -> `docs/screenshots/step5-2026-12-04/`
- `log.spec.ts:909`, `map-gesture-perf.spec.ts:143` -> `docs/screenshots/map-polish/`
- `tag-step.spec.ts:268, 329, 391` -> `docs/screenshots/tag-step/`
- `heat-walls-shots.spec.ts:133-156` -> `docs/screenshots/heat-walls/c2/`
- `icon-audit.spec.ts:113, 141, 257` -> `docs/screenshots/icon-audit-2026-12-04/` (PNGs and `readings-*.json`)
- `theme-shots.spec.ts` -> `docs/screenshots/theme-modes/`

Twenty other shot specs already do it right: `test.skip(!process.env.SHOTS, ...)` (see `shots.spec.ts:12`). Fix: the same gate on these ten, or write to `test-results/`.

`apps/web/e2e/fixtures/sst-gym.json`: I found no test that writes it. The only writer is `tools/gym-fixture.ts:34` (run by hand). Twenty-plus specs, seven web unit tests and `packages/geometry/test/tap.test.ts` read it. If it shows as changed after a test run, something outside the test files is running that tool; worth catching the next time it happens (`git diff --stat` right after `npx vitest run`, then after `npx playwright test`).

## Dead code and flags

- **Files nothing in the app imports:** `you/YouView.tsx` (285 lines), `profile/Ribbon.tsx` (119), `map/useCrewTonight.ts` (19). Test-only: `design/PlayerCard.tsx` (370), `design/identityCatalog.ts` (303), `design/useLoadout.ts` (91), `setter/sections/SectionStrip.tsx` (105), `profile/helix/fromProfile.ts` (56), `setter/media/RowThumb.tsx` (24), two spray fixture files. None of these reach the bundle. About 1,400 lines.
- **The old climber shell still ships.** `mapFirstOn()` is true on live, but `?mapfirst=0` stores an opt-out and brings the old tab-bar app back. 41 files (about 5,100 lines) are reachable only through `design/TabBar.tsx`, `screens/Stack.tsx`, `screens/Feed.tsx`, `screens/Profile.tsx`, `map/WallSheet.tsx`, `map/GymSheet.tsx` and `replay/SinceLastVisit.tsx`; `mapFirst` is read in 34 files (119 references). `map/mapFirst.ts:6` says "Step 13 deletes this file".
- **Three setting-day boards ship.** Today at boulder gyms is `setter/day/DayBoard.tsx`; other dates and `?board=1` get `setter/board/MapBoard.tsx` (the `board/` folder is 3,171 lines); `?list=1` gets the list board inside `setter/BoardScreen.tsx`. Memorial and Katy also keep `OldGymScreen` for the Map tab (`setter/GymScreen.tsx:327-330`). `PlanScreen` and `AssignmentScreen` are still routed.
- **Flags.** `VITE_MAPFIRST_DEFAULT=1` and `VITE_BELT=1` are set by every deploy and app build script (root `package.json` deploy, `apps/web` build:ios / build:android) but not by `deploy:preview`, the e2e server or `npm run dev`. `VITE_EXTRAS_DEFAULT=1` is set only by the e2e server. `VITE_BELT` also has two back doors: `localStorage 'vekt.mock.cards'` and `?belt=1`, checked by substring (`location.search.includes('belt=1')`, `GymScreen.tsx:327`).
- **Prototypes (not shipped as features).** `/mastery-proto`, `/dna-spike` and `/lab/preview/*` are dev-only (`router.tsx:349-353`). `/lab/world` and `/lab/halftone-map` are not gated (`router.tsx:351-352`): anyone can open them on vektclimb.com, and 19 lab files (about 7,100 lines) are built as lazy chunks. They are not in the first load. `docs/prototypes` is 912 tracked files and is not built.
- **MOCK in live code:** `setter/day/Belt.tsx:1`, `BeltInfo.tsx:1`, and `DayBoard.tsx:30, 100, 458, 468, 750, 757, 928` (a variable named `MOCK` that is true on live at Silver Street).

## Duplicated between web and worker

Same value or function written twice, kept in step by hand:

- `HIDDEN_NAME` / `HIDDEN_CREW`: `apps/web/src/safety/useNameFor.ts:10-11` and `apps/worker/src/names.ts:5-6`.
- Plastic send limits `NEW_SET_MAX = 36`, `LIVE_MAX = 10`: `apps/web/src/setter/plastic/PlasticSendScreen.tsx:19-20` and `apps/worker/src/plastic/write.ts:102, 108`. The server enforces them; the web copy only words the screen.
- `WALL_HEIGHT = 40`: three web files (`setter/WallView3D.tsx:66`, `GymFloorMap.tsx:120`, `WallThumb.tsx:8`) and `apps/worker/src/routes/gym.ts:21`.
- `MAX_COUNT_IDS = 100`: `apps/web/src/beta/useBeta.ts:14` and `apps/worker/src/routes/beta.ts:16`.
- `joinNames`: `apps/web/src/setter/wallList.ts:51` and `apps/worker/src/push/compose.ts:20` (identical).
- `shiftDay`, `monthOf`, `round1` (seven copies across web, worker, geometry and shared), `BAYER_4`, `PAPER`.

## Stale docs

- `DESIGN.md:39` (Core look, the section that "wins"): "The one main action is indigo: `--indigo` `#7C1FFF` with `--on-accent` white". Code: `tokens.css:55` is `--indigo: #FF4FA3; /* pink since 2026-12-17; the name is the old one */`, and the setter fill has aubergine text (`setter.css:10`). The checklist at `DESIGN.md:97` repeats "indigo". `DESIGN.md:40` still names turquoise as a wall accent family in the same breath; STATUS (2026-12-20) says pink replaced turquoise on main buttons.
- `checks.yml:1-2` says it runs on every pull request and blocks merges; it is paused.
- `docs/STATUS.md` is 60 KB. "Live now" holds about 25 past deploys; "In progress" has rows that are merged and live. `STATUS:189` says `log-anywhere` hard-codes a port (it no longer does). CLAUDE.md asks every session to read this file first.
- `CLAUDE.md` Project Overview lists only `packages/shared` (there are also `engine` and `geometry`), and points at `.claude/launch.json`, which is not tracked.
- `apps/web/e2e/mastery-helix.spec.ts:5` and `playwright.config.ts:35-36` say a running dev server "serves the same code"; with 83 worktrees that is often false.

## Findings

(Full list in the structured result; same ids.)

- **hygiene-1 (high):** the e2e suite and CI smoke test a build without the live flags.
- **hygiene-2 (high):** the live Silver Street setter map with the belt has no test of any kind.
- **hygiene-3 (medium):** Playwright reuses whatever is on ports 4173 and 5173, so a run in one worktree can test another worktree's build.
- **hygiene-4 (medium):** `map.spec.ts:1180` is a standing failure for a screen that is not in the live shell.
- **hygiene-5 (medium):** `multi-gym-fixes.spec.ts:22` and `:50` fail from a hard-coded origin and test legacy-only UI.
- **hygiene-6 (medium):** ten specs overwrite tracked screenshots on every run.
- **hygiene-7 (medium, owner's call):** the old climber shell still ships behind `?mapfirst=0`.
- **hygiene-8 (medium, owner's call):** three setting-day boards and the old setter Map tab all ship.
- **hygiene-9 (medium):** `/lab/world` and `/lab/halftone-map` are open on the live site.
- **hygiene-10 (medium):** DESIGN.md's Core look names indigo `#7C1FFF` as the main action; the code is pink.
- **hygiene-11 (medium):** no linter, yet 39 lint-suppress comments.
- **hygiene-12 (medium):** CI is paused with nothing in the repo to bring it back, and no single local "check" command stands in for it.
- **hygiene-23 (medium):** the live flags are typed by hand into each build script; staging (`tools/staging/deploy.sh:41`) leaves out `VITE_BELT=1` and `deploy:preview` (root `package.json`) sets neither flag, so staging's setter Map tab and any preview version differ from live. `setter/GymScreen.tsx:325` says staging sets it.
- **hygiene-13 (low):** a full e2e run starts a second dev server for one prototype spec.
- **hygiene-14 (low):** saved spray problems tie-break on a random id (the `spray-lists-route` flake).
- **hygiene-15 (low):** constants and helpers duplicated between web and worker.
- **hygiene-16 (low):** `tools/demo-league.test.ts` never runs.
- **hygiene-17 (low):** three worker routes have no test.
- **hygiene-18 (low):** live setter code is named MOCK and has two back-door switches.
- **hygiene-19 (low):** crew-map and mastery-helix specs hard-code ports.
- **hygiene-20 (low):** about 1,400 lines of files nothing in the app imports.
- **hygiene-21 (low):** STATUS.md and CLAUDE.md drift.
- **hygiene-22 (low):** 83 worktrees (68 GB), 449 merged branches, 240 MB of tracked screenshots.

Nothing was dropped: 23 findings in all.
