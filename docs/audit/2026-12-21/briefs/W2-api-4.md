# Fix brief W2-api-4

10 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## be-data-1 (medium, effort S)
**No index on xp_ledger.ref_id: per-send lookups scan the whole ledger**

- File: `apps/worker/src/routes/sessions.ts:48`
- What goes wrong: xp_ledger is indexed only on (user_id) and (gym_id, created_at). GET /api/me/sessions runs a subquery `WHERE x.kind IN (...) AND x.ref_id = a.id` once per ascent in the 84-day window, so a climber with 300 sends causes 300 full scans of the ledger each time You opens. Same unindexed lookup in routes/log.ts:130 (capture XP insert), :215 (dedupe replay), :253 (prior sends) and routes/scout.ts:101. Cost grows as sends x ledger size; it will be the first query to hit D1's time limit as the pilot grows.
- Suggested fix: New migration: CREATE INDEX xp_ledger_ref_idx ON xp_ledger (ref_id, kind); add it to schema.ts.
- Second reader's note: Only xp_ledger_user_idx (0000_init.sql:229) and xp_ledger_gym_time_idx (0010_league.sql:18) exist; no migration indexes ref_id. sessions.ts:47 runs the correlated sum by ref_id once per ascent in the 84-day window, and the same lookup is at log.ts:215 and :253 and inside SEND_XP_SQL/CAPTURE_XP_SQL (log.ts:118-130). Send and capture ledger ids are random UUIDs, so the primary key cannot serve it. The real cost needs EXPLAIN QUERY PLAN on D1 (SQLite may build a transient index), but either way the whole ledger is read at least once per request. Fine at pilot size, grows with total ledger.

## api-contract-7 (low, effort M)
**A try can count twice when its answer is lost**

- File: `apps/worker/src/routes/projects.ts:13`
- What goes wrong: + Try on weak signal: the server counts it, the answer is lost, tryQueue (apps/web/src/log/tryQueue.ts:66-69) keeps the row and re-posts it. POST /api/climbs/:id/tries takes {delta, at} with no client id, so the climb shows 2 tries and 'sent on try N' is off by one. The queue's own header admits this.
- Suggested fix: Send the row's id and dedupe on (user_id, client_id) as /api/log does.
- Second reader's note: TriesBodySchema is {delta, at} (packages/shared/src/api.ts:865) and the handler does tries = tries + 1 with no id to dedupe on (apps/worker/src/routes/projects.ts:34-42); 'at' only picks the day. tryQueue keeps the row when fetch throws (apps/web/src/log/tryQueue.ts:68-70) and posts it again next flush, so a counted try whose answer was lost counts twice.

## sec-routes-14 (low, effort M)
**The owner's report review page reads every open report with no limit**

- File: `apps/worker/src/routes/reports.ts:259`
- What goes wrong: 50 sock-puppet accounts file 20 reports a day each. GET /api/admin/reports reads all open reports with no LIMIT and then runs one or two queries per item (realLabel, reports.ts:298-309). Within days the page does thousands of queries per load and can fail, hiding the queue from the owner.
- Suggested fix: Return the newest 100 items with a 'more' count, and batch the label reads by target type.
- Second reader's note: Real: adminReportRoutes.get (reports.ts:259-306) reads all open reports with no LIMIT and calls realLabel once per item inside Promise.all. It is owner-only (requireOwner) and items are grouped per target, so the query count grows with distinct reported targets, not raw reports; it needs a deliberate flood (20 a day per account) to matter. Low is right.

## sec-spray-feed-2 (low, effort S)
**After a review, the same reporters can never hide an item again, even when its content changed**

- File: `apps/worker/src/routes/reports.ts:144`
- What goes wrong: Three climbers report a public list (or spray list, player name, crew name). Owner picks Remove: it is renamed and made private (line 341). The author renames it back and makes it public. The three report again: each gets ok, nothing is stored (only climbs refresh a report), the count of reports newer than reviewed_at (line 177) stays 0, and the item stays up until three new people report it. Same for a spray comment edited after a 'keep' review.
- Suggested fix: On a repeat report whose stored report is older than the item's reviewed_at, update that report's created_at/reason/note (as the climb branch already does) within the daily limit, then run the hold count.
- Second reader's note: The mechanics are as described: reports.ts:137 and 144 answer a repeat with ok and store nothing (only the climb branch refreshes), and line 177 counts only reports newer than reviewed_at. No rename, re-publish or comment-edit path clears old reports (only purge.ts and beta.ts delete from reports). But this is a written rule, not an accident: reports.ts header line 4 and db/schema.ts:1121 say only reporters first seen after a review count again. Also the original reporters no longer see the item (own-report filters in openList, climbComments.ts:25, photoSql.ts:33), so they would not normally re-report. Real gap is only that changed content needs three fresh reporters. Lower severity; closer to an owner choice than a defect.

## sec-routes-10 (low, effort S)
**The session comment hourly limit resets when a comment is deleted**

