# Audit 2026-12-21: security and safety of the setter back end

Reader: sec-setter. Read-only pass over current `main` (9833906f). Nothing was run: no tests, no builds, no servers, no network. Everything below comes from reading code with cat/grep/sed. Where a claim was not confirmed in code it says "not verified".

## What was read

- `apps/worker/src/setter/` all 41 files. Read in full: routes, access, gym, adopt, publish, publishDay, sets, strip, climbs, claims, day, days, resetPlan, due, admin, staff, colors, tags, targets, gymMenu, contacts, floor, wall, setterCards, assignment, dto, mirror, tagCheck, swaps, media, jobs, plasticSend, climberView, notices, notify, autoReports. Read the routes and guards but only skimmed the number-crunching bodies: reports.ts, exports.ts (lines 60-100), feedback.ts (lines 1-20), ropes.ts (lines 1-110), tasks.ts (lines 1-55).
- `apps/worker/src/plastic/`: write.ts, client.ts, dayPlan.ts in full; place.ts and toSnapshot.ts only grepped (no fetch, no mutation in either).
- `apps/worker/src/sync/`: scheduled.ts, apply.ts, plasticAuth.ts, source.ts in full; plan.ts lines 60-147.
- `apps/worker/src/sets/`: lifecycle.ts, putBack.ts in full; fresh.ts lines 60-155.
- `apps/worker/src/index.ts` route mounts (118-200), `auth.ts` (requireOwner), `routes/sync.ts`.
- Shared schemas: setterJobs.ts, parts of setter.ts, setterAdmin.ts, setterData.ts (csvCell).
- Migrations 0035, 0038, 0041, 0043, 0045, 0080, 0081; grep of all migrations for unique indexes on setter_sets and setter_climbs.
- Not opened: `apps/worker/.dev.vars` or any secrets file. No secret was seen in any file read.
- Not read: the web app (so whether a screen hides a button at a Plastic-run gym is "not verified" everywhere below), worker tests, the cron wiring in index.ts beyond the mounts.

## How access works

- All setter routes are mounted at `/api/setter` (index.ts:182) behind the global `nativeCors, originCheck` for `/api/*`. There is no setter-wide auth middleware: each route calls `requireStaff` itself. I checked every mutating route (list below) and every one does, except the push settings routes, which use `setterAccount` (staff of any gym or owner), and `/me`.
- `requireStaff(c, gymId, need?)` (access.ts) matches the session email, lower-cased, to a `setter_staff` row of that gym with `removed_at IS NULL`. Owners (`OWNER_EMAILS`) are head setter everywhere. A climber with no staff row gets 403. Routes that take a climb, set, wall, task, job, contact, media or report id load the row first and check staff against the row's own gym, so a setter of gym A cannot use an id from gym B. The exceptions are in findings 3 and 12.
- `requireOwner` (auth.ts:326) answers 404 to non-owners. Used by Send to Plastic and `/api/admin/sync`.
- `requireVektRun(c, gymId)` (sets.ts:21) answers 409 `not_run_by_vekt` when `setter_gyms.run_by_vekt` is not 1.
- Silver Street is `run_by_vekt = 0` today (follows Plastic since 2026-12-19) and still holds adopted setter rows linked to live climbs. That is why a missing `requireVektRun` matters right now.

## Route table

Role: S = any setter of the gym, H = head setter (admin) of the gym, O = owner. "Gym check" = how the gym is tied to the caller. "VEKT-run guard" = refuses when the gym is run by Plastic. "Touches" = climber-facing tables (`climbs`, `sets`, `gyms`, `ascents`) or setter-only.

### Reads (all GET, none write)

