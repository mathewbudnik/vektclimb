# S7 Lists, benchmarks, circuits, saves: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A spray wall gets the lists Stōkt has, with none of them behind a paywall.
- **Benchmarks.** The gym's setting staff mark a problem as a benchmark from its page. The problem then carries a `Benchmark` badge (an icon and the word, never colour alone). The wall's `Benchmarks` list shows **first** in the wall's `Lists` section.
- **Gym lists and circuits.** Staff make named, ordered lists for a wall (for example `Warm-ups`). A circuit is a gym list with a colour name and numbered problems. Every climber sees its progress as `4 of 12 sent`, with a bar and the numbers.
- **Saves.** A climber saves a problem with one tap (`Save` / `Saved`). Saved problems on a wall open as their own list.
- **Personal lists.** A climber makes named lists of problems on a wall from a problem's `Add to list` sheet. A list is private by default. Made public, it can be shared by link, as K11 lists can.
- **Filters.** The wall's problem list gains `Benchmarks only`, `Saved only` and `In a list`.
- **Resets.** Lists survive a reset. A problem on an old photo stays in its lists with a `Past version` mark, and it still opens and logs, as in S6.

Nothing here is in the game.

**Architecture:**
- **Migration `0078_spray_lists.sql`** adds three tables:
  - `spray_lists`: one row per list. Four kinds: `personal`, `official` (shown as "Gym list"), `circuit` and `benchmarks` (at most one live list per wall).
  - `spray_list_items`: a list's problems, in order.
  - `spray_bookmarks`: saves. It can't be called `spray_saves`, because S3's `spray_problem_saves` is already a write ledger.
- **New worker module** `apps/worker/src/spray/lists.ts` exports `sprayListRoutes`, mounted on `/api/spray` after `sprayResetRoutes`. It holds every list, save and benchmark route (see Task 1).
  - Who may read a list is decided in one function, `openSprayList`, in K11's `openList` style.
  - Problem rows inside a list pass S3's `problemVisibleSql` unchanged.
- **Changed routes:**
  - S3's `GET /problems/:id` gains `benchmark`, one column in `PROBLEM_COLUMNS`.
  - S4's browse gains the card field `benchmark` and three query keys, `bench`, `saved` and `in`.
  - The report route gains the target `spray_list`.
  - Purge and export cover the new tables.
- **Rules in one place:** `packages/shared/src/sprayLists.ts` holds the constants, the colour names and every request and answer schema.
- **Web**, in `apps/web/src/spray/`:
  - New:
    - `WallLists.tsx`: the `Lists` section on the wall page.
    - `SprayListPage.tsx`: `/spray/list/$listId` and `/spray/$wallId/saved`.
    - `ProblemListActions.tsx`: Save, Add to list and Benchmark on a problem.
    - `ListOrderEditor.tsx`
    - `BenchmarkBadge.tsx`
    - `CircuitProgress.tsx`
    - `listsApi.ts`, `useSprayLists.ts`, `listsCopy.ts`
  - Existing files gain the S7 pieces: `SprayWallScreen.tsx`, `ProblemView.tsx`, `ProblemCard.tsx`, `BrowseFilterSheet.tsx`, `browseFilter.ts` and `browseCopy.ts`. `router.tsx` gains two routes.

