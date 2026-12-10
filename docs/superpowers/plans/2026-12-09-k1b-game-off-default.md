# K1b Game Off by Default Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The climber app runs with the territory game off at every gym by default, so You never shows XP, level, division or trophies, whichever gym is picked; listing no gym brings the game back.

**Architecture:** `gameOn()` learns one wildcard, `*`, meaning every gym. The live worker var becomes `"GAME_OFF_GYMS": "*"`. On the web, `useGameOn()` now answers `false` while the gym loads (the game is off almost everywhere, so "on while loading" would flash XP rows and the Divisions tab for everyone).

**Tech Stack:** Cloudflare Worker (Hono), React 19 + TanStack Query, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §10 owner answer 4 and §11 row K1b.

## Global Constraints

- No migration, no remote change, no deploy. Deploy order (for the PR body): the web build that knows `'game_off'` must ship with or before the worker var change; `npm run deploy` ships both together.
- Setting `GAME_OFF_GYMS` to `""` restores today's game-on behaviour exactly.
- Worker tests build their own env (vitest does not read `wrangler.jsonc`), so existing game-on tests stay valid.
- Tests: `npx vitest run --root apps/web --maxWorkers=2`, `npx vitest run --root apps/worker --maxWorkers=2` and `npm run typecheck` pass.
- Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --` after test runs.

## Review Focus

1. `GAME_OFF_GYMS="*"`: every slug, any case, is off; `" * "` with spaces also counts.
2. `GAME_OFF_GYMS="sst,*"` behaves as `*`.
3. `GAME_OFF_GYMS=""` or unset: every gym on (unchanged).
4. Cold load of You: no XP or level row appears and then disappears.
5. Cold load of `/stack` at a game-off gym never mounts the Divisions board (GameGate's loading frame, then redirect).

---

### Task 1: Wildcard, live default, and the loading answer

**Files:**
- Modify: `apps/worker/src/game.ts`, `apps/worker/wrangler.jsonc` (`vars.GAME_OFF_GYMS`), `apps/web/src/gym/useGameOn.ts`
- Test: `apps/worker/test/game.test.ts`, `apps/web/src/gym/useGameOn.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `gameOn(env, slug)` unchanged signature; `useGameOn(): boolean` unchanged signature, now `false` while loading.

- [ ] **Step 1: Write the failing tests**
  - worker `game.test.ts`: `gameOn({ GAME_OFF_GYMS: '*' }, 'sst') === false`, same for `'memorial'` and `'KATY'`; `gameOn({ GAME_OFF_GYMS: ' * ' }, 'sst') === false`; `gameOn({ GAME_OFF_GYMS: 'sst,*' }, 'memorial') === false`; existing `''`/unset cases still `true`.
  - web `useGameOn.test.tsx`: change the "true while loading" case to `false while loading`; game true and game false cases unchanged.
- [ ] **Step 2: Run them and see them fail**
- [ ] **Step 3: Implement** — `*` in the trimmed list means off for every slug; `wrangler.jsonc` `"GAME_OFF_GYMS": "*"` with its comment updated ("`*` = off everywhere, `\"\"` = on everywhere"); `useGameOn` returns `gym.data?.gym.game ?? false` and its doc comment says why. Check `GameGate` still shows its loading frame while pending and redirects once loaded.
- [ ] **Step 4: Run both suites and the typecheck**
- [ ] **Step 5: Browser check (controller)** — start `kaya-worker` with `--var GAME_OFF_GYMS:*` (a new launch config `kaya-worker-all`), cold-load You and `/stack` at 390 px: no XP rows, no Divisions tab, no flash. Screenshots to the notes folder `kaya-build/k1b/`.
- [ ] **Step 6: Commit**

```bash
git commit -am "feat(game): the game is off at every gym by default (K1b)"
```
