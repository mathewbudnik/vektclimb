# K6 Edit and delete your ascents: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A climber can delete a send, and change its day or note, from the session page (and delete it from the climb page). A deleted send disappears from sessions, weeks, the pyramid, the map ticks, the feed, crew and inbox activity, the export, the grade badge and DNA.

**Architecture:** `ascents` stays append-only (the `ascents_no_delete` trigger from `0002_ledger_guards.sql` / `0016_account_purge.sql` is not touched). A new table `ascent_voids (ascent_id PK, user_id, client_id, voided_at)` marks a send as deleted; `DELETE /api/me/ascents/:id` inserts a void row and clears the row's `note` and `geo_json` (UPDATE is allowed). Every reader is sorted into two groups: **history readers** (what a climber sees about their own climbing) add `NOT EXISTS (SELECT 1 FROM ascent_voids ...)` through one shared SQL constant; **game and ledger readers** (territory rebuild, tier, XP, bounties, FA rights, scout rights, the hourly cap, the client_id dedupe) keep reading every row, so nothing already taken is rewound and a replayed log can never resurrect a send. `PATCH /api/me/ascents/:id` changes `day` (only on a send that took no territory) and `note`. Both routes are online-only.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack, Vitest (web tests use `renderToStaticMarkup` and `vi.mock`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md` §3.8 and §11 K6. Builds on K5 (`docs/superpowers/plans/2026-12-10-k5-log-date-note.md`): the `day` field on a send, readers on `effective_at`, `ascents.note` and `PUT /api/me/sends/:clientId/note` (`routes/tags.ts:53`).

## Global Constraints

