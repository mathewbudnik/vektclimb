# Fix brief infra-3

9 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## native-ready-7 (medium, effort S)
**npm run deploy ships whatever is checked out, with no check before or after and no written rollback**

- File: `package.json:16`
- What goes wrong: Someone runs `npm run deploy` from a feature worktree, or from main with a migration not yet applied to remote D1. The script builds and runs wrangler deploy without checking the branch, that it equals origin/main, that the tree is clean, or that migrations are applied; nothing runs afterwards. Live then serves unmerged code or code that queries missing columns. Rolling back is not documented anywhere (the real step is `wrangler rollback`, which never restores the database).
- Suggested fix: A tools/deploy.sh modeled on tools/staging/deploy.sh: refuse unless on a clean main equal to origin/main, list unapplied remote migrations and stop if any, deploy, fetch /api/health, print the version id and the rollback command. Add a short 'Roll back' section to CLAUDE.md.
- Second reader's note: package.json:16 is hold-model, build, wrangler deploy with no branch, clean-tree, origin/main or migration check and nothing afterwards. No mention of rollback in CLAUDE.md or docs/*.md. tools/staging/deploy.sh does run typecheck, tests and migrations, so the stricter pattern exists only for staging.

## hygiene-1 (medium, effort M)
**The e2e suite and the CI smoke test a build without the live flags**

- File: `playwright.config.ts:28`
- What goes wrong: The e2e web server runs `npm run build -w apps/web` with only VITE_EXTRAS_DEFAULT=1 (line 32). The live build sets VITE_MAPFIRST_DEFAULT=1 and VITE_BELT=1 and leaves extras off. So the suite's default app is the old tab-bar shell with crews, divisions and the feed on. 72 of 85 spec files never turn map-first on. A change that breaks the map-first shell (the climber app on live) or shows a paused feature can pass all ~1,270 browser tests.
- Suggested fix: Make the default e2e build the live one (both flags on, extras off). Move the specs that need the old shell or extras into their own Playwright project with its own server and flags, so they can be deleted with the old shell. Keep the CI smoke on the live-config project.
- Second reader's note: playwright.config.ts:28-32 builds with only VITE_EXTRAS_DEFAULT=1; live deploy (package.json:16) sets VITE_MAPFIRST_DEFAULT=1 VITE_BELT=1 and no extras. 13 of 85 specs turn map-first on themselves, 72 do not. Two corrections: (a) about 18 of the 72 are setter specs and others are spray, where the map-first flag does not matter, so the gap is smaller than '72 of 85' sounds; (b) the CI smoke is not blind to the live shell: three of its four specs (map-zones, mapfirst-shell, onboarding:398) set vekt.mapfirst=1 or ?mapfirst=1 themselves. What is truly never tested is the live flag combination as a default (extras off + map-first on + belt). Test-config gap, no user-visible fault, so medium not high.

## hygiene-3 (medium, effort S)
**Playwright reuses whatever is already on ports 4173 and 5173**

- File: `playwright.config.ts:30`
- What goes wrong: Two sessions in different worktrees (there are 83) run e2e. The second finds a server on 4173 (`reuseExistingServer: !process.env.CI`) or 5173 (line 37, always true) and tests the first worktree's build. Results are for the wrong code, pass or fail. `--strictPort` means the only other outcome is a failed start.
- Suggested fix: Read the port from an env var (for example E2E_PORT, default 4173), build baseURL and the storageState origin from it, and set reuseExistingServer to false unless an explicit E2E_REUSE=1 is given.
- Second reader's note: playwright.config.ts:30 reuseExistingServer: !process.env.CI and line 37 reuseExistingServer: true, with fixed ports 4173/5173 and --strictPort. With 83 worktrees (git worktree list) a second session will silently test whatever build already holds the port. No guard anywhere (no port env var, no build-id check).

## hygiene-23 (medium, effort S)
**The live flags are typed by hand into each build script, and staging and preview builds differ from live**

- File: `tools/staging/deploy.sh:41`
- What goes wrong: Staging builds with VITE_MAPFIRST_DEFAULT=1 only, so Silver Street's setter Map tab on staging is the old one unless someone adds `?belt=1`; the comment at apps/web/src/setter/GymScreen.tsx:325 says staging sets VITE_BELT. Root package.json `deploy:preview` sets neither flag, so a preview version of the production worker serves the old tab-bar app. Anything checked on staging or a preview is not what goes live.
- Suggested fix: Put both flags in one place every production-mode build reads (apps/web/.env.production, or one `build:live` script that deploy, deploy:preview, build:ios, build:android and the staging script all call). Fix the GymScreen comment.
- Second reader's note: tools/staging/deploy.sh:41 is `VITE_MAPFIRST_DEFAULT=1 npm run build -w apps/web` (no VITE_BELT); root package.json deploy:preview runs a bare `npm run build -w apps/web` (neither flag); deploy, build:ios and build:android each type both flags by hand. No apps/web/.env.production exists (only .env.ios). GymScreen.tsx:325 comment says staging sets VITE_BELT, which is false. One softener: STATUS says the belt was tried on staging, which works only via ?belt=1 (DayBoard.tsx:32 then stores vekt.mock.cards for good).