**Tech Stack:**
- Cloudflare Worker (Hono, D1), with zod in `packages/shared`.
- React 19 with TanStack Router and Query.
- Vitest:
  - Worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts` and the S2 to S6 helpers (`spray-social-helpers.ts`, `spray-reset-helpers.ts`).
  - Web tests use `renderToStaticMarkup` and `vi.mock`, with no DOM library.
- Playwright with a mocked API.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S7 (:685): "Official lists, benchmarks, circuits, saves and personal lists". Done when: "A crew benchmark list shows first on the wall". Waits on S5, which is done (`docs/STATUS.md` S5 row).
- §6.9 (:526, :529): "Circuits | S7"; "Personal lists, official lists, benchmarks | S7". The S5 row's "saves" was moved to S7 by S5 (S5 Departures, "Saves").
- §6.2 step 8 (:368): "Circuits: numbered circuits for endurance are a separate kind of setting."
- §6.3 step 3 (:376): filters include "saved". Step 5 (:378): the bottom sheet has "Add to List, Like, Save".
- §6.4 (:389-390): "Personal lists, public or private: free." The Pro tier (the gym pays) covers "official gym lists, benchmarks".
- §6.6, Borrow 7 (:419): "Benchmarks, classics, official lists and circuits, free." Don't copy (:428): "Paywalls on official lists and benchmarks."
- §6.8 (:511): "spray sends, tries, votes, likes and lists reuse the climber-side tables where they fit". See Rulings, "Own tables".
- §10, owner answer 2 (:626): "Who sets: follows Stōkt: any climber can set, staff can curate (official lists, benchmarks)."
- K11 (:659), custom lists, is built (`docs/superpowers/plans/2026-12-10-k11-custom-lists.md`, `apps/worker/src/routes/lists.ts`, `apps/web/src/lists/*`). S7 copies its rules and reuses its share pieces.
- Rows S8 to S11 were read so S7's schema needs no rework (see Rulings, "Forward fit").
- **Base:**
  - The S1 to S6 plans and code: `apps/worker/src/spray/{routes,holds,problems,browse,social,history,reset,photoSql,body}.ts`, migrations `0073` to `0077`, `packages/shared/src/{spray,sprayHolds,sprayProblems,sprayBrowse,spraySocial,sprayReset}.ts` and `apps/web/src/spray/*`.
  - The `docs/STATUS.md` S1 to S6 rows, and the S3 to S6 notes in `docs/overnight/2026-12-10-climber.md`.
- **What S4 to S6 handed to S7:**
  - **S4:** the saved filter is S7's. New filters are new query keys, so cards and cursors need no change.
  - **S5:** "`spray_likes` is not saves; saves and lists get their own tables."
  - **S6:** lists hold problem ids, so an old problem in a list opens with the reset line, and a list card can carry `photo.current`.

## What exists today (read before starting)

- **K11 lists** (`routes/lists.ts`, migration `0065`):
  - Tables:
    - `lists (id, owner_id NOT NULL, name, is_public, created_at, updated_at, deleted_at)`
    - `list_items (list_id, climb_id, added_at, PRIMARY KEY (list_id, climb_id))`
  - `openList` joins `players` on `owner_id`. It gives one 404 for private, deleted, blocked either way, held, suspended, deleted or character owners, and for a list the viewer reported.
  - The page joins `climbs`, `sets` and `walls`, and reads `youSent` from `ascents` through `REAL_SEND`.
  - Rules:
    - Caps: 50 lists, 200 items, names 1 to 40 characters (`ListName` refuses format and control characters).
    - 10 creates an hour.
    - Duplicate adds answer 200 `{ added: false }`.
    - Delete is soft: the name is wiped and the items go.
    - Report target `list`. Admin Remove renames to `Untitled list` and makes the list private.
    - Purge (`purge.ts:131-136`) and export (`routes/export.ts:62-63`) cover both tables.
  - Web pieces: `lists/AddToList.tsx` (sheet with check rows and a new-list field), `feed/share.ts` and `feed/ShareNote.tsx` (`useShare`, `ShareNote` with a `label` prop), `lists/styles.ts` (`TEXT_BUTTON`, `FIELD`, `FOCUS`, `MUTED`).
- **Spray rules to reuse:**
  - `problemVisibleSql(viewer, staff)` (`problems.ts:107`) expects aliases `k` (problem), `w` (wall) and `p` (photo). It is the one visibility rule.
  - `writableSql(problem, staff)` (`social.ts:101`) is the rule for writing to a problem: published, not hidden, not held, visible.
  - `actGate` and `actBinds` (`social.ts:94-98`) write the `spray_acts` gate row. `SPRAY_LIMITS` (`spraySocial.ts:20`) is `{ log, log_edit, like, vote, comment, comment_edit }`. `spray_acts.kind` has no CHECK.
  - `SPRAY_SEND_LIVE` (`history.ts:23`) is a live send or flash over `spray_logs s`.
  - `staffAt(c, gymId)` (`routes/gymPage.ts:56`) is an active `setter_staff` row at the gym (any role), or an app owner.
  - `begin(c)` sets `private, no-store` and `Vary: Cookie`; each module keeps its own copy (`browse.ts:44`, `reset.ts:33`, `problems.ts:52`).
  - `fail`, `NO_STORE` and `ID_SHAPE` come from `spray/routes.ts`. `readImageBody(c, max)` comes from `spray/body.ts`.
  - `hasLink` and `textProblem` are in `sprayProblems.ts`. `isClean` and `mixesScripts` are in `moderation.ts`.
- **Browse** (`spray/browse.ts`):
  - `whereOf` builds the WHERE with `bind()`.
  - `filterEntries` (`sprayBrowse.ts`) fixes the key order, and `browseKey` and `filterHash` bind the cursor to it.
  - `SPRAY_LIST_PARAM_MAX = 520`.
  - `EMPTY_PAGE()` is the answer for a setter the viewer can't see.
  - The problem page's `?list=` already means a `browseKey` (`problemNav.ts`), so a list filter can't use the name `list`.
- **History audit:** `spray-history-audit.test.ts` allows `spray_logs` only in `SPRAY_HISTORY_READERS` and `OTHER_USERS`. `spray/lists.ts` counts sends for progress. It shows no send, so it joins `OTHER_USERS`, as S6's `reset.ts` did.
- **Schema mirror:** `apps/worker/src/db/schema.ts` mirrors every spray table (`:739-973`) and K11's (`:1007-1031`). S7 mirrors its three tables.
- **Wall page:** `SprayWallScreen.tsx` `Loaded` renders, in order: angle line, `Photo`, `Set a problem`, `ProblemBrowser`, `Past versions (n)`, `FootPresets`, `StaffPhotoPanel`.
- **Problem page:** `ProblemView.tsx` renders the grade line, `Photo`, `ResetBanner`, the role legend, tags, description, `Set by`, `More by`, `SocialPanels` (Sent it, Like, activity, comments), then Edit, Delete, Hide and Report.
- **Routes:** a static `problem` segment ranks above `$wallId` (`router.tsx:243`). A static `list` segment does the same.
- **Migrations:** the highest is `0077_spray_logs.sql`. `git log --all --oneline -- 'apps/worker/migrations/0078*'` is empty, so `0078` is free.
- **"Crew" in this codebase** is the climbers' own group (`crews`, `crew_members`, K10's "crewmates"). Nothing in the app calls gym staff a crew. See Rulings, "Who is the crew".

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Who is the crew | **The gym's setting staff:** `staffAt(c, gymId)` is not null. That means an active `setter_staff` row at the problem's gym (any role), or an app owner. The spec row says "a crew benchmark list". §10 answer 2 (:626) says "staff can curate (official lists, benchmarks)". The owner is a Momentum setter, and "crew" is how setters name their team. The app's `crews` table (climbers' groups, K10) is **not** meant. | Two spec lines, one meaning. Climber crews have no gym role. | If the owner meant climber crews, a crew list is a fifth `kind` with a `crew_id` owner. That is one migration column and one gate clause, and nothing else changes. |
| Own tables (Departure) | **Own tables:** `spray_lists`, `spray_list_items` and `spray_bookmarks`. K11's `lists` and `list_items` are **not** made polymorphic. The K11 **rules** are copied: one 404 gate, caps, soft delete, word filter, report target, share link, idempotent adds. | §6.8 says lists "reuse the climber-side tables where they fit", and they don't fit. K11's `list_items` key is `(list_id, climb_id)`, and its page, `?climb=`, export and `youSent` (from `ascents`) all assume a Plastic climb. `lists.owner_id` is NOT NULL and `openList` joins `players`, while gym lists have no player owner. Spray visibility is `problemVisibleSql`, not the climb's `live`. S5 kept spray sends out of `ascents` for the same reason, and its forward fit promised S7 its own tables. | One list can't mix Plastic climbs and spray problems. A mixed list later needs a `target_type` column on both item tables and a union page. |
| What a list belongs to | **One wall.** Every list has `gym_id` and `wall_id`, and only problems on that wall go in it. Adding another wall's problem gives 409 `other_wall`. | Problems, photos, circuits and benchmarks are all one physical wall. The `Lists` section sits on the wall page. Momentum's two spray walls have different angles, so a circuit never spans both. | A climber who wants one list across the 30° and 40° walls makes two. A gym-wide list later makes `wall_id` nullable, which is one migration. |
| Kinds | `personal` (a climber's list), `official` (shown as **Gym list**), `circuit` (a gym list with a colour, its problems numbered, progress shown), and `benchmarks` (the wall's one benchmark list, named `Benchmarks`, which can't be renamed). The kind, the owner rule (`owner_id` set exactly for `personal`) and the circuit colour are **checked in the app** (`SprayListCreateSchema` and the route), as S3 checks `status`, not by a table CHECK. A partial unique index allows **one live `benchmarks` list per wall**. | Circuits are ordered gym lists with two more fields, so they share one table and one page. A table CHECK on `kind` would need a table rebuild for every new kind. | A bad row written by hand in SQL isn't refused by the table. |
| Benchmark: one source of truth | A problem **is a benchmark when it is in its wall's live `benchmarks` list.** There is no column on `spray_problems`. Staff toggle it with `PUT` / `DELETE /problems/:id/benchmark`. The first `PUT` on a wall makes the list (`INSERT … ON CONFLICT DO NOTHING` on the partial unique index) and adds the problem in the same batch. The badge, the `bench` filter and the list all read the same `EXISTS`, named `BENCHMARK_SQL(k)`. Deleting the benchmark list removes every badge. The confirm says so. | One fact, written in one place. The list keeps the staff's order, so "the benchmarks, easiest first" is a reorder, not a sort. | A column later would be one migration plus a backfill from the list. |
| Shows first on the wall (the done-when) | `GET /walls/:id/lists` orders gym lists `kind = 'benchmarks' DESC, position, created_at, id`. The `Lists` section on the wall page sits **above** the problem browser and draws its rows in that order. Saved and your own lists come after the gym lists. Climbers see a gym list only when it holds at least one problem they can see; staff see every gym list, empty ones included. | The spec's acceptance line. Lists above the browser means they are seen without scrolling past 24 cards. | One `ORDER BY` and one JSX order. |
| Lists after a reset | **Membership survives a reset.** A list keeps problems from every photo version. Each item carries `current` (`k.photo_id = w.current_photo_id`), and the row reads `Past version`. Old problems still open and log, as S6 rules. Benchmarks also survive, with the badge kept on the old problem's page. Staff remove items by hand when the wall changes. The `Benchmarks` row stays first after a reset, and its second line adds `{c} on the current photo`. | S6: nothing is deleted by a reset. A problem's holds belong to its photo, so a list can't move it. | Staff clear old benchmarks one at a time. A `Remove past versions` bulk action later is one `DELETE … WHERE problem_id IN (… photo_id != current)`. |
| Filters and photos | Browse is bound to one photo (S4), so `bench`, `saved` and `in` show **current-photo** problems only. The list page and the Saved page show every version. When a filter on the current photo comes back empty but the list has past items, the empty line says so: `No problems from this list on the current photo. Open the list to see past versions.` | Browse cards need one photo's URL and hold set. | None. |
| List page rows | **Plain rows, not S4 cards:** an optional circuit number, name, grade, foot rule, `Benchmark`, `Past version`, a sent tick, and `Hidden by the gym` for staff. There are no thumbnails. All items (at most 200) come in one statement, ordered by `position, problem_id`. The page has an `Open in the problem list` link to the wall's browse with `in=<id>`, which shows current-photo cards with thumbnails. | One list spans photos, and a thumbnail needs its photo's bytes and hold set (S4's `usePhotoUrl` keeps 3). Reordering needs the whole order. 200 short rows are about 30 KB. | Thumbnails later per photo, through the S6 past-photo URL. |
| Previous and next from a list page | **None.** A row opens `/spray/problem/<id>` with no `?list=`, because that parameter is a `browseKey` (S4). Back returns to the list. Previous and Next work from the browse list filtered with `in=<id>`. | `?list=` already has a meaning. A second key type in `problemNav` is a separate change. | A `?slist=<id>` key later. |
| Saves | A toggle per player and problem, `spray_bookmarks (user_id, problem_id, created_at)`, the way S5 did likes: `PUT` / `DELETE /problems/:id/save`. A call that changes nothing answers the state and writes nothing. Saves are private: no count is shown anywhere, not even to the setter. `Saved` is a built-in row in the `Lists` section, not a `spray_lists` row. Its page is `/spray/$wallId/saved`, newest save first, with at most `SPRAY_LIST_ITEMS_MAX` (200) shown and the true count. There is no cap on saves themselves; the hourly limit bounds them. | Stōkt has Save apart from lists (§6.3 step 5). A real row would need lazy creation per player and wall, and would count against the 50-list cap. | Saves can't be reordered or shared. Making `Saved` a real list later is a migration that copies rows. |
| Saves on the problem page | A `Save` button with `aria-pressed` (text `Save` / `Saved`) next to `Add to list`. Writes are online only, as S5's likes. | Same as likes. | None. |
| Personal lists: private, public, sharing | As K11: **private by default**. The owner can make a list public, and a public list opens for any **signed-in** climber from its link `/spray/list/<id>`. It shares through K11's `useShare` / `ShareNote` (`label="List link"`), with the `API_BASE` origin in the apps. A public list is **never listed** on the wall page for other climbers; it is reachable by link only. A private list on a non-owner's read or write gives the same 404 as an unknown id. | §6.4: "Personal lists, public or private". Link-only keeps the wall page about the gym's lists and avoids a directory of user-named lists. | A public directory later is one query plus moderation volume. |
| Who may open a list (`openSprayList`) | One statement. The list exists and is not deleted. Its wall is not retired, and is published, unless the viewer is staff there. Then the kind decides: **gym kinds** open for anyone who can see the wall. **Personal** opens for the owner always. Anyone else needs all of these: it is public; the owner is not deleted, a character or suspended now; there is no block either way; there is no open `moderation_holds ('spray_list', id)`; and the viewer has not reported it. Every refusal gives `fail('not_found', 404)`, byte-equal to an unknown id. | K11's `openList` rule set, plus the wall rule from S1. | None. |
| Items a viewer sees | The item query joins `spray_problems k`, `spray_walls w` and `spray_wall_photos p`, with `k.status = 'published'` and `problemVisibleSql('?2', '?3')`. Hidden, deleted, blocked-setter, held and reported problems drop out for that viewer. `count` and `sent` use the **same** predicate, so `4 of 12 sent` never counts a problem the viewer can't see. Staff see gym-hidden problems marked `Hidden by the gym`, as in S4. Item rows of invisible problems stay in the table: the owner can still remove them by id, and they count toward the 200 cap only while the problem is not deleted. | One visibility rule (S3). A deleted problem must not eat a list's cap. | None. |
| Adding a problem | `PUT /lists/:id/problems/:problemId`. The order of checks: `ownedOrStaff` (404 for anyone who can't write the list), then `writableSql('?6', staff)` (a problem the adder can't see or write gives 404, hidden 409 `problem_hidden`, held 409 `problem_held`, a draft 409 `not_published`, the S5 answers), then same wall (409 `other_wall`), then the cap. The insert puts the problem last: `position = ifnull(max(position), 0) + 1`, in the same statement. A problem already in the list answers 200 `{ added: false, count }` and writes no act, even when the list is full. A new problem on a full list gives 409 `list_full`. Old-photo problems can be added. | K11's idempotent add, plus S5's write rule. | None. |
| Removing a problem | `DELETE /lists/:id/problems/:problemId` gives 204 whether or not the problem was there, and works on problems the remover can no longer see. Positions are not renumbered; the order stays because only relative order matters. | Retries are safe. | None. |
| Reorder | `PUT /lists/:id/order { problems: string[] }` sends the order of the problems **the caller can see** (1 to 200 ids), bound **once** through `json_each(?)`. One statement compares the sent set with the list's members that pass the item predicate for this caller (`k.status = 'published'` and `problemVisibleSql`), the same rows the page showed. When they are equal it sets `position = key + 1` for the sent ids. Every unseen row (deleted, hidden or blocked for this caller) is moved after them, keeping its old relative order, with `position = 1000 + old position`. When the sets differ it answers 409 `order_changed` and writes nothing. Gym lists on a wall reorder with `PUT /walls/:id/lists/order { lists: string[] }` the same way (staff only; `benchmarks` is left out and always first). Moving uses `Move up` and `Move down` buttons per row, which works with a keyboard and needs no drag. | A whole order is idempotent and can't interleave with a parallel add. Buttons work with a keyboard and a screen reader. | Drag-to-reorder later is web only. |
| Circuits | `kind = 'circuit'`, `color` is one of `SPRAY_CIRCUIT_COLORS`. The name is free text (for example `Endurance 1`). The colour is **always written as a word** next to its swatch (`Blue circuit`). Items show their number (`1.` to `n.`). Progress is `sent of count`, the viewer's live sends (`SPRAY_SEND_LIVE`) over visible items. It shows as `4 of 12 sent` with a `<progress>` bar (`aria-valuetext` set to the same words). Gym lists and personal lists show `{n} problems · {s} sent`, with no bar. | §6.2 step 8. "X of Y" is TopLogger's pattern (spec §5 row 1). Colour alone fails colour-blind climbers. | A circuit run (all in one session) later is a `spray_logs` query by day. |
| Gym list text | Gym lists have `name` (1 to 40) and an optional `description` (at most 200, on the list page only). Both are staff text and public. Names (personal and gym) go through K11's `ListName` shape, then `isClean(name, 'comment') && !mixesScripts(name)`, else 400 `name_not_allowed`. A description goes through `textProblem('description', …)` (which refuses links) and `isClean(…, 'comment')`, else 400 `text_not_allowed`. Personal lists have no description. | K11 and S3 text rules. A personal description would be a second free-text field to moderate. | A personal description later is one column and the same filter. |
| Report target | Add `'spray_list'` to `REPORT_TARGETS` and to `ReportSchema`'s person-reasons branch. **Only public personal lists** can be reported, and only by a non-owner who can open them: `ownerOf('spray_list')` goes through `openSprayList` and also needs `kind = 'personal'`. Any other case, gym lists included, gives 404 `target_not_found`, so there is no oracle. Three reporters put a list on hold, after which it is a 404 for everyone but its owner. Admin **Remove** renames it `Untitled list` and makes it private. **Suspend** suspends the owner. `refreshNames` skips `'spray_list'`. The admin label is `Spray list name`. `MyReportIds` excludes `'spray_list'`. | K11's `list` target, which is about 15 lines. Gym list text is the gym's own, so the owner deals with staff directly. | A report on a staff list later is one branch in `ownerOf`. |
| Who writes what | **Personal:** the owner only, for create, rename, public, delete, add, remove and reorder. **Gym kinds:** staff of the list's gym only. Non-staff get 404 on an existing gym list's writes, and 403 `not_staff` when **creating** a gym list on a wall they can see (no oracle: the wall is visible to them). Benchmark toggles need staff. Any signed-in climber who can see the wall can make personal lists and save. | §10 answer 2. | None. |
| Suspended players | They can't create or rename a list or write a description (403 `suspended`, checked before the body). They can still add, remove, reorder, delete, save and switch public or private. Staff writes on gym lists also refuse a suspended staff member's player account, through `refuseSuspended`. | K11 and S4's foot-rule presets. | None. |
| Caps | Per player: **50** live personal lists across all walls (`SPRAY_LISTS_MAX`). Per wall: **20** live gym lists, benchmarks included (`SPRAY_GYM_LISTS_MAX`). Per list: **200** items (`SPRAY_LIST_ITEMS_MAX`). Names are 1 to 40 characters (`SPRAY_LIST_NAME_MAX`). Descriptions are at most 200 (`SPRAY_LIST_DESCRIPTION_MAX`). A cap is checked inside the insert (`WHERE (SELECT count(*) …) < ?`). When nothing is written, the route reads why: 409 `lists_full` with `max`, 409 `list_full` with `max`, or 429 `rate_limited` with `limit`. | K11's numbers. A wall's whole set fits in one list. | All are shared constants. |
| Benchmark at the gym-list cap | The first benchmark toggle on a wall that already has 20 live gym lists gives 409 `lists_full` with `max: 20` and adds nothing. The web shows `This wall has 20 gym lists. Delete one first.` | The cap counts every gym kind. | Exempting benchmarks is one clause. |
| Rate limits | `SPRAY_LIMITS` gains three kinds, through S5's `actGate`: `list: 20` (create, rename, public switch, description, colour, delete, gym-list reorder), `list_item: 240` (add, remove, item reorder, benchmark on or off) and `save: 120`. Each is a rolling hour per player. A no-op writes no act. Deleted lists keep their row, so delete-then-create can't dodge the hourly count; the count is on `spray_acts`, not on lists. | S5's ledger. `spray_acts.kind` has no CHECK, so no migration is needed. | Numbers are one object. |
| Idempotent create | The phone makes the list's id (`z.uuid()`, lowercased), as S5 comments do. A replay with the same id, the same owner (or the same gym, for gym kinds) and the same body answers 200 with the list and writes nothing. The same id with a different body or another owner gives 409 `duplicate_id`. That 409 tells another player the id exists. This is accepted: ids are random UUIDs, never shown for private lists, and a deleted list's id answers the same. | A retried tap on a bad connection must not make two lists. | None. |
| Delete | **Soft delete:** `deleted_at` set, `name` wiped to `''`, `description` and `color` set to null, `is_public = 0`, in one batch with a hard delete of the list's items. A deleted list is a 404 for everyone. Purge removes the rows. | K11. The row stays only as an id that can't be reused. | None. |
| Purge | Changes to `purge.ts`: <br>(1) `spray_bookmarks` joins `OWN_TABLES`. <br>(2) After K11's list lines: reports and holds on `'spray_list'` for the player's personal lists, then their items, then the lists (`owner_id = ?1`). <br>(3) `spray_list_items` and `spray_bookmarks` join the `SPRAY_GONE_IDS` problem-id line (`:147`), so a hard-deleted problem leaves no list row and no save. <br>Gym lists carry `created_by_staff` (a `setter_staff` id), never a player id, so purging a player who is also staff leaves them. | No orphan rows. Staff ids are gym records, not the person's data. | None. |
| Export | `routes/export.ts` adds `sprayLists` (your live personal lists: name, public, wall id, created, problem ids in order) and `spraySaves` (problem ids and times), each as one more statement in its `Promise.all`. | Your own data. Gym lists aren't yours. | None. |
| No staff id in answers | Gym lists answer with no `created_by_staff` and no staff name. The list page shows `Gym list`, `Circuit` or `Benchmarks`, with no author. | S4's foot-rule presets: no player or staff ids. | A "made by" line later needs the gym's hide-setters rule. |
| Owner name on a public list | As K11: `namesSeenBy(db, viewer, [ownerId])`. A hidden name reads `A climber` with `owner.id: null`, so no id is in the body. Otherwise the name links to `/climber/<id>`. | K11. | None. |
| Offline | **Online only** for every write (as K11 and S5's likes). The `Lists` section and list pages use `gcTime: 24 h` like other spray queries, so they show cached data with S4's `offlineCached` line while the app stays open. Write buttons are disabled offline, with `You're offline. Lists need a connection.` | K11 and S4. | None. |
| Filters | Three keys are **appended** to `filterEntries` after `hold`: `bench=1`, `saved=1` and `in=<uuid>`. `whereOf` adds `BENCHMARK_SQL('k')`, `EXISTS (… spray_bookmarks b WHERE b.user_id = ?2 AND b.problem_id = k.id)` and `EXISTS (SELECT 1 FROM spray_list_items i WHERE i.list_id = <bind> AND i.problem_id = k.id)`. **`in` runs `openSprayList` first.** A list this viewer can't open, or one on another wall, gives `EMPTY_PAGE()`, the same as a list with no current-photo problems. `bench` and `saved` are remembered per wall. `in` is **not** remembered (a list can be deleted, which would silently empty the wall). It is kept for the visit, as `hold` is. An S6-era key (without these) still parses. The worst-case key (every filter plus a 36-character `in`) stays under `SPRAY_LIST_PARAM_MAX` (a test). | S4's rule: new filters are new keys. No oracle on private lists. | None. |
| Indexes | `spray_list_items` has PK `(list_id, problem_id)`, `spray_list_items_order_idx (list_id, position, problem_id)` and `spray_list_items_problem_idx (problem_id)` (for `BENCHMARK_SQL`, the `in` filter and purge). `spray_lists` has `spray_lists_wall_idx (wall_id, kind, position) WHERE deleted_at IS NULL`, `spray_lists_owner_idx (owner_id, wall_id, created_at)` and `spray_lists_bench_uq` (unique `wall_id` where `kind = 'benchmarks' AND deleted_at IS NULL`). `spray_bookmarks` has PK `(user_id, problem_id)`, plus `spray_bookmarks_user_idx (user_id, created_at)` and `spray_bookmarks_problem_idx (problem_id)`. **No new browse sort index.** Task 1 records `EXPLAIN QUERY PLAN` for the list page, the wall's lists, `BENCHMARK_SQL` inside browse and the `in` filter. A `SCAN spray_list_items` or `SCAN spray_bookmarks` fails the test. | Every new read is a seek. | One `CREATE INDEX` migration. |
| D1 budget | Statements per request are measured in Task 1 and pinned by tests that wrap `DB.prepare`. Expected: <br>`GET /walls/:id/lists` about 9: auth 3, wall 1, `staffAt` up to 3, lists 1 (gym and mine in one `UNION ALL`, counts as correlated subqueries), saved counts 1. <br>`GET /lists/:id` about 10: auth 3, open 1, `staffAt` up to 3, items 1, owner name up to 2. <br>Writes about 10. <br>The **ceiling is 20** for any S7 route (D1 Free allows 50). Bound parameters: at most 20 on any S7 statement (D1 allows 100). Every list of ids (order bodies) goes through `json_each(?)` as one bind, never `IN (?, …)`. The builder checks the current D1 Free limits in the Cloudflare docs. | Free plan: 50 queries, 100 bound parameters. | One constant. |
| Caching | `Cache-Control: private, no-store` and `Vary: Cookie` on every new route, errors included (`begin`). | As S1 to S6. | None. |
| Game-free and 18+ | Every route calls `requirePlayer`. No XP, territory, ink, league, push or badge counts. A benchmark send is an ordinary spray send. Nothing reads `gameOn`. | Owner. | None. |
| Forward fit (S8 to S11) | **S8:** a mirror is its own problem, so it is listed and benchmarked on its own; "benchmark both sides" is two rows. **S9:** a comp's problem set can be a gym-list `kind` later (the CHECK rebuild), or its own table. Comps never read `spray_lists`, and private comp problems are drafts, which can't be added. **S10:** "benchmark sends" in stats is `BENCHMARK_SQL` over `spray_logs`, and the staff monthly report can count saves from `spray_bookmarks.created_at`. **S11:** leaderboards read `spray_logs` only, untouched. | Each S item must need no rework. | None. |

## Departures from the spec row and brief (for the owner)

| Spec or brief says | S7 does | Where it goes |
|---|---|---|
| §6.8: lists "reuse the climber-side tables where they fit" | Own tables. K11's rules, share and report flow are reused, not its tables. | Rulings, "Own tables". |
| "A crew benchmark list" | "Crew" read as the gym's setting staff (`staffAt`), not the climbers' crews. | Owner veto: a crew-owned list is one `kind`. |
| Stōkt: Save is part of lists | Saves are a separate private toggle with a built-in `Saved` row and page. They can't be reordered or shared. | A real list later. |
| Personal lists public (§6.4) | Public by link only. Never listed on the wall page for others. | A directory later. |
| Benchmarks (Stōkt marks a problem) | A benchmark is membership in the wall's one `Benchmarks` list. There is no problem column. | Rulings, "Benchmark: one source of truth". |
| Lists across a gym's two walls | One wall per list. | `wall_id` nullable later. |
| Problem cards in a list | Plain rows on the list page. Cards with thumbnails come through `Open in the problem list` (current photo only). | Thumbnails per photo later. |
| Previous and next | Not from a list page, only from the filtered browse list. | `?slist=` later. |
| Reports on gym lists | Not reportable. Only public personal lists are. | One `ownerOf` branch. |

## Global Constraints

- **Done when** (spec S7): a crew benchmark list shows first on the wall. Task 3 checks it in the browser pane on a local worker. Staff mark two problems as benchmarks and make a gym list and a circuit. A climber opens the wall: `Benchmarks` is the first row of `Lists`, above the problem list, and the climber's own lists come after the gym's. After a reset it is still first, with `Past version` rows.
- **Only S7 files, plus these limits on existing files:**
  - `apps/worker/src/spray/photoSql.ts`: `BENCHMARK_SQL` added (the leaf, so `problems.ts`, `browse.ts` and `lists.ts` share it with no import cycle). Nothing else.
  - `apps/worker/src/spray/problems.ts`: `BENCHMARK_SQL('k') AS benchmark` in `PROBLEM_COLUMNS`, and `benchmark` in `toProblem`. Nothing else.
  - `apps/worker/src/spray/browse.ts`: `benchmark` in `LIST_COLUMNS` and the card builder, the three `whereOf` clauses, and the `openSprayList` check for `in` before the list query. Nothing else.
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', sprayListRoutes)` after S6's.
  - `apps/worker/src/routes/reports.ts`: the `spray_list` branches in `ownerOf`, `refreshNames` (skip), the label map and the resolve map, as K11's `list`. Nothing else.
  - `apps/worker/src/purge.ts`: the lines in Rulings, "Purge".
  - `apps/worker/src/routes/export.ts`: two statements and two keys.
  - `apps/worker/src/db/schema.ts`: the three tables, in the style of `sprayLikes`.
  - `apps/worker/test/spray-history-audit.test.ts`: `'spray/lists.ts'` in `OTHER_USERS`, with a comment saying it counts sends for list progress and shows none.
  - `packages/shared/src/index.ts` (`export * from './sprayLists';`), `spraySocial.ts` (three `SPRAY_LIMITS` kinds), `sprayProblems.ts` (`SprayProblemSchema.benchmark`), `sprayBrowse.ts` (card `benchmark`, keys `bench`, `saved`, `in` in the query type, schema and `filterEntries`), and `api.ts` (`'spray_list'` in `REPORT_TARGETS` and the person-reasons branch).
  - Web outside `spray/`: `apps/web/src/admin/AdminReports.tsx` (`TYPE` label), `apps/web/src/safety/api.ts` (`MyReportIds` exclusion), and `apps/web/src/router.tsx` (two `createRoute` lines: `/spray/list/$listId` and `/spray/$wallId/saved`, lazy, with `SprayWallLoading`).
  - `apps/web/src/spray/`: the new files, plus `SprayWallScreen.tsx` (one section), `ProblemView.tsx` (badge and actions row), `ProblemCard.tsx` (badge), `BrowseFilterSheet.tsx`, `browseFilter.ts`, `browseSession.ts` (keep `in` for the visit, never store it), `browseCopy.ts` and their tests.
- **Off limits:**
  - `apps/web/src/setter/` and `apps/worker/src/setter/` (imports only).
  - `apps/web/src/design/` (import only).
  - K11's `routes/lists.ts` and `apps/web/src/lists/*`: import only (`styles.ts`). `feed/share.ts` and `ShareNote.tsx` are imported unchanged.
  - `spray/social.ts` (import `actGate`, `actBinds`, `writableSql` only), `spray/history.ts`, `spray/holds.ts`, `spray/reset.ts`, `ProblemLayer.tsx`, `public/sw.js`, every history reader, `map/*`.
  - The props of `Sheet`, `Segmented`, `Frame` and `ReportSheet`.
- **No email, staff id or hidden player id** in any response. A test greps raw bodies of every new route.
- **Constants** in `packages/shared/src/sprayLists.ts`:
  - `SPRAY_LISTS_MAX = 50`, `SPRAY_GYM_LISTS_MAX = 20`, `SPRAY_LIST_ITEMS_MAX = 200`
  - `SPRAY_LIST_NAME_MAX = 40`, `SPRAY_LIST_DESCRIPTION_MAX = 200`, `SPRAY_LIST_BODY_MAX = 16 * 1024` (the order body: 200 UUIDs plus JSON)
  - `SPRAY_LIST_KINDS = ['personal', 'official', 'circuit', 'benchmarks'] as const`
  - `SPRAY_CIRCUIT_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'black', 'white'] as const`
  - `SPRAY_BENCHMARKS_NAME = 'Benchmarks'`
  - `SPRAY_LIMITS` gains `list: 20`, `list_item: 240`, `save: 120` (in `spraySocial.ts`).
- **Layout and wording:**
  - 390 px first; desktop is the same column at `max-w-xl`.
  - Every control is at least 44 px (`min-h-11 min-w-11`).
  - Inset focus rings: `outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg` (`chipStyle.ts` `FOCUS_RING`).
  - Plain wording: no AI one-liners, no "due", "overdue" or "days left". The exact strings are in Task 2.
  - No new motion. The progress bar has no animation.
  - Colour is never the only cue: the circuit colour is a word, and the benchmark badge is an icon and the word.
- **Accessibility:**
  - `Save` and `Benchmark` are `<button aria-pressed>`.
  - The `Add to list` sheet rows are checkboxes with labels (K11's pattern).
  - The `Lists` section is a `<ul>` of links.
  - The circuit bar is `<progress max={count} value={sent} aria-valuetext="4 of 12 sent">`, with the same words in visible text.
  - `Move up` and `Move down` carry `aria-label="Move {name} up"`. After a move, focus stays on the moved row's same button, and a `role="status"` line reads `{name} moved to {n}.`
  - Delete confirms use S5's `Ask` pattern with focus on the first button.
- **Migration** `0078_spray_lists.sql`: three `CREATE TABLE`s and their indexes, additive. Remote D1 needs the owner's yes and must be applied **before** the worker that reads the tables is deployed.
- **Test runs** rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/spray-lists.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first.
- **People:**
  - S is staff at SST. M is staff at Memorial only.
  - P, Q and R are non-staff players. X is suspended. Q blocks R.
- **Walls:**
  - Wall `w` (published, SST) has an old photo `p1` and a current photo `p2`. Wall `v` is a second SST wall.
  - On `p1`: P's published `o1`.
  - On `p2`:
    - published `a` (P's), `b` (R's) and `c` (P's)
    - `hp`, hidden by staff
    - P's draft `dr`
    - `del`, deleted after being listed
  - `z` is a published problem on `v`.
- **Logs:** Q has a live send of `a` and a voided send of `c`.

1. **Shared rules** (Task 1, `sprayLists.test.ts`, `sprayBrowse.test.ts`, `spraySocial.test.ts`, `sprayProblems.test.ts`).
   - `SprayListCreateSchema`:
     - `{ id, kind: 'personal', name: 'Warm-ups' }` → ok, `public: false`.
     - A 41-character name → error. A zero-width or bidi-override name → error.
     - `kind: 'circuit'` without `color` → error. `color: 'teal'` → error.
     - A `description` on a personal list → error. 201 characters → error.
     - `kind: 'benchmarks'` → error: benchmarks are made by the toggle only.
     - An extra key → error.
   - `SprayListOrderSchema`: 1 UUID ok; 200 ok; 0 → error; 201 → error; a duplicate → error.
   - `SprayBrowseQuerySchema`:
     - `bench=1`, `saved=1` and `in=<uuid>` parse.
     - `in=x` → error.
     - `browseKey` differs for each new key, and its key order is fixed.
     - An S6-era key (no new keys) still parses.
     - The longest key (every filter, 3 tags, a 40-character search, `hold`, `in`) is under `SPRAY_LIST_PARAM_MAX`.
   - Browse (worker): a cursor made with `bench=1` or `in=<id>` and sent without it → 400 `reason: 'cursor'`, as S6 tested for `hold`.
   - `SPRAY_LIMITS` has `list`, `list_item` and `save`. `SprayProblemSchema` and `SprayProblemCardSchema` need `benchmark`.
2. **Benchmarks and the done-when, at the API** (Task 1, `spray-lists-route.test.ts`).
   - S `PUT /problems/<a>/benchmark` → `{ benchmark: true }`. This makes the wall's `Benchmarks` list (one row) and adds `a`. A second `PUT` → the same answer, with no new act row. S `PUT` on `b` → the same list, with `b` at position 2.
   - Q `GET /walls/<w>/lists` → `gym[0]` is `{ kind: 'benchmarks', name: 'Benchmarks', count: 1, sent: 1 }`: `b` is hidden from Q by the block, and Q sent `a`.
   - With S's gym list `Warm-ups` at position 0 made **before** the benchmarks list, `Benchmarks` is still `gym[0]`. Q's own list is in `mine`, never in `gym`.
   - Q `PUT /problems/<a>/benchmark` → 404. M → 404. S on `z` (wall `v`) → `v`'s own `Benchmarks` list, so `w`'s still has 2 items.
   - `GET /problems/<a>` for Q → `benchmark: true`. Browse cards: `a.benchmark` is true and `c.benchmark` is false. `bench=1` on `p2` for Q → `[a]`.
   - S `DELETE /lists/<benchmarks>` → 204. Then `GET /problems/<a>` → `benchmark: false`, and the wall's lists have no `Benchmarks`. The next S `PUT` makes a new one (the partial unique index allows it after the delete).
   - Two parallel S `PUT`s on two problems of a wall with no list leave exactly one live `benchmarks` list holding both.
   - After a reset (S6's publish of a new photo): `GET /walls/<w>/lists` still has `Benchmarks` first. S gets `pastCount: 2`, and Q gets `pastCount: 1` (`b` is blocked for Q). The list page marks `a` and `b` `current: false`. `bench=1` on the new photo → empty.
3. **Visibility and counts** (Task 1).
   - S's circuit `Blue` holds `a`, `b`, `c`, `hp`, `o1` and `del`, where `del` was deleted after it was added.
   - Q `GET /lists/<Blue>` → items `a`, `c` and `o1` (with `current: false`), `count: 3`, `sent: 1`. `b` is blocked, `hp` hidden and `del` deleted. The voided send of `c` doesn't count.
   - S gets `a`, `b`, `c`, `hp` (`hidden: true`) and `o1`, with `count: 5`.
   - After Q reports `a` (`spray_problem`): `a` is gone from Q's page and `count: 2`.
   - The raw bodies hold no email, no `created_by_staff` value and no staff id.
   - P's draft `dr`: P `PUT …/problems/<dr>` on P's own list → 409 `not_published`. `hp` added by Q → 404 (Q can't see it). Added by S → 409 `problem_hidden`.
   - `z` (another wall) added to a `w` list → 409 `other_wall`.
   - A list holding 200 rows, one of them `del` (deleted): adding a new problem → 200 `{ added: true, count: 200 }`, because deleted problems don't count toward the cap.
4. **Private lists and the 404** (Task 1).
   - P's private list `L`. For Q, `GET /lists/L` and `GET /lists/<random uuid>` are byte-equal: status, body and `Cache-Control`.
   - The same holds for `PATCH` with a bad body, `PATCH` with a filtered name, `DELETE`, `PUT …/problems/<a>`, `PUT …/problems/<unknown>`, `DELETE …/problems/<a>` and `PUT …/order`. Each is the same 404, never 400, 409 or 429.
   - `POST /api/reports { targetType: 'spray_list', targetId: L }` from Q → 404 `target_not_found`, the same as a random uuid. On S's gym list → 404 too.
   - P makes `L` public → Q gets 200 with `owner: { id: P, name }`. With P `show_name = 0` → `owner: { id: null, name: 'A climber' }`, and the raw body doesn't contain P's id.
   - Block either way, P suspended now, P deleted, an open hold on `('spray_list', L)`, or Q's own report: each gives the 404. Each case is a separate test.
   - `in=L` browse for Q while private → `EMPTY_PAGE`, byte-equal to `in=<random uuid>`. When public → `L`'s current-photo problems.
   - A retired wall's lists → 404 for all. A draft wall's lists → 404 for Q, 200 for S.
5. **Writes, caps, limits, idempotency** (Task 1).
   - Create:
     - Q `POST /walls/<w>/lists { id, kind: 'personal', name }` → 201.
     - The same body again → 200, the same list, with no act row.
     - The same id with another name → 409 `duplicate_id`. The same id from R → 409 `duplicate_id`.
     - Q with `kind: 'official'` → 403 `not_staff`.
     - X (suspended) creating → 403 `suspended`, before the body is read (a malformed body still gives 403). X adding to an own list → 200.
   - Caps:
     - The 51st live personal list → 409 `lists_full`, `max: 50`.
     - The 21st gym list on a wall → 409 `lists_full`, `max: 20`.
     - The 201st item → 409 `list_full`, while re-adding an existing item → 200 `{ added: false, count: 200 }`.
     - Ten parallel creates at 45 lists → exactly 50 live.
     - Two parallel adds of the same problem → one row, two 200s.
   - Rate limits:
     - The 21st `list` act in an hour → 429 `rate_limited`, `limit: 'list'`.
     - The 241st `list_item` act → 429 `limit: 'list_item'`.
     - The 121st save that changes a row → 429 `limit: 'save'`.
     - Toggles that change nothing don't count.
   - Text:
     - A NEVER-list name → 400 `name_not_allowed` that doesn't echo the word.
     - A Latin and Cyrillic mix → the same.
     - A description with `https://` → 400 `text_not_allowed`.
   - Reorder:
     - `PUT …/order` with the exact members in a new order → 200, and the page follows it.
   - S reorders `Blue` with the five problems S sees (`del` is deleted) → 200. `del`'s row moves after them. Q's view of `Blue` follows the new order.
   - P reorders a personal list holding a problem by R, after R blocked P → 200 with P's visible ids only.
     - A missing or extra id → 409 `order_changed`, with nothing changed.
     - 200 ids → one statement, with the id list as a single bind.
     - A 17 KB body → 413.
   - S with a suspended player account: `POST` a gym list, `PATCH` its name and `PUT …/problems/<a>` on it → 403 `suspended`.
   - Gym-list reorder: `PUT /walls/<w>/lists/order` by S → 200, and `Benchmarks` stays first. Q → 404. The order including the benchmarks id → 400 `invalid`.
   - Delete: the owner's GET is the 404 afterwards, the items are gone, and `name` is `''` in the row.
6. **Saves** (Task 1).
   - Q `PUT /problems/<a>/save` → `{ saved: true }`. Again → the same, with no act. `DELETE` → `{ saved: false }`.
   - `GET /walls/<w>/lists` → `saved: { count, sent, onPhoto }`.
   - `GET /walls/<w>/saved` → newest first, past versions included and marked.
   - `saved=1` browse → the current-photo saved problems.
   - Saving `hp` as Q → 404. Saving a problem the saver later can't see (blocked setter) leaves the row, but it doesn't list or count.
   - No answer anywhere carries another player's save count.
7. **Purge, export, reports** (Task 1).
   - Purging P removes P's personal lists, their items, and reports and holds on them, plus P's `spray_bookmarks`.
   - S's gym lists are untouched when S's player account is purged.
   - Purging a setter whose draft `dr` was saved by Q removes Q's save of `dr` and every list item of `dr` (the `SPRAY_GONE_IDS` line).
   - Export for Q has `sprayLists` with problem ids in order, and `spraySaves`.
   - Three reports on public `L` → a hold, and a 404 for Q and R, while P still gets 200. Admin Remove → the name is `Untitled list` and it is private.
   - `void-audit.test.ts` and `spray-history-audit.test.ts` pass, the latter with `spray/lists.ts` in `OTHER_USERS`.
8. **Budget and plans** (Task 1).
   - Statements per route are pinned as in Rulings, "D1 budget".
   - `EXPLAIN QUERY PLAN` for `GET /lists/:id` items, `GET /walls/:id/lists`, browse with `bench=1` and browse with `in=` shows no `SCAN spray_list_items`, `SCAN spray_lists` or `SCAN spray_bookmarks`. It is checked with 200 items × 20 lists seeded.
9. **Web** (Task 2, unit: `renderToStaticMarkup` with state in props, plus pure helpers; the click flows are Task 3's e2e).
   - `WallListsView` with a mocked answer renders, in order:
     - `Benchmarks` (with the badge text) first
     - `Warm-ups` (`5 problems · 2 sent`)
     - `Endurance 1` (`Blue circuit`, `4 of 12 sent`, a `<progress value=4 max=12>`)
     - `Saved` (`3 problems`)
     - the climber's `Project list` (`Private`)
     - `New list`
   - Staff also see `New gym list`, `New circuit` and `Change order`. With no lists: the empty line and `New list`.
   - `BenchmarkBadge` has an icon `aria-hidden` and the visible word `Benchmark`.
   - `CircuitProgress`: `0 of 0` renders `No problems on this circuit you can see.` and no bar.
   - `SprayListPageView`:
     - a circuit numbers its rows `1.`, `2.`, …;
     - a past item shows `Past version`;
     - staff see `Hidden by the gym`;
     - a personal private list shows the private share line and no `Share`;
     - a public one shows `Share`;
     - a non-owner sees no owner controls and `List by {name}`;
     - `A climber` is not a link.
   - `moveItem(order, index, dir)` is pure: moving the first item up or the last item down returns the same order. `orderChanged(a, b)` is true only for a new order.
   - `ProblemListActionsView`: `Save` with `aria-pressed="false"` and `Saved` with `"true"`; staff only: `Benchmark` with `aria-pressed`. Offline: every button is disabled, with the offline line.
   - `listError(e)` maps each error code to its line (Task 2 strings), and anything else to the default.
   - `browseFilter`:
     - `writeBrowse` stores `bench` and `saved`, never `in`. `readBrowse` of a stored `in` drops it.
     - `activeCount` counts the three.
     - `clearedBrowse` clears them.
     - `browseSession` keeps `in` for the visit.

## Task 1: Lists, benchmarks, saves (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0078_spray_lists.sql`
  - `packages/shared/src/sprayLists.ts`, `packages/shared/src/sprayLists.test.ts`
  - `apps/worker/src/spray/lists.ts`
  - `apps/worker/test/spray-lists-route.test.ts`, `apps/worker/test/spray-lists-helpers.ts`
- Modify (limits in Global Constraints):
  - `apps/worker/src/spray/photoSql.ts`, `apps/worker/src/spray/problems.ts`, `apps/worker/src/spray/browse.ts`, `apps/worker/src/index.ts`, `apps/worker/src/routes/reports.ts`, `apps/worker/src/purge.ts`, `apps/worker/src/routes/export.ts`, `apps/worker/src/db/schema.ts`
  - `packages/shared/src/{index,spraySocial,sprayProblems,sprayBrowse,api}.ts` and their tests
  - `apps/worker/test/spray-history-audit.test.ts` (`OTHER_USERS`)
  - Appended cases: `apps/worker/test/spray-browse-route.test.ts`, `spray-problems-route.test.ts`, and the purge, export and reports tests that cover K11's `list` (add the `spray_list` twins beside them).

**Interfaces:**
- Migration:
  ```sql
  -- S7: spray wall lists. One wall each. kind: personal (owner_id set) | official | circuit | benchmarks (one live per wall), checked in
  -- the app as S3 checks status, so a new kind (a crew list, a comp set) needs no table rebuild.
  -- Gym kinds carry created_by_staff (a setter_staff id, NULL for an app owner), never a player id. A deleted list keeps its row with the
  -- text wiped; its items go. The id is made on the phone, so a replayed create is a no-op.
  CREATE TABLE `spray_lists` (
  	`id` text PRIMARY KEY NOT NULL,
  	`gym_id` text NOT NULL,
  	`wall_id` text NOT NULL,
  	`kind` text NOT NULL,
  	`owner_id` text,
  	`created_by_staff` text,
  	`name` text NOT NULL,
  	`description` text,
  	`color` text,
  	`is_public` integer DEFAULT 0 NOT NULL,
  	`position` integer DEFAULT 0 NOT NULL,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	`deleted_at` integer,
  	CHECK (`is_public` IN (0, 1))
  );--> statement-breakpoint
  CREATE INDEX `spray_lists_wall_idx` ON `spray_lists` (`wall_id`, `kind`, `position`) WHERE `deleted_at` IS NULL;--> statement-breakpoint
  CREATE INDEX `spray_lists_owner_idx` ON `spray_lists` (`owner_id`, `wall_id`, `created_at`);--> statement-breakpoint
  CREATE UNIQUE INDEX `spray_lists_bench_uq` ON `spray_lists` (`wall_id`) WHERE `kind` = 'benchmarks' AND `deleted_at` IS NULL;--> statement-breakpoint
  -- A list's problems in order. Rows of deleted or hidden problems stay until removed; reads filter them per viewer.
  CREATE TABLE `spray_list_items` (
  	`list_id` text NOT NULL,
  	`problem_id` text NOT NULL,
  	`position` integer NOT NULL,
  	`added_at` integer NOT NULL,
  	PRIMARY KEY (`list_id`, `problem_id`)
  );--> statement-breakpoint
  CREATE INDEX `spray_list_items_order_idx` ON `spray_list_items` (`list_id`, `position`, `problem_id`);--> statement-breakpoint
  CREATE INDEX `spray_list_items_problem_idx` ON `spray_list_items` (`problem_id`);--> statement-breakpoint
  -- Saves ("Save" in the app). Not spray_problem_saves, which is S3's write ledger. Private: no count is ever shown.
  CREATE TABLE `spray_bookmarks` (
  	`user_id` text NOT NULL,
  	`problem_id` text NOT NULL,
  	`created_at` integer NOT NULL,
  	PRIMARY KEY (`user_id`, `problem_id`)
  );--> statement-breakpoint
  CREATE INDEX `spray_bookmarks_user_idx` ON `spray_bookmarks` (`user_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `spray_bookmarks_problem_idx` ON `spray_bookmarks` (`problem_id`);
  ```
- Shared (`sprayLists.ts`, strict objects throughout):
  ```ts
  export const SPRAY_LISTS_MAX = 50, SPRAY_GYM_LISTS_MAX = 20, SPRAY_LIST_ITEMS_MAX = 200;
  export const SPRAY_LIST_NAME_MAX = 40, SPRAY_LIST_DESCRIPTION_MAX = 200, SPRAY_LIST_BODY_MAX = 16 * 1024;
  export const SPRAY_LIST_KINDS: readonly ['personal', 'official', 'circuit', 'benchmarks'];
  export const SPRAY_CIRCUIT_COLORS: readonly ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'black', 'white'];
  export const SPRAY_BENCHMARKS_NAME = 'Benchmarks';
  export type SprayListKind = (typeof SPRAY_LIST_KINDS)[number];
  export type SprayCircuitColor = (typeof SPRAY_CIRCUIT_COLORS)[number];

  /** POST /api/spray/walls/:id/lists. `benchmarks` is never created here (the benchmark toggle makes it). */
  export const SprayListCreateSchema: z.ZodType<{ id: string; kind: 'personal' | 'official' | 'circuit'; name: string;
    public: boolean; description: string | null; color: SprayCircuitColor | null }>;   // refines: circuit ⇔ color; description only on gym kinds; public only on personal
  /** PATCH /api/spray/lists/:id: at least one key; the route refuses keys that don't fit the kind (400 invalid). */
  export const SprayListPatchSchema: z.ZodType<{ name?: string; public?: boolean; description?: string | null; color?: SprayCircuitColor }>;
  export const SprayListOrderSchema: z.ZodType<{ problems: string[] }>;      // 1..200 unique lowercased UUIDs
  export const SprayGymListOrderSchema: z.ZodType<{ lists: string[] }>;     // 1..20 unique lowercased UUIDs

  export const SprayListSummarySchema: z.ZodType<{ id: string; kind: SprayListKind; name: string; color: SprayCircuitColor | null;
    public: boolean; count: number; sent: number; pastCount: number; updatedAt: number }>;
  /** GET /api/spray/walls/:id/lists. `gym` is in wall order (benchmarks first); `mine` newest-updated first. */
  export const SprayWallListsSchema: z.ZodType<{ canEdit: boolean; gym: SprayListSummary[];
    saved: { count: number; sent: number; onPhoto: number }; mine: SprayListSummary[] }>;

  export const SprayListItemSchema: z.ZodType<{ id: string; name: string; grade: number | null;
    footRule: { key: string; text: string | null }; sent: boolean; benchmark: boolean; current: boolean; hidden: boolean; addedAt: number }>;
  /** GET /api/spray/lists/:id and GET /api/spray/walls/:id/saved (kind 'saved', id null). `owner` only on personal lists. */
  export const SprayListPageSchema: z.ZodType<{ id: string | null; kind: SprayListKind | 'saved'; name: string; description: string | null;
    color: SprayCircuitColor | null; public: boolean; own: boolean; canEdit: boolean;
    owner: { id: string | null; name: string } | null; wall: { id: string; name: string; angleDeg: number };
    items: SprayListItem[]; count: number; sent: number; updatedAt: number }>;   // items.max(200)
  export const SprayListAddSchema: z.ZodType<{ added: boolean; count: number }>;
  export const SprayBenchmarkAnswerSchema: z.ZodType<{ benchmark: boolean }>;
  export const SpraySaveAnswerSchema: z.ZodType<{ saved: boolean }>;
  /** GET /api/spray/problems/:id/lists: for the Add to list sheet. Gym lists only for staff. */
  export const SprayProblemListsSchema: z.ZodType<{ saved: boolean; benchmark: boolean; canBenchmark: boolean;
    lists: { id: string; kind: SprayListKind; name: string; has: boolean }[] }>;
  ```
- Shared changes:
  - `SPRAY_LIMITS` gains `list: 20, list_item: 240, save: 120`.
  - `SprayProblemSchema` gains `benchmark: z.boolean()`. `SprayProblemCardSchema` gains `benchmark: z.boolean()`.
  - `SprayBrowseQuery` gains `bench: boolean`, `saved: boolean` and `inList: string | null`. In the query schema these are `bench: flag`, `saved: flag` and `in: z.uuid()` lowercased. `filterEntries` appends `bench`, `saved`, `in` after `hold`.
  - `REPORT_TARGETS` gains `'spray_list'`, in the person-reasons branch.
- Worker (`spray/lists.ts`):
  ```ts
  /** The problem `k` is in its wall's live benchmark list. Uses spray_list_items_problem_idx. */
  export const BENCHMARK_SQL: (k: string) => string;
  type OpenList = { id: string; gymId: string; wallId: string; kind: SprayListKind; ownerId: string | null; name: string;
    description: string | null; color: string | null; isPublic: boolean; updatedAt: number; own: boolean; staff: boolean };
  /** Who may read: the rule in Rulings, one statement after staffAt. Null for every refusal. */
  export async function openSprayList(c: C, viewerId: string, listId: string, now: number): Promise<OpenList | null>;
  /** Who may write: the owner of a personal list, or staff of a gym list's gym. Null otherwise (the caller sends the 404). */
  async function writableList(c: C, viewerId: string, listId: string): Promise<OpenList | null>;
  export const sprayListRoutes: Hono<{ Bindings: Env }>;
  //   GET    /walls/:id/lists               wall visible (S1 rule); one UNION ALL statement + one saved-count statement
  //   POST   /walls/:id/lists               personal: any player who sees the wall; gym kinds: staffAt else 403 not_staff
  //   PUT    /walls/:id/lists/order         staff; json_each; benchmarks excluded
  //   GET    /walls/:id/saved               the viewer's saves on this wall, newest first, ≤200, all photos
  //   GET    /lists/:id                     openSprayList, else 404
  //   PATCH  /lists/:id                     writableList first, then suspension (name/description), body, filter, actGate('list')
  //   DELETE /lists/:id                     writableList; soft delete + items hard delete in one batch
  //   PUT    /lists/:id/problems/:problemId writableList; writableSql; same wall; capped insert at max(position)+1
  //   DELETE /lists/:id/problems/:problemId writableList; idempotent 204
  //   PUT    /lists/:id/order               writableList; json_each set-equality guard; 409 order_changed
  //   PUT    /problems/:id/benchmark        staffAt of the problem's gym else 404; ensure list (ON CONFLICT DO NOTHING) + add, one batch
  //   DELETE /problems/:id/benchmark        staffAt else 404; remove from the wall's list
  //   PUT    /problems/:id/save             writableSql; INSERT OR IGNORE behind actGate('save')
  //   DELETE /problems/:id/save             idempotent; an act only when a row went
  //   GET    /problems/:id/lists            problemFor; the viewer's personal lists on the wall with has, gym lists for staff
  ```
  - Every handler calls `begin(c)` first. Writes use `actGate(kind, extraWhere)` as the first batch statement, and later statements are guarded on the token (S5's pattern). A gate that wrote nothing is explained in the order: 404 (list or problem), then the S5 problem answers, then caps, then 429.
  - `browse.ts` imports `BENCHMARK_SQL` and `openSprayList` from `lists.ts`. `problems.ts` imports `BENCHMARK_SQL`. To avoid a cycle (`lists.ts` imports `problemVisibleSql` from `problems.ts`), `BENCHMARK_SQL` lives in `spray/photoSql.ts`, the S6 leaf, and `lists.ts` re-exports it.
- [ ] **Step 1: Shared.** Write the failing tests in Review Focus 1, then `sprayLists.ts` and the shared changes. Run `npx vitest run --root packages/shared`.
- [ ] **Step 2: Migration and mirror.** `0078_spray_lists.sql` and the `schema.ts` tables. `migratedDb` in `apps/worker/test/d1.ts` applies it. A test inserts two live `benchmarks` rows on one wall and expects a unique failure, then soft-deletes one and inserts again successfully.
- [ ] **Step 3: Worker routes.** Write the failing tests in Review Focus 2 to 7. The fixture is `setter-fixture.ts` with S3's problem helper, S5's log helper and S6's reset helper; reset through the real publish route. Then `lists.ts`, the `problems.ts` and `browse.ts` changes, the mount, reports, purge, export and the audit list. Run `npx vitest run --root apps/worker --maxWorkers=2 test/spray-lists-route.test.ts test/spray-browse-route.test.ts test/spray-problems-route.test.ts test/spray-history-audit.test.ts`, plus the purge, export and reports test files.
- [ ] **Step 4: Measure and pin** (Review Focus 8). Wrap `DB.prepare` and pin each route's statement count. Run `EXPLAIN QUERY PLAN` on the four statements and record the plans in the commit body.
- [ ] **Step 5: Full sweep.** `npx vitest run --root apps/worker --maxWorkers=2`, `npx vitest run --root packages/shared` and `npm run typecheck`. The S1 to S6 and K11 suites pass with only the appended cases.
- [ ] **Step 6: Commit** `feat(spray): lists, benchmarks, circuits, saves (S7 worker)`.

## Task 2: Lists section, list page, Save and Add to list, benchmark badge, filters (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `WallLists.tsx`, `SprayListPage.tsx`, `ProblemListActions.tsx`, `ListOrderEditor.tsx`, `BenchmarkBadge.tsx`, `CircuitProgress.tsx`
  - `listsApi.ts`, `useSprayLists.ts`, `listsCopy.ts`
  - Tests: `WallLists.test.tsx`, `SprayListPage.test.tsx`, `ProblemListActions.test.tsx`, `ListOrderEditor.test.tsx`, `BenchmarkBadge.test.tsx`, `CircuitProgress.test.tsx`, `listsCopy.test.ts`, `listsApi.test.ts`
- Modify:
  - `SprayWallScreen.tsx`, `ProblemView.tsx`, `ProblemCard.tsx`, `BrowseFilterSheet.tsx`, `browseFilter.ts`, `browseSession.ts`, `browseCopy.ts`, `browseFixtures.ts`, `socialFixtures.ts` and their tests.
  - `apps/web/src/router.tsx`, `apps/web/src/admin/AdminReports.tsx` and `apps/web/src/safety/api.ts`.

**Interfaces:**
```ts
// listsApi.ts
export const wallListsKey: (wallId: string) => readonly ['spray', 'lists', string];
export const listKey: (listId: string) => readonly ['spray', 'list', string];
export const savedKey: (wallId: string) => readonly ['spray', 'saved', string];
export const problemListsKey: (problemId: string) => readonly ['spray', 'problemLists', string];
export function fetchWallLists(wallId: string): Promise<SprayWallLists | null>;          // null on 404
export function fetchList(listId: string): Promise<SprayListPage | null>;
export function fetchSaved(wallId: string): Promise<SprayListPage | null>;
export function fetchProblemLists(problemId: string): Promise<SprayProblemLists | null>;
export function createList(wallId: string, body: SprayListCreate): Promise<SprayListSummary>;   // the id is made with crypto.randomUUID() before the first try and reused on retry
export function patchList(listId: string, body: SprayListPatch): Promise<SprayListSummary>;
export function deleteList(listId: string): Promise<void>;
export function setInList(listId: string, problemId: string, on: boolean): Promise<SprayListAdd | null>;
export function putOrder(listId: string, problems: string[]): Promise<void>;
export function putGymOrder(wallId: string, lists: string[]): Promise<void>;
export function setBenchmark(problemId: string, on: boolean): Promise<SprayBenchmarkAnswer>;
export function setSaved(problemId: string, on: boolean): Promise<SpraySaveAnswer>;
// useSprayLists.ts: queries with gcTime 24 h; every write invalidates wallListsKey, listKey, savedKey, problemListsKey,
// the problem (benchmark) and the browse pages (['spray', 'browse', …]) for that wall.
export const useWallLists: (wallId: string, enabled: boolean) => UseQueryResult<SprayWallLists | null>;
export const useSprayList: (listId: string) => UseQueryResult<SprayListPage | null>;
export const useSaved: (wallId: string) => UseQueryResult<SprayListPage | null>;
export const useProblemLists: (problemId: string, enabled: boolean) => UseQueryResult<SprayProblemLists | null>;
export const useListActions: () => { create; patch; remove; setIn; order; gymOrder; benchmark; save };
// WallLists.tsx
export function WallListsView(props: { wallId: string; data: SprayWallLists; offline: boolean; go: (href: string) => void }): JSX.Element;
export function WallLists(props: { wallId: string; offline: boolean; go: (href: string) => void }): JSX.Element | null;
// SprayListPage.tsx: router-free views plus screens, as SprayWallView / SprayWallScreen
export function SprayListPageView(props: { page: SprayListPage; offline: boolean; go: (href: string) => void }): JSX.Element;
export function SprayListView(props: { listId: string; go: (href: string) => void; back?: ReactNode }): JSX.Element;
export function SavedView(props: { wallId: string; go: (href: string) => void; back?: ReactNode }): JSX.Element;
// ListOrderEditor.tsx
export function moveItem<T>(order: T[], index: number, dir: -1 | 1): T[];
export function orderChanged(a: string[], b: string[]): boolean;
export function ListOrderEditor(props: { items: { id: string; name: string }[]; onSave: (ids: string[]) => Promise<void>; onCancel: () => void }): JSX.Element;
// ProblemListActions.tsx
export function ProblemListActionsView(props: { data: SprayProblemLists; offline: boolean; busy: boolean;
  onSave: (on: boolean) => void; onBenchmark: (on: boolean) => void; onOpenSheet: () => void }): JSX.Element;
