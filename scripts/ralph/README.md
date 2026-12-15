# Ralph for VEKT

[Ralph](https://github.com/snarktank/ralph) runs a coding agent again and again, one story per run, until every story in a list is done. Each run starts with no memory. What carries over is the story list (`prd.json`), a log of what earlier runs learned (`progress.txt`) and git history. Copied from snarktank/ralph at `6c53cb0` (2026-02-01), MIT licence in `LICENSE`.

## What is here

| File | What it is |
|---|---|
| `ralph.sh` | The loop, as upstream, with one change: Claude reads `RALPH.md` instead of `CLAUDE.md` (a `CLAUDE.md` in this folder would load into every session that opens `prd.json`). |
| `RALPH.md` | What each run does, written for VEKT: the branch, the paths it must not touch, the checks, the stills, commits, parking. |
| `prd.json` | The stories, in order, with `passes` and `parked`. |
| `progress.txt` | Codebase Patterns at the top, then one entry per finished story. |
| `capture.mjs` | Takes the stills: starts this worktree's Vite on port 5401 with mock API data, shoots each screen at 390 and 1280 px, reports console errors and unanswered API calls, stops Vite. |
| `skills/prd`, `skills/ralph` | Upstream's two skills (write a PRD, turn it into `prd.json`). Kept here for reference, not installed. |
| `../../playwright.ralph.config.ts` | The e2e specs on port 4401, never reusing another worktree's server. |
| `../../docs/ralph/` | `decide.md` (stories parked for the owner), `shots/<ID>/` (stills), `capture/<ID>.mjs` (what each story shot). |

## Two ways to run it

**In Claude Code (how it was run on 2026-12-14).** A Workflow runs the loop: for each story a fresh implementer, then a separate verifier that re-runs every check and opens every still, a fixer if the verifier finds problems (twice at most), then the commit. It runs one story at a time with the session's own permissions.

**In a terminal, as upstream intended:**

```bash
./scripts/ralph/ralph.sh --tool claude 10
```

Upstream runs `claude --dangerously-skip-permissions`, which turns off every permission check for the whole run. Read `ralph.sh` before you run it, and only run it in this worktree.

## The rules it keeps

- It works only on its own branch and never pushes, deploys or touches remote D1.
- It does not edit the map-first map, the glass kit, the You view or the setter side, because other sessions are building those (`doNotTouch` in `prd.json`).
- It builds only from written decisions (`DESIGN.md`, the owner's dated calls). Anything that needs a new look or product call goes to `docs/ralph/decide.md`.
- New looks stay behind the `?mapfirst=1` switch until the map-first plan's step 13.
