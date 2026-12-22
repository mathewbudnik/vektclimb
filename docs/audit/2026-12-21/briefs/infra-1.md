# Fix brief infra-1

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## hygiene-12 (medium, effort S)
**CI is paused with nothing in the repo to bring it back, and no one local command replaces it**

- File: `.github/workflows/checks.yml:1`
- What goes wrong: STATUS line 53: the Checks workflow is paused until 2027-01-01. The file has no date or condition, so the pause lives in GitHub's settings and its header still says it runs on every pull request and blocks merges. Until someone remembers to switch it on, a PR merges with no typecheck or test unless the author ran three commands by hand. When on, it runs typecheck, unit tests and four e2e specs at phone width; no lint, no worker dry-run build, no desktop width.
- Suggested fix: Add a root `check` script (typecheck, then `vitest run --maxWorkers=2` per workspace, then the smoke specs) and name it in CLAUDE.md as the pre-merge step. Note the re-enable date at the top of checks.yml. When it comes back, add the worker dry-run build and a desktop smoke.
- Second reader's note: .github/workflows/checks.yml has no date, condition or note about the pause; its header (lines 1-2) still says it runs on every PR and blocks merges. docs/STATUS.md:42 (not 53) records the pause until 2027-01-01. Root package.json has typecheck, test and e2e scripts but no single check script, and `npm test` does not pass --maxWorkers=2. The workflow has no lint, no worker build and only --project=mobile.

## hygiene-10 (medium, effort S)
**DESIGN.md's Core look says the main action is indigo #7C1FFF; the code is pink**

- File: `DESIGN.md:39`
- What goes wrong: The section that 'wins' says: one main action, indigo `--indigo` #7C1FFF with white text; its checklist (line 97) repeats it. apps/web/src/styles/tokens.css:55 is `--indigo: #FF4FA3; /* pink since 2026-12-17; the name is the old one */`, and the setter fill has aubergine text (setter/setter.css:10). A reviewer or agent checking a screen against DESIGN.md would report every main button as wrong, or 'fix' it back to purple.
- Suggested fix: Rewrite the Colours bullet and checklist item 4 to pink with the real values and text colors. Renaming the token (`--indigo` to `--accent`) is a separate mechanical PR.
- Second reader's note: DESIGN.md:39 (Core look, the section that wins) says the main action is indigo --indigo #7C1FFF with --on-accent white; checklist item 4 at line 95 repeats 'indigo'. tokens.css:55 is `--indigo: #FF4FA3; /* pink since 2026-12-17; the name is the old one */` and :56 --on-accent is #1A0B3D (aubergine, not white). grep of DESIGN.md for pink/FF4FA3 finds no correction anywhere (lines 151, 161 also still say indigo). Checklist line is 95, not 97.

## hygiene-6 (medium, effort S)
**Ten specs overwrite tracked screenshots on every ordinary run**

- File: `apps/web/e2e/check-in.spec.ts:336`
- What goes wrong: A normal `npx playwright test` rewrites PNGs under docs/screenshots (and two JSON reports) with no opt-in: check-in.spec.ts:336,347,364,431; inbox.spec.ts:99; log-anywhere.spec.ts:137; log.spec.ts:909,1086; stack.spec.ts:311,323,331; tag-step.spec.ts:268,329,391; map-gesture-perf.spec.ts:143; heat-walls-shots.spec.ts:133-156; icon-audit.spec.ts:113,141,257; theme-shots.spec.ts. Every session then has to `git checkout --` them (CLAUDE.md says so), and a missed one lands in a PR. No test writes e2e/fixtures/sst-gym.json; its only writer is tools/gym-fixture.ts:34, run by hand.
- Suggested fix: Gate these writes behind SHOTS=1 the way shots.spec.ts:12 and twenty other shot specs do, or send them to test-results/. Then drop the checkout line from CLAUDE.md.
- Second reader's note: Checked each cited line: check-in.spec.ts:336, inbox:99, log-anywhere:137, log:909, stack:311, tag-step:268, heat-walls-shots:133-156, icon-audit:113/232/249, theme-shots:21 all call page.screenshot into docs/screenshots with no SHOTS/env guard (only viewport skips). map-gesture-perf:143 writes too but only in the @perf projects, which still run in a plain `npx playwright test`. 21 other specs do gate on process.env.SHOTS, so the pattern exists. Correct that the only writer of e2e/fixtures/sst-gym.json is tools/gym-fixture.ts:34, so CLAUDE.md's line about test runs rewriting it is out of date.

