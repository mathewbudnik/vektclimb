# Checkpoint 04: Logging (ledger API, offline queue, payoff)

URL: https://vektclimb.dailylab.workers.dev (deployed with `npm run deploy`; migration `0004_log.sql` applied with `npm run db:migrate:remote`).

Live check: preview login as "Smoke Log Tester" (flagged `is_demo = 1`), profile saved with birth year 1990, then `POST /api/log` with one real SST climb (`sst-c2253623`, V3) and `geo: null` → HTTP 200, accepted, `reason: "unverified"`, `countsForTerritory: false`, 0 points. Posting the same body again returned the identical result (same `ascentId`); D1 has 1 ascent (`none/unverified/0`) and 1 XP row for the player. Without a session the same POST is 401.

Screenshots (390×844 and 1920×1080): `shots/04-log-sheet-*` (sends tapped, one flash), `shots/04-log-payoff-*` (mid-payoff, ~260 ms in), `shots/04-log-saved-*`, `shots/04-log-waiting-*` (offline, queue banner), `shots/04-log-unverified-*` (location notice), `shots/04-log-others-*` (another player's sends held on the device). Regenerate with `SHOTS=1 npx playwright test log-shots`.

## What shipped

- **`POST /api/log`** (`apps/worker/src/routes/log.ts`), behind `requirePlayer`. Body `{gym, sends[1..40]}` validated with zod (`LogRequestSchema` in `@vekt/shared`). For each send:
  - **Dedupe on `clientId`**: this player's earlier result comes back unchanged; another player's `clientId` is rejected `duplicate_client_id` without revealing anything about that row. A parallel post that loses the unique-index race is re-run once and then dedupes.
  - **Time**: `effectiveAt` = `tappedAt` clamped to now; `logged_at` = server now. Older than 24 h → saved, `stale`.
  - **Set ended**: tapped before the end → saved on the old set, `old_set`; tapped after → rejected `set_ended_before_tap`. A climb that left Plastic mid-set only rejects taps at or after it left; earlier taps are ordinary sends on its live set.
  - **Open hours** read on the gym's clock (`America/Chicago`, DST included) → `outside_hours`. **Location** (150 m, accuracy credit up to 100 m) → `unverified` (`geo_status` `none` when there was no position). **Ungraded** climbs → `ungraded`, 0 points, still XP.
  - Only the first reason is stored: stale > old_set > outside_hours > unverified > ungraded > held. Any reason except `held` means no territory.
  - **Outlier**: ≥ 2 tiers above the player's placement → `held`, `hold_until = now + 24 h`; it still counts once the hold passes. Every territory reader (Task 11's GymRoom loader included) must skip `hold_until > now`.
  - **Repeats**: once a climb has a *counting* unique send in the set (earlier or in this batch), later sends of it are stored `is_repeat = 1`, 0 points. A send that didn't count (unverified, outside hours, stale…) doesn't use the climb up: a later verified send still scores.
  - **XP** is paid once per climb per set, on its first unique send, counting or not. The insert is `INSERT … SELECT … WHERE NOT EXISTS` (an XP row for this player and climb), so a racing request can't pay twice.
  - **Points** in the response are nominal (engine `sendPoints` at the placement before this request); the warm-up cap and territory come later in `scoreLayers`.
  - **Tier**: computed from the player's unique, graded, counting, un-held sends in the 60-day window (read before the write, plus this request's), with the 30-day demotion lock. The ascents, their XP (+`xpPerSend`) and the `player_tiers` upsert are one D1 batch: all or nothing.
  - **Rate limits** in D1, per player: 5 requests a minute (`log_requests` table, counted and recorded in one statement) and 30 new sends an hour. Over either limit is still HTTP 200, with those sends in `rejected` as `rate_limited`, so the client keeps them queued.
  - After the insert the new rows go to `GymRoom.applyAscents` (a no-op until Task 11); a failure there is logged and doesn't fail the request.
- **Offline queue** (`apps/web/src/log/queue.ts`, IndexedDB via `idb`). Each queued send carries the player who logged it and whether its position is still coming. `flush(post, userId)` posts only that player's oldest 40, skips sends still waiting for a position (up to 5 s), runs one at a time, and removes every answered send except `rate_limited` ones. A 400 splits the batch in halves until the malformed sends stand alone; those are dropped. Network errors, 401/403 and 5xx keep everything.
- **Sync loop** (`apps/web/src/log/useLogQueue.tsx`): flushes on app load, on `online`, and after each LOG; network errors, rate limits and pending positions back off 1 s, 2 s, 4 s … capped at 60 s. A 401/403 stops the loop and holds the sends. Status strip in mono, on top of the tab bar on phones and at the foot of the rail on desktop (it floats, so it never resizes the map): `N SENDS WAITING TO SYNC` (with `SIGN IN TO SYNC` / `FINISH PROFILE TO SYNC` when the session is the problem), `N SENDS FROM ANOTHER PLAYER ON THIS DEVICE` + DISCARD, `N SENDS REFUSED // NOT SAVED` + DISMISS.
- **LOG** in the wall sheet: enabled for signed-in players with a finished profile. Press → the payoff plays at once from the local engine pass (`sendPoints`), chips clear, the sends are saved to the queue, then the phone is asked for its position (4 s timeout, `maximumAge` 30 s; failure → `geo: null`) and it's patched in before the sync. Without IndexedDB the sends are posted once, directly, after the position (no retries). The dock shows `+points // NN SENT // SYNCING | QUEUED | SAVED | NOT SAVED`; the server's number replaces the prediction quietly. Notices after the answer: `UNVERIFIED // LOCATION`, `OUTSIDE HOURS`, `HELD // COUNTS IN 24H`, `NEW SET` (tapped after a reset).
- **Payoff** (`apps/web/src/log/Payoff.tsx`, GSAP, 900 ms): the selected wall pulls back 2 px, vermilion floods its faces by dither density with the `commit` haptic, the points tally counts up in mono above the wall, then it fades. Reduced motion: one 150 ms fade of the tally, nothing moves. Every tween is killed on unmount.

## Known gaps

- A send still waiting for its position is posted without one after 5 s if a flush comes along (for example a slow first-time permission prompt), so it saves unverified.
- Two very fast LOG presses can submit the same marks twice; the second set is stored as repeats (no points, no XP).
- Two requests racing on the same climb can both store a counting unique send; XP is still paid once, and `scoreLayers` scores only the first.
- The response for a replayed send recomputes its points from the stored row and the climb's current grade; a regrade between the two posts would change that number (the ledger row itself is untouched).
- Sends queued before this version (none outside testing) have no player id and are held as another player's.
- Web bundle is 604 kB (idb, the engine and the payoff added ~26 kB); lazy-loading the map is still open from Task 8.