- Done when: deleting a send removes it from the session page and the pyramid (spec K6).
- Core screens are game-free. The delete confirm and the Edit panel have no XP, territory, tier or holder wording. The only game-aware line is one quiet sentence on the confirm, shown only when `useGameOn()` is true and the send was scored, the same pattern as `privateNote(gameOn)` on the session page. Owner can veto that line; without it the code is a one-line removal.
- **Game on, a deleted send:** territory already taken is not rewound, XP is not clawed back, the climber's tier (placement) is not recomputed down, bounties and FA rights already earned stay. The send no longer appears in any history, and no longer counts toward the pyramid or the grade badge. Logging the same climb again is a repeat for the game (no second XP, no second take) but reads as the climb's one unique send everywhere in history.
- `ascents` is never DELETEd by the app. The append-only trigger stays as it is. `ascent_voids` gets the same guard (no UPDATE, and DELETE only for a player whose `deleted_at` is set) so the purge works.
- A voided send keeps its `client_id` row, so the existing unique index `ascents_client_id_unique` (`0000_init.sql:27`) and the dedupe in `routes/log.ts:222-239` make a replay of the queued log a no-op. The replay answers with the stored result, as any replay does.
- Auth on both routes: `requirePlayer`, `refuseIfSuspended`, owner only. Another player's id, an unknown id and a voided id all answer 404 `no_send` (never says which). `Cache-Control: no-store`.
- Guards: at most 30 deletes per player per rolling hour (counted on `ascent_voids.voided_at`), 429 `rate_limited`. Edit day uses the K5 limits (not in the future, not before the climb's set start day, not more than 84 days back, the instant must fall on the named day), note at most 500 characters.
- The hourly send cap (`log.ts:275`) keeps counting voided rows, so delete-and-relog cannot be used to dodge it.
- Migrations: next is `0059`, additive (`CREATE TABLE`, `CREATE INDEX`, triggers), no data rewrite.
- Account purge still works: `ascent_voids` is deleted before `ascents` in `purge.ts` `OWN_TABLES` and is covered by the purge test.
- Don't touch `apps/web/src/setter/`, shared tokens, the tab bar or shared components (`apps/web/src/design/`). The menu is a new file in `apps/web/src/sessions/`; `PostMenu` is not edited.
- Phone-first: every control at least 44×44 px, nothing overflows at 390 px.
- Plain wording ("Delete this send?", "Edit send"); no "AI one-liners", no "due", "overdue" or "days left".
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --` unless the change was meant.

## What edit covers, and what it leaves out

In: the **day** (back-date or move, only on a send that took no territory, otherwise delete and log it again for the right day), and the **note** (any live send, empty clears).

Left out, on purpose:
- **Try count.** Tries live in two places (`ascents.tries_before`, frozen on the first send, and `climb_tries` per day) and drive `is_flash` and "sent on try N". Changing them means reconciling both plus the flash flag. Not in K6; delete and log again if the count was wrong.
- **Day on a send that took territory.** `effective_at` feeds the territory rebuild (`gym-room.ts:195-205`), the fresh-set bar (`sets/fresh.ts:61`) and holds. Moving it would change what was already taken. The API answers 409 `day_locked`; the Edit panel hides the day field for those sends and says nothing about why beyond "The day can't be changed on this send."
- **Climb, wall, grade, flash, set.** A wrong climb is delete and log again.
- **Undo delete / restore.** Void rows are append-only; no restore route.
- **Offline edit and delete.** Online only: the session page only lists sends the server has, a delete needs an answer (a 429 or a 404 must show), and queueing a delete behind an unsent log creates ordering cases. The error line is "Couldn't save. Check your connection and try again." and the row stays as it was. A send still waiting in the device queue is not on this page.
- **Editing other people's sends, bulk delete, the Profile → Ascents List path** (there is no flat list yet, §3.10). The session page and the climb page are the two entry points.

## Reader audit (the design decision per `FROM ascents` / `JOIN ascents`)

Found with `grep -rnE "(FROM|JOIN|INTO|UPDATE)\s+ascents" apps/worker/src`. **Void** means the reader adds `${NOT_VOID}` (alias `a`) from the new `apps/worker/src/voids.ts`. **Keep** means it reads every row on purpose.

| File:line | What it does | Decision |
|---|---|---|
| `routes/sessions.ts:46` | the climber's sessions list and 12-week chart | **Void** |
| `feed/sessions.ts:18` `SEND_FROM` | feed session cards, milestones' `sendRows`, and (imported) the session page at `routes/sessionDetail.ts:58` | **Void**, put `AND NOT EXISTS ...` on the `JOIN players p` clause so all three callers get it |
| `routes/sessionDetail.ts:159` | owner's note lookup by id | Keep (ids come from the already-filtered list) |
| `routes/sessionPrivacy.ts:34` | does this day have a send (404 if not) | **Void** (a day with only deleted sends is not a session) |
| `routes/progress.ts:24` | the pyramid, bests | **Void**, and read `repeat` through `REPEAT_LIVE` (see below) |
| `routes/weeks.ts:18` | weekly chart, goal, streak | **Void** |
| `routes/projects.ts:29` | refuse to bookmark a sent climb | **Void** (a deleted send makes the climb bookmarkable again) |
| `routes/projects.ts:84` | `unsent` filter | **Void** |
| `routes/projects.ts:121` | sent date and flash of a project | **Void** (inside the `a2` subquery) |
| `routes/sent.ts:18` | the ticks on the map and wall sheet | **Void** |
| `routes/climb.ts:86`, `:114`, `:157` | climb page sender count, `youSent`, recent senders | **Void**, and `REAL_SEND` (`:36`) becomes `(a.is_repeat = 0 OR ${NOT_REPEAT_LIVE})` form via `REPEAT_LIVE` |
| `routes/tags.ts:39` | tagging a climb needs a send | **Void** |
| `routes/export.ts:28` | CSV/JSON export of ascents | **Void** (spec: voided sends drop out of export; the void table itself is not exported) |
| `routes/crew.ts:250` | crew feed items | **Void** |
| `inbox/items.ts:103` | crewmates' sends in the inbox | **Void** |
| `inbox/items.ts:82` | gyms this player has sent at | Keep (only picks which gyms' new sets to list) |
| `feed/milestones.ts:44` | "best grade before the window" for grade milestones | **Void** |
| `feed/milestones.ts:99` | XP ledger row joined to its send for `sentAt` | Keep (XP is not clawed back; the join only reads a date) |
| `feed/milestones.ts:172` | who has anything in the window | Keep (a superset; the card builders read `sendRows`, which is Void) |
| `feed/suggest.ts:25`, `:27`, `:39` | "who to follow" ranking | **Void**, in the `SCORED` constant |
| `grade.ts:13` | grade badge: hardest and 4th-hardest ("a record of climbing") | **Void** |
| `dna.ts:54` | style profile from sends | **Void** |
| `dna.ts:72` | which gyms to compute the cap for | Keep |
| `setter/reports.ts:150`, `:281` | setter reports: distinct senders per climb, activity by time | **Void** |
| `setter/feedback.ts:46` | reactions on sends, by climb | **Void** (join condition) |
| `setter/climbs.ts:63` | "this climb has logged sends" edit guard | Keep (a climb someone sent is still not free to rewrite) |
| `placement.ts:26` | tier window, called from `log.ts:271` and `gym-room.ts:838` | **Keep** (tier is not recomputed down) |
| `characters.ts:119`, `:127` | active climbers per tier, who defends a wall | **Keep** (territory) |
| `gym-room.ts:200`, `:838`, `:873` | territory rebuild, hold release, bounty claims | **Keep** (this is "not rewound": a rebuild must give the same map before and after a delete) |
| `bounties.ts:62`, `:70` | bounty sends per climb and wall | **Keep** |
| `sets/lifecycle.ts:46`, `sets/fresh.ts:61` | set close-out ledger and the fresh-set bar | **Keep** |
| `routes/fa.ts:31`, `routes/me.ts:260` | first counting send is the FA holder | **Keep** |
| `routes/scout.ts:40`, `routes/gym.ts:153`, `:158` | may this climber scout a climb they sent | **Keep** (the scout row already exists and points at the ascent) |
| `routes/me.ts:233` | unlock counts (styles by climb) | **Keep** (unlocks are game items) |
| `routes/reactions.ts:12` | owner of an ascent a reaction targets | Keep |
| `routes/log.ts:130` (`SEND_XP_SQL`), `:225` (dedupe), `:262` (prior sends), `:275` (hourly cap) | the log itself | **Keep** all four: XP once per climb, replay is a no-op, a re-log is a repeat, the cap counts every write |
| `purge.ts:75`, `:101`, `:117` | account purge | Keep; add `ascent_voids` to `OWN_TABLES` (before `ascents`) |
| `db/snapshot.ts:223` | seed guard counts ascents | Keep |

**Delete then log the same climb again.** `log.ts:262` still sees the voided unique send, so the new row is stored `is_repeat = 1`: no XP, no second take. For history that would hide it from the pyramid (`progress.ts:95` skips repeats) and from `youSent`. So history readers read `repeat` through `REPEAT_LIVE`: a stored repeat counts as a unique send when no live (un-voided) unique send of that climb exists for that player. `voids.ts` exports it as SQL (`REPEAT_LIVE`) used in `progress.ts`, `climb.ts` `REAL_SEND`, and `sessions.ts`.

## Review Focus

- A deleted send: gone from `GET /api/me/sessions`, the session page, the pyramid, weeks, sent ticks, the climb page, crew feed, inbox, feed cards and milestones, the export, the grade badge and DNA; **still there** for `placement`, the GymRoom rebuild, bounties, FA and scout rights. A gym rebuild after the delete gives the identical map.
- Replay of the queued log of a deleted send (same `client_id`): no new row, still voided, no second XP, no territory change, no 4xx for the client.
- Delete someone else's id, an unknown id, a voided id, signed out, incomplete profile, suspended: 404 / 401 / 403 / suspended answer, nothing written. A 31st delete in an hour: 429.
- Delete twice: second call is a 200 no-op (no second void row).
- Edit day on a send that took territory: 409 `day_locked`, nothing changed. On a back-dated or game-off send: moves into the right session; old session page 404s when it was the last send.
- Edit day to the future, before the set started, past 84 days, a 30 Feb: 400 `bad_day`.
- A queued note (`noteQueue`) for a send that has been deleted: the PUT answers 200 and writes nothing, so the queue clears it.
- Account purge removes `ascent_voids` rows, then `ascents`; the trigger lets it.
- Re-logging a deleted climb shows it in the pyramid and `youSent`, with no second XP.
- Offline, or a failed call: the row stays, one plain error line, no half state.

---

### Task 1: The void table and the two routes (migration, shared, worker)

**Files:**
- Create: `apps/worker/migrations/0059_ascent_voids.sql`, `apps/worker/src/voids.ts`
- Modify: `apps/worker/src/db/schema.ts` (mirror, next to `ascents` ~:240-262), `apps/worker/src/purge.ts` (`OWN_TABLES` :14-17), `apps/worker/src/visits.ts` (export `backdatedAt`), `apps/worker/src/routes/log.ts` (use `backdatedAt` in `timeOf` :301-310, behaviour unchanged), `apps/worker/src/routes/tags.ts` (PUT note ignores a voided row :53-66), `apps/worker/src/index.ts` (mount, next to `app.route('/api/me', tagsRoutes)` :122), `packages/shared/src/tags.ts` or `api.ts` (`EditAscentSchema`)
- Create: `apps/worker/src/routes/ascents.ts` (the two routes)
- Test: new `apps/worker/test/ascent-void.test.ts`, `packages/shared/src/api.test.ts`, `apps/worker/test/purge.test.ts`

**Interfaces:**
- Migration `0059_ascent_voids.sql`:
  `CREATE TABLE ascent_voids (ascent_id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, client_id TEXT NOT NULL, voided_at INTEGER NOT NULL);` (no foreign key, so the purge order is the only constraint), `CREATE INDEX ascent_voids_user_idx ON ascent_voids (user_id, voided_at);`, a `BEFORE UPDATE` trigger raising `'ascent_voids is append-only'`, and a `BEFORE DELETE` trigger with `WHEN NOT EXISTS (SELECT 1 FROM players WHERE id = OLD.user_id AND deleted_at IS NOT NULL)` (the exact shape of `0016_account_purge.sql:11-13`).
- `voids.ts` exports: `NOT_VOID = 'NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = a.id)'`; `REPEAT_LIVE` (SQL for "`a.is_repeat = 1` and no live unique send of that climb by that player": `EXISTS`-free of voids via `NOT EXISTS (SELECT 1 FROM ascents u WHERE u.user_id = a.user_id AND u.climb_id = a.climb_id AND u.is_repeat = 0 AND NOT EXISTS (SELECT 1 FROM ascent_voids w WHERE w.ascent_id = u.id))`); `DELETES_PER_HOUR = 30`.
- `visits.ts`: `backdatedAt(day: string, tz: string, climb: { set_started_at: number; ended_at: number | null; removed_at: number | null }, today: string): number | null`, the body of K5's `timeOf` for a non-today day (limits, `gymNoonMs`, clamp, "instant is on the named day" check).
- `EditAscentSchema = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), note: z.string().trim().max(NOTE_MAX).optional() }).refine((b) => b.day !== undefined || b.note !== undefined)`.
- `DELETE /api/me/ascents/:id` → `{ ok: true }`. `PATCH /api/me/ascents/:id` → `{ ok: true, sessionId: string }` (the session the send is in after the edit, `sessionId(userId, gym, day)`).
- Errors: 404 `no_send`, 400 `invalid` (with `field`), 400 `bad_day`, 409 `day_locked`, 429 `rate_limited`.

- [ ] **Step 1: Write failing tests** in `ascent-void.test.ts` (copy the fixture, `call` and `player` helpers from `ascent-note.test.ts`): (a) DELETE own send: 200, one `ascent_voids` row with the right `client_id`, the `ascents` row still there, `note` and `geo_json` now NULL, `xp_ledger` and `player_tiers` unchanged; (b) second DELETE: 200 and still one void row; (c) another player's id, unknown id: 404 `no_send`, nothing written; signed out 401; profile incomplete 403; suspended refused (copy how `ascent-note.test.ts` does it); (d) 31st delete inside an hour: 429, the 31st not voided; an hour later it works; (e) `delete from ascents` still aborts with `append-only` for a live player and works after `deleted_at` is set; `update ascent_voids ...` aborts; (f) replay: POST `/api/log` with the voided send's `clientId` returns it in `accepted` with its stored result, row counts of `ascents` and `xp_ledger` unchanged, still exactly one void row; (g) log the same climb again under a new `client_id` after deleting its counted unique send: stored `is_repeat = 1`, `counts_for_territory` unchanged rule, no second `xp_ledger` row; (h) PATCH `{note}` on own live send: stored; on a voided send: 404; PATCH `{day}` on a back-dated (`counts_for_territory = 0`) send: `effective_at` equals `gymNoonMs(day, tz)`, response `sessionId` ends in that day; `{day}` equal to today: `effective_at` ≤ now, on today; PATCH `{day}` on a counting send: 409 `day_locked`, row unchanged; future day, 90 days back, before the set's start day, `2026-02-30`: 400 `bad_day`; empty body: 400 `invalid`; (i) the PUT note route (`tags.ts:53`) on a voided `clientId` answers 200 and leaves `note` NULL; (j) `purgeDeleted` removes the player's `ascent_voids` and `ascents` (extend `purge.test.ts`); (k) `EditAscentSchema` accepts/rejects cases in `api.test.ts`.
- [ ] **Step 2: Run to confirm RED** (`npx vitest run --root apps/worker --maxWorkers=2 test/ascent-void.test.ts`).
- [ ] **Step 3: Implement.** Migration and `schema.ts` mirror; `voids.ts`; `backdatedAt` extracted from `log.ts` (run `log.test.ts` and `log-day.test.ts` after, they must stay green); `routes/ascents.ts`: both routes start `requirePlayer` then `refuseIfSuspended`, load `SELECT a.id, a.client_id, a.counts_for_territory, a.hold_until, a.effective_at, a.gym_id, a.climb_id, v.ascent_id AS voided FROM ascents a LEFT JOIN ascent_voids v ON v.ascent_id = a.id WHERE a.id = ? AND a.user_id = ?`; DELETE counts `ascent_voids` rows for the player in the last hour first, then one `db.batch([INSERT OR IGNORE INTO ascent_voids ..., UPDATE ascents SET note = NULL, geo_json = NULL WHERE id = ? AND user_id = ?])`; it does not call GymRoom, `xp_ledger`, `player_tiers` or any rebuild. PATCH: a voided row is 404; `day` refused when `counts_for_territory = 1 OR hold_until IS NOT NULL` (409 `day_locked`), else `effective_at = day === today ? min(now, lastMs) : backdatedAt(...)` (null: 400 `bad_day`), single `UPDATE ascents SET effective_at = ?, note = ? ... WHERE id = ? AND user_id = ?`; `note` empty string clears (`|| null`). `tags.ts` PUT note: `UPDATE ... WHERE client_id = ? AND user_id = ? AND NOT EXISTS (void)`; when `changes = 0`, look the row up: if it exists and is voided answer `{ ok: true }`, else 404 `no_send`. `purge.ts`: add `'ascent_voids'` as the first entry of `OWN_TABLES`, and a comment saying why it must precede `ascents`. Mount `ascentRoutes` in `index.ts`.
- [ ] **Step 4: Run** worker and shared suites and the typecheck: all green.
- [ ] **Step 5: Commit** `feat(ascents): delete a send as a void row and edit its day or note (K6)`.

---

### Task 2: Every history reader leaves voided sends out

**Files:**
- Modify (add `${NOT_VOID}` or `REPEAT_LIVE`; file:line are the ones in the audit table): `apps/worker/src/routes/sessions.ts` (:46), `feed/sessions.ts` (:18 `SEND_FROM`), `routes/sessionPrivacy.ts` (:34), `routes/progress.ts` (:24, `repeat` through `REPEAT_LIVE`), `routes/weeks.ts` (:18), `routes/projects.ts` (:29, :84, :121), `routes/sent.ts` (:18), `routes/climb.ts` (:36, :86, :114, :157), `routes/tags.ts` (:39), `routes/export.ts` (:28), `routes/crew.ts` (:250), `inbox/items.ts` (:103), `feed/milestones.ts` (:44), `feed/suggest.ts` (:25, :27, :39 via `SCORED`), `grade.ts` (:13), `dna.ts` (:54), `setter/reports.ts` (:150, :281), `setter/feedback.ts` (:46), `routes/sessionDetail.ts` (owner note query :159 also returns `counts_for_territory` and `hold_until`)
- Modify: `packages/shared/src/feed.ts` (`SessionDetailSchema.climbs[]` gains owner-only `canMoveDay: z.boolean().optional()`, next to `note` :257-258)
- Create: `apps/worker/test/void-readers.test.ts`, `apps/worker/test/void-audit.test.ts`
- Test: also extend `session-detail-route.test.ts`, `progress-route.test.ts`, `sent-route.test.ts`, `export-route.test.ts`

**Interfaces:**
- Consumes: `NOT_VOID`, `REPEAT_LIVE` from Task 1.
- Produces: owner-only `climbs[].canMoveDay = counts_for_territory === 0 && hold_until === null`, the same predicate the PATCH route uses (export a `dayEditable(row)` from `voids.ts` and use it in both).
- `void-audit.test.ts` reads every `.ts` file under `apps/worker/src` (not tests), and for each one containing `FROM ascents`, `JOIN ascents` or `UPDATE ascents` it requires either `NOT_VOID` / `ascent_voids` in the file or the file in an explicit `GAME_READERS` list (the **Keep** rows above). A new reader of `ascents` fails the test until someone decides.

- [ ] **Step 1: Write failing tests** in `void-readers.test.ts`: seed one player with two sends of different climbs, void one (insert into `ascent_voids` directly), then assert for the voided one: `GET /api/me/sessions` lists one climb; `GET /api/sessions/:userId/:gym/:day` shows one climb and `sends = 1`; a day whose only send is voided: session detail 404 and `PUT /api/sessions/.../private` 404; `GET /api/me/progress` pyramid and bests omit it; weeks count and day strip omit it; `GET /api/me/sent` omits the climb; `POST /api/me/projects/:climbId` on the voided climb succeeds (no 409 `sent`); climb page `youSent` false and `recentSenders` empty; `PUT /api/climbs/:id/tag` on it answers 403 `no_send`; export JSON `ascents` omits it; another climber's feed, crew feed and inbox omit it; `gradeBadges` ignores it (hardest falls to the live send); `dnaClimbs` omits it. **Game side, same fixture:** `placementSends` still returns it, a GymRoom `rebuild` produces the same layers as before the void, `GET /api/gym` bounty counts unchanged, `me` unlock rows unchanged. **Re-log:** after voiding a counted unique send, log the same climb again: the pyramid and `youSent` include it (via `REPEAT_LIVE`), `xp_ledger` has one send row for that climb. Add the audit test described above.
- [ ] **Step 2: Run to confirm RED.**
- [ ] **Step 3: Implement** the edits row by row from the audit table; for `feed/sessions.ts:18` write `JOIN players p ON p.id = a.user_id AND ${NOT_VOID}`; for `climb.ts:36` build `REAL_SEND` as `(a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}` (keep the single `?` placeholder order); `progress.ts` selects `CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat`. Keep each `Keep` row untouched.
- [ ] **Step 4: Run** the full worker suite (nothing existing has a void row, so old assertions hold), shared suite, typecheck.
- [ ] **Step 5: Commit** `fix(ascents): a deleted send leaves every history, count and export (K6)`.

---

### Task 3: The ⋯ menu on the session page, and Remove on the climb page (web)

**Files:**
- Create: `apps/web/src/sessions/AscentMenu.tsx` (the ⋯, the confirm, the Edit panel), `apps/web/src/sessions/ascentApi.ts` (`deleteAscent`, `editAscent`, `refreshAfterAscentChange`)
- Modify: `apps/web/src/sessions/SessionPage.tsx` (`ClimbRow` :67-92 gets `own` and the menu; `Body` :132-143 passes `detail.own` and an `onChanged` that refetches and, when the last climb is gone, goes back), `apps/web/src/sessions/sessionCopy.ts` (confirm copy, `deleteNote(gameOn, scored)`)
- Modify (optional last step): `packages/shared/src/api.ts` (`ClimbPage` gains `yourAscentId: string | null`), `apps/worker/src/routes/climb.ts` (:109-118, the viewer's latest live send id), `apps/web/src/climb/ClimbScreen.tsx` (`Actions` :74-160, a text button "Remove my send" shown when `youSent`)
- Test: new `sessions/AscentMenu.test.tsx`, `sessions/ascentApi.test.ts`, `sessions/sessionCopy.test.ts`, extend `sessions/SessionPage.test.tsx`

**Interfaces:**
- `ascentApi.ts`: `deleteAscent(id: string): Promise<void>` and `editAscent(id: string, body: { day?: string; note?: string }): Promise<{ sessionId: string }>`. Both use `fetch` with `credentials: 'same-origin'` and throw `ApiError(status, error)` (as `fetchSessionDetail` does); `refreshAfterAscentChange(qc: QueryClient)` invalidates `['session']` (all), `SESSIONS_KEY`, `WEEKS_KEY`, `PROGRESS_KEY`, `SENT_KEY`, `PROJECTS_KEY`, `[MY_CLIMBS_KEY]`, `['climb-page']` and `['feed']`, so nothing shows the old send.
- `AscentMenu({ c, sessionDay, gym, gameOn, onChanged })`: a 44×44 ⋯ button (`aria-label="More for this send"`, `aria-haspopup="menu"`), opens a list with **Edit** and **Delete**, rows at least 44 px, closes on Escape (focus back on the ⋯) and outside press (same behaviour as `PostMenu` in `feed/cards/SessionCard.tsx:67-92`, not shared code). Delete opens an inline confirm in the row, not a browser `confirm()`: "Delete this send?" plus "It comes off your sessions and pyramid. This can't be undone." and, only when `gameOn && c.scored`, `deleteNote`: "Points and walls it took stay as they are." Buttons "Delete" (danger) and "Keep" (both 44 px). Edit opens a panel: a day field (the K5 `LogWhenPicker` from `apps/web/src/log/LogWhenPicker.tsx`, imported not edited, `max` gym-local today, `min` the later of the set start day and 84 days back; hidden when `c.canMoveDay` is false, replaced by the line "The day can't be changed on this send.") and the note form (`NoteForm` from `apps/web/src/log/NoteStep.tsx`, 500 limit and counter), one Save that sends only what changed. A failed call shows "Couldn't save. Check your connection and try again." and keeps the row; a 429 shows "Too many deletes in the last hour. Try again later."
- Only the owner sees the menu (`detail.own`); other climbers' session pages are unchanged.
- After a delete or a day move: `refreshAfterAscentChange`; when the session has no climbs left (or the day moved the last one), go to `sessionPath` of the returned `sessionId` for an edit, or back (`router.history.back()`, else `/you`) for a delete of the last one, since the old page now answers "isn't available".

- [ ] **Step 1: Write failing tests**: `ascentApi.test.ts` (right URL, method and body; 404/409/429 become `ApiError`; `refreshAfterAscentChange` invalidates each key above); `AscentMenu.test.tsx` with `renderToStaticMarkup`: closed state shows one ⋯ with the label; open markup lists Edit and Delete at `min-h-[44px]`; confirm markup has the two buttons and not the game line when `gameOn` is false; has it only when `gameOn && scored`; edit markup hides the day field and shows the fixed line when `canMoveDay` is false; `sessionCopy.test.ts` for `deleteNote`; `SessionPage.test.tsx`: owner rows carry the menu, a viewer's rows don't.
- [ ] **Step 2: Run to confirm RED** (`npx vitest run --root apps/web src/sessions`).
- [ ] **Step 3: Implement** the files above. Optional last step (do it only if the steps above are green and it stays small): `yourAscentId` on the climb page payload, the "Remove my send" button on `ClimbScreen` using the same confirm; if it grows, leave it out and say so in the handoff.
- [ ] **Step 4: Run** web suite and typecheck. Then check it in the browser as a climber would, at 390 px and desktop: open a session, ⋯, Delete, Keep, ⋯, Delete, confirm: the row goes, the climbs count and stats drop, the pyramid on You no longer has it, the console is clean; ⋯, Edit, change the note, Save: the note shows; Edit day on a back-dated send moves it to the other day's session. Save screenshots of the confirm and the result.
- [ ] **Step 5: Commit** `feat(sessions): edit or delete a send from the session page (K6)`.

---

### Task 4: End to end, regression sweep, and the status row

**Files:**
- Modify: `apps/web/e2e/sessions.spec.ts` (new tests next to the private-switch ones :115-158), `apps/web/e2e/profile.spec.ts` (pyramid drops the deleted send, if the fixture can carry a delete), `docs/STATUS.md` (K6 row)
- Test: the suites below

- [ ] **Step 1: Write failing e2e tests** (mocked API like the neighbouring specs, mobile project at 390 px): the owner's session page shows a ⋯ on every row and none on someone else's; Delete then Keep leaves the row; Delete then confirm sends `DELETE /api/me/ascents/:id`, the row is gone, "N climbs" and Sends drop by one; the confirm has no game words with the game off and shows the extra line with it on for a scored send; Edit note sends `PATCH` with only `note`; a 500 on delete leaves the row and shows "Couldn't save. Check your connection and try again."; a 429 shows the hourly line; deleting the last climb of a session goes back and the session list no longer shows that day; the ⋯ and menu rows are at least 44 px and nothing overflows at 390 px.
- [ ] **Step 2: Run to confirm RED, then green after fixing** (`npx playwright test sessions.spec.ts`).
- [ ] **Step 3: Regression sweep.** Run the full worker, shared and web suites and typecheck; e2e `sessions.spec.ts`, `profile.spec.ts`, `check-in.spec.ts`, `log.spec.ts`, `log-anywhere.spec.ts`, `goal-streak.spec.ts`, `delete-account.spec.ts`. Confirm in `ascent-void.test.ts` that the append-only trigger test for `ascents` still passes untouched. Restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`.
- [ ] **Step 4: Update `docs/STATUS.md`**: K6 row (what shipped, that edit covers day and note only, that delete and edit are online-only, the two-group reader rule and `void-audit.test.ts`), and the migration `0059` note (the owner applies it to remote D1; not done here).
- [ ] **Step 5: Commit** `test(sessions): end to end for edit and delete a send (K6)` and `docs(status): K6 row`. No push, deploy or remote migration without the owner's yes.
