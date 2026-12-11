# S5 Log, vote, like and comment on spray problems: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in climber can climb a spray problem the way Stōkt lets them. On the problem page they log `Sent it`, `Flash` or an `Attempt`, for today or an earlier day. They can edit or undo their own logs, vote the grade they felt (a V grade), like the problem and comment on it (edit and delete their own, report others'). The page shows the send and like counts, the crowd grade once 3 climbers have voted, the problem's grade history and an `Activity` list of sends. A spray send counts in that day's session on You and on the session page, in the pyramid and personal bests, in the weekly goal and in the feed, labelled `Spray wall · {wall name}`. The list cards from S4 gain the send and like counts and a tick on problems you have sent. The filter sheet gains `Not sent` / `Sent` and `Liked only`, and the sort gains `Recent activity`. The setter's publish step gets `I sent it`. A setter can delete their problem only while nobody else has sent it. Nobody can log on, comment on, like or vote on a hidden problem. Nothing here is in the game.

**Architecture:**
- **Migration** `0077_spray_logs.sql`. Re-check the number at build time and take the next free one; `meta/_journal.json` gets no entry, as in S1 to S4.
  - `spray_logs`: one row per send, flash or attempt, with a client-made id, soft-voided.
  - `spray_likes`, `spray_votes`: one row per player and problem.
  - `spray_comments`: client-made ids, edit and soft delete.
  - `spray_grade_history`: the setter's grade over time, seeded from published problems.
  - `spray_acts`: the hourly write ledger every S5 write is gated on.
  - `spray_problems.activity_at` (nullable) plus one partial browse index for `Recent activity`.
- **Own tables, not `ascents`** (see Rulings, "Storage"). History readers get spray sends through one module, `apps/worker/src/spray/history.ts`. It holds the SQL fragments that shape a spray send as a `SendRow`, the readers' helper functions, and the in/out list of every reader.
- **Routes.** A new `apps/worker/src/spray/social.ts` exports `spraySocialRoutes`, mounted on `/api/spray` after `sprayBrowseRoutes`:
  - `POST /problems/:id/logs`, `PATCH /logs/:id`, `DELETE /logs/:id`
  - `GET /problems/:id/social` (your logs, counts, crowd grade, grade history)
  - `GET /problems/:id/activity` (sends, keyset pages)
  - `PUT` and `DELETE /problems/:id/like`, `PUT /problems/:id/vote`
  - `GET` and `POST /problems/:id/comments`, `PATCH` and `DELETE /comments/:id`
- **Changed routes:**
  - S3's `DELETE /problems/:id` and its hold-changing `PATCH` refuse with 409 `has_sends` once another climber has a live send.
  - S3's create (when published) and `PATCH` write `spray_grade_history`.
  - `GET /problems/:id` gains `canDelete`.
  - S4's browse gains the card fields, the `sent` and `liked` filters and the `activity` sort.
- **Rules in one place:** `packages/shared/src/spraySocial.ts` holds limits, body schemas, response schemas, `crowdGrade()` and the copy-free enums. `sprayBrowse.ts` gains the new query keys, the sort and the card fields.
- **Web**, in `apps/web/src/spray/`:
  - `SprayLogPanel.tsx` (the log buttons, the sent line, the vote step, the like button)
  - `YourLogs.tsx`, `CrowdGrade.tsx`, `SprayActivity.tsx`, `SprayComments.tsx`
  - `socialApi.ts`, `useSocial.ts`, `socialCopy.ts`, `logQueue.ts` (offline sends)
  - `ProblemView.tsx`, `ProblemCard.tsx`, `BrowseFilterSheet.tsx`, `ProblemBrowser.tsx`, `ProblemSetter.tsx` and `browseFilter.ts` gain the S5 pieces
  - `sessions/SessionPage.tsx` and `sessions/SessionsSection.tsx` show spray rows with their label and a link to the problem, with no ⋯ menu.

