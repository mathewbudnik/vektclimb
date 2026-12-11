# K23 Report a missing climb: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A climber who sees a climb on the wall that isn't in the app can tell the gym team. The button is on the wall sheet and on the climb page. The climber picks nothing; the report is about the wall they are looking at, with an optional note of up to 200 characters ("orange V4 left of the arete"). It arrives in the same queue as K3's "Report this climb": the owner's `/admin/reports`, where it shows as **Missing climb** with the wall and gym name, and the only action is **Seen**.

**Architecture:**
- **No new table, no migration.** A report is a row in the existing `reports` table (migration 0015): `target_type = 'missing_climb'`, `target_id = <wall id>`, `reason = 'missing_climb'`, `note` (nullable). The schema fits as is: `reporter_id`, `target_type`, `target_id`, `reason`, `note`, `created_at`, unique on `(reporter_id, target_type, target_id)`.
- **One new route file**, `apps/worker/src/routes/missingClimb.ts`, mounted at `/api/missing-climbs`: `POST /api/missing-climbs`. It is the **only** writer of `missing_climb` rows. The generic `POST /api/reports` refuses the new target (it is in neither `ReportSchema` branch), so the note can't skip the word filter through the old door.
- **Admin queue.** `missing_climb` joins `REPORT_TARGETS`, so `/api/admin/reports` lists it with no new query. It is keep-only, like `climb`: no hold, no remove, no suspend.
- **Shared.** A new `packages/shared/src/missingClimb.ts` holds the body schema and constants. The note rule is K14's (`GymPostBodySchema`): no control or format characters except `\n` and U+200D, and at least one visible character. `BLANK_LOOKING` in `gymPage.ts` gains `export` so both use one list.
- **Web.** A new `apps/web/src/missing/` folder: `api.ts`, `copy.ts`, `MissingClimbSheet.tsx` (the note and Send), `MissingClimbLink.tsx` (the text button, signed-in only). One line each in `map/WallSheet.tsx` and `climb/ClimbScreen.tsx`.
- **Nothing under `apps/worker/src/setter/` or `apps/web/src/setter/` is edited.** See the Rulings for what that means for the done-when.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 K23 (:697): "Report a missing climb. A button on the wall sheet and climb page that tells the gym a climb isn't in the app (arrives where setter feedback does)." Done when: "The report reaches the setter's queue". Waits on: K3 (done: `/climb/$id` and Report this climb are live on this branch).
- §3.7 (:158): "Report a missing climb | **Missing**". §4 (:274): reviewers name "no way to flag a missing climb".
- §7.1 (:566-571): core screens stay game-free.
- `docs/research/kaya/gap-check-2026-12-10.md` (:17): Kaya's public help says climbers can't add a missing climb; they log against a generic grade and must contact the gym. Peer apps (Pebble, TopLogger) have the button. That is the gap to close.

No Kaya server is called. The Kaya facts come from the spec's survey of public help-center pages and store listings.

## What exists today (read before starting)

**Where setter feedback arrives**
- The setter app's feedback is `GET /api/setter/gyms/:slug/feedback` (`apps/worker/src/setter/feedback.ts`), shown at `/setter/$gym/reports?tab=feedback` (`apps/web/src/setter/data/FeedbackTab.tsx`).
- It has **no table**. `feedbackReport` builds one row per **live climb** from counts that already exist: scout votes, tags, sends, tries and reactions. A climb that isn't in the app has no row there, and nothing a climber writes is stored for it.
- Nothing under `apps/worker/src/setter/` reads the `reports` table (`grep -rn "FROM reports" apps/worker/src/setter` is empty).
- K3's "Report this climb" (`ClimbScreen.tsx:242-257`) posts a `climb` report to `/api/reports`. It never hides anything (`reports.ts`: "A climb's condition is for the setting crew to read"). It shows at `/admin/reports`, the owner's page (`requireOwner`, `OWNER_EMAILS`), where the only action is **Seen** (`AdminReports.tsx` `CLIMB_ACTIONS`). Its thanks line is `Thanks. Sent to the gym team.` (`ReportSheet.tsx` `thanksLine`).
- So today the one place a climber's message about a climb reaches the gym team is `/admin/reports`.

**The `reports` table and its routes** (`apps/worker/src/routes/reports.ts`, `packages/shared/src/api.ts:853-900`)
- `reports_uq` is unique on `(reporter_id, target_type, target_id)`, forever. A `climb` report gets around it with a replace path: a repeat replaces the earlier row once that row is a day old or the owner has reviewed it (`moderation_holds.reviewed_at`).
- `REPORTS_PER_DAY = 20` counts **every** report type a player filed in 24 hours, in two statements (the climb replace and the insert).
- `REPORT_TARGETS` drives `MyReportsSchema`, `AdminResolveSchema` and `AdminReportsSchema`. Adding a target makes TypeScript demand an entry in `ownerOf`, `realLabel`, `AdminReports.tsx` `TYPE` and `safety/api.ts` `MyReportIds` (K8, K11 and K14 each did this).
- `AdminReportsSchema` parses `reason` against `ANY_REPORT_REASONS`, and `AdminReports.tsx` `REASON` is a `Record` over the reasons, so a new reason needs a label there.
- The admin list shows reports newer than the item's `moderation_holds.reviewed_at`. Resolving with `keep` writes the hold row with `reviewed_at`, which is how **Seen** clears an item.
- `GET /api/reports/mine` returns every report the climber filed. `MyReportIds` keeps only targets the app hides client-side.