| Route | Role | Gym check |
|---|---|---|
| /me | signed in | lists own gyms only |
| /gyms/:slug, /gyms/:slug/staff, wall-labels, colors, tags, targets, menu, floor, due, day/:date, day ready, plans/reset, jobs, tasks, days-off, calendar, notices, ropes, climber-view, real-grades, feedback, reports/*, export/*.csv | S | slug -> gym -> staff |
| /climbs/:id, /climbs/:id/walls, /walls/:id (wall view), /sets/:id | S | row -> gym -> staff |
| /gyms/:slug/admin/walls, admin drawing, admin settings, contacts, auto-reports, /auto-report-runs/:id, /walls/:id/live-set, media sweep | H | slug or row -> gym |
| /gyms/:slug/plastic, /gyms/:slug/day/:date/plastic | O (and H row) | slug; reads Plastic, sends nothing |
| /push/settings | staff of any gym | account only |
| media file | signed URL (HMAC, 1 h), no session | key in URL |

CSV exports go through `csvCell`, which makes a leading `= + - @` inert. Good.

### Writes

| Route | File:line | Role | VEKT-run guard | Touches |
|---|---|---|---|---|
| POST /gyms/:slug/adopt | gym.ts:62 | H | n/a (it is the switch) | setter tables, flips run_by_vekt, stops sync. Finding 2, 6 |
| POST /walls/:id/sets | sets.ts:70 | S | yes | setter; with setNow publishes -> climbs, sets |
| PUT /sets/:id | sets.ts:103 | S | yes | setter |
| POST /sets/:id/fill | sets.ts:130 | S | yes | setter, climbs |
| POST /sets/:id/publish | sets.ts:169 | S | yes | climbs, sets |
| POST /climbs | sets.ts:222 | S | yes | setter, climbs |
| POST /walls/:id/live-set | sets.ts:269 | H | yes | sets |
| POST /climbs/tag | climbs.ts:103 | S | **NO** | setter + `climbs` style tags. Finding 1 |
| PUT /climbs/:id | climbs.ts:211 | S | **NO** | setter + `climbs` grade, color, pin, tags, can move the live row to another set. Finding 1 |
| POST /climbs/edit-many | climbs.ts:298 | S | **NO** | setter + `climbs`. Finding 1 |
| POST /climbs/strip, DELETE /climbs/:id | strip.ts:66, 102 | S | yes | climbs.removed_at. Finding 5, 20 |
| POST /sets/:id/strip-anchors | ropes.ts:196 | S | yes | climbs.removed_at |
| PUT /climbs/:id/route | ropes.ts:176 | S | no | setter columns only (anchor, lead_only) |
| PUT /walls/:id/rope, PUT /gyms/:slug/rope-rotation | ropes.ts:138, 162 | H | no | setter settings only |
| claims: take/leave stretch, claim, finish, style | claims.ts:170-357 | S | yes (pendingSet) | setter |
| POST /climbs/swap, PUT /climbs/:id/pair, PUT /climbs/:id/finished | swaps.ts:20, 97, 138 | S | yes | setter; finished may add a live climb |
| PUT /gyms/:slug/day/:date | day.ts:215 | S | yes | setter (hard-deletes unclaimed slots and sets) |
| POST /gyms/:slug/plans/reset | resetPlan.ts:181 | S (H for others' holds) | yes | setter (hard delete) |
| POST /gyms/:slug/day/:date/publish | publishDay.ts:105 | H | yes | climbs, sets |
| POST /climbs/:id/publish | publishDay.ts:171 | holder or H | yes | climbs |
| jobs: start, edit, set, swap, off, open, publish | jobs.ts:142-561 | S | yes | climbs, sets, ascents (set_id moves). Finding 3 |
| PUT /walls/:id/settings | due.ts:163 | H | no | setter settings only |
| PUT wall label, PUT wall order, POST restore, PUT staff role | admin.ts:190, 201, 230, 484 | H | no | setter-only, except wall order writes `walls.display_order` (not verified which table) |
| PUT /gyms/:slug/admin/settings | admin.ts:428 | H | no | **`gyms` name and timezone**. Finding 14 |
| POST retire, DELETE wall, POST admin walls, PUT wall line, POST /sets/:id/delete | admin.ts:213, 236, 317, 363, 446 | H | yes | walls, sets, climbs |
| POST/DELETE staff | staff.ts:49, 63 | H | no | setter_staff. Finding 10 |
| colors, tags, targets, menu, contacts, auto-reports (create/edit/delete) | colors.ts, tags.ts, targets.ts, gymMenu.ts, contacts.ts, autoReports.ts | H | no (run-now has its own check, autoReports.ts:229) | setter-only; menu is shown to climbers |
| PUT /gyms/:slug/climber-view | climberView.ts:31 | H | no | hides grades and setter names on the climber map |
| PUT /gyms/:slug/tag-settings | climberView.ts:62 | S | no | printing choice only |
| tasks, days-off | tasks.ts | S (delete: maker or H; days off: self or H) | no | setter-only |
| notices read, push settings/subscribe/native/unsubscribe | notices.ts | S / staff of any gym | no | own rows only |
| media upload/delete | media.ts:214, 241, 284 | S | yes | R2 + setter_media (off in production: binding commented out) |
| POST /gyms/:slug/day/:date/plastic/:wall | plasticSend.ts:198 | **O** + H row | yes (line 205) | **writes to Plastic** |

## Every path that writes to Plastic

A repo-wide grep for `plasticWrite`, `mutation` and the Plastic host found senders only in `plastic/write.ts` (mutations) and `plastic/client.ts` (queries). The web only calls the worker. `sync/*` is read-only.

| # | What | Where | What it sends | Guards | Could it touch a climb outside a wall reset? | Owner gated |
|---|---|---|---|---|---|---|
| P1 | `createWallSet` | write.ts:208 (`sendNewSet`) | a new, not-yet-live set on one wall (`set_immediately: false`), a note built by `vektNoteOf(date)`, the planned climbs | mutation allowlist (write.ts:49-63); route needs owner, token present, `run_by_vekt = 1`, a plan key that matches today's plan, a claim row in `plastic_sends` | No. It only adds a pending set. It does not strip or replace the live set. | yes |
| P2 | `updateClimb` (dots) | write.ts:251 | for each climb in the set it just made: every field Plastic already holds, echoed back, plus the dot location | only climbs whose `wall_set_id` equals the set VEKT made (write.ts:250); stops if the set's status changed (252) | Only climbs VEKT created in that set. Weakness: the echoed fields were read once at write.ts:232, so a setter editing one of those new climbs in Plastic during the send gets that edit overwritten (finding 17). | yes |
| P3 | `createClimb` | write.ts:274 (`sendLive`) | up to 10 new climbs into the wall's live set | `proveOnlyAdded` compares the set before and after | No. Adds only. | yes |
| P4 | `updateClimb` (dots, live) | write.ts:282 | dot location for the climbs P3 just made | same id set as P3 | Only climbs it just made. | yes |
| P5 | token refresh | sync/plasticAuth.ts | a POST that trades the refresh token for an access token | none needed; token never logged | No climb data. | cron and owner paths |

No code path sends `updateWall`, a strip, a delete, or an edit to a climb VEKT did not just create. That matches the hard rule. STATUS line 66 still says `createWallSet` was never tried on real Plastic, so P1 is unproven against the real service.

Two leftovers, both low: a resume finds its own set by note among the wall's last 5 sets (write.ts:191-195), so a sixth set made in Plastic meanwhile could make a resume create a second pending set (not verified); and resetting a VEKT plan that was already sent leaves the pending set behind in Plastic (finding 18).

## Findings

### 1. Three climb-edit routes write to the climber map at a Plastic-run gym (high, defect)
`climbs.ts:211` (PUT /climbs/:id), `:103` (POST /climbs/tag), `:298` (POST /climbs/edit-many) call `requireStaff` but not `requireVektRun`. Each mirrors onto the live `climbs` row through `live_climb_id` (grade label and number, `grade_source = 'setter'`, hold color, pin, style tags). PUT with `wallId` also moves the live row to another wall's set (climbs.ts:265-274). Every other route that touches `climbs` has the guard.
Scenario: Silver Street is run by Plastic and still has adopted setter rows. A setter opens a climb in VEKT and saves a new grade. Climbers see the VEKT grade until the next Plastic read puts Plastic's back (`sync/plan.ts:89-97` re-applies Plastic's grade, color and pin when they differ). Style tags are never put back, and a climb Plastic has no grade for keeps VEKT's. A wall move makes the sync see that climb as gone from one wall and new on the other.
Fix: call `requireVektRun(c, row.gym_id)` in all three, as strip.ts does. Web check (read only): `WallScreen.tsx:195` hides editing on the wall screen when `runByVekt` is false, but `ClimbScreen.tsx` (the `/setter/$gym/climb/$climb` page) has no such check, so a link, bookmark or old tab still reaches a working editor.

### 2. Two adopt presses at once duplicate every current set and climb (medium, defect)
`adopt.ts:31-32` reads `run_by_vekt` and returns early if set; the write is one batch at `:172`. Nothing in the batch re-checks the flag, and no unique index allows only one `current` setter set per wall or one setter climb per `live_climb_id` (only `setter_sets_one_pending_uq` and `setter_climbs_place_uq` exist).
Scenario: a head setter double-taps Adopt, or two head setters press it together. Both requests pass the read (adopt does many reads first, so the window is wide), both batches run, and every wall ends with two current setter sets and two setter climbs per live climb. Counts, reports and due dates double, and there is no route that undoes an adopt.
Fix: put a guard in the batch (`setter_guard` insert when `run_by_vekt = 1`, as other routes do), or add a unique index on `setter_sets (wall_id) WHERE status = 'current'`. PR #228 fixed the one-after-another case; this is the at-the-same-time case.

### 3. Setting-day job writes are keyed on client-made ids with no gym or wall scope (medium, defect)
Spot ids are UUIDs chosen by the client (`NewJobSchema`). `checkSpots` (jobs.ts:127) checks walls and colors, never that a spot id is unused. Then:
- publish: `INSERT INTO setter_climbs ... ON CONFLICT (id) DO UPDATE SET set_id, wall_id, ... deleted_at = NULL, stripped_at = NULL` (jobs.ts:548-555);
- take back: `UPDATE climbs SET removed_at = ? WHERE removed_at IS NULL AND source_id IN (spots)` and `UPDATE setter_climbs SET deleted_at ... WHERE id IN (spots)` (jobs.ts:451-452);
- fix after publish: `UPDATE climbs ... WHERE source_id = ?` and `UPDATE setter_climbs ... WHERE id = ?` (jobs.ts:213-214).
Scenario: a setter at gym A who knows the id of a setter climb at gym B (or on another wall of their own gym) starts a job with that id as a spot and publishes: gym B's climb row is moved into gym A's set. Pressing take back then removes gym B's live climb from the map. It needs a known UUID and a staff login, so it is not an open door, but it is the one place a setter can act outside their gym.
Fix: refuse a new job or added spot whose id already exists in `setter_climbs` outside this job; add `AND set_id IN (sets of this gym)` to the three updates.

### 4. A Plastic read already under way can reset walls just after a gym is adopted (medium, defect)
`sync/scheduled.ts:112-116` checks `run_by_vekt` once at the start of a turn, then reads Plastic for seconds, then `applySync` writes. An adopt that lands in between is not seen.
Scenario: the head setter adopts at the moment the ten-minute sync is mid-read. The sync then applies its plan (adds, removes, possibly a wall reset) to walls VEKT now owns, and the setter rows adopt just built point at climbs the sync removed.
Fix: re-check the flag inside the apply batch (a guard row), or have adopt take the sync's lease.

### 5. Strip and delete accept climbs of past sets (medium, defect)
`strip.ts:66-120` select by id with `stripped_at IS NULL AND deleted_at IS NULL` and never check the set's status. `/climbs/tag` and `/climbs/edit-many` refuse past sets (climbs.ts:139, 316); these do not.
Scenario: a setter sends the id of a climb from last month's set (old tab, or the history view). It is marked stripped or deleted, its archived live climb gets `removed_at` (strip.ts:42), and it drops out of history and "put back up".
Fix: refuse rows whose set status is `past`.

### 6. Adopt is a head-setter button, it stops the Plastic sync, and nothing reverses it (medium, design-choice)
`gym.ts:62-67` needs `admin`, not owner. Adopting flips `run_by_vekt`, after which `sync/scheduled.ts` skips the gym.
Scenario: a head setter at Silver Street presses Adopt out of curiosity. The climber map stops following Plastic until the owner fixes the flag by hand in D1.
Choice for the owner: make adopt owner-only (like Send to Plastic), or keep it and add an owner-only way back.

### 7. A publish that fails at the last step leaves the wall up but the set still "pending" (medium, defect)
`publish.ts:153-160`: the try/catch covers `endSetAndBank` and `startNewSet`. The final batch at `:161` (set becomes current, climbs get their live ids) is outside it.
Scenario A: the final batch fails (D1 hiccup). The new live set is on the climber map; the setter set stays pending with its publish stamp. After 60 seconds a re-press claims it again, ends the minute-old live set (banking it) and starts another. Sends logged in that minute sit on an ended set.
Scenario B: `startNewSet` throws after `endSetAndBank` succeeded. The stamp is restored but the old set is already ended: the wall is bare on the map until someone presses publish again.
Fix: on a retry, if a live set started at the stamped time exists for the wall, reuse it instead of ending it; for B, put end and start in one batch or put the old set back in the catch.

### 8. Publishing a day or a job is wall-by-wall with no all-or-nothing (medium, defect)
`publishDay.ts:125-148` loops walls calling `publishSet`; `jobs.ts:580` does `putUp` per wall.
Scenario: wall 2 of 5 throws. Wall 1 is live, walls 2-5 are not, and the request answers 500. A re-press finishes the rest, so no data is lost, but climbers see half a reset and the setter sees an error with no word on which walls went up.
Fix: catch per wall and answer with which walls went up and which did not.

### 9. Who may publish is not the same rule everywhere (medium, design-choice)
Publishing a whole day needs a head setter (publishDay.ts:108). But any setter can publish a single set (sets.ts:169), create a set with `setNow` (sets.ts:70), publish a job, take a published job back off the map (`/jobs/:id/open`, jobs.ts:429), put a job back (`/off`), and strip a whole wall (strip.ts:66). Tag settings are any setter (climberView.ts:62) while the other climber-view settings are head setter.
Choice for the owner: either "going live is a head-setter act" everywhere, or drop the head-setter rule from day publish.

### 10. Adding staff can remove the last head setter (low, defect)
`staff.ts:55-56` upserts on (gym, email) and overwrites `role`. The last-admin check lives only in the role route (admin.ts:489).
Scenario: the only head setter re-adds their own email (or the other admin's) as "setter". The gym has no head setter; only the owner can fix it.
Fix: run the same last-admin condition in the upsert, or refuse an add that changes an existing active row's role.

### 11. PUT /climbs/:id edits climbs of past sets and stripped climbs (low, defect)
`climbs.ts:211-262` has no `past` or `stripped_at` refusal (only the move branch checks `stripped_at`). A past, unstripped climb still has `live_climb_id`, so the edit mirrors onto its archived `climbs` row.
Scenario: a setter regrades a climb from an old set; history and old recaps now show the new grade.
Fix: answer 409 `not_editable` as edit-many does.

### 12. POST /climbs/strip answers before checking who is asking (low, defect)
`strip.ts:93`: when no row matches, it returns `{ stripped: 0 }` before `requireStaff`.
Scenario: a signed-out caller can tell real climb ids (401/403) from made-up ones (200). Small leak.
Fix: require a session first.

### 13. "Set now" ignores a lost publish (low, defect)
`sets.ts:99` does not read `publishSet(...).lost`. Also `sets.ts:87-99` runs insert set, insert climbs and publish as three steps.
Scenario: publish loses its claim, or the climb insert fails; the route answers 200 (or 500) with the set left pending, and that pending set then blocks the wall (`pending_exists`).
Fix: answer 409 on `lost`; insert set and climbs in one batch.

### 14. A head setter can rename the gym and change its time zone, Plastic-run or not (low, design-choice)
`admin.ts:428-442` writes `gyms.name` and `gyms.timezone`, which climbers see and which every day boundary uses.
Choice: owner-only, or leave.

### 15. The day plan save skips its stale check when the client omits `rev` (low, defect)
`day.ts:230`: the check only runs when `plan.rev` is present.
Scenario: an older client build saves over a newer plan and hard-deletes slots a colleague just added.
Fix: make `rev` required.

### 16. Setter ids on a climb are never checked against the gym's staff (low, defect)
`climbs.ts:225, 341` store `setterIds` as sent. A wrong or other-gym id just shows no name, but reports count by these ids.
Fix: check them like tasks.ts `checkRefs` does.

### 17. The Plastic dot write can overwrite an edit made in Plastic during the send (low, defect)
`plastic/write.ts:232-251` reads the new set once, then echoes each climb's fields with its dot, 300 ms or more apart.
Scenario: during a 36-climb send a setter fixes a grade on one of those new climbs in Plastic; the dot write puts the old grade back. Only climbs VEKT just made are affected.
Fix: re-read the climb right before its write, or accept and note it.

### 18. Resetting a plan already sent to Plastic leaves the pending set in Plastic (low, design-choice)
`resetPlan.ts:162` drops the VEKT plan; the DTO carries `inPlastic` but nothing tells the user to clean Plastic up, and VEKT rightly never deletes there.
Choice: block the reset, or show a "remove it in Plastic by hand" notice.

### 19. Hard deletes leave photos and videos behind (low, defect)
`resetPlan.ts:162`, `day.ts:335-339`, `admin.ts:468` delete climbs and sets without removing their `setter_media` rows or R2 objects (0045 has no foreign key). Media is off in production today, so this bites when it is switched on. The admin sweep may collect them (not verified).

### 20. Small ones
- `claims.ts:357` (`/climbs/:id/style`) does not run `checkTags`, so an unknown tag key can be stored.
- `colors.ts:36`: changing a color's hex does not re-mirror live climbs; the map keeps the old color until each climb is saved again.
- Removed staff keep their claims on pending slots; nobody but a head setter can take them.
- `requireStaff` does not look at `players.deleted_at`; a setter who deleted their climber account still has setter access by email (probably intended).
- `jobs.ts:188-190`: a `claim` edit's color is checked but a color deleted later fails at publish with a foreign-key error (not verified).
- `takeWallDown` (admin.ts:87-99) is several steps, not one batch.

## Checked and found fine

- Climber reaching setter routes: no. Every route checks staff; non-staff get 403, the owner routes 404.
- Setter of gym A on gym B: no, apart from finding 3.
- Send to Plastic: owner-only, token-checked, VEKT-run-checked, stale-plan-checked, allowlisted to three mutations.
- Sync and the day plan read: queries only.
- Double publish of one set: the `published_at` compare-and-set at publish.ts:143-151 lets one caller win.
- Double start of a job: same id from the same gym answers the existing job; from another gym 409.
- Bank on reset: `endSetAndBank` is one guarded batch and safe to repeat.
- CSV exports neutralize formula cells; report HTML escapes every name.
- Push subscribe only accepts https endpoints.

## Not verified

- Whether any web screen hides the climb editor, strip, or Adopt at a Plastic-run gym.
- D1 queries per request. write.ts:105 says D1 Free allows 50; `publishSet` does one color lookup per climb (publish.ts:126) and a day publish repeats that per wall, and `fill` can add many climbs one at a time (sets.ts:141). If the account is on the free plan, a big day publish could hit the cap mid-loop and land in finding 8. I found no evidence of the plan.
- `jobs.ts:410` archives a set without banking when a job is put back; I did not trace whether sends logged in between are kept.
- Whether a job's `putUp` and a set publish can run on the same wall at once.
- STATUS line 32 (the adopt note) looks stale against line 218 (#228 merged).

## Late checks and final ranking (added after a second pass)

- Finding 2 lowered to medium: the web Adopt button is disabled while its request runs (`GymScreen.tsx`, `disabled={busy}`), so one person double-tapping is covered. Two head setters, two devices, or a retry after a timeout are not. Lead the fix with the in-batch guard; a new unique index could fail on rows that already exist.
- Finding 3 stays medium: I grepped `apps/worker/src/routes/*.ts` for `sourceId` / `source_id` and found none, so climber-facing routes there do not hand out setter climb ids. It needs a staff login at a VEKT-run gym plus an id from the other gym. Not verified: whether Plastic's own climb ids pass `z.uuid()`; if they do, the `climbs.source_id` updates at jobs.ts:213 and :451 could also match a Plastic-synced climb at another gym.
- New finding 21 (low, defect): no index allows only one active set per wall in `sets`. `startNewSet` (sets/fresh.ts:74-78) reads for a live set and then inserts. A set publish (lock: `setter_sets.published_at`) and a job publish (lock: `setter_jobs.busy_at`, jobs.ts:506-516) on the same wall at the same moment hold different locks, so both could pass the read and leave two live sets on one wall. Not reproduced. Fix: a unique index on `sets (wall_id) WHERE ended_at IS NULL AND status != 'archived'`, after checking existing rows.
- D1 plan: no mention of the plan in STATUS, wrangler.jsonc or CLAUDE.md. Left as "not verified".
- Remaining sections read in this pass: plastic/place.ts (pure geometry), sets/fresh.ts 1-60, sync/plan.ts 1-60, exports.ts 60-100, tasks.ts 1-55. Still only skimmed: reports.ts bodies (routes all `requireStaff`; I did not check line by line whether a report returns climber identities), ropes.ts 1-110 (helpers), feedback.ts 1-20, plastic/toSnapshot.ts (grep only).
- Finding 20's small items are reported one by one in the structured result (style tags unchecked, color hex not mirrored, job color deleted before publish, `takeWallDown` not one batch). "Removed staff keep claims" and "deleted climber account keeps setter access" stay here only: no single line to point at.

Order for the structured result: 1, 3, 2, 4, 5, 7, 8, 6, 9, then the lows.