## hygiene-21 (low, effort S)
**STATUS.md and CLAUDE.md have drifted**

- File: `docs/STATUS.md:189`
- What goes wrong: STATUS.md is 60 KB and every session is told to read it first: 'Live now' carries about 25 past deploys and 'In progress' has rows that are merged and live. Line 189 says log-anywhere hard-codes a port (it no longer does). CLAUDE.md's overview lists only packages/shared (engine and geometry exist) and points at .claude/launch.json, which is not tracked. checks.yml's header says it blocks merges while it is paused.
- Suggested fix: Move everything before the last two deploys to docs/STATUS-archive.md, clear finished rows from 'In progress', fix line 189, and add engine and geometry to CLAUDE.md. Docs-only, so it can merge without asking.
- Second reader's note: docs/STATUS.md is 59,990 bytes with a long 'before that' chain of past deploys (lines 40-66). Line 189 says log-anywhere hard-codes localhost:4173; grep finds no localhost in log-anywhere.spec.ts. CLAUDE.md:7 lists only packages/shared while packages/ has engine, geometry and shared; CLAUDE.md:56 points at .claude/launch.json and `git ls-files .claude` is empty. checks.yml header says it blocks merges while STATUS:42 says it is paused.

## hygiene-22 (low, effort M)
**83 worktrees (68 GB), about 449 merged branches and 240 MB of tracked screenshots**

- File: `docs/screenshots:`
- What goes wrong: git worktree list shows 83 worktrees, 68 GB under .claude/worktrees on a 16 GB laptop's disk. 501 branches: 295 local (255 merged into origin/main) and 206 remote (194 merged). docs/screenshots is 1,787 tracked files (240 MB) and docs/prototypes 912; the pack is 863 MiB, so every new worktree and clone pays for them. Counts only; nothing was changed.
- Suggested fix: With the owner's yes: remove worktrees whose branch is merged, delete merged local and remote branches, and stop adding screenshots to git (keep the latest set per feature, or move old sets out of the repo).
- Second reader's note: Counts reproduce: git worktree list = 83; 295 local and 206 remote branches; git ls-files docs/screenshots = 1,787 and docs/prototypes = 912; size-pack 863.32 MiB. I did not measure the 68 GB on disk or the merged-branch counts (would need du / --merged over everything). Not a code defect; housekeeping that needs the owner's yes.

## hygiene-11 (low, effort M)
**There is no linter, yet 39 lint-suppress comments**

- File: `package.json:10`
- What goes wrong: No eslint config or dependency exists anywhere. 37 `eslint-disable ... react-hooks/exhaustive-deps` and 2 jsx-a11y comments show the rules were once meant to run. Today a new effect with a missing dependency (stale state in a gesture or queue handler) or an unused import gets no warning locally or in CI; only tsc runs.
- Suggested fix: Add a flat eslint config with typescript-eslint and react-hooks (rules-of-hooks as error, exhaustive-deps as warn), a root `lint` script, and a step in checks.yml. Fix or keep the existing suppressions as they are.
- Second reader's note: No eslint config file at the repo root and no eslint entry in any package.json; 41 eslint-disable comments in apps/ and packages/ (37 exhaustive-deps), finder said 39. checks.yml runs only typecheck, unit tests and four e2e specs. Real but it is a missing safety net, not a defect: low. Adding a linter to this codebase will surface a large first batch of warnings, so size it as M-L.

## hygiene-13 (low, effort S)
**A full e2e run starts a second dev server for one prototype spec**

- File: `playwright.config.ts:37`
- What goes wrong: Unless E2E_NO_DEV=1 is set, every `npx playwright test` also starts `vite` on 5173, only so mastery-helix.spec.ts can open /mastery-proto, a dev-only prototype that is not shipped. On the 16 GB laptop that is a second server and a second module graph for every run.
- Suggested fix: Flip the default: start the dev server only when HELIX=1 (or similar) is set, and skip mastery-helix.spec.ts otherwise.
- Second reader's note: playwright.config.ts:37 adds a `vite` dev server on 5173 unless E2E_NO_DEV=1; its own comment says it is only for mastery-helix.spec.ts, and /mastery-proto is DEV-only (router.tsx:349). reuseExistingServer:true softens it only if a dev server is already up.

## hygiene-16 (low, effort S)
**tools/demo-league.test.ts never runs**

- File: `tools/demo-league.test.ts:1`
- What goes wrong: `npm test` runs each workspace's vitest. tools/ is not a workspace and no vitest config includes it, so this test is skipped by every run, local and CI. A change that breaks the demo league seed SQL goes unnoticed.
- Suggested fix: Add `../../tools/**/*.test.ts` to the worker's vitest include (the tool imports worker code), or move the test beside demo-league-sql.ts under apps/worker/test.
- Second reader's note: tools/demo-league.test.ts exists; root workspaces are apps/* and packages/* only; apps/worker/vitest.config.ts includes only test/**/*.test.ts; there is no root vitest config and no script or workflow names the file (the only mention is an old plan doc telling you to run it by path).