**Moderation helpers**
- `refuseIfSuspended(c, id)` (`auth.ts:308`) throws 403 `{ error: 'suspended' }`.
- `isClean(text, 'comment')` (`moderation.ts:132`) checks the NEVER list. K8's order is suspension, then the filter, and a refusal names no word.
- `GymPostBodySchema` (`packages/shared/src/gymPage.ts`) is K14's rule for user text. `BLANK_LOOKING` there is not exported yet.

**Walls and gyms**
- `walls (id, gym_id, name, kind, …)`. A wall is retired when `setter_walls.retired_at` is set (`setter/admin.ts` `NOT_RETIRED_SQL`). The climber-facing name is `WALL_NAME_SQL` (the setter label, else `walls.name`), then `pieceName(slug, name)`.
- `gymBySlug(db, slug)` is in `routes/gym.ts:57`. `GymSlugSchema` and `isGymSlug` are in shared.
- The test fixture (`test/sets-fixture.ts`) has gym `sst` with walls `w1` "The Arch" and `w2` "Cave". `addMemorial(db)` adds gym `memorial` with wall `memorial-w1`.

**Account data**
- `purge.ts:149`: `DELETE FROM reports WHERE reporter_id = ?` already removes everything a purged player filed, so the new rows are covered with no change.
- `routes/export.ts` reads **no** reports today (no report type is exported). K23 adds a read for its own rows only.

**Web entry points**
- The wall sheet's scrolling list ends with the `New set recap` link (`WallSheet.tsx:965-975`), inside the list `<div>` that renders in both the game-on and game-off branches. `useGym().slug` and `useMe()` are already in scope in `SheetContent`.
- The climb page's `Body` (`ClimbScreen.tsx:259-291`) ends with `{p?.live ? <ReportGate id={p.id} /> : null}`. `ClimbPage` carries `gymSlug`, `wallId` and `wallName`.
- `Sheet` is `safety/PersonMenu.tsx`. `SHEET_ACTION` and `SHEET_ROW` are exported from `safety/ReportSheet.tsx`.