export function ProblemListActions(props: { problemId: string; wallId: string }): JSX.Element | null;  // published problems only
// BenchmarkBadge.tsx / CircuitProgress.tsx
export function BenchmarkBadge(props: { size?: 'sm' | 'md' }): JSX.Element;
export function CircuitProgress(props: { sent: number; count: number }): JSX.Element;
// browseFilter.ts: BrowseState gains bench, saved, inList (inList never written); activeCount and clearedBrowse cover them.
```
- **Placement:**
  - Wall page: `<WallLists>` goes between `Set a problem` and `ProblemBrowser`, only when the wall is published with a photo.
  - Problem page: `<BenchmarkBadge>` goes after the grade line when `p.benchmark`. `<ProblemListActions>` goes right after `SocialPanels`, published problems only.
  - Cards: `ProblemCard` adds `<BenchmarkBadge size="sm" />` after the grade when `benchmark`.
  - Routes: `/spray/list/$listId` (the static `list` segment ranks above `$wallId`, as `problem` does) and `/spray/$wallId/saved`.
- **Exact strings** (`listsCopy.ts`, unless noted):
  - **Wall section:**
    - Title: `Lists`.
    - Rows: the list name. Second lines: `{n} problems · {s} sent` (`1 problem`); for circuits `{Colour} circuit` plus `<CircuitProgress>`; for Benchmarks `{n} problems · {s} sent`, plus ` · {c} on the current photo` when `pastCount > 0`.
    - `Saved` with `{n} problems`, or `Nothing saved yet` when 0.
    - Your lists end with ` · Private` or ` · Public`.
    - Buttons: `New list`; staff `New gym list`, `New circuit`, `Change order`.
    - Empty (no gym lists, no saves, no lists of yours): `No lists yet. Save a problem, or add it to a list from its page.`
    - Loading: `Loading lists`. Error: `Couldn't load lists.` with `Try again`.
  - **New list form** (inline under the section):
    - Label `List name`.
    - Staff kinds add `Description (optional)` (gym list only) and, for circuits, a `Colour` radio group of the nine names.
    - Buttons `Make list` and `Cancel`.
  - **Circuit progress:** `{s} of {n} sent`. With `n = 0`: `No problems on this circuit you can see.`
  - **Badge:** `Benchmark`.
  - **Problem page:**
    - `Save` / `Saved`, and `Add to list`.
    - Staff: `Benchmark` (pressed when on). Status lines: `Marked as a benchmark.` / `No longer a benchmark.`
    - Offline: `You're offline. Lists need a connection.`
  - **Add to list sheet:**
    - Title `Add to list`. Sections `Your lists` and, for staff, `Gym lists`.
    - Rows: the list name with a checkbox.
    - New-list field `New list name` and button `Make list` (makes a private personal list and adds the problem).
    - Empty: `You have no lists on this wall yet.`
  - **List page:**
    - Kind line: `Gym list`, `{Colour} circuit`, `Benchmarks · Picked by the gym's setters`, `Your list · Private` / `Your list · Public`, or `List by {name}`.
    - Description under it. Progress for circuits.
    - Rows: `{n}.` (circuits only), name, `{grade} · {foot rule}`, `Benchmark`, `Past version`, `Sent`, `Hidden by the gym` (staff).
    - Link `Open in the problem list`.
    - Owner and staff controls: `Rename`, `Public` (switch, personal only), `Share` (public only), `Change order`, `Remove` (per row, `aria-label="Remove {name}"`), `Delete list`.
    - Private note: `Only you can see this list. Make it public to share it.`
    - Empty: `No problems on this list yet.`
    - Missing: `This list isn't available.` with `Back to the wall` (or `Back to the map` when the wall is unknown).
    - Signed out: `Sign in to see this list.` with `Sign in` or `Finish profile`.
    - Saved page title: `Saved`, with the empty line `Nothing saved on this wall yet.`
  - **Confirms:**
    - Delete: `Delete this list? This can't be undone.`, with `Delete` and `Cancel`.
    - Benchmarks: `Delete the benchmark list? Every problem on it loses its Benchmark mark.`
  - **Order editor:**
    - Buttons `Move up` and `Move down` (`aria-label="Move {name} up"`), `Save order` and `Cancel`.
    - Status `{name} moved to {n}.`
    - Staff's wall order says `Benchmarks always come first.`
  - **Errors** (`listError(e)`):
    - `lists_full` → `You have {max} lists. Delete one first.` (gym: `This wall has {max} gym lists. Delete one first.`)
    - `list_full` → `This list has {max} problems. Remove one first.`
    - `rate_limited` → `Too many changes to lists in the last hour. Try again later.`
    - `name_not_allowed` → `That name isn't allowed. Change it and try again.`
    - `text_not_allowed` → `That description isn't allowed. Change it and try again.`
    - `other_wall` → `This problem is on a different wall.`
    - `order_changed` → `The list changed while you were ordering it. Here it is again.` (refetches)
    - `problem_hidden` → `This problem is hidden by the gym.`
    - `not_published` → `Publish the problem first.`
    - `suspended` → `Your account is suspended, so you can't name lists right now.`
    - `duplicate_id` → the default.
    - Anything else → `Couldn't save. Check your connection and try again.`
  - **Filter sheet** (`browseCopy.ts`):
    - Rows `Benchmarks only`, `Saved only` (toggles) and `In a list` (a `<select>` with `Any list`, the gym lists, then your lists).
    - Chips `Benchmarks`, `Saved`, `In {name}`, each with `Clear`.
    - Empty with `in`: `No problems from this list on the current photo. Open the list to see past versions.` with a link to the list.
    - Empty with `bench`: `No benchmarks on the current photo.`
  - **Admin** (`AdminReports.tsx` `TYPE`): `Spray list name`.
