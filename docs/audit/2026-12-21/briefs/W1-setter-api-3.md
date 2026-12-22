# Fix brief W1-setter-api-3

3 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## sec-setter-5 (low, effort S)
**Strip and delete accept climbs from past sets**

- File: `apps/worker/src/setter/strip.ts:66`
- What goes wrong: POST /climbs/strip and DELETE /climbs/:id select by id with only stripped_at and deleted_at checks; the set's status is never checked (tag and edit-many refuse past sets). A setter with an old tab or the history view sends the id of a climb from last month's set: it is marked stripped or deleted, its archived live climb gets removed_at, and it drops out of history and 'put back up'. Any setter can do it.
- Suggested fix: Refuse rows whose set status is 'past' with 409 not_editable.
- Second reader's note: strip.ts:66-110: both selects filter only on stripped_at/deleted_at, and takeDown never checks set_status for 'past'. endSetAndBank (sets/lifecycle.ts) does not set removed_at on an ended set's climbs, so the archived live climb does get removed_at, and 'put back up' (publish.ts:107, wasLive + stripped_at IS NULL) then skips it. Lowered: the web hides strip/delete for past sets (WallScreen CardMenu editable={editable}, line 195), so it needs a stale tab or a hand-made request.

## sec-setter-12 (low, effort S)
**POST /climbs/strip answers before checking who is asking**

- File: `apps/worker/src/setter/strip.ts:93`
- What goes wrong: When no row matches, the route returns { stripped: 0 } before requireStaff runs. A signed-out caller can tell real climb or set ids (401/403) from made-up ones (200).
- Suggested fix: Require a signed-in session before the lookup.
- Second reader's note: strip.ts:93 returns { stripped: 0 } before requireStaff at 94, and nothing in front of /api/setter checks the session (index.ts:128 is CORS/origin). The same pattern is wider than strip: GET/PUT /climbs/:id (climbs.ts:195, 214), DELETE /climbs/:id (strip.ts:107) and POST /climbs/:id/publish answer 404 before any auth, and edit-many/tag call sessionEmail first (correctly). Ids are UUIDs, so the oracle has little practical value.

## sec-setter-4 (low, effort M)
**A Plastic read already running can reset walls right after a gym is adopted**

- File: `apps/worker/src/sync/scheduled.ts:112`
- What goes wrong: The sync turn checks run_by_vekt once at the start (112-116), reads Plastic for several seconds, then applySync writes. If a head setter adopts in that gap, the sync still applies its adds, removes or a wall reset to walls VEKT now owns, and the setter rows adopt just built point at climbs the sync removed.
- Suggested fix: Re-check run_by_vekt inside the apply batch with a guard row, or have adopt wait for or take the sync lease.
- Second reader's note: scheduled.ts:112-116 is the only run_by_vekt check on the sync path (runSync is called only from scheduled.ts:138; apply.ts has no check). An adopt landing between that read and applySync's writes is not seen. Real, but the window is a few seconds, it only matters when Plastic actually changed in that turn, and adopt is a once-per-gym press, so low rather than medium.

