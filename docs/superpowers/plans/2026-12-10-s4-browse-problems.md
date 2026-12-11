# S4 Browse and find problems: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every signed-in climber can browse a spray wall's problems, as on Stōkt. The wall page gets a `Problems` list under the photo with two views, `All` (everyone's published problems on the wall's current photo) and `Yours` (your own on that photo, drafts included). The list has a name search, a sort (newest, easiest first, hardest first) and a filter sheet: a grade range with `V?` in or out, foot rule (the four presets plus the gym's own), style tags, and the setter. The sheet shows a live count. Filters and sort are remembered per wall. Each card shows a small cut-out of the wall photo with the problem's marks, plus name, grade, foot rule, setter and date, and opens `/spray/problem/<id>`. The problem page gets `Previous` and `Next` through the list it was opened from. Gym staff keep a short list of foot-rule presets for their gym. The gym sheet's spray-wall row shows each wall's problem count. Problems by blocked players, hidden problems and problems under a moderation hold never show, through the same rule S3's problem page uses. Browsing keeps working with no connection while the app stays open (see Departures for app restarts).

**Architecture:**
- **Migration** `0076_spray_browse.sql`. Re-check the number at build time and take the next free one; `meta/_journal.json` gets no entry, as in S1 to S3.
  - `spray_foot_presets`: one row per staff foot-rule preset at a gym, soft-removed.
  - Three **partial indexes** on `spray_problems` for the browse sorts, each `WHERE status = 'published' AND deleted_at IS NULL`.
  - No change to `spray_problems` columns.
- **One visibility rule.** S3's `problemFor` holds the visibility predicate inline. S4 moves it, unchanged, into an exported `problemVisibleSql(viewer, staff)` in `apps/worker/src/spray/problems.ts`. `problemFor`, the browse list and the gym-row count all call it. S3's tests pass unchanged.
- **Rules in one place.** `packages/shared/src/sprayBrowse.ts` holds the page size, the sort keys, the query schema, the canonical filter string, the cursor shape, the card and page schemas, the foot-preset schemas, and the compact hold-role code (`encodeCardHolds` / `decodeCardHolds`).
- **Routes.** A new `apps/worker/src/spray/browse.ts` exports `sprayBrowseRoutes`, mounted on `/api/spray` after `sprayProblemRoutes`:
  - `GET /api/spray/photos/:id/problems`: one page (24) of cards for that photo, with filters, sort, an opaque cursor and, on the first page, the total.
  - `GET /api/spray/walls/:id/foot-rules`: the gym's live presets (any signed-in player who can see the wall) and `canEdit`.
  - `POST /api/spray/walls/:id/foot-rules`: staff add a preset.
  - `DELETE /api/spray/foot-rules/:id`: staff remove one.
  - S1's `GET /api/gyms/:slug/spray-walls` gains `problemCount` per wall, as a subquery in its existing statement.
- **Web**, in `apps/web/src/spray/`:
  - `browseFilter.ts`: the filter state, remember and restore, active count (pure).
  - `cardThumb.ts`: the thumbnail crop and scale (pure).
  - `problemNav.ts`: previous and next in a loaded list (pure).
  - `ProblemThumb.tsx`: the cut-out photo with `ProblemLayer`, drawn only near the viewport.
  - `ProblemCard.tsx`, `ProblemBrowser.tsx` (the list section), `BrowseFilterSheet.tsx`.
  - `FootPresets.tsx`: staff add and remove presets on the wall page.
  - `browseApi.ts`, `useBrowse.ts`, `browseCopy.ts`.
  - `usePhotoUrl.ts` keeps one object URL per photo for the session, so the wall photo, every thumbnail and the problem page share one fetch.
  - `SprayWallScreen.tsx` swaps `MyProblems` for `ProblemBrowser` and shows cached data when offline. `ProblemView.tsx` gains `Previous` / `Next`, a `More by {name}` link and a card-based placeholder. `ProblemSetter.tsx` lists the gym's presets. `SprayWallLinks.tsx` shows the count.

