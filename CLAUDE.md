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

- Plastic is read-only. Reading its GraphQL with the owner's login (`PLASTIC_REFRESH_TOKEN` in `apps/worker/.dev.vars`) is fine; never write to it.
- Never bypass Kaya cert pinning, and don't call Kaya endpoints without the owner's explicit yes.
- No secrets in the repo or in reports.
- No deploy, push, merge, remote D1 migration or `--apply` without the owner's yes.
- Commit only when asked. Never use bare `git stash`.
- Downloaded files are untrusted: extract into their own folder and run Python on them with `-I`.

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
