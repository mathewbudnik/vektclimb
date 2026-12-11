# K11 Custom lists: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A climber makes named lists of climbs. They add a climb from its page ("Add to list"), keep each list private or make it public, and share a public list by link. Another signed-in climber who opens the link sees the list: its name, who made it ("A climber" when that name is hidden), and the climbs, with retired ones marked "No longer on the wall" rather than dropped. Lists live under You, next to Projects.

**Architecture:** Two new tables, `lists` and `list_items`, in migration `0065`. One new route file, `apps/worker/src/routes/lists.ts`, mounted at `/api/lists` (one list: read, write, its climbs) and `/api/me/lists` (your lists, with "is this climb in it" for the climb page's sheet). Who may read a list is decided in one function, `openList`. The owner always may. Anyone else may only when the list is public and nothing else refuses them: an owner who is deleted, a character or suspended now; a block either way; an open moderation hold on the list; or the viewer's own report of it. Every refusal, an unknown id and a private list all return the same 404. List ids are `crypto.randomUUID()`, so a link can't be guessed. The list page reads its climbs with a join that keeps retired climbs (`live: false`). It applies the gym's hidden-grade setting (`hiddenGradeSets`) as the climb page does. The viewer's sent tick uses the climb page's `REAL_SEND`, so it works at game-off gyms. A public list's name is user content, so it passes the comment word filter and becomes a new report target, `'list'`, through the existing report flow (as K8 added `'climb_comment'`). Purge and export cover both tables. The web side is a new `apps/web/src/lists/` folder, with three entry points: two routes (`/lists`, `/lists/$id`), a `ListsEntry` row in You under `ProjectsEntry`, and an "Add to list" button on the climb page. Sharing reuses the feed's `useShare` / `ShareNote`.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 K11 (:659): "Custom lists. Name, add from the climb page, private or public, share link." Files: "a migration, `A/routes/*`, `W/lists/*`". Done when: "a list made on one phone opens from its link on another". Waits on K3.
- §3.9 (:172), Kaya's custom lists: "name, add from the list or the climb page ("Add to Lists"), private or public, group lists with Viewer or Editor members who must accept, "Export List" plans a future session, share by link or message. Older articles say PRO."
- §6.4 (:389), Stōkt's spray wall: "Personal lists, public or private: free." Stōkt's problem sheet also has "Add to List" (§6.3, :379).
- §9 (:604), what not to copy from Kaya: paywalls on gym basics, lists included.
- §3.10 (:179): Kaya's profile has a Lists tab.
- §7.1 (:566-571): core screens stay game-free.
- S7 (:685), "official lists, benchmarks, circuits, saves and personal lists", is the setter side and is not this task.

No Kaya server is called. The Kaya facts above come from the spec's help-center survey (§1, :22); the Stōkt ones from its walkthroughs (§6).

The plan builds on:
- the climb page: `routes/climb.ts` (`REAL_SEND`, `viewerId`, the `live` flag, `hiddenGradeSets`, `WALL_NAME_SQL`), `web/climb/ClimbScreen.tsx`
- K8's comment guards: `comments.ts` `guardCommentPost` (suspension, then `isClean(body, 'comment')`), the one-statement hourly limit in `routes/climbComments.ts`, and the soft delete
- K8's report target: `climb_comment` in `REPORT_TARGETS`, `reports.ts` `ownerOf` / `realLabel` / resolve, `AdminReports.tsx` `TYPE`, `safety/api.ts` `MyReportIds`
- K10's 404 pattern and owner rules: `routes/climber.ts` `openClimber`, `names.ts` `namesSeenBy` / `HIDDEN_NAME`, `blocks.ts` `blockedWith`
- Projects: `routes/projects.ts`, `web/projects/ProjectsEntry.tsx`, `ProjectsScreen.tsx`
- Share: `web/feed/share.ts`, `web/feed/ShareNote.tsx` (`useShare`, `ShareNote`), `web/native/platform.ts` (`isNative`, `API_BASE`)

## What exists today (read before starting)

**Saved climbs**
- The only saved-climb concept is **Projects**: `projects (user_id, climb_id, created_at)`, toggled by `PUT /api/climbs/:id/project` (`routes/projects.ts`). `/projects` lists them, entered from You through `ProjectsEntry`.
- `GET /api/me/projects` inner-joins `climbs` and filters `s.status != 'archived' AND c.removed_at IS NULL`, so a retired project disappears from the list. **Do not copy that query**: K11 keeps retired climbs.
- K11 does not touch projects.

**Climb ids and retirement**
- A climb's id is stable for its whole life. A reset makes new climbs with new ids.
- A climb stops being live in one of two ways: its set is archived (`sets.status = 'archived'`), or the climb itself is removed (`climbs.removed_at`, written by `sync/apply.ts`, `setter/strip.ts` and `setter/admin.ts`).
- Production never deletes a `climbs` row. The only `DELETE FROM climbs` is `db/snapshot.ts` `buildSeedSql`, the local seed.
- `GET /api/climbs/:id` still opens a retired climb, with `live: false`. The page then shows "This climb is no longer on the wall", with no actions and no report link.
- K8 refuses a comment on a retired climb with 409 `{ error: 'climb_retired' }`.

**The climb page**
- `GET /api/climbs/:id` works signed in or out.
- `ClimbPageSchema.gymSlug` is `z.string()`, not the gym enum, so a gym this build doesn't know still parses.
- The grade is hidden while `hiddenGradeSets(db, gymId, now)` says so. It then reads `gradeLabelOf(null, kind)`, and `gradeNumeric` and `crowdGrade` are null.
- `REAL_SEND` (module-private in `climb.ts`) is `(a.is_repeat = 0 OR REPEAT_LIVE) AND (a.hold_until IS NULL OR a.hold_until <= ?) AND NOT_VOID`. It binds one `now`.
- `ClimbScreen.tsx` `Body` renders, in order: `Head`; the offline or retired line; `Actions` (Log Send, `TryStrip` with + Try and Project); `RatingPanel`; `Details`; `ClimbComments`; and `ReportGate`, shown only when `p.live` and only to a signed-in climber.

**Moderation**
- `isClean(text, 'comment')` checks the NEVER list only. `'name'` mode also refuses NAMES_ONLY words and the RESERVED names ("A climber", "A crew").
- `mixesScripts(text)` is in `moderation.ts`.
- `guardCommentPost` calls `refuseIfSuspended` (403 `{ error: 'suspended' }`), then answers 400 `comment_not_allowed`.
- Reports:
  - `REPORT_TARGETS` and `ReportSchema` (the person-reasons branch) are in `packages/shared/src/api.ts:847-855`.
  - `reports.ts` holds `ownerOf`, `refreshNames`, `realLabel` and the resolve map.
  - Three distinct reporters put the target on hold (`HIDE_AT`).
  - `GET /api/reports/mine` returns every report the climber filed.
  - `MyReportIds` (`safety/api.ts:49`) excludes `'climb' | 'climb_comment'`, because those are hidden server-side.
  - `AdminReports.tsx:27` `TYPE` is a `Record<ReportTarget, string>`, so a new target fails typecheck until it gets a label.
- The `reports` table has no CHECK constraint on `target_type`, so a new target needs no migration.

**Account data**
- `purge.ts` `OWN_TABLES` deletes by `user_id`. Neither new table has that column, so both need their own deletes (lists use `owner_id`, items go through their list). The K8 lines (reports and holds on `climb_comment`, then `climb_comments`) are the model.
- `routes/export.ts` reads every table in one `Promise.all` and writes one JSON object.

**Share and deep links**
- `shareSession({ title, url })` opens the native share sheet when there is one, else copies the link, and returns `'shared' | 'copied' | 'cancelled' | 'failed'`.
- `useShare()` / `ShareNote` show "Link copied", or the link in a field to copy by hand. `ShareNote` hard-codes `aria-label="Session link"`.
- The session page and session card build their links as `${location.origin}${path}`. In the iOS and Android apps that origin is `capacitor://localhost`, so those links don't work outside the app. This is an existing bug, listed in Out of scope.
- `API_BASE` (`native/platform.ts`) is `https://vektclimb.com` unless `VITE_API_BASE` is set.
- There are no universal links or app links: no `appUrlOpen` listener and no `.well-known` files in `apps/web/public`. A shared link therefore opens vektclimb.com in the browser, which is the web app.
- Signing in from a deep link (`/onboarding`) does not return to the link afterwards.

**Routing and entry points**
- `router.tsx` declares flat root children (`/projects`, `/climber/$id`, `/climb/$id`, …).
- `TabBar` highlights a tab only on its exact path (or `/session/*` for Feed), so `/lists` highlights no tab, the same as `/projects`. The tab bar is not edited.

**Migrations**
- The highest is `0064_private_account.sql`. `0065` is free (`git log --all --oneline -- 'apps/worker/migrations/0065*'` is empty).
- Plain SQL, no journal entry, same style as `0061_climb_comments.sql`. `migratedDb` in `apps/worker/test/d1.ts` applies every file.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Who may read a public list | **Signed-in climbers only** (`requirePlayer` on every list route). A signed-out visitor to `/lists/<id>` sees "Sign in to see this list." and a Sign in / Finish profile link, as the session page does. | Every social read in the app (sessions, climber pages, comments) needs a sign-in. An open read would be the only unauthenticated window into a climber's activity, and it would need its own abuse limits. | A friend without an account can't peek at a list. Opening reads later means one route that skips `requirePlayer`, plus a per-IP limit. |
| Link format | `https://vektclimb.com/lists/<uuid>` from the apps (`API_BASE`), `${location.origin}/lists/<uuid>` on the web. The id is `crypto.randomUUID()`: 122 random bits, never sequential, never derived from the owner. | It can't be guessed or enumerated. `capacitor://localhost` links don't open anywhere outside the app. | None. Universal or app links (opening in the app rather than the browser) are a later owner step (Out of scope). |
| Private lists | Visible to the owner only. For everyone else a private list gives exactly the same 404 as an unknown id (status, body `{ "error": "not_found" }`, `Cache-Control: private, no-store`), on reads **and** writes. `POST /api/reports` on a private list's id answers 404 `target_not_found`, the same as an unknown id. | No oracle: nobody can tell that a private list exists. | None. |
| Who else gets the 404 | A non-owner gets the 404 when any of these is true: the list is deleted; it is private; the owner is deleted (including the 30-day wait), a character, or suspended now (`suspended_until > now`); either side has blocked the other; the list has an open hold (`moderation_holds` `('list', id)`, `resolved_at IS NULL`); or the viewer has reported it. The owner always sees their own list, even while it is held and even while they are suspended. | Same rule set as K10's climber page and K8's comments: a hold hides an item from everyone but its author, and your own report hides it from you at once. | A list with an open hold can't be read by its fans until the owner (app owner) reviews it. That is intended. |
| Owner name on a public list | `namesSeenBy(db, viewer, [ownerId])`. When that returns "A climber" (hidden name or held name, outside the crew), the response carries `owner: { id: null, name: 'A climber' }`, so no id ties the list to an account. Otherwise `{ id, name }`, and the web links the name to `/climber/<id>` (K10's page). The owner's K10 private account does **not** hide their public lists. | Name hiding hides the name, and the climber chose to make the list public. A link only where K10 would open the page (K10's "sees the real name" rule). | A private-account climber may expect their public lists to be hidden too. That's one condition in `openList` (`private_account = 1 AND NOT own → 404`). |
| What a list shows about its owner | The name (as above), nothing else. No sends, tries, ascent dates, projects, grade badge or avatar ink. The `youSent` tick is the **viewer's** own send. | A list is the owner's curation, not their logbook. | None. |
| Mixed gyms | A list may hold climbs from any gym. Each row carries its `gymSlug`. The page names the gym on every row only when the list spans more than one gym. | Climbers move between SST, Memorial and Katy, and "climbs to try on my trip" is a list. | None. The list page reads `hiddenGradeSets` once per distinct gym (at most the number of gyms). |
| Retired climbs in a list | They stay. The list page joins `climbs` without the live filter and returns `live: false`. The row reads "No longer on the wall" (muted) and still opens `/climb/<id>`, which shows the retired page. The owner can remove it. **Adding** a retired climb is 409 `{ error: 'climb_retired' }`, as K8 does. A climb whose row is gone (local reseed only) is left out of the page; its `list_items` row stays and still counts toward the cap. | Retired climbs must never vanish or break a list. Production never deletes a `climbs` row. | If a production path ever hard-deletes climbs, those items silently drop from the page. The fix is a `LEFT JOIN` plus a "This climb was removed" row. |
| Order of climbs | The order they were added, oldest first (`added_at, climb_id`). No reordering. | A list reads like a plan for a session, top to bottom. Kaya's "Export List" plans a session. | Reordering later needs a `position` column; `added_at` seeds it. |
| Caps | **50** live lists per climber (`LISTS_MAX`), **200** climbs per list (`LIST_ITEMS_MAX`), names **1-40** characters after trimming (`LIST_NAME_MAX`). | Bounded reads: a list page is at most 200 rows, and the `youSent` read at most 3 chunks of 80. A whole gym's boulders fit in one list. | A climber who wants 300 climbs in a list hits the cap. Both are shared constants. |
| Duplicate add | Idempotent. `PUT /api/lists/:id/climbs/:climbId` on a climb already in the list answers 200 `{ added: false, count }` and changes nothing, **even when the list is full**. Only a new climb on a full list is 409 `{ error: 'list_full' }`. The route tells the two apart by re-reading the item after an insert that changed nothing, as `reports.ts` does with `alreadyReported`. | A retried tap must not be an error. `INSERT … WHERE count < 200` returns `changes = 0` for both a duplicate and a full list. | None. |
| Remove | `DELETE /api/lists/:id/climbs/:climbId` is idempotent: 204 whether or not the climb was in the list. It works on retired climbs. | Retries are safe. | None. |
| Name filter | Create and rename run, in order: `refuseIfSuspended` (403 `suspended`); the zod shape (400 `{ error: 'invalid', field: 'name', max: 40 }`); then `isClean(name, 'comment') && !mixesScripts(name)`, else 400 `{ error: 'name_not_allowed' }`. The refusal names no word. A private list's name is filtered too. | A private list can be made public with one tap, so it has to be clean before that. Comment mode, as the brief says: a list name is free text like a comment, not an identity. `mixesScripts` stops the homoglyph trick that gets past the filter. | Comment mode allows NAMES_ONLY words (milder ones) in public list names. Switching to `'name'` mode is one argument, but it would also refuse "A climber's list". |
| Suspended climbers | They can't create or rename a list (suspension stops naming). They can still add, remove, delete, change public/private and read their lists. Their public lists 404 for others while the suspension runs. | Same as K10 and `refuseIfSuspended`'s meaning. | None. |
| Rate limits | Creates: at most **10** per climber in any rolling hour (`LIST_CREATES_PER_HOUR`), counted from `lists.created_at` **including deleted rows**. The count and the insert are one statement, as in K8. Renames, public/private switches and item writes have no separate limit: items are bounded by the caps, and a rename passes the filter, while a hold follows the list id, not its name. | Delete-then-create can't get around the count because deleted rows stay (next row). | A climber can rename one list over and over. Adding a per-list cooldown is one `renamed_at` column. |
| Delete | **Soft delete** of the list: `deleted_at` set, `name` wiped to `''`, `is_public` set to 0, in one batch with a **hard delete** of its `list_items`. A deleted list is a 404 for everyone, its owner included, and is gone from `GET /api/me/lists`. Purge removes the rows completely. | K8's pattern. The row stays only so the hourly create count works; nothing readable is left. | None. Restoring a deleted list is not offered. |
| Report target | Add `'list'` to `REPORT_TARGETS` and to `ReportSchema`'s person-reasons branch. Only a non-owner who can open the list can report it: `ownerOf('list')` goes through `openList`, so anything else is 404 `target_not_found`, with no oracle. The owner reporting their own list gets 400 `self`, as today. Three reporters put it on hold, so it is a 404 for everyone but the owner. Admin **Remove** resets the name to `Untitled list` and makes the list private. **Suspend** suspends the owner. `refreshNames` skips `'list'`. Admin label: `List name`. `MyReportIds` excludes `'list'` too, because the server already hides a list from its reporter. | A public list's name is user content anyone with the link reads. The existing flow covers it in about 15 lines. | None new. |
| Offline | Lists are online only. The "Add to list" button shows only when the climb page loaded online (`state.kind === 'page'`, `p.live`, signed in). Every write failure shows a plain line. No offline queue. | Same as comments. The log queue is for sends. | Adding at the wall with no signal fails. The climber retries later. |
| Entry points | You: a `ListsEntry` row ("Lists", with the count) right under `ProjectsEntry`, opening `/lists`. The climb page: an "Add to list" text button. No new tab and no map entry. | The tab bar is off limits, and lists sit beside projects in Kaya's profile. | None. |
| Share on a private list | Share shows only on a public list. On a private list the owner sees "Only you can see this list. Make it public to share it." next to the Public switch. | A link to a private list would 404 for everyone it's sent to. | None. |
| Share note | Reuse `useShare` and `ShareNote`. `ShareNote` gains one optional prop, `label = 'Session link'`, used as the field's `aria-label`. Lists pass `'List link'`. The session page and card stay byte-identical. | No second copy of the share code. | None. |
| Group lists, Viewer and Editor members, invitations, "Export List", copy a list, sort, notes per climb | **Not built.** | Not in the spec row. Each is its own task. | Listed in Out of scope. |

## Global Constraints

- **Done when** (spec K11): a list made on one phone opens from its link on another. The check: phone A (390 px browser or Android emulator) makes a public list and shares it; a second, separately signed-in browser profile opens the copied `https://…/lists/<id>` and sees the same name and climbs.
- **Game-free at every gym:** no XP, level, division, tier, territory, crown, ink, scout or bounty in any list response, label or string. Nothing new calls `gameOn` or reads league config. The `youSent` tick uses `REAL_SEND` (which never reads `counts_for_territory`), so it works with `GAME_OFF_GYMS='*'` (sends stored with `reason = 'game_off'`, `counts_for_territory = 0`) and with the game on.
- 18+ app: no age gate. Plain wording, no "AI one-liners", no "due". The exact strings are in Task 3; use them.
- **One 404**, the same body, status and `Cache-Control: private, no-store`, for every refusal named in Rulings, on `GET`, `PATCH` and `DELETE /api/lists/:id` and on `PUT`/`DELETE /api/lists/:id/climbs/:climbId`. **The ownership check runs before any other check** (body shape, filter, cap, climb state), so a non-owner can never get a 400, 409 or 429 that a missing list wouldn't give. Every 200, 201 and 204 is also `private, no-store`.
- Ids: `crypto.randomUUID()`. Never sequential, never in a query string with personal data.
- Caps and limits: `LISTS_MAX = 50`, `LIST_ITEMS_MAX = 200`, `LIST_NAME_MAX = 40`, `LIST_CREATES_PER_HOUR = 10`, exported from `packages/shared/src/lists.ts` (the hourly number from the worker, as `CLIMB_COMMENTS_PER_HOUR` is).
- D1: at most 100 bound parameters per statement. The `youSent` read takes up to 200 climb ids, so it goes through `inChunks` / `marks` (`names.ts`, chunks of 80; 80 + 2 binds). No other statement binds a list of ids.
- Statements per `GET /api/lists/:id`: `requirePlayer` (2), `openList` (1), `namesSeenBy` (2-3), items (1), `hiddenGradeSets` (1 per distinct gym), `youSent` (1 per 80 items). That is about 9 for a one-gym list of 80 or fewer climbs. Write the measured count in the Task 1 commit body.
- Migration `0065_lists.sql`: two `CREATE TABLE`s and one index, additive. Remote D1 needs the owner's yes, and must be applied **before** the worker that reads the tables is deployed.
- **Off limits:** `apps/web/src/setter/`; `apps/web/src/design/` (shared tokens, icons, `pill`, `Frame`, the tab bar: importing is fine, editing is not); the props of `Switch` (`push/NotificationSettings.tsx`), `Sheet` and `ReportSheet`. `ClimbScreen.tsx` gains one import and one line in `Body`. `Profile.tsx` gains one import and one line. `ShareNote` gains one optional prop.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile`, then `--project=desktop`

## Review Focus

Each item has a test in the owning task. A reviewer should read these first.

1. **Private list oracle** (Task 1, Task 2). B owns a private list `L`.
   - A's `GET /api/lists/L` and `GET /api/lists/<random uuid>` are byte-equal: status, body and `Cache-Control`.
   - The same holds for `PATCH` with a bad body, `PATCH` with a filtered name, `DELETE`, `PUT …/climbs/<retired climb>`, `PUT …/climbs/<unknown climb>` and `DELETE …/climbs/c1`. Each is the same 404, never 400, 409 or 429.
   - `POST /api/reports { targetType: 'list', targetId: L }` from A is 404 `target_not_found`, the same as for the random uuid.
   - After B makes `L` public, A gets 200. After B makes it private again, A gets the 404 again.
2. **A retired or removed climb in a list** (Task 1, Task 3). B's list holds `c1` (live), `old` (set archived) and `gone` (`removed_at` set).
   - The page returns all three in added order: `live: true`, `false`, `false`.
   - `PUT` of an archived or removed climb not yet in the list is 409 `climb_retired`. `PUT` of `old` when it is already in the list is 200 `{ added: false }`.
   - `DELETE …/climbs/old` is 204, and the climb is gone from the page.
   - Web: a retired row reads "No longer on the wall", links to `/climb/old`, and has a Remove button for the owner.
   - A `list_items` row whose climb was deleted from `climbs` is left out of the page, which is still 200.
3. **Blocked or hidden-name owner of a public list** (Task 1).
   - A blocks B, then B blocks A: each way, B's public list is the unknown-id 404 for A, and A's is for B. After unblocking, it opens again.
   - B with `show_name = 0`: A (a stranger) gets 200 with `owner: { id: null, name: 'A climber' }`, and the raw body does not contain B's id. A crewmate gets B's real name and id.
   - B with a moderation hold on the **player**: the same "A climber" and `id: null`.
   - B deleted (`deleted_at` set), a character, or suspended now: the 404. An expired suspension opens again.
   - B with K10's `private_account = 1`: still 200.
4. **Caps and duplicate adds** (Task 1).
   - The 51st live list is 409 `lists_full`. After deleting one, a new one is 201.
   - The 11th create in an hour is 429 `rate_limited`, even after deleting lists (deleted rows count).
   - Ten parallel creates at count 49 leave exactly 50 live lists.
   - A list at 200 items: adding a new climb is 409 `list_full`; adding one already in it is 200 `{ added: false, count: 200 }`.
   - Adding the same climb twice in parallel leaves one row and two 200s.
5. **Filtered words and game-off gyms** (Task 1).
   - Create and rename with a NEVER-list word (take one from `moderation.test.ts`) are 400 `name_not_allowed`, and the body does not echo the word. A mixed Latin and Cyrillic name is refused the same way. A 41-character name is 400 `invalid`, `field: 'name'`. A suspended climber's create is 403 `suspended`, and their add is 200.
   - Game-off: with `GAME_OFF_GYMS='*'`, a send stored as `counts_for_territory = 0, reason = 'game_off'` gives `youSent: true`. With the game on, a `held` send gives `youSent: false` until `hold_until` passes. A voided send gives `false`.
   - The list page's keys are exactly the schema's (`Object.keys(body).sort()`, and per item), and no key names XP, level, division, tier, ink or territory.

Also checked:
- A hidden grade (`setter_gyms.hide_grades_days = 30` on a set 5 days old) reads `gradeLabelOf(null, kind)` on the list page, as on the climb page.
- A held list is a 404 for strangers and a 200 for its owner. Your own report of a list makes it a 404 for you at once, before any hold.
- Admin Remove renames the list to `Untitled list` and makes it private.
- Purge leaves no `lists`, `list_items`, or `reports` / `moderation_holds` rows on the purged climber's lists. Export carries their live lists and climbs.
- `void-audit.test.ts` stays green. Its regex is `/NOT_VOID|REPEAT_LIVE|ascent_voids/` on the file text, and `routes/lists.ts` reads `ascents` through `REAL_SEND` only, so the file must contain one of those literals: name `NOT_VOID` in the comment above the `youSent` read ("REAL_SEND carries NOT_VOID and REPEAT_LIVE").

---

### Task 1: Lists tables and routes (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0065_lists.sql`
  - `packages/shared/src/lists.ts`
  - `apps/worker/src/routes/lists.ts`
  - `apps/worker/test/lists-route.test.ts`
- Modify:
  - `packages/shared/src/index.ts`: `export * from './lists';`
  - `apps/worker/src/db/schema.ts`: mirror both tables (same style as `climb_comments` at :666).
  - `apps/worker/src/routes/climb.ts`: `export` on `REAL_SEND` only.
  - `apps/worker/src/index.ts`: `app.route('/api/me/lists', myListRoutes)` next to `/api/me/export` (before the `/api/me` mounts), and `app.route('/api/lists', listRoutes)`.
- Test: new `lists-route.test.ts`; extend `packages/shared/src/api.test.ts` (or a new `lists.test.ts` beside it).

**Interfaces:**
- Migration:
  ```sql
  -- K11: custom lists. A deleted list keeps its row (name wiped) so the hourly create count holds; its items go.
  CREATE TABLE `lists` (
  	`id` text PRIMARY KEY NOT NULL,
  	`owner_id` text NOT NULL,
  	`name` text NOT NULL,
  	`is_public` integer DEFAULT 0 NOT NULL,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	`deleted_at` integer
  );--> statement-breakpoint
  CREATE INDEX `lists_owner_idx` ON `lists` (`owner_id`, `created_at`);--> statement-breakpoint
  CREATE TABLE `list_items` (
  	`list_id` text NOT NULL,
  	`climb_id` text NOT NULL,
  	`added_at` integer NOT NULL,
  	PRIMARY KEY(`list_id`, `climb_id`)
  );
  ```
- Shared `lists.ts` (exact):
  ```ts
  import { z } from 'zod';
  export const LIST_NAME_MAX = 40;
  export const LISTS_MAX = 50;
  export const LIST_ITEMS_MAX = 200;
  const ListName = z.string().trim().min(1).max(LIST_NAME_MAX);
  /** POST /api/lists. New lists are private unless `public` is true. */
  export const NewListSchema = z.object({ name: ListName, public: z.boolean().default(false) });
  /** PATCH /api/lists/:id: at least one key. */
  export const ListPatchSchema = z
    .object({ name: ListName.optional(), public: z.boolean().optional() })
    .refine((b) => b.name !== undefined || b.public !== undefined, { path: ['name'] });
  /** One of your lists. `has` only when GET /api/me/lists was asked about a climb. */
  export const MyListSchema = z.object({
    id: z.string(), name: z.string(), public: z.boolean(), count: z.number().int(), updatedAt: z.number(), has: z.boolean().optional(),
  });
  export const MyListsSchema = z.object({ lists: z.array(MyListSchema) });
  /** One climb on a list page. `live: false` is a retired climb; `youSent` is the viewer's own send. */
  export const ListItemSchema = z.object({
    climbId: z.string(), gymSlug: z.string(), wallId: z.string(), wallName: z.string(),
    grade: z.string(), kind: z.enum(['boulder', 'rope']), holdColor: z.string(), holdColor2: z.string().nullable(),
    live: z.boolean(), youSent: z.boolean(), addedAt: z.number(),
  });
  /** GET /api/lists/:id. `owner.id` is null when the owner's name reads "A climber". */
  export const ListPageSchema = z.object({
    id: z.string(), name: z.string(), public: z.boolean(), own: z.boolean(),
    owner: z.object({ id: z.string().nullable(), name: z.string() }),
    items: z.array(ListItemSchema).max(LIST_ITEMS_MAX), updatedAt: z.number(),
  });
  /** PUT /api/lists/:id/climbs/:climbId. `added` is false when the climb was already in the list. */
  export const ListAddSchema = z.object({ added: z.boolean(), count: z.number().int() });
  export type NewList = z.infer<typeof NewListSchema>;
  export type MyList = z.infer<typeof MyListSchema>;
  export type ListItem = z.infer<typeof ListItemSchema>;
  export type ListPage = z.infer<typeof ListPageSchema>;
  ```
  The schemas are **not** `.strict()`: an older app must still parse a response that gained a field. The worker test asserts exact key sets instead.
- `routes/lists.ts`:
  - Constants:
    - `export const LIST_CREATES_PER_HOUR = 10;`
    - `const NO_STORE = 'private, no-store';`
    - `const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': NO_STORE } });` (one helper for every refusal).
  - `export async function openList(db, viewerId, listId, now): Promise<{ id; ownerId; name; isPublic; updatedAt; own } | null>`. One statement:
    ```sql
    SELECT l.id, l.owner_id, l.name, l.is_public, l.updated_at
    FROM lists l JOIN players p ON p.id = l.owner_id
    WHERE l.id = ?1 AND l.deleted_at IS NULL AND (
      l.owner_id = ?2 OR (
        l.is_public = 1 AND p.deleted_at IS NULL AND p.is_character = 0
        AND (p.suspended_until IS NULL OR p.suspended_until <= ?3)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?2 AND b.blocked_id = l.owner_id) OR (b.blocker_id = l.owner_id AND b.blocked_id = ?2))
        AND NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'list' AND h.target_id = l.id AND h.resolved_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'list' AND r.target_id = l.id)))
    ```
    It returns null on no row. `own = owner_id === viewerId`.
  - `async function ownedList(db, viewerId, listId)`: `SELECT id FROM lists WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`. Every write calls it **first** and returns `notFound()` when null.
  - `myListRoutes.get('/')` (`GET /api/me/lists?climb=<id>`): your live lists, newest `updated_at` first.
    - `count` is `(SELECT count(*) FROM list_items i WHERE i.list_id = l.id)`.
    - When `climb` is given, `has` is `EXISTS (SELECT 1 FROM list_items i WHERE i.list_id = l.id AND i.climb_id = ?)`.
    - Returns `{ lists }`.
  - `listRoutes.post('/')`:
    1. `requirePlayer`, then `refuseIfSuspended`.
    2. Parse `NewListSchema`, else 400 `{ error: 'invalid', field: 'name', max: LIST_NAME_MAX }`.
    3. The filter (Rulings), else 400 `{ error: 'name_not_allowed' }`.
    4. One statement:
       ```sql
       INSERT INTO lists (id, owner_id, name, is_public, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?5
       WHERE (SELECT count(*) FROM lists WHERE owner_id = ?2 AND deleted_at IS NULL) < ?6
         AND (SELECT count(*) FROM lists WHERE owner_id = ?2 AND created_at > ?7) < ?8
       ```
    5. If `changes === 0`, read the live count: `>= LISTS_MAX` is 409 `{ error: 'lists_full', max: 50 }`, otherwise 429 `{ error: 'rate_limited' }`.
    6. 201 with a `MyList` (`count: 0`).
  - `listRoutes.get('/:id')`:
    1. `requirePlayer`; `openList`, else `notFound()`.
    2. Owner: the viewer's own `namesSeenBy` name when `own`; otherwise `namesSeenBy(db, viewer, [ownerId])`, with `id: null` when it reads `HIDDEN_NAME`.
    3. Items. Inner joins, so retired climbs stay and only a missing `climbs` row drops:
       ```sql
       SELECT i.climb_id, i.added_at, c.grade_label, c.hold_color, c.hold_color2, s.started_at AS set_started_at,
              (s.status != 'archived' AND c.removed_at IS NULL) AS live, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name,
              coalesce(sw.kind, w.kind) AS wall_kind, g.id AS gym_id, g.slug AS gym_slug
       FROM list_items i JOIN climbs c ON c.id = i.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       JOIN gyms g ON g.id = w.gym_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
       WHERE i.list_id = ? ORDER BY i.added_at, i.climb_id
       ```
    4. Hidden grades: `hiddenGradeSets(db, gymId, now)` once per distinct `gym_id`. A hidden grade reads `gradeLabelOf(null, kind)`.
    5. `wallName` is `pieceName(slug, wall_name)` when `isGymSlug(slug)`, as `climb.ts` does.
    6. `youSent` (the comment above it names `NOT_VOID`, for `void-audit.test.ts`): `inChunks(ids, chunk => SELECT DISTINCT a.climb_id FROM ascents a WHERE a.user_id = ? AND a.climb_id IN (${marks(chunk.length)}) AND ${REAL_SEND})`, bound `(viewer, ...chunk, now)`.
    7. Return `ListPage` with `NO_STORE`.
  - `listRoutes.patch('/:id')`:
    1. `ownedList`, else `notFound()`.
    2. Parse `ListPatchSchema` → 400 `invalid`.
    3. When `name` is present: `refuseIfSuspended`, then the filter.
    4. `UPDATE lists SET name = coalesce(?, name), is_public = coalesce(?, is_public), updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`.
    5. Return the `MyList`.
  - `listRoutes.delete('/:id')`:
    1. `ownedList`, else `notFound()`.
    2. `db.batch([DELETE FROM list_items WHERE list_id = ?, UPDATE lists SET deleted_at = ?, name = '', is_public = 0, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL])`.
    3. 204.
  - `listRoutes.put('/:id/climbs/:climbId')`:
    1. `ownedList`, else `notFound()`.
    2. If the item exists: 200 `{ added: false, count }`.
    3. The climb: `SELECT (s.status != 'archived' AND c.removed_at IS NULL) AS live FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id = ?`. No row is 404 `{ error: 'climb_not_found' }`. Not live is 409 `{ error: 'climb_retired' }`.
    4. `INSERT INTO list_items (list_id, climb_id, added_at) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM list_items WHERE list_id = ?1) < ?4 ON CONFLICT DO NOTHING`.
    5. If `changes === 0`: the item exists now (a parallel add won) → 200 `{ added: false, count }`; otherwise 409 `{ error: 'list_full', max: 200 }`.
    6. Otherwise `UPDATE lists SET updated_at = ?`, and 200 `{ added: true, count }`.
  - `listRoutes.delete('/:id/climbs/:climbId')`: `ownedList`, else `notFound()`. Then `DELETE FROM list_items WHERE list_id = ? AND climb_id = ?`; bump `updated_at` when a row went. 204.
  - Every handler sets `Cache-Control: private, no-store` before its first return.

- [ ] **Step 1: Failing tests (RED).** The caps can't be reached through the route alone (10 creates an hour), so seed straight into the tables: 49 or 50 `lists` rows with `created_at` older than an hour for the list cap, and 200 `list_items` rows (pointing at seeded climbs) for the item cap. In `lists-route.test.ts`, copy the setup of `climb-comments.test.ts`: `fixture()`, the `s1`/`s0` sets with `c1` live and `old` archived, plus a climb `gone` with `removed_at` set, `player()`, `hdr()`, `block`, `hold`, `reportBy`. Add `addMemorial(f.db)` and a climb on `memorial-w1` for the mixed-gym case.
  - Review Focus 1-5, each as written.
  - A plain flow:
    - create (201, private by default);
    - `GET /api/me/lists` shows it with `count: 0`;
    - add `c1` and the Memorial climb;
    - `GET /api/me/lists?climb=c1` shows `has: true`;
    - rename, then make public;
    - the page lists both climbs in added order with their `gymSlug`;
    - `ListPageSchema.parse(body)` succeeds;
    - delete, after which the owner's GET is the 404 and `GET /api/me/lists` is empty.
  - Exact key sets: the page, each item, a `MyList`.
  - Hidden grade (Also checked).
  - Statement count: wrap `f.env.DB.prepare` with a counter around one GET of a one-gym list of 3 climbs. Record the number in the commit body and assert at most that number plus 2.
  - Shared: `NewListSchema` defaults `public` to false and trims the name; `ListPatchSchema` refuses `{}`; `ListPageSchema` strips (does not reject) an unknown key.
- [ ] **Step 2: Run, confirm RED for the right reasons** (no tables, no route): `npx vitest run --root apps/worker --maxWorkers=2 test/lists-route.test.ts`. The report-route parts of Review Focus 1 stay red until Task 2; mark them `it.todo` here and move them to Task 2.
- [ ] **Step 3: Implement** the migration, schema mirror, shared file, route, mounts and the `REAL_SEND` export.
- [ ] **Step 4: Full worker suite, shared suite, `npm run typecheck`: green.** `void-audit.test.ts`, `climb-route.test.ts` and `projects-route.test.ts` pass unchanged.
- [ ] **Step 5: Commit** `feat(lists): lists tables and routes (K11)`. Put the statement count in the body.

---

### Task 2: Report target, purge and export (worker + shared)

**Files:**
- Modify:
  - `packages/shared/src/api.ts`: `REPORT_TARGETS` gains `'list'`; `ReportSchema`'s first branch enum gains `'list'`.
  - `apps/worker/src/routes/reports.ts`: `ownerOf`, `refreshNames`, `realLabel`, the resolve map.
  - `apps/worker/src/purge.ts`
  - `apps/worker/src/routes/export.ts`
  - `apps/web/src/screens/AdminReports.tsx`: `TYPE.list = 'List name'` (typecheck forces it).
  - `apps/web/src/safety/api.ts`: `MyReportIds` excludes `'list'` too (doc comment: "hidden server-side").
- Test: extend `reports.test.ts`, `purge.test.ts`, `export-route.test.ts`, `lists-route.test.ts` (the `it.todo`s from Task 1).

**Interfaces:**
- `reports.ts` `ownerOf(db, type, id, includeDeleted)`: the SQL map is synchronous today. Handle `'list'` before the map, with the reporter's id passed in:
  - From `POST /`, for `'list'` only, run `alreadyReported` **first**: a repeat report answers `{ ok: true }` as for every other target (`openList` refuses a viewer who already reported the list, so without this a retry would read `target_not_found`). Then `const l = await openList(db, u.id, targetId, now); target = l && { owner: l.ownerId, named: true };`. So private, blocked, held and gone lists are all `target_not_found`. Change `ownerOf`'s callers as little as possible: give it an optional `viewerId` argument, used only for `'list'`.
  - From resolve (suspend): `SELECT owner_id AS owner, 1 AS named FROM lists WHERE id = ?` (deleted rows included), so the owner of a list deleted after the report can still be suspended.
- `refreshNames`: `'list'` returns early (no name map carries it).
- `realLabel`: `list: 'SELECT name AS label FROM lists WHERE id = ? AND deleted_at IS NULL'`.
- Resolve map, `remove`: `list: () => q("UPDATE lists SET name = 'Untitled list', is_public = 0, updated_at = ? WHERE id = ? AND deleted_at IS NULL", now, targetId)`.
- `AdminReports.tsx`: `list` uses the person `ACTIONS` (Keep, Remove, Suspend). Only the `TYPE` label is added.
- `purge.ts`, inside the batch, before `players` goes, next to the K8 lines:
  ```ts
  // Their lists go, with the reports and holds on them, then the climbs in them.
  ...['reports', 'moderation_holds'].map((t) =>
    q(`DELETE FROM ${t} WHERE target_type = 'list' AND target_id IN (SELECT id FROM lists WHERE owner_id = ?1)`, id),
  ),
  q('DELETE FROM list_items WHERE list_id IN (SELECT id FROM lists WHERE owner_id = ?1)', id),
  q('DELETE FROM lists WHERE owner_id = ?1', id),
  ```
  Reports the purged climber filed on others' lists already go with `DELETE FROM reports WHERE reporter_id = ?`.
- `export.ts`: two more reads in the `Promise.all`:
  - `SELECT id, name, is_public AS isPublic, created_at AS createdAt, updated_at AS updatedAt FROM lists WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at, id`
  - `SELECT i.list_id AS listId, i.climb_id AS climbId, i.added_at AS addedAt FROM list_items i JOIN lists l ON l.id = i.list_id WHERE l.owner_id = ? AND l.deleted_at IS NULL ORDER BY i.added_at, i.climb_id`
  - Output: `lists: [{ id, name, public: boolean, createdAt, updatedAt, climbs: [{ climbId, addedAt }] }]`.
  - Deleted lists are not exported (nothing readable is left in them).

- [ ] **Step 1: Failing tests (RED).**
  - `reports.test.ts`:
    - A reports B's public list (200).
    - Three reporters put it on hold: a 404 for a stranger, 200 for B.
    - The reporter's own GET is a 404 right after their report, and the same reporter posting the report again gets 200 `{ ok: true }`, not 404.
    - Reporting a private list, a blocked owner's list, a deleted list or an unknown id is 404 `target_not_found`, all identical.
    - B reporting B's list is 400 `self`.
    - Admin `GET /api/admin/reports` labels it with the list's name.
    - `remove` makes the name `Untitled list` and `is_public` 0.
    - `suspend7` sets B's `suspended_until`, after which B's other public lists are a 404 for A.
  - `purge.test.ts`: after a purge, no `lists`, `list_items`, or `reports` / `moderation_holds` rows with `target_type = 'list'` on B's lists remain. Another climber's list that holds the same climb is untouched.
  - `export-route.test.ts`: two live lists with their climbs in added order; a deleted list absent.
  - `api.test.ts`: `ReportSchema` accepts `{ targetType: 'list', reason: 'spam' }` and refuses `{ targetType: 'list', reason: 'loose_hold' }`.
- [ ] **Step 2: Run, confirm RED**: `npx vitest run --root apps/worker --maxWorkers=2 test/reports.test.ts test/purge.test.ts test/export-route.test.ts test/lists-route.test.ts`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Worker, shared and web suites, `npm run typecheck`: green.** `setter-reports.test.ts` and `setter-data-reports.test.ts` pass unchanged (they read `REPORT_TARGETS`).
- [ ] **Step 5: Commit** `feat(lists): report a list, purge and export cover lists (K11)`.

---

### Task 3: Lists screen, list page, add from the climb page, share (web)

**Files:**
- Create:
  - `apps/web/src/lists/api.ts`
  - `apps/web/src/lists/copy.ts`
  - `apps/web/src/lists/useLists.ts`
  - `apps/web/src/lists/ListsScreen.tsx` (`/lists`)
  - `apps/web/src/lists/ListPage.tsx` (`/lists/$id`)
  - `apps/web/src/lists/AddToList.tsx`
  - `apps/web/src/lists/ListsEntry.tsx`
  - tests: `apps/web/src/lists/ListPage.test.tsx`, `AddToList.test.tsx`, `copy.test.ts`
- Modify:
  - `apps/web/e2e/profile.fixture.ts`: mock `GET /api/me/lists` next to `/api/me/projects`.
  - `apps/web/src/router.tsx`: two routes, next to `/projects`.
  - `apps/web/src/climb/ClimbScreen.tsx`: one import, one line in `Body`.
  - `apps/web/src/screens/Profile.tsx`: one import, `<ListsEntry />` right after `<ProjectsEntry />`.
  - `apps/web/src/feed/ShareNote.tsx`: the optional `label` prop.

**Interfaces:**
- `lists/api.ts`:
  - Keys: `MY_LISTS_KEY = ['lists', 'mine'] as const`; `myListsForKey = (climbId: string) => ['lists', 'mine', climbId] as const`; `listKey = (id: string) => ['lists', 'page', id] as const`.
  - Reads:
    - `fetchMyLists(climbId?)`.
    - `fetchList(id): Promise<ListPage | null>`: a 404 returns `null`, any other non-OK throws `ApiError(status, code)`. A 401 is recognised with the same `signedOut` helper as `climber/api.ts` (import it from there).
  - Writes, each throwing `ApiError(status, json.error)` on a non-OK:
    - `createList({ name, public })`
    - `patchList(id, patch)`
    - `deleteList(id)`
    - `addToList(id, climbId)`
    - `removeFromList(id, climbId)`
  - Every fetch uses `credentials: 'same-origin'` and parses with the shared schemas (dynamic `import('@vekt/shared')`, as `climber/api.ts` does).
  - `listPath = (id: string) => `/lists/${encodeURIComponent(id)}``.
  - `listShareUrl = (id: string) => `${isNative() ? API_BASE : location.origin}${listPath(id)}``.
- `lists/copy.ts`, `errorLine(e: unknown): string` (exact strings):
  - `name_not_allowed` → `That name isn't allowed. Try another.`
  - `invalid` (name) → `Names can be 1 to 40 characters.`
  - `lists_full` → `You have 50 lists, the most you can keep. Delete one to make another.`
  - `list_full` → `This list has 200 climbs, the most it can hold.`
  - `rate_limited` → `You've made a lot of lists in the last hour. Try again later.`
  - `climb_retired` → `This climb is no longer on the wall.`
  - 403 `suspended` → `Your account can't name lists right now.`
  - anything else, offline included → `Couldn't save. Check your connection and try again.`
- `useLists.ts`:
  - `useMyLists(climbId?)` and `useList(id)`: `retry: false`, `staleTime: 30_000`.
  - Mutations invalidate `['lists']` (which covers mine, mine-for-a-climb and pages).
- `ListsEntry`: adds `GET /api/me/lists` to every You load, so add a mock for it (`{ lists: [] }`) wherever `apps/web/e2e/profile.fixture.ts` mocks `/api/me/projects`, or the "no console errors" checks in the You specs go red. The same markup as `ProjectsEntry`, `data-lists-entry`, label `Lists`, right side `{n}` (the live list count). It renders nothing when signed out.
- `ListsScreen` (`/lists`): `Frame title="Lists"`, a back button as in `ProjectsScreen` (falls back to `/profile`).
  - A `New list` button (the `pill` class) opens an inline form:
    - a text field labelled `Name` (`maxLength={40}`, autofocus);
    - `Create` and `Cancel`.
    - New lists are private. The note under the field reads `Only you can see it until you make it public.`
  - Rows (`data-list-row={id}`, `min-h-14`, hairline top border, as in `ProjectLine`): the name on the first line; the second line, muted, `{n} climbs · Public` or `{n} climbs · Private` (`1 climb` singular). A row opens `/lists/$id`.
  - Empty: `No lists yet. Make one here, or add a climb to a list from its page.`
  - Loading: `Loading your lists` (`aria-busy`). Error: `Couldn't load your lists.` with a `Try again` button.
- `ListPage` (`/lists/$id`): `ListView({ id, go, back })` is route-free (tests render it). `ListPage` is the route. `Frame title="List"`.
  - Signed out, or the profile not finished, or a 401: `Sign in to see this list.` with a `Sign in` / `Finish profile` link to `/onboarding` (copy the session page's branch).
  - Loading: `Loading the list`. Error: `Couldn't load this list.` + `Try again`. Missing (`null`): `<p data-list-missing>This list isn't available.</p>` and a `Back to You` link to `/profile`.
  - Head:
    - the name (`text-[22px] font-semibold`);
    - then `By {owner.name}`. The name is a link to `/climber/<id>` when `owner.id` is not null and not `own`. For the owner it reads `By you`.
    - then muted `{n} climbs · Public` or `· Private`.
  - Owner controls, in one row under the head:
    - `Share` (only when public): `useShare().share(list.name, listShareUrl(id))` and `<ShareNote note={note} label="List link" />`.
    - `Rename`: an inline field prefilled, `Save` / `Cancel`.
    - a `Switch` labelled `Public`. When it is off, the muted line under it reads `Only you can see this list. Make it public to share it.`; when it is on, `Anyone with the link who's signed in to VEKT can see it.`
    - `Delete`: confirmation `Delete this list? This can't be undone.` with `Delete` and `Cancel`. On success, navigate to `/lists`.
  - Non-owner: `Share` (the list is public by construction) and, at the bottom, `Report this list`. That opens `Sheet title="Report this list"` with `ReportSheet target={{ type: 'list', id }}`, with `onSent={() => setReported(true)}`. Closing the sheet invalidates `listKey(id)` when `reported` is set, as `ClimbComments.tsx:85` does with `setChanged`. Invalidating inside `onSent` would turn the page into "isn't available" and unmount the sheet before its thanks line shows.
  - Items (`<ol>`; `data-list-item={climbId}`; each an `<a href="/climb/<id>">` with `go` on a plain click, as `SessionCard` does; `min-h-14`):
    - Line 1: the hold dot or dots (`dotColours` from `ClimbScreen.tsx`), then `{grade} {hold name}`.
    - Line 2, muted: `{wall}`, then `· {gym name}` when the list spans more than one gym, then `· Sent` when `youSent`.
    - Retired (`live: false`): line 2 is `No longer on the wall` (muted), with `data-list-retired`.
    - The owner gets a `Remove` text button per row (`min-h-11`, outside the `<a>`, `aria-label="Remove {grade} {hold name} from this list"`).
    - Empty: owner `No climbs yet. Open a climb and tap Add to list.`; others `No climbs in this list.`
  - No XP, level, division, territory, ink or crown anywhere.
- `AddToList.tsx`:
  - `ListsGate({ climbId })` renders `AddToList` only when `useMe().data?.profileComplete`.
  - `AddToList` is a text button `Add to list` (the climb page's `link` style, `data-add-to-list`) that opens `Sheet title="Add to list"`. `useMyLists(climbId)` runs inside the open sheet's body, not in the button, so a climb page view fetches nothing new and the existing `ClimbScreen` tests need no new mock:
    - Each of your lists from `useMyLists(climbId)` is a row button: `role="checkbox"`, `aria-checked={has}`, the name, and a check icon when it's in. A tap calls `addToList` or `removeFromList`, optimistically, and reverts on failure with `errorLine` in a `role="alert"` line.
    - Under the rows, `New list`: a name field and `Create and add`, which calls `createList({ name, public: false })` then `addToList`. If the add fails after the create, the list stays and the error line shows.
    - Empty: `No lists yet. Name one below.`
    - Loading: `Loading your lists`. Error: `Couldn't load your lists.` + `Try again`.
- `ClimbScreen.tsx` `Body`: after the `Actions` line add `{p?.live ? <ListsGate climbId={p.id} /> : null}`. `p` is null offline, so the button never shows offline or on a retired climb. Nothing else in the file changes.
- `router.tsx`: `createRoute({ getParentRoute: () => rootRoute, path: '/lists', component: ListsScreen })` and `createRoute({ getParentRoute: () => rootRoute, path: '/lists/$id', component: ListPage })`, imported the way `/projects` and `/climber/$id` import theirs (read the top of `router.tsx`: tab screens use `lazyRouteComponent`, the rest may be static).
- `ShareNote.tsx`: `export function ShareNote({ note, label = 'Session link' }: { note: Note; label?: string })`, with `aria-label={label}`. Nothing else changes.

- [ ] **Step 1: Failing tests (RED).**
  - `ListPage.test.tsx` (`renderToStaticMarkup`, `vi.mock` of `./useLists`, `../session` and the router, as `ClimberScreen.test.tsx` does):
    - every state's exact strings;
    - an owner's private list shows the Public switch off, no `Share`, and the private line;
    - an owner's public list shows `Share`;
    - a non-owner's view shows `By Lena` linked to `/climber/u7`, `Share` and `Report this list`, and no `Rename`, `Delete`, `Remove` or switch;
    - `owner.id: null` renders `By A climber` with no link;
    - a retired item shows `No longer on the wall` and still links to `/climb/old`;
    - a two-gym list names the gym on each row, and a one-gym list doesn't;
    - `youSent` shows `· Sent`;
    - no `XP`, `Level`, `Division` or `Territory` in the visible text (strip tags first).
  - `AddToList.test.tsx`: rows reflect `has` (`aria-checked`), the empty state, and nothing rendered when signed out.
  - `copy.test.ts`: every `errorLine` string.
  - `ClimbScreen.test.tsx`: `data-add-to-list` is present on a live page for a signed-in climber, and absent when retired, offline or signed out.
  - `feed.test.tsx` and the session page tests still pass, and `ShareNote` still labels `Session link` by default.
- [ ] **Step 2: Run, confirm RED** (`npx vitest run --root apps/web src/lists src/climb`).
- [ ] **Step 3: Implement.** Then the web suite and `npm run typecheck`: green. `git diff --stat` shows nothing under `apps/web/src/setter/` or `apps/web/src/design/`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md verification rule):
  - `preview_start` the local app with the local worker and D1 (migration 0065 applied locally only).
  - Signed in, open a climb and tap `Add to list`, make a list, then see the check.
  - You → Lists → the list: rename it, make it public, Share, and see "Link copied" or the share sheet.
  - Check at 390 px and desktop; console clean.
  - Task 4 does the two-player check.
- [ ] **Step 5: Commit** `feat(lists): lists screen, list page, add to list from the climb page, share (K11)`.

---

### Task 4: End to end, the two-phone check, STATUS

**Files:**
- Create: `apps/web/e2e/lists.spec.ts`
- Modify: `docs/STATUS.md`

**Interfaces:**
- Consumes Tasks 1-3.

- [ ] **Step 1: e2e** (`lists.spec.ts`, mocked API in the style of `climber.spec.ts`):
  - From a mocked live climb page, tap `Add to list`. The sheet shows two lists; tapping one sends `PUT /api/lists/L1/climbs/c1` and it reads checked. A mocked 409 `climb_retired` reverts it and shows the retired line.
  - `Create and add` with `Weekend` sends `POST /api/lists` then the `PUT`.
  - You shows `Lists` with the count. `/lists` shows both rows; tapping one opens `/lists/L1`.
  - The owner's page: rename (`PATCH` with `{ name }`), the Public switch (`PATCH` with `{ public: true }`), then `Share` appears. With `navigator.share` stubbed away and the clipboard granted, `Share` shows `Link copied`, and the copied text ends in `/lists/L1`.
  - Delete with the confirmation, then land on `/lists`.
  - A retired row reads `No longer on the wall`.
  - `/lists/L9` mocked as 404 shows `This list isn't available.`
  - A non-owner mock shows `By Lena`, `Report this list`, and no `Delete`.
  - No console errors.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/lists.spec.ts --project=mobile`, then `--project=desktop`: green.
  - Then the sweep: worker, shared and web suites, and `npm run typecheck`.
  - Then the e2e specs that read the climb page, You (through `profile.fixture.ts`, which now mocks `/api/me/lists`), share or reports: `climber.spec.ts`, `sessions.spec.ts`, `profile.spec.ts`, `person-menu.spec.ts`, `inbox.spec.ts`, `shell.spec.ts`, `log.spec.ts`.
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md), the done-when.** `preview_start` the local app with the local worker and D1 (migration 0065 applied locally only). Use two local test players (preview sign-in; values from the project's own seed or fixtures, never real credentials) in two separate browser contexts, standing in for two phones.
  - As A at 390 px: open a climb, `Add to list` → `Create and add` "Arch warm-ups". Add two more climbs, one of them on a set you then archive locally (or a climb with `removed_at` set in local D1). Open the list, make it public and tap `Share`; take the copied link.
  - As B, in the other context: open that link. Check:
    - the name, `By A`, and the three climbs, with the retired one reading `No longer on the wall`;
    - a climb B has sent shows `· Sent`;
    - `Report this list` is present.
  - As A, make the list private. As B, reload: `This list isn't available.`
  - As B, open a made-up `/lists/<uuid>`: the same screen.
  - Repeat A's part in the Android emulator if it is available (K9 and K10 did); the link it shares starts with `API_BASE` (the local build sets `VITE_API_BASE`) followed by `/lists/`, never `capacitor://`. Console clean.
  - Screenshots:
    - the Add to list sheet at 390 px;
    - A's list page (owner) at 390 px and desktop;
    - B's view of the list at 390 px;
    - B's 404 screen at 390 px;
    - You with the Lists row at 390 px.
- [ ] **Step 4: STATUS row** under K10, same format.
  - Description: "K11 custom lists: make named lists of climbs from a climb's page (Add to list) or from You → Lists; private by default, public lists open for any signed-in climber from their share link (`/lists/<random id>`); retired climbs stay in a list marked "No longer on the wall"; private lists, blocks either way, held lists and gone or suspended owners all get the same 404; hidden owners read "A climber"; names pass the comment filter; 50 lists, 200 climbs each, 10 new lists an hour; a public list can be reported (`docs/superpowers/plans/2026-12-10-k11-custom-lists.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop with two players. Not pushed. Migration 0065 is local only: remote D1 needs the owner's yes and must be applied BEFORE the worker is deployed."
- [ ] **Step 5: Commit** `test(lists): lists end to end, status (K11)`.

## Out of scope

- Group lists with Viewer or Editor members and invitations; "Export List" to plan a session; copying someone's list; reordering, sorting or notes per climb.
- Lists on climber pages (Kaya's profile Lists tab): a later add to K10's page that reads the owner's public lists through `openList`.
- Signed-out reading of public lists.
- Universal links (iOS `apple-app-site-association`) and Android app links, so a shared link opens in the app. They need `.well-known` files on vektclimb.com and entitlements: an owner step.
- Returning to the deep link after signing in from it (`/onboarding` lands on the map today, for sessions and climber pages too).
- The existing share-link bug: the session page and session card share `${location.origin}/session/…`, which is `capacitor://localhost/…` in the apps. The fix is K11's `isNative() ? API_BASE : location.origin`, applied to those two lines. Left for the owner, because those files are the feed's.
- Official gym lists, benchmarks and circuits (S7, setter side).
- A per-list rename cooldown (Rulings, rate limits).
- Any remote migration, push or deploy (the owner's yes).