**Migrations**
- The highest is `0071_first_run.sql`. **K23 adds no migration.** Nothing remote needs applying before deploy.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Which table | The existing `reports` table, `target_type = 'missing_climb'`, `target_id` = wall id, `reason = 'missing_climb'`. No migration. | There is no setter feedback table to insert into (it's computed from counts). `reports` is where K3's climb reports already go, its columns fit exactly, purge already covers it, and the admin page lists it for free. | A colour or grade guess has no column, so it goes in the note. Structured fields later need a table of their own; the rows here move with one `INSERT … SELECT`. |
| How the setter queue sees it (the done-when) | It lands in `/admin/reports`, the same queue as K3's Report this climb, labelled **Missing climb** with `{wall}, {gym}`, and the reporter's note. The only action is **Seen**. **Setter staff who aren't on `OWNER_EMAILS` don't see it.** A "Missing climbs" list in the setter app's Feedback tab is an **owner follow-up** (it needs edits under `setter/`, which this task may not make). | The setter feedback queue can't show a climb that isn't live without editing setter code. The owner is a Momentum setter and already reads climb reports there. | The done-when is met for the owner only. If the owner wants every setter to see them now, the follow-up is about 40 lines: a `reports` read in `setter/feedback.ts` scoped by `walls.gym_id`, and a list in `FeedbackTab.tsx`. |
| A staff-only list outside `setter/` (for example on K14's gym page, using `staffAt`) | **Not built.** | It would be a second queue in the climber app that setters don't look in, and it pulls K14's files into K23. Three tasks stay three. | Same as the row above. |
| Request shape | `POST /api/missing-climbs` with `{ gym, wallId, note? }`. `gym` is a gym slug. 200 `{ ok: true }` on success **and** on a same-day repeat (indistinguishable). | The wall sheet and climb page both know the gym slug and the wall id. A body (not a nested URL) keeps it off `/api/gyms`, where three route files already share the prefix. | None. |
| Which gym | **Any** gym, not only the player's selected one. Selection is client state (`useGym`), and the climb page can show a climb from another gym. | The server checks the wall belongs to the named gym, not the player's selection. | None. |
| Unknown or wrong wall | 400 `{ error: 'invalid', field }` when the body fails the schema (`GymSlugSchema` is a pattern, `^[a-z0-9-]{1,40}$`, so `NOPE!` is 400 `field: 'gym'`). 404 `{ error: 'gym_not_found' }` when a well-formed slug has no gym row. 404 `{ error: 'wall_not_found' }` when the wall doesn't exist, belongs to a **different** gym than `gym`, or is retired (`setter_walls.retired_at` set). | A report must name a wall the gym can find. A mismatch is the client's bug or someone probing; both get the same 404 as an unknown wall. | None. |
| Note | Optional. Shared `MissingClimbReportSchema.note`: `trim`, at most **200** (`MISSING_CLIMB_NOTE_MAX = REPORT_NOTE_MAX`). Empty after trim means no note (stored NULL). A non-empty note refuses every `\p{Cc}` except `\n` and every `\p{Cf}` except U+200D, and needs a visible character after `BLANK_LOOKING` is removed (K14's rule). Then `refuseIfSuspended`, then `isClean(note, 'comment')`, else 400 `{ error: 'note_not_allowed' }`, naming no word. | Only the owner reads notes, but it's still user text in an admin page: same rule as every other free text since K8. | None. |
| Colour or grade pickers | **No.** The note carries them ("Colour, grade, where on the wall" is the placeholder). | Keep it minimal. A setter reads the note and finds the climb. | A structured picker is a later task with its own table. |
| Suspended players | 403 `suspended` (the throw from `refuseIfSuspended`), checked after the schema and before the wall lookup. | K8's order. A suspended account can't send free text. | A suspended climber can't flag a missing climb for 7 days. |
| Deleted or unfinished accounts | `requirePlayer`: 401 signed out, 403 `profile_incomplete`, 403 `deleted` (the 30-day wait). 18+ comes with `requirePlayer` (birth year at profile). | Same as every write. | None. |
| Dedupe | One row per player per wall (`reports_uq`). A repeat on a wall the player reported **less than 24 hours ago, and not yet marked Seen**, is answered 200 `{ ok: true }` and changes nothing (the first note stays). A repeat after 24 hours **or** after the owner marked the wall Seen **replaces** the row: new `note`, new `created_at`, so it shows in the queue again. | "Same player, same wall, same day" is one report. A new missing climb on the same wall next week must reach the queue again, and the unique index allows one row, so it replaces (K3's climb path does the same). | A same-day second note is dropped. The sheet says nothing different, so a climber who wants to add detail can't until tomorrow. |
| Rate limit | Counted on `target_type = 'missing_climb'` only: at most **5 in any rolling hour** (`MISSING_CLIMB_PER_HOUR`) and **20 in any rolling 24 hours** (`MISSING_CLIMB_PER_DAY`) per player, counted from `created_at` (a replaced row counts at its new time). The count and the write are one statement. Over: 429 `{ error: 'rate_limited' }`. **The generic `REPORTS_PER_DAY` excludes `missing_climb`**: one `AND target_type != 'missing_climb'` in each of its two counting statements in `reports.ts`. | Missing-climb reports shouldn't use up a player's budget for reporting abuse, and abuse reports shouldn't block a missing climb. | A gym reset could have more than 5 missing climbs a player wants to flag in an hour. The numbers are two constants. |
| Holds | **None.** The new route never touches `moderation_holds`, and a `missing_climb` target is never hidden from anyone (there's nothing to hide). | Like `climb`. | None. |
| Admin actions | Keep-only: **Seen** (`keep`). `POST /api/admin/reports/resolve` with `remove`, `suspend7` or `suspend_forever` on `missing_climb` → 400 `{ error: 'invalid', field: 'action' }`. `AdminReports.tsx` shows `CLIMB_ACTIONS` for it. | There is no content to remove and no one to suspend (the reporter is not the target). | None. |
| Admin label | `TYPE.missing_climb = 'Missing climb'`; `REASON.missing_climb = 'Not in the app'`; `realLabel` reads `{pieceName(slug, wall name)}, {gym name}` (for example `The Arch, SST`), `''` when the wall is gone. | The owner needs the wall and gym to act. | None. |
| Reporter's identity | Not shown to the owner (the admin list carries no reporter, as today). Never in any response. | Same as every report. | None. |
| Wording | Link: `Report a missing climb`. Sheet title: `Report a missing climb`. Thanks: `Thanks. Sent to the gym team.` (K3's line). No "the setters will see it": only the owner sees the queue today. | Plain, and true. | None. |
| Offline | Online only, no queue. A failed fetch shows `Couldn't send. Check your connection and try again.` and keeps the note in the field. | A report is rare and not time-critical. The log queues exist because sends are frequent. | A climber offline at the wall has to try again later. |
| Signed out | The link doesn't render unless `useMe().data?.profileComplete`. | `requirePlayer` would refuse anyway. | None. |
| Where on the climb page | Under Report this climb, whenever the page loaded online (`p` set), live or retired. | The page's wall is still the wall the climber is standing at. | None. |
| Where on the wall sheet | At the end of the scrolling list, after the recap link, in both game-on and game-off. | Out of the way of logging. The tab bar, the footer and the chips are untouched. | A climber has to scroll to the end of a long wall. |
| Purge | No change: `purge.ts:149` deletes every `reports` row the player filed. A test proves the new rows go. Hold rows on a wall (from Seen) stay: they hold no personal data. | Already covered. | None. |
| Export | New key `missingClimbReports: [{ gymSlug, wall, note, createdAt }]`, the player's own `missing_climb` rows, oldest first. Wall named with `pieceName` like the export's other walls. Other report types stay unexported (existing gap, not K23's). | The brief asks for export of the new rows. | None. |
| My reports | `GET /api/reports/mine` lists `missing_climb` items (it lists everything). `MyReportIds` excludes `'missing_climb'`: nothing hides client-side. | Hiding a wall id client-side would be a bug. | None. |
| Response caching | `Cache-Control: private, no-store` on every response from the new route, error responses included. | It's a write tied to one player. | None. |
| Game-free | The route and the UI read nothing from the game: no XP, level, division, territory, crown, ink, scout or bounty. Identical with `GAME_OFF_GYMS='*'` and `''`. | §7.1. | None. |

## Global Constraints

- **Done when** (spec K23): a report from the wall sheet and one from the climb page both reach the queue. The check (Task 3): as a local test player, send one from each; as a local test player whose email is on `OWNER_EMAILS` **in the local test env only** (the way `reports.test.ts:62` sets it, or the owner's existing local setting; never edit `.dev.vars`), open `/admin/reports` and see two **Missing climb** items with wall, gym and note; tap **Seen** and the item goes. The setter app's Feedback tab is unchanged (owner follow-up, see Rulings).
- 18+ app: `requirePlayer` on the route. Plain wording: no "AI one-liners", no "due", "overdue" or "days left". The exact strings are in Task 2; use them.
- **Off limits:** `apps/worker/src/setter/`, `apps/web/src/setter/` (no edits, imports only); `apps/web/src/design/`; the props of `Sheet` and `ReportSheet`; the tab bar.
- Limits on existing files:
  - `WallSheet.tsx`: one import and one line.
  - `ClimbScreen.tsx`: one import and one line.
  - `reports.ts`: the `ownerOf`, `realLabel` and `refreshNames` entries, the keep-only check, and the `!= 'missing_climb'` in the two counts. Nothing else.
  - `gymPage.ts`: the word `export` on `BLANK_LOOKING`. Nothing else.
- Statements per `POST /api/missing-climbs` (the worst case, a same-day repeat): `requirePlayer` (2), `refuseIfSuspended` (1), wall-and-gym lookup (1), the upsert (1), the follow-up read when the upsert changed nothing (1). That is 6. Measure it in the Task 1 test and write the number in the commit body.
- D1: no statement binds an id list.
- Ids: `crypto.randomUUID()`.
- Constants, exported from `packages/shared/src/missingClimb.ts`: `MISSING_CLIMB_NOTE_MAX = REPORT_NOTE_MAX` (200). In the worker route: `MISSING_CLIMB_PER_HOUR = 5`, `MISSING_CLIMB_PER_DAY = 20`.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile`, then `--project=desktop`

## Review Focus

Each item has a test in the owning task. A reviewer should read these first.

1. **Spam: rate limit, dedupe, suspended** (Task 1).
   - P reports `w1` twice within an hour with different notes: both 200 `{ ok: true }`; one row; the note is the first one.
   - Advance 25 hours (or the owner marks `w1` Seen): a third report replaces the row (new note, new `created_at`) and the admin list shows it again.
   - 5 different walls in an hour are 200; the 6th is 429 `rate_limited` (seed walls `w3`..`w7` at `sst`). 20 in 24 hours (spread over hours with the fake clock), the 21st is 429.
   - Ten parallel reports on ten walls leave exactly 5 rows.
   - P files 20 `missing_climb` reports over a day, then `POST /api/reports` on a player still answers 200 (the generic budget excludes them). And 20 abuse reports don't stop a missing-climb report.
   - A suspended player: 403 `suspended`, no row.
2. **Filtered and invisible note text** (Task 1 and shared tests).
   - A NEVER-list word (take one from `moderation.test.ts`) → 400 `note_not_allowed`; the body doesn't contain the word; no row.
   - These are 400 `{ error: 'invalid', field: 'note' }`: `​‌⁠` only; `Orange‮ V4`; `⁦x`; `a\tb`; `a\r\nb`; a Hangul filler `ㅤ` only; 201 characters after trim.
   - `Orange V4\nleft of the arete` → 200 with the newline kept. `Pink 🧗‍♀️` (U+200D) → 200. `   ` → 200 with `note` NULL.
   - `POST /api/reports` with `{ targetType: 'missing_climb', targetId: 'w1', reason: 'missing_climb' }` or with `reason: 'other'` → 400 `invalid` (the generic door is closed), and no row.
3. **A wall or gym that doesn't exist, or belongs to another gym** (Task 1).
   - `{ gym: 'sst', wallId: 'nope' }` → 404 `wall_not_found`.
   - `{ gym: 'sst', wallId: 'memorial-w1' }` (after `addMemorial`) → 404 `wall_not_found`. `{ gym: 'memorial', wallId: 'memorial-w1' }` → 200, even though nothing in the request is about the player's selected gym.
   - `{ gym: 'NOPE!', wallId: 'w1' }` → 400 `invalid` `field: 'gym'`. `{ gym: 'nowhere', wallId: 'w1' }` and `memorial` before `addMemorial` → 404 `gym_not_found`.
   - A wall with `setter_walls.retired_at` set → 404 `wall_not_found`.
   - All of these carry `Cache-Control: private, no-store` and write no row.
4. **A deleted or purged player's rows** (Task 1).
   - A player with `deleted_at` set (inside the 30-day wait) → 403 `deleted`, no row.
   - After `purgeDeleted`, no `reports` row with that `reporter_id` and `target_type = 'missing_climb'` is left; another player's report on the same wall is untouched; the admin list still shows the other player's.
   - Export for a live player carries `missingClimbReports` with their rows only (another player's report on the same wall is absent), and the exact keys `gymSlug`, `wall`, `note`, `createdAt`.
5. **The queue sees it, without editing setter code** (Task 1, the done-when).
   - P reports `w1` with a note. The owner's `GET /api/admin/reports` has an item `{ targetType: 'missing_climb', targetId: 'w1', label: 'The Arch, SST', held: false }` with `reports[0].reason = 'missing_climb'` and the note. `AdminReportsSchema.parse` succeeds.
   - Resolve `keep` → the item leaves the list. Resolve `remove` → 400 `field: 'action'`, and the row and wall are untouched.
   - A non-owner player (a `setter_staff` row at `sst` but not on `OWNER_EMAILS`) gets 404 on `/api/admin/reports`. This is the departure: the test pins it so a later change is deliberate.
   - `git diff --stat` shows nothing under `apps/worker/src/setter/` or `apps/web/src/setter/`; `setter-reports.test.ts`, `setter-data-reports.test.ts` and the feedback tests pass unchanged.

Also checked:
- The new route's responses carry no player id, email or reporter name (grep the raw bodies for P's id and email).
- The same request with `GAME_OFF_GYMS='*'` and `''` gives equal results.
- `GET /api/reports/mine` lists `{ targetType: 'missing_climb', targetId: 'w1' }`.

---

### Task 1: Missing-climb route, report target, admin queue, export (worker + shared)

**Files:**
- Create:
  - `packages/shared/src/missingClimb.ts`
  - `packages/shared/src/missingClimb.test.ts`
  - `apps/worker/src/routes/missingClimb.ts`
  - `apps/worker/test/missing-climb-route.test.ts`
- Modify:
  - `packages/shared/src/index.ts`: `export * from './missingClimb';`
  - `packages/shared/src/gymPage.ts`: `export const BLANK_LOOKING` (the one word).
  - `packages/shared/src/api.ts`: `REPORT_TARGETS` gains `'missing_climb'` (last). `ANY_REPORT_REASONS` gains `'missing_climb'` (last). `ReportSchema` is **not** changed. Add `export type MissingClimbReason = 'missing_climb'` only if TypeScript needs it for `AdminReports.tsx`.
  - `apps/worker/src/index.ts`: `app.route('/api/missing-climbs', missingClimbRoutes)` right after `app.route('/api/reports', reportRoutes)`.
  - `apps/worker/src/routes/reports.ts`:
    - `ownerOf` map: `missing_climb: 'SELECT NULL AS owner, 1 AS named FROM walls WHERE id = ?'`.
    - `refreshNames`: add `'missing_climb'` to the early-return list.
    - `realLabel`: a `missing_climb` branch reading `SELECT g.slug, g.name AS gym, ${WALL_NAME_SQL} AS wall FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?`, returning `` `${isGymSlug(slug) ? pieceName(slug, wall) : wall}, ${gym}` `` or `''`. (`WALL_NAME_SQL` is imported from `../setter/admin`, an import only.)
    - Resolve: `if ((targetType === 'climb' || targetType === 'missing_climb') && action !== 'keep') return 400`, and the `stmts` guard `targetType !== 'climb' && targetType !== 'missing_climb'`.
    - The two `REPORTS_PER_DAY` counts gain `AND target_type != 'missing_climb'`.
  - `apps/worker/src/routes/export.ts`: one more read in the `Promise.all` and `missingClimbReports` in the output.
  - `apps/web/src/screens/AdminReports.tsx`: `TYPE.missing_climb = 'Missing climb'`, `REASON.missing_climb = 'Not in the app'`, and `(item.targetType === 'climb' || item.targetType === 'missing_climb') ? CLIMB_ACTIONS : ACTIONS`.
  - `apps/web/src/safety/api.ts`: `MyReportIds` excludes `'missing_climb'`.
- Test: the new route test; extend `reports.test.ts`, `purge.test.ts`, `export-route.test.ts`, `packages/shared/src/api.test.ts`.

**Interfaces:**
- `packages/shared/src/missingClimb.ts` (exact shapes; comments may be worded freely):
  ```ts
  // K23: a climber tells the gym team a climb on a wall isn't in the app. Lands in the reports table as 'missing_climb'.
  import { z } from 'zod';
  import { GymSlugSchema, REPORT_NOTE_MAX } from './api';
  import { BLANK_LOOKING } from './gymPage';

  export const MISSING_CLIMB_NOTE_MAX = REPORT_NOTE_MAX;
  /** Empty is fine (no note). Otherwise K14's rule: only \n and U+200D among control and format characters, and something visible. */
  const noteOk = (n: string) =>
    n === '' || (!/[\p{Cc}\p{Cf}]/u.test(n.replace(/[\n‍]/g, '')) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(n.replace(BLANK_LOOKING, '')));
  export const MissingClimbReportSchema = z.object({
    gym: GymSlugSchema,
    wallId: z.string().min(1).max(64),
    note: z.string().trim().max(MISSING_CLIMB_NOTE_MAX).refine(noteOk).optional(),
  });
  export type MissingClimbReport = z.infer<typeof MissingClimbReportSchema>;
  ```
  `GymSlugSchema` is `api.ts:15`. If importing `./api` from here makes a cycle, use a literal `200` with a test that it equals `REPORT_NOTE_MAX`.
- `routes/missingClimb.ts`:
  - The file starts with a comment saying what it is: K23, the only writer of `missing_climb` reports; the report lands on `/admin/reports` next to K3's climb reports; the setter app doesn't show it yet (owner follow-up).
  - `const NO_STORE = 'private, no-store'`, `const HOUR_MS = 3_600_000`, `const DAY_MS = 86_400_000`, `export const MISSING_CLIMB_PER_HOUR = 5`, `export const MISSING_CLIMB_PER_DAY = 20`.
  - `POST /`:
    1. `const u = await requirePlayer(c)`; `c.header('Cache-Control', NO_STORE)`.
    2. `MissingClimbReportSchema.safeParse(await c.req.json().catch(() => null))`, else 400 `{ error: 'invalid', field: String(issues[0]?.path[0] ?? 'body') }`.
    3. `await refuseIfSuspended(c, u.id)`.
    4. One read:
       ```sql
       SELECT g.id AS gym_id, w.id AS wall_id, w.gym_id AS wall_gym,
              (SELECT 1 FROM setter_walls sw WHERE sw.wall_id = w.id AND sw.retired_at IS NOT NULL) AS retired
       FROM gyms g LEFT JOIN walls w ON w.id = ?2
       WHERE g.slug = ?1
       ```
       No row → 404 `gym_not_found`. `wall_id` null, `wall_gym !== gym_id`, or `retired` → 404 `wall_not_found`.
    5. `const note = parsed.note || null`. When `note` is set and `!isClean(note, 'comment')` → 400 `{ error: 'note_not_allowed' }`.
    6. The upsert, one statement:
       ```sql
       INSERT INTO reports (id, reporter_id, target_type, target_id, reason, note, created_at)
       SELECT ?1, ?2, 'missing_climb', ?3, 'missing_climb', ?4, ?5
       WHERE (SELECT count(*) FROM reports WHERE reporter_id = ?2 AND target_type = 'missing_climb' AND created_at > ?6) < ?7
         AND (SELECT count(*) FROM reports WHERE reporter_id = ?2 AND target_type = 'missing_climb' AND created_at > ?8) < ?9
       ON CONFLICT (reporter_id, target_type, target_id) DO UPDATE SET note = excluded.note, created_at = excluded.created_at
       WHERE reports.created_at <= ?8
          OR reports.created_at <= COALESCE((SELECT reviewed_at FROM moderation_holds WHERE target_type = 'missing_climb' AND target_id = ?3), 0)
       ```
       bound `(uuid, u.id, wallId, note, now, now - HOUR_MS, MISSING_CLIMB_PER_HOUR, now - DAY_MS, MISSING_CLIMB_PER_DAY)`. `changes > 0` → 200 `{ ok: true }`.
       Check in the test that SQLite accepts `INSERT … SELECT … WHERE … ON CONFLICT … DO UPDATE` here (the `WHERE` on the `SELECT` is what keeps the parser from reading `ON` as a join). If it doesn't, split into the K3 shape (insert, then a guarded `UPDATE`), same conditions.
    7. `changes === 0`: read `SELECT created_at FROM reports WHERE reporter_id = ? AND target_type = 'missing_climb' AND target_id = ?` plus the hold's `reviewed_at`. A row newer than a day and newer than `reviewed_at` → 200 `{ ok: true }` (a same-day repeat). Anything else → 429 `{ error: 'rate_limited' }`.
  - No `moderation_holds` write anywhere in this file.
- `export.ts` read:
  ```sql
  SELECT g.slug AS gymSlug, w.name AS wall, w.gym_id AS gymId, r.note, r.created_at AS createdAt
  FROM reports r LEFT JOIN walls w ON w.id = r.target_id LEFT JOIN gyms g ON g.id = w.gym_id
  WHERE r.reporter_id = ? AND r.target_type = 'missing_climb' ORDER BY r.created_at, r.id
  ```
  passed through the file's `named()` helper, written out as `missingClimbReports`.

- [ ] **Step 1: Failing tests (RED).**
  - `missing-climb-route.test.ts`: copy `call` and `player(name)` from `reports.test.ts` (preview sign-in, then `POST /api/me/profile { displayName, birthYear: 1990 }`). Use `fixture()` and `addMemorial(f.db)`. Seed extra walls with SQL. Set `OWNER_EMAILS` on `f.env` as `reports.test.ts:62` does.
  - Write Review Focus 1 to 5 as written, and every "Also checked" item.
  - A plain flow: P reports `w1` with `Orange V4 left of the arete` → 200; the owner's admin list shows it labelled `The Arch, SST`; Seen clears it.
  - Statement count: wrap `f.env.DB.prepare` with a counter around a same-day repeat. Record the number; assert at most that number.
  - `reports.test.ts`: the generic door refuses `missing_climb`; the `REPORTS_PER_DAY` count ignores `missing_climb` rows; resolve `remove` on `missing_climb` is 400.
  - `purge.test.ts` and `export-route.test.ts`: Review Focus 4.
  - `missingClimb.test.ts` (shared): every note case in Review Focus 2; `MISSING_CLIMB_NOTE_MAX === REPORT_NOTE_MAX`; a missing `note` parses.
  - `api.test.ts`: `ReportSchema` refuses `targetType: 'missing_climb'`; `AdminReportsSchema` accepts an item with `targetType: 'missing_climb'` and `reason: 'missing_climb'`.
- [ ] **Step 2: Run, confirm RED for the right reasons** (no route, unknown target): `npx vitest run --root apps/worker --maxWorkers=2 test/missing-climb-route.test.ts test/reports.test.ts test/purge.test.ts test/export-route.test.ts` and `npx vitest run --root packages/shared`.
- [ ] **Step 3: Implement** the shared file, the route, the mount, and the `reports.ts`, `export.ts`, `AdminReports.tsx` and `safety/api.ts` lines.
- [ ] **Step 4: Worker suite, shared suite and `npm run typecheck`: green.** These pass unchanged: `void-audit.test.ts`, `setter-reports.test.ts`, `setter-data-reports.test.ts`, the K3 climb report tests, `gym-page-route.test.ts`. `git diff --stat` shows nothing under `apps/worker/src/setter/` or `apps/web/src/setter/`, and no new file under `apps/worker/migrations/`.
- [ ] **Step 5: Commit** `feat(missing-climb): report a missing climb route, admin queue item (K23)`. Put the statement count in the body.

---

### Task 2: The link and sheet on the wall sheet and the climb page (web)

**Files:**
- Create:
  - `apps/web/src/missing/api.ts`
  - `apps/web/src/missing/copy.ts`
  - `apps/web/src/missing/MissingClimbSheet.tsx`
  - `apps/web/src/missing/MissingClimbLink.tsx`
  - tests: `apps/web/src/missing/MissingClimbSheet.test.tsx`, `MissingClimbLink.test.tsx`, `copy.test.ts`
- Modify:
  - `apps/web/src/map/WallSheet.tsx`: import `MissingClimbLink`, and one line right after the `{recap && (…)}` block inside the list `<div>`: `<MissingClimbLink gym={slug} wallId={wall.id} wallName={wall.name} />`.
  - `apps/web/src/climb/ClimbScreen.tsx`: import it, and one line in `Body` right after the `ReportGate` line: `{p && <MissingClimbLink gym={p.gymSlug} wallId={p.wallId} wallName={p.wallName} />}`.

**Interfaces:**
- `missing/api.ts`: `postMissingClimb(body: MissingClimbReport): Promise<void>`. `fetch('/api/missing-climbs', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body })`. A non-OK throws `ApiError(status, json.error ?? 'failed', json.field)` (from `../session`), as `safety/api.ts` `send` does. A network failure throws as `fetch` does.
- `missing/copy.ts` (exact strings):
  - `LINK = 'Report a missing climb'`, `TITLE = 'Report a missing climb'`.
  - `intro(wallName)` → `` `Tell the gym team a climb on ${theIfNamed(wallName)} isn't in the app.` `` (`theIfNamed` from `@vekt/shared`, `wallNames.ts:67`).
  - `NOTE_LABEL = 'Note (optional)'`, `NOTE_PLACEHOLDER = 'Colour, grade, where on the wall'`.
  - `THANKS = 'Thanks. Sent to the gym team.'` (equal to `thanksLine('climb')`; the test asserts it).
  - `sendError(e: unknown): string`:
    - `note_not_allowed` → `That note has words that aren't allowed. Change them and try again.`
    - `invalid` with `field === 'note'` → `Notes can be up to 200 characters, with no hidden characters.`
    - `rate_limited` → `You've sent a lot of these. Try again later.`
    - 403 `suspended` → `Your account can't send reports right now.`
    - `wall_not_found` or `gym_not_found` → `This wall isn't in the app anymore.`
    - anything else, offline included → `Couldn't send. Check your connection and try again.`
- `MissingClimbLink({ gym, wallId, wallName })`:
  - Renders nothing unless `useMe().data?.profileComplete === true`.
  - A text button (`data-missing-climb`, `min-h-11`, the `link` look the climb page's Report this climb uses: muted, underlined) reading `LINK`.
  - Opens `<Sheet title={TITLE} onClose={close}>` with `<MissingClimbSheet … onDone={close} />`.
- `MissingClimbSheet({ gym, wallId, wallName, onDone })`:
  - `intro(wallName)`; a `<textarea>` labelled `NOTE_LABEL`, placeholder `NOTE_PLACEHOLDER`, `maxLength={200}`, 3 rows; a live counter `{n}/200` (`aria-live="polite"`); a `Send` button (`pill` class), disabled while sending. An empty note is allowed.
  - Sends `{ gym, wallId, ...(note.trim() ? { note: note.trim() } : {}) }`.
  - Success: `<p role="status">{THANKS}</p>` and a `Done` button (`SHEET_ACTION`) that calls `onDone`.
  - Failure: `sendError(e)` in a `role="alert"` line; the note stays in the field.
  - No XP, level, division, territory, ink, crown, scout or bounty.

- [ ] **Step 1: Failing tests (RED).**
  - `MissingClimbLink.test.tsx` (`renderToStaticMarkup`, `vi.mock('../session')`): signed out and profile-incomplete render nothing; a complete profile renders `Report a missing climb`.
  - `MissingClimbSheet.test.tsx`: the intro reads `` `Tell the gym team a climb on ${theIfNamed(name)} isn't in the app.` `` for a wall name in `wallNames.ts`'s article list and for one outside it; label, placeholder, counter; each `sendError` string through a mocked failing `postMissingClimb`; the note is kept on failure; success shows `Thanks. Sent to the gym team.`; the request body has no `note` key when the field is blank.
  - `copy.test.ts`: every string above; `THANKS === thanksLine('climb')`.
  - `WallSheet.gameOff.test.tsx`: `data-missing-climb` is present for a signed-in complete profile, absent signed out. The existing cases pass unchanged.
  - `ClimbScreen.test.tsx`: `data-missing-climb` comes after `data-climb-report` on a live climb, and shows on a retired climb's page too; absent signed out.
- [ ] **Step 2: Run, confirm RED** (`npx vitest run --root apps/web src/missing src/map/WallSheet.gameOff.test.tsx src/climb/ClimbScreen.test.tsx`).
- [ ] **Step 3: Implement.** Then the web suite and `npm run typecheck`: green. `git diff --stat` shows nothing under `apps/web/src/setter/` or `apps/web/src/design/`, and only the import and one line in `WallSheet.tsx` and `ClimbScreen.tsx`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md verification rule).
  - `preview_start` the local app with the local worker and local D1, signed in as a local test player (values from the project's seed or fixtures).
  - Open a wall: scroll to the end, `Report a missing climb`, type a note, Send, see the thanks line. Open a climb: the link under Report this climb does the same.
  - Kill the network (devtools offline) and Send: the connection line shows and the note stays.
  - 390 px and desktop; console clean. Screenshot the sheet's thanks state at 390 px.
- [ ] **Step 5: Commit** `feat(missing-climb): report a missing climb from the wall sheet and climb page (K23)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/missing-climb.spec.ts`
- Modify: `docs/STATUS.md`

**Interfaces:** consumes Tasks 1-2.

- [ ] **Step 1: e2e** (`missing-climb.spec.ts`, mocked API in the style of `lists.spec.ts`):
  - Signed-in fixture: open a wall on the map, scroll the sheet to the end, tap `Report a missing climb`. The sheet's title is `Report a missing climb`. Type `Orange V4 left of the arete`, `Send`: the request is `POST /api/missing-climbs` with `{ gym: 'sst', wallId, note }`, and the thanks line shows.
  - From `/climb/<id>`: the same link sends the climb's wall id.
  - A mocked 400 `note_not_allowed` shows its line and keeps the note. A mocked network failure (`route.abort()`) shows the connection line and keeps the note.
  - Signed out: no `Report a missing climb` on the wall sheet or the climb page.
  - The admin page with a mocked `/api/admin/reports` holding a `missing_climb` item shows `Missing climb`, `The Arch, SST`, `Not in the app`, the note, and only a `Seen` button.
  - No console errors.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/missing-climb.spec.ts --project=mobile`, then `--project=desktop`: green.
  - Then the sweep: worker, shared and web suites, and `npm run typecheck`.
  - Then the e2e specs that open the wall sheet, the climb page or the admin page: `map.spec.ts`, `log.spec.ts`, `climber.spec.ts`, `person-menu.spec.ts`, `lists.spec.ts`, `shell.spec.ts` (and whichever spec covers `/climb/$id`: `grep -l "/climb/" apps/web/e2e/*.spec.ts`).
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md), the done-when.**
  - `preview_start` the local app with the local worker and local D1. No migration to apply.
  - As local test player P at 390 px: send one report from a wall sheet and one from a climb page on another wall.
  - As a local test account on the local owner list (use the local setting already in place; if none, say "not verified on /admin/reports" and why, and do not edit `.dev.vars`): open `/admin/reports`. Two **Missing climb** items show, each with `{wall}, SST`, `Not in the app` and P's note. Tap `Seen` on one: it goes.
  - As P, send again on the same wall right away: the thanks line shows, and the owner's list doesn't gain a second item.
  - Repeat P's flow in the Android emulator if it is available (K9-K11 did), then stop the emulator. Console clean.
  - Screenshots: the wall sheet's link at 390 px; the sheet's thanks state at 390 px; the climb page's link at desktop; `/admin/reports` with the two items.
- [ ] **Step 4: STATUS row** under the last K row, same format.
  - Description: "K23 report a missing climb: `Report a missing climb` at the end of the wall sheet and under Report this climb on the climb page; optional note up to 200 characters (word filter, no hidden characters); 5 an hour and 20 a day per player, one per wall per day; lands on `/admin/reports` as Missing climb (wall, gym, note; Seen only), next to K3's climb reports. Owner follow-up: the setter app's Feedback tab doesn't show these yet (it needs setter-code edits) (`docs/superpowers/plans/2026-12-10-k23-report-missing-climb.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop. Not pushed. No migration."
- [ ] **Step 5: Commit** `test(missing-climb): report a missing climb end to end, status (K23)`.

## Out of scope

- A "Missing climbs" list in the setter app (Feedback tab or Plan). Owner follow-up: it needs edits under `apps/worker/src/setter/` and `apps/web/src/setter/`.
- Setter staff who aren't app owners reading the queue.
- Colour, grade or position pickers; a photo.
- Telling the reporter when the climb is added; any push or inbox item.
- Logging against a placeholder climb (Kaya's generic-grade workaround).
- An offline queue for reports.
- Exporting the other report types (an existing gap).
- Any push, deploy or remote D1 change (the owner's yes).