- [ ] **Step 1: Failing tests** for Review Focus 9.
- [ ] **Step 2: Build**, in this order:
  1. `listsApi`, `useSprayLists` and `listsCopy`.
  2. `BenchmarkBadge` and `CircuitProgress`.
  3. `WallLists` on the wall page.
  4. `SprayListPage` with its two routes, the order editor and K11's share.
  5. `ProblemListActions` and the sheet on the problem page.
  6. The card badge.
  7. Filters (`browseFilter`, `browseSession`, `BrowseFilterSheet`). `ProblemBrowser` passes `inList` names from `useWallLists`; it has no new props.
  8. Admin and safety.
- [ ] **Step 3: Run** `npx vitest run --root apps/web` and `npm run typecheck`.
- [ ] **Step 4: Browser pass.** Use `preview_start` `worker` and `dev`, and `npm run db:migrate:local`, **never** `--remote`. Check, at 390 px and on desktop, as S and as Q:
  - the wall's `Lists` with Benchmarks first;
  - a circuit's progress;
  - Save and the Saved page;
  - Add to list and a new list from the sheet;
  - reorder by buttons and by keyboard only;
  - the public switch and Share;
  - the three filters;
  - a delete confirm.

  Check the console for errors. Fix what it finds, then re-check.
- [ ] **Step 5: Commit** `feat(spray): lists section, list page, save, add to list, benchmarks (S7 web)`.

## Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-lists.spec.ts`
- Modify:
  - `apps/web/e2e/spray.spec.ts`, `spray-problems.spec.ts`, `spray-browse.spec.ts`, `spray-social.spec.ts`, `spray-reset.spec.ts`, and any other spec that opens a wall or a problem: only where mocks need the strict `benchmark` field and the new `…/lists` and `…/problems/:id/lists` requests.
  - `docs/STATUS.md`, `docs/overnight/2026-12-10-climber.md` (an S7 section in the S6 format).

- [ ] **Step 1: e2e** (mocked API, in the style of `spray-reset.spec.ts`):
  - **Staff, mobile:**
    - Open a problem → `Benchmark` → one `PUT …/benchmark` → status `Marked as a benchmark.` → the badge shows.
    - Back to the wall → `Benchmarks` is the first row of `Lists`.
    - `New circuit` → name `Endurance 1`, `Blue` → `Make list` → one `POST …/lists` with `kind: 'circuit'` and a UUID id.
    - A failed first try retried → the same id twice.
  - **Climber, mobile:**
    - Wall → `Lists` shows `Benchmarks` before `Warm-ups` and before the climber's own list.
    - A circuit row shows `4 of 12 sent` and a progress bar.
    - On a problem: `Save` → `Saved` (`aria-pressed="true"`). `Add to list` → `New list name` `Project` → `Make list` → `POST` then `PUT …/problems/<id>`.
    - Open the list → `Change order` → `Move down` with the keyboard → `Save order` → one `PUT …/order` with the new order.
    - `Public` → `Share` → `Link copied`.
    - The filter sheet → `Benchmarks only` → the browse request has `bench=1`. Reopen the wall → `bench=1` is still on. `In a list` → `in=<id>`; reopen → `in` is gone.
  - No console errors. Run at mobile and desktop.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-lists.spec.ts --project=mobile`, then `--project=desktop`, until green. Then the sweep:
  - the worker, shared and web suites, and `npm run typecheck`;
  - `spray.spec.ts`, `spray-holds.spec.ts`, `spray-problems.spec.ts`, `spray-browse.spec.ts`, `spray-social.spec.ts`, `spray-reset.spec.ts`, `lists.spec.ts` (K11);
  - then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule), on a local worker in the browser pane at 390 px. Use local test players from preview sign-in (seed or fixture values only).
  1. As S (staff at SST), on an SST spray wall with at least four problems, mark two problems as benchmarks from their pages. Make a gym list `Warm-ups` and a circuit `Endurance 1` (`Blue`) with three problems, then reorder the circuit by keyboard.
  2. As Q, open the wall. `Lists` shows `Benchmarks` first, then `Warm-ups` and `Endurance 1` (screenshot). Log a send of one circuit problem. The circuit reads `1 of 3 sent` (screenshot).
  3. As Q, save a problem and make a personal list from `Add to list`. Make it public and copy the link. Open the link as R in a second session (curl cookie jar, as K11 did). Make it private again → the link is `This list isn't available.`
  4. As S, publish a new photo (S6's reset). As Q, open the wall: `Benchmarks` is still first, with `2 problems · … · 0 on the current photo`. The list page shows both with `Past version`, and one opens on the old photo (screenshot).
  5. Take 390 px and desktop screenshots of the wall's `Lists` and of a circuit page.

  Any step that can't run is written down as "not verified", with the reason.
- [ ] **Step 4: STATUS row** under S6, in the same format:
  - Description: "S7 spray wall lists: the gym's setting staff mark benchmarks from a problem's page (badge `Benchmark` on the page and cards) and make gym lists and circuits (a colour name, numbered problems, `4 of 12 sent` progress) for a wall; the wall's `Lists` section shows Benchmarks first, then the gym's lists, Saved and your own. Climbers save problems (private) and make personal lists from `Add to list`, private by default, public by link (signed-in only), with reorder, rename and delete. Filters `Benchmarks only`, `Saved only`, `In a list`. Lists keep problems from past photos, marked `Past version`. Hidden, blocked and deleted problems drop out of lists and counts. Not yet: lists across a gym's two walls, previous and next from a list page, reports on gym lists, crew-owned lists. Not in the game (`docs/superpowers/plans/2026-12-10-s7-lists-benchmarks.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; the benchmark list checked first on the wall in the browser at 390 px and desktop on a local worker, before and after a reset. Not pushed. Apply remote migration 0078 (after 0077) before deploying."
- [ ] **Step 5: Commit** `test(spray): lists end to end, status (S7)`.

## Out of scope

- Lists spanning walls or gyms. Lists that mix Plastic climbs and spray problems.
- Previous and next from a list page.
- Crew-owned lists (climber crews).
- Group lists with members (K11 also left them out).
- A public directory of personal lists. Reports on gym lists.
- Thumbnails on list rows. Bulk `Remove past versions`.
- A save count shown to anyone.
- Comps (S9), stats and benchmark-send insights (S10), leaderboards (S11), mirror (S8).
- Any change to K11's lists, S5's social routes, S6's reset routes, history readers, `ProblemLayer.tsx` or `public/sw.js`.
- R2 or any paid service. Any remote migration, push or deploy (needs the owner's yes).
