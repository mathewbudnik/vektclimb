# K7 Stars and an open grade vote: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any climber who has a live send of a climb can rate it 1 to 5 stars and say whether the grade felt Softer, As set or Harder. The crowd's numbers show only to a climber who has voted, and only once at least 3 climbers have. The climb page shows and edits it; a short optional step after logging asks the same two questions.

**Architecture:** One new table `climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at)`, one row per player per climb, either field nullable. `PUT /api/climbs/:id/rating` writes the viewer's own row (both fields null deletes it) and answers with the full rating block; `GET /api/climbs/:id` (`routes/climb.ts`) gains a `rating` block built by one shared function `ratingFor` in `apps/worker/src/ratings.ts`. The block carries the crowd's numbers only for the part the viewer has voted on, so the payload is safe wherever it goes. The scout step (`routes/scout.ts`, `climb_scouts`, the lock and XP) is not changed in meaning: it stays game-only, capped at the first 5 senders, and keeps setting `climbs.consensus_grade`. The open vote is a second, separate, uncapped signal; when a scout votes a grade, that answer is also copied into the open vote if the climber has none, so nobody is asked twice.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Query, Vitest (web tests use `renderToStaticMarkup` and `vi.mock`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.6 (stars, crowd grade), §3.7 (the log drawer's stars and difficulty opinion), §9 ("Grade votes after seeing the crowd: ask first, then reveal"), §11 K7. Builds on K3 (climb page), K5 (the post-log note step is the model for the rate step) and K6 (`NOT_VOID`).

## Decisions (each can be vetoed; the code has one place to change)

| Question | Decision | Why |
|---|---|---|
| Who may vote | Any player with at least one live (not deleted, `NOT_VOID`) send of that climb, repeat or not, held or not, game on or off. A retired climb may still be rated by someone who sent it. | "Any sender". A deleted send takes the right with it. |
| After a send is deleted (K6) | The rating row stays but goes dormant: it is left out of every crowd count, `GET` returns no `mine` and `canRate: false`, `PUT` answers 403 `no_send`. Logging the climb again wakes it up. | Matches K6: a deleted send leaves every count. No delete cascade needed. |
| What "grade vote" compares to | The set grade shown on the page (`climbs.grade_label`): -1 Softer, 0 As set, +1 Harder. Same three values as the scout step (`ScoutVoteSchema.gradeOffset`), so the numbers mean the same thing. | The spec's wording. |
| Hidden grades | When the gym hides this set's grade (`hiddenGradeSets`, `routes/climb.ts:91`), the grade vote is off for everyone: the page shows stars only, `PUT` with a `gradeVote` answers 409 `grade_hidden`. | A vote against a grade the climber can't see is meaningless. |
| Where the crowd shows | The climb page only. Not the wall-sheet row, not the gym payload (a shared, cached payload with no viewer to gate on). A later task can add average stars to rows once there is a gate that fits. | The reveal rule needs the viewer. |
| Minimum before anything shows | 3 climbers (`RATING_MIN_VOTES = 3`), counted per part: 3 star ratings for the average, 3 grade votes for the spread. Below it the voter sees "2 of 3 votes in" and no numbers. | A lone voter's answer must not be readable from the page. |
| Reveal rule | Stars average shows to a viewer who has rated stars; the grade spread shows to a viewer who has voted the grade. Signed out, no block at all. Skipping one part (stars only) reveals only the stars. | "Spread shows only after you've voted", both parts. |
| Edit and clear | The same control, any time: tap another star or option to change; tap the selected one again to clear that part. Both parts empty deletes the row. Clearing the grade vote hides the spread again. No history is kept. | Simplest honest model; last write wins like tags. |
| What counts in the crowd | One row per climber, from players that are not characters and not deleted, whose send is live. Blocked climbers are not filtered (the numbers are anonymous counts). | Same filters as `sends` at `routes/climb.ts:75-82`. |
| Offline | The after-log step is queued offline (`rateQueue`, a copy of `noteQueue`'s shape): a rating given for a send still waiting in the device queue must not be lost. The climb page panel is online-only: it needs the answer to reveal the spread, and shows "Couldn't save. Check your connection and try again." | The log flow is the offline-first part of the app; the page is not. |
| Scout interplay | Scout stays as is. `routes/scout.ts` also upserts `grade_vote` when `gradeOffset` is not null and the climber has none yet (never overwrites). Game off: no scout, the rate step asks both questions itself. | One question, one answer. |
| Game wording | None of XP, territory, scout, tier, holder anywhere in the rating UI or payload. | Core screens are game-free. |

## Global Constraints

- Done when: the climb page shows stars and the spread after a vote (spec K7).
- The crowd's numbers never appear in a response for a viewer who has not voted that part, or for the signed-out. `GET /api/climbs/:id` is already `Cache-Control: private, no-store` with `Vary: Cookie` (`routes/climb.ts:57-58`); the new `PUT` is `no-store` too. Nothing about ratings goes in `GET /api/gyms/...`.
- Auth on `PUT`: `requirePlayer`, `refuseIfSuspended`, own row only (the user id comes from the session, never the body). 404 `climb_not_found`, 403 `no_send` (no live send; a replayed queue entry for a send not yet synced gets the same answer), 409 `grade_hidden`, 400 `invalid`.
- Rate guard: a `PUT` that creates or changes a row is refused 429 `rate_limited` when the player has already written 60 rows in the last hour (counted on `updated_at`, in the same statement as the write, like `reports.ts:100-111`). Re-saving the same row is not extra fan-out and never counts twice.
- Migration `0060` is additive (`CREATE TABLE`, `CREATE INDEX`), no data rewrite, no triggers (rows are editable and deletable; the purge needs no exception).
- Purge: `climb_ratings` joins `OWN_TABLES` (`purge.ts:18-21`) and is covered by `purge.test.ts`. Export: the player's own ratings are in the JSON export (`routes/export.ts:20-42`, `:74`), nothing about others.
- Don't touch `apps/web/src/setter/`, shared tokens, the tab bar, or shared components (`apps/web/src/design/`). The new web files are in `apps/web/src/climb/` and `apps/web/src/log/`; `TagStep.tsx` is not edited (the scout copy is server-side).
- Phone-first: every control at least 44x44 px (stars are 44 px wide targets in a row of five, 220 px, fits 390 px); nothing overflows at 390 px.
- Plain wording, no "AI one-liners", no "due" wording: "Rate this climb", "How did the grade feel?", "Softer", "As set", "Harder", "Climbers' votes", "2 of 3 votes in".
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.

## Review Focus

- A viewer who has not voted, a signed-out viewer, a viewer whose send was deleted: `rating` has no crowd numbers (null or absent), checked on the raw JSON, not through the schema.
- Exactly 2 voters plus the viewer = 3: numbers show; 2 voters in all: "n of 3 in", no numbers. A voter who clears their vote makes the spread vanish for them and drops the count.
- A deleted send (K6 void) leaves the crowd count and blocks `PUT`; logging the climb again restores both. A deleted player's row never counts.
- Hidden grade set: stars work, grade vote refused, page shows no grade control.
- Two parallel `PUT`s from one player end as one row; the 61st write in an hour is 429.
- Scout still works untouched: vote, lock at 5, XP, `consensus_grade`, and a scout answer mirrored into `grade_vote` only when empty.
- Offline: a rating queued behind an unsent log is delivered after the send syncs, and dropped if the send is gone from the device queue.

---

### Task 1: Table, shared schemas, routes (worker)

**Files:**
- Create: `apps/worker/migrations/0060_climb_ratings.sql`, `apps/worker/src/ratings.ts`, `apps/worker/src/routes/ratings.ts`
- Modify: `packages/shared/src/api.ts` (`ClimbPageSchema` at :859-884; new `RatingBodySchema`, `ClimbRatingSchema`, `RATING_MIN_VOTES`), `packages/shared/src/api.test.ts`, `apps/worker/src/routes/climb.ts` (handler :56-141, body :119), `apps/worker/src/index.ts` (:138-141, one `app.route('/api/climbs', ratingRoutes)` line), `apps/worker/src/routes/scout.ts` (one extra statement in the batch at :85-105), `apps/worker/src/purge.ts` (:21), `apps/worker/src/routes/export.ts` (:20, :74), `apps/worker/src/db/schema.ts` if the schema is mirrored there (check; migrations here are hand-written SQL with `--> statement-breakpoint`, as `0059`)
- Test: new `apps/worker/test/climb-rating.test.ts`; extend `climb-route.test.ts`, `purge.test.ts`, `export-route.test.ts`, the scout test file

**Interfaces:**
- Produces, migration:
  ```sql
  CREATE TABLE `climb_ratings` (
  	`user_id` text NOT NULL, `climb_id` text NOT NULL,
  	`stars` integer CHECK (`stars` BETWEEN 1 AND 5),
  	`grade_vote` integer CHECK (`grade_vote` IN (-1, 0, 1)),
  	`created_at` integer NOT NULL, `updated_at` integer NOT NULL,
  	PRIMARY KEY (`user_id`, `climb_id`)
  );--> statement-breakpoint
  CREATE INDEX `climb_ratings_climb_idx` ON `climb_ratings` (`climb_id`);--> statement-breakpoint
  CREATE INDEX `climb_ratings_user_idx` ON `climb_ratings` (`user_id`, `updated_at`);
  ```
  (confirm 0060 is still free and add the `_journal.json` entry only if the repo's earlier migrations did; `0058`/`0059` are the model.)
- Produces, shared: `RATING_MIN_VOTES = 3`; `RatingBodySchema = z.object({ stars: z.number().int().min(1).max(5).nullable(), gradeVote: z.union([z.literal(-1), z.literal(0), z.literal(1), z.null()]) })`; `ClimbRatingSchema`:
  ```ts
  z.object({
    canRate: z.boolean(),            // a live send exists
    canVoteGrade: z.boolean(),       // false when the grade is hidden
    mine: z.object({ stars: z.number().int().nullable(), gradeVote: z.number().int().nullable() }).nullable(),
    stars: z.object({ votes: z.number().int(), average: z.number().nullable() }).nullable(),     // null until the viewer rated stars
    grade: z.object({ votes: z.number().int(), softer: z.number().int().nullable(), asSet: z.number().int().nullable(), harder: z.number().int().nullable() }).nullable(), // null until the viewer voted the grade
  })
  ```
  `average` is null and the three grade counts are null while `votes < RATING_MIN_VOTES` (the page then shows "n of 3 votes in"); average rounded to one decimal. `ClimbPageSchema` gains `rating: ClimbRatingSchema.nullable()` (null when signed out).
- Produces, worker: `ratingFor(db, { climbId, viewerId, gradeHidden }): Promise<ClimbRating>` in `ratings.ts`. The crowd query is `FROM climb_ratings r JOIN players p ON p.id = r.user_id WHERE r.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.user_id AND a.climb_id = r.climb_id AND ${NOT_VOID})` (`NOT_VOID` from `voids.ts:3`), grouped to counts in SQL, so no per-voter row is read into the handler. The crowd queries only run when the viewer's own row has the matching part.
- Produces, route: `PUT /api/climbs/:id/rating` (`routes/ratings.ts`, same shape as `tagRoutes.put('/:id/tag')` at `routes/tags.ts:27-52`), answers `ClimbRating`. One statement: `INSERT ... ON CONFLICT (user_id, climb_id) DO UPDATE SET stars = ?, grade_vote = ?, updated_at = ?`, guarded by `WHERE (SELECT count(*) FROM climb_ratings WHERE user_id = ?1 AND updated_at > ?2 AND climb_id != ?3) < 60`; both fields null runs `DELETE FROM climb_ratings WHERE user_id = ? AND climb_id = ?` instead (no guard needed).
- Consumes: `requirePlayer`, `refuseIfSuspended` (`auth.ts:308`), `hiddenGradeSets` (`routes/climb.ts:91`, move the hidden check into a small helper both routes share rather than copying), `NOT_VOID`.

- [ ] **Step 1: Write failing tests** in `climb-rating.test.ts` (fixture style of `climb-route.test.ts`, which already has `player()`, `get`, a seeded climb `c1`):
  - `PUT` with a live send: 200, row stored; second `PUT` with other values overwrites (one row, `created_at` kept, `updated_at` moved); `{stars:null, gradeVote:null}` deletes the row.
  - Refusals: signed out 401; no send 403 `no_send`; a send that has an `ascent_voids` row 403; unknown climb 404; `stars: 6`, `stars: 0`, `gradeVote: 2`, a string 400; suspended player refused as other routes do; `gradeVote` on a hidden-grade set 409 `grade_hidden` while `stars` alone is 200; the 61st distinct-climb write in an hour 429 `rate_limited`, re-saving the same climb at the limit still 200.
  - Reveal: the climb page for a signed-out viewer has `rating: null` (assert on the raw JSON text: no `softer`, no `average`); for a signed-in sender who has not voted, `rating.stars` and `rating.grade` are null even with 5 other voters; after their vote with 2 others in all (3 votes) numbers show and match; with 1 other (2 votes) `votes: 2` and the counts and average are null; a viewer who rated stars but skipped the grade sees stars and not the spread; clearing the grade vote nulls `grade` again.
  - Crowd filters: a voter whose send is voided, a deleted player and a character are not counted; the voter logging again counts again; the viewer whose own send was voided gets `canRate: false`, `mine: null`.
  - Hidden grade: `canVoteGrade: false`, `grade: null` even for a voter.
  - Shared schema cases in `api.test.ts` for `RatingBodySchema` and `ClimbRatingSchema`.
  - Scout: an existing scout test still passes unchanged; plus a new case: a scout vote with `gradeOffset: 1` and no open vote leaves `grade_vote = 1`; with an existing open vote of -1 it stays -1; `gradeOffset: null` writes nothing.
  - Purge deletes the player's rows (`purge.test.ts`); export JSON has `ratings` for the player and none of anyone else's.
- [ ] **Step 2: Run to confirm RED** (`npx vitest run --root apps/worker --maxWorkers=2 test/climb-rating.test.ts`).
- [ ] **Step 3: Implement** migration, shared schemas, `ratings.ts`, the route and its mount (`index.ts:138-141`), the `rating` field in `routes/climb.ts` (build it only when `viewer` is set, inside the existing `Promise.all` that already runs for signed-in viewers at `:101-107`; signed out sets `rating: null`), the scout mirror (an `INSERT INTO climb_ratings ... ON CONFLICT DO UPDATE SET grade_vote = COALESCE(grade_vote, excluded.grade_vote)` appended last to the batch so `results[0]` still decides `window_full`), `OWN_TABLES`, export.
- [ ] **Step 4: Run** worker and shared suites, typecheck (`npx tsc -b` or the repo's script), and `void-audit.test.ts` (it lists readers of `ascents`; the new `EXISTS` read must pass it or be added with a reason).
- [ ] **Step 5: Commit** `feat(ratings): stars and an open grade vote on a climb (K7)`.

---

### Task 2: The climb page panel (web)

**Files:**
- Create: `apps/web/src/climb/RatingPanel.tsx`, `apps/web/src/climb/useRating.ts` (the `PUT` and the cache update), `apps/web/src/climb/rating.ts` (pure helpers: `spreadLine`, `starsLine`)
- Modify: `apps/web/src/climb/ClimbScreen.tsx` (`Body` :256-286, add `<RatingPanel p={p} />` between `Actions` at :280 and `Details` at :281; `Details` :192-231 is untouched, the existing "Crowd grade" line at :201 stays as the scout word)
- Test: `apps/web/src/climb/RatingPanel.test.tsx`, `rating.test.ts`, extend `ClimbScreen.test.tsx`

**Interfaces:**
- Produces: `RatingPanel({ p }: { p: ClimbPage })` renders nothing when `p.rating === null` (signed out) or `p.rating.canRate` is false (no live send). Otherwise a section `data-climb-rating` with:
  - "Rate this climb": five star buttons, each `min-h-11 w-11`, `aria-pressed`, `aria-label="3 stars"`, tap the selected star again to clear stars. Under it, once rated and `votes >= 3`: "Average 4.2 from 7 climbers"; when `votes < 3`: "2 of 3 votes in".
  - "How did the grade feel?" (only when `canVoteGrade`): three equal pills Softer / As set / Harder, `min-h-11`, `aria-pressed`, tap the selected one again to clear. After a vote, "Climbers' votes" and three rows (label, count, a bar scaled to the largest count) or "2 of 3 votes in".
  - Saved state reads from the answer of the `PUT`; no spinner on tap: the chosen option shows pressed at once and rolls back with "Couldn't save. Check your connection and try again." if the request fails (a `role="alert"` line).
  - No game words anywhere; the set grade is named in the question's aside ("Set V4") so the options have a reference.
- Produces: `useRating(climbId)` returns `{ save(body), error }`; on success it writes the answer into the `climbPageKey(id)` query data (`useClimbPage.ts:7`) with `setQueryData`, so the panel and the page update without a refetch; on failure it leaves the cache alone.
- Consumes: Task 1's `ClimbRating`, `climbPageKey`.

- [ ] **Step 1: Write failing tests**: no section when `rating` is null or `canRate` false; stars row has five 44 px targets and `aria-pressed` on the saved value; the spread and the average are absent before a vote and present after (3 or more votes), "2 of 3 votes in" below 3; grade options absent when `canVoteGrade` is false; `spreadLine`/`starsLine` for singular and plural ("1 climber"); the page markup has no `XP`, `territory`, `scout`, `holder`, `tier` text; the existing `ClimbScreen` cases stay green; the page for a signed-out viewer is unchanged.
- [ ] **Step 2: Run to confirm RED** (`npx vitest run --root apps/web`, the file).
- [ ] **Step 3: Implement** the panel and hook; bars are plain `div`s with a width style, ink `fg-muted`, no new tokens.
- [ ] **Step 4: Run** web suite and typecheck. Open `/climb/:id` in the browser pane at 390 px and desktop: sign in as the test player with a send, rate, vote, see the spread (seed 3 voters), clear, reload; screenshot each state; check the console is clean.
- [ ] **Step 5: Commit** `feat(climb): stars and a grade vote on the climb page (K7)`.

---

### Task 3: The rate step after logging (web, offline-safe)

**Files:**
- Create: `apps/web/src/log/rateQueue.ts` (copy of `noteQueue.ts`'s shape: store `ratings` keyed `[userId, climbId]`, value `{ userId, climbId, stars, gradeVote, at }`; `put`, `flush`, `pending`, `discardOthers`; 14-day age drop), `apps/web/src/log/RateStep.tsx`
- Modify: `apps/web/src/log/TickMoment.tsx` (:300-303, after `NoteStep`), `apps/web/src/log/TagOnly.tsx` (:21-22), `apps/web/src/log/useLogQueue.tsx` (flush beside `noteQueue.flush` at :141, :197 and `discardOthers` at :105, :229 follows tags)
- Test: `log/rateQueue.test.ts`, `log/RateStep.test.tsx`, extend `TagOnly.test.tsx`

**Interfaces:**
- Produces: `RateStep({ run, userId })` shows for the first logged climb of the run that the server kept (or the first one while the log is queued offline, using `noteTarget`-style logic; export a shared `rateTarget(run)` returning `{ climbId, grade, kind } | null` from `RateStep.tsx`, built on `run.scoutables`, `scoutables[i].climbId`). Collapsed by default: a "Rate this climb" button (`min-h-11`); open: the same star row and (when grade not hidden, from the run's climb data, falling back to shown) the three pills, Save and Cancel. One answer per run, game-free, never blocks Continue. Saving writes `rateQueue.put` then `flush`, exactly like `saveNote` at `NoteStep.tsx:23-31`; no crowd numbers are shown here (the climb page is where they appear).
- `rateQueue.flush` PUTs `/api/climbs/:climbId/rating`. Final answers that clear the row: 2xx, 400, 404 `climb_not_found`, 409 `grade_hidden` (retry with `gradeVote: null` first, then clear), 429 (kept, retried on the next flush). 403 `no_send` keeps the row while the send is still in `logQueue.pending()` (match on `climbId`, `isQueued` option as in `noteQueue.ts:96`), otherwise drops it. Network error and 5xx keep it.
- When the climb is the scout target the step is hidden if the scout step has just asked the grade: `RateStep` asks stars only in that case, since the server copies the scout's grade answer into the open vote (Task 1). Pass `scoutTargetId` from `TickMoment`/`TagOnly` (the same `scoutTarget(accepted, scoutables)` the tag step computes, `log/scout.ts:41`).

- [ ] **Step 1: Write failing tests**: queue holds until the send syncs (403 `no_send` while queued keeps, while not queued drops), clears on 200, keeps on network error and 429, drops after 14 days, `discardOthers` removes another player's rows, a newer `put` survives an in-flight flush of the older one; `RateStep` markup collapsed by default with a 44 px button, shows stars and pills when opened, stars only for a scout target, nothing for a failed log; `TagOnly` and `TickMoment` render it after the note step; no game words.
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** queue, step, wiring, and the `useLogQueue` flush lines.
- [ ] **Step 4: Run** web suite and typecheck. In the browser pane (390 px): log a send, open "Rate this climb", save, then open the climb page and see the same rating and, after a third voter, the spread. Offline case: with the network off, log, rate, go back online, see it land.
- [ ] **Step 5: Commit** `feat(log): rate a climb after logging it (K7)`.

---

### Task 4: End-to-end, regression sweep, status

**Files:**
- Create: `apps/web/e2e/rating.spec.ts` (mobile project, 390 px; fixtures as `log.spec.ts` / the K3 climb-page spec use)
- Modify: `docs/STATUS.md` (new K7 row under K6, same format as :52-54), `apps/web/e2e/*` only where an assertion counted climb-page sections

**Interfaces:**
- Consumes: Tasks 1 to 3.

- [ ] **Step 1: Write the e2e spec**: signed-in sender opens the climb page; no spread and no average before voting; taps 4 stars and Harder; sees "Climbers' votes" with seeded voters (3 or more) or "2 of 3 votes in" (fewer); changes to As set, count moves; taps the selected option again, spread hides; signed-out page shows neither panel; a climb with a hidden grade shows stars and no grade pills; the post-log rate step appears after a log and the saved stars show on the climb page; every control box is at least 44 px; no horizontal overflow at 390 px; console clean.
- [ ] **Step 2: Run to confirm RED**, then green after any fixture glue.
- [ ] **Step 3: Full sweep**: worker suite, shared suite, web suite, typecheck, e2e `rating.spec.ts`, `check-in.spec.ts`, `log.spec.ts`, `log-anywhere.spec.ts`, `sessions.spec.ts` and the K3 climb-page spec. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 4: Verification rule**: screenshots at 390 px and desktop of the panel in four states (nothing yet, voted with a spread, "2 of 3 votes in", hidden grade) and of the post-log step; the Android emulator check is the other agent's.
- [ ] **Step 5: STATUS row**: "K7 stars and an open grade vote: `PUT /api/climbs/:id/rating`, stars 1 to 5 and Softer / As set / Harder on the climb page and as an optional step after logging; the crowd's average and spread show after you vote and once 3 climbers have; the scout step is unchanged and game-only (`docs/superpowers/plans/2026-12-10-k7-stars-grade-vote.md`)", branch `claude/kaya-climber-map-532c02`, "Committed; browser-checked at 390 px. Not pushed". Leave the setter side alone: its "Comments & ratings" row (`apps/worker/src/setter/feedback.ts`) can read `climb_ratings` in a later task, which is a setter-tool change and not part of K7.
- [ ] **Step 6: Commit** `test(ratings): stars and grade vote end to end, status (K7)`.

## Out of scope

Average stars on wall-sheet rows or the gym payload (needs a viewer gate; later), a stars filter or sort (K4 follow-up), star-based reels or lists, rating from the session page, comments with a rating (K8), setter-tool display of ratings, a "?" grade, editing the scout step, any change to scout XP or the lock, notifications about votes.
