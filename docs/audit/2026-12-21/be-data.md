# Back-end data integrity audit (be-data), 2026-12-21

Read-only pass over `apps/worker`. Nothing was run (no tests, no wrangler, no dev server). Paths are relative to `apps/worker/`.

## What I read

Read in full:
- `src/routes/log.ts`, `src/routes/checkin.ts`, `src/routes/sessions.ts`, `src/routes/projects.ts`, `src/routes/ratings.ts`, `src/routes/ascents.ts` (delete/edit a send), `src/routes/league.ts`, `src/routes/feedReactions.ts`, `src/routes/weeks.ts` (most), `src/routes/privacy.ts` (delete/restore)
- `src/gym-room.ts` (all 920 lines), `src/league.ts`, `src/bounties.ts`, `src/purge.ts`, `src/visits.ts`, `src/voids.ts`, `src/placement.ts`, `src/projects.ts`, `src/ratings.ts`, `src/takes.ts`, `src/game.ts`, `src/triedDays.ts`
- `src/sets/fresh.ts` (startNewSet, applyFreshProgress), the banking batch in `src/sets/lifecycle.ts`
- `src/index.ts` cron handler, `src/names.ts` forgetEverywhere
- `packages/engine/src/league.ts` weekOf, the duplicate handling in `packages/engine/src/layers.ts`, limits in `packages/engine/src/config.ts`, `LogRequestSchema` in `packages/shared/src/api.ts`
- Migrations: every `CREATE INDEX` and `CREATE TRIGGER` across all 76 files; full text of 0002, 0016, 0017 (part), 0058 to 0060, 0063, 0064, 0066, 0068 to 0071, 0080, 0081
- `src/db/schema.ts`: gyms, player_tiers to ascents, ascent_voids, ledgers, bounties, events, climb_comments; table list for the rest

Did not get to: `src/db/snapshot.ts` beyond the seed guard, `src/sync/*` and `src/plastic/*` (Plastic writes), `src/setter/*` and `src/spray/*` write paths, `src/push/*`, `src/routes/crew.ts`, `src/routes/imports.ts`, `src/routes/lists.ts`, `src/routes/me.ts` beyond profile and ink, `writeRecaps`, migrations 0061, 0062, 0065, 0067, 0072 to 0079 line by line.

## How the write paths fit together (map)

- **A send** (`POST /api/log`): per-minute limiter row in `log_requests` (one statement, race-safe) -> dedupe on `ascents.client_id` (unique index) -> read climbs, prior sends, placement window, hourly count -> ONE `db.batch`: visit rows, ascents, send XP (`INSERT ... WHERE NOT EXISTS`), `player_tiers` upsert. That batch is atomic. After it, best-effort and one-shot: GymRoom.applyAscents (live map), capture XP, push nudge, fresh-set bar, climb bounties. A parallel post that loses the `client_id` race is retried once and deduped.
- **Game off** (memorial, katy): the send is saved with `reason = 'game_off'`, `counts_for_territory = 0`, no XP, no tier, no room call.
- **Delete a send**: a row in `ascent_voids`; the ascent stays. Game readers read voided rows on purpose; history readers add `NOT_VOID`.
- **GymRoom** (one Durable Object per gym slug): derived cache of territory. D1 is the truth. All calls run one at a time (`serial`). Alarm every 15 minutes: releases held sends, reloads from D1, rescoring. State in storage: `meta`, `l:<layer>`, `t`, `tf`, `prev`, `snapWeek`, `prevAt:<week>` (last 4), `slug`. Bounded.
- **League**: scores are summed live from `xp_ledger` by `created_at`; `league_members` holds floors and results. Close and open are idempotent (`INSERT OR IGNORE`, `WHERE result IS NULL`). League weeks start Thursday since 2026-12-10 (`weekOf`), personal weeks (You, goals) start Monday.
- **Purge**: 30 days after delete, one D1 batch per player, then a territory rebuild per touched gym (owed until it succeeds).

