# K8 Comments on climbs: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any signed-in climber can leave a comment on a climb without logging a send, see other climbers' comments on the climb page, delete their own, and report a comment or block its author. One shared check (word filter, suspension, length) now guards every comment, and that closes today's gap: session comments are inserted with no word filter at all.

**Architecture:** One new table `climb_comments (id, climb_id, author_id, parent_id, body, created_at, deleted_at)`. `parent_id` is nullable and unused for now so replies can be added for K9 without another migration (decision below). A new shared module `apps/worker/src/comments.ts` holds `guardCommentPost`, the one entry point both kinds of comment call before they write: suspension, then the word filter (`isClean(body, 'comment')`). `routes/climbComments.ts` adds `GET /api/climbs/:id/comments` (newest first, keyset paging, viewer-filtered in SQL), `POST /api/climbs/:id/comments` and `DELETE /api/climb-comments/:id` (soft delete). Reports use a new target type `climb_comment` in the existing `reports` / `moderation_holds` flow. The climb page (`GET /api/climbs/:id`, `routes/climb.ts`) and the gym payload are not changed: the web fetches comments with its own query.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Query, Vitest (web tests use `renderToStaticMarkup` and `vi.mock`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.6 (:128, "you can only comment while logging a send"), §3.9 (:242, word filter gap on `routes/sessionDetail.ts`), §9 (:607, "Comments only through a send": do the opposite), §11 K8 (:656). Builds on K3 (climb page), K6 (comments don't depend on sends, so `NOT_VOID` is not used) and K7 (the climb page now carries `RatingPanel`; comments sit after it). K9 (:657) adds comment and reply pushes and reads the table this plan makes.

## Decisions (each can be vetoed; the code has one place to change)

| Question | Decision | Why |
|---|---|---|
| Who may read and post | Any signed-in player with a finished profile (`requirePlayer`, 403 `profile_incomplete` otherwise), no send needed. Signed-out viewers get no Comments section (the climb page already hides Report for them: `ReportGate`, `ClimbScreen.tsx:~232`). 18+ app, so no extra gate (memory: vekt-audience-18plus). | The K8 row: "post without a send". `feedPeople` names need a viewer. |
| Suspended players | `refuseIfSuspended` on both kinds of comment (403 `suspended`). Today session comments don't call it. | A suspension for a comment that was reported would otherwise leave the player free to repeat it on a session. It is one added line in the shared entry point. |
| Where comments post | Live climbs only. A retired climb (`s.status = 'archived' OR c.removed_at IS NOT NULL`, the same test as `live` at `routes/climb.ts:~66`) can still be read and your own comment deleted, but a new post is 409 `climb_retired`. | Nobody reads a thread on a climb that left the wall. The page already says "This climb is no longer on the wall" for these. |
| Replies | Table has `parent_id` (nullable, indexed). Built now: top-level comments only. The route refuses a body with `parentId` (zod strips unknown keys; no reply field in `CommentBodySchema`), and the GET lists `parent_id IS NULL` rows only. One-level replies are not cheap: they need a reply composer per row, nested rendering, per-thread counts and paging, a reply-to-a-deleted-parent rule, and the report/block flow on a second row type. K9 needs the reply event, which needs only the column. | Say which: top level built, replies reserved by column. |
| Delete | Soft delete by the author: `UPDATE climb_comments SET deleted_at = ?, body = '' WHERE id = ? AND author_id = ? AND deleted_at IS NULL`. The body is wiped so nothing remains to export or leak, the row stays (rate-limit count, future reply tombstone). Lists and counts skip `deleted_at IS NOT NULL`; no "deleted" placeholder is shown while there are no replies. The climb's own staff cannot delete; only the author (unlike sessions, where the session owner can). The owner's admin "remove" does the same update. | The brief: soft delete. Staff-delete is a moderation feature for later; reports cover it. |
| Edit | Not in K8 (Kaya didn't allow it in 2023 either, spec :386). Delete and repost. | Smallest honest model. |
| Length and text | `CommentBodySchema` as it is: trimmed, 1 to 500 (`feed.ts:212-214`), reused unchanged for both kinds. Line breaks kept (`whitespace-pre-line`, as `sessions/Comments.tsx`). No links or markup rendered: plain text only (React escapes). | One schema, one limit. |
| Word filter | `isClean(body, 'comment')` (`moderation.ts:~125`): the NEVER list only (slurs, hate, sexual-violence roots, 12 roots at :18-20). Ordinary swearing stays allowed, per the moderation file's own rule ("comments check NEVER only"). Not `mixesScripts` (mixed alphabets are normal in a comment). Refusal: 400 `{ error: 'comment_not_allowed' }`, no field, no echo of the word. Web line: "That comment can't be posted. Change the wording and try again." The text stays in the box. A refused comment is not stored and does not count toward the hourly limit. | Matches the spec's "a filtered word is refused" and the existing mode. Echoing the word would teach the filter. |
| Rate guard | 20 climb comments per rolling hour per author, counted over all rows including deleted ones, in the same INSERT statement (like `sessionDetail.ts:~213-221`, 30 per hour for sessions). 429 `rate_limited`, web: "Too many comments. Try again in a bit." Session comments stay at 30 (own counter, unchanged). | Deleting must not reset the limit. |
| Sort and paging | Newest first. A thread on a climb is read for current beta and condition; the newest is the most useful. Keyset: `ORDER BY created_at DESC, id DESC`, 20 per page, cursor `"<created_at>:<id>"`, response `{ items, total, nextCursor }`. "Load more" button, no infinite scroll. | Stable under inserts, no offset drift. |
| Who is hidden from whom | Blocked both ways in SQL, not after paging, so pages stay full: `author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1)` (the same set as `blockedWith`, `blocks.ts`). Deleted players and characters hidden (`players.deleted_at IS NULL AND is_character = 0`). A comment the viewer reported is hidden for them (as `sessionDetail.ts:~91`). A held comment (3 reporters, `HIDE_AT`) is hidden from everyone but its author while the hold is open. | Same rules as `commentsOn` in `routes/sessionDetail.ts:~79-101`, moved into SQL. |
| Names | Author shown through `feedPeople` (`feed/person.ts:27`): the display name, or "A climber" when the author hid their name or is held; same masking as session comments. No avatars beyond the existing `Avatar` initial. | "Same rules session comments use." |
| Reports | New target type `climb_comment`, separate from `comment` (session) so each table's id stays unambiguous. Touchpoints: `REPORT_TARGETS` and the `ReportSchema` person-reason branch (`packages/shared/src/api.ts:813-822`), `ownerOf` (`routes/reports.ts:~27-35`), `realLabel` (:~156-162), admin remove (:~262-267, the soft-delete update), `purge.ts`. `refreshNames` already skips the types with no name (:~48): add the new type to that early return. A report on your own comment is 400 `self`, as today. | The existing flow, not a new one. |
| Offline | Online-only. The section needs the server for the list and the post; offline the climb page already shows "Details show when you're online" and no section. A failed post keeps the text and says "Couldn't post. Check your connection and try again." Not queued: a comment typed in a basement shouldn't post an hour later. | Unlike logging, there is no offline-first need. |
| Where on the page | After `Details`, before the "Report this climb" link (`ClimbScreen.tsx:282-284`: `Actions`, `RatingPanel`, `Details`, then `ReportGate`). Rating is an action on your own send; details are facts; comments are a list that grows, so it goes last and the climb report link stays at the very bottom. | The rating panel keeps its place near the top. |
| Counts | The section heading reads "N comments" from the list's `total`. The climb page header (`Head`) and `ClimbPage` payload carry no count (no extra query on the climb's hot path, no layout shift in the header). The gym payload is unchanged (shared and cached; adding a per-climb count needs a viewer filter it can't have). | Say so: no change to `GET /api/gyms/...`. |
| Game wording | None: no XP, territory, scout, tier or holder anywhere in the section or the payload. | Core screens are game-free. |

## Global Constraints

- Done when: a comment shows on the climb page; a filtered word is refused on both kinds of comment (spec K8).
- Migration `0061` is additive (`CREATE TABLE`, `CREATE INDEX`), no data rewrite, no trigger. (Highest existing is `0060_climb_ratings.sql`; confirm `0061` is still free and follow how `0059`/`0060` handled the `meta` journal.)
- Caching: every new response is `Cache-Control: private, no-store` (GET adds `Vary: Cookie`, as the climb page does at `routes/climb.ts:57-58`). No comment text in `GET /api/climbs/:id` or any cached gym response.
- Auth on writes: `requirePlayer`, then `guardCommentPost` (suspension, then the filter). The author id always comes from the session, never the body. Unknown climb 404 `climb_not_found`; deleting a comment that isn't yours or is already gone is 404 (to anyone else it does not exist, as `commentRoutes.delete` at `sessionDetail.ts:~234-243`).
- Purge: `purge.ts` deletes the player's `climb_comments` (`author_id`), plus `reports` and `moderation_holds` rows whose target is one of those comments, in the batch before `players` goes, as the session-comment lines do (`purge.ts:~108-111`). Export: the player's own climb comments (id, climbId, body, createdAt, deletedAt) go in the JSON export (`routes/export.ts:~48` is the model); nothing about others.
- Don't touch `apps/web/src/setter/`, shared tokens, the tab bar, or shared components (`apps/web/src/design/`). New web files live in `apps/web/src/climb/`. `apps/web/src/safety/*` (`Sheet`, `BlockStep`, `ReportSheet`, `SHEET_ROW`) is imported, not edited, except the `ReportSheet` target type already accepts any `ReportTarget`, so only its reasons helper treats `climb_comment` as a person-reason target (no edit expected: `reasonsFor` falls through to `PERSON_REASONS`; verify).
- Phone-first: every control at least 44x44 px (the "..." menu is `size-11` like `sessions/Comments.tsx`; Post, Load more and the sheet rows are `min-h-11`); no overflow at 390 px.
- Plain wording, no "AI one-liners", no "due" wording: "Comments", "N comments", "Add a comment", "Post", "Load more", "Delete", "Report comment", "Block", "Report climber".
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.

## Review Focus

- The gap, on both kinds: a `NEVER` word is 400 `comment_not_allowed` for a session comment and a climb comment, nothing is stored, the hourly counters don't move, and the response body contains no part of the comment. An ordinary swear word still posts (that is the existing rule, assert it so nobody tightens it by accident).
- Blocking both ways on the list and the total; a viewer's own held comment still shows to them and not to others; a reported-by-me comment is gone for me only.
- Soft delete: wiped body in the table, absent from list, total and export body, still counted by the rate guard; the deleted author's later purge still removes the row.
- Retired climb: read yes, post 409, own delete yes.
- Paging: a cursor never repeats or skips a row when a new comment lands between pages; the last page has `nextCursor: null`.
- `GET /api/climbs/:id` and the gym payload are byte-for-byte unchanged by this feature (no `comments` key).
- Signed-out and offline: no section, no console errors.

---

### Task 1: Table, shared schemas, shared guard, routes (worker)

**Files:**
- Create: `apps/worker/migrations/0061_climb_comments.sql`, `apps/worker/src/comments.ts`, `apps/worker/src/routes/climbComments.ts`
- Modify: `packages/shared/src/feed.ts` (after :224), `packages/shared/src/api.ts` (:813-822 report targets), `packages/shared/src/index.ts` only if exports are listed by name (check), `apps/worker/src/routes/sessionDetail.ts` (the POST at :~200-231: call the guard; export `COMMENTS_PER_HOUR` is already at :32), `apps/worker/src/routes/reports.ts` (`ownerOf`, `refreshNames`, `realLabel`, resolve), `apps/worker/src/index.ts` (mount next to the other `/api/climbs` routes, :138-141, and `/api/climb-comments`), `apps/worker/src/purge.ts`, `apps/worker/src/routes/export.ts`, `apps/worker/src/db/schema.ts` (mirror `climbComments` beside `sessionComments` at :639-655)
- Test: new `apps/worker/test/climb-comments.test.ts`; extend `session-detail-route.test.ts`, `moderation.test.ts`, `purge.test.ts`, `export-route.test.ts`, the reports test file, `packages/shared/src/api.test.ts` / `feed.test.ts`

**Interfaces:**
- Produces, migration:
  ```sql
  CREATE TABLE `climb_comments` (
  	`id` text PRIMARY KEY NOT NULL,
  	`climb_id` text NOT NULL,
  	`author_id` text NOT NULL,
  	`parent_id` text,
  	`body` text NOT NULL,
  	`created_at` integer NOT NULL,
  	`deleted_at` integer
  );--> statement-breakpoint
  CREATE INDEX `climb_comments_climb_idx` ON `climb_comments` (`climb_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `climb_comments_author_idx` ON `climb_comments` (`author_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `climb_comments_parent_idx` ON `climb_comments` (`parent_id`);
  ```
- Produces, shared: `ClimbCommentSchema` (same shape as `SessionCommentSchema`: `{ id, author: FeedPersonSchema, body, at, own }`; alias the type `ClimbComment`); `ClimbCommentsPageSchema = z.object({ items: z.array(ClimbCommentSchema), total: z.number().int().min(0), nextCursor: z.string().nullable() })`; `CLIMB_COMMENTS_PAGE = 20`; `'climb_comment'` added to `REPORT_TARGETS` and to the person-reason branch of `ReportSchema`. `CommentBodySchema` and `COMMENT_MAX` are reused as they are.
- Produces, worker: `guardCommentPost(c, playerId, body): Promise<Response | null>` in `comments.ts`. It calls `refuseIfSuspended(c, playerId)` (throws the 403 as it does today), then returns `c.json({ error: 'comment_not_allowed' }, 400)` when `!isClean(body, 'comment')`, else `null`. Both POST handlers call it after the zod parse and before any insert, so the order is: auth, body shape, suspension, filter, existence and rules, rate-limited insert.
- Produces, routes:
  - `GET /api/climbs/:id/comments?cursor=` : `requirePlayer`; 404 `climb_not_found` when the climb is gone; one SELECT for the page (limit 21 to know if there is more) and one `count(*)` with the same WHERE for `total`:
    ```sql
    FROM climb_comments k JOIN players p ON p.id = k.author_id
    WHERE k.climb_id = ?1 AND k.parent_id IS NULL AND k.deleted_at IS NULL
      AND p.deleted_at IS NULL AND p.is_character = 0
      AND k.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2)
      AND (k.author_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'climb_comment' AND h.target_id = k.id AND h.resolved_at IS NULL))
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'climb_comment' AND r.target_id = k.id)
    ```
    Page adds `AND (k.created_at < ?3 OR (k.created_at = ?3 AND k.id < ?4))` from the cursor and `ORDER BY k.created_at DESC, k.id DESC LIMIT 21`. A malformed cursor is 400 `invalid`. Authors go through `feedPeople` with a `Relations` built the way `routes/sessionDetail.ts` builds `ctx` (reuse its helper, don't re-derive), so names mask exactly as session comments do; `own = author_id === viewer`.
  - `POST /api/climbs/:id/comments` body `{ body }` : 201 with the `ClimbComment`. Insert is one statement:
    ```sql
    INSERT INTO climb_comments (id, climb_id, author_id, parent_id, body, created_at)
    SELECT ?1, ?2, ?3, NULL, ?4, ?5
    WHERE (SELECT count(*) FROM climb_comments WHERE author_id = ?3 AND created_at > ?6) < ?7
    ```
    `changes === 0` is 429 `rate_limited`. `CLIMB_COMMENTS_PER_HOUR = 20`.
  - `DELETE /api/climb-comments/:id` : 204 on success; 404 if missing, not yours or already deleted. Runs the soft-delete statement above.
- Consumes: `requirePlayer`, `refuseIfSuspended` (`auth.ts:308`), `isClean` (`moderation.ts`), `feedPeople` (`feed/person.ts:27`), `blockedWith` (`blocks.ts`), `notFound` and the `ctx` builder in `routes/sessionDetail.ts`.

- [ ] **Step 1: Failing tests (RED).** `climb-comments.test.ts`: post without any send returns 201 and the comment is in the first GET; a `NEVER` word is 400 `comment_not_allowed`, no row, and the response JSON does not contain the word; an ordinary swear word posts; 501 characters, empty and whitespace-only are 400 `invalid`; suspended player 403 `suspended`; profile-incomplete 403; signed-out 401; unknown climb 404; retired climb post 409 `climb_retired`, retired climb GET 200; the 21st post in an hour is 429 and a deleted comment still counts; two parallel posts at 19 end at 20 rows; GET order newest first, 25 comments give 20 + a cursor then 5 + `nextCursor: null`, total 25; a comment inserted between pages does not repeat or skip; blocking in either direction hides the author's comments and lowers `total`; a hidden-name author reads "A climber"; deleted player hidden; my own held comment visible to me, absent for a third player; a comment I reported is gone for me and present for others; `own` true only on mine; DELETE own gives 204, row has `deleted_at` and `body = ''`, absent from GET and total; DELETE someone else's or twice is 404; raw response headers `private, no-store` (+ `Vary: Cookie` on GET); a body carrying `parentId` creates a top-level comment (field ignored). `session-detail-route.test.ts`: the same filter test on the session POST (400 `comment_not_allowed`, no `session_comments` row, hourly count unchanged), the same suspended test, and an existing allowed comment still 201. `reports` test: `climb_comment` target by three reporters opens a hold and the comment leaves other viewers' lists; self-report 400; admin `remove` soft-deletes it; admin label returns the body. `purge.test.ts` and `export-route.test.ts`: purge removes the author's rows and their reports/holds; export lists own climb comments only. Shared tests: `ClimbCommentsPageSchema` accepts a page, `ReportSchema` accepts `climb_comment` with a person reason and refuses a climb reason.
- [ ] **Step 2: Run them, confirm RED for the right reasons** (missing table and route, session POST unfiltered).
- [ ] **Step 3: Write the migration, the schema mirror, the shared schemas, `comments.ts`, `routes/climbComments.ts`; call `guardCommentPost` from `sessionDetail.ts`'s POST; add `climb_comment` to reports, purge and export; mount the routes.**
- [ ] **Step 4: Run worker, shared and typecheck: green.** Check `git diff --stat` shows `routes/climb.ts` and the gym routes untouched.
- [ ] **Step 5: Commit** `feat(comments): comments on climbs, one word filter for every comment (K8)`.

---

### Task 2: The Comments section on the climb page (web)

**Files:**
- Create: `apps/web/src/climb/ClimbComments.tsx`, `apps/web/src/climb/useClimbComments.ts`, `apps/web/src/climb/comments.ts` (plain functions: error wording, list merge, cursor helpers, so they test without React)
- Modify: `apps/web/src/climb/ClimbScreen.tsx` (:282-284, add `{p && <ClimbComments p={p} />}` between `Details` and `ReportGate`, rendered for a signed-in viewer on a live or retired page; hidden offline because `p` is null then), `apps/web/src/sessions/Comments.tsx` (export `CommentRow` and the `age`/`Avatar` pieces it already imports; no behaviour change; if the row's props are too session-specific, copy its markup into `ClimbComments.tsx` instead and leave this file alone)
- Test: new `apps/web/src/climb/ClimbComments.test.tsx`, `comments.test.ts`; extend `ClimbScreen.test.tsx`

**Interfaces:**
- Produces: `useClimbComments(climbId)`: a TanStack `useInfiniteQuery` on `['climb-comments', climbId]` calling `GET /api/climbs/:id/comments?cursor=` and parsing with `ClimbCommentsPageSchema`; `postClimbComment(climbId, body)` and `deleteClimbComment(id)` as plain fetches with `ApiError` (same shape as `postComment`/`deleteComment` in `sessions/Comments.tsx:15-35`); a post prepends to page 0 and bumps `total`, a delete removes the row and drops `total`; a report or block invalidates the list once its sheet closes (as `CommentSheet.close` does in the session version).
- Produces, UI (inside one `<section data-climb-comments aria-label="Comments">`):
  - Heading "N comments" (or "Comments" when 0), `text-[15px] font-semibold`, from `total`.
  - Compose box above the list (the page scrolls; a sticky bar would fight the page's own scroll and the tab bar): a `textarea` (16 px text so iOS doesn't zoom, 2 rows, `maxLength` 500, label "Add a comment"), a character counter that shows only past 400 ("480 / 500"), and a Post button (`min-h-11`, disabled when empty or busy). On a retired climb the box is replaced by "This climb is no longer on the wall. Comments are closed." and the list stays.
  - Rows: `Avatar`, author name or "You", age, the body (`break-words whitespace-pre-line`), and a "..." button (`size-11`, `aria-label` "More for your comment" / "More for NAME's comment") opening a `Sheet`: own comment shows "Delete" only; someone else's shows "Report comment", "Block", "Report climber" (the `commentActions` list at `sessions/Comments.tsx:~52-56` minus the session-owner Delete), reusing `ReportSheet` with `{ type: 'climb_comment', id }`, `{ type: 'player', id: author.userId }` and `BlockStep`.
  - "Load more" (`min-h-11`, full-width text button) while `nextCursor` is set; busy state "Loading".
  - Empty state, signed-in: "No comments yet. Be the first." Error loading: "Couldn't load comments." with "Try again".
  - Error lines (`role="alert"`, plain, text stays in the box): filter, 400 `comment_not_allowed` gives "That comment can't be posted. Change the wording and try again."; 429 "Too many comments. Try again in a bit."; 403 `suspended` "Comments are paused on your account."; 409 `climb_retired` "This climb is no longer on the wall."; anything else, including a network failure, "Couldn't post. Check your connection and try again."
- Consumes: Task 1's routes and schemas; `Sheet`, `BlockStep` (`safety/PersonMenu.tsx`), `ReportSheet`, `SHEET_ROW` (`safety/ReportSheet.tsx`), `Avatar`, `age`, `quiet` (`feed/cards/parts`), `RemixIcon`, `ApiError` (`session`).

- [ ] **Step 1: Failing unit tests (RED).** `comments.test.ts`: error wording for each status/code, the counter shows only past 400, merge helpers (prepend, remove, dedupe by id). `ClimbComments.test.tsx` (`renderToStaticMarkup`, mocked hook): heading and row text, "You" for own, the right menu items for own versus others, the retired state, the empty state, "Load more" only with a cursor, no section markup with no `p`. `ClimbScreen.test.tsx`: the section appears after `Details` and before `data-climb-report`, and does not render in the offline view.
- [ ] **Step 2: Run them, confirm RED; then build the files.**
- [ ] **Step 3: Run the web suite and typecheck: green.** Confirm no edits under `apps/web/src/setter/`, `apps/web/src/design/` or the tab bar.
- [ ] **Step 4: Check it as a climber would** (CLAUDE.md verification rule): `preview_start`, open a climb page signed in at 390 px and desktop; post a comment with no send logged, see it appear at the top with the heading count up; try a filtered word and read the plain line (text kept); delete your own; open another climber's "..." and reach the report sheet and the block step; Load more after seeding 21+ comments; console clean. Screenshots of each state; put `docs/screenshots/` and `sst-gym.json` back with `git checkout --`.
- [ ] **Step 5: Commit** `feat(climb): comments section on the climb page (K8)`.

---

### Task 3: End to end, regression sweep, status

**Files:**
- Create: `apps/web/e2e/climb-comments.spec.ts` (mobile project, 390 px; fixtures as `sessions.spec.ts` and the K7 `rating.spec.ts`)
- Modify: `docs/STATUS.md` (new K8 row under K7, same format as :56), `apps/web/e2e/*` only where an assertion counted climb-page sections

**Interfaces:**
- Consumes: Tasks 1 and 2.

- [ ] **Step 1: Write the e2e spec.** A signed-in climber with no send opens a climb page, posts a comment, sees it first in the list with "1 comment"; reloads and it is still there; a filtered word shows the plain refusal and nothing is posted (checked on a session comment too, through the session page's own field); another seeded player's comment offers Report comment and Block, and after Block the comment is gone; deleting your own removes it and the count; 21 seeded comments show 20 then Load more; a retired climb shows the closed line.
- [ ] **Step 2: Run to confirm RED**, then green after any fixture glue.
- [ ] **Step 3: Full sweep:** worker suite, shared suite, web suite, typecheck, e2e `climb-comments.spec.ts`, `sessions.spec.ts`, `rating.spec.ts`, `check-in.spec.ts`, `log.spec.ts` and the K3 climb-page spec. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 4: Verification rule:** screenshots at 390 px and desktop of the section in four states (empty, a list with your row and someone else's, the filter refusal, the "..." sheet) and of a session comment refused by the filter. If it can't be checked, say "not verified" and why.
- [ ] **Step 5: STATUS row:** "K8 comments on climbs: anyone signed in can comment on a climb without a send, delete their own, and report a comment or block its author; one word filter and suspension check now guards climb and session comments (session comments had no filter); newest first, 20 a page; online only; table keeps a `parent_id` for replies (K9), not built (`docs/superpowers/plans/2026-12-10-k8-climb-comments.md`)", branch `claude/kaya-climber-map-532c02`, state "Committed; browser-checked at 390 px and desktop. Not pushed. Migration 0061 is local only: remote D1 needs the owner's yes."
- [ ] **Step 6: Commit** `test(comments): climb comments end to end, status (K8)`.

## Out of scope

Replies (column reserved, UI and route not built), editing a comment, staff delete from the setter tool, comment likes, mentions, links or images in comments, a comment with a send (the log drawer's note is K5), average-comment counts on wall-sheet rows or the gym payload, pushes for comments and replies (K9), notification settings, a tighter filter for ordinary swearing, signed-out reading, spray-wall comments (S5), and any remote migration or deploy (the owner's yes).