## sec-platform-10 (low, effort S)
**Agent-testers 'staging only' URL check accepts look-alike hosts**

- File: `.github/workflows/agent-testers.yml:44`
- What goes wrong: The case patterns end in * with no slash or end anchor, so web_url = https://vektclimb-staging.dailylab.workers.dev.example.net or http://localhost.example.net passes. The agent can read signin.md and is briefed to type the staging passcode when the site asks, so it would type it into that site. Needs someone who can start the workflow.
- Suggested fix: Match the exact origin: the bare URL or the URL followed by '/', and for the two local hosts require a ':' port or '/' after the name.
- Second reader's note: The case patterns at agent-testers.yml:44 end in a bare *, so https://vektclimb-staging.dailylab.workers.dev.example.net and http://localhost.example.net pass, and the agent is told to read signin.md and type the passcode when asked (AGENT_BRIEF.md:29, run_agent.sh:39-41). Starting the workflow needs write access to the repo, and someone with that could read the secret other ways, so in practice this guards against a slip only. Low is right.

## sec-platform-11 (low, effort S)
**CI hardening gaps: input interpolated into a shell line, unpinned tool and actions, no permissions block**

- File: `.github/workflows/agent-testers.yml:101`
- What goes wrong: Line 101 puts ${{ matrix.persona }} (derived from the 'personas' workflow input) straight into a run line, so a persona name with shell characters runs as a command. Line 69 installs @anthropic-ai/claude-code unpinned into a job that holds the Claude token and staging passcode; all actions are pinned by tag, not commit. .github/workflows/checks.yml has no permissions: block. A bad release of an unpinned tool or action would run with the job's secrets.
- Suggested fix: Pass the persona through env: and quote it; pin the CLI version and the actions' commit SHAs; add 'permissions: contents: read' to checks.yml.
- Second reader's note: Half holds. Refuted: the shell-injection headline. matrix.persona can only be an id already committed in personas.json, because tools/agent-testers/scripts/matrix.py:17-19 exits with "Unknown personas" on anything else, the matrix is built in the earlier plan job where the agent cannot touch it, and the ten committed ids are plain lowercase words. Confirmed: agent-testers.yml:69 installs @anthropic-ai/claude-code with no version into a job that holds the Claude token and staging passcode; all actions are pinned by tag (@v4), not commit; and checks.yml has no permissions: block. Moving the persona to env: is tidy but not a live hole.

## native-ready-25 (low, effort S)
**CI never builds the app**

- File: `.github/workflows/checks.yml:27`
- What goes wrong: A pull request breaks the production or native bundle, for example by editing an index.html comment that the regexes in apps/web/vite.config.ts:11-15 anchor on. Checks run typecheck, unit tests and four E2E specs against the dev server only, so it passes and the break is found at deploy or archive time.
- Suggested fix: Add `npm run build` and `vite build --mode ios` (without cap sync) to the checks job.
- Second reader's note: .github/workflows/checks.yml runs typecheck, unit tests and four Playwright specs with E2E_NO_DEV=1; no step runs `npm run build` or `vite build --mode ios`. The nativeHtml plugin in apps/web/vite.config.ts:8-16 depends on exact comment text in index.html, which nothing in CI exercises. I did not open the whole playwright.config.ts to see what server the smoke specs use, but no build step exists in the workflow either way.

## style-25 (low, effort S)
**DESIGN.md 'Core look' no longer matches the code it describes**