## Things I checked that are fine

- `LOG_MAX_SENDS` is 40, so the `IN (?, ...)` lists in log.ts stay under D1's 100 bound parameters.
- The engine dedupes two first sends of one climb by one player (`dupKey` in layers.ts), so a duplicate row cannot double territory. Send XP and capture XP are guarded in SQL.
- Banking a set is one batch guarded by "set still up"; a double strip cannot bank twice.
- Restore and purge cannot cross: restore needs `deleted_at > now - 30d`, purge takes `<= scheduledTime - 30d`.
- No spray or setter table has an append-only trigger that would abort the purge batch.
- Unverified sends earning send XP is intended (test/log.test.ts:392).
- Tries can double-count when a POST's answer is lost: known and noted in `apps/web/src/log/tryQueue.ts:4`. Not re-filed.
- Open hours never cross midnight in the seeded gyms, so `isOpenAt`'s string compare is safe today.

## Findings

### be-data-1 (medium, defect) No index on `xp_ledger.ref_id`; four hot queries scan the whole ledger per send
`migrations/0000_init.sql:229` and `0010_league.sql:18` give `xp_ledger` only `(user_id)` and `(gym_id, created_at)`. These look rows up by `ref_id` with no user or gym in the predicate:
- `src/routes/sessions.ts:48` runs `(SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind IN (...) AND x.ref_id = a.id)` once per ascent in the 84-day window. A climber with 300 sends makes 300 full scans of the ledger each time You opens.
- `src/routes/log.ts:215` (dedupe replay), `log.ts:253` (prior sends, `EXISTS ... x.ref_id = ascents.id`), `log.ts:130` (`CAPTURE_XP_SQL`), `src/routes/scout.ts:101`.
The ledger gains a row for every send, capture, bounty and bank, so cost grows as sends x ledger size. D1 bills rows read and has a per-query time limit; this is the first query in the app that will time out as the pilot grows.
Fix: migration `CREATE INDEX xp_ledger_ref_idx ON xp_ledger (ref_id, kind)`; add it to schema.ts.

### be-data-2 (medium, defect) Purge leaves reactions on the purged player's sessions and milestones
`src/purge.ts:110` deletes reactions where the target is their `ascent`, `banner` or `fa`. `src/routes/feedReactions.ts:58` also writes `target_type` `session` and `milestone`, whose `target_id` is `{userId}:{gym}:{day}` or `{userId}:{kind}:{value}`. After the purge those rows stay forever and still carry the deleted player's id (the thing the purge promises to remove). 
Fix: add to the first statement: `OR (target_type IN ('session','milestone') AND target_id > ?1 || ':' AND target_id < ?1 || ';')` (the same range test `src/inbox/items.ts:152` uses).

### be-data-3 (medium, defect) Purge leaves setter push devices and the setter link
`OWN_TABLES` (`src/purge.ts:19`) has no `setter_push_subs`, `setter_push_prefs`; `setter_staff.user_id` is never cleared. A setter who deletes their account keeps push endpoints / APNs tokens stored under their id after the purge, and `src/setter/notify.ts:84-86` keeps sending setter notices to that device for as long as the staff row points at the id (from the moment of delete, not only after 30 days). `events.user_id` is also untouched but nothing writes that table.
Fix: in the purge batch delete from `setter_push_subs` and `setter_push_prefs` by `user_id` and `UPDATE setter_staff SET user_id = NULL WHERE user_id = ?`; on `/api/me/privacy/delete` drop the setter push subs straight away.

