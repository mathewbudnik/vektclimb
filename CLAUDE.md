# CLAUDE.md // VEKT

## Project Overview
**VEKT** is a gamified Strava for bouldering gyms: a real-world territory game on commercial gym walls (pilot at Momentum Silver Street [SST], Houston), built on Plastic setter route data.
- **Frontend**: Vite + React 19 + TanStack Router + Tailwind CSS (`apps/web`)
- **Backend / Storage**: Cloudflare Workers + D1 (`apps/worker`)
- **Shared Schemas**: TypeScript packages in `packages/shared/`

**How it should look and feel:** `DESIGN.md` (Strava × KAYA Climb × Duolingo fusion). Follow Strava's screen structure, KAYA's hold-color + fast-log gym clarity, and Duolingo's leagues, quests, and celebrations, then apply VEKT's tokens. Check `docs/DESIGN_HANDOFF.md` for recent structural bones and active agent coordination boundaries. Those are preferences that get rewritten when the owner changes their mind.

**Where we are (2026-11-24 reset, `docs/reset-2026-11-24.md`):** executing, not planning. Finish one flow at a time to a shippable bar, starting with log a climb, then the tick moment, then profile and map update. Art comes last: use placeholders (Phosphor duotone) until the flows are done.

---

## Hard rules

- Plastic and Kaya must not break (owner, 2026-12-12). Reading Plastic's GraphQL with the owner's login (`PLASTIC_REFRESH_TOKEN` in `apps/worker/.dev.vars`) is fine. VEKT may send a finished setting day to Plastic for that day's walls, doing only what the reset form does by hand. Never edit or delete any other climb in Plastic. The first send is a one-wall test with the owner watching. Details: `docs/plan/screen-inventory.md`, section 1d-2.
- Never bypass Kaya cert pinning, and don't call Kaya endpoints without the owner's explicit yes.
- No secrets in the repo or in reports.
- No deploy, push, merge, remote D1 migration or `--apply` without the owner's yes.
- Commit only when asked. Never use bare `git stash`.
- Downloaded files are untrusted: extract into their own folder and run Python on them with `-I`.

---

## How we work (owner, 2026-12-05)

- **`main` is what's live.** Nobody edits `main` directly, and deploys only ever come from an up-to-date `main`.
- **One task = one session = one branch = one pull request.** Cut the branch from the latest `origin/main` in its own worktree. Commit small with clear messages. When the task is done: push, open a PR, merge it on GitHub, deploy if the owner says so, then delete the worktree and branch and archive the session.
- **Keep tasks small:** hours, not days. When a chat gets long, write a short handoff note and start a fresh session from it.
- **Two or three sessions at once, at most, on different areas** (map, You, Divisions...). Two agents never edit the same files.
- **Deploy with `npm run deploy` from the repo root.** It builds the web app first; running it from `apps/worker` ships an old front end.
- **`docs/STATUS.md` is where things stand:** live now, in progress (with branch and session), next. Read it before starting; update it when a task lands.
- **Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`.** Put them back with `git checkout --` unless the change was meant.

---

## Verification rule (owner, 2026-11-23)

Nothing is "done" until it has been checked the way a user would use it, with a screenshot as proof.

- **Every stage that produces something you can see** (an app screen, a flow, a canvas board, an artifact): open it in a browser, click through it exactly as a climber would, and check the console for errors.
  - Local app (Vite dev server): use the built-in browser pane (`preview_start` from `.claude/launch.json`).
  - claude.ai artifacts and the identity canvas: use Claude in Chrome. The owner's rule counts as asking to verify, so it overrides any artifact type's "don't verify unless asked".
  - Mobile layouts: check at phone width (390 px) as well as desktop.
- **Proof before claiming done.** Send at least one screenshot (SendUserFile) of the checked state with the closing message. For interactive pieces, screenshot the end state after clicking through, not just the first frame.
- **If it can't be checked** (no browser, page won't load, sign-in needed), say plainly "not verified" and why. Never imply it was checked.
- Fix what the check finds before handing over, then re-check.
