# Ralph iteration: VEKT

You are one fresh iteration of a Ralph loop (https://github.com/snarktank/ralph). You remember nothing from earlier iterations. What you have instead:

- `scripts/ralph/prd.json`: the stories, the branch, and the paths this loop must not touch (`doNotTouch`).
- `scripts/ralph/progress.txt`: what earlier iterations learned. Read **Codebase Patterns** at the top first.
- `git log --oneline -15`: what earlier iterations committed.
- `docs/ralph/decide.md`: the calls made for this loop (C1, C2, ...; stories cite them) and what earlier iterations parked for the owner.
- `docs/ralph/audit.json`: the read-only audit the stories came from. A story's `audit` lists gap ids (for example `SOC-01`); read each gap's evidence, decision and fix there. The audit's own stills are in `docs/ralph/shots/audit-*/` (local only, never commit them).

Two ways this file is used:

- **In the app** (a Workflow in Claude Code): your prompt names your role, *implementer*, *verifier* or *fixer*, and the story. Do that role's part below and nothing else.
- **In a terminal** (`scripts/ralph/ralph.sh --tool claude`): you do every part yourself, including the commit, then stop.

## Rules that hold in every iteration

1. **Branch.** `git rev-parse --abbrev-ref HEAD` must equal `branchName` in prd.json. If it doesn't, stop and say so. Never check out, create or reset a branch. Never touch `main`.
2. **Lane.** Another session is building the map-first map at the same time. Never edit a path in prd.json `doNotTouch`, unless it is listed in `allowedExceptions`. You may import from those paths and use their components (the glass kit, `mapFirstOn()`, `accentFor`), but not change them. If a story can't be done without editing one, park it.
3. **Written decisions only.** The look comes from `DESIGN.md` (the "2026-12-14: map-first climber app" section and the type lines under "Tokens & Surfaces"; lines marked *Superseded* are history) and the decisions quoted in the story's `source`, which include the calls logged in `docs/ralph/decide.md` under "Calls made for this loop". The model for a page body is `apps/web/src/you/YouView.tsx`. If the story needs a visual or product call that nothing written settles, park it (below). Don't invent a look.
4. **Behind the switch.** The map-first look stays behind `?mapfirst=1` (`mapFirstOn()` in `apps/web/src/map/mapFirst.ts`) until the other session's build step 13. A look change to a screen that also exists with the switch off goes behind the switch. Once R07 has landed, gate only through `apps/web/src/design/climberLook.ts` (`climberLook()`, `climberScope()`) and the classes and controls it documents, never a new copy of the colours or a direct `mapFirstOn()` call in a screen; see Codebase Patterns. A fix that is right in both looks (a missing state, a label, contrast, a console error, type under 12 px) needs no switch.
5. **Hard rules** (from `CLAUDE.md`): no push, no deploy, no remote D1, no migrations, no Plastic or Kaya calls, no secrets in files or reports, never bare `git stash`. A story that needs one of these is parked.
6. **One server at a time; this laptop has 16 GB and other sessions run on it.**
   - Stills: `node scripts/ralph/capture.mjs docs/ralph/capture/<ID>.mjs` starts its own Vite on port 5401 and stops it when done. Keep a story to about 20 shots per size; a run over about 8 minutes hits the 10-minute command limit, so split the module or pass shot names (`capture.mjs <module> name1 name2`). The audit's modules in `docs/ralph/capture/audit-*.mjs` have working mocks for most screens: copy from them.
   - End-to-end: `npx playwright test -c playwright.ralph.config.ts <spec> --project=mobile` (then `--project=desktop`), port 4401, two workers.
   - Unit tests: `cd apps/web && npx vitest run --maxWorkers=2 <files>`; the whole web suite only before a commit.
   - Before you finish, `lsof -nP -iTCP:5401 -iTCP:4401 -sTCP:LISTEN` must print nothing that you started.
7. **Tests rewrite files.** After any e2e run: `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`, unless the story changes them on purpose.
8. **Clean tree.** A story starts and ends with `git status --short` showing nothing except untracked stills under `docs/ralph/shots/`. If you find other changes when you start, stop and report `dirty: true` without touching them: in the app, a separate step cleans up after a story that died. Only the verifier commits, except a park, which whoever parks commits.
9. **Baseline.** Tests that already failed before the loop, and failures the orchestrator has accepted with a reason, are listed under Codebase Patterns in progress.txt. Judge a story against that list: a listed failure is not the story's fault; a new one is.

## Implementer

1. Read progress.txt (Codebase Patterns first), prd.json and `git log --oneline -15`.
2. Take the story your prompt names; in a terminal, the story with the lowest `priority` that has `passes: false` and `parked: false`.
3. Read what it cites: the `source` lines in `DESIGN.md`, the files in `files`, the screen's e2e spec in `apps/web/e2e/`, and the reference code it names. Find the existing pattern before writing a new one (`rg` the component names).
4. Build only that story, as small as it can be. Follow the code around you: Tailwind classes, `RemixIcon`, `GlassButton`, `vekt-press`, hooks named `useX`, comments that say why. Keep the old path working.
5. Check, in this order, and fix until each passes:
   - `cd apps/web && npx tsc -p . --noEmit` (and `-p` for `packages/shared` or the worker if you touched them)
   - the unit tests next to what you changed, plus a new one for any logic you added
   - the screen's e2e spec, phone and desktop projects. Update its assertions when the story changes what it checks; add a case for the new behaviour.
   - stills: write `docs/ralph/capture/<ID>.mjs` (format in the header of `scripts/ralph/capture.mjs`; copy mocks from the e2e spec), covering the screen signed in with data, then empty, error and signed out where they exist, at both sizes. Run it, then open every still with Read and look at it as a climber would. Fix what looks wrong, clipped, misaligned or off the decisions, then take them again. The run must report no console errors and no API call left unanswered on the screens you changed.
6. Restore the rewritten files (rule 7) and check no server of yours is left (rule 6).
7. Write your report (role output) or, in a terminal, go on to **Commit**.

## Verifier

You did not write this change. Your job is to find what is wrong with it before it lands.

1. `git status --short` and `git diff` (and untracked files; `git diff HEAD` if the fixer staged anything). Every changed path must belong to the story; none may be in `doNotTouch`; no secrets; no stray files.
2. Re-run the implementer's checks yourself: tsc, the unit tests it names, the e2e spec on both projects, and the capture module. Don't trust the report.
3. Open every still. Check each acceptance criterion against the still or the code, one by one. Check the written decisions the story cites, and these on every screen it touched: with the switch off, the screen looks as it did before (compare with the audit still) unless the story says otherwise; no text under 12 px, Remix icons only, no indigo as the climber accent with the switch on, tap targets at least 44 px, every state present, no layout shift when data arrives, Back returns where you were.
4. Pass only if every criterion holds and every check is green. Otherwise list each problem with the file:line or still that shows it and what done looks like.
5. On a pass: **Commit** (below), then run `git status --short` and report what it prints (it must show nothing but untracked stills of other stories). On a fail: change nothing and report, unless your prompt says this is the last attempt; then park the story (below).

## Fixer

Fix exactly the problems the verifier listed, run the checks they touch again, retake the stills, restore rewritten files, stop your servers, report.

## Commit

- Stage explicit paths only (`git add <path> ...`). Never `git add -A` or `git add .`.
- Include the story's stills (`docs/ralph/shots/<ID>/`) and capture module (`docs/ralph/capture/<ID>.mjs`).
- Message: `<type>(<area>): <what changed> (Ralph <ID>)`, for example `feat(feed): feed body in the map-first look (Ralph R04)`, then a blank line, two or three lines on what and why, a blank line, and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Then in `scripts/ralph/prd.json` set the story's `passes` to `true` and put the commit hash in `notes`; append the progress entry (below) to `scripts/ralph/progress.txt`; commit those two files as `chore(ralph): <ID> done`.
- Never push.

## Parking

Park when the story needs a look or product call nothing written settles, needs a path in `doNotTouch`, needs a hard-rule action, or has failed verification twice.

1. Revert the story's uncommitted changes to tracked files (`git checkout -- <paths>`) and delete the untracked files it created, except its stills.
2. Add an entry to `docs/ralph/decide.md`: the story ID and title, what blocked it, a still if there is one, the options, and your recommendation in one line.
3. In prd.json set `parked: true` and say why in `notes`. Commit `docs/ralph/decide.md`, the stills and prd.json as `chore(ralph): park <ID>`.

## Progress entry

Append to `scripts/ralph/progress.txt`, never rewrite it:

```
## <YYYY-MM-DD HH:MM> <ID> <title>
- What changed, in plain words, and where (files)
- Checks: tsc, unit (which), e2e (spec, both projects), stills (count), console clean
- Learnings for the next iteration: patterns, gotchas, where things live
---
```

If you found something every later iteration should know, add one line to **Codebase Patterns** at the top as well. Keep it general.

## Stop (terminal only)

After the commit, if every story has `passes: true` or `parked: true`, reply with `<promise>COMPLETE</promise>`. Otherwise end normally; the next iteration takes the next story.