**Tech Stack:**
- Cloudflare Worker (Hono, D1), with zod in `packages/shared`.
- React 19 with TanStack Router and Query (`useInfiniteQuery`, as `feed/useFeed.ts` and `climb/useClimbComments.ts`).
- Vitest. Worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts` and the S2 and S3 helpers. Web tests use `renderToStaticMarkup` and `vi.mock` with no DOM library.
- Playwright with a mocked API, `context.setOffline(true)` for the offline case, and request counting for the one-photo-fetch check.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S4 (:682): "Browse and view: list and filters (grade, foot rule, setter, unsent, liked, newest), the problem view with role marks, next and previous, cached for offline". Done when: "Problems browse in airplane mode after one load". Waits on: S3 (done, `docs/STATUS.md` S3 row).
- The S4 fold (:704): "the foot-rule filter uses the presets; a try-me example problem on a new wall". The S3 fold: "staff-managed foot-rule presets with free text still allowed", moved to S4 by S3 (S3 plan, Departures).
- §6.3: list cards (setter, name, likes, sends, date, grade, a grade stripe, a tick if sent); filters (grade range with a live count, sort, style tags, setter, a hold, liked, saved, sent, mine); "filters reset between sessions" and "newest-first sorted by creation not publishing" as Stōkt complaints; "Foot rule is not a filter"; the problem view with next and previous.
- §6.8: the problem list sits with the full-screen wall photo. §6.9: the S4 parity row (filters remembered, sort by publish date, foot-rule filter, offline "cached after one load; Stōkt has none").
- Rows S5 to S11 were read so S4's API needs no rework (see Rulings, "Forward fit").
- The base is the S1 to S3 plans and code: `apps/worker/src/spray/{routes,holds,problems,body}.ts`, `0073` to `0075`, `packages/shared/src/{spray,sprayHolds,sprayProblems}.ts`, and `apps/web/src/spray/*`. `docs/STATUS.md` S1 to S3 rows. `docs/overnight/2026-12-10-climber.md` S3 section: no list of other climbers' problems until S4, staff foot-rule presets move to S4, and a viewer can only reach a problem by its link.
- Patterns reused: K8's comment cursor (`routes/climbComments.ts` `parseCursor`, `nextCursor`, `total`), the map's remembered filter (`filters/climbFilter.ts` `readFilter` / `writeFilter`, the chip style in `filters/FilterSheet.tsx`), `names.ts` `playersSeenBy` (chunks of 80 ids), the `Sheet` in `safety/PersonMenu.tsx` used by S1 and S3.
- Public Stōkt research: `docs/research/kaya/stokt/README.md` (store shot 07: cards with setter, name, likes, sends, date, grade, a grade stripe, a sent tick; filter and search) and `docs/research/kaya/gap-check-2026-12-10.md` (rows: setter filter, staff foot-rule presets, try-me problem, filters remembered, offline). No Kaya or Stōkt server is called by this plan or its build.

## What exists today (read before starting)

- **S3 worker** (`spray/problems.ts`):
  - `problemFor(c, id, viewerId)` reads `gym_id`, calls `staffAt`, then one `SELECT … WHERE k.id = ?1 AND <predicate>` with `?2` the viewer and `?3` staff (0/1). The predicate covers deleted, retired wall, discarded photo, draft (setter only), hidden (setter or that gym's staff), blocks both ways, unresolved `moderation_holds` (except the setter) and the viewer's own report.
  - `setterOf` uses `playersSeenBy` and returns `{ userId: null, name: 'A climber' }` for a hidden name and `null` for a gone setter.
  - `begin(c)` sets `NO_STORE` and `Vary: Cookie`. `PROBLEM_COLUMNS` / `PROBLEM_JOINS` are private.
  - `GET /walls/:id/problems` returns the caller's own problems on the wall (any photo) as `SprayMyProblemsSchema` (`strictObject`). S4 does **not** widen it (see Rulings).
- **S3 shared** (`sprayProblems.ts`): `FootRuleSchema` takes `marked | any | follow | none | custom` (custom needs `text`, 1 to 30 characters); `footRuleLabel(key, text)`; `hasLink`; `textProblem('footRule', …)`.
- **S2:** `GET /photos/:id/holds` leaves removed holds out. `useHolds(photoId)` reads it.
- **S1:** the walls list (`sprayGymRoutes.get('/:slug/spray-walls')`) is one statement with `canEdit` from `staffAt`. `SprayWallListSchema.walls` is `SprayWallSchema[]` (a plain `z.object`). The photo route answers `private, max-age=31536000, immutable` with an `ETag` for published photos.
- **S3 web:**
  - `ProblemLayer({ holds, allHolds?, photo, k, dim, chosen })` draws in photo pixels; `k` is screen px per photo px; badges hide below `BADGE_MIN_PX`.
  - `usePhotoUrl(photoId)` fetches the bytes and makes a new object URL **per call**, revoked on unmount.
  - `SprayWallView` shows `You're offline. The spray wall needs a connection.` whenever `navigator.onLine === false`, even with the wall in the query cache.
  - `MyProblems` lists the caller's problems from S3's own-list route. `useMyProblems`, `fetchMyProblems` and `sprayMyProblemsKey` serve only it.
  - `ProblemSetter` offers the four presets and `Your own words` (`problemForm.ts`).
- **No offline layer for reads.** `public/sw.js` has no fetch handler, on purpose. TanStack Query is not persisted. `idb` is used only by the log queues in `apps/web/src/log/`.
- **Migrations:** this branch ends at `0075`. No local branch carries a `0076`.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Visibility | `problemVisibleSql(viewer: string, staff: string): string` returns S3's predicate **text unchanged**, with the two placeholders substituted (for example `'?2', '?3'`). `problemFor` becomes `WHERE k.id = ?1 AND ${problemVisibleSql('?2', '?3')}`. The browse list adds `k.status = 'published' AND k.deleted_at IS NULL` in `All` (so a draft never shows there, and the partial indexes apply). Hidden problems pass the predicate only for their setter and that gym's staff, who see them with `Hidden by the gym`. | The brief: reuse the exact rule, don't re-derive. One rule means the list can never show what the problem page would 404. | None. |
| Which photo | The list is per **photo id** (`/photos/:id/problems`). The photo must be **published** (`version IS NOT NULL`), not discarded, on a wall that is not retired; otherwise 404, the same body as an unknown id, for staff too (a draft photo has no problems: S3 sets only on the current published photo). A published photo on a wall that is back in draft answers only that gym's staff. The web always asks for the wall's **current** photo. An older published photo answers too, so S6 can browse it without a new route. A wall that gets a new photo mid-scroll keeps paging the old photo's list; the next wall refetch changes the photo id, which is a new list. | Problems belong to a photo (S3). | None. |
| `All` and `Yours` | `All`: published problems that pass the predicate. `Yours` (`mine=1`): the caller's own on this photo, **drafts included**, hidden included, ordered by `updated_at DESC, id DESC`, with the same search and filters. The web drops `MyProblems.tsx`, its test, `useMyProblems`, `fetchMyProblems` and `sprayMyProblemsKey`. S3's `GET /walls/:id/problems` stays in the worker unchanged and unused by the web: it is the only list of your drafts on **older** photos, which S6 surfaces. | A new route and schema avoid widening S3's strict schema. `Yours` with the same cards and thumbnails reads as one list. | S6 picks the old-photo route back up or deletes it. |
| Cards (data) | `SprayProblemCard` (strict): `{ id, name, grade, footRule: { key, text }, tags, status, hidden, own, setter: { userId, name } \| null, publishedAt, updatedAt, holds: string, gone: number }`. No description, no outlines, no hold objects. | Cards need no more. Detail stays on `GET /problems/:id`. | None. |
| Holds on a card | `holds` is one string per problem from SQL `group_concat`: a role letter then the hold id, comma-separated, **live holds only** (`s` start, `h` hand, `f` foot, `t` finish; `t` because foot and finish both begin with f). `gone` counts the problem's holds that were removed (S2). The web decodes with `decodeCardHolds` and draws them over the **wall's hold set**, fetched once per photo with S2's `useHolds`. An id missing from the set (removed after the list loaded) is skipped. A card with `gone > 0` adds `1 hold taken off` / `{n} holds taken off`. A malformed string decodes to `[]` and the card shows no marks. | The list never returns outlines: a page of 24 problems × 60 holds × 16 points would be the 8 ms parse S2 measured. One string per row costs no zod work per hold. 24 × 60 × 38 bytes is 55 KB at worst, about 9 KB for a usual 10-hold problem. | A full-UUID string is bigger than an index into the set; indexes would break when S2 saves reorder holds. |
| Thumbnail | `ProblemThumb` is an `<svg>` 72 × 96 CSS px whose `viewBox` is the problem's hold bounding box (live holds), padded 12% of the photo's shorter side, widened to 3:4, clamped inside the photo (`cardThumb.ts` `thumbBox`). Inside it: one `<image href={url}>` of the full photo, then `ProblemLayer` with `dim` on and `k = 72 / box.width`. It renders only once the card is within 300 px of the viewport (`IntersectionObserver`, one observer per list), a grey box before that. `aria-hidden`. With no photo URL yet or no live holds, the grey box with the grade. | Stōkt cards show the problem; a crop reads at 72 px where the whole wall does not. The same object URL in every `<image>` is decoded once by the browser. `ProblemLayer` is reused as is. | If 24 SVG images jank on an old phone, swap the `<image>` for one shared downscaled canvas bitmap (one file). |
| One photo fetch | `usePhotoUrl` keeps a session cache: a module `Map` of photo id → `{ url, promise }`, at most **3** photos (least recently used revoked). Every caller (wall photo, thumbnails, problem page, setter) shares it, so a session makes **one** network request per photo. A failed fetch is dropped from the cache so `retry` refetches. | Today each call makes its own blob (24 cards would be 24 copies of a 1.5 MB photo). Published photo ids are immutable (S1), draft ids too (bytes written once). It also keeps the photo for offline. | None. |
| Sorts | `new` (published newest first: `published_at DESC, id DESC`), `easy` (`ifnull(grade, 18) ASC, published_at DESC, id DESC`), `hard` (`ifnull(grade, -1) DESC, published_at DESC, id DESC`). **`V?` sorts last in both grade orders.** `SPRAY_BROWSE_SORTS = ['new', 'easy', 'hard'] as const`. Default `new`. `Yours` ignores sort (`updated_at DESC`). | Stōkt's complaint: newest by creation, not publishing. An ungraded project is not "easiest". | None. |
| Recent activity sort | **Not in S4** (Departure). It needs sends, likes and comments, which S5 adds. S5 appends `activity` (and `sends`, `likes`) to `SPRAY_BROWSE_SORTS` with its own columns and partial index; the cursor carries the sort key, so old cursors stay valid. | Before S5 it would equal `new`, which reads as broken. | None. |
| Indexes | Three partial indexes, each `WHERE status = 'published' AND deleted_at IS NULL`: `spray_problems_browse_new (photo_id, published_at DESC, id DESC)`, `spray_problems_browse_easy (photo_id, ifnull(grade, 18), published_at DESC, id DESC)`, `spray_problems_browse_hard (photo_id, ifnull(grade, -1) DESC, published_at DESC, id DESC)`. The query repeats the index's `WHERE` text and expression exactly. A test runs `EXPLAIN QUERY PLAN` on each sort's first page and a cursor page and asserts the plan names its index and has no `USE TEMP B-TREE FOR ORDER BY`. If the planner prefers S3's `spray_problems_photo_idx` and sorts, the builder adds `INDEXED BY <the sort's index>` to that sort's `FROM` (SQLite and D1 accept it) and keeps the test. `Yours` uses S3's `spray_problems_setter_idx`. No setter index: the setter filter reads in-row on one photo (2,000 at most). | D1 Free counts rows read (5 M a day). An unfiltered page reads about 24 rows through an index instead of 2,000. | Each index is one statement in the migration. |
| Keyset cursor | `nextCursor` is base64url of JSON `{ v: 1, s: sort, f: <hash>, k: [keys…], id }`. `k` is `[published_at]` for `new`, `[gradeKey, published_at]` for `easy` / `hard`, `[updated_at]` for `Yours`. `f` is FNV-1a 32 (hex) of `browseKey(photoId, query)` (the canonical filter string: photo id, view, sort, grade range, `V?`, foot, tags sorted, setter, search lowercased). The route parses it with a strict zod schema (integers in range, id matching `ID_SHAPE`), recomputes `f` and refuses a mismatch with 400 `invalid` `reason: 'cursor'`. It is **not signed**: a forged cursor only skips around rows the predicate already lets this viewer see. Comparisons are expanded ORs (`a < ?` or `a = ? AND b < ?` …), never row values with mixed directions. There is no `OFFSET` anywhere. | Opaque, validated and bound to the filter, as the brief asks. A secret-keyed HMAC adds a secret and CPU for no data it protects. | If the owner wants signed cursors, one HMAC with an existing secret. |
| Page size and cap | **24** a page, fixed (`SPRAY_BROWSE_PAGE`); there is no `limit` parameter. The route reads 25 to know if there is more. The web loads the next page on `Show more` (a button, no auto-scroll loading). The list is bounded by S3's 2,000 live problems per photo. | A hard cap the client can't raise. A button is predictable for keyboard and screen-reader users. | None. |
| Total | The first page (no cursor) returns `total`: `count(*)` with the same `WHERE`. Later pages return `total: null`. The filter sheet's apply button shows it (`Show 23 problems`), fetched 300 ms after the last change as the first page of the pending filter (that page is then already cached when applied). The list heading reads `Problems · 23`. | Stōkt's live count with the grade range (§6.3). | A full count reads up to 2,000 problem rows (plus their predicate lookups) a first page. The Task 1 commit records the measured `rows_read`. |
| Grade filter | `gmin`, `gmax` (0..17) and `vq` (1 = include `V?`). Default: all grades and `V?`. With a range set, `V?` is out unless `vq=1`. `gmin > gmax` → 400 `invalid` `reason: 'grade'`. The sheet uses two selects (`From`, `To`, `V0` … `V17`) and a `Include V?` switch. | A spray wall is mostly projects; hiding V? by default once a range is set matches the map filter. | None. |
| Foot-rule filter | `foot` is one of `marked`, `any`, `follow`, `none`, or `p:<presetId>`. A preset key matches `k.foot_rule = ?`. A gym preset matches `k.foot_rule = 'custom' AND k.foot_rule_text = (SELECT label FROM spray_foot_presets WHERE id = ? AND gym_id = <the photo's gym> AND removed_at IS NULL) COLLATE NOCASE`. An unknown or removed preset id gives an empty page, not an error. One foot rule at a time. | Spec S4 fold. Stōkt lacks a foot-rule filter (§6.3). | None. |
| Staff foot-rule presets | **A table per gym, stored on problems as `custom` + the preset's text** (Departure from S3's Rulings, which promised `spray_walls.foot_presets` with `w:<id>` keys). `spray_foot_presets (id, gym_id, label, created_by_staff, created_at, removed_at)`. Staff of the gym add (label 1 to 30 characters, S3's foot-rule text rules: `textProblem('footRule', …)`, `hasLink`, `isClean(…, 'comment')`) and remove (soft). At most **8 live** per gym (`SPRAY_FOOT_PRESETS_MAX`) and **50 rows ever** per gym (`SPRAY_FOOT_PRESET_ROWS_MAX`), both checked inside the insert. A label already live at the gym (case-insensitive) → 409 `name_taken`. Choosing a preset in the setter sends `footRule: { key: 'custom', text: label }`: **S3's schema, create and edit routes are unchanged.** Removing a preset leaves every problem's text as it was; the filter chip disappears. No rename (remove and add). The setter and the filter sheet both read `GET /walls/:id/foot-rules`. | Per gym, as the brief says; a gym has at most two walls and the same rules on both. Storing the text keeps the problem readable forever and needs no change to S3's gates, its idempotent-retry compare or its export. Stōkt's aim (gap check row) is that "Red feet" is spelled one way, which the shared label does. | A climber's own text that matches a preset exactly also matches the filter. That is correct: it is the same rule. |
| Tags filter | `tag` repeated, up to 3 of `SETTER_TAGS`; a problem matches if it has **any** of them (`EXISTS (SELECT 1 FROM json_each(k.tags) WHERE value IN (…))`). | Stōkt's style filter. Any-of keeps a three-tag pick from emptying the list. | One word in the SQL. |
| Setter filter | `setter=<players.id>` (`ID_SHAPE`). Before the list query the route runs `playersSeenBy(db, viewer, [setter])`. If that name is hidden to this viewer (`A climber`) or the setter is gone, the answer is an **empty page** (`items: []`, `total: 0`, `nextCursor: null`), the same as a setter with no problems, so a hidden setter can't be probed. The web reaches it from `More by {name}` on the problem page (only when `setter.userId` is set) and shows it in the filter bar as a removable chip `Set by {name}`. **No setter picker list** (Departure). | The brief and the gap-check row. A picker needs a setters route and names for up to hundreds of players; the link is how Stōkt users mostly get there. | A picker is one route later if the owner wants it. |
| Search | `q`: trimmed, NFKC, 1 to 40 characters, control and format characters refused (400 `invalid` `reason: 'search'`). Matched as `instr(lower(k.name), ?) > 0` with the value lowercased in JS. **Not `LIKE`**: D1 caps a `LIKE`/`GLOB` pattern at 50 bytes (the builder confirms on the D1 limits page), which 40 multi-byte characters plus wildcards would pass, and the local SQLite fixture would not show it; `instr` also needs no wildcard escaping. SQLite's `lower` folds ASCII only, so `É` matches only `É`. | Name search on at most 2,000 rows of one photo; no index is worth it. | Unicode case folding needs a stored folded column later. |
| Unsent, liked, saved, sent, hold filters | **Not in S4** (Departure). Unsent, sent and liked need S5's sends and likes; saved needs S7. "Problems using this hold" uses the same query as S6's removed-hold warning (`spray_problem_holds_hold_idx`) and lands there. New filters are new query keys, so S4's cards and cursors need no change. | Spec row S4 lists unsent and liked; they can't exist before the data. | None. |
| Try-me example problem | **Not in S4** (Departure). It needs a real wall's holds and a problem the owner approves. | The fold item is content, not code. | None. |
| Remembered filters | Per wall in `localStorage` key `vekt.spray.browse.<wallId>`: view, sort, grade range, `vq`, foot, tags. **Not** search text or setter (both are per visit). Read and written through `try` (blocked storage still works for the visit), as `filters/climbFilter.ts`. A stored foot preset id or tag that no longer exists is dropped on read. | Stōkt complaint "filters reset between sessions" (§6.3, gap check). | None. |
| Previous and next | The order is the **list the climber came from**. A card link is `/spray/problem/<id>?list=<browseKey>` (search param, validated by the route as a string of at most 400 characters). The problem page reads that list from the TanStack Query cache (`useInfiniteQuery` with the same key). If it isn't cached (a reload), it turns the param back into a filter with `parseBrowseKey` and fetches that filter's first page; an invalid param means no arrows. `Previous` / `Next` step through the loaded pages; at the last loaded item with a `nextCursor`, `Next` fetches the next page first. With no `list` param (a shared link), or when the id isn't in the loaded pages, there are no arrows. Buttons only: the arrow keys stay with the photo viewer's pan. | Stōkt's arrows follow the list you're in. A shared link has no list to follow. | None. |
| Placeholder on step | While `GET /problems/:id` loads, the page draws from the card (name, grade, foot rule, setter) and the photo's hold set (`useHolds`) through `placeholderData`. Description, tags, actions and removed holds appear when the detail arrives. | Stepping feels instant, and works offline for any card in the loaded list. | None. |
| Offline | **In-session**: what was loaded stays usable while the app is open. Spray queries (`wall`, `holds`, `browse`, `problem`, `foot-rules`) use `gcTime: 24 h`. `SprayWallView` and `ProblemViewView` render cached data when offline, with `You're offline. Showing what was loaded earlier.` A filter or page that was never loaded shows `You're offline. These problems need a connection.` The photo stays in `usePhotoUrl`'s session cache. The problem page is a lazy route chunk and `sw.js` caches nothing, so `ProblemBrowser` **preloads that chunk** (`import('./ProblemView')`, once, when the list first renders) and the hold set for the photo; a card opened offline then draws from the placeholder (card plus hold set) even if that problem was never opened. **Across app restarts: not in S4** (Departure): it needs a per-player `idb` copy of the wall, photo bytes, hold set, list and problems, cleared on sign-out and on block changes. The service worker is not touched: it has no fetch handler, on purpose. | Meets the done-when ("after one load") inside a running app without a persistence layer the app doesn't have for climbs either. Block or hide changes made while offline show only after reconnecting. | A follow-up item (S4b) adds the `idb` copy if the owner wants a cold start offline. |
| Gym-row count | `problemCount` per wall: a subquery in S1's existing walls statement, counting **the current photo's published, not-hidden problems that pass `problemVisibleSql` for this viewer** (staff flag from the route's existing `staffAt`). It adds no statement. Hidden problems are left out even for staff. It lives on a list-only schema `SprayWallListItemSchema = SprayWallSchema.extend({ problemCount })`, so S1's other routes and `SprayWallSchema` are unchanged. The row reads `{name} · {angle}° · {n} problems` (`1 problem`, and `No problems yet` at 0); a draft wall reads `· Draft` as now. | Per viewer, so the number matches the list the climber will open. | None. |
| Card wording and look | One row per card: the thumbnail, then `name` (16 px, one line, ellipsis), `V4 · Marked feet only` (the grade is text, plus a 4 px stripe in the grade's existing ramp colour as a second cue), then `{setter name} · {date}` (`Set by A climber` when anonymous; date as `12 Dec`, with the year when not this year). `Yours` adds `Draft` or `Hidden by the gym`. No likes, sends or tick until S5 (Departure). Remix Line icons only where they already exist (filter). | Stōkt card (store shot 07) minus what S5 owns; the Strava pass look. | None. |
| Layout | The list sits under the photo on the wall page (as S3's `Your problems` did), not in a sheet over a full-screen photo (§6.8): the page already scrolls, and a sheet over a pannable photo fights the pinch zoom. | Smaller change, same content. | The Paper design pass can move it into a sheet. |
| D1 limits | Browse: auth (about 3) + photo and wall (1) + `staffAt` (up to 3) + setter check (`playersSeenBy`, 3, only with `setter`) + list (1) + total (1, first page) + setter names (`playersSeenBy` for the page's distinct setters, at most 24 ids, one chunk: 3) = **≤ 15** statements. Bound parameters ≤ 20 (tag list at most 3). Statement text under 4 KB. Foot-rules GET ≤ 6, POST ≤ 8, DELETE ≤ 8. The tests count statements. The builder checks the current D1 Free limits in the Cloudflare docs. | Free plan (50 queries an invocation, 100 bound parameters, 100 KB statements). | Changing one constant. |
| CPU | The route does no JSON parsing of holds: `holds` is passed through as a string, and the page goes through `SprayProblemPageSchema.parse` (24 small objects). A test times 24 cards with 60 holds each through the route's build-and-parse and asserts under 2 ms. | Workers Free has 10 ms; S2's parse used about 8 ms. | None. |
| Caching | Every new route sends `Cache-Control: private, no-store` and `Vary: Cookie` (S3's `begin`), errors included. | As S1 to S3. | None. |
| Game-free and 18+ | Every route calls `requirePlayer`. No XP, level, division, territory, ink, crown, scout or bounty, and nothing reads `gameOn`. | Owner. | None. |
| Forward fit (S5 to S11) | S5: card fields `sends`, `likes`, `sentByMe` and sorts `activity`, `sends`, `likes`, and filters `unsent`, `sent`, `liked` are additions to `SprayProblemCardSchema`, `SPRAY_BROWSE_SORTS` and the query schema (the web and worker ship together with `npm run deploy`); its counts become columns with their own partial indexes. S6: `/photos/:id/problems` already serves an old photo; the hold filter joins its warning query. S7: `list=<id>` becomes another filter; benchmarks sort first through a new sort key. S8: mirrored problems are problems with `mirror_of`, listed like any other. S9: a comp's hidden problems have a status other than `published`, so they never list. S10, S11: no change. | The owner asked that each S item need no rework later. | None. |

## Departures from the spec row and brief (for the owner)

| Spec or brief says | S4 does | Where it goes |
|---|---|---|
| Filters: unsent, liked (spec S4 row); sent, saved, a hold (§6.3, §6.9) | Grade range, foot rule, tags, setter, search, `Yours`. | Unsent, sent, liked: **S5**. Saved: **S7**. A hold: **S6**. |
| Sort by most recent activity (brief) | Newest, easiest first, hardest first. | **S5** adds `activity`, `sends`, `likes`. |
| Cards with likes, sends and a sent tick (§6.3) | Name, grade, foot rule, setter, date, thumbnail. | **S5**. |
| Cached for offline; done-when "browse in airplane mode after one load" | Works with no connection while the app stays open. Not after the app is closed and reopened offline. | **S4b** (an `idb` copy per player), if the owner wants it. |
| A setter filter (§6.3, brief) | Reached from `More by {name}` on a problem, shown as a removable chip; no picker of all setters. | A picker later if asked. |
| Staff foot-rule presets as `spray_walls.foot_presets` with `w:<id>` keys (S3 Rulings) | A per-gym table; a chosen preset is stored as the problem's own text. | Owner veto possible. |
| Browse lists non-hidden problems (brief) | `All` leaves hidden problems out for climbers, but shows them to their setter and that gym's staff, marked `Hidden by the gym` (the problem page's rule, reused as is). | Owner veto: one `AND k.hidden_at IS NULL` in `All`. |
| A try-me example problem on a new wall (S4 fold) | Not built. | When the real SST walls have holds and the owner picks a problem. |
| The list in a sheet over a full-screen photo (§6.8) | The list under the photo on the wall page. | The Paper design pass. |
| Fullscreen problem view (§6.3, §6.9) | Not added; S3's pinch and zoom buttons stay. | The design pass. |

## Global Constraints

- **Done when** (spec S4): problems browse in airplane mode after one load. The check is in Task 3:
  - In the Android emulator at phone size, as a local non-staff player, open a published SST spray wall with at least 30 published problems (seeded locally) → the list loads its first page; scroll and `Show more` once.
  - `adb shell cmd connectivity airplane-mode enable` without closing the app.
  - Search `crimp` (typed once while online), open a card that was never opened before (the problem page chunk was preloaded by the list), step through 3 problems with `Next`, go back to the wall page: the list, thumbnails, photo and marks still show, with the offline line. A filter never loaded shows its offline line.
  - Airplane mode off; the list refreshes on reconnect.
  - Then relaunch the app offline and record what shows (the expected `You're offline` state, per the Departure).
- **Only S4 files plus these limits on existing files:**
  - `apps/worker/src/spray/problems.ts`: `problemVisibleSql` exported and used by `problemFor`. Nothing else.
  - `apps/worker/src/spray/routes.ts`: the walls list statement gains the `problemCount` subquery and parses with `SprayWallListSchema` (now with list items). Nothing else.
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', sprayBrowseRoutes)` after S3's.
  - `apps/worker/src/db/schema.ts`: mirror `spray_foot_presets`.
  - `packages/shared/src/index.ts`: `export * from './sprayBrowse';`.
  - `packages/shared/src/spray.ts`: `SprayWallListItemSchema` and its use in `SprayWallListSchema`. Nothing else.
  - `apps/web/src/spray/`: `usePhotoUrl.ts`, `SprayWallScreen.tsx`, `ProblemView.tsx`, `ProblemSetter.tsx`, `problemForm.ts`, `SprayWallLinks.tsx`, `copy.ts`, `useSpray.ts`, `useHolds.ts`, `useProblems.ts`, `problemsApi.ts` and their tests. `MyProblems.tsx` and `MyProblems.test.tsx` deleted.
  - `apps/web/src/router.tsx`: `validateSearch` on `/spray/problem/$problemId` for `list`.
- **Off limits:** `apps/web/src/setter/` and `apps/worker/src/setter/` (imports only, as S3's `setter/tags`), `apps/web/src/design/` (import only), `map/*`, `screens/Map.tsx`, `routes/gym.ts`, `routes/gymPage.ts`, `spray/holds.ts`, `HoldEditor.tsx`, `HoldLayer.tsx`, `ProblemLayer.tsx` (reused unchanged), `gesture.ts`, `public/sw.js`, and the props of `Sheet`, `Segmented` and `Frame`.
- **No email or staff id** in any response. The only player ids are `setter.userId` (as S3) and none for a hidden or gone setter. A test greps raw bodies.
- **Constants** in `packages/shared/src/sprayBrowse.ts`: `SPRAY_BROWSE_PAGE = 24`, `SPRAY_BROWSE_SORTS = ['new', 'easy', 'hard'] as const`, `SPRAY_SEARCH_MAX = 40`, `SPRAY_BROWSE_TAGS_MAX = 3`, `SPRAY_FOOT_PRESETS_MAX = 8`, `SPRAY_FOOT_PRESET_ROWS_MAX = 50`, `SPRAY_LIST_PARAM_MAX = 400`. On the web: `THUMB_W = 72`, `THUMB_H = 96`, `THUMB_PAD = 0.12`, `PHOTO_CACHE_MAX = 3`, `COUNT_DEBOUNCE_MS = 300`, `SPRAY_GC_MS = 86_400_000`.
- **Layout and wording:**
  - 390 px first; desktop is the same column at `max-w-xl`.
  - Every control at least 44 px (`min-h-11 min-w-11`); a card is one link at least 96 px tall.
  - Inset focus rings: `outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg` (`chipStyle.ts` `FOCUS_RING`).
  - Plain wording: no AI one-liners, no "due", "overdue" or "days left". Exact strings are in Task 2.
  - Reduce-motion: the thumbnail fade-in (120 ms) runs only under `motion-safe:`; nothing else animates beyond the existing `Sheet`.
  - Colour is never the only cue: the grade is text beside its stripe; role marks keep S3's shapes and letters.
- **Accessibility:** the list is a `<ul aria-labelledby="problems-h">` of `<li>`, each holding one `<a>` whose accessible name is `{name}, {grade}, {foot rule}, set by {setter}` (plus `, draft` / `, hidden by the gym`). The thumbnail is `aria-hidden`. The count and loading state sit in a `role="status"` line. `Show more` is a button that moves focus to the first new card. The filter sheet is the existing `Sheet` (focus trap and Escape). `All` / `Yours` is the existing `Segmented`. `Previous` / `Next` are buttons named `Previous problem` / `Next problem`, disabled (not hidden) at the ends of the loaded list.
- **Migration:** `0076_spray_browse.sql` is additive. Remote D1 needs the owner's yes, and it must be applied after 0073 to 0075, **before** the worker that reads it is deployed.
- **Test runs** rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/spray-browse.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first.
- People: S is staff at SST, P and Q are non-staff players, M is staff at Memorial only, X is suspended. Q's crew does not include P.
- `w` is a published SST wall with current photo `p2` and older published photo `p1`; `v` is a second SST wall. On `p2`: P's published problems `a` (V2, `marked`, tag `holds-crimp`, 10 holds), `b` (V5, custom text `Red feet`), `c` (V?, `none`), `d` (V5, published later than `b`), P's draft `dr`, Q's published `q1` (V3), S-hidden `hp` (P's), held `mh` (three reports), `del` (deleted). `old` is on `p1`. A seeded run adds 60 more published problems with spread grades and times.

1. **Shared rules** (Task 1, `sprayBrowse.test.ts`).
   - `SprayBrowseQuerySchema`: `sort=fresh` → error; `gmin=-1`, `gmax=18`, `gmin=3.5` → error; 4 `tag`s or a tag outside `SETTER_TAGS` → error; `q` of 41 characters, `''` after trim, or with `‮` → error; `foot=p:<non-id>` → error; `setter` not matching `ID_SHAPE` → error; unknown keys ignored.
   - `browseKey` is the same for the same filter in any key order and with tags in any order, and differs when any one field changes (photo, view, sort, each grade bound, `vq`, foot, a tag, setter, `q`). `q` is lowercased in the key.
   - `parseBrowseKey(browseKey(photo, q))` round-trips for every field, including a `q` containing `&`, `=`, `,`, `%` and `#`; a key over 400 characters, a bad photo id or an invalid field → null.
   - `encodeCursor` / `decodeCursor` round-trip; a cursor with an extra key, a non-integer key, a bad id or a wrong `v` → null; any byte flipped in the base64 → null or a different `f`.
   - `decodeCardHolds('sA,hB,fC,tD')` → four `{ h, r }` in order; `''` → `[]`; `'xA'`, `'s'`, `'sA,,hB'` → `[]` (malformed as a whole).
   - `SprayProblemPageSchema` refuses an extra key on a card.
   - `FootPresetCreateSchema`: label `''`, 31 characters, `see www.x` (link), `‮x` → error; `Red feet` → ok, trimmed.
2. **Visibility parity** (Task 1, `spray-browse-route.test.ts`).
   - For each of P, Q, S, M and each problem above on `p2`: the problem is in `All` **exactly when** `GET /api/spray/problems/:id` is 200 **and** it is published. Run it as one table-driven test, plus after Q blocks P (P's problems leave Q's list, Q's leave P's), after Q reports `a` (only Q loses it), and after `mh`'s hold resolves (it comes back).
   - `hp` is in S's `All` and P's `All` with `hidden: true`; not in Q's or M's.
   - `dr` and `del` are never in `All`. `dr` is in P's `Yours` with `status: 'draft'`; not in anyone else's `Yours`.
   - S3's `spray-problems-route.test.ts` passes unchanged after `problemFor` uses `problemVisibleSql`.
3. **Photo and wall gate** (Task 1).
   - `/photos/<p2>/problems` → 200 for P. `/photos/<p1>/problems` → 200 with `old` only. A draft (unpublished) photo → 404 for P and for S. A discarded photo, a retired wall, an unknown id and a 65-character id → 404 with byte-equal bodies (the last without a query). M on an SST draft wall → 404.
   - Signed out → 401. Profile unfinished → 403 `profile_incomplete`. X (suspended) → 200 (reading is allowed).
4. **Sort, keyset and cap** (Task 1).
   - With the seeded 64 published problems: walk `new`, `easy` and `hard` page by page; the concatenation equals one `ORDER BY` of all of them; no duplicates and none missing; each page has 24 except the last; `nextCursor` is null on the last.
   - `V?` problems come last in both `easy` and `hard`. Two problems with the same grade and `published_at` are ordered by id and never repeat across a page boundary.
   - A problem published between page 1 and page 2 under `new` does not shift page 2 (it is before the cursor).
   - `limit=100` in the query is ignored (24 come back).
   - A cursor from a `new` list sent with `sort=easy`, with another `q`, with another tag, or for `p1` → 400 `invalid` `reason: 'cursor'`. A garbled cursor → the same 400.
   - `total` on the first page equals the number of rows the walk returned; later pages send `total: null`.
   - `EXPLAIN QUERY PLAN` for each sort, first page and cursor page, names `spray_problems_browse_new` / `_easy` / `_hard` and has no `USE TEMP B-TREE FOR ORDER BY`.
5. **Filters** (Task 1).
   - `gmin=5&gmax=5` → `b`, `d`. `gmin=5&gmax=5&vq=1` → `b`, `d`, `c`. `gmin=6&gmax=2` → 400 `reason: 'grade'`.
   - `foot=none` → `c`. `foot=marked` → `a` and the seeded `marked` ones. With S's preset `Red feet`: `foot=p:<id>` → `b` (and a problem with custom `red feet` matches too). After S removes the preset → `foot=p:<id>` → empty 200, and `b` still reads `Red feet` on its page. A Memorial preset id at SST → empty.
   - `tag=holds-crimp` → `a`. Two tags → any-of.
   - `q=crim` and `q=CRIM` → problems named with `crim`; `q=50%` matches only a literal `50%`, `q=_` only a literal underscore (no wildcards). A 40-character `q` of 3-byte characters (120 bytes) → 200 (no pattern-length error).
   - `setter=<P>` for Q → P's published problems. P's name hidden by moderation → Q gets an empty page with `total: 0`, byte-equal to `setter=<random id>`. P deleted (account) → empty. `setter=<Q>` for P while P blocks Q → empty.
   - `mine=1` for P → `a`, `b`, `c`, `d`, `dr`, `hp` on `p2`, ordered by `updated_at DESC`; with `gmin=5&gmax=5` → `b`, `d`.
6. **Cards** (Task 1).
   - `a`'s card: `holds` decodes to its 10 live holds with the right roles; `gone: 0`. After an S2 save removes one of `a`'s holds → 9 in `holds`, `gone: 1`. After S2's undo save → 10 and `0`.
   - Setter names: P's card for Q reads P's display name with `userId`; with P's name hidden → `{ userId: null, name: 'A climber' }`; P purged → `setter: null`. A page with 24 problems by 24 setters makes one `playersSeenBy` call (statement count).
   - `own: true` only on the caller's cards. No card has `description` or `points`.
   - No raw body contains an email or a staff id. `SprayProblemPageSchema.parse` succeeds on every 200 body.
7. **Foot-rule presets** (Task 1, `spray-foot-presets-route.test.ts`).
   - S `POST /walls/<w>/foot-rules { label: 'Red feet' }` → 201 `{ id, label }`. Again with `red feet` → 409 `name_taken`. M → 403 `not_staff`, stream never pulled. P → 403. X (suspended staff) → 403 `suspended`, stream never pulled.
   - The 9th live preset → 409 `preset_limit`. After 50 rows ever (seeded, 42 removed) → 429 `rate_limited` `limit: 'presets'`. A label with a link → 400 `reason: 'link'`. A slur (S1's `SLUR`) → 400 `text_not_allowed`, body without the word.
   - `GET /walls/<w>/foot-rules` for P → `{ canEdit: false, presets: [...] }`; for S → `canEdit: true`; the same list from `v` (same gym). A draft wall → 404 for P.
   - S `DELETE /foot-rules/<id>` → 204, row kept with `removed_at`; again → 404. M → 403. After removal the label can be added again.
8. **Gym row and statement budget** (Task 1, appended to `spray-route.test.ts`).
   - The walls list gives `w` `problemCount` equal to Q's `All` `total` on `p2` with no filter, and after Q blocks P it drops by P's count. Hidden `hp` is not counted even for S. A draft wall for S → its count is 0 (no current published photo).
   - Statement counts (wrap `DB.prepare`): browse first page with `setter` ≤ 15, cursor page ≤ 12, walls list unchanged from S1's count, foot-rules routes ≤ 8. For `rows_read`: the `EXPLAIN QUERY PLAN` assertions (Review Focus 4) bound the scan on `spray_problems`; the per-row hold and visibility subqueries add reads per listed row. Record `meta.rows_read` for a first page and a cursor page when the fixture exposes it (write "not exposed" otherwise); no bound is asserted on it. Record all numbers in the Task 1 commit body.
9. **Pure web logic** (Task 2, Vitest, no DOM).
   - `browseFilter.ts`: `readBrowse` / `writeBrowse` round-trip; blocked storage → defaults; a stored unknown preset id or tag is dropped against the given options; search and setter are never stored; `activeCount` counts grade range, foot, tags, setter.
   - `cardThumb.ts` `thumbBox(holds, photo)`: padded 12% of the shorter side, widened to 3:4, clamped inside the photo, at least the padding square for a single tiny hold; no holds → null.
   - `problemNav.ts` `neighbours(pages, id)` → `{ prev, next, needsMore }`; first item has no `prev`; last loaded item with a cursor → `needsMore: true`; an id not in the pages → null.
   - `usePhotoUrl` cache (tested through its module functions): two callers for one id make one fetch; a 4th photo revokes the least recently used URL; a failed fetch is dropped and `retry` fetches again.
   - `browseCopy.ts`: every exact string and plural.
10. **Screens** (Task 2, `renderToStaticMarkup`).
    - The wall page shows `Problems` with `All` / `Yours`, the search field, `Sort`, `Filters`, and cards; `Your problems` (S3) is gone.
    - Each state: loading, error with `Try again`, empty wall (`No problems on this wall yet.` + `Set a problem`), no matches (`No problems match these filters.` + `Clear filters`), empty `Yours`, offline with cache, offline without.
    - A card's link `href` is `/spray/problem/<id>?list=<browseKey>`, its accessible name is as in Global Constraints, the thumbnail is `aria-hidden`, a draft in `Yours` says `Draft`.
    - The filter sheet has `From`, `To`, `Include V?`, foot rule chips (4 presets plus the gym's), up to 3 style chips (the 4th disabled with `3 styles at most.`), and the apply button `Show {n} problems`.
    - The problem page shows `Previous problem` / `Next problem` only with a `list` param and the id in it; `More by {name}` only when `setter.userId` is set.
    - The setter's foot-rule group lists the gym presets after the four built-ins.
    - The gym sheet row reads `Steep · 40° · 12 problems`, `· 1 problem`, `· No problems yet`.
    - Staff see `Foot rules for this gym` with `Add` and a `Remove` per preset; others don't.
    - Every button and link has `min-h-11` and the focus classes.

**Also checked** (Task 1 unless noted):
- The same browse with `GAME_OFF_GYMS='*'` and `''` → equal bodies. No game words in any body.
- `spray-route.test.ts`, `spray-holds-route.test.ts`, `spray-problems-route.test.ts`, `reports.test.ts`, `purge.test.ts`, `export-route.test.ts`, `blocks.test.ts` and `game-off-guards.test.ts` pass, unchanged apart from the appended walls-list cases.
- CPU: building and parsing a 24-card page with 60 holds each under 2 ms (median of 20 runs, logged).
- `git diff --stat` shows nothing under `setter/`, `design/`, `map/`, `public/`, and only the listed lines in `problems.ts`, `routes.ts`, `spray.ts` and `index.ts`.

---

### Task 1: Browse route, foot-rule presets, gym-row count (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0076_spray_browse.sql`
  - `packages/shared/src/sprayBrowse.ts`, `packages/shared/src/sprayBrowse.test.ts`
  - `apps/worker/src/spray/browse.ts`
  - `apps/worker/test/spray-browse-route.test.ts`, `apps/worker/test/spray-foot-presets-route.test.ts`
- Modify (limits in Global Constraints):
  - `apps/worker/src/spray/problems.ts`, `apps/worker/src/spray/routes.ts`, `apps/worker/src/index.ts`, `apps/worker/src/db/schema.ts`
  - `packages/shared/src/index.ts`, `packages/shared/src/spray.ts`
  - `apps/worker/test/spray-route.test.ts` (appended cases), `apps/worker/test/spray-problems-route.test.ts` (`export` on helpers only)

**Interfaces:**
- Migration (exact):
  ```sql
  -- S4: staff foot-rule presets, one list per gym (both spray walls share it). A problem that uses one stores it as its own
  -- custom text (foot_rule = 'custom'), so removing a preset never changes a problem. No player ids: created_by_staff is
  -- the setter_staff row, NULL for an app owner.
  CREATE TABLE `spray_foot_presets` (
  	`id` text PRIMARY KEY NOT NULL,
  	`gym_id` text NOT NULL,
  	`label` text NOT NULL,
  	`created_by_staff` text,
  	`created_at` integer NOT NULL,
  	`removed_at` integer
  );--> statement-breakpoint
  CREATE UNIQUE INDEX `spray_foot_presets_label_uq` ON `spray_foot_presets` (`gym_id`, lower(`label`)) WHERE `removed_at` IS NULL;--> statement-breakpoint
  CREATE INDEX `spray_foot_presets_gym_idx` ON `spray_foot_presets` (`gym_id`, `created_at`);--> statement-breakpoint
  -- S4: browse sorts. Partial on what the list can show; the browse query repeats this WHERE and each expression exactly.
  CREATE INDEX `spray_problems_browse_new` ON `spray_problems` (`photo_id`, `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;--> statement-breakpoint
  CREATE INDEX `spray_problems_browse_easy` ON `spray_problems` (`photo_id`, ifnull(`grade`, 18), `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;--> statement-breakpoint
  CREATE INDEX `spray_problems_browse_hard` ON `spray_problems` (`photo_id`, ifnull(`grade`, -1) DESC, `published_at` DESC, `id` DESC) WHERE `status` = 'published' AND `deleted_at` IS NULL;
  ```
- `packages/shared/src/sprayBrowse.ts` (signatures):
  ```ts
  export const SPRAY_BROWSE_PAGE = 24;
  export const SPRAY_BROWSE_SORTS = ['new', 'easy', 'hard'] as const;
  export type SprayBrowseSort = (typeof SPRAY_BROWSE_SORTS)[number];
  export const SPRAY_SEARCH_MAX = 40, SPRAY_BROWSE_TAGS_MAX = 3, SPRAY_FOOT_PRESETS_MAX = 8, SPRAY_FOOT_PRESET_ROWS_MAX = 50, SPRAY_LIST_PARAM_MAX = 400;
  export type SprayBrowseQuery = {
    view: 'all' | 'mine'; sort: SprayBrowseSort; gmin: number | null; gmax: number | null; vq: boolean;
    foot: keyof typeof SPRAY_FOOT_RULES | `p:${string}` | null; tags: string[]; setter: string | null; q: string | null; cursor: string | null;
  };
  export const SprayBrowseQuerySchema;            // from URLSearchParams entries (tag repeated); defaults as Rulings
  export function browseKey(photoId: string, q: Omit<SprayBrowseQuery, 'cursor'>): string;   // canonical, stable order; URLSearchParams text, so separators inside q are escaped
  export function parseBrowseKey(key: string): { photoId: string; query: Omit<SprayBrowseQuery, 'cursor'> } | null;   // the inverse, through SprayBrowseQuerySchema; null when invalid or over SPRAY_LIST_PARAM_MAX
  export const browseParams: (q: Omit<SprayBrowseQuery, 'cursor'>, cursor?: string | null) => URLSearchParams;
  export type BrowseCursor = { v: 1; s: SprayBrowseSort | 'mine'; f: string; k: number[]; id: string };
  export function encodeCursor(c: BrowseCursor): string;   // base64url JSON
  export function decodeCursor(s: string): BrowseCursor | null;
  export const filterHash: (key: string) => string;        // FNV-1a 32, hex
  export type CardHold = { h: string; r: SprayRole };
  export function decodeCardHolds(s: string): CardHold[]; // [] when any part is malformed
  export const SprayProblemCardSchema;   // strict, fields as Rulings
  export const SprayProblemPageSchema;   // strict { items: Card[] (≤ 24), nextCursor: string | null, total: number | null }
  export const FootPresetCreateSchema;   // strict { label } with S3's foot-rule text rules
  export const SprayFootPresetsSchema;   // strict { canEdit: boolean, presets: { id, label }[] }
  export type SprayProblemCard, SprayProblemPage, SprayFootPresets;
  ```
  `encodeCardHolds` lives only in SQL (`group_concat`); the decoder is the contract and is tested with strings the SQL produces.
- `packages/shared/src/spray.ts`: `export const SprayWallListItemSchema = SprayWallSchema.extend({ problemCount: z.number().int().min(0) });` and `SprayWallListSchema.walls` becomes `z.array(SprayWallListItemSchema).max(SPRAY_WALLS_PER_GYM)`. Type `SprayWallListItem`.
- `apps/worker/src/spray/problems.ts`:
  ```ts
  /** S3's visibility rule for a problem row `k` joined to its wall `w` and photo `p` (the text uses all three). `viewer` and `staff` are SQL placeholders (staff is 0/1). */
  export const problemVisibleSql: (viewer: string, staff: string) => string;
  ```
  `problemFor`'s query becomes `WHERE k.id = ?1 AND ${problemVisibleSql('?2', '?3')}` with the same binds. Nothing else in the file changes.
- `apps/worker/src/spray/browse.ts`:
  - Header comment: S4 browse and foot-rule presets; who reads what; keyset with an unsigned, validated, filter-bound cursor; game-free.
  - `photoFor(c, photoId): Promise<{ photoId; wallId; gymId; staff: boolean } | Response>`: `ID_SHAPE`, one read of the photo with its wall (published photo, not discarded, wall not retired), then `staffAt` for the `staff` flag (and to gate a wall that is in draft). Every miss is the same 404.
  - **`GET /photos/:id/problems`**, in this order:
    1. `begin(c)` (exported from `problems.ts` if needed, or a local copy of the two headers), `requirePlayer`.
    2. `photoFor`.
    3. `SprayBrowseQuerySchema.safeParse(Object.fromEntries` with `tag` gathered by `c.req.queries('tag')`) → 400 `invalid` with `reason` `shape`, `grade` or `search`.
    4. With a cursor: `decodeCursor`, check `v`, `s` against the query's sort (or `mine`), and `f === filterHash(browseKey(photoId, query))` → else 400 `reason: 'cursor'`.
    5. With `setter`: `playersSeenBy(db, player.id, [setter])`; hidden name or missing → the empty page.
    6. One list statement:
       ```sql
       SELECT k.id, k.name, k.grade, k.foot_rule, k.foot_rule_text, k.tags, k.status, k.hidden_at IS NOT NULL AS hidden,
              k.setter_id, k.published_at, k.updated_at, <setter_gone as PROBLEM_COLUMNS>,
              (SELECT group_concat(CASE ph.role WHEN 'start' THEN 's' WHEN 'hand' THEN 'h' WHEN 'foot' THEN 'f' ELSE 't' END || ph.hold_id, ',')
                 FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = k.id AND h.removed_at IS NULL) AS holds,
              (SELECT count(*) FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = k.id AND h.removed_at IS NOT NULL) AS gone
       FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
       WHERE k.photo_id = ?1 AND <view: k.status = 'published' AND k.deleted_at IS NULL | k.setter_id = ?2 AND k.deleted_at IS NULL>
         AND ${problemVisibleSql('?2', '?3')}
         AND <grade, foot, tags, setter, q clauses, each only when set>
         AND <keyset clause for the sort, only with a cursor>
       ORDER BY <the sort's index order> LIMIT 25
       ```
       (Bind numbering is illustrative. Only fixed SQL fragments are joined; every value is bound.)
    7. First page only: the same `FROM` / `WHERE` as `SELECT count(*)`.
    8. Setter names: one `playersSeenBy` for the page's distinct setter ids (not the caller's own), mapped as S3's `setterOf` (hidden → `{ userId: null, name: 'A climber' }`, gone → null, own → the caller's name).
    9. `SprayProblemPageSchema.parse`, `nextCursor` from the 24th row when a 25th came back.
  - **`GET /walls/:id/foot-rules`**: `requirePlayer`; the wall (a draft wall needs `staffAt`); `SELECT id, label FROM spray_foot_presets WHERE gym_id = ? AND removed_at IS NULL ORDER BY created_at, id`; `canEdit` from `staffAt`.
  - **`POST /walls/:id/foot-rules`**: `requirePlayer`, the wall, `staffAt` else 403 `not_staff`, `refuseIfSuspended` (both before the body), the body (1 KiB cap, S1's `readImageBody`), `FootPresetCreateSchema`, `hasLink` → `reason: 'link'`, `isClean` → `text_not_allowed`. One statement:
    ```sql
    INSERT INTO spray_foot_presets (id, gym_id, label, created_by_staff, created_at)
    SELECT ?1, ?2, ?3, ?4, ?5
    WHERE (SELECT count(*) FROM spray_foot_presets WHERE gym_id = ?2 AND removed_at IS NULL) < ?6
      AND (SELECT count(*) FROM spray_foot_presets WHERE gym_id = ?2) < ?7
    ```
    A unique violation → 409 `name_taken`. `changes === 0` → one read: live count at the cap → 409 `preset_limit`, else 429 `rate_limited` `limit: 'presets'`. 201 `{ id, label }`.
  - **`DELETE /foot-rules/:id`**: `requirePlayer`; one read of `gym_id` (live rows only, else 404); `staffAt` else 403; `refuseIfSuspended`; `UPDATE … SET removed_at = ? WHERE id = ? AND removed_at IS NULL`; 204.
- `apps/worker/src/spray/routes.ts` walls list: the statement binds the viewer and staff flag and adds
  `(SELECT count(*) FROM spray_problems k JOIN spray_wall_photos p ON p.id = k.photo_id WHERE k.wall_id = w.id AND k.photo_id = w.current_photo_id AND k.status = 'published' AND k.deleted_at IS NULL AND k.hidden_at IS NULL AND ${problemVisibleSql('?3', '?2')}) AS problem_count`
  The predicate reads `w.status` and `p.discarded_at`: `w` is the outer wall row (the same wall, correlated) and `p` is joined inside, so the fragment's aliases resolve. `toWall` stays; the list maps `{ ...toWall(r), problemCount: r.problem_count }`.

- [ ] **Step 1: Failing tests (RED).**
  - `sprayBrowse.test.ts`: Review Focus 1.
  - `spray-browse-route.test.ts`: reuse S2 and S3 helpers (`player`, `staff`, `mkWall`, `photoUp`, `publish`, `putHolds`, `rings`, `count`, and S3's `postProblem`), exporting them if needed. A `seedProblems(photoId, n, { grades, times })` helper inserts published problems with SQL. Cover Review Focus 2 to 6 and 8, plus "Also checked".
  - `spray-foot-presets-route.test.ts`: Review Focus 7, with S2's streamed-body helper for the "never pulled" checks.
  - Appended walls-list cases in `spray-route.test.ts`.
- [ ] **Step 2: Run and confirm RED for the right reasons** (no table, no route, no field):
  - `npx vitest run --root apps/worker --maxWorkers=2 test/spray-browse-route.test.ts test/spray-foot-presets-route.test.ts test/spray-route.test.ts`
  - `npx vitest run --root packages/shared`
- [ ] **Step 3: Implement** the migration, the schema mirror, the shared file, `problemVisibleSql`, `browse.ts`, the mount and the walls-list subquery.
- [ ] **Step 4: Green.**
  - The worker suite, the shared suite and `npm run typecheck`.
  - These pass unchanged: `spray-holds-route.test.ts`, `spray-problems-route.test.ts`, `spray-image.test.ts`, `reports.test.ts`, `purge.test.ts`, `export-route.test.ts`, `blocks.test.ts`, `game-off-guards.test.ts`.
- [ ] **Step 5: Commit** `feat(spray): browse problems, foot-rule presets, wall counts (S4)`. Put the measured statement counts, `rows_read` (or "not exposed") and the CPU number in the body.

---

### Task 2: Problem list, filters, thumbnails, previous and next (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `browseFilter.ts`, `browseFilter.test.ts`
  - `cardThumb.ts`, `cardThumb.test.ts`
  - `problemNav.ts`, `problemNav.test.ts`
  - `browseApi.ts` (keys `sprayBrowseKey(photoId, key)`, `sprayFootRulesKey(wallId)`; `fetchBrowsePage`, `fetchFootRules`, `addFootRule`, `removeFootRule`; errors carry `code` and `reason`)
  - `useBrowse.ts` (`useBrowse(photoId, query)` with `useInfiniteQuery`; `useBrowseCount(photoId, pending)` debounced; `useFootRules(wallId)`; `useFootRuleActions()`)
  - `browseCopy.ts`, `browseCopy.test.ts`
  - `ProblemThumb.tsx`, `ProblemCard.tsx`, `ProblemBrowser.tsx` (router-free), `BrowseFilterSheet.tsx`, `FootPresets.tsx`, and a test file for each component
  - `usePhotoUrl.test.ts`
- Modify:
  - `usePhotoUrl.ts` (the session cache; same hook signature)
  - `SprayWallScreen.tsx` (one `usePhotoUrl` in `Loaded`, passed to `Photo` and `ProblemBrowser`; `ProblemBrowser` instead of `MyProblems`; `FootPresets` for staff; cached data shown offline) and its test
  - `ProblemView.tsx` (`list` search param, `Previous` / `Next`, `More by {name}`, placeholder, offline line) and its test
  - `ProblemSetter.tsx`, `problemForm.ts` (gym presets in the foot-rule group, sent as `custom` + label) and their tests
  - `SprayWallLinks.tsx`, `copy.ts` (`wallLinkLabel` with the count) and their tests
  - `useSpray.ts`, `useHolds.ts`, `useProblems.ts` (`gcTime: SPRAY_GC_MS`; `useProblems` loses `useMyProblems`), `problemsApi.ts` (loses `fetchMyProblems`, `sprayMyProblemsKey`)
  - `router.tsx` (`validateSearch` for `list` on the problem route)
- Delete: `MyProblems.tsx`, `MyProblems.test.tsx`.

**Interfaces:**
- `browseFilter.ts`:
  ```ts
  export type BrowseState = Omit<SprayBrowseQuery, 'cursor'>;
  export const DEFAULT_BROWSE: BrowseState;   // view 'all', sort 'new', no grade bounds, vq true, foot null, tags [], setter null, q null
  export function readBrowse(wallId: string, known: { presets: string[]; tags: readonly string[] }): BrowseState;
  export function writeBrowse(wallId: string, s: BrowseState): void;   // never stores q or setter
  export const activeCount: (s: BrowseState) => number;
  export const clearedBrowse: (s: BrowseState) => BrowseState;        // keeps view and sort
  ```
- `cardThumb.ts`: `export function thumbBox(holds: Pt[][], photo: PhotoSize): { x: number; y: number; width: number; height: number } | null;` (photo pixels).
- `problemNav.ts`: `export function neighbours(pages: { items: { id: string }[]; nextCursor: string | null }[], id: string): { prev: string | null; next: string | null; needsMore: boolean } | null;`
- `usePhotoUrl.ts`: the same `usePhotoUrl(photoId)`; module functions `photoUrlFor(photoId): Promise<string>`, `dropPhotoUrl(photoId): void`, `PHOTO_CACHE_MAX = 3` exported for tests.
- `ProblemThumb({ card, holds, photo, url })`: `holds` is the photo's hold set as a `Map<id, Pt[]>`.
- `ProblemCard({ card, href, holds, photo, url, go, view })`.
- `ProblemBrowser({ wall, gym, photo, url, go })`:
  - A heading `Problems` (`id="problems-h"`) with the count in `role="status"`: `Problems · 23`.
  - `Segmented label="Show"` with `All` / `Yours`.
  - A search `<input type="search">` labelled `Search by name`, 300 ms debounce, a clear button `Clear search`.
  - A `Sort` `<select>`: `Newest`, `Easiest first`, `Hardest first` (hidden in `Yours`).
  - `Filters` button (`Filters, {n} on` when active) opening `BrowseFilterSheet`; active setter chip `Set by {name}` with `Remove`.
  - The `<ul>` of cards, then `Show more` while `nextCursor`.
- `BrowseFilterSheet({ state, presets, onApply, onClose, count })` in `Sheet title="Filter problems"`: `Grade` (`From`, `To` selects: `Any`, `V0` … `V17`; `Include V?` switch), `Foot rule` (single-choice chips: `Any rule`, the four presets, then the gym's), `Style` (18 skill chips with `tagName`, 3 at most), `Clear filters`, and the apply button `Show {n} problems` (`Show 1 problem`, `No problems match` disabled at 0, `Show problems` while counting or offline).
- `FootPresets({ wallId })`, staff only (`canEdit`): heading `Foot rules for this gym`, the four built-ins as plain text (`Always offered:` …), each preset with `Remove` (confirm `Remove {label}? Problems that use it keep their text.` `Remove` / `Cancel`), a text input `New foot rule` with `Add`. Errors from `browseCopy.presetError`.
- `ProblemViewView({ problemId, list, go, back })`: under the title line, a row `Previous problem` / `Next problem` when `neighbours` gives a result; each navigates to `/spray/problem/<id>?list=<same>` with `replace: false`. `More by {name}` links to `/spray/<wallId>` with the setter filter set (written to the browse state for that visit only, not stored).
- `browseCopy.ts` (exact strings):
  - `heading(n)` → `Problems` / `Problems · {n}`; `views` → `All`, `Yours`; `searchLabel` → `Search by name`; `sortLabels` → `Newest`, `Easiest first`, `Hardest first`.
  - `filtersButton(n)` → `Filters` / `Filters, {n} on`; `setterChip(name)` → `Set by {name}`.
  - `showCount(n | null)` → `Show problems` / `No problems match` / `Show 1 problem` / `Show {n} problems`.
  - `emptyWall` → `No problems on this wall yet.`; `emptyFilter` → `No problems match these filters.`; `emptyYours` → `Problems you set on this wall show here.`; `clearFilters` → `Clear filters`.
  - `loading` → `Loading problems`; `loadError` → `Couldn't load the problems.`; `tryAgain` → `Try again`; `showMore` → `Show more`; `moreError` → `Couldn't load more. Try again.`
  - `offlineCached` → `You're offline. Showing what was loaded earlier.`; `offlineMissing` → `You're offline. These problems need a connection.`
  - `goneLine(n)` → `1 hold taken off` / `{n} holds taken off`; `draft` → `Draft`; `hidden` → `Hidden by the gym`; `anon` → `A climber`.
  - `cardName(card)` → `{name}, {grade}, {foot rule}, set by {setter}` plus `, draft` / `, hidden by the gym`.
  - `dateLine(ms, now)` → `12 Dec` / `12 Dec 2025`.
  - `prev` → `Previous problem`; `next` → `Next problem`; `moreBy(name)` → `More by {name}`.
  - `presetsHeading` → `Foot rules for this gym`; `presetsBuiltIn` → `Always offered: Marked feet only, Any feet, Feet follow hands, No feet.`; `presetAdd` → `Add`; `presetInput` → `New foot rule`; `presetRemoveAsk(label)` → `Remove {label}? Problems that use it keep their text.`
  - `presetError(e)`: `name_taken` → `This gym already has that foot rule.`; `preset_limit` → `A gym can have 8 foot rules. Remove one first.`; `rate_limited` → `Too many changes to foot rules. Try again later.`; `link` → `Links aren't allowed.`; `text_not_allowed` → `That foot rule isn't allowed. Change it and try again.`; anything else → `Couldn't save. Check your connection and try again.`
  - `wallCount(n)` (in `copy.ts`) → `No problems yet` / `1 problem` / `{n} problems`.
- No XP, level, division, territory, ink, crown, scout or bounty anywhere.

- [ ] **Step 1: Failing tests (RED).**
  - `browseFilter.test.ts`, `cardThumb.test.ts`, `problemNav.test.ts`, `usePhotoUrl.test.ts`, `browseCopy.test.ts` per Review Focus 9.
  - `ProblemThumb.test.tsx`: the `viewBox` equals `thumbBox`; one `<image>`; `data-role` marks for the decoded holds; an id missing from the set is skipped; `aria-hidden`.
  - `ProblemCard.test.tsx`, `ProblemBrowser.test.tsx`, `BrowseFilterSheet.test.tsx`, `FootPresets.test.tsx`, and the updated `SprayWallScreen.test.tsx`, `ProblemView.test.tsx`, `ProblemSetter.test.tsx`, `SprayWallLinks.test.tsx` per Review Focus 10. Use `vi.mock` of `./useBrowse`, `./useSpray`, `./useHolds`, `./useProblems`, `./usePhotoUrl`, `../session` and the router, as S3's tests do.
- [ ] **Step 2: Run and confirm RED:** `npx vitest run --root apps/web src/spray`.
- [ ] **Step 3: Implement.** Then run the web suite and `npm run typecheck` until green. `git diff --stat` shows nothing under `setter/`, `design/`, `map/` or `public/`, and `ProblemLayer.tsx` untouched.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md rule).
  - Setup: `preview_start` `worker` (local) and `dev`, migrations 0073 to 0076 applied locally only. A local staff player marks 30+ holds on a published SST wall (S2) and two local players publish 30+ problems between them (S3's flow, or SQL inserts in the local D1 for bulk with real hold ids).
  - At 390 px, as a non-staff player:
    - The wall page lists cards with thumbnails; `Show more` loads the next 24 and moves focus.
    - Network panel (`read_network_requests`): exactly **one** `GET /api/spray/photos/<photoId>` for the page with all thumbnails; opening a problem and coming back adds none.
    - Search `crimp`; sort `Hardest first` (V? last); Filters → `V3` to `V5`, `Include V?` off, `Marked feet only`, one style → the button count matches the list heading after applying.
    - Open a card → `Next problem` three times → `Previous problem` once → back: the list and filters are as left. Reload: filters (not the search) are remembered.
    - On a problem with a known setter → `More by {name}` → the list shows only theirs with the `Set by` chip; `Remove` clears it.
    - `Yours` shows drafts with `Draft`.
  - As staff: add `Red feet`, see it in the filter sheet and in `Set a problem`'s foot rules; publish a problem with it; filter by it; remove it; the problem still reads `Red feet`.
  - The gym sheet row shows the wall's count.
  - Keyboard (desktop): Tab runs `All`/`Yours`, search, sort, Filters, the cards, `Show more`; the sheet traps focus and Escape closes it; `Next problem` is reachable.
  - Offline is not checked here: the browser pane has no offline switch. Playwright and the Android emulator check it in Task 3.
  - Console clean.
  - Screenshots at 390 px: the list with thumbnails, the filter sheet with a count, a problem page with `Previous` / `Next`, and the staff presets panel.
- [ ] **Step 5: Commit** `feat(spray): problem list with filters, thumbnails, previous and next (S4)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-browse.spec.ts`
- Modify: `apps/web/e2e/spray-problems.spec.ts` (its `Your problems` steps move to `Yours`; nothing else), `docs/STATUS.md`, `docs/overnight/2026-12-10-climber.md` (an S4 section in the S3 format)

- [ ] **Step 1: e2e** (mocked API, the style of `spray-problems.spec.ts`; the photo is drawn in the page and the holds, pages and problems come from the mock):
  - Mobile, climber:
    - `/spray/<id>` → 24 cards, each with an `svg[viewBox]`; the mock saw **one** request for the photo bytes.
    - `Show more` → the second request carries the first page's `cursor` and the same filter params; 48 cards; focus is on card 25.
    - Search `cri` → one request after typing stops (debounce) with `q=cri`.
    - Filters → `From V3`, `To V5` → the count request fires once after 300 ms; `Show 7 problems` → the list request has `gmin=3&gmax=5`; the badge reads `Filters, 1 on`. Reload → the filter is restored, the search isn't.
    - Open card 3 → the URL has `?list=`; `Next problem` → card 4's id, drawn from the placeholder before the detail answers (the mock delays it 1 s); `Previous problem` → card 3.
    - A shared link without `list` → no arrows.
    - Offline before any card was opened: a fresh page loads the list, then `context.setOffline(true)`, then a card is opened → the problem page renders from the placeholder (name, grade, marks) with `You're offline. Showing what was loaded earlier.`, and no chunk request fails in the console.
    - `context.setOffline(true)` → back to the wall: the cards and photo still show with `You're offline. Showing what was loaded earlier.`; `Hardest first` (never loaded) → `You're offline. These problems need a connection.`; `context.setOffline(false)` → the list loads.
    - A mocked 400 `reason: 'cursor'` on `Show more` → `Couldn't load more. Try again.`, and `Try again` restarts from page 1.
  - Staff: add `Red feet` → `POST /api/spray/walls/<id>/foot-rules` body `{ label: 'Red feet' }`; a mocked 409 `name_taken` → its line; remove → confirm → `DELETE`.
  - No console errors. Run at mobile and desktop.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-browse.spec.ts --project=mobile`, then `--project=desktop`, until green. Then the sweep:
  - The worker, shared and web suites, and `npm run typecheck`.
  - `spray.spec.ts`, `spray-holds.spec.ts`, `spray-problems.spec.ts` (its `Your problems` steps move to `Yours`; nothing else changes), `map.spec.ts`, `gym-page.spec.ts`.
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule).
  - Setup: `preview_start` `worker` and `dev`, then `npm run db:migrate:local` (**never** `--remote`). Local test players from preview sign-in (seed or fixture values only). The SST wall from Task 2 Step 4 with 30+ published problems.
  - Android emulator, as P (not staff):
    - Open the wall → the list loads; `Show more` once. Open no problem before going offline.
    - `adb shell cmd connectivity airplane-mode enable` with the app open.
    - Scroll the list, search `crimp` (a search loaded before going offline: type it once online first, then clear it), open a card never opened before, `Next problem` three times, back. Everything loaded shows, with the offline line. Screenshot the list and a problem page in airplane mode.
    - Pick a sort never loaded → the offline-missing line. Screenshot.
    - `adb shell cmd connectivity airplane-mode disable` → the list refreshes.
    - Kill and relaunch the app in airplane mode → record what shows (expected: the offline state; the Departure says so). Screenshot.
    - Stop the emulator.
  - As Q in the browser pane at 390 px: Q blocks P (from P's profile) → P's problems leave Q's list and the gym-row count drops.
  - Screenshots: the emulator list offline, the emulator problem page offline, the relaunch state, Q's list before and after the block.
- [ ] **Step 4: STATUS row** under S3, in the same format:
  - Description: "S4 spray wall browsing: the wall page lists the current photo's problems for every signed-in climber (`All`, or `Yours` with drafts): search by name, sort newest, easiest or hardest first (V? last), filters for a grade range with V? in or out, foot rule (four presets plus the gym's own), styles and setter (from `More by` on a problem), with a live count, remembered per wall. Cards show a cut-out of the wall photo with the problem's marks, name, grade, foot rule, setter and date. The problem page steps to the previous and next problem in the list it came from. Staff keep up to 8 foot-rule presets per gym. The gym sheet shows each wall's problem count. Blocked, hidden and held problems never list (the same rule as the problem page). Works offline while the app stays open; not after a restart. Not yet: sends, likes, unsent or liked filters and activity sort (S5), saved (S7), problems using a hold (S6). Not in the game (`docs/superpowers/plans/2026-12-10-s4-browse-problems.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop; browsed in airplane mode in the Android emulator after one load. Not pushed. Migration 0076 is local only: remote D1 needs the owner's yes and must be applied after 0073 to 0075, BEFORE the worker is deployed."
- [ ] **Step 5: Commit** `test(spray): browse problems end to end, status (S4)`.

## Out of scope

- Sends, likes, comments, the sent tick and counts on cards, unsent / sent / liked filters, the activity sort (S5).
- Problems using a hold, browsing older photos from the web, the reset warning (S6). Saved and official lists, benchmarks (S7). Mirror (S8). Comps (S9). Stats and heatmaps (S10). Leaderboards (S11).
- An `idb` copy for offline after a restart (S4b, owner's call). Any change to `public/sw.js`.
- A setter picker, a try-me example problem, a fullscreen problem view, the list in a sheet over the photo.
- Any change to S2's hold editor or hold routes, S3's problem schemas, create, edit, delete or hide.
- R2 or any paid service. Any remote migration, push or deploy (needs the owner's yes).
