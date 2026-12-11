# S6 Reset that keeps old problems: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gym staff can reset a spray wall without losing a single problem.
- **New photo (full reset).** Staff publish a new photo, as S1 already allows. Before it goes live they now see a plain warning with the numbers: how many problems and sends move to `Past versions`, and how many drafts can no longer be published. Every problem stays on the photo it was set on.
- **Climbers keep the old problems.** They open a wall's `Past versions` (each with its dates), browse the old problems with S4's list on the old photo, open them, and log, like, vote and comment as before. A problem reached from a session row, a list or a direct link says plainly that it is on the photo from before the reset.
- **Same photo (partial reset).** When staff take holds off on the current photo (S2's editor), Save first lists the problems that use those holds. The problems stay, with the hold shown as taken off, as S3 draws it.
- **Staff see hold use.** On any published photo, staff can turn on a hold-use heatmap: each hold shaded by how many published problems use it, with the number on tap and a legend in words.
- **Climbers filter by a hold.** The filter sheet gains `Problems using a hold`, which S4 and S5 left to S6.
- **Staff copy outlines.** On a new photo taken from the same spot, staff can copy the last photo's hold outlines as a starting point.

Nothing is deleted by a reset, and nothing here is in the game.

**Architecture:**
- **No migration.**
  - A photo's "replaced at" is the next version's `published_at`. Versions are consecutive per wall (S1 sets `max(version) + 1` at publish, published photos are never deleted, and there is no undo of a publish), so `(wall_id, version + 1)` reads it through S1's `spray_wall_photos_version_uq`.
  - Every new read uses an existing index: `spray_problems_photo_idx`, the `spray_problem_holds` primary key `(problem_id, hold_id)`, and `spray_problem_holds_hold_idx`.
  - `git log --all -- 'apps/worker/migrations/0078*'` is empty today. If the builder finds they need a migration after all, they take the next free number after `0077` and stop to note it as a Departure.
- **New worker module** `apps/worker/src/spray/reset.ts` exports `sprayResetRoutes`, mounted on `/api/spray` after `spraySocialRoutes`:
  - `GET /walls/:id/photos`: the wall's published photos, newest first, with dates and per-viewer problem counts.
  - `GET /photos/:id/hold-use` (staff): problem counts per hold, by role.
  - `POST /photos/:id/hold-check` (staff): which problems use a given set of hold ids. The body is a JSON list; no write happens.
  - The SQL fragments live in a new leaf module, `apps/worker/src/spray/photoSql.ts`, that imports nothing from `spray/`: `REPLACED_AT_SQL` (read by `problems.ts` when it builds `PROBLEM_COLUMNS` at load time, the reason `history.ts` is a leaf) and `HOLD_USE_PROBLEM`, the one "which problems count" fragment the heatmap, the check and the reset counts all use.
- **Changed routes:**
  - S1's `GET /walls/:id` gains `pastCount` and, for staff with a draft photo over a current one, `reset: { problems, sends, drafts }`. This costs one more statement.
  - S3's `GET /problems/:id` (and every write answer built by `toProblem`) gains `photo.replacedAt`. This adds one column to `PROBLEM_COLUMNS`.
  - S4's browse gains the `hold` query key.
  - S3's unused `GET /walls/:id/problems` is deleted (S4 left it to S6).
- **Rules in one place:** `packages/shared/src/sprayReset.ts` holds:
  - the constants;
  - `SprayPhotoHistorySchema`, `SprayHoldUseSchema`, `SprayHoldCheckBodySchema`, `SprayHoldCheckSchema`;
  - `heatBin(n)`, the five bins shared by the overlay and the legend.
- **Web**, in `apps/web/src/spray/`:
  - `PastVersions.tsx`: the list at `/spray/$wallId/past`.
  - `PastPhoto.tsx`: one old photo with its problems at `/spray/$wallId/past/$photoId`.
  - `HoldUse.tsx`: the overlay styles, the legend, the tap readout and the screen-reader summary.
  - `HoldFilterPicker.tsx`: pick a hold for the filter.
  - `resetApi.ts`, `useReset.ts`, `resetCopy.ts`.
  - `SprayWallScreen.tsx`, `StaffPhotoPanel.tsx`, `HoldEditor.tsx`, `holdEdits.ts`, `ProblemView.tsx`, `ProblemSetter.tsx`, `ProblemBrowser.tsx`, `BrowseFilterSheet.tsx` and `browseFilter.ts` gain the S6 pieces.
  - `router.tsx` gains two routes.

**Tech Stack:**
- Cloudflare Worker (Hono, D1), with zod in `packages/shared`.
- React 19 with TanStack Router and Query (S4's `useBrowse.ts`, S2's `useHolds`).
- Vitest. Worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts` and the S2 to S5 helpers. Web tests use `renderToStaticMarkup` and `vi.mock` with no DOM library.
- Playwright with a mocked API.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S6 (:684): "Reset that keeps old problems on their photo version, with a warning listing what a removed hold breaks, and a hold-use heatmap for staff". Done when: "After a new photo, old problems still open on the old one". Waits on: S5 (done, `docs/STATUS.md` S5 row).
- §6.1 Resets (:351): Stōkt's partial reset "keeps climbs, except any climb using a removed hold, which is deleted"; its full reset "deletes every climb".
- §6.5: users hate "Problems deleted on reset". §6.6 Borrow 6: "Old problems survive a reset on the photo they were set on, with a warning listing what a removed hold breaks". Borrow 8: "A hold-use heatmap for setters at reset time". Don't copy: "Deleting problems on reset".
- §6.3 step 3: filters include "a hold (problems using it)".
- §6.9: "Partial and full resets | S6 (old problems kept on their photo version, not deleted)". "Stats, insights, hold heatmap, setting accuracy | S10".
- §10 (:627): "old problems survive a reset on their photo version (S6) instead of being deleted".
- Rows S7 to S11 were read so S6 needs no rework later (see Rulings, "Forward fit").
- The base is the S1 to S5 plans and code: `apps/worker/src/spray/{routes,holds,problems,browse,social,history,body}.ts`, migrations `0073` to `0077`, `packages/shared/src/{spray,sprayHolds,sprayProblems,sprayBrowse,spraySocial}.ts`, `apps/web/src/spray/*`, the `docs/STATUS.md` S1 to S5 rows, and the S1 to S5 notes in `docs/overnight/2026-12-10-climber.md`.
- What S1 to S5 handed to S6:
  - **S1:** keeps old published photos for S6 (Rulings "A later photo (reset)"). Its "People in photos" line says an old photo "shows only to staff in S6" (see Rulings, "Old photos and people in them").
  - **S2:** "copying holds to a new photo" is S6's, and S6 "can open up" edits on old photos.
  - **S3:** removing a used hold is allowed and the problem shows it dashed; S6 adds the warning. "Admins rename and fix holds after sends" goes to S5/S6.
  - **S4:** `/photos/:id/problems` already serves old photos; the hold filter "lands" in S6; S3's `GET /walls/:id/problems` is "S6 picks it up or deletes it".
  - **S5:** "Any published photo version counts… S6 may narrow it."

## What exists today (read before starting)

- **Publishing a photo is already a reset** (`spray/routes.ts:305`). `POST /walls/:id/publish` gives the draft photo the next `version` and makes it `current_photo_id` in one batch. The old photo keeps `published_at` and its bytes. `GET /photos/:id` serves any published photo of a published wall to every signed-in player, and old ones stay cached immutable. There is no unpublish.
- **The publish panel** (`StaffPhotoPanel.tsx`) shows the draft and the line `Check the photo shows only the wall, with no one in it. … It replaces the current photo.`, then publishes on one press.
- **Holds** (`spray/holds.ts`) are read on any published photo and written only on the current one: an old photo gets 409 `not_current`. A hold left out of a `PUT` is soft-deleted (`removed_at`). Re-sending its id brings it back.
- **Problems** (`spray/problems.ts`):
  - Every problem keeps `photo_id`.
  - `toProblem` already returns `photo.current`, and `canEditHolds` is false on an old photo.
  - Creating a problem, editing its holds and publishing a draft (`checkHolds` is true) all need the current photo (`holdsLiveSql`), so a reset strands drafts: their answer is 409 `not_current`.
  - Text edits and delete work on any photo.
  - `problemVisibleSql(viewer, staff)` is the one visibility rule.
- **Browse** (`spray/browse.ts`): `/photos/:id/problems` works on any published photo. `browseKey(photoId, query)` binds the cursor to the photo. Cards carry `gone` (removed holds). The web always asks for the current photo.
- **Logs** (`spray/social.ts`): `problemForWrite` and `writableSql` don't look at the photo, so logs, likes, votes and comments work on old problems (S5 test: `old` → 201). `atFor` builds a backdated time with K5's `backdatedAt(day, tz, { set_started_at, ended_at, removed_at }, today)`.
- **History** (`spray/history.ts`): `problemAvailable` ignores the photo, so a session row still links to an old problem.
- **Gym row count** (`routes.ts:117`): current photo, published, not hidden, passes `problemVisibleSql`.
- **Purge and export** (`purge.ts:137-151`, `routes/export.ts:76-83`) key on setter and user ids, never on photos. A reset writes no row anywhere except `spray_wall_photos` and `spray_walls`.
- **Web:**
  - `ProblemBrowser` takes `wall`, `photo`, `url` and `userId`, and reads and writes the remembered filter per wall (`browseFilter.ts` `readBrowse`, `writeBrowse`).
  - `ProblemView` falls back to `/spray/<wall>` for Back on a direct load.
  - `HoldEditor` saves through `saver.save` with an `Ask` banner pattern (`restore`, `loadTheirs`).
  - `HoldLayer` takes `styleOf` for per-hold styling. `PhotoViewer` is shared.
- **Migrations:** this branch ends at `0077`, and no branch carries `0078`.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| What a reset is | **Two paths, no new state.** (1) **New photo** (full or partial reset that adds holds): staff publish a new photo through S1's flow. Every problem stays on the photo it was set on and moves to `Past versions`. (2) **Same photo** (holds taken off, nothing added): staff delete holds in S2's editor. The problems that used them stay on the current photo, with those holds drawn as taken off (S3). Nothing is ever deleted, and a reset never touches a problem row. | Stōkt's partial reset deletes climbs that use a removed hold, and its full reset deletes every climb (§6.1). The owner's spec keeps them all. S1 already made "publish a new photo" the reset, so S6 adds the warning and the way back to old problems, not a new mechanism. | None found. |
| Undo of a reset | **None.** A published photo can't be unpublished in the app (as S1). The warning says so. | Deriving "replaced at" from the next version (below) depends on versions never going back. | An undo later needs a `replaced_at` column (one migration) and a rule for problems set in between. |
| Replaced date | Derived, not stored: `(SELECT n.published_at FROM spray_wall_photos n WHERE n.wall_id = p.wall_id AND n.version = p.version + 1)`, exported from `reset.ts` as `REPLACED_AT_SQL(p)` from `photoSql.ts`. It is null for the current photo. | Versions are consecutive and published photos are never deleted, so the next version is the replacement. It is one index seek on `spray_wall_photos_version_uq`. No migration is needed. | A stored column later. |
| Moving problems to the new photo | **No.** No route or tool moves, copies or re-binds a problem to another photo. | A hold's id belongs to one photo (S2). Nobody can check whether a hold on the new photo is the same physical hold, and the camera rarely stands in exactly the same spot. A problem moved onto a guess would show the wrong holds. Old problems stay complete on their own photo. | A partial-reset carry-over later needs a `copied_from` hold column and a staff check per problem. |
| Logging old problems | **Unchanged from S5:** logs, likes, votes and comments work on a published problem on any published photo of a non-retired wall. The problem page says it is on the old photo. | A partial reset that adds holds needs a new photo, which moves every problem to `Past versions`, including the ones still on the wall. S5's offline queue clears a row on a 409, so a new refusal would silently drop a send tapped before the reset and sent after it. | Old problems could be logged after their holds came off. A narrowing later (gate on the log's day versus `replacedAt`, through K5's `backdatedAt` `ended_at`) is one clause in `writableSql`, plus a queue copy line. |
| Old drafts | A draft on a replaced photo can't be published (S3's `not_current`, unchanged). The setter can edit its text or delete it. It lists under `Yours` on its past version. The reset warning counts drafts on the current photo. | S3's rule: a problem's holds live on the current photo only. | None. |
| Hold edits on old photos | **Stay closed** (S2 and S3: 409 `not_current`). | The old photo is the record of the old wall. Its problems must not change under the climbers who logged them. | Fixing a mistake on an old photo still needs SQL. |
| Old photos and people in them | **Old photos stay readable** by every signed-in climber while the wall is published. S1's "People in photos" line said an old photo would show "only to staff in S6"; S6 does not do that (Departure), because the spec's done-when is that old problems open on the old photo. The `Past versions` list shows climbers only versions that hold at least one problem they can see (their own drafts count); staff see every version. To take a photo down outright, the owner still uses SQL and a KV delete (as S1). | Old problems need their photo. A version with no problems has nothing to open, so most photos replaced because of a person drop out of the list. | A staff "take this photo down" button later (it would 404 that photo's problems). |
| Reset warning | Shown when staff with a draft photo press `Publish this photo` on a wall that has a current photo with problems or drafts on it. The counts come from `GET /walls/:id` as `reset: { problems, sends, drafts }` (staff only, only when there are both a draft and a current photo; otherwise null). `problems` counts the current photo's problems that pass `HOLD_USE_PROBLEM`. `sends` is the live sends and flashes on those (`SPRAY_SEND_LIVE`, rows, not players). `drafts` is every draft on the current photo (not deleted), as a number with no names. With all three at 0 the S1 one-press publish stays. The publish route is unchanged. | The brief: "a plain warning listing counts". The counts are a moment's picture; the publish itself needs no lock. | Counts can be a second out of date. |
| Which problems count | One fragment, `HOLD_USE_PROBLEM(k) = k.status = 'published' AND k.deleted_at IS NULL AND k.hidden_at IS NULL`, used by the heatmap, the removed-hold check and the reset counts. Drafts are counted separately as a number. The check's list of names also passes `problemVisibleSql(staff, 1)`; problems it filters out (a setter the staff member blocked) go into `others`. | One rule for "a problem climbers see", without naming private drafts. | Hidden problems counted is a one-word change. |
| Removed-hold warning | On `Save` in the hold editor, the web works out the removed ids: in the last saved set, not in the new one. If there are any, it calls `POST /photos/:id/hold-check { holds }` before the `PUT`. With `total + drafts + others > 0` it shows an `Ask` banner with the list and `Save anyway` / `Keep editing`. With none, or a refused check (offline, 5xx), it says so plainly and still offers `Save anyway`. **Only removed holds warn. Reshaped holds don't** (S3: reshaping fixes an outline, and the problem follows it). S2's `PUT` is unchanged; the check is advice, so a problem set between the check and the save just shows the hold as taken off. | The spec row's "a warning listing what a removed hold breaks". A move can't be told apart from an outline fix, so warning on it would need a threshold nobody can test. | A reshape warning later needs a distance threshold (one constant). |
| Check shape | `POST /api/spray/photos/:id/hold-check`, staff of the photo's gym only (`staffAt`; others 404, the same body as an unknown photo). Any published photo (current or old; an old one can't lose holds, but the route doesn't care). Body `{ holds: string[] }`: 1 to 600 UUIDs (S2's `SPRAY_HOLDS_MAX` in `sprayHolds.ts`), JSON at most 32 KiB, bound **once** through `json_each(?)`, never `IN (?, …)`. Answer: `{ total, drafts, others, problems: [{ id, name, grade, sends, holds }] }`. `total` counts the listable problems only (`HOLD_USE_PROBLEM` and visible to this staff member); `others` counts `HOLD_USE_PROBLEM` problems hidden from them by a block; `drafts` counts drafts. The three never overlap. `holds` is how many of the sent ids that problem uses. The list has at most `SPRAY_HOLD_CHECK_SHOWN = 50` rows, ordered by `sends DESC, name COLLATE NOCASE, id`. | POST because 600 ids don't fit a URL. One bound parameter whatever the count. | None. |
| Heatmap | `GET /api/spray/photos/:id/hold-use`, staff only, any published photo of a non-retired wall (an old one too: "at reset time" the useful map is the one about to become past). One statement: `spray_problem_holds ph JOIN spray_problems k` on `k.photo_id = ?` and `HOLD_USE_PROBLEM`, `GROUP BY ph.hold_id`, counting by role. Removed holds are left out. Answer: `{ photoId, problems, holds: [[holdId, start, hand, foot, finish], …] }`, unused holds left out (the web counts them as 0 against S2's hold set). There are no outlines; the web already has them from `useHolds`. `private, no-store`. No caching beyond the request. | A compact payload, as S4's cards: 600 tuples are about 36 KB at worst, and no polygon is re-sent or re-parsed (S2 measured the parse cost). The GROUP BY reads one photo's problem-hold rows through two indexes. | A cache later if a wall grows past 2,000 problems. |
| Heatmap look | Five bins from `heatBin(n)`: `0` (dashed outline, no fill, `Not in any problem`), `1–2`, `3–5`, `6–10`, `11 or more`. The fill is one ink (`currentColor` from `text-fg`, so it works in both themes) at opacities 0.2, 0.4, 0.6 and 0.8, with the outline always drawn. **Never colour only:** tapping a hold prints `In 12 problems: 3 start, 7 hand, 1 foot, 1 finish.`; when zoomed in (`k >= 2`) each used hold shows its number; there is a legend in words under the photo; and a `sr-only` summary line. The overlay is `HoldLayer` with a `styleOf` per bin; `ProblemLayer` is untouched. **Taps** use the path `ProblemSetter`'s hold step already uses: `PhotoViewer` `mode="edit"` with `touch="none"`, `findTarget` from `holdEdits.ts` `targetAt` and an `onIntent` that acts only on `tap` on a `hold` (drags are ignored), plus `onKey` for the keyboard. While the overlay is on, the photo stops scrolling the page, as in the setter's hold step; off, it is back in `view` mode. `PhotoViewer.tsx` and `gesture.ts` are unchanged. | Fixed bins read the same on every wall and survive a 0-problem wall; a scale relative to the maximum would repaint every hold when one problem is added. One ink keeps it inside the Strava pass's rationed colour. | Bin edges are one array. |
| Heatmap and S10 | S6 counts **problems per hold**. S10 adds **send-weighted** use as one added field per tuple (or `?by=sends`) on the same route, and puts it on the stats page. | The spec gives the heatmap to both rows. | None. |
| Hold filter | Browse gains `hold` (one hold UUID). `whereOf` adds `EXISTS (SELECT 1 FROM spray_problem_holds ph WHERE ph.problem_id = k.id AND ph.hold_id = <bind>)` (primary-key seek). It goes into `browseKey` (the cursor binds it) and `activeCount`. **It is not remembered:** hold ids belong to one photo, so a remembered hold would silently empty the list after a reset. A hold from another photo gives an empty list, not an error. A removed hold still matches the problems that keep it (they show it as taken off). | §6.3 and S4's promise. One hold, as the heatmap readout and Stōkt's filter. | Several holds would be `hold` repeated plus `json_each`. |
| Hold filter entry points | The filter sheet: `Problems using a hold`, then `Pick a hold`, which opens `HoldFilterPicker` (the photo with the live holds, through the same `mode="edit"` tap path as the heatmap; tap one, then `Show problems using this hold`). Staff also get `Show these problems` in the heatmap readout. | Climbers need a way in without the heatmap. | None. |
| Past versions | **Data:** `GET /api/spray/walls/:id/photos` (any signed-in player who can see the wall) → `{ photos: [{ id, version, width, height, publishedAt, replacedAt, current, problemCount }] }`. It lists published photos only, newest first, at most `SPRAY_PHOTO_HISTORY_MAX = 50`. `problemCount` is per viewer (S4's gym-row subquery for that photo). Non-staff see the current photo plus each old one that holds **any problem they can see**, their own drafts included (`EXISTS … problemVisibleSql(viewer, staff)`, which already lets a setter see their own drafts). The displayed `problemCount` stays published-only. `GET /walls/:id` gains `pastCount`, the same inclusion rule minus the current photo. **Web:** the wall page shows `Past versions ({n})` under the list when `pastCount > 0`. `/spray/$wallId/past` lists the versions. `/spray/$wallId/past/$photoId` shows that photo (`PhotoViewer`, view mode) and S4's `ProblemBrowser` on it, with no `Set a problem`, plus the line about the reset. The current photo's row in the list links back to `/spray/$wallId`. `/spray/$wallId/past/<current photo id>` redirects (replace) to `/spray/$wallId`. A photo of another wall, a photo not in this viewer's list, a draft or an unknown id shows `This past version isn't available.` with `Back to the wall`. Staff get the same heatmap toggle on a past photo as on the current one. | §6.6 Spray app: "Keeps old problems on their original photo". S4 already serves old photos, so the list is reuse. | None. |
| Filter memory on past versions | `ProblemBrowser` gains `remember?: boolean` (default true). Past versions pass `false`: their filters start at the defaults each visit and never change the current list's remembered ones. The session key (Previous / Next) still works. | Grade and setter filters carry over, but a remembered filter changed while looking at an old photo would surprise the climber on the current wall. | One prop. |
| The old problem page | When `photo.current` is false: a line under the photo, `This problem is on the wall's photo from before the reset on {date}. Its holds may have changed since.`, and a link `See the wall now` → `/spray/<wall>`. Back on a direct load goes to `/spray/<wall>/past/<photo>` instead of the wall. `More by` keeps S4's behaviour (the current list, filtered by setter). Logging, likes, votes and comments look the same as on a current problem. An own old draft shows `This draft is on the photo from before the reset, so it can't be published. You can still edit its text or delete it.`, and `ProblemSetter` hides `Publish` for it. | The done-when opens an old problem from Past versions, a session row and a link; all three land on the same page. | None. |
| `photo.replacedAt` | `SprayProblemSchema.photo` gains `replacedAt: number \| null` (`REPLACED_AT_SQL` in `PROBLEM_COLUMNS`). Dates show in the gym's time zone as `3 Dec 2026`, the format S5's grade history uses. | One date for the banner, no second read. | None. |
| Copy outlines | In the hold editor, on a current photo with **no holds yet** whose previous version has live holds and an aspect ratio within 2% of this one: `Copy holds from the last photo`. It reads S2's `GET /photos/<previous>/holds`, gives each hold a new UUID, and applies one undoable `copyIn` edit (new `EditAction` in `holdEdits.ts`). Nothing is saved until staff press `Save`. It is web only, with no route and no column. The copies are new holds; no problem points at them. | S2 handed "copying holds to a new photo" to S6. A spray wall is often shot from the same spot, and re-marking 300 holds by hand is the slowest part of a reset. | Misaligned copies if the camera moved; one undo clears them. |
| S3's `GET /walls/:id/problems` | **Deleted**, with `SprayMyProblemsSchema` and their tests (S4 left it to S6). `view=mine` on a past version's `/photos/:id/problems` covers old drafts. | Dead code with its own visibility rules is a second thing to keep right. | Re-adding it is one route. |
| Staff rename and fix after sends | **Not built** (Departure). Staff can fix outlines (S2) and hide (S3). A setter can always rename and regrade (S3). Moderation removes through reports. | The spec row doesn't list it. Staff editing a climber's problem needs an audit trail first. | A later item. |
| Gym row count | Unchanged: the current photo only. No past count on the gym sheet. | The gym sheet answers "what can I climb today". | One subquery. |
| Purge, export, reports | **No change.** A reset writes no player row. Old problems purge, anonymise and export exactly as on the current photo (setter- and user-keyed statements). The heatmap and the check store nothing. | Checked against `purge.ts:137-151` and `routes/export.ts:76-83`. | None. |
| Auth and staff | Every S6 route: `requirePlayer`, then K14's `staffAt(c, gymId)` where staff only (non-staff get the same 404 as an unknown id). No suspension check on reads. The check POST is a read and needs none either. | As S1 to S5. | None. |
| Rate limits | **None new.** The three new routes are reads. The editor calls the check once per save attempt, and S2's save cap (60 an hour per gym) already bounds that. | No writes, so no ledger. | A `spray_acts` kind if the check is abused. |
| Caching | `Cache-Control: private, no-store`, `Vary: Cookie` on every new route (S3's `begin`), errors included. | As S1 to S5. | None. |
| D1 budget | Statements per invocation, **measured in Task 1 and pinned** by tests that wrap `DB.prepare`. Expected: `GET /walls/:id/photos` about 8 (auth 3, wall 1, `staffAt` up to 3, list 1); `hold-use` about 8; `hold-check` about 8; `GET /walls/:id` S1's count + 1; `GET /problems/:id` unchanged (a column, no statement); browse unchanged. **Ceiling 20** for any S6 route (D1 Free allows 50). Bound parameters: at most 6 on any new statement (`json_each` takes the list as one). The builder checks the current D1 Free limits in the Cloudflare docs. | Free plan: 50 queries, 100 bound parameters, 100 KB statements. | One constant. |
| Indexes | **None new.** Check `EXPLAIN QUERY PLAN` in Task 1: heatmap and check use `spray_problems_photo_idx` (or `spray_problem_holds_hold_idx` for the check) and the `spray_problem_holds` primary key; `REPLACED_AT_SQL` uses `spray_wall_photos_version_uq`; the photo list uses `spray_wall_photos_wall_idx`. A plan with `SCAN spray_problem_holds` fails the test. | No migration. | One `CREATE INDEX` migration. |
| Game-free and 18+ | Every route calls `requirePlayer`. No XP, territory, ink, league or push. | Owner. | None. |
| Forward fit (S7 to S11) | **S7:** lists hold problem ids, so an old problem in a list opens with the reset line; a list card can carry `photo.current` later. **S8:** a mirror is its own problem on the same photo, so a reset moves both. **S9:** a comp reads problems by id, and a reset mid-comp leaves them loggable (the logging ruling). **S10:** adds send weights to `hold-use` and reads past photos through `GET /walls/:id/photos`. **S11:** leaderboards read `spray_logs` by gym and time, untouched by photos. | Each S item must need no rework later. | None. |

## Departures from the spec row and brief (for the owner)

| Spec or brief says | S6 does | Where it goes |
|---|---|---|
| Stōkt's partial reset "keeps climbs, except any climb using a removed hold, which is deleted" (§6.1) | Nothing is deleted. Problems that use a removed hold stay, drawn as taken off. | Owner veto. |
| S1: an old photo "shows only to staff in S6" | Old photos stay readable to signed-in climbers. `Past versions` hides versions with no problem the climber can see. | Owner SQL to take a photo down; a staff button later. |
| A partial reset that rescans (Stōkt) | A new photo always moves every problem to `Past versions`. There is no carry-over of untouched problems. Copying outlines saves the re-marking. | A `copied_from` carry-over later (Rulings, "Moving problems to the new photo"). |
| S5: "S6 may narrow" logging to the current photo | Not narrowed: old problems stay loggable. | Rulings, "Logging old problems". |
| Warning on what a removed hold breaks | Removed holds only. Reshaped holds don't warn. | A threshold later. |
| "Admins rename and fix holds after sends" (§6.2, moved by S3) | Not built. | A later item with an audit trail. |
| Hold heatmap (S6 and S10 rows) | Problem counts now. Send-weighted use in S10. | S10. |
| Hold filter (§6.3, S4's departure) | One hold at a time, not remembered. | Several holds later. |

## Global Constraints

- **Done when** (spec S6): after a new photo, old problems still open on the old one. The check is in Task 3: a real reset in the browser pane on a local worker, then the old problem opened three ways (from `Past versions`, from a session row, by direct link).
- **Only S6 files plus these limits on existing files:**
  - `apps/worker/src/spray/routes.ts`: `GET /walls/:id` gains one statement for `pastCount` and `reset`. Nothing else, and the publish route is unchanged.
  - `apps/worker/src/spray/problems.ts`: `REPLACED_AT_SQL` in `PROBLEM_COLUMNS`, `replacedAt` in `toProblem`, and the deletion of `GET /walls/:id/problems` with its helpers. Nothing else.
  - `apps/worker/src/spray/browse.ts`: `whereOf` gains `hold`. Nothing else.
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', sprayResetRoutes)` after S5's.
  - `packages/shared/src/index.ts` (`export * from './sprayReset';`), `spray.ts` (`SprayWallPageSchema.pastCount`, `.reset`), `sprayProblems.ts` (`photo.replacedAt`, `SprayMyProblemsSchema` removed), `sprayBrowse.ts` (`hold` key in the query schema, `filterEntries`, `browseKey`).
  - `apps/web/src/spray/`: the new files, plus `SprayWallScreen.tsx`, `StaffPhotoPanel.tsx`, `HoldEditor.tsx`, `holdEdits.ts`, `holdsCopy.ts`, `ProblemView.tsx`, `ProblemSetter.tsx`, `ProblemBrowser.tsx`, `BrowseFilterSheet.tsx`, `browseFilter.ts`, `browseCopy.ts`, `copy.ts`, `api.ts`, `useSpray.ts` and their tests.
  - `apps/web/src/router.tsx`: two `createRoute` lines (`/spray/$wallId/past`, `/spray/$wallId/past/$photoId`), lazy like S2's.
- **Off limits:** `apps/web/src/setter/` and `apps/worker/src/setter/` (imports only), `apps/web/src/design/` (import only), `ProblemLayer.tsx`, `spray/social.ts`, `spray/history.ts`, `spray/holds.ts` (S2's routes), `purge.ts`, `routes/export.ts`, `routes/reports.ts`, every history reader, `map/*`, `public/sw.js`, and the props of `Sheet`, `Segmented` and `Frame`.
- **No email or staff id** in any response. The check and the heatmap return no player id at all. A test greps raw bodies.
- **Constants** in `packages/shared/src/sprayReset.ts`:
  - `SPRAY_PHOTO_HISTORY_MAX = 50`, `SPRAY_HOLD_CHECK_SHOWN = 50`, `SPRAY_HOLD_CHECK_MAX_BYTES = 32 * 1024`
  - `SPRAY_HEAT_BINS = [0, 1, 3, 6, 11] as const` (lower edges), `heatBin(n: number): 0 | 1 | 2 | 3 | 4`
  - `SPRAY_COPY_ASPECT_TOLERANCE = 0.02`
  - The 600-hold cap is S2's existing constant, imported.
- **Layout and wording:**
  - 390 px first; desktop is the same column at `max-w-xl`.
  - Every control at least 44 px (`min-h-11 min-w-11`).
  - Inset focus rings: `outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg` (`chipStyle.ts` `FOCUS_RING`).
  - Plain wording: no AI one-liners, no "due", "overdue" or "days left". Exact strings are in Task 2.
  - No motion beyond what S1 to S5 already have. The heatmap toggles instantly.
  - Colour is never the only cue (Rulings, "Heatmap look").
- **Accessibility:**
  - The heatmap toggle is a `<button aria-pressed>`. The readout is `role="status"`. The legend is a `<ul>` of swatch plus text.
  - The reset warning and the removed-hold warning are `role="alert"` groups whose first button takes focus.
  - The `Past versions` list is a `<ul>` of links. Each photo has an `alt` with its dates.
  - The hold picker is keyboard-reachable through S2's hold select order (`selectionOrder`), with Enter to pick.
- **Migration:** none. If Task 1's measurement shows a seek is impossible without one, stop and record it as a Departure before adding `0078`.
- **Test runs** rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/spray-reset.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first.
- **People:** S is staff at SST; P (the setter), Q and R are non-staff players; M is staff at Memorial only; X is suspended. Q blocks R.
- **Wall `w`** (published, SST) has published photos `p1` (version 1), `p2` (version 2) and current `p3` (version 3), plus a draft photo `d`.
  - On `p1`: P's published `o1` (Q sent it twice, R flashed it) and P's draft `od`.
  - `p2` has no problems.
  - On `p3`: P's published `a` (uses holds `h1`, `h2`, `h3`), R's published `b` (uses `h1`, `h4`; Q can't see it), hidden `hp` (uses `h1`), and P's draft `dr` (uses `h1`). `h9` is used by nothing.
- `v` is a second SST wall.

1. **Shared rules** (Task 1, `sprayReset.test.ts`, `sprayBrowse.test.ts`, `spray.test.ts`, `sprayProblems.test.ts`).
   - `heatBin`: 0 → 0, 1 and 2 → 1, 3 to 5 → 2, 6 to 10 → 3, 11 and 500 → 4.
   - `SprayHoldCheckBodySchema`: 1 UUID ok; 600 ok; 0 → error; 601 → error; a non-UUID or a duplicate id → error; an extra key → error.
   - `SprayHoldUseSchema` refuses a tuple with a negative count or a missing role column.
   - `SprayBrowseQuerySchema`: `hold=<uuid>` ok; `hold=x` → error. `browseKey` differs when `hold` changes. An S5-era key (no `hold`) still parses.
   - `SprayWallPageSchema` needs `pastCount` and `reset` (null allowed). `SprayProblemSchema.photo` needs `replacedAt`.
2. **Past versions** (Task 1, `spray-reset-route.test.ts`).
   - `GET /walls/<w>/photos` for Q: `p3` (`current: true`, `replacedAt: null`) and `p1` with `replacedAt` = `p2.published_at`. `p2` is left out (no problems for Q), and so is `d` (a draft photo). For S: `p3`, `p2`, `p1` in that order, with `p2.problemCount: 0`.
   - With P's draft `p2d` on `p2` (P's only problem there): P's list includes `p2` with `problemCount: 0`; Q's still leaves it out. P opens `/photos/<p2>/problems?view=mine` → `p2d`.
   - `GET /walls/<w>` for Q: `pastCount: 1`, `reset: null`. For S: `pastCount: 2`, `reset: { problems: 2, sends: 0, drafts: 1 }` (`a` and `b` count; `hp` is hidden; `dr` is a draft).
   - With no draft photo, S gets `reset: null`. On a wall with one photo, `pastCount: 0`.
   - A retired wall → 404 for both routes. A draft wall's photos → 404 for Q, 200 for S.
   - After S publishes `d`: `GET /problems/<a>` for Q → 200, `photo.current: false`, `photo.replacedAt` = `d`'s `published_at`. `GET /photos/<p3>/problems` for Q lists `a`. `GET /photos/<p3>` (bytes) → 200.
   - The done-when at API level: after the publish, Q logs `a` → 201, likes → 200, comments → 201 (S5's rules, unchanged).
   - Q's send of `o1` (logged before any reset) and the new log of `a` both show in `GET /api/me/sessions` with `spray: { problemId }` and `problemAvailable` true, so the session rows still link (`spray/history.ts` unchanged).
   - P publishes `dr` after the reset → 409 `not_current`. P edits `dr`'s name → 200. P deletes `dr` → 204. `GET /photos/<p3>/problems?view=mine` for P lists `dr` before the delete.
3. **Heatmap** (Task 1, `spray-hold-use-route.test.ts`).
   - S `GET /photos/<p3>/hold-use` → `problems: 2`, `h1` → `[h1, …]` counting `a` and `b` in their roles (not `hp`, not `dr`), `h4` → 1, and no tuple for `h9`. After S2 removes `h2`, no tuple for `h2`.
   - S on `p1` → 200 (old photos allowed). Q → 404. M → 404. An unknown id → 404 with the same body.
   - 600 holds × 400 problems seeded: one statement for the data, `EXPLAIN QUERY PLAN` without `SCAN spray_problem_holds`, and a raw body under 40 KB.
4. **Removed-hold check** (Task 1, same file).
   - S `POST /photos/<p3>/hold-check { holds: [h1] }` → `total: 2` (`a`, `b`), `drafts: 1` (`dr`), `others: 0`, `problems` ordered by sends, each with `holds: 1`. `{ holds: [h1, h2, h3] }` → `a` has `holds: 3`.
   - `{ holds: [h9] }` → `total: 0`, `problems: []`. A hold id from `v`'s photo → `total: 0`.
   - When S has blocked R: `b` is not listed by name, `total` drops by one and `others: 1`. With S blocking R and `{ holds: [h4] }` (only `b` uses it) → `total: 0`, `others: 1`, and the web still warns (Review Focus 8).
   - More than 50 affected problems → 50 rows, the true `total`.
   - Q → 404. A 33 KB body → 413. A malformed body → 400 `invalid`. 600 ids → 1 bound list, at most 6 binds on the statement.
   - The check writes no row in any table (row counts before and after).
5. **Hold filter** (Task 1, appended to `spray-browse-route.test.ts`).
   - `hold=<h1>` on `p3` for Q → `a` only (`b` is hidden from Q by the block, `hp` by staff); for S → `a`, `b`, `hp`. `total` matches.
   - `hold=<h9>` → empty. A `p1` hold on `p3` → empty, 200.
   - A cursor made with `hold` and sent without → 400 `reason: 'cursor'`.
   - With `h2` removed, `hold=<h2>` still lists `a`, whose card has `gone: 1`.
6. **Problem page and deleted route** (Task 1, appended to `spray-problems-route.test.ts`).
   - `photo.replacedAt` is null on the current photo and set on old ones. `canEditHolds` is false on old ones (S3, unchanged).
   - `GET /walls/<w>/problems` → 404 (route gone). S3's other cases still pass.
7. **Budget and privacy** (Task 1).
   - Statements per route as in Rulings, "D1 budget", pinned. `GET /walls/:id` is S1's measured count plus 1.
   - No raw body of a new route contains an email, a staff id or a player id.
8. **Web** (Task 2, unit: `renderToStaticMarkup` with state in props, as S1's `PanelBody`, plus pure helpers; the click flows are Task 3's e2e).
   - `PanelBody` with `confirmReset` and `reset: { problems: 7, sends: 31, drafts: 2 }` renders the warning with all three numbers, `Publish and reset` and `Cancel`; with `confirmReset` false it renders S1's preview. `needsResetConfirm(reset)` is false for null and all zeros, true otherwise.
   - `holdEdits.ts` `removedIds(saved, next)`: ids in `saved` missing from `next`; a reshaped hold is not in it; a hold removed and re-added (undo) is not in it.
   - `holdEdits` `copyIn`: one undo removes all the copied holds; every id is new; points are unchanged; refused on a non-empty set.
   - `holdCheckLines(check)` (in `holdsCopy.ts`): the lines for `total` only, `drafts` only, `others` only (`{o} more problems you can't see use them.`), and all three; `shouldWarn(check)` is true when any of the three is above 0.
   - `HoldUse`: `holdUseStyle` per bin; `HoldUseReadout` for a used hold, an unused hold and no hold; `HoldUseLegend` has five entries in words; the summary line.
   - `ProblemView`'s banner component: the reset line and `See the wall now` when `photo.current` is false, nothing when true; the old-draft line for an own draft. `problemBackFallback(problem)` is the past photo's route for an old photo and the wall otherwise.
   - `browseFilter`: `writeBrowse` never stores `hold`; `readBrowse` of a stored value with `hold` drops it. `ProblemBrowser` with `remember={false}` (state passed in) calls neither (spied with `vi.mock`).
   - `PastVersionsView` with a mocked query: rows such as `Photo 1 · 3 Nov to 1 Dec 2026 · 4 problems`, the current row with `Now`, the empty line. `PastPhotoView` with the current photo id asks to redirect; with an unknown id shows `This past version isn't available.`

## Task 1: Past photos, heatmap, hold check, hold filter (worker + shared)

**Files:**
- Create:
  - `packages/shared/src/sprayReset.ts`, `packages/shared/src/sprayReset.test.ts`
  - `apps/worker/src/spray/reset.ts`, `apps/worker/src/spray/photoSql.ts`
  - `apps/worker/test/spray-reset-route.test.ts`, `apps/worker/test/spray-hold-use-route.test.ts`
- Modify (limits in Global Constraints):
  - `apps/worker/src/spray/routes.ts`, `apps/worker/src/spray/problems.ts`, `apps/worker/src/spray/browse.ts`, `apps/worker/src/index.ts`
  - `packages/shared/src/{index,spray,sprayProblems,sprayBrowse}.ts` and their tests
  - Appended cases: `apps/worker/test/spray-problems-route.test.ts`, `spray-browse-route.test.ts`, `spray-route.test.ts` (S1's wall page)

**Interfaces:**
- Shared (`sprayReset.ts`):
  ```ts
  export const SPRAY_PHOTO_HISTORY_MAX = 50;
  export const SPRAY_HOLD_CHECK_SHOWN = 50;
  export const SPRAY_HOLD_CHECK_MAX_BYTES = 32 * 1024;
  export const SPRAY_HEAT_BINS = [0, 1, 3, 6, 11] as const;
  export const SPRAY_COPY_ASPECT_TOLERANCE = 0.02;
  export function heatBin(n: number): 0 | 1 | 2 | 3 | 4;

  export const SprayPhotoHistorySchema: z.ZodType<{ photos: { id: string; version: number; width: number; height: number;
    publishedAt: number; replacedAt: number | null; current: boolean; problemCount: number }[] }>;  // strictObject
  export const SprayHoldUseSchema: z.ZodType<{ photoId: string; problems: number;
    holds: [holdId: string, start: number, hand: number, foot: number, finish: number][] }>;
  export const SprayHoldCheckBodySchema: z.ZodType<{ holds: string[] }>;  // 1..SPRAY_HOLDS_MAX unique UUIDs, strict
  export const SprayHoldCheckSchema: z.ZodType<{ total: number; drafts: number; others: number;
    problems: { id: string; name: string; grade: number | null; sends: number; holds: number }[] }>;
  ```
- Shared changes:
  - `SprayWallPageSchema` gains `pastCount: z.number().int().min(0)` and `reset: z.strictObject({ problems, sends, drafts }).nullable()`.
  - `SprayProblemSchema.photo` gains `replacedAt: z.number().int().nullable()`.
  - `SprayBrowseQuerySchema` gains `hold: text.pipe(z.string().regex(ID)).optional()` → `hold: string | null`. `filterEntries` emits it, so `browseKey` and `filterHash` bind it.
  - `SprayMyProblemsSchema` is removed.
- Worker (`spray/reset.ts`):
  ```ts
  // spray/photoSql.ts (a leaf: imports nothing from spray/)
  /** The next version's publish time for photo alias `p`: when it stopped being current, or null. */
  export const REPLACED_AT_SQL: (p: string) => string;
  /** A problem that counts for hold use and reset counts, over alias `k`. */
  export const HOLD_USE_PROBLEM: (k: string) => string;
  // spray/reset.ts
  export const sprayResetRoutes: Hono<{ Bindings: Env }>;
  //   GET  /walls/:id/photos      requirePlayer; wall visible as S1's GET /walls/:id; staffAt; one list statement
  //   GET  /photos/:id/hold-use   requirePlayer; photo published, wall not retired; staffAt else 404; one GROUP BY
  //   POST /photos/:id/hold-check requirePlayer; same photo rule and staff gate; body via readImageBody(c, SPRAY_HOLD_CHECK_MAX_BYTES);
  //                               one statement with json_each(?) for the list and counts
  ```
  - `problems.ts` and `routes.ts` import from `photoSql.ts`. `reset.ts` imports `problemVisibleSql` from `problems.ts` and `SPRAY_SEND_LIVE` from `history.ts`.
  - `routes.ts`'s wall page builds `pastCount` with `problemVisibleSql` and `reset` with `HOLD_USE_PROBLEM` and `SPRAY_SEND_LIVE` in one statement, run only after `staffAt`.
- [ ] **Step 1: Shared.** Write the failing tests in Review Focus 1, then the schemas and `heatBin`. Run `npx vitest run --root packages/shared`.
- [ ] **Step 2: Worker routes.** Write the failing tests in Review Focus 2 to 7 (fixture: `setter-fixture.ts` with S2's holds helper, S3's problem helper and S5's log helper; publish `d` through the real route). Then `reset.ts`, the `routes.ts`, `problems.ts` and `browse.ts` changes, the mount, and the deletion of `GET /walls/:id/problems` with `SprayMyProblemsSchema` and its tests. Run `npx vitest run --root apps/worker --maxWorkers=2 test/spray-reset-route.test.ts test/spray-hold-use-route.test.ts test/spray-problems-route.test.ts test/spray-browse-route.test.ts test/spray-route.test.ts`.
- [ ] **Step 3: Measure and pin.** Wrap `DB.prepare` in the tests and pin each route's statement count. Run `EXPLAIN QUERY PLAN` on the heatmap, check, `REPLACED_AT_SQL` and photo-list statements, and record the plans in the commit body.
- [ ] **Step 4: Full sweep.** `npx vitest run --root apps/worker --maxWorkers=2`, `npx vitest run --root packages/shared`, `npm run typecheck`. S1 to S5 suites pass with only the appended cases and the deleted route's tests.
- [ ] **Step 5: Commit** `feat(spray): past photos, hold use, removed-hold check, hold filter (S6 worker)`.

## Task 2: Reset warning, Past versions, heatmap, hold picker, copy outlines (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `PastVersions.tsx`, `PastPhoto.tsx`, `HoldUse.tsx`, `HoldFilterPicker.tsx`, `resetApi.ts`, `useReset.ts`, `resetCopy.ts`
  - Tests: `PastVersions.test.tsx`, `PastPhoto.test.tsx`, `HoldUse.test.tsx`, `HoldFilterPicker.test.tsx`, `resetCopy.test.ts`, `resetApi.test.ts`
- Modify: `SprayWallScreen.tsx`, `StaffPhotoPanel.tsx`, `HoldEditor.tsx`, `holdEdits.ts`, `holdsCopy.ts`, `ProblemView.tsx`, `ProblemSetter.tsx`, `ProblemBrowser.tsx`, `BrowseFilterSheet.tsx`, `browseFilter.ts`, `browseCopy.ts`, `copy.ts`, `api.ts`, `useSpray.ts`, their tests, and `apps/web/src/router.tsx`.

**Interfaces:**
```ts
// resetApi.ts
export const sprayPhotosKey: (wallId: string) => readonly ['spray', 'photos', string];
export const sprayHoldUseKey: (photoId: string) => readonly ['spray', 'holdUse', string];
export function fetchPhotoHistory(wallId: string): Promise<SprayPhotoHistory | null>;  // null on 404
export function fetchHoldUse(photoId: string): Promise<SprayHoldUse | null>;
export function checkHolds(photoId: string, holds: string[]): Promise<SprayHoldCheck>;
// useReset.ts
export const usePhotoHistory: (wallId: string, enabled?: boolean) => UseQueryResult<SprayPhotoHistory | null>;
export const useHoldUse: (photoId: string | null, enabled: boolean) => UseQueryResult<SprayHoldUse | null>;
// HoldUse.tsx
export function holdUseStyle(bin: 0 | 1 | 2 | 3 | 4): HoldStyle;  // for HoldLayer's styleOf
export function HoldUseLegend(): JSX.Element;
export function HoldUseReadout(props: { hold: string | null; use: Map<string, [number, number, number, number]>; onShow?: (holdId: string) => void }): JSX.Element;
// HoldFilterPicker.tsx
export function HoldFilterPicker(props: { photo: { id: string; width: number; height: number }; url: string | null; onPick: (holdId: string) => void; onCancel: () => void }): JSX.Element;
// PastVersions.tsx / PastPhoto.tsx: router-free views plus screens, as SprayWallView / SprayWallScreen
export function PastVersionsView(props: { wallId: string; go: (href: string) => void; back?: ReactNode }): JSX.Element;
export function PastPhotoView(props: { wallId: string; photoId: string; go: (href: string) => void; back?: ReactNode }): JSX.Element;
// holdEdits.ts
// EditAction gains { type: 'copyIn'; holds: SprayHold[] }: one undo step, only when the set is empty.
export function removedIds(saved: SprayHold[], next: SprayHold[]): string[];
// holdsCopy.ts
export function shouldWarn(check: SprayHoldCheck): boolean;
export function holdCheckLines(check: SprayHoldCheck): string[];
// StaffPhotoPanel.tsx: PanelBody gains `confirmReset: boolean`, `onConfirmReset`, `onCancelReset`; export function needsResetConfirm(reset: SprayWallPage['reset']): boolean;
// ProblemView.tsx: export function problemBackFallback(p: SprayProblem): string;
// ProblemBrowser gains `remember?: boolean` (default true).
```
- **Exact strings** (`resetCopy.ts`, unless noted):
  - Reset warning (`StaffPhotoPanel`): `Publishing this photo resets {wall}.` / `{n} problems on the current photo move to Past versions, with their {m} sends. Climbers can still open and log them there.` / `{d} drafts on the current photo can't be published after this.` (that line only when `d > 0`) / `Holds need marking again on the new photo. This can't be undone.` Buttons: `Publish and reset`, `Cancel`. Singulars: `1 problem`, `1 send`, `1 draft … can't`.
  - Wall page link: `Past versions ({n})`.
  - Past list title: `Past versions`. Row: `Photo {version} · {from} to {to} · {n} problems` (`1 problem`, `No problems`). Current row: `Photo {version} · Now · {n} problems`. Empty (no old versions): `This wall has no past versions with problems.`
  - Past photo page: `Photo from {from} to {to}` / `The wall was reset on {to}. These problems are kept as they were set.` No `Set a problem`. Missing: `This past version isn't available.`, link `Back to the wall`.
  - Problem page: `This problem is on the wall's photo from before the reset on {date}. Its holds may have changed since.` Link `See the wall now`. Own old draft: `This draft is on the photo from before the reset, so it can't be published. You can still edit its text or delete it.`
  - Hold editor check (`holdsCopy.ts`): `You're taking off {n} holds used by {p} problems. The problems stay, with those holds shown as taken off the wall.` List row `{name} · {grade} · {s} sends · uses {k} of them`. `And {more} more.` `{d} drafts also use them.` `{o} more problems you can't see use them.` Buttons `Save anyway`, `Keep editing`. On a failed check: `Couldn't check which problems use these holds.` with the same buttons.
  - Copy outlines (`holdsCopy.ts`): button `Copy holds from the last photo`, note `Use this only if the new photo was taken from the same spot. You can undo it.`, after: `Copied {n} holds. Check each one, then save.`
  - Heatmap (`SprayWallScreen`, staff only): toggle `Show hold use` / `Hide hold use`. Legend title `Problems using each hold`, entries `None`, `1–2`, `3–5`, `6–10`, `11 or more`. Readout: `In {n} problems: {s} start, {h} hand, {f} foot, {t} finish.` (zero roles left out), `Not in any published problem.`, link `Show these problems`. Summary (`sr-only`): `{n} holds. {k} are not in any published problem. The most used is in {max} problems.` Loading: `Loading hold use`. Error: `Couldn't load hold use.` with `Try again`.
  - Filter sheet (`browseCopy.ts`): row `Problems using a hold`, button `Pick a hold`, chip `Uses the hold you picked`, `Clear`. Picker: title `Pick a hold`, hint `Tap a hold on the photo.`, `Show problems using this hold`, `Cancel`.
- [ ] **Step 1: Failing tests** for Review Focus 8.
- [ ] **Step 2: Build.**
  - `StaffPhotoPanel`: the confirm step from `page.reset`.
  - `SprayWallScreen`: the `Past versions` link, the staff heatmap toggle over the photo, the legend, the readout and the summary.
  - `PastVersions` and `PastPhoto` with their two routes.
  - `ProblemView`: the reset line, the old-draft line and the Back fallback. `ProblemSetter`: `Publish` hidden on an old draft.
  - `ProblemBrowser`: `remember` and the hold chip. `BrowseFilterSheet` and `HoldFilterPicker`.
  - `HoldEditor`: the check before save and the copy button. `holdEdits`: `copyIn`.
- [ ] **Step 3: Run** `npx vitest run --root apps/web` and `npm run typecheck`.
- [ ] **Step 4: Browser pass** (`preview_start` `worker` and `dev`, `npm run db:migrate:local`, **never** `--remote`). At 390 px and desktop, as S and as Q:
  - the reset warning;
  - `Past versions`;
  - an old problem;
  - the heatmap tap readout;
  - the hold filter;
  - the removed-hold warning;
  - copy outlines.

  Check the console for errors. Fix what it finds, then re-check.
- [ ] **Step 5: Commit** `feat(spray): reset warning, past versions, hold use, hold filter (S6 web)`.

## Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-reset.spec.ts`
- Modify:
  - `apps/web/e2e/spray.spec.ts`, `spray-problems.spec.ts`, `spray-browse.spec.ts`: only where mocks need `pastCount`, `reset` and `photo.replacedAt`.
  - `docs/STATUS.md`, `docs/overnight/2026-12-10-climber.md` (an S6 section in the S5 format).

- [ ] **Step 1: e2e** (mocked API, the style of `spray-browse.spec.ts`):
  - Staff, mobile:
    - Draft photo over a current one with `reset: { problems: 3, sends: 5, drafts: 1 }` → `Publish this photo` → the warning with `3 problems`, `5 sends`, `1 draft` → `Cancel` sends nothing → again → `Publish and reset` → one `POST …/publish`.
    - Hold editor: delete two holds → `Save` → one `POST …/hold-check` with both ids → the list → `Keep editing` → no `PUT`; `Save` → `Save anyway` → one `PUT`.
    - `Show hold use` → `GET …/hold-use` → tap a hold → the readout → `Show these problems` → the list request has `hold=<id>`.
    - Copy outlines on an empty photo → `Copied 3 holds` → undo → 0 holds.
  - Climber, mobile:
    - Wall page → `Past versions (1)` → the version row → the old photo and its problem list (the request is `/photos/<old>/problems`) → open a problem → the reset line → `Sent it` works.
    - The filter sheet → `Pick a hold` → tap → the list request has `hold`; reopen the wall → `hold` is gone, the other filters remain.
  - No console errors. Run at mobile and desktop.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-reset.spec.ts --project=mobile`, then `--project=desktop`, until green. Then the sweep:
  - the worker, shared and web suites, and `npm run typecheck`;
  - `spray.spec.ts`, `spray-holds.spec.ts`, `spray-problems.spec.ts`, `spray-browse.spec.ts`, `spray-social.spec.ts`;
  - then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule), a real reset on a local worker in the browser pane at 390 px. Use local test players from preview sign-in (seed or fixture values only).
  1. As S, on an SST spray wall with holds, set a problem `Before reset` with holds (as Q), and log a send of it (as Q).
  2. As S: `Show hold use` and tap a used hold (screenshot). Upload a new photo → the reset warning shows `1 problem` and `1 send` (screenshot) → `Publish and reset`.
  3. As Q, open the old problem three ways:
     - from the wall → `Past versions` → the old photo → `Before reset`. It opens on the **old** photo with its holds and the reset line (screenshot).
     - from You → today's session → the spray row (screenshot).
     - by pasting `/spray/problem/<id>` into a fresh tab; Back lands on the past photo page.
  4. As S on the new photo: `Copy holds from the last photo` → undo → mark three holds by hand → save. As Q, set `After reset` on those holds. As S, delete one of them in the editor → `Save` → the warning lists `After reset` (screenshot) → `Save anyway` → `After reset` shows the hold as taken off.
  5. Then 390 px and desktop screenshots of `Past versions`.

  Any step that can't run is written down as "not verified", with the reason.
- [ ] **Step 4: STATUS row** under S5, in the same format:
  - Description: "S6 spray wall resets: staff publish a new photo with a warning that says how many problems, sends and drafts move to Past versions (no undo); every problem stays on the photo it was set on, and climbers open, browse and log old problems from the wall's Past versions (each photo with its dates) or from their sessions, with a line saying the wall was reset. Taking holds off in the hold editor first lists the problems that use them; they stay, with the hold shown as taken off. Staff see a hold-use heatmap (problems per hold, numbers on tap, legend in words) on any photo, and can copy the last photo's outlines onto a new one. Climbers filter problems by a hold. Nothing is deleted by a reset. Not yet: send-weighted heatmap (S10), carrying problems onto a new photo, staff edits of others' problems. Not in the game (`docs/superpowers/plans/2026-12-10-s6-reset-keeps-problems.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; a real reset browser-checked at 390 px and desktop on a local worker; old problem opened from Past versions, a session row and a direct link. Not pushed. No migration."
- [ ] **Step 5: Commit** `test(spray): reset end to end, status (S6)`.

## Out of scope

- Moving, copying or re-binding problems to a new photo; a `copied_from` hold column. Hold edits on old photos. Undo of a published photo. A staff button to take a photo down.
- Narrowing logging, likes, votes or comments on old problems.
- Send-weighted heat, charts and setting accuracy (S10). Lists and benchmarks (S7). Mirror (S8). Comps (S9). Leaderboards (S11).
- Staff renaming or editing other climbers' problems.
- Any change to S2's hold routes, S5's social routes, history readers, purge, export, reports, `ProblemLayer.tsx` or `public/sw.js`.
- R2 or any paid service. Any remote migration, push or deploy (needs the owner's yes).