**Tech Stack:**
- Cloudflare Worker (Hono, D1), with zod in `packages/shared`.
- React 19 with TanStack Router and Query (`useInfiniteQuery` as `climb/useClimbComments.ts` and S4's `useBrowse.ts`), `idb` for the offline log queue (as `log/rateQueue.ts`).
- Vitest. Worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts` and the S2 to S4 helpers. Web tests use `renderToStaticMarkup` and `vi.mock` with no DOM library.
- Playwright with a mocked API.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S5 (:683): "Log, vote, like, comment on spray problems, counting in sessions, the pyramid and the feed". Done when: "A spray send shows in that day's session". Waits on: S4 (done, `docs/STATUS.md` S4 row), K7 (done), K8 (done).
- The S5 fold (:704): "a problem's grade history". The S3 fold: "can delete only if nobody has sent it", moved to S5 by S3 (S3 plan, Departures and Rulings "Editing a published problem", "Delete").
- §6.2 (:370): "can only delete a problem nobody else has sent". §6.2 step 6: `I sent it` logs the setter's own ascent.
- §6.3 step 2: cards with likes, sends and a tick if you've sent it. Step 3: filters liked, sent (saved is S7). Step 5: the bottom sheet with the send count, a big tick to log, the date you sent it, Like, Activity and Comments tabs, and a grade history.
- §6.4: send, flash or attempt; activity rows like `5th Attempt · 30°`, `Flashed · 30°`, `1st Ascent`; crowd grade ("the setter suggests, senders vote, the grade settles over time"); likes; comments ("in 2023 you couldn't edit or delete your own"); no star rating.
- §6.7 ideas: "One-tap Sent with an attempt count", "Show the spread of grade votes beside the crowd grade".
- §6.8: "spray sends, tries, votes, likes and lists reuse the climber-side tables where they fit"; "spray sends count in the logbook, sessions, the pyramid and the feed like any other climb. Whether they count in the territory game is the owner's call; by default they don't."
- §6.9 S5 parity row: "Log send, flash, attempt; activity rows; crowd grade vote; likes, saves, comments | S5 (with edit and delete of your own comments)".
- Rows S6 to S11 were read so S5's schema needs no rework (see Rulings, "Forward fit").
- The base is the S1 to S4 plans and code: `apps/worker/src/spray/{routes,holds,problems,browse,body}.ts`, migrations `0073` to `0076`, `packages/shared/src/{spray,sprayHolds,sprayProblems,sprayBrowse}.ts`, `apps/web/src/spray/*`, the `docs/STATUS.md` S1 to S4 rows, and the S3 and S4 notes in `docs/overnight/2026-12-10-climber.md`.
- Patterns reused:
  - K5 and K6: `visits.ts` `backdatedAt`, `gymNoonMs`, `SEND_DAY_MAX_BACK`, `localDay`; `routes/ascents.ts` delete and edit; `voids.ts` `DELETES_PER_HOUR`; `log/LogWhenPicker.tsx`, `log/checkIn.ts` `dayFor` / `earliestDay` / `gymToday`.
  - K7: `ratings.ts` (dormant rows after a void, the "3 other voters" reveal), `climb/RatingPanel.tsx`'s layout.
  - K8: `routes/climbComments.ts` (`VISIBLE`, cursor, `total`), `comments.ts` `guardCommentPost`, `CommentBodySchema`, `climb/ClimbComments.tsx`, `climb/comments.ts` error lines.
  - K3: `routes/climb.ts` `sendersFor` (blocks, private session days, hidden names) for the activity list.
  - K23 / S3: the report pipeline (`REPORT_TARGETS`, `routes/reports.ts` owner, label and removal maps).
  - K24: separate tables for climbs that are not gym climbs, read by the pyramid and the sessions list.
  - The climb page's game-off log (`climb/ClimbScreen.tsx` `Actions`): `pressFeedback('tick')` and the `Sent` / `Flashed` check line.
- Public Stōkt research: `docs/research/kaya/stokt/README.md` (store shot 01: grade, send count, the big tick button, `Sent on`, Like; store shot 05: Activity and Comments tabs, `5th Attempt · 30°`, `Flashed · 30°`, `1st Ascent`; store shot 07: cards with likes, sends and a sent tick) and `docs/research/kaya/gap-check-2026-12-10.md` (grade history row). No Kaya or Stōkt server is called by this plan or its build.

## What exists today (read before starting)

- **`ascents`** (schema `:271`): `climb_id`, `set_id` and `wall_id` are `NOT NULL` with foreign keys to `climbs`, `sets` and `walls`. It carries game columns (`tier_at_send`, `counts_for_territory`, `geo_*`, `hold_until`) and has append-only triggers (0002: no `DELETE`). K6 voids with `ascent_voids`. `test/void-audit.test.ts` lists the game readers that read every row on purpose.
- **History readers of `ascents`:**
  - `routes/sessions.ts`: You's sessions and the week chart. It also reads `imported_sends` (K24).
  - `routes/progress.ts`: the pyramid and bests through `progressOf`. It dedupes by `climbId` and skips null grades.
  - `routes/sessionDetail.ts` `openSession`: `SEND_COLUMNS` / `SEND_FROM`; others see scored sends only, and a session with `scored === 0` is a 404 for them.
  - `feed/sessions.ts` `sendRows`: `SEND_WHERE` keeps `counts_for_territory = 1 OR reason = 'game_off'`. Used by `sessionCards`, `feed/week.ts`, `feed/night.ts` and `feed/milestones.ts`.
  - `routes/climber.ts` `climbingOf`: one statement for the climber page; its rows become both `ProgressRow`s (by `climbId`, for the public pyramid, hardest send and flash) and `groupSessions` input, with private days removed first.
  - `feed/night.ts`: counts climbers and sends per night at the home gym from `sendRows` (no per-wall data from sends; walls come from `layer_events`).
  - `routes/weeks.ts`: the weekly goal and streak.
  - `routes/sessionPrivacy.ts`: a day must have a send before it can be made private.
  - `routes/firstRun.ts`: "log a first climb".
  - `triedDays.ts`: tries per day from `climb_tries`.
- **`sessionGroups.ts` `groupSessions`**: `scored = (counts === 1 || reason === 'game_off') && hold over`. `wall = pieceName(slug, wall)`. `SessionPage`'s `ClimbRow` prints "Not scored" for an unscored row that isn't `game_off`, and `OwnClimbRow` opens `AscentMenu`, which calls `/api/me/ascents/:id`.
- **The climb page's game-off log** (`climb/ClimbScreen.tsx` `Actions`) has no `TickMoment`. It plays `pressFeedback('tick')`, shows `Sent` or `Flashed` with a check, then `TagOnly` (tag, note and rate steps, all keyed by `climbId` and posted to climb routes). `TickMoment.tsx` is the game's (helix, level, XP, capture).
- **S3** (`spray/problems.ts`):
  - `problemFor` and `problemVisibleSql(viewer, staff)`; `begin(c)` sets the no-store and `Vary: Cookie` headers.
  - Writes are a `db.batch` whose first statement inserts a `spray_problem_saves` gate row. Its hourly cap (`SPRAY_PROBLEM_SAVES_PER_HOUR = 30`) counts every kind of row for the player.
  - `DELETE /problems/:id` always works for the setter. The `PATCH` that changes holds has no `has_sends` refusal yet (S3 Rulings name it for S5).
- **S4** (`spray/browse.ts`):
  - `ORDER`, `whereOf`, `keysetOf`, `LIST_COLUMNS`, `buildPage`.
  - `SprayProblemCardSchema` is strict.
  - `browseKey` and `filterHash` bind the cursor to the filter.
  - `browseFilter.ts` remembers view, sort, grade, `vq`, foot and tags per wall.
- **Purge** (`purge.ts`):
  - `OWN_TABLES` deletes by `user_id`.
  - A setter's drafts and deleted problems are hard-deleted with their holds, reports and moderation holds.
  - Their published ones go anonymous.
  - Moderation removal (`routes/reports.ts:313`) soft-deletes a published problem.
- **Reports:** `REPORT_TARGETS` ends with `spray_problem`; `routes/reports.ts` has owner, label and removal maps per target.
- **Per-IP limits** exist only on sign-in (`auth.ts:391`, `:471`, keyed on `cf-connecting-ip`). Every other limit is per player.
- **Migrations:** this branch ends at `0076`. No local branch carries a `0077` (`git log --all -- 'apps/worker/migrations/0077*'` is empty).

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Storage | **Own tables** (`spray_logs`, …), not `ascents` with a polymorphic target. | `ascents.climb_id`, `set_id`, `wall_id` are `NOT NULL` with FKs. SQLite can't drop `NOT NULL` without rebuilding the ledger table and its append-only triggers. The game readers (territory rebuild, placement, XP, bounties, scout, the log dedupe, `void-audit.test.ts` `GAME_READERS`) read every `ascents` row on purpose, so a spray row would leak into the game. Spray logs need a real undo and edit, not a ledger. K24 ruled the same for imported climbs. K24 imports, the pyramid's dedupe and every game reader are untouched. | A later merge into `ascents` would be a table rebuild; nothing in S6 to S11 needs it. |
| What a log is | `spray_logs.result` is `flash`, `send` or `attempt`. `tries`: for a send, which try it was (1 to 99, or null when not counted); a flash is stored with `tries = 1`; for an attempt, the tries that day (1 to 99, default 1). **Each tap is a row** (a second send is a repeat, as Stōkt). `day` is the gym-local day; `at` is the send's time (now for today, `backdatedAt(day, tz, { set_started_at: published_at, ended_at: null, removed_at: null }, today)` for an earlier day); `logged_at` is when it arrived. | Stōkt's model: Sent it with an attempt count, or Flash, or an attempt. K5's day rules. | None. |
| Flash is earned | The server stores `flash` only when the player has **no earlier live log** (any result) on this problem; otherwise it stores `send` with the client's `tries` (or null). The answer carries the stored result. | Tamper-proof, as K6's "a repeat can't be a flash". | None. |
| Which problems take a log | The problem passes `problemVisibleSql` for the viewer **and** `status = 'published' AND hidden_at IS NULL` **and** has no unresolved `moderation_holds` row, all inside the gated `INSERT`. Any published photo version counts (a problem left on an older photo after S6 can still be logged; S6 may narrow it). Otherwise 404 for anyone the problem page would 404, and 409 `problem_hidden` / `problem_held` / `not_published` for the setter and that gym's staff (who can see it). Likes, votes and comments use the same gate. | Brief: no logging or commenting on hidden. One predicate. | S6 adds `AND p.id = w.current_photo_id` in one place if old photos should be read-only. |
| Who may log | `requirePlayer` (profile complete), `refuseIfSuspended`, any signed-in climber including the setter. The same applies to likes, votes, comments and comment edits; a suspended player may still undo their own log and delete their own comment (as S3's delete). | The setter's `I sent it` is a real send (§6.2). | None. |
| Idempotent logs | `client_id` is unique across `spray_logs` (UUID made on the phone). A replay by the same player answers **200** with the stored log, or `{ voided: true }` for a log since undone (a replay never revives it, as K6). Another player's `client_id` → 409 `duplicate_client_id`. | The offline queue posts the same log until it hears back. | None. |
| Edit and undo | `PATCH /logs/:id` (own, live): `result`, `tries`, `day`, `note` (K5's 500-character private note, cleared by `''`), with the flash rule re-checked. `DELETE /logs/:id` voids (`voided_at`, `note = NULL`), idempotent (204 again), as K6. Both share a 30-an-hour cap (`DELETES_PER_HOUR`). A spray log's day is always editable (it took no territory). Online only. | K6's rules, minus `day_locked`, which exists only for territory. | None. |
| Sessions, pyramid, feed | Every history reader below adds spray sends through `spray/history.ts`. A spray row enters `groupSessions` as a `SendRow` with `problemId` set. `groupSessions` gains `scored = r.problemId != null || <today's rule>`, `reason: null` and `wall = r.problemId ? r.wall : pieceName(r.slug, r.wall)`. The SQL makes the wall label `'Spray wall · ' \|\| sw.name`, the grade label `V{n}` or `V?`, `hold` `''`. `GroupedClimb` and `SessionClimbSchema` gain optional `spray: { problemId }`. | `scored` today means "a real send that shows" (a `game_off` send is scored for the feed). A spray send is outside the game and has no hold, so it always shows. Without this the session page 404s a spray-only day for others, and You prints "Not scored". | None. |
| Grade in history | **Live join** to the problem's current setter grade (`k.grade`), as `ascents` joins `climbs.grade_numeric`. A V? send shows `V?` and is skipped by the pyramid (null grade). A regrade moves every send of it. | "Like any other climb". | A `grade_at_send` column later if the owner wants history frozen. |
| Pyramid and bests | `progress.ts` adds spray sends as `ProgressRow`s with `climbId = 'spray:' + problemId`, `repeat: false`: `progressOf`'s first-send dedupe keeps one per problem. They count in bests (hardest send and flash, most sends in a session). | Spec §6.8. | None. |
| Readers in and out | **In:** `routes/sessions.ts`, `routes/progress.ts`, `routes/sessionDetail.ts`, `feed/sessions.ts` `sendRows` (session cards, `feed/week.ts`, `feed/night.ts`), `routes/climber.ts` (spray rows concatenated before the private-day filter, mapped to `ProgressRow` with `climbId = 'spray:' + problemId`), `routes/weeks.ts`, `routes/sessionPrivacy.ts` (a spray-only day can be made private), `routes/firstRun.ts` (any live spray log ticks "log a first climb", through `SPRAY_ANY_LOG` in its existing statement), `triedDays.ts` (attempts add to that day's tries, owner only). **Out:** `feed/milestones.ts` (`sendRows(…, { spray: false })`: grade milestones feed K9's friend-grade push, and the brief allows no new pushes), `grade.ts` (the grade badge is gym-set grades), `routes/crew.ts`, `routes/sent.ts`, `routes/climb.ts`, `routes/gymPage.ts`, `lists`, `projects`, `tags`, `ratings`, `dna.ts`, `feed/suggest.ts`, `inbox/items.ts`, `routes/me.ts`, `setter/*`, the K13 CSV, and every game reader. `history.ts` exports `SPRAY_HISTORY_READERS` (the in list), and a new `spray-history-audit.test.ts` asserts each listed file imports from `spray/history`. | One decision per reader, as K6's audit. | Each out-reader is one helper call to move in. |
| Feed statements | `sendRows` keeps **one statement per chunk**: `<ascents arm> UNION ALL <spray arm>`, rewritten with numbered binds so each chunk's ids are bound once (80 ids + 2 window values = 82 ≤ 100). The spray arm's `WHERE`: `s.voided_at IS NULL AND s.result != 'attempt' AND p.is_character = 0 AND p.deleted_at IS NULL AND s.logged_at > ?w1 AND s.logged_at <= ?w2`, by `s.user_id IN (…)` or `s.gym_id = ?`. Single-player readers add one statement each. | D1 Free: 50 statements and 100 bound parameters an invocation. | None. |
| Session page rows | A spray row has `climbId` = the problem id (no beta clip matches it), `canMoveDay: false`, the owner's note from `spray_logs`. The web row shows no ⋯ menu, no hold dot, and links to `/spray/problem/<id>` (edit and undo live there). | `AscentMenu` would call `/api/me/ascents/:id` with a spray id and 404. | A spray menu later. |
| Activity rows | `GET /problems/:id/activity`: **sends and flashes only**, newest first, 20 a page, keyset `(at, id)`. Left out: blocked either way, deleted or character players, a climber's private session day at that gym (`session_privacy`), and a hidden or held name outside the viewer's crew (K3 `sendersFor`'s rule, unchanged). The viewer's own rows always show. Each row: `{ id, person: { userId, name } , result, tries, day, first }`. `first` marks the problem's earliest live send overall (`1st ascent`), only when that row is shown. Attempts never show to others: they are the climber's own. | Stōkt's activity tab. K3 already decided who may be named. | None. |
| Counts | **Computed per read, not stored.** `sends` = distinct players with a live send or flash; `likes` = rows in `spray_likes`. Card and page counts are correlated subqueries on partial covering indexes: `spray_logs_problem_user_idx (problem_id, user_id) WHERE voided_at IS NULL AND result != 'attempt'` and `spray_likes_problem_idx (problem_id)`. They include blocked and private climbers (anonymous counts, as K7). A deleted account's rows go with the purge, so counts drop with no recompute step. No client ever sends a count. | Nothing to drift, nothing to recompute in the purge, and nothing a client can inflate. A 24-card page reads about (sends + likes of those 24 problems) index rows: a few hundred at Momentum's size. | If the Task 1 measurement shows over 5,000 rows read for a page, move to stored columns recomputed in each gated batch (one migration, one purge statement). |
| Recent activity sort | New sort `activity`: `ifnull(k.activity_at, k.published_at) DESC, k.id DESC`, on the partial index `spray_problems_browse_activity (photo_id, ifnull(activity_at, published_at) DESC, id DESC) WHERE status = 'published' AND deleted_at IS NULL`. `activity_at` is set to `now` (only ever forward: `max(ifnull(activity_at, 0), now)`) by a new live log of any result and a new comment, in the same gated batch. Likes, votes, edits and undo don't move it. The cursor key is `[ifnull(activity_at, published_at)]`, `s: 'activity'`. S3's create and publish need no change (the index reads `published_at` until something happens). | The brief and S4's forward fit. Monotonic, so an undo can't reorder the list mid-scroll. | None. |
| Sent and liked filters | Query keys `sent` (`1` sent, `0` not sent; absent = any) and `liked` (`1`). `sent=1`: `EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = k.id AND s.user_id = <viewer> AND s.voided_at IS NULL AND s.result != 'attempt')`; `sent=0` is `NOT EXISTS`; `liked=1` is `EXISTS` on `spray_likes`. Both go into `browseKey` (so the cursor hash binds them) and into the remembered filter. A stored filter from S4 without them reads as any. `activeCount` counts them. | Stōkt's filters (§6.3). A probe per listed row through `spray_logs_user_problem_idx`. | None. |
| Card fields | `SprayProblemCardSchema` gains `sends: number`, `likes: number`, `sent: boolean`, `liked: boolean`. | §6.3 cards. | None (web and worker ship together). |
| Likes | `PUT /problems/:id/like` and `DELETE` are idempotent and gated (`spray_acts` kind `like`, 120 an hour, counting every call that changed a row, so toggling can't dodge it). The setter may like their own. Answer `{ liked, likes }`. No push. | Simple toggle; the ledger closes K7's "delete dodges the limit" hole. | None. |
| Crowd grade | **Absolute V-grade votes** (0 to 17), not K7's Softer / As set / Harder. Who: a player with a live send or flash of the problem who is **not its setter**. A vote whose last live send is undone goes dormant (left out of every count, `canVote: false`), as K7. `PUT /problems/:id/vote { grade: n \| null }` (null deletes). The **community grade is the lower median** of live votes, shown to every viewer **once 3 or more** climbers have voted (`SPRAY_CROWD_MIN = 3`), as `Climbers say V5 · 7 votes`. The **spread** (votes per grade) shows only to a viewer who has voted, and only once 3 **other** climbers have (K7's hardened rule). `crowdGrade(votes: number[]): number \| null` lives in shared. Sorting and filtering stay on the setter's grade. | A V? problem can't take a relative vote, and a setter regrade would make relative votes stale. Stōkt's dropdown is an absolute grade, public once it settles. The brief asks for a community grade at N ≥ 3. The median resists one sandbagger. | A different threshold or mean is one constant or one function. |
| Grade history | `spray_grade_history (problem_id, grade, at)`: one row when a problem is published, and one each time the setter changes the grade of a published problem (S3's create and `PATCH` batches add one guarded `INSERT`). The migration seeds a row per published problem from `published_at`. The page shows at most 20, newest first: `Set as V4 · 3 Dec`, `Changed to V5 · 9 Dec`, plus the current crowd grade. **No timeline of how votes moved** (Departure). | The S5 fold, at the cost of one table. | A vote timeline needs vote events; a later item. |
| Comments | `spray_comments (id, problem_id, author_id, body, created_at, edited_at, deleted_at)`. The **id is made on the phone** (UUID). A replay of the same id by the same author with the same body → 200 with the stored comment; any other reuse → 409 `duplicate_id`. Text rules: `CommentBodySchema` (K8, 500 characters, no bidi), `guardCommentPost` (suspension, then `isClean(…, 'comment')`), and `hasLink` → 400 `invalid` `reason: 'link'` (as S3 descriptions; a Departure from K8, which allows links). **Edit own**: `PATCH /comments/:id { body }`, the same guards, sets `edited_at` (shown `Edited`). **Delete own**: soft, body wiped (K8). Limits on `spray_acts`: `comment` 20 an hour (K8's number), `comment_edit` 30 an hour (edits and deletes). Authors are `{ userId, name }` from `playersSeenBy` (not K8's `FeedPerson`, which carries ink and grade). Visible list: K8's `VISIBLE` predicate over `spray_comments` (blocks both ways, gone authors, holds except the author's own, the viewer's own reports), behind `problemFor`, so a hidden problem's comments read only to its setter and that gym's staff. Report target `spray_comment` in `REPORT_TARGETS` and every map in `routes/reports.ts` (owner `author_id`, label `body`, removal wipes the body). No push of any kind. | §6.9 "with edit and delete of your own comments". K8's model, reused. | None. |
| Rate ledger | `spray_acts (id, user_id, kind, created_at)`, index `(user_id, kind, created_at)`. Each S5 write's first batch statement inserts its act row only when the limit holds and the target passes its gate; later statements are guarded on `EXISTS (SELECT 1 FROM spray_acts WHERE id = ?token)` (S3's pattern). Limits per player per rolling hour: `log` 60 (sends and attempts), `log_edit` 30 (edits and undo), `like` 120, `vote` 60 (K7), `comment` 20, `comment_edit` 30. A replayed log or comment writes no act. | S3's `spray_problem_saves` cap counts every kind, so S5 rows there would eat the 30 problem edits. | None. |
| Per-IP limits | **Per player only.** Every S5 route needs a signed-in, profile-complete player. The app's only per-IP limits guard sign-in, which is where a new account is made. | A per-IP limit on signed-in writes adds nothing a per-player one lacks, and would hit climbers sharing the gym's Wi-Fi. | One more ledger column if abuse shows up. |
| Setter delete | S3's delete gate gains `AND NOT EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ?2 AND s.user_id != ?3 AND s.voided_at IS NULL AND s.result != 'attempt')`. On `changes === 0` the explanation read returns 409 `has_sends`. The setter's own `I sent it` and others' attempts don't block. `canDelete` on the problem page = own and no such send. Staff hide is unchanged (always). | Spec §6.2 says "nobody **else**"; the S3 plan said the same. A setter's own send can't be a reason they can't remove their problem. | Remove `s.user_id != ?3` to block on any send. |
| Setter hold edits | S3's hold-changing `PATCH` gate (`EDIT_GATE_SENT`) gains the same `NOT EXISTS`, answering 409 `has_sends`. Name, grade, foot rule, tags and description stay editable always. | S3 Rulings: "S5 adds the refusal (409 `has_sends`) in the same `PATCH` guard". | None. |
| `I sent it` | A switch `I sent it` on `ProblemSetter`'s publish step (off by default, shown only when publishing). After a successful publish, the web puts one `send` log (new client id, today, no tries) in the spray log queue. Not on drafts. | §6.2. The same route as any send, so it counts everywhere a send does. | None. |
| Tick moment | **Not `TickMoment.tsx`** (Departure: it is the game's helix, level and XP sheet). S5 reuses the climb page's game-off tick: `pressFeedback('tick')` on press, the `Sent` / `Flashed` check line (`RemixIcon name="check"`, `text-yours`) and a 120 ms fade of that line under `motion-safe:` only. Then an inline step, `How hard did it feel?`, with the V-grade chips (the vote) and `Skip`. `TagOnly`, `TagStep`, `NoteStep` and `RateStep` are not reused: they are keyed by climb id and post to climb routes. | The brief's "reuse the existing tick moment", read as the one with the game off. Small. | None. |
| Offline | **Logs are queued** in `idb` (`spray/logQueue.ts`, database `vekt-spray-logs`, modelled on `log/rateQueue.ts`): rows belong to the player who logged them, flush on the tap and on `online`, a 2xx / 400 / 404 / 409 clears a row, network, 5xx and 429 keep it, a 401 keeps it (sign-in expired: it flushes after the next sign-in as the same player), a 403 `suspended` or `profile_incomplete` keeps it and shows the refusal line, any other 403 clears it, and a row older than 14 days is dropped. Other players' rows are discarded on sign-in (as `discardOthers`). Never through `/api/log`. The page shows the pending send as `Sent` with `Saved on this phone. It sends when you're back online.` Undo of a still-queued log removes it from the queue with no server call. **Online only:** edit, undo of a sent log, likes, votes and comments (K6, K7's page panel and K8 precedent). | K5 and K7 both have queues, so the brief's condition is met. The spray wall is in a corner where signal is poor. | None. |
| Text hygiene | Notes: K5's `NOTE_MAX` (500), trimmed, private, no link rule (as K5). Comments: as above. | Reuse. | None. |
| Purge | `spray_logs`, `spray_likes`, `spray_votes` and `spray_acts` join `OWN_TABLES` (`user_id`). Explicit statements, in order, before S3's problem statements: (1) reports and `moderation_holds` on their `spray_comments`; (2) their `spray_comments`. S3's hard-delete of the setter's **deleted** problems becomes "deleted **and no other player has a live send or flash of it**" (the delete gate's condition; attempts don't keep it). A deleted problem others sent (a moderation removal) is anonymised like a published one, so others' history keeps its join. (3) Before S3's hard-delete, for the problems it will delete: other players' comments (with their reports and holds), likes, votes, logs (attempts and voided rows) and grade history. | Others' sends must survive a setter's purge and a moderation removal. A comment on a problem that no longer exists is unreachable data. | None. |
| Export | The JSON export (`routes/export.ts`) gains `sprayLogs` (own, live and voided with `voidedAt`), `sprayLikes` (problem ids), `sprayVotes` and `sprayComments` (own, not deleted). The K13 CSV stays climbs-only (Departure). | Data portability for what the player wrote. | Adding spray rows to the CSV is one more query. |
| Grades | V0 to V17 and V? only (S3). | As S3. | None. |
| Game-free and 18+ | Every route calls `requirePlayer`. No XP, level, division, territory, ink, crown, scout or bounty, and nothing reads `gameOn`. `counts_for_territory` is never written. | Owner. | None. |
| Caching | Every new route sends `Cache-Control: private, no-store` and `Vary: Cookie` (S3's `begin`), errors included. | As S1 to S4. | None. |
| D1 budget | Statements per invocation, **measured in Task 1 and then pinned** by tests that wrap `DB.prepare` (each test asserts the measured number, so a later change that adds one fails). Expected, by S4's accounting (auth about 3, `problemFor` 2 plus `staffAt` up to 3, the replay read 1, the batch 3, the explanation read 1, names 3): log POST about 13, `PATCH` / `DELETE` about 10, social GET about 12, activity GET about 18 (up to 3 page reads plus blocks, crew, holds, privacy and names), like and vote about 12, comments GET about 14, comment writes about 13. **Ceiling 30 for any S5 route** (D1 Free allows 50). Browse page ≤ S4's 15 (the new subqueries add no statement). Session page, sessions, progress, climber page: at most +2 statements each over today's measured count. Feed: **no** new statement. Bound parameters ≤ 100 everywhere. The builder checks the current D1 Free limits in the Cloudflare docs. | Free plan: 50 queries, 100 bound parameters, 100 KB statements. | Changing one constant. |
| Forward fit (S6 to S11) | **S6:** logs reference only `problem_id`; nothing filters on the current photo, so a reset leaves every log, like, vote and comment in place and in history. **S7:** `spray_likes` is not saves; saves and lists get their own tables. **S8:** a mirrored problem is its own row, so its logs are apart from the original's. **S9:** a comp reads `spray_logs` by `gym_id`, `at` and `logged_at` (`spray_logs_gym_logged_idx`); private problems are not `published`, so they take no logs before the start. **S10:** hardest send and flash from `spray_logs` joined to `k.grade`; setting accuracy from `spray_votes` against `k.grade`; staff monthly activity from `spray_logs` by gym and time. **S11:** this month and all time from `spray_logs (gym_id, logged_at)`; setters through `k.setter_id`. | The owner asked that each S item need no rework later. | None. |

## Departures from the spec row and brief (for the owner)

| Spec or brief says | S5 does | Where it goes |
|---|---|---|
| "spray sends, tries, votes, likes and lists reuse the climber-side tables where they fit" (§6.8) | Own tables: `spray_logs`, `spray_likes`, `spray_votes`, `spray_comments`. | They don't fit: see Rulings, "Storage". |
| Saves (§6.9 S5 row, §6.3) | Not built. | **S7**, with lists. |
| Reuse the existing K7 tick moment (brief) | The climb page's game-off tick (haptic, `Sent` line) plus a vote step; `TickMoment.tsx` is the game's. | Owner veto. |
| Crowd grade like K7 (Softer / As set / Harder, numbers only after you vote) | Absolute V-grade votes; the median is public at 3 votes; the spread follows K7's rule. | Owner veto: one function. |
| Grade history "how votes moved it" (gap check) | The setter's grade changes and today's crowd grade. | A vote timeline later. |
| Spray sends "like any other climb" (§6.8) | In sessions, the session page, the pyramid and bests, the weekly goal, the feed's session, week and night cards, the climber page. Not in grade milestones or K9's new-grade push, the grade badge, the crew view, the map's sent marks or the K13 CSV. | Owner call per reader (Rulings, "Readers in and out"). |
| Activity rows for attempts (`5th Attempt`) | A send shows which try it was (`Sent · 5th try`). An attempt with no send shows only to its climber. | Owner veto. |
| Sort by sends or likes (S4's forward fit) | `Recent activity` only, as the brief asks. | Later, with stored counts. |
| Per-IP rate limits (brief) | Per player only. | Rulings, "Per-IP limits". |
| Comments as K8 | Adds edit, client-made ids and a link refusal. | Owner veto on links. |
| Undo, edit, likes, votes and comments offline | Online only; logs queue offline. | Later if asked. |
| Edit and delete a spray send from the session page | The session row links to the problem page, which has them. | A spray ⋯ menu later. |
| Logging only on the current photo | Any published photo version. | S6 decides. |

## Global Constraints

- **Done when** (spec S5): a spray send shows in that day's session. The check is in Task 3. As a non-staff player in the Android emulator and the browser pane at 390 px:
  - open a published SST spray problem, tap `Sent it` → the `Sent` line and the vote step;
  - open You → today's session lists `V5 · Spray wall · Steep` (with the real wall name) → it opens the session page with the same row → the row opens the problem.
  - The pyramid's count for V5 went up by one.
  - A second player who follows the first sees the session card in the feed with the send's grade.
- **Only S5 files plus these limits on existing files:**
  - `apps/worker/src/spray/problems.ts`: the `has_sends` clause in the delete gate and in `EDIT_GATE_SENT`, with their explanation reads; the `spray_grade_history` insert in the create and `PATCH` batches; `canDelete` in `toProblem` (one extra `EXISTS` column in `PROBLEM_COLUMNS`). Nothing else.
  - `apps/worker/src/spray/browse.ts`: `LIST_COLUMNS` gains the four card fields; `whereOf` gains `sent` and `liked`; `ORDER` and `keysetOf` gain `activity`; `buildPage` maps the fields. Nothing else.
  - `apps/worker/src/sessionGroups.ts`: `SendRow.problemId`, the `scored` and `wall` lines, `spray` on the climb. Nothing else.
  - `apps/worker/src/feed/sessions.ts`: `sendRows` gains the spray arm and an `opts: { spray?: boolean }` (default true). `feed/milestones.ts` passes `{ spray: false }`.
  - `apps/worker/src/routes/{sessions,progress,sessionDetail,climber,weeks,sessionPrivacy,firstRun}.ts` and `apps/worker/src/triedDays.ts`: one call into `spray/history.ts` each, merged into the rows they already build.
  - `apps/worker/src/purge.ts`, `apps/worker/src/routes/export.ts`, `apps/worker/src/routes/reports.ts`: the statements and map entries named in Rulings.
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', spraySocialRoutes)` after S4's.
  - `apps/worker/src/db/schema.ts`: mirror the new tables and `spray_problems.activity_at`.
  - `packages/shared/src/index.ts` (`export * from './spraySocial';`), `sprayBrowse.ts` (query keys, sort, card fields), `sprayProblems.ts` (`canDelete`), `api.ts` (`SessionClimbSchema.spray`, `REPORT_TARGETS` + `spray_comment`), `feed.ts` (nothing unless the session detail climb schema lives there: then its `spray` field).
  - `apps/web/src/spray/`: the new files, plus `ProblemView.tsx`, `ProblemCard.tsx`, `ProblemBrowser.tsx`, `BrowseFilterSheet.tsx`, `browseFilter.ts`, `browseCopy.ts`, `ProblemSetter.tsx`, `problemSave.ts`, `useProblems.ts`, `problemsCopy.ts` and their tests.
  - `apps/web/src/sessions/SessionPage.tsx`, `SessionsSection.tsx` (spray rows) and their tests. `apps/web/src/safety/ReportSheet.tsx` only if its target list is typed by hand (the `spray_comment` reason list).
  - `apps/web/src/log/useLogQueue.tsx`: one `sprayLogQueue.discardOthers(userId)` beside the existing `rateQueue.discardOthers` (line 108) and one `sprayLogQueue.flush(userId)` beside each existing `rateQueue.flush` call (lines 144, 201, 235). Nothing else in `log/`.
- **Off limits:** `apps/web/src/setter/` and `apps/worker/src/setter/` (imports only), `apps/web/src/design/` (import only), `map/*`, `screens/Map.tsx`, `log/TickMoment.tsx`, `log/TagOnly.tsx`, `log/*Step.tsx`, `log/queue.ts`, `routes/log.ts`, `routes/ascents.ts`, `voids.ts`, `grade.ts`, `placement.ts`, every file in `void-audit.test.ts`'s `GAME_READERS` except `purge.ts` and `routes/sessionDetail.ts` (changed only as listed above, and their `ascents` statements stay as they are), `public/sw.js`, S2's hold files, `ProblemLayer.tsx`, and the props of `Sheet`, `Segmented` and `Frame`.
- **No email or staff id** in any response. Player ids appear only as `person.userId` / `author.userId` / `setter.userId` and never for a hidden or gone player. A test greps raw bodies.
- **Constants** in `packages/shared/src/spraySocial.ts`:
  - `SPRAY_LOG_RESULTS = ['flash', 'send', 'attempt'] as const`, `SPRAY_TRIES_MAX = 99`
  - `SPRAY_CROWD_MIN = 3`, `SPRAY_ACTIVITY_PAGE = 20`, `SPRAY_COMMENTS_PAGE = 20` (K8's `CLIMB_COMMENTS_PAGE` value), `SPRAY_HISTORY_SHOWN = 20`, `SPRAY_YOUR_LOGS_SHOWN = 20`
  - `SPRAY_LIMITS = { log: 60, log_edit: 30, like: 120, vote: 60, comment: 20, comment_edit: 30 } as const` (per player per rolling hour)
  - In `sprayBrowse.ts`: `SPRAY_BROWSE_SORTS = ['new', 'easy', 'hard', 'activity'] as const`.
  - On the web: `SPRAY_LOG_MAX_AGE_MS = 14 * 86_400_000`.
- **Layout and wording:**
  - 390 px first; desktop is the same column at `max-w-xl`.
  - Every control at least 44 px (`min-h-11 min-w-11`); the vote chips are 44 px squares in a horizontal row that scrolls.
  - Inset focus rings: `outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg` (`chipStyle.ts` `FOCUS_RING`).
  - Plain wording: no AI one-liners, no "due", "overdue" or "days left". Exact strings are in Task 2.
  - Reduce-motion: only the `Sent` line's 120 ms fade, under `motion-safe:`.
  - Colour is never the only cue: the sent tick has the text `Sent` (visible on the page, `sr-only` on the card); `Liked` has `aria-pressed` and the filled icon plus the word.
- **Accessibility:**
  - Log buttons are real `<button>`s in a `role="group" aria-label="Log this problem"`. `Like` is `aria-pressed`.
  - The vote step is a `role="radiogroup" aria-label="How hard did it feel?"` of `role="radio"` chips with arrow-key movement.
  - `Activity` / `Comments` is the existing `Segmented`. Lists are `<ul>`s with `Show more` buttons that move focus to the first new row.
  - Status lines (`role="status"`) for saved, queued and errors. Confirm dialogs (`Undo this send?`, `Delete this comment?`) use the existing `Sheet`.
- **Migration:** `0077_spray_logs.sql` is additive (`CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE … ADD COLUMN`, and one seeding `INSERT … SELECT` for the grade history; no `UPDATE` of existing rows). Remote D1 needs the owner's yes and must be applied after 0073 to 0076, **before** the worker that reads it is deployed.
- **Test runs** rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/spray-social.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first.
- **People:** S is staff at SST; P (the setter), Q and R are non-staff players; M is staff at Memorial only; X is suspended; Z is deleted (pending purge). Q and R are in P's crew; T has `showName` off and is in nobody's crew.
- **Problems:** on published SST wall `w` (photo `p2`), P's published `a` (V4), `vq` (V?), hidden `hp`, draft `dr`, held `mh`; Q's published `b`. `old` is on the older published photo `p1`.

1. **Shared rules** (Task 1, `spraySocial.test.ts`, `sprayBrowse.test.ts`).
   - `SprayLogCreateSchema`:
     - `{ clientId: <uuid>, result: 'send' }` ok.
     - `result: 'top'`, `tries: 0`, `tries: 100`, `tries: 2.5`, a non-UUID `clientId`, `day: '2026-02-30'`, an extra key → error.
     - `note` of 501 characters → error; `'  beta  '` → `'beta'`.
   - `SprayVoteSchema`: `grade` 0 and 17 ok; 18, -1, `'V5'` → error; `null` ok.
   - `SprayCommentCreateSchema`: id must be a UUID; body as `CommentBodySchema`.
   - `crowdGrade`: `[]`, `[4]`, `[4, 5]` → null; `[4, 5, 9]` → 5; `[3, 4, 5, 6]` → 4 (lower median); `[0, 0, 17]` → 0.
   - `SprayBrowseQuerySchema`:
     - `sort=activity` ok; `sent=2` → error; `liked=0` reads as absent.
     - `browseKey` differs when `sent` or `liked` changes; `parseBrowseKey` round-trips both.
     - An S4-era key (no `sent` or `liked`) still parses.
   - `SprayProblemCardSchema` refuses a card without `sends`, `likes`, `sent` or `liked`.
2. **Logging** (Task 1, `spray-logs-route.test.ts`).
   - P logs `a` `flash` → 201, stored `flash`, `tries: 1`, `day` = SST today. Q logs `a` `attempt` (`tries: 3`), then `flash` → the second is stored `send` (an earlier log exists).
   - Same `clientId` again by Q → 200, the same log, no new row, no new act row. By R → 409 `duplicate_client_id`. After Q undoes it, Q's replay → 200 `{ voided: true }` and the row stays voided.
   - Day rules: `day` 84 days back → 400 `bad_day`; tomorrow → 400 `bad_day`; before `a`'s published day → 400 `bad_day`; yesterday → `at` is SST noon yesterday.
   - Gates:
     - `hp` → 409 `problem_hidden` for P and S, 404 for Q.
     - `dr` → 409 `not_published` for P, 404 for Q.
     - `mh` → 409 `problem_held` for P, 404 for Q.
     - Blocked (Q blocks P) → 404 for Q on `a`.
     - `old` → 201 (older photo allowed).
     - X → 403 `suspended`. Signed out → 401. Profile unfinished → 403 `profile_incomplete`.
   - The 61st log in an hour → 429 `rate_limited` `limit: 'log'`. Ten parallel posts at 55 → exactly 5 saved.
   - `activity_at` moves to now on a log and a comment, never backwards (an edit or undo leaves it).
   - Edit and undo:
     - `PATCH` own: day, note, tries, result. `result: 'flash'` with an earlier log → stored `send`. Someone else's log → 404 `no_log`.
     - `DELETE` → 204, `voided_at` set, note cleared. Again → 204. The 31st edit or undo in an hour → 429.
3. **History** (Task 1, `spray-history.test.ts`; every case also passes `GAME_OFF_GYMS='*'` and `''` with equal bodies).
   - `GET /api/me/sessions` for Q: today's SST session lists Q's spray send with `grade: 'V4'`, `wall: 'Spray wall · Steep'`, `hold: ''`, `scored: true`, `reason: null`, `spray: { problemId: a }`. Attempts add to `tries` and never to `sends`. A voided log is gone. The week chart counts the send.
   - A spray-only day: `GET /api/sessions/<Q>/sst/<today>` → 200 for R (not 404) with the spray row; `POST …/privacy` works for that day.
   - `GET /api/me/progress`: two sends of `a` add one V4 to the pyramid. `vq`'s send adds nothing. A V9 spray send becomes the hardest-send best.
   - Feed: R's `following` page shows Q's session card with `V4` in `grades`. Statement count equal to before S5. With 80 followed authors, binds ≤ 100.
   - The feed's milestones produce no grade milestone from a spray send (and K9's `friend_grade` sweep sees none).
   - The climber page (K10) shows the spray send in Q's session. `routes/weeks.ts` counts it toward Q's goal. `GET /api/me/checklist` ticks `climb` for a spray-only player.
   - `ascents`, `ascent_voids`, `xp_ledger`, `layer_events`, `player_grades` and `climb_tries` are unchanged by any spray write (row counts before and after).
   - A regrade of `a` to V5 moves Q's pyramid row to V5.
   - `spray-history-audit.test.ts`: every file in `SPRAY_HISTORY_READERS` imports from `spray/history`; `feed/milestones.ts` passes `spray: false`.
4. **Problem page, delete and hold edits** (Task 1, appended to `spray-problems-route.test.ts`).
   - `canDelete` for P on `a`: true with only P's own send and Q's attempt; false once Q has a live send; true again after Q undoes it.
   - `DELETE a` with Q's send → 409 `has_sends`, row live. Without → 204.
   - Hold-changing `PATCH` with Q's send → 409 `has_sends`; a name and grade `PATCH` → 200 and a `spray_grade_history` row. The same grade again → no new row.
   - S's hide still works on `a` with sends.
   - S3's and S4's suites pass with only these appended cases.
5. **Social read** (Task 1, `spray-social-route.test.ts`).
   - `GET /problems/<a>/social` for Q: `you.logs` (Q's live logs newest first, at most 20), `you.sent`, `you.flashed`, `you.liked`, `you.vote`, `you.canVote`; `sends` (distinct senders), `likes`, `comments` (visible total); `crowd`; `history` (newest first, at most 20).
   - Crowd:
     - With 2 votes → `crowd.grade: null`, `votes: 2`, no spread.
     - With 3 → `grade` = the lower median for everyone, including a non-voter.
     - Spread → only for a voter with 3 **other** voters.
     - The setter can't vote: P `PUT /vote` → 403 `own_problem`. A non-sender → 403 `no_send`.
     - After Q's only send is undone, Q's vote leaves the count and `canVote` is false. A new send wakes it.
     - The 61st vote write in an hour → 429.
   - Likes:
     - `PUT` twice → one row, `{ liked: true, likes: 1 }`; `DELETE` twice → `{ liked: false, likes: 0 }`.
     - 121 toggles in an hour → 429 (toggling counts).
     - `hp` → 409 `problem_hidden` for P, 404 for Q.
   - Activity:
     - Sends and flashes only, newest first, keyset pages of 20 with no repeats over 45 seeded sends.
     - Q's attempt is never in R's view.
     - T (`showName` off, not crew) is left out; R's private day is left out; a block either way removes rows.
     - `first: true` only on the problem's earliest live send, when shown.
     - A forged cursor → 400 `invalid` `reason: 'cursor'`.
6. **Comments** (Task 1, `spray-comments-route.test.ts`).
   - POST with a client id → 201. Replay with the same body → 200 and the same comment. Replay with another body, or the id reused by R → 409 `duplicate_id`.
   - Refusals: a link → 400 `reason: 'link'`; a slur → 400 `comment_not_allowed` with no word echoed; X → 403.
   - The 21st comment in an hour → 429.
   - `PATCH` own → `edited_at` set, `Edited` in the list; someone else's → 404; deleted → 404; the 31st edit or delete → 429.
   - `DELETE` own → 204, body wiped, gone from the list and the total.
   - Visibility: K8's rules (blocks both ways, a held comment shows only to its author, a reported one leaves the reporter's view). On `hp`: P and S read, Q gets 404; posting on `hp` → 409 `problem_hidden` for P.
   - `POST /api/reports { targetType: 'spray_comment' }` works; three reports hold it; admin removal wipes the body.
7. **Browse additions** (Task 1, appended to `spray-browse-route.test.ts`).
   - Cards carry `sends`, `likes`, `sent`, `liked` matching the social route.
   - `sent=1` for Q → problems Q has a live send on; `sent=0` → the rest; `liked=1` → Q's likes. `total` matches each.
   - `sort=activity` walks every page with no gaps or repeats. A log on a problem moves it to the top of a fresh first page. A cursor from before the log keeps paging without repeats.
   - `EXPLAIN QUERY PLAN` for `activity` (first page and cursor page) names `spray_problems_browse_activity` with no `USE TEMP B-TREE FOR ORDER BY`.
   - A cursor made with `sent=1` and sent without → 400 `reason: 'cursor'`.
   - Rows read for a first page of 24 problems with 30 sends and 10 likes each: record `meta.rows_read` (or "not exposed") in the commit body.
8. **Purge, export, budget** (Task 1).
   - Purge Q:
     - Q's logs, likes, votes, comments and acts go, with reports and holds on Q's comments.
     - `a`'s `sends` and `likes` drop by Q's.
     - P's sessions and pyramid are untouched.
   - Purge P (the setter):
     - `a` (published, with Q's send) stays anonymous.
     - P's deleted problem `gone1` (Q attempted it only, and R's send of it is voided) is hard-deleted, with Q's attempt, R's voided send, and R's comment and like on it.
     - P's moderation-removed problem `rm1` (Q sent it) stays anonymous; Q's history still shows the send.
   - The export for Q lists `sprayLogs` (voided ones with `voidedAt`), `sprayLikes`, `sprayVotes`, `sprayComments`, and nothing about others.
   - Statement and bind counts per route as in Rulings, "D1 budget". No raw body contains an email or a staff id.
9. **Pure web logic** (Task 2, Vitest, no DOM).
   - `logQueue.ts`:
     - `put` then `flush` posts once.
     - 409 / 404 / 400 / 2xx clear; 429, 5xx and network keep.
     - A 15-day-old row is dropped. Another player's rows are held, then dropped by `discardOthers`.
     - `remove(clientId)` takes a pending row back.
   - `browseFilter.ts`: `sent` and `liked` round-trip; an S4-stored value reads with them absent; `activeCount` counts them.
   - `socialCopy.ts`: every exact string and plural (`1 send`, `2 sends`, `1 like`, `Sent · 5th try`, `1st ascent`, `Climbers say V5 · 7 votes`, `2 of 3 votes in`).
10. **Screens** (Task 2, `renderToStaticMarkup`).
    - The problem page shows the log group (`Sent it`, `Flash` only with no earlier log of yours, `Attempt`), the `When` row, `Like`, the counts line, `Your logs` with `Edit` and `Undo`, the crowd line, the history, and `Activity` / `Comments`.
    - A hidden problem: no log group, no like, no comment box, with `The gym hid this problem. Nobody can log or comment on it.`
    - A queued send shows `Sent` with the queued line.
    - The vote step renders 18 radio chips plus `Skip`; the setter never sees it.
    - Delete appears only with `canDelete`; otherwise the own-problem line explains why.
    - Cards show `12 sends · 4 likes` and, when sent, the check with `sr-only` `Sent`.
    - The filter sheet has `Your climbing` (`Any`, `Not sent`, `Sent`) and `Liked only`; the sort has `Recent activity`.
    - `ProblemSetter`'s publish step has `I sent it` (not on `Save draft`).
    - Session rows for spray: no ⋯, no dot, a link to the problem, the label text.
    - Every button and link has `min-h-11` and the focus classes.

**Also checked** (Task 1 unless noted):
- `void-audit.test.ts` passes unchanged (no new file touches `ascents`).
- These pass unchanged: `spray-route.test.ts`, `spray-holds-route.test.ts`, `spray-problems-route.test.ts` (plus the appended cases), `spray-browse-route.test.ts` (plus appended), `reports.test.ts`, `purge.test.ts`, `export-route.test.ts`, `blocks.test.ts`, `game-off-guards.test.ts`, the sessions, progress, feed, climber and weeks suites, and the K24 import suite.
- No game words in any S5 body.
- `git diff --stat` shows nothing under `setter/`, `design/`, `map/`, `public/`, nothing in `log/` but `useLogQueue.tsx`'s queue calls, and only the listed lines in the files named in Global Constraints.

---

### Task 1: Logs, votes, likes, comments, history readers (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0077_spray_logs.sql`
  - `packages/shared/src/spraySocial.ts`, `packages/shared/src/spraySocial.test.ts`
  - `apps/worker/src/spray/social.ts`, `apps/worker/src/spray/history.ts`
  - `apps/worker/test/spray-logs-route.test.ts`, `spray-social-route.test.ts`, `spray-comments-route.test.ts`, `spray-history.test.ts`, `spray-history-audit.test.ts`
- Modify (limits in Global Constraints):
  - `apps/worker/src/spray/problems.ts`, `apps/worker/src/spray/browse.ts`
  - `apps/worker/src/sessionGroups.ts`, `apps/worker/src/feed/sessions.ts`, `apps/worker/src/feed/milestones.ts`
  - `apps/worker/src/routes/{sessions,progress,sessionDetail,climber,weeks,sessionPrivacy,firstRun,export,reports}.ts`, `apps/worker/src/triedDays.ts`
  - `apps/worker/src/purge.ts`, `apps/worker/src/index.ts`, `apps/worker/src/db/schema.ts`
  - `packages/shared/src/{index,sprayBrowse,sprayProblems,api}.ts` and their tests
  - Appended cases: `apps/worker/test/spray-problems-route.test.ts`, `spray-browse-route.test.ts`, `purge.test.ts`, `export-route.test.ts`, `reports.test.ts`

**Interfaces:**
- Migration (exact):
  ```sql
  -- S5: one row per log of a spray problem: a send, a flash, or an attempt (a day's tries with no send). Never in `ascents` and never
  -- in the game. client_id is made on the phone, so a replay is a no-op. user_id is a players.id (purged via OWN_TABLES). `day` is the
  -- gym-local day the climb happened, `at` its time, `logged_at` when it arrived. An undo sets voided_at; the row stays for the replay check.
  CREATE TABLE `spray_logs` (
  	`id` text PRIMARY KEY NOT NULL,
  	`client_id` text NOT NULL,
  	`user_id` text NOT NULL,
  	`problem_id` text NOT NULL,
  	`wall_id` text NOT NULL,
  	`gym_id` text NOT NULL,
  	`result` text NOT NULL,
  	`tries` integer,
  	`day` text NOT NULL,
  	`at` integer NOT NULL,
  	`logged_at` integer NOT NULL,
  	`note` text,
  	`updated_at` integer NOT NULL,
  	`voided_at` integer,
  	CHECK (`result` IN ('flash', 'send', 'attempt')),
  	CHECK (`tries` IS NULL OR `tries` BETWEEN 1 AND 99),
  	CHECK (`note` IS NULL OR length(`note`) <= 500)
  );--> statement-breakpoint
  CREATE UNIQUE INDEX `spray_logs_client_uq` ON `spray_logs` (`client_id`);--> statement-breakpoint
  CREATE INDEX `spray_logs_user_at_idx` ON `spray_logs` (`user_id`, `at`);--> statement-breakpoint
  CREATE INDEX `spray_logs_user_problem_idx` ON `spray_logs` (`user_id`, `problem_id`, `at`);--> statement-breakpoint
  CREATE INDEX `spray_logs_problem_user_idx` ON `spray_logs` (`problem_id`, `user_id`) WHERE `voided_at` IS NULL AND `result` != 'attempt';--> statement-breakpoint
  CREATE INDEX `spray_logs_problem_at_idx` ON `spray_logs` (`problem_id`, `at` DESC, `id` DESC) WHERE `voided_at` IS NULL AND `result` != 'attempt';--> statement-breakpoint
  CREATE INDEX `spray_logs_gym_logged_idx` ON `spray_logs` (`gym_id`, `logged_at`);--> statement-breakpoint
  -- S5: likes and crowd-grade votes, one row per player and problem. A vote counts only while its player has a live send of the problem.
  CREATE TABLE `spray_likes` (
  	`user_id` text NOT NULL,
  	`problem_id` text NOT NULL,
  	`created_at` integer NOT NULL,
  	PRIMARY KEY (`user_id`, `problem_id`)
  );--> statement-breakpoint
  CREATE INDEX `spray_likes_problem_idx` ON `spray_likes` (`problem_id`);--> statement-breakpoint
  CREATE TABLE `spray_votes` (
  	`user_id` text NOT NULL,
  	`problem_id` text NOT NULL,
  	`grade` integer NOT NULL,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	PRIMARY KEY (`user_id`, `problem_id`),
  	CHECK (`grade` BETWEEN 0 AND 17)
  );--> statement-breakpoint
  CREATE INDEX `spray_votes_problem_idx` ON `spray_votes` (`problem_id`, `grade`);--> statement-breakpoint
  -- S5: comments on a problem. The id is made on the phone. A deleted comment keeps its row with the body wiped.
  CREATE TABLE `spray_comments` (
  	`id` text PRIMARY KEY NOT NULL,
  	`problem_id` text NOT NULL,
  	`author_id` text NOT NULL,
  	`body` text NOT NULL,
  	`created_at` integer NOT NULL,
  	`edited_at` integer,
  	`deleted_at` integer
  );--> statement-breakpoint
  CREATE INDEX `spray_comments_problem_idx` ON `spray_comments` (`problem_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `spray_comments_author_idx` ON `spray_comments` (`author_id`, `created_at`);--> statement-breakpoint
  -- S5: the setter's grade over time (the problem's grade history). Seeded from every published problem.
  CREATE TABLE `spray_grade_history` (
  	`problem_id` text NOT NULL,
  	`grade` integer,
  	`at` integer NOT NULL,
  	PRIMARY KEY (`problem_id`, `at`)
  );--> statement-breakpoint
  INSERT INTO `spray_grade_history` (`problem_id`, `grade`, `at`)
  	SELECT `id`, `grade`, `published_at` FROM `spray_problems` WHERE `status` = 'published' AND `published_at` IS NOT NULL;--> statement-breakpoint
  -- S5: one row per counted write (log, log_edit, like, vote, comment, comment_edit): the hourly limits and each write's gate token.
  CREATE TABLE `spray_acts` (
  	`id` text PRIMARY KEY NOT NULL,
  	`user_id` text NOT NULL,
  	`kind` text NOT NULL,
  	`created_at` integer NOT NULL
  );--> statement-breakpoint
  CREATE INDEX `spray_acts_user_idx` ON `spray_acts` (`user_id`, `kind`, `created_at`);--> statement-breakpoint
  -- S5: the last log or comment on a problem, for the Recent activity sort. NULL reads as published_at.
  ALTER TABLE `spray_problems` ADD COLUMN `activity_at` integer;--> statement-breakpoint
  CREATE INDEX `spray_problems_browse_activity` ON `spray_problems` (`photo_id`, ifnull(`activity_at`, `published_at`) DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;
  ```
- `packages/shared/src/spraySocial.ts` (signatures):
  ```ts
  export const SPRAY_LOG_RESULTS = ['flash', 'send', 'attempt'] as const;
  export type SprayLogResult = (typeof SPRAY_LOG_RESULTS)[number];
  export const SPRAY_TRIES_MAX = 99, SPRAY_CROWD_MIN = 3, SPRAY_ACTIVITY_PAGE = 20, SPRAY_COMMENTS_PAGE = 20, SPRAY_HISTORY_SHOWN = 20, SPRAY_YOUR_LOGS_SHOWN = 20;
  export const SPRAY_LIMITS: { readonly log: 60; readonly log_edit: 30; readonly like: 120; readonly vote: 60; readonly comment: 20; readonly comment_edit: 30 };
  export type SprayActKind = keyof typeof SPRAY_LIMITS;
  export const SprayLogCreateSchema;   // strict { clientId: uuid, result, tries?: 1..99, day?: YYYY-MM-DD (real), note?: trimmed ≤ NOTE_MAX }
  export const SprayLogPatchSchema;    // strict, at least one of { result, tries (null clears), day, note ('' clears) }
  export const SprayLogSchema;         // strict { id, clientId, result, tries, day, at, note }
  export const SprayLogAnswerSchema;   // { log: SprayLog, sends: number } | { voided: true }
  export const SprayVoteSchema;        // strict { grade: 0..17 | null }
  export const SprayCrowdSchema;       // strict { grade: number | null, votes: number, spread: { grade: number, n: number }[] | null }
  export const SpraySocialSchema;      // strict { you: { logs: SprayLog[], sent, flashed, liked, vote: number | null, canVote: boolean }, sends, likes, comments, crowd, history: { grade: number | null, at: number }[] }
  export const SprayActivityPageSchema;// strict { items: { id, person: { userId: string | null, name }, result: 'flash' | 'send', tries: number | null, day, first: boolean }[], nextCursor: string | null }
  export const SprayCommentCreateSchema; // strict { id: uuid, body } (CommentBodySchema's body rules)
  export const SprayCommentSchema;     // strict { id, author: { userId: string | null, name: string }, body, at, editedAt: number | null, own: boolean } (names through playersSeenBy, as the activity rows; no ink, grade or follow flags)
  export const SprayCommentsPageSchema;// strict { items, total, nextCursor }
  export function crowdGrade(votes: number[]): number | null;   // lower median; null below SPRAY_CROWD_MIN
  export type SprayLog, SpraySocial, SprayActivityPage, SprayComment, SprayCommentsPage;
  ```
- `packages/shared/src/sprayBrowse.ts`: `SprayBrowseQuery` gains `sent: 'sent' | 'unsent' | null` and `liked: boolean`; `SPRAY_BROWSE_SORTS` gains `'activity'`; the cursor `s` accepts it. `filterEntries` writes `sent` and `liked` (when set) in a fixed place. `SprayProblemCardSchema` gains `sends`, `likes`, `sent`, `liked`.
- `packages/shared/src/sprayProblems.ts`: `SprayProblemSchema` gains `canDelete: z.boolean()`.
- `packages/shared/src/api.ts`: `SessionClimbSchema` gains `spray: z.strictObject({ problemId: z.string() }).optional()`. The session detail climb schema gains the same field, wherever it lives. `REPORT_TARGETS` gains `'spray_comment'`.
- `apps/worker/src/spray/history.ts`:
  ```ts
  /** Every history reader that shows spray sends. spray-history-audit.test.ts checks each imports this module. */
  export const SPRAY_HISTORY_READERS: readonly string[];
  /** Columns shaping a spray send as a SendRow (problemId set), over `s` spray_logs, `k` spray_problems, `sw` spray_walls, `g` gyms, `p` players. */
  export const SPRAY_SEND_COLUMNS: string;
  export const SPRAY_SEND_FROM: string;
  /** A live send or flash (not an attempt). */
  export const SPRAY_SEND_LIVE: string;
  /** One player's spray sends in (since, until], with `climbId` = problem id and the owner's note. */
  export function spraySendsOf(db: D1Database, userId: string, w: { since: number; until: number; gymId?: string }): Promise<(SendRow & { climbId: string; note: string | null })[]>;
  /** The same as ProgressRows for progressOf (climbId 'spray:' + problem id). */
  export function sprayProgressRows(db: D1Database, userId: string, until: number): Promise<ProgressRow[]>;
  /** One player's attempt tries per (gym, day) from `since`, shaped as TriedDay rows for triedDays to merge. */
  export function sprayTriedRows(db: D1Database, userId: string, since: string, only?: { gymId: string; day: string }): Promise<TriedDay[]>;
  /** Whether the player has a live spray send on that gym-local day (sessionPrivacy). */
  export function hasSpraySendOn(db: D1Database, userId: string, gymId: string, day: string): Promise<boolean>;
  /** For firstRun's one statement: `EXISTS (SELECT 1 FROM spray_logs s WHERE s.user_id = ?1 AND s.voided_at IS NULL)` (any log counts as a first climb), OR-ed into its `climb` column. */
  export const SPRAY_ANY_LOG: string;
  ```
  `sendRows` in `feed/sessions.ts` builds its spray arm from `SPRAY_SEND_COLUMNS` / `SPRAY_SEND_FROM` / `SPRAY_SEND_LIVE` inside the same statement (numbered binds).
- `apps/worker/src/spray/social.ts`:
  - Header comment: S5 logs, votes, likes and comments; the write gate; who reads what; game-free.
  - `problemForWrite(c, id, player): Promise<{ row; staff } | Response>`: `problemFor`, then the 409s (`not_published`, `problem_hidden`, `problem_held`) for those who can see it. Every write's gated `INSERT` repeats `status = 'published' AND hidden_at IS NULL AND NOT EXISTS (moderation hold)` and `problemVisibleSql`, so a hide or block that lands between the read and the batch writes nothing.
  - `actGate(kind: SprayActKind, extraWhere: string): string`: the gate `INSERT INTO spray_acts … SELECT ?token, ?user, kind, ?now WHERE (SELECT count(*) FROM spray_acts WHERE user_id = ?user AND kind = ? AND created_at > ?hourAgo) < ?cap AND <extraWhere>`.
  - **`POST /problems/:id/logs`**:
    1. `begin`, `requirePlayer`, `refuseIfSuspended`.
    2. Body: 2 KiB cap (S3's `readJson`), then `SprayLogCreateSchema`.
    3. The replay read by `client_id`.
    4. `problemForWrite`.
    5. Day → `at` (`backdatedAt` with the problem's `published_at`, else 400 `bad_day`).
    6. Batch: the act gate with the problem gate; `INSERT INTO spray_logs … SELECT … WHERE EXISTS (token)` with `result = CASE WHEN ?result = 'flash' AND EXISTS (earlier live log of this player on this problem with at < ?at) THEN 'send' ELSE ?result END` (and `tries = 1` for a stored flash); `UPDATE spray_problems SET activity_at = max(ifnull(activity_at, 0), ?now) WHERE id = ? AND EXISTS (token)`.
    7. `changes === 0` → one explanation read (limit → 429 `limit: 'log'`, else the gate's 404 or 409). A unique violation on `client_id` → the replay answer.
    8. 201 `{ log, sends }`.
  - **`PATCH /logs/:id`**, **`DELETE /logs/:id`**: own row only (`user_id` from the session); the `log_edit` gate; the flash rule re-checked on `result`; `day` through the same `backdatedAt`.
  - **`GET /problems/:id/social`**: `problemFor`; then one statement with the counts, the viewer's flags and vote; one for `you.logs`; one for the votes (`SELECT grade … FROM spray_votes v WHERE v.problem_id = ? AND EXISTS (live send by v.user_id) AND EXISTS (player not deleted)`); one for the history. `crowd` built by `crowdGrade` and the spread rule in JS.
  - **`GET /problems/:id/activity`**: `problemFor`; the page (`spray_logs_problem_at_idx`, `LIMIT 21`); then `blockedWith`, `crewOf`, `heldIds`, the `session_privacy` read and `playersSeenBy` for the page's ids, as `sendersFor`. Filtering happens before the page is cut, reading up to 3 pages of rows to fill 20; the cursor is `{at, id}` in S4's base64url shape with its own `v`.
  - **`PUT` and `DELETE /problems/:id/like`**, **`PUT /problems/:id/vote`**: `problemForWrite`; the act gate; `INSERT OR IGNORE` / `DELETE` / upsert guarded on the token. `vote` adds `NOT setter` (403 `own_problem`) and `EXISTS (live send)` (403 `no_send`) to its gate.
  - **Comments:** `GET /problems/:id/comments` (K8's `VISIBLE` over `spray_comments`, behind `problemFor`); `POST /problems/:id/comments` (body schema, `guardCommentPost`, `hasLink`, the replay read by id, `problemForWrite`, the `comment` gate, insert, `activity_at`); `PATCH /comments/:id` and `DELETE /comments/:id` (own, live, the `comment_edit` gate).
- `apps/worker/src/spray/problems.ts`:
  - The delete gate and `EDIT_GATE_SENT` gain `AND NOT EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = ?2 AND s.user_id != ?3 AND ${SPRAY_SEND_LIVE})`.
  - The explanation reads return 409 `has_sends`.
  - Create (published) and `PATCH` (published, grade changed, or a publish) add `INSERT INTO spray_grade_history (problem_id, grade, at) SELECT ?, ?, ? WHERE EXISTS (gate) AND <grade differs from the latest history row>`.
  - `PROBLEM_COLUMNS` gains `EXISTS (…others' live send…) AS has_sends`; `toProblem` sets `canDelete: own && has_sends === 0`.
- `apps/worker/src/spray/browse.ts`:
  - `LIST_COLUMNS` gains `(SELECT count(DISTINCT s.user_id) FROM spray_logs s WHERE s.problem_id = k.id AND ${SPRAY_SEND_LIVE}) AS sends`, `(SELECT count(*) FROM spray_likes l WHERE l.problem_id = k.id) AS likes`, `EXISTS (…viewer's live send…) AS sent`, `EXISTS (…viewer's like…) AS liked`.
  - `whereOf` adds the `sent` and `liked` clauses.
  - `ORDER.activity = 'ifnull(k.activity_at, k.published_at) DESC, k.id DESC'`; `keysetOf` handles the one-key sort.
- `sessionGroups.ts`:
  ```ts
  export type SendRow = { …today's fields; /** S5: set for a spray send, which is outside the game and always shows. */ problemId?: string | null };
  // GroupedClimb gains spray?: { problemId: string }
  ```
- Purge statements, in order inside the existing batch, before S3's spray-problem statements: reports and holds on `spray_comments` by the player; their `spray_comments`; then, for the setter's problems that will be hard-deleted (`status = 'draft' OR (deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = spray_problems.id AND s.user_id != ?1 AND ${SPRAY_SEND_LIVE}))`), other players' comments (with their reports and holds), likes, votes, logs (their attempts and voided rows) and grade history. S3's three hard-delete statements use the same narrowed predicate. `OWN_TABLES` gains `spray_logs`, `spray_likes`, `spray_votes`, `spray_acts`.

- [ ] **Step 1: Failing tests (RED).**
  - `spraySocial.test.ts` and the `sprayBrowse.test.ts` additions: Review Focus 1.
  - `spray-logs-route.test.ts`: Review Focus 2.
  - `spray-history.test.ts` and `spray-history-audit.test.ts`: Review Focus 3.
  - Appended `spray-problems-route.test.ts`: Review Focus 4.
  - `spray-social-route.test.ts`: Review Focus 5.
  - `spray-comments-route.test.ts`: Review Focus 6.
  - Appended `spray-browse-route.test.ts`: Review Focus 7.
  - Appended `purge.test.ts`, `export-route.test.ts`, `reports.test.ts`: Review Focus 8.
  - Reuse S2 to S4 helpers (`player`, `staff`, `mkWall`, `photoUp`, `publish`, `putHolds`, `postProblem`, `seedProblems`); add `logSpray(player, problemId, body)` and `seedLogs(problemId, n, opts)`.
- [ ] **Step 2: Run and confirm RED for the right reasons** (no table, no route, no field, `scored` false on a spray row):
  - `npx vitest run --root apps/worker --maxWorkers=2 test/spray-logs-route.test.ts test/spray-social-route.test.ts test/spray-comments-route.test.ts test/spray-history.test.ts test/spray-history-audit.test.ts test/spray-problems-route.test.ts test/spray-browse-route.test.ts test/purge.test.ts test/export-route.test.ts test/reports.test.ts`
  - `npx vitest run --root packages/shared`
- [ ] **Step 3: Implement** the migration, the schema mirror, the shared files, `history.ts`, `social.ts`, the S3 and S4 changes, the readers, purge, export, reports and the mount.
- [ ] **Step 4: Green.**
  - The worker suite, the shared suite and `npm run typecheck`.
  - Everything in "Also checked" passes. Run the feed, sessions, progress, climber, weeks and `void-audit` suites before Step 3 and record their statement counts, so "no new feed statement" and "+2 at most" are measured, not assumed.
- [ ] **Step 5: Commit** `feat(spray): log, vote, like and comment on problems; spray sends in history (S5)`. Put the measured statement counts, `rows_read` (or "not exposed") and the feed's before and after counts in the body.

---

### Task 2: The problem page, cards, filters, `I sent it`, session rows (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `socialApi.ts`, with keys `spraySocialKey(id)`, `sprayActivityKey(id)`, `sprayCommentsKey(id)`, and the fetch and write functions. Errors carry `code`, `reason` and `limit`.
  - `useSocial.ts` (`useSocial`, `useActivity`, `useSprayComments`, `useLogActions`, `useLike`, `useVote`, `useCommentActions`)
  - `logQueue.ts`, `logQueue.test.ts`
  - `socialCopy.ts`, `socialCopy.test.ts`
  - `SprayLogPanel.tsx`, `YourLogs.tsx`, `CrowdGrade.tsx`, `SprayActivity.tsx`, `SprayComments.tsx`, and a test file for each
- Modify:
  - `ProblemView.tsx` (the panels under the facts; `canDelete`; the hidden line) and its test
  - `ProblemCard.tsx`, `BrowseFilterSheet.tsx`, `ProblemBrowser.tsx` (sort option), `browseFilter.ts`, `browseCopy.ts` and their tests
  - `ProblemSetter.tsx`, `problemSave.ts` (`I sent it`) and their tests
  - `useProblems.ts` (invalidate social and browse keys after a log), `problemsCopy.ts` (`has_sends` line)
  - `apps/web/src/sessions/SessionPage.tsx`, `SessionsSection.tsx` (spray rows) and their tests
  - `apps/web/src/log/useLogQueue.tsx`: the spray queue's `discardOthers` and `flush` calls only (Global Constraints).

**Interfaces:**
- `logQueue.ts`:
  ```ts
  export type PendingLog = { userId: string; problemId: string; body: SprayLogCreate; at: number };
  export type SprayLogQueue = {
    put(p: PendingLog): Promise<void>;
    flush(userId: string): Promise<void>;          // coalesces; clears on 2xx/400/404/409 and other 403s, keeps on network/5xx/429/401/403 suspended or profile_incomplete, drops past 14 days
    pending(userId: string, problemId: string): Promise<PendingLog[]>;
    remove(clientId: string): Promise<void>;
    discardOthers(userId: string): Promise<void>;
  };
  export const createSprayLogQueue: (name: string, opts?: { post?: (problemId: string, body: SprayLogCreate) => Promise<Response>; now?: () => number }) => SprayLogQueue;
  export const sprayLogQueue: SprayLogQueue;       // 'vekt-spray-logs'
  ```
- `SprayLogPanel({ problem, social, pending })`:
  - The counts line `{n} sends · {n} likes`.
  - Your state line: `Sent` / `Flashed` with the check, `Sent on {date}`.
  - `role="group" aria-label="Log this problem"` with `Sent it` (`vekt-cta`), `Flash` (only with no log of yours, sent or queued), `Attempt`.
  - `LogWhenPicker` (`min` = the later of the problem's published day and 83 days back, `max` = `gymToday(GYM_TZ)`).
  - `Like` / `Liked` (`aria-pressed`).
  - After a send or flash: `pressFeedback('tick')`, the `Sent` line, then `How hard did it feel?` (unless own problem, or already voted) with V0…V17 radios and `Skip`.
  - Hidden problem: only the hidden line.
- `YourLogs({ logs, pending })`: `Your logs` heading. Rows like `Flashed · Wed 9 Dec`, `Sent · 3rd try · Wed 9 Dec`, `Attempt · 2 tries · Tue 8 Dec`, `Waiting to send` for queued. `Edit` opens an inline form (result, tries, `LogWhenPicker`, note), `Save` / `Cancel`. `Undo` asks `Undo this send?` (`Undo` / `Keep it`).
- `CrowdGrade({ grade, crowd, history, voted })`: `Set as V4`; `Climbers say V5 · 7 votes`, or `2 of 3 votes in` with no number; the spread as text rows `V4 · 2`, `V5 · 4`, … only when given; `Grade history` list.
- `SprayActivity({ problemId })` and `SprayComments({ problemId, canPost })` under `Segmented label="Show"` (`Activity` / `Comments ({n})`).
- `socialCopy.ts` (exact strings):
  - `sendsLine(s, l)` → `No sends yet` / `1 send` / `{n} sends`, joined with ` · ` to `1 like` / `{n} likes` (likes left out at 0).
  - `logButtons` → `Sent it`, `Flash`, `Attempt`; `logGroup` → `Log this problem`.
  - `sentLine(result)` → `Sent` / `Flashed`; `sentOn(day)` → `Sent on {Wed 9 Dec}`; `queued` → `Saved on this phone. It sends when you're back online.`
  - `voteAsk` → `How hard did it feel?`; `skip` → `Skip`; `voteSaved` → `Vote saved`.
  - `logRow(log)` → `Flashed`, `Sent`, `Sent · 3rd try`, `Attempt · 1 try` / `· 2 tries`, then ` · {Wed 9 Dec}`; `waiting` → `Waiting to send`.
  - `undoAsk` → `Undo this send?` / `Undo this attempt?`; `undo` → `Undo`; `keep` → `Keep it`; `edit` → `Edit`; `save` → `Save`; `cancel` → `Cancel`.
  - `like` → `Like`; `liked` → `Liked`.
  - `crowdLine(c)` → `Climbers say V5 · 7 votes` / `{n} of 3 votes in`; `setAs(g)` → `Set as V4` / `Set as V?`; `historyRow(h, first)` → `Set as V4 · 3 Dec` / `Changed to V5 · 9 Dec`; `historyHeading` → `Grade history`.
  - `activityRow(a)` → `{name} · Flashed · {day}`, `{name} · Sent · 5th try · {day}`, with `1st ascent` appended when `first`; `activityEmpty` → `No sends yet. Be the first.`
  - `commentsTab(n)` → `Comments` / `Comments ({n})`; `edited` → `Edited`; `deleteAsk` → `Delete this comment?`.
  - `hiddenNoLog` → `The gym hid this problem. Nobody can log or comment on it.`
  - `hasSends` (in `problemsCopy.ts`) → `Others have sent this problem, so it can't be deleted. You can still change the name, grade and description.`
  - `iSentIt` → `I sent it`.
  - `logError(e)`: `rate_limited` → `Too many logs in the last hour. Try again later.`; `bad_day` → `Pick a day from the last 12 weeks, not before the problem was set.`; `problem_hidden` → `hiddenNoLog`; `own_problem` → `You set this problem, so its grade is yours.`; `no_send` → `Log a send first, then vote.`; anything else → `Couldn't save. Check your connection and try again.`
  - Comment errors reuse `climb/comments.ts` lines, plus `link` → `Links aren't allowed.`
  - Card: `sr-only` `Sent` beside the check; the card's accessible name gains `, sent by you` and `, {n} sends`.
  - Filter sheet: `Your climbing` with `Any`, `Not sent`, `Sent`; `Liked only`; sort `Recent activity`.
  - Session row: the server's label; the link's accessible name `{grade} on {wall}, open the problem`.
- No XP, level, division, territory, ink, crown, scout or bounty anywhere.

- [ ] **Step 1: Failing tests (RED).**
  - `logQueue.test.ts`, `socialCopy.test.ts`, the `browseFilter.test.ts` additions: Review Focus 9.
  - Component tests and the updated `ProblemView`, `ProblemCard`, `BrowseFilterSheet`, `ProblemBrowser`, `ProblemSetter`, `SessionPage`, `SessionsSection` tests: Review Focus 10. `vi.mock` `./useSocial`, `./logQueue`, `./useProblems`, `./useBrowse`, `../session` and the router, as S4's tests do.
- [ ] **Step 2: Run and confirm RED:** `npx vitest run --root apps/web src/spray src/sessions`.
- [ ] **Step 3: Implement.** Then run the web suite and `npm run typecheck` until green. `git diff --stat` shows nothing under `setter/`, `design/`, `map/` or `public/`, and in `log/` only the four added lines in `useLogQueue.tsx`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md rule).
  - Setup: `preview_start` `worker` (local) and `dev`, migrations 0073 to 0077 applied locally only. The local SST wall from S4 with its problems; two local players P (setter) and Q from preview sign-in (seed or fixture values only).
  - At 390 px, as Q:
    - Open P's problem → `Sent it` → the `Sent` line and the vote step → pick V5 → `Vote saved`.
    - `Like` → `Liked`, the count moves.
    - `Attempt` on another problem → `Your logs` shows it.
    - `Edit` a log's day to yesterday; `Undo` an attempt.
    - Post a comment, edit it (`Edited`), delete it.
    - Back to the list: the card shows the counts and the tick.
    - Filters: `Not sent`, then `Sent`, then `Liked only`; sort `Recent activity` puts the problem just logged first.
    - You → today's session shows `V… · Spray wall · {name}` → the session page row → opens the problem.
  - As P:
    - The problem shows no `Delete` and the `has_sends` line.
    - Set a new problem with `I sent it` on → publish → P's session shows the send.
    - The vote step never shows on P's own problem.
  - As staff: hide the problem → Q's page shows the hidden line only to P and staff (Q gets the page's 404 view).
  - Keyboard (desktop): Tab runs the log group, `When`, `Like`, the vote radios (arrows move), `Activity` / `Comments`, `Show more`; dialogs trap focus, and Escape closes them.
  - Console clean.
  - Screenshots at 390 px: the problem page after a send with the vote step, the card list with ticks and counts, the filter sheet with `Your climbing`, You's session with the spray row, and the comments tab with an edited comment.