### be-data-4 (medium, defect) A rename never reaches the live map
`src/routes/me.ts:157` (POST /api/me/profile) updates `players.display_name` and does not call `forgetEverywhere`, unlike the ink save 20 lines below (`me.ts:176`) and the privacy toggle. GymRoom caches names in memory (`gym-room.ts:80`, `fillNames` only reads ids it has not seen). A climber who changes their name keeps the old one on wall standings, the territory sides and every socket snapshot until the room is evicted; on a busy evening that is hours. 
Fix: after the upsert, `forgetEverywhere(c.env, [u.id])` in a try/catch as the ink route does.

### be-data-5 (medium, defect) The room's alarm reads every ascent the gym has ever had, every 15 minutes, in gyms with the game off too
`src/gym-room.ts:842` and `:877` filter on `hold_until` with only `gym_id` indexed, so each tick walks all of the gym's ascents twice; `loadContext` then runs twice on a cold room (`:837` and the `recompute(true)` at `:859`). The alarm re-arms forever once a room has been touched, and `forgetEverywhere` / `onSetEvent` touch every gym's room, so memorial and katy (game off, nothing to score) tick 96 times a day each. Rows read grow with total history, not with live sets.
Fix: partial index `CREATE INDEX ascents_hold_idx ON ascents (gym_id, hold_until) WHERE hold_until IS NOT NULL`; reuse the context loaded by `recompute(true)`; skip the alarm body (or do not re-arm) when `gameOn` is false for the slug.

### be-data-6 (medium, defect) After-commit steps of a send run once and are never repaired
`src/routes/log.ts:437` commits the ascents; fresh-set progress (`:496`), climb bounties (`:508`), capture XP (`:470`) run after it, each in a try/catch that only logs. If the Worker is cut off or one of them throws, the client's retry is answered from the dedupe step (`:222`) and returns before any of them. Results: `sets.fresh_progress` (a counter, `src/sets/fresh.ts:139`) stays short, a climb bounty the climber earned is never paid, a wall taken pays no capture XP. Nothing reconciles them later (only the 72 h clock rescues the fresh bar).
Fix: make them recomputable: derive fresh progress with a count of counting first sends on the set (plus the Plastic delta) instead of `+ delta`; on a dedupe replay, call `claimClimbBounties` again for the stored ascents (it is idempotent by ledger id).

### be-data-7 (medium, defect) A send with a tap time before its set started is saved at that time
`src/routes/log.ts:288`: `effectiveAt = Math.min(s.tappedAt, now)`; `tappedAt` only has `min(0)` in `packages/shared/src/api.ts:397`. A phone with a wrong clock (or `tappedAt: 0`) gets its send accepted with `effective_at` weeks or decades back, reason `stale`. The send is then outside the 84-day You window (`sessions.ts:50`), so the climber cannot see or re-date it, yet the climb reads as sent: tries answer 409 (`projects.ts:31`), send XP is paid, and a later real send is not a first send for tries. Back-dated sends (`day`) are clamped to the set start (`visits.ts:91`); live ones are not.
Fix: clamp `effectiveAt` to `max(tappedAt, climb.set_started_at)` or reject with `bad_day` when `tappedAt < set_started_at`.

### be-data-8 (low, defect) Nothing stops two first sends of one climb by one player
`priorRows` (`log.ts:251`) is read before the batch and there is no unique index on `(user_id, climb_id) WHERE is_repeat = 0`. Two devices, or the offline queue and a live tap, posting different `clientId`s for the same climb at the same moment both insert `is_repeat = 0, counts = 1`. Territory and XP are safe (engine and SQL guards), but history shows the climb twice as a first send, session and week counts are one high, `tries_before` is stored twice and the fresh bar gets 2. Also, a send that did not count (unverified, game off) never marks the climb used, so at memorial and katy every extra tap that the client does not flag `isRepeat` is another first send.
Fix: decide `is_repeat` inside the insert (`INSERT ... SELECT ..., EXISTS(prior first send) ...`) or treat any prior non-void first send as making the next one a repeat for history.

