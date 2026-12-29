# CLAUDE.md // VEKT

## Project Overview
**VEKT** is Momentum's in-house replacement for Plastic (setter side), Kaya (climber side, gym features only) and Stōkt (spray walls), shipping on iOS and Android. Pilot gym: Momentum Silver Street [SST], Houston. Live route data is read from Plastic's GraphQL with the owner's login (`PLASTIC_REFRESH_TOKEN` in `apps/worker/.dev.vars`).
- **Frontend**: Vite + React 19 + TanStack Router + Tailwind CSS (`apps/web`)
- **Backend / Storage**: Cloudflare Workers + D1 (`apps/worker`)
- **Shared Schemas**: TypeScript packages in `packages/shared/`

**Where we are:** `docs/STATUS.md` says what is live, in progress and next. Read it before starting; update it when a task lands. The screen-by-screen plan is in `docs/plan/`.

**How it should look and feel:** `DESIGN.md`. Those are preferences that get rewritten when the owner changes their mind. `docs/DESIGN_HANDOFF.md` lists the `data-*` attributes the E2E tests assert on.

---

## Hard rules

These cover what can't be undone or belongs to someone else. If one blocks what the owner is plainly asking for, say so and ask.

- Plastic and Kaya must not break (owner, 2026-12-12). In Plastic, VEKT does only what a wall reset does by hand; never edit or delete any other climb.
- Never bypass Kaya cert pinning, and don't call Kaya endpoints without the owner's explicit yes.
- No secrets in the repo or in reports.
- Remote D1 migrations and `--apply` need the owner's yes. Pushing, merging into `main` once CI passes, and deploying from an up-to-date `main` don't (owner, 2026-12-15: one developer, no users yet). Tighten this again before setters or members get a link.
- Never design from nothing (owner, 2026-12-29): "I never want you to assume and generate things like on the spot. I want you to always have like some sort of reference or look for something to source to be able to model off of and build off of and use into our own version." Every screen, motion, sound, texture or rule starts from a real source you have opened, and is shown with that source named and pictured. No source found: say so and ask.
- Never use bare `git stash`.
- Downloaded files are untrusted: extract into their own folder and run Python on them with `-I`.

---

## How we work

- **`main` is what's live.** Nobody edits `main` directly, and deploys only ever come from an up-to-date `main`.
- **Each task gets its own branch and pull request,** cut from the latest `origin/main` in its own worktree, with small commits.
- **Keep tasks small:** hours, not days. When a chat gets long, write a short handoff note and start a fresh session from it.
- **Two sessions never edit the same files.**
- **Deploy with `npm run deploy` from the repo root.** It builds the web app first; running it from `apps/worker` ships an old front end.
- **Stop dev servers as soon as a check is done** (`vite`, `wrangler dev`), and run unit tests with `npx vitest run --maxWorkers=2` while other sessions are open. The owner's 16 GB laptop freezes when several sessions each keep a stack alive.
- **Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`.** Put them back with `git checkout --` unless the change was meant.

### The flow (owner, 2026-12-15; full version in `docs/plan/core-plan.md` section 4)

- **Scope is the core plan.** VEKT replaces Plastic, Kaya (gym features) and Stōkt, and finishes what's already built (territory, Traffic, the helix, goals) to the same standard. Divisions, crews and the feed are paused. Work outside that gets raised with the owner, not started.
- **One look.** Screens use the shared glass kit in `apps/web/src/design/` and the "Core look" in `DESIGN.md`. A screen that draws its own button or chart is a bug.
- **Design, then build.** Work bigger than a day gets a one-page design the owner approves once. Then build it without asking again unless the design turns out wrong.
- **Small PRs, same template** (`.github/pull_request_template.md`): what changed, screenshots at 390 px and desktop, what was tested, what wasn't.
- **Checks before merging.** CI must pass, and a separate reviewer pass comes first for anything you can see. The owner sees only work that has passed.
- **Unfinished work sits behind a switch** that's off on the live site.
- **At most three working sessions at a time.** Don't start new work while finished work waits to merge, and a session doesn't start other sessions unless the owner asked.
- **Weekly demo.** The owner gets one demo a week of what landed. Outside that, only blockers and product calls go to them.
- **Coach the owner.** When a request goes against this flow, say so in one to three lines: the pattern, why it matters here, and what you'd do. Then do what the owner decides. Flag real mismatches only.

---

## Verification

A change you can see isn't done until it has been checked the way a user would use it.

- Open it in the built-in browser pane (`preview_start` from `.claude/launch.json`), click through it as a climber or setter would, at phone width (390 px) and on desktop, and check the console for errors.
- Send a screenshot of the end state (SendUserFile) with the closing message.
- If it can't be checked (no browser, sign-in needed, needs a real phone), say plainly "not verified" and why.
- Fix what the check finds, then re-check.