- File: `apps/worker/src/routes/sessionDetail.ts:250`
- What goes wrong: A climber posts a comment on someone's session, deletes it, and repeats. The limit (sessionDetail.ts:226) counts the author's rows in the last hour, but the delete at line 250 removes the row, so the count never reaches 30. Each post is a new inbox item for the session's owner. Climb comments keep a wiped row for exactly this reason (climbComments.ts:116-118).
- Suggested fix: Soft-delete session comments with the body wiped (and filter deleted rows from reads), or count posts from a small attempts table.
- Second reader's note: Mechanism is real: the limit counts live rows by author in the last hour (sessionDetail.ts:226) and the delete is a hard DELETE (:250), so post-delete-repeat never reaches 30. The stated harm is overstated, though: inbox items are derived from session_comments (inbox/items.ts:112), so a deleted comment's inbox item disappears with it, and the POST route sends no push. What remains is unlimited write churn and at most 30 live comments an hour. Bottom of low.

## sec-spray-feed-8 (low, effort M)
**Session page loads every comment with no page size**

- File: `apps/worker/src/routes/sessionDetail.ts:87`
- What goes wrong: Each account may post 30 comments an hour on one session. After a day the session page and feed/reactions.ts commentCounts (lines 46-70) read hundreds of rows plus names on every open; climb and spray comments are paged, this list is not.
- Suggested fix: Keyset paging as in climbComments.ts, or a hard cap of comments per session in the insert.
- Second reader's note: sessionDetail.ts:87-98 selects all comments of a session with no LIMIT, then reads names for every author. One correction: COMMENTS_PER_HOUR = 30 counts an author's comments across all sessions (insert at line ~226), not per session, so growth on one session is 30 per author per hour. Session pages sit behind the paused feed. Low.

## sec-spray-feed-14 (low, effort S)
**Deleting a session comment leaves its reports and hold behind**

- File: `apps/worker/src/routes/sessionDetail.ts:250`
- What goes wrong: A reported session comment is deleted by its author or the session owner. The row is hard-deleted but its reports and any open hold stay, so the owner's review page lists an item with an empty label until it is resolved by hand. The clip delete (routes/beta.ts:163) cleans these up; this one does not.
- Suggested fix: Delete reports and moderation_holds for target_type 'comment' and that id in the same batch as the comment.
- Second reader's note: sessionDetail.ts:241-251 hard-deletes the comment and nothing else. The owner's list (reports.ts:263-275) still returns its reports and any open hold; realLabel returns '' for the missing row (line 217, 256) and no code drops empty labels. One detail: screens/AdminReports.tsx:83 shows '(gone)' rather than a blank title. The clip delete (beta.ts:163-178) does clean up. Owner-only clutter; low.

## be-data-13 (low, effort M)
**GET /api/me/weeks reads every send the player has ever logged**

- File: `apps/worker/src/routes/weeks.ts:17`
- What goes wrong: weeksFor has no lower bound on effective_at (and calls spraySendsOf with since: 0), joins three tables, and the goal PUT runs it twice. A long-time climber's You tab and goal save get slower with every send, without limit.
- Suggested fix: Bound the read to the weeks shown and keep best-streak stored, or select only (effective_at, gym) without the joins for the older rows.
- Second reader's note: weeks.ts:17-24 has no lower bound on effective_at and joins climbs, walls and gyms; :37 calls spraySendsOf with since: 0; the PUT calls weeksFor before and after the write (:61 and :78). The read uses ascents_user_idx, so it grows only with that one player's own history, not the table. Slow only for a very long-time climber.

## be-perf-9 (low, effort M)
**/api/me/weeks reads the player's whole history on every map open**

- File: `apps/worker/src/routes/weeks.ts:14`
- What goes wrong: The Today capsule on the map (apps/web/src/map/TodayCapsule.tsx:14) calls it for every signed-in open. It reads every ascent the player ever logged (4-table join), every goal row and every spray send (since: 0), then sorts and groups in the Worker to return 12 weeks and two streak numbers. A regular with 3,000 sends reads about 12,000 rows per open, and it grows with every session.
- Suggested fix: Bound the read to what the streak needs (walk back week by week until the streak breaks) or keep a small per-player per-week rollup written by /api/log, with bestStreak stored.
- Second reader's note: routes/weeks.ts:17-25 reads every non-void ascent of the player with a 4-table join and no lower time bound, all goal rows (26-29) and all spray sends with since: 0 (37). TodayCapsule is mounted on the shipped map (screens/Map.tsx:998) and useWeeks has a 30 s staleTime. The ascent read is index-led by user_id, so cost is proportional to that one player's sends: tens to hundreds of rows for a pilot climber. The 3,000-send example is a future case, so low now, growing with use.

## be-perf-19 (low, effort S)
**lockDueScouts re-reads every unlocked scouted climb, in every gym and past set, every 10 minutes**

- File: `apps/worker/src/scout.ts:51`
- What goes wrong: The cron query joins climbs to climb_scouts WHERE scout_locked_at IS NULL with no bound on set age. A climb with one or two scouts on an ended set never locks (3 are needed), so it is re-read on all 144 ticks a day forever and the list only grows.
- Suggested fix: Add HAVING count(*) >= 3 in SQL, or bound it to sets that are live or ended in the last few days.
- Second reader's note: scout.ts:51-58 selects every climb with scout_locked_at IS NULL that has any scout row, across all gyms and all sets, with no HAVING and no bound on set age; shouldLock needs 3 scouts, so a climb with 1-2 scouts on an ended set is re-read on every 10-minute tick forever. The list only grows.