### be-data-9 (low, defect) A weekly close that is retried can pay two people for one podium place or one held wall
`src/league.ts:57-60` and `:71-74`: the ledger id is `${ref}:${userId}`. The comment says a repeat is a no-op, which holds only if the same person is computed again. `closeWeek` pays, then ranks, then writes results; if the results batch fails the week stays open and the next tick recomputes from `GymRoom.standingsAt`, which reads sets live NOW and holds released by wall-clock now (`gym-room.ts:703`, `:203`). A set stripped or a hold released between the two runs changes who is first, and both get the XP.
Fix: make the id `${ref}` alone (one row per place / per wall), as the climb bounty's full reward does (`bounties.ts:204`).

### be-data-10 (low, defect) A held send's climb bounty lands in a week that is already closed
`src/gym-room.ts:884` stamps the bounty at `a.logged_at`. Holds last 24 h (`config.ts:32`). A send logged Wednesday evening whose hold clears Thursday evening (after the Thursday 00:00 close) writes bounty XP dated Wednesday: it is in nobody's `final_veks` and not in the new week either, so it never counts toward a division.
Fix: stamp `max(a.logged_at, start of the current league week)` when the send's week has closed, or `now`.

### be-data-11 (low, defect) `prevAt:` snapshots are written and never read
`src/gym-room.ts:473` saves who held each area at the week's end "so a late close ranks ties as at endsAt"; no code reads `prevAt:` (`podiumAt`/`standingsAt` do not take it). A late close therefore ranks ties by today's holders. Dead storage writes each week.
Fix: either pass the snapshot into `standingsAt` for a late close or delete `snapshotPrevHolders`.

### be-data-12 (low, defect) `GET /api/gyms/:slug/league` does writes and Durable Object work for signed-out callers
`src/routes/league.ts:36-42` runs `ensureBounties` and `ensureWeek` (D1 writes, `getState`, and on a close two full `loadContext` reads) on every GET, before any auth. The cron already does this every 10 minutes. Anyone can loop the URL and make the room reload from D1.
Fix: drop the lazy roll from the GET (serve what is stored) or run it only for a signed-in player and at most once a minute.

### be-data-13 (low, defect) `GET /api/me/weeks` and the goal PUT read every send the player has ever logged
`src/routes/weeks.ts:17-24` has no lower bound on `effective_at` (and `spraySendsOf(... since: 0)`), and the PUT runs it twice. Needed for the streak, but it grows without limit and is joined to three tables.
Fix: bound to the weeks shown plus a stored best-streak, or select only `(effective_at, gym_id)`.

### be-data-14 (low, defect) schema.ts no longer matches the migrations
`src/db/schema.ts:299-300` declares `ascents_user_climb_idx` twice; `weekly_goals`, every `setter_*` table and `plastic_sends` are missing. Only `src/auth.ts:17` uses the file at run time (four auth tables), so nothing breaks today, but `drizzle-kit generate` (`drizzle.config.ts`) would emit a migration that drops the missing tables. Migration numbers 0058 and 0059 are each used twice and 0029, 0042, 0048 to 0054 are unused (harmless: wrangler orders by file name).
Fix: remove the duplicate line; add a comment at the top that migrations are hand-written and drizzle-kit must not be run, or bring the file up to date.

### be-data-15 (low, design-choice) `layer_events` can never be pruned
`migrations/0016_account_purge.sql` makes `layer_events_no_delete` unconditional. Every flip writes two rows and every contested turn up to five. Reads are indexed, so this is storage growth only; say so in STATUS or allow deletes older than a set age.

## Not shipped / out of area
None met in this area.

## Dropped
Six smaller notes not filed: reaction toggle is delete-then-insert (a double tap can end "on"); mid-week league joiners racing can overfill a group by one; the delete-send hourly limit is count-then-insert; `ratings` PUT cleans the empty row in a second statement; soft-deleted players stay in league groups for the 30 days; `recordEvents` loses replay events when its one D1 batch fails (documented as best effort).
