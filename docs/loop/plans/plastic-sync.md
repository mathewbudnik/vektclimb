# Plan: new sets from Plastic, sync core on fixtures (1b, lap 13)

Spec: `docs/superpowers/specs/2026-11-22-vekt-design.md`, the Plastic section and build step 8 ("runs against the snapshot until the service account exists"). Owner yes, 2026-11-26.

**Hard rule boundary.** CLAUDE.md still says "Never call Plastic's GraphQL" and no `PLASTIC_TOKEN` exists yet. So this lap writes **no GraphQL client, no fetch to plastick.rocks, and no cron wiring**. The sync takes a `Snapshot` (the existing type in `apps/worker/src/db/snapshot.ts`) from a source. The only source for now is a recorded fixture. The live source is a later lap, once the owner has edited the rule and supplied the token.

## What it does
1. `planSync(state, incoming)` in `apps/worker/src/sync/plan.ts` is pure. `state` is the gym's live walls and live-set climbs from D1, keyed by Plastic `sourceId`. It returns, per wall:
   - `added`: incoming climbs not in D1
   - `removed`: D1 climbs missing from incoming
   - `reset: true` when at least 50 % of the wall's live climbs disappear **and** new climbs arrive
   - `ascent_count_changed` entries
2. **Freeze rule (spec).** The plan returns `{ frozen: true, reason }` and nothing changes when:
   - incoming is malformed (fails a zod check)
   - incoming has no walls or no climbs
   - more than 50 % of the gym's live climbs disappear without new climbs arriving in their place

   Territory is never wiped by a bad sync.
3. `applySync(env, plan, at)` in `apps/worker/src/sync/apply.ts`:
   - **Reset wall:** `endSetAndBank(env, wallId, at)`, then `startNewSet(env, wallId, newClimbs, at)`. Both exist in `src/sets/lifecycle.ts` and are already tested.
   - **Added climbs on a wall that isn't reset:** insert them into the live set.
   - **Removed climbs on a wall that isn't reset:** set `climbs.removed_at = at`. Never delete rows.
   - **Every run:** write one `sync_runs` row with `ok` and `summary_json` (counts per kind, or the freeze reason), `source = 'plastic-fixture'`.
4. `runSync(env, source, at)` ties these together: it reads the D1 state, calls the source, then plans and applies.
5. New sets then show up in the inbox on their own: `GET /api/me/inbox` already lists sets from the last 14 days.

## Files
- `apps/worker/src/sync/plan.ts`, `apply.ts`, `source.ts`. `source.ts` holds the `SyncSource` type and `fixtureSource(snapshot)`, nothing else.
- Map `NewClimb` from snapshot climbs the same way `buildSeedSql` does for grade, hold colour, spatial order and tags. Reuse its helpers; don't duplicate them.
- `apps/worker/test/sync.test.ts`, using fixtures built in the test from small `Snapshot` objects:
  - no change gives an empty plan
  - one wall reset: bank, then a new set
  - an added climb
  - a removed climb gets `removed_at`
  - malformed, empty, and a >50 % gym-wide loss with no replacements each freeze, and D1 is unchanged
  - every run writes `sync_runs`
- `tools/sync-fixture.ts`, a local-only CLI for the loop's check. It uses wrangler's `getPlatformProxy` against the **local** D1, with no remote option. It loads the SST snapshot, resets one named wall (replaces its climbs with N fresh fake ones dated today), and runs `runSync`. It refuses unless `--local` is passed.

## Done
- Worker tests green; tsc clean.
- The local check: run the tool to reset Arch, then the inbox shows "New set on Arch" at the top, today, and the map's Arch sheet lists the new climbs. Screenshots at 390 and desktop.
