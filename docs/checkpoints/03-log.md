# Checkpoint 03: Logging (ledger API, offline queue, payoff)

URL: https://vektclimb.dailylab.workers.dev (deployed with `npm run deploy`; migration `0004_log.sql` applied with `npm run db:migrate:remote`).

Live check: preview login as "Smoke Log Tester" (flagged `is_demo = 1`), profile saved with birth year 1990, then `POST /api/log` with one real SST climb (`sst-c2253623`, V3) and `geo: null` → HTTP 200, accepted, `reason: "unverified"`, `countsForTerritory: false`, 0 points. Posting the same body again returned the identical result (same `ascentId`); D1 has 1 ascent (`none/unverified/0`) and 1 XP row for the player. Without a session the same POST is 401.

Screenshots (390×844 and 1920×1080): `shots/03-log-sheet-*` (sends tapped, one flash), `shots/03-log-payoff-*` (mid-payoff, ~260 ms in), `shots/03-log-saved-*`, `shots/03-log-waiting-*` (offline, queue banner), `shots/03-log-unverified-*` (location notice). Regenerate with `SHOTS=1 npx playwright test log-shots`.

## What shipped

- **`POST /api/log`** (`apps/worker/src/routes/log.ts`), behind `requirePlayer`. Body `{gym, sends[1..40]}` validated with zod (`LogRequestSchema` in `@vekt/shared`). For each send:
  - **Dedupe on `clientId`**: this player's earlier result comes back unchanged; another player's `clientId` is rejected `duplicate_client_id` without revealing anything about that row. A parallel post that loses the unique-index race is re-run once and then dedupes.
  - **Time**: `effectiveAt` = `tappedAt` clamped to now; `logged_at` = server now. Older than 24 h → saved, `stale`.
  - **Set ended** (or the climb left Plastic): tapped before the end → saved on the old set, `old_set`; tapped after → rejected `set_ended_before_tap`.
  - **Open hours** read on the gym's clock (`America/Chicago`, DST included) → `outside_hours`. **Location** (150 m, accuracy credit up to 100 m) → `unverified` (`geo_status` `none` when there was no position). **Ungraded** climbs → `ungraded`, 0 points, still XP.
  - Only the first reason is stored: stale > old_set > outside_hours > unverified > ungraded > held. Any reason except `held` means no territory.
  - **Outlier**: ≥ 2 tiers above the player's placement → `held`, `hold_until = now + 24 h`; it still counts once the hold passes. Every territory reader (Task 11's GymRoom loader included) must skip `hold_until > now`.
  - **Repeats**: a second send of a climb in the same set (earlier or in this batch) is stored `is_repeat = 1`, 0 points, no XP.
  - **Points** in the response are nominal (engine `sendPoints` at the placement before this request); the warm-up cap and territory come later in `scoreLayers`.
  - **XP**: +`xpPerSend` (10) in `xp_ledger` for each new unique send, in the same D1 batch as the ascents (all or nothing).
  - **Tier**: recomputed after insert from the player's unique, graded, counting, un-held sends in the 60-day window, with the 30-day demotion lock; `player_tiers` upserted; the new tier is in the response.
  - **Rate limits** in D1, per player: 5 requests a minute (`log_requests` table, counted and recorded in one statement) and 30 new sends an hour. Over either limit is still HTTP 200, with those sends in `rejected` as `rate_limited`, so the client keeps them queued.
  - After the insert the new rows go to `GymRoom.applyAscents` (a no-op until Task 11); a failure there is logged and doesn't fail the request.
- **Offline queue** (`apps/web/src/log/queue.ts`, IndexedDB via `idb`): `enqueue`, `pending`, `flush(post)`. Flushes run one at a time and post the oldest 40; answered sends leave the queue except `rate_limited` ones.
- **Sync loop** (`apps/web/src/log/useLogQueue.tsx`): flushes on app load, on `online`, and after each LOG; network errors and rate limits back off 1 s, 2 s, 4 s … capped at 60 s. Banner `N SENDS WAITING TO SYNC` in mono: on top of the tab bar on phones, at the foot of the rail on desktop. It floats, so it never resizes the map.
- **LOG** in the wall sheet: enabled for signed-in players with a finished profile. Press → the payoff plays at once from the local engine pass (`sendPoints`), chips clear, then the phone is asked for its position (4 s timeout, `maximumAge` 30 s; failure → `geo: null`), the sends are queued and synced. The dock shows `+points // NN SENT // SYNCING | QUEUED | SAVED`; the server's number replaces the prediction quietly. Notices after the answer: `UNVERIFIED // LOCATION`, `OUTSIDE HOURS`, `NEW SET` (tapped after a reset).
- **Payoff** (`apps/web/src/log/Payoff.tsx`, GSAP, 900 ms): the selected wall pulls back 2 px, vermilion floods its faces by dither density with the `commit` haptic, the points tally counts up in mono above the wall, then it fades. Reduced motion: one 150 ms fade of the tally, nothing moves. Every tween is killed on unmount.

## Known gaps

- Sends are queued only after the position answer (≤ 4 s, longer while a first-time permission prompt is open). Closing the app in that window loses that LOG; the payoff has already played.
- The queue is per device, not per account: sends queued by one player and synced after another signs in on the same browser are logged as the second player.
- A request the server refuses outright (400/401/403) stays queued and retries with backoff; nothing drops it.
- Two very fast LOG presses can submit the same marks twice; the second set is stored as repeats (no points, no XP).
- The response for a replayed send recomputes its points from the stored row and the climb's current grade; a regrade between the two posts would change that number (the ledger row itself is untouched).
- Web bundle is 604 kB (idb, the engine and the payoff added ~26 kB); lazy-loading the map is still open from Task 8.