- [ ] **Step 5: Commit** `feat(spray): log, like, vote and comment on the problem page; sent ticks and filters (S5)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-social.spec.ts`
- Modify:
  - `apps/web/e2e/spray-browse.spec.ts`, `spray-problems.spec.ts`: only where cards and the problem page gained fields (the mocks need `sends`, `likes`, `sent`, `liked`, `canDelete`).
  - `docs/STATUS.md`, `docs/overnight/2026-12-10-climber.md` (an S5 section in the S4 format).

- [ ] **Step 1: e2e** (mocked API, the style of `spray-browse.spec.ts`):
  - Mobile, climber:
    - Problem page → `Sent it` → one `POST /api/spray/problems/<id>/logs` with a UUID `clientId` and `result: 'send'`; the `Sent` line; the vote radios; `ArrowRight` then `Enter` → `PUT …/vote { grade }`.
    - `Flash` disappears after any log.
    - `context.setOffline(true)` → `Attempt` → the queued line; `setOffline(false)` → exactly one `POST` arrives with the same `clientId`; a mocked 500 then 201 → still one row in `Your logs`.
    - `Like` → `PUT …/like`, `aria-pressed="true"`; again → `DELETE`.
    - Comments: post → `POST` body `{ id: <uuid>, body }`; edit → `PATCH`; delete → confirm → `DELETE`; a mocked 400 `reason: 'link'` → `Links aren't allowed.`
    - Back to the list: the card's tick and `1 send`; the filter sheet `Not sent` → the list request has `sent=0`; `Recent activity` → `sort=activity`.
    - You → a session with a spray climb → its link opens `/spray/problem/<id>`.
  - Setter: `I sent it` on → publish → `POST …/problems` then `POST …/logs`; with `Save draft` there is no log request. A problem with `canDelete: false` shows the `has_sends` line and no `Delete`.
  - No console errors. Run at mobile and desktop.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-social.spec.ts --project=mobile`, then `--project=desktop`, until green. Then the sweep:
  - The worker, shared and web suites, and `npm run typecheck`.
  - `spray.spec.ts`, `spray-holds.spec.ts`, `spray-problems.spec.ts`, `spray-browse.spec.ts`, `sessions.spec.ts` (or whichever spec covers You's sessions), `feed.spec.ts`, `map.spec.ts`.
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule).
  - Setup: `preview_start` `worker` and `dev`, then `npm run db:migrate:local` (**never** `--remote`). Local test players from preview sign-in (seed or fixture values only). The SST wall from Task 2 Step 4.
  - Android emulator, as Q (not staff):
    - Open a V5 problem → `Sent it` → vote → back.
    - You → today's session shows `V5 · Spray wall · {name}` → open it → the session page row → it opens the problem.
    - Note the pyramid's V5 count before and after (+1).
    - `adb shell cmd connectivity airplane-mode enable` → `Attempt` on another problem → the queued line → airplane mode off → the attempt appears under `Your logs` once, and today's session's tries go up.
  - Browser pane at 390 px, as R (follows Q): the feed shows Q's session card with V5 in its grades; Q's session page opens for R with the spray row.
  - As P (the setter): `Delete` is gone with the `has_sends` line.
  - Screenshots: the emulator problem page after `Sent it`, the emulator session with the spray row, the pyramid before and after, R's feed card, and P's problem page without `Delete`.
- [ ] **Step 4: STATUS row** under S4, in the same format:
  - Description: "S5 spray wall climbing: on a problem, signed-in climbers log Sent it, Flash or an attempt for today or an earlier day (queued offline), edit or undo their logs, vote the grade they felt (the crowd grade shows at 3 votes, the spread after you vote), like, and comment (edit and delete your own, report others'). The page shows sends, likes, an Activity list of sends (1st ascent marked) and the grade history. Spray sends count in that day's session (labelled Spray wall · name), the session page, the pyramid and bests, the weekly goal and the feed; not in grade milestones, the grade badge or the game. Cards show send and like counts and a tick if you sent it; filters Not sent / Sent / Liked only; sort Recent activity. `I sent it` when publishing. A setter can delete a problem only while nobody else has sent it; hold edits stop then too. Hidden problems take no logs, likes, votes or comments. Not yet: saves and lists (S7) (`docs/superpowers/plans/2026-12-10-s5-log-vote-like-comment.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop; a spray send shown in that day's session in the Android emulator. Not pushed. Migration 0077 is local only: remote D1 needs the owner's yes and must be applied after 0073 to 0076, BEFORE the worker is deployed."
- [ ] **Step 5: Commit** `test(spray): log, vote, like, comment end to end, status (S5)`.

## Out of scope

- Saves, personal and official lists, benchmarks, circuits (S7). Resets, old-photo rules, the hold heatmap (S6). Mirror (S8). Comps (S9). Stats and setting accuracy (S10). Leaderboards (S11).
- Pushes or inbox items for spray comments, likes or sends. Spray sends in grade milestones, the grade badge, the crew view, the map's sent marks, the K13 CSV, or territory.
- A vote timeline in the grade history; sorts by sends or likes; replies to comments.
- A ⋯ menu for spray rows on the session page; offline likes, votes, comments, edits or undo.
- Any change to `ascents`, the log route, the game readers, `TickMoment.tsx`, S2's hold editor, or `public/sw.js`.
- R2 or any paid service. Any remote migration, push or deploy (needs the owner's yes).