- File: `DESIGN.md:37`
- What goes wrong: Doc: main action indigo #7C1FFF with white words, title 28/800, flat glass 0.07 with blur 14 and a rim, sheet fill 0.9, picked chip white, setter accent indigo. Code (with later owner dates): pink #FF4FA3 with #1A0B3D words, title 22/800, flat glass 0.1 with no blur or rim, sheet fill 0.985, setter picked chip pink. Checklist item 4 fails every screen as written. Stale comments too: setter.css:25 ('turquoise .vekt-glass-fill'), design/wallAccent.ts:17 ('keeps its indigo').
- Suggested fix: Docs-only: rewrite the Core look values and the checklist to today's tokens, and fix the stale comments.
- Second reader's note: DESIGN.md:39 says the main action is indigo #7C1FFF with white words; tokens.css:55-56 has --indigo #FF4FA3 ('pink since 2026-12-17') with --on-accent #1A0B3D. DESIGN.md:46 says .type-title 28/800; tokens.css:903 is 22. DESIGN.md flat glass 0.07 with blur 14; glass.css:106 is 0.1. Sheet fill 0.9 in the doc vs 0.985 (tokens.css:97). Stale comments confirmed: setter/setter.css:25 ('the glass kit's turquoise .vekt-glass-fill') and design/wallAccent.ts:17 ('keeps its indigo'). Docs-only, and it explains why styles 4 and 5 read as rule breaks.

## sec-platform-12 (low, effort S)
**Android ignore rules would let a signing key or Firebase config be committed; FileProvider shares whole roots**

- File: `apps/web/android/.gitignore:57`
- What goes wrong: The *.jks, *.keystore (lines 57-58) and google-services.json (line 65) ignore lines are commented out, and app/build.gradle already looks for google-services.json in the app folder. The first Android release build drops a keystore or that file next to the project and a plain git add commits it. Also res/xml/file_paths.xml exposes the whole external and cache roots (path=".") to granted URIs.
- Suggested fix: Uncomment the three ignore lines; narrow the FileProvider paths to the folders the camera and print code actually use.
- Second reader's note: apps/web/android/.gitignore:57-58 (*.jks, *.keystore) and :65 (google-services.json) are commented out, the root .gitignore does not cover them, and app/build.gradle:47 looks for google-services.json in the app folder. None is tracked today. This is the stock Capacitor template. A keystore is useless without its passwords and google-services.json is not a true secret, so low. res/xml/file_paths.xml does share the whole external and cache roots (path="."), also the template default; the provider is not exported (AndroidManifest.xml:30), so only URIs the app itself grants are reachable.

## native-ready-21 (low, effort M)
**The Android project is not set up for a store build (not shipped)**

- File: `apps/web/android/app/build.gradle:15`
- What goes wrong: defaultConfig sets no targetSdkVersion (variables.gradle defines 37 but nothing reads it), so the target falls back to the minimum, 26, and Play refuses the upload. versionCode is fixed at 1; there is no release signingConfig, and android/.gitignore has the keystore lines commented out. AndroidManifest.xml:40 declares only INTERNET: no location, notification or camera permission, so check-in and the setter camera cannot work. minifyEnabled is on with empty ProGuard rules (not verified that the hand-registered print plugin survives). No Play listing work exists (data safety form, web deletion URL).
- Suggested fix: Add the targetSdkVersion line, the permissions, a signing config read from a git-ignored properties file, and a versionCode from the same counter as iOS; then a release build on a real phone.
- Second reader's note: android/app/build.gradle:13-17 has minSdkVersion, versionCode 1 and no targetSdkVersion line, though variables.gradle defines targetSdkVersion = 37; no signingConfig in the release block; android/.gitignore:57-58 has the keystore lines commented out; AndroidManifest.xml:40 declares only INTERNET. Not shipped, so low. The ProGuard effect on the print plugin and the Play refusal were not tested.

## hygiene-19 (low, effort S)
**crew-map and mastery-helix specs hard-code ports**

- File: `apps/web/e2e/crew-map.spec.ts:206`
- What goes wrong: crew-map.spec.ts:206-207 opens its second browser context at `http://localhost:4173`; mastery-helix.spec.ts:7 defaults to `http://localhost:5173`. Run the suite on any other port and they fail for no app reason (STATUS, 2026-12-20: 'only failed because they hard-code ports').
- Suggested fix: crew-map: use `info.project.use.baseURL` for both baseURL and the storage origin. mastery-helix: read the dev port from the same env var as the config (hygiene-3).
- Second reader's note: crew-map.spec.ts:206-207 hard-codes http://localhost:4173 for baseURL and the storage origin of its second context; mastery-helix.spec.ts:7 defaults to http://localhost:5173 (already overridable with HELIX_BASE_URL). Since playwright.config.ts hard-codes the same ports, these fail only when someone runs the suite against a different port by hand, as STATUS:26 records.

