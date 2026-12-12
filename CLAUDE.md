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
- No deploy, remote D1 migration or `--apply` without the owner's yes. The same goes for pushing or merging code. Docs-only changes (STATUS, plans, this file's wording fixes) can be pushed and merged without asking.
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

---

## Verification

A change you can see isn't done until it has been checked the way a user would use it.

- Open it in the built-in browser pane (`preview_start` from `.claude/launch.json`), click through it as a climber or setter would, at phone width (390 px) and on desktop, and check the console for errors.
- Send a screenshot of the end state (SendUserFile) with the closing message.
- If it can't be checked (no browser, sign-in needed, needs a real phone), say plainly "not verified" and why.
- Fix what the check finds, then re-check.
