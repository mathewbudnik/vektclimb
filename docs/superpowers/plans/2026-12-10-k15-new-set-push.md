# K15 New-set push on Kaya's rule (with K21 Follow any gym): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A wall that is published sends one push per climber, and only when the wall is done:
- **Hourly rule.** Once every climb on a wall dated today is live, the push goes out at the next full hour.
- **Evening fallback.** A wall published today that still has climbs held back sends its push at 18:00 gym time.
- **Who gets it.** Climbers whose home gym is that gym, and (K21, folded in) climbers who follow it from its gym page.

The push reads `New set on The Arch at Silver Street: 12 climbs`. It has no grades and no game words, and a tap opens that wall on the map.

**Architecture:** Nothing is added to the setter tool, and there is no event queue. "Published" is read from data at sweep time:
- **Read model.** The setter tables are read only, as K14 does: `setter_sets.live_set_id`, `status` and `set_date`, and `setter_climbs.live_climb_id`. Edit times (`setter_climbs.updated_at`) are **not** used: tagging, grade fixes and claims all bump them, so a wall being tagged after publish would be postponed hour after hour.
- **Ready record.** Each push tick starts with one fixed step in `pushSweep`. One statement reads every live game set, across all gyms, that:
  - started in the last 2 days;
  - is dated on its publish day;
  - has no held-back setter climb;
  - has no record yet.

  One batch then writes `INSERT OR IGNORE INTO new_set_ready (set_id, ready_at)` for each, with `ready_at` = the tick time. The new table (migration `0069`) holds no player ids, and its records are never updated, so the push time is pinned once the wall is first seen done.
- **Inbox derivation.** The inbox's existing `new_set` derivation (`inbox/items.ts`, one statement per player, shared by `GET /api/me/inbox` and `push/sweep.ts`) is rewritten in place. It now:
  - joins `new_set_ready`;
  - computes each live set's push time with a pure helper, `newSetDue` (new file `push/newSetDue.ts`);
  - emits an item only once that time has passed, so the sweep's claim-before-filter can never burn an item early;
  - keys the item on wall plus gym-local publish day (`newset:<wallId>:<YYYY-MM-DD>`), so a re-publish or an edit the same day never pushes again.
- **Sweep.** The sweep's new-set rules change in three ways:
  - the per-gym-per-day throttle (`set:<gym>:<day>`, which drops a second wall the same day) is replaced by one new-set push per player per hour. Items held by that cap wait unclaimed and go together at the next sweep;
  - a three-hour freshness window stops any backlog after a deploy;
  - suspended recipients are skipped.
- **Compose.** `composePushes` gets a body and a link that are correct across several gyms.
- **K21.** A `gym_follows` table (migration `0070`) is added:
  - `PUT` / `DELETE /api/gyms/:slug/follow`;
  - `following` and `home` fields on K14's page payload;
  - a Follow button on `/gym/$slug`;
  - the sweep's player query reads each player's followed gyms as one JSON column, so no statement is added per player.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts`; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §2 (:46-48). A Kaya climb appears once its Plastic status is Complete, Checked Off or Cut Short; climbs dated in the future are ignored. The new-set push goes "At the next hour, once every climb in a zone dated today has one of those three statuses. As a fallback, a push goes out at 6pm Pacific for any zone with newly published climbs. Kaya caps pushes per climber per day". Climbers **follow** gyms, and following brings new-set pushes and news.
- §3.14 (:223): new set at a followed gym is **Partly** built: "per wall set … Not tied to 'the whole zone is done'".
- §7.1 game-off table (:560): "Pushes: New set, news, comments, Respect, follows".
- §11 K15 (:668). Done when: "Publishing a whole wall in the setter tool sends one push". Waits on: "Setter session confirming the publish signal".
- K21 (:695). Done when: "Following Memorial sends its new-set push to a climber whose home gym is Silver Street".
- `docs/research/kaya/gap-check-2026-12-10.md` :15. The follow-a-gym row cites Kaya's public help article "KAYA Gym Climb Publishing FAQ" and the features page.

No Kaya server is called. The Kaya rule above is from those public pages, as the spec quotes them.

## What exists today (read before starting)

- **Publishing in the setter tool** (`apps/worker/src/setter/publish.ts`, `publishDay.ts`, `sets.ts`; read only, never edited here):
  - `publishSet` banks the wall's live set (`endSetAndBank`) and opens a new game `sets` row (`startNewSet`, `status 'fresh'`, `started_at = at`). It then marks the setter set `status = 'current', published_at = at, live_set_id = <game set id>` and writes `setter_climbs.live_climb_id` for each climb that went up.
  - "Publish the day" (`POST /setter/gyms/:slug/day/:date/publish`, `keepUnready`) puts up only the climbs that pass `publishCheck`. The rest stay in the set with `live_climb_id IS NULL` (held back). When a held-back climb is fixed it goes up alone through `addLiveClimb` (`POST /climbs/:id/publish`, which bumps that climb's `updated_at` to the publish time).
  - A re-publish, or putting an older set back up (`wasLive`), makes a **new** `sets.id` on the same wall.
  - `climbs` has no insert time. `climbs.set_at` is the setter's date, not when the climb went live.
- **Plastic sync** (`sync/apply.ts`): a reset or a first open calls the same `startNewSet`, and later reads add climbs to the live set in place. There is no `setter_sets` row and no status. VEKT sees only what Plastic returns, so it cannot tell whether a Plastic wall is done.
- **Today's new-set item** (`inbox/items.ts:281-292`, `:374-382`):
  - Id `set:<sets.id>`, `at = started_at`, title `New set on The Arch`, detail `N climbs to scout` (game wording), `wallId: null`.
  - It covers every live set started in the window at the home gym or any gym the player has logged at.
- **Today's sweep rules** (`push/sweep.ts`):
  - `new_set` pushes only for the home gym, behind `push_new_set` (default on, migration 0019).
  - It is throttled by `set:<gym>:<localDay in the player's home-gym zone>`: **one new-set push per gym per day**, and a second wall that day is claimed and dropped.
  - Items are claimed in `push_sent` **before** switch, throttle and quiet filtering.
  - Quiet hours (22:00 to 08:00, the home gym's zone) claim and drop every kind except `league_week`, which waits.
  - `playersSql` does not filter suspended recipients.
- **Compose** (`push/compose.ts`): groups by kind only. The body `N new sets at <first item's gym>`, the url `/?gym=<first gym>` and the tag `new_set:<first gym>` are all wrong once two gyms are in one push. A single `wall_taken` already opens `/?gym=<slug>&wall=<id>`, which the web reads through `map/wallParam.ts` `wallFromSearch`.
- **Switch:** `push_new_set` also gates `bounties_up`. Its Settings label is "New sets and bounties at my gym" (`push/NotificationSettings.tsx:12`), and it shows only while push is on in this browser.
- **Gym page (K14):** `routes/gymPage.ts` `GET /api/gyms/:slug/page` (`private, no-store`, `Vary: Cookie`, `requirePlayer`); web `apps/web/src/gympage/GymPage.tsx` `GymPageView`, `useGymPage.ts`, `api.ts`. There is no gym follow anywhere. `follows` (K10, migration 0030) is climber-to-climber.
- **Time helpers:** `localMidnight(y, m, d, timeZone)` (`packages/engine/src/territory.ts:132`); the `localDay` pattern in `sweep.ts`; `gyms.timezone` is NOT NULL.
- **Edit times:** `setter_climbs.updated_at` is bumped by tags (`climbs.ts:156`, `claims.ts:339`), grade and colour edits (`climbs.ts:350`, `swaps.ts`), anchors (`ropes.ts:180`), claims and strips, as well as by the forgotten-climb publish (`publishDay.ts:191`). It is not a publish time.
- **Migrations:** the highest is `0068_ascents_user_climb_idx.sql`. Confirm `0069` and `0070` are free with `ls apps/worker/migrations` and `git log --all --oneline -- 'apps/worker/migrations/0069*' 'apps/worker/migrations/0070*'`. Follow 0058-0068: a plain SQL file with no journal entry. `migratedDb` in `test/d1.ts` applies every file.

## Rulings (each can be vetoed; each has one place in the code to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| The publish signal (K15 "waits on") | **Read from data, no hook in setter code.** A game set is a publish candidate when it is live (`ended_at IS NULL`, `status != 'archived'`) and has at least one live climb (`removed_at IS NULL`). Its setter set is the `setter_sets` row with `live_set_id = sets.id AND status = 'current'`. | The owner's rule is that setter routes are not edited, and `live_climb_id` is already what the climber map shows. | If the setter session later adds an explicit "wall done" flag, only `newSetDue`'s inputs change. |
| What "every climb published" means | A setter set is **complete** when no `setter_climbs` row of it has `deleted_at IS NULL AND stripped_at IS NULL AND live_climb_id IS NULL`. Deleted and stripped slots do not count. A Plastic set (no setter row) counts as complete when it opens. | This mirrors Kaya's "has one of those three statuses". VEKT cannot see Plastic statuses, and the sync only ever shows what Plastic shows. | A Plastic wall reset in two halves pushes at the first half's hour with the smaller count. The second half rides along with no second push. |
| "Dated today" | The setter set's `set_date` falls on the same gym-local day as the game set's `started_at` (its publish day). A set put back up whose `set_date` is more than 7 days before `started_at` gives **no** item. | This follows Kaya's rule. The 7-day rule stops "New set" for an old set put back on the wall (`wasLive`). | A wall reset late (dated last week, published today) gets no push. A wall dated yesterday and published today waits for the evening fallback. |
| When the push goes | Three times are defined: `ceilHour(t)` (the full hour at or after `t`), `evening` (18:00 gym-local on the publish day) and `fallback` (`evening` when the set started before it, else `ceilHour(started_at)`). **A set with a ready record:** `min(ceilHour(ready_at), fallback)`. **No record** (held back, or not dated on its publish day): `fallback`. `ready_at` is the first tick (every 10 min) that saw the set complete and dated on its publish day, and it is never rewritten. | This is Kaya's "next hour" plus the fallback, with no edit time involved. Tagging or fixing grades after publish can't postpone it. A wall finished at 11:55 is seen at the 12:00 tick and goes at 12:00. | Detection lags completion by up to one 10-minute tick. A "full hour" is a UTC hour, which is a local full hour in every zone with whole-hour offsets (all VEKT gyms). A wall re-published after its push gets a new set id and a new record. No second push goes (same item id), but its inbox row moves to the new time and is hidden until then. |
| Evening fallback zone | **18:00 in the gym's own zone**, not 6pm Pacific. | Kaya's single Pacific time suits a US-wide service. VEKT gyms each have a `timezone`, and 6pm Pacific is 8pm in Houston. | If the owner wants one fixed hour, change `EVENING_HOUR` and the zone in `newSetDue`. |
| Earliness | **No item exists before it is due.** The derivation drops it, so the inbox also shows it only from the due time, with `at = due`. The feed and gym page still show the set at once. | The sweep claims before it filters. An item it could see early would be burned. | The inbox row arrives up to an hour after the map changes. |
| Repeats | One item per wall per gym-local publish day: id `newset:<wallId>:<YYYY-MM-DD>` (the `push_sent` key is `<slug>|newset:…`). A re-publish, a put-back, an edit, or a held-back climb added after the push gives no second push. | The done-when is "sends one push". | A wall genuinely reset twice in one day pushes once. A reset on the next day pushes again. |
| Who gets it | The recipient's **home gym ∪ followed gyms** (K21). The inbox keeps today's wider list (plus followed): home ∪ followed ∪ gyms the player has logged at. Only the push is limited to home ∪ followed. | This is Kaya's follow model, and today's home-gym climbers keep their push with no action. | A visitor who never follows sees new sets in the inbox but gets no push. That is today's behaviour. |
| Switch | **Reuse `push_new_set`** (default **on**, unchanged). No new column. Relabel it "New sets at my gyms, and bounties". | Kaya's new-set push goes to followers by default, and following is the opt-in. A second switch for the same kind would confuse, and existing players' choices carry over. | Bounties stay on the same switch. Splitting them later needs a new column and an `UPDATE` (bounties are game-only anyway). |
| Rate limit | **At most one new-set push per player per hour, across gyms** (`push_throttle` key `newset`, 60 min, written after a delivered push). During the hour, new-set items are **left unclaimed** (filtered out before the claim) and go together at the first sweep after it. The per-gym-per-day key `set:<gym>:<day>` is removed. | This is Kaya's cap in spirit, and it never drops a second wall the way today's daily key does. | Every push time is a full hour (or 18:00), so walls due at the same hour go as one push. The cap matters only when a tick is late or a push is delivered between full hours. Then the next hour's walls wait until the cap's hour has passed, which can be up to about 10 minutes after their full hour. |
| Grouping | One new-set push per sweep. One item: `<title>: <detail>`, opening `/?gym=<slug>&wall=<wallId>`. Several items at one gym: `3 new sets at Silver Street`, opening `/?gym=<slug>`. Several gyms: `4 new sets at Silver Street and Memorial City` (names joined with ", " and a final " and "), opening `/inbox`. Tag `new_set`. | The current grouping names the wrong gym. | None new. |
| Text | Inbox title `New set on <theIfNamed(wall)> at <gym name>` (always names the gym, unlike `atGym`, because followed gyms make home-gym-only titles ambiguous). Detail `<n> climb`/`<n> climbs` (live climbs on the set). **No grades, ever**, whatever `hide_grades_days` says. "to scout" is dropped. | Plain and game-free. Grades need no hidden-grade logic if they never appear. | A climber can't tell from the lock screen whether the set suits them. |
| Freshness | A new-set push goes only when `due > now - 3 h` (`NEW_SET_FRESH_MS`). Older unclaimed items are claimed silently. | After deploy the new ids don't match the old `set:` claims; without this every recent wall would push at once. 3 h covers the hour cap plus cron slack. | A cron outage over 3 h loses those pushes (they stay in the inbox). At deploy, walls due in the last 3 h push once. |
| Quiet hours | Unchanged: an item due inside the recipient's quiet hours (their home gym's zone) is claimed and not pushed. | It is the existing rule for every kind but league weeks. Setters publish in the day, and 18:00 is outside quiet hours. | A wall finished after 21:00 reaches the inbox only. Holding it to 08:00 would need the freshness window raised to about 11 h. |
| Switch off, suspended, no device | Switch off: claimed and not pushed, as today and as K9 (turning it back on sends no backlog). Recipient suspended now (`suspended_until > now`): same as off, for `new_set` only. No device: the player is not swept, so nothing is claimed, and the existing baseline claims the backlog on first subscribe. | This keeps K9's precedent. "No claim burned wrongly" here means a claim is never taken before the due time or during the hourly cap. | A suspended climber misses new-set pushes made during the suspension (the inbox still has them). Making suspension silence every kind is a one-line `playersSql` change, left for the owner. |
| Game-off gyms | New-set pushes run at every gym, game on or off (`GAME_OFF_GYMS='*'`). Nothing new calls `gameOn`. | §7.1 keeps "New set" with the game off. | None. |
| K21: gym follow table | `gym_follows (user_id, gym_slug, created_at)`, primary key `(user_id, gym_slug)`, slug checked against `isGymSlug` and a `gyms` row. Capped at **20** per player (`409 too_many`). Following your home gym is allowed but not needed (the page shows "Home gym" instead of the button). | The slug matches `players.home_gym_id` and the push filter. 20 is well above today's three gyms. | None; the table is additive. |
| K21: what following brings | New-set pushes (this plan). **Not** news pushes: no gym-news push exists yet (§3.14 "Gym news post: Missing"), and K14 sends none. When it exists it reads the same home ∪ followed list. | It keeps the task to one push kind. | K21's "news pushes" half waits for a news push task. |
| Purge and export | Purge: `gym_follows` joins `OWN_TABLES` (`purge.ts:21`, a `user_id` column). Export: `gymFollows: [{ gymSlug, createdAt }]`. `new_set_ready` holds no player ids; it is pruned after 14 days in the sweep's existing prune batch. There are no new player ids in `push_sent` (ids carry a wall, not a player). | "Purge and export cover any new table with player ids." | None. |
| Responses | `PUT` / `DELETE /api/gyms/:slug/follow` return `{ following: boolean }`, `Cache-Control: private, no-store`, signed-in only (`requirePlayer`). They are idempotent: a second PUT is 200 and changes nothing. The page payload gains `following` and `home`. | It matches K14's route file and headers. | None. |

## Global Constraints

- Done when (spec): publishing a whole wall in the setter tool sends one push (K15), and following Memorial sends its new-set push to a climber whose home gym is Silver Street (K21).
- **Setter code is read only.** No edits under `apps/worker/src/setter/` or `apps/web/src/setter/`. Read the setter tables only, as K14 does. Also no edits to `apps/web/src/design/`, and the `Switch` component's props stay as they are.
- Game-free and plain: no XP, territory, tier, scout, holder or division wording in any new title, detail, label or payload. No "due" wording in user-facing text (the word stays in code identifiers only). 18+ app, no age gate. Exact strings are in Rulings and the tasks; use them.
- Payloads carry no grade, no email, no player id or name: only the wall name, the gym name, a count and a same-origin url.
- **D1 budget (Free plan, 50 queries per invocation).** By my estimate from reading `sweep.ts` (not measured), the sweep already spends about 12-15 statements per swept player with new items:
  - the inbox: 6 kind reads, 1 social batch of up to 5, and 1-2 name reads;
  - then the `push_sent` read, the claim batch, the throttle read, the device reads and the throttle writes.

  That is a pre-existing limit at a handful of swept players per tick. **K15 adds none per player:**
  - the new-set read replaces the existing sets statement in place (it gains subqueries and a join, not statements);
  - followed gyms ride `playersSql` as `(SELECT json_group_array(gym_slug) FROM gym_follows WHERE user_id = p.id) AS followed`;
  - the throttle read keeps its place **after** the `unsent.length === 0` return. The order is: compute `unsent`, return if empty, read `push_throttle`, drop capped `new_set` items from `unsent`, then claim. A player with nothing new costs nothing more;
  - the one `newset` throttle write replaces the `set:` write.

  **Per tick, K15 adds 1-3 fixed statements:**
  - the ready-record read;
  - the insert batch, only when there are walls to record (one statement per newly complete wall, a few a day);
  - one prune statement in the existing prune batch.

  The gym page GET gains one read (`gym_follows` row, inside its existing `Promise.all`). Follow `PUT` is one statement (insert with the cap in a `WHERE`), plus one read only when it changed nothing. Write the measured per-player count in the Task 1 commit body.
- At most 100 bound parameters per statement (no lists are bound here).
- Migrations `0069_new_set_ready.sql` and `0070_gym_follows.sql` are additive. Remote D1 needs the owner's yes. No deploy, no push.
- No paid services: no queue, Durable Object alarm or FCM.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout --`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add its path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile` (then `--project=desktop`)

## Review Focus

Each has a test in the owning task; a reviewer should read these first.

1. **Once per wall** (Task 1, `push-new-set.test.ts`):
   - Publish a whole wall at 11:10 and sweep at 11:50: no claim and no push.
   - Sweep at 12:00: one push. Sweep at 12:10: none.
   - Re-publish the wall at 13:05 (a new `sets.id`, same wall, same day): no second push.
   - Tagging every live climb at 11:40 (bumping `updated_at`) does not move the 12:00 push. An edit after the push: no second push.
   - The same wall reset the next day: a new push.
2. **Not yet** (Task 1): publish with one climb held back (`live_climb_id IS NULL`) at 10:00.
   - Sweeps at 11:00 through 17:50 push nothing and leave no `push_sent` row for it.
   - Fix it at 14:20 (`live_climb_id` set): the 14:30 tick records it ready, and a push goes at 15:00 with the full count.
   - The same wall left unfixed instead: a push at 18:00 with the live count only.
   - Deleted and stripped slots don't hold a wall back.
3. **Hidden grades and text** (Task 1): a gym with `hide_grades_days = 14` and climbs graded V5 gives a body exactly `New set on The Arch at Silver Street: 2 climbs`. No body or url, for one, several or cross-gym pushes, matches `/V\d|5\.\d|scout/`.
4. **Who and who not, with no wrong claims** (Tasks 1-2):
   - Players who never get the push: one with `push_new_set = 0`, one with `suspended_until > now`, one with no device (never swept, no `push_sent` row), and a non-follower whose home gym is elsewhere.
   - **K21:** a follower of `memorial` with home gym `sst` **does** get Memorial's push. After unfollowing, a later Memorial wall does not push.
   - A player who reached the hourly cap: the second wall's item stays **unclaimed** until the hour passes, then goes.
5. **Overlap and time zones** (Task 1):
   - Two `pushSweep` calls run with `Promise.all` at the due time give one push in total (the `INSERT OR IGNORE` claim).
   - A gym in `America/Los_Angeles` whose wall has a held-back climb pushes at 18:00 Los Angeles time (02:00 UTC the next day), not 18:00 Chicago.
   - The publish day is taken in the gym's zone, so a wall published at 23:30 Los Angeles is that day, not the UTC day.
   - Quiet hours follow the recipient's home gym zone.

Also checked: a Plastic-synced set (no `setter_sets` row) pushes at the hour after it opens. A put-back set older than 7 days gives no item. Freshness: a wall due 4 h ago at deploy is claimed silently. Two gyms in one sweep give one push with both names and `/inbox`. `bounties_up` still rides `push_new_set` at the home gym only.

---

### Task 1: The new-set rule in the inbox, the sweep and compose (worker + shared)

**Files:**
- Create: `apps/worker/migrations/0069_new_set_ready.sql`, `apps/worker/src/push/newSetDue.ts`, `apps/worker/test/push-new-set.test.ts`, `apps/worker/test/new-set-due.test.ts`
- Modify: `apps/worker/src/inbox/items.ts` (the sets statement :281-292, `SetRow`, the `new_set` mapping :374-382), `apps/worker/src/push/sweep.ts`, `apps/worker/src/push/compose.ts`, `apps/worker/src/db/schema.ts` (mirror `newSetReady`)
- Test, extend: `push-sweep.test.ts` (its `newSet` helper and every `new_set` expectation: ids, the per-day throttle test becomes the hourly cap), `push-compose.test.ts`, `inbox-items.test.ts`, `inbox-route.test.ts` (title and detail strings).
- Grep `grep -rn "to scout\|set:\${\|'set:" apps/worker apps/web/src` for anything else that reads the old id or detail. The web inbox list renders `title` / `detail` as given, so no web change is expected; confirm in `apps/web/src/inbox/`.
**Interfaces:**
- Migration `0069_new_set_ready.sql`:
  ```sql
  -- K15: the tick that first saw a live set complete and dated on its publish day. Never updated; pins its push hour. No player ids.
  CREATE TABLE `new_set_ready` (
  	`set_id` text PRIMARY KEY NOT NULL REFERENCES `sets`(`id`),
  	`ready_at` integer NOT NULL
  );
  ```
- `push/newSetDue.ts`, pure helpers with no D1:
  ```ts
  export const EVENING_HOUR = 18;
  export const PUT_BACK_MAX_DAYS = 7;
  /** 'YYYY-MM-DD' of `t` in `timeZone` (the en-CA Intl pattern from sweep.ts). */
  export function localDayOf(t: number, timeZone: string): string;
  /** A live set may get a ready record: complete (no held-back climb) and dated on its publish day. Plastic sets (setDate null) always are. */
  export function canBeReady(f: { startedAt: number; setDate: number | null; pending: number; timeZone: string }): boolean;
  /** The gym-local publish day and when the push may go; null = never (an old set put back up). */
  export function newSetDue(f: { startedAt: number; setDate: number | null; readyAt: number | null; timeZone: string }): { day: string; due: number } | null;
  ```
  `newSetDue` works in five steps:
  1. `day` = `localDayOf(startedAt, timeZone)`.
  2. If `setDate != null && setDate < startedAt - 7 days`, return null.
  3. `evening` = 18:00 local on `day`, and `fallback` = `startedAt < evening ? evening : ceilHour(startedAt)`.
  4. With `readyAt` set, `due` = `min(ceilHour(readyAt), fallback)`.
  5. Without it, `due` = `fallback`.

  `ceilHour(t)` = `Math.ceil(t / HOUR) * HOUR`.

  For 18:00, use `localMidnight(y, m, d, timeZone)` (`@vekt/engine`) and pick, of `+17 h`, `+18 h` and `+19 h`, the one whose local hour formats to 18. This keeps it right on clock-change days.
- `push/sweep.ts` `markReady(db, now)` runs first in `pushSweep`, not in `pushSweepFor`. It reads:
  ```sql
  SELECT s.id, s.started_at, ss.set_date, g.timezone AS tz,
    (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = ss.id AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL AND sc.live_climb_id IS NULL) AS pending
  FROM sets s JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
  LEFT JOIN setter_sets ss ON ss.live_set_id = s.id AND ss.status = 'current'
  WHERE s.ended_at IS NULL AND s.status != 'archived' AND s.started_at > ?1 - 2 * 86400000
    AND NOT EXISTS (SELECT 1 FROM new_set_ready r WHERE r.set_id = s.id)
    AND EXISTS (SELECT 1 FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL)
  ```
  It keeps the rows where `canBeReady` is true and, if any, writes one batch of `INSERT OR IGNORE INTO new_set_ready (set_id, ready_at) VALUES (?, ?)` with `now`. `INSERT OR IGNORE` makes overlapping ticks harmless. The prune batch gains `DELETE FROM new_set_ready WHERE ready_at < ?` (`now - SENT_KEEP_MS`).
- `inbox/items.ts`, the sets statement becomes (same position in the `Promise.all`, same statement count; Task 2 adds the `gym_follows` union to the gym list):
  ```sql
  SELECT s.id, w.id AS wall_id, w.name AS wall, g.slug AS slug, g.timezone AS tz, s.started_at,
    ss.set_date, r.ready_at,
    (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs
  FROM sets s JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
  LEFT JOIN setter_sets ss ON ss.live_set_id = s.id AND ss.status = 'current'
  LEFT JOIN new_set_ready r ON r.set_id = s.id
  WHERE w.gym_id IN (SELECT gym_id FROM ascents WHERE user_id = ?1
                     UNION SELECT id FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?1), ?2))
    AND s.ended_at IS NULL AND s.status != 'archived' AND s.started_at > ?3 AND s.started_at <= ?4
    AND EXISTS (SELECT 1 FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL)
  ORDER BY s.started_at DESC LIMIT ?5
  ```
  Bind `(playerId, DEFAULT_GYM, since - DAY_MS, now, limit)`. `since` is widened by a day because a set started just before `since` can come due inside the window. The `SCOUT_CAP` subquery goes.

  Each row goes through `newSetDue`. Keep a row when the result is non-null and `since < due <= now`. Map it to:
  ```ts
  { id: `newset:${r.wall_id}:${day}`, kind: 'new_set', at: due,
    title: `New set on ${theIfNamed(pieceName(slug, r.wall))} at ${gymInfo(slug).name}`,
    detail: `${r.climbs} ${r.climbs === 1 ? 'climb' : 'climbs'}`,
    wall: <piece name>, gymSlug: slug, wallId: r.wall_id, hasTaker: false }
  ```
  Re-sort the merged list by `at` as today.
- `push/sweep.ts`:
  - `PlayerRow` gains `suspended_until: number | null`, and `playersSql` selects `p.suspended_until`.
  - Constants: `NEW_SET_THROTTLE_MS = 60 * MINUTE`, `NEW_SET_FRESH_MS = 3 * 60 * MINUTE`, and the throttle key `'newset'`.
  - Order inside `sweepPlayer`:
    1. Compute `unsent` as today.
    2. Return if it is empty.
    3. Read `push_throttle` (moved up from after the claim; same single statement).
    4. Drop from `unsent`, leaving them unclaimed, every `new_set` item while `lastPushed.get('newset') > now - NEW_SET_THROTTLE_MS`.
    5. Return if `unsent` is now empty.
    6. Claim.
    7. Filter.

    A player with nothing new costs no extra statement.
  - `due` filter, `case 'new_set'`:
    ```ts
    player.push_new_set === 1 && !suspendedNow && myGyms.has(i.gymSlug) && i.at > now - NEW_SET_FRESH_MS
    ```
    Here `myGyms = new Set([player.home_gym_id ?? DEFAULT_GYM])` (Task 2 adds followed gyms) and `suspendedNow = (player.suspended_until ?? 0) > now`.
  - Delete `throttleKey`'s `set:` branch and the `localDay` use that only it needed. After a delivered push that contains a `new_set`, write the key `newset`. `wall:` keys are unchanged.
  - `bounties_up` keeps `i.gymSlug === player.home_gym_id`.
  - `pushSweep` calls `markReady(env.DB, now)` before reading players, and its prune batch gains the `new_set_ready` delete.
- `push/compose.ts`:
  - `bodyOf` for `new_set`: one item → `${title}: ${detail}`. Several items, one gym → `${n} new sets at ${gymName}`. Several gyms → `${n} new sets at ${names}` (gym names in first-seen order, joined with `, ` and a final ` and `).
  - `urlOf` for `new_set`: one item → `/?gym=${slug}&wall=${encodeURIComponent(wallId)}`. One gym → `/?gym=${slug}`. Several gyms → `/inbox`.
  - `tag`: `new_set` (not per gym). `composePushes`' `perGym` excludes `new_set`.

- [ ] **Step 1: Failing tests (RED).**
  - `new-set-due.test.ts`, pure:
    - `readyAt` 11:10 → 12:00; `readyAt` exactly 12:00 → 12:00;
    - no `readyAt`, started 10:00 → 18:00 local; started 19:20 with no `readyAt` → 20:00;
    - `readyAt` 18:40 on a set started at 10:00 → 18:00 (the fallback came first);
    - `canBeReady`: dated yesterday → false; one held back → false; Plastic (`setDate: null`, `pending: 0`) → true;
    - `setDate` 8 days before → null;
    - `America/Los_Angeles` 18:00 → `Date.UTC(…, 2)` of the next UTC day;
    - the publish day for 23:30 Los Angeles is the local date;
    - the Chicago clock-change day (2026-11-01) still gives 18:00 local.
  - `push-new-set.test.ts` (fixture as in `push-sweep.test.ts`; insert `setter_sets` / `setter_climbs` rows directly with `status 'current'`, `live_set_id`, `live_climb_id`, `updated_at`; `sendPush` mocked) runs `pushSweep` at each tick time a test names, so `markReady` runs as the cron would. It covers Review Focus 1-5 (the K21 parts in Task 2) and the "Also checked" list.
    - `new_set_ready` is written once per set: two ticks give one row, and its `ready_at` doesn't change when climbs are tagged later.
    - Cron overlap: `await Promise.all([pushSweep(env, t), pushSweep(env, t)])` gives one `sendPush` call per device.
    - "No claim burned": after the early sweeps, `select count(*) from push_sent where item_id like '%newset:%'` = 0.
  - Update `push-sweep.test.ts`, `push-compose.test.ts`, `inbox-items.test.ts` and `inbox-route.test.ts` to the new ids, strings and the hourly cap.
- [ ] **Step 2: Run, confirm RED for the right reasons** (missing module, old strings): `npx vitest run --root apps/worker --maxWorkers=2 test/new-set-due.test.ts test/push-new-set.test.ts test/push-sweep.test.ts test/push-compose.test.ts test/inbox-items.test.ts`.
- [ ] **Step 3: Implement** the migration and its schema mirror, `newSetDue.ts`, `markReady`, the items statement and mapping, and the sweep and compose changes. Keep `git diff --stat` empty under `apps/worker/src/setter/`.
- [ ] **Step 4: Full worker suite, the shared suite and `npm run typecheck`: green.** `void-audit.test.ts` (readers of `ascents`): the gym-list subquery already read `ascents`, so nothing new should be listed. If something is, add it with its reason.
- [ ] **Step 5: Commit** `feat(push): new-set push on Kaya's rule: whole wall at the next hour, 18:00 fallback (K15)`. Put the measured per-player statement count in the body.

---

### Task 2: Follow any gym (K21): table, routes, purge and export, the gym page button, Settings label

**Files:**
- Create: `apps/worker/migrations/0070_gym_follows.sql`, `apps/worker/test/gym-follow-route.test.ts`
- Modify:
  - worker: `apps/worker/src/routes/gymPage.ts` (two routes; `following` and `home` on the page), `apps/worker/src/inbox/items.ts` (the `gym_follows` union in the sets statement's gym list), `apps/worker/src/push/sweep.ts` (`followed` on `PlayerRow`, `myGyms`), `apps/worker/src/db/schema.ts` (mirror `gymFollows`), `apps/worker/src/purge.ts` (`OWN_TABLES`), `apps/worker/src/routes/export.ts`;
  - shared: `packages/shared/src/api.ts` (`GymPageSchema` gains `following: z.boolean().default(false)` and `home: z.boolean().default(false)`, so K14's fixtures and e2e mocks still parse; new `GymFollowSchema = z.object({ following: z.boolean() })`);
  - web: `apps/web/src/gympage/api.ts`, `useGymPage.ts`, `GymPage.tsx`, `copy.ts`, `apps/web/src/push/NotificationSettings.tsx` (one label string).
- Test, extend: `gym-page-route.test.ts`, `purge.test.ts`, `export-route.test.ts`, `push-new-set.test.ts` (the K21 done-when), `packages/shared/src/api.test.ts`, `apps/web/src/gympage/GymPage.test.tsx`, `apps/web/src/push/NotificationSettings.test.tsx`.

**Interfaces:**
- Migration `0070_gym_follows.sql`:
  ```sql
  -- K21: climbers follow gyms; a followed gym's new sets push like the home gym's.
  CREATE TABLE `gym_follows` (
  	`user_id` text NOT NULL REFERENCES `players`(`id`),
  	`gym_slug` text NOT NULL,
  	`created_at` integer NOT NULL,
  	PRIMARY KEY (`user_id`, `gym_slug`)
  );
  ```
- Routes in `gymPage.ts`, next to the K14 routes and through the same `gymFor(c)` (unknown slug: 404), `requirePlayer`, and `NO_STORE` + `Vary: Cookie`:
  - `PUT /:slug/follow`:
    ```sql
    INSERT OR IGNORE INTO gym_follows (user_id, gym_slug, created_at)
      SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM gym_follows WHERE user_id = ?1) < 20
    ```
    If `changes === 0` and no row exists for `(user, slug)`, return `409 { error: 'too_many' }`. Otherwise `200 { following: true }`.
  - `DELETE /:slug/follow`: delete the row, then `200 { following: false }` (also when there was none).
  - `GET /:slug/page` adds `following` (row exists) and `home` (`players.home_gym_id === slug`) through one more statement in its `Promise.all`.
- Inbox and sweep: the sets statement's gym list gains `UNION SELECT g2.id FROM gym_follows gf JOIN gyms g2 ON g2.slug = gf.gym_slug WHERE gf.user_id = ?1`. `playersSql` gains `(SELECT json_group_array(gym_slug) FROM gym_follows WHERE user_id = p.id) AS followed`. `PlayerRow.followed: string` and `myGyms = new Set([player.home_gym_id ?? DEFAULT_GYM, ...(JSON.parse(player.followed) as string[])])`. Neither adds a statement.
- Purge: add `'gym_follows'` to `OWN_TABLES`. Export: `gymFollows` via `SELECT gym_slug AS gymSlug, created_at AS createdAt FROM gym_follows WHERE user_id = ? ORDER BY created_at`.
- Web:
  - `GymPageView` shows, under the gym name: `Home gym` (plain muted text) when `home`; otherwise a pill button, `Follow` when not following and `Following` with `aria-pressed="true"` when following.
  - `api.ts`: `followGym(slug, on)` → `PUT` / `DELETE`, parsed with `GymFollowSchema`. `useGymPage.ts`: a mutation that sets the cached page's `following` on success and refetches on settle. On failure the button returns to its old state and shows `Couldn't save. Try again.`
  - One line under the button while not following and not home: `Get a push when a wall here is reset.`
  - Settings label (`NotificationSettings.tsx:12`): `New sets at my gyms, and bounties`.
  - Use existing tokens and classes only (`TEXT_BUTTON`, `MUTED`, `FOCUS` from `lists/styles`). No new design tokens.

- [ ] **Step 1: Failing tests (RED).**
  - `gym-follow-route.test.ts`:
    - signed out → 401;
    - unknown slug → 404;
    - PUT twice → one row, 200 both times;
    - DELETE → row gone, 200;
    - DELETE when none → 200;
    - the 21st follow (insert 20 rows for made-up slugs directly) → 409 `too_many`, while re-following one already followed at the cap → 200;
    - `Cache-Control` is `private, no-store` on every response.
  - `gym-page-route.test.ts`: `following` and `home` are true and false as expected.
  - `purge.test.ts`: rows gone. `export-route.test.ts`: `gymFollows` listed, with no `user_id` in it.
  - `push-new-set.test.ts`, the K21 done-when: player `sam` with home `sst` follows `memorial` through the PUT route. A Memorial wall is published whole at 11:10, and the 12:00 sweep sends `sam` `New set on <wall> at Memorial City: N climbs` with url `/?gym=memorial&wall=…`. Player `kim` (home `sst`, not following) gets nothing. After `sam`'s DELETE, a second Memorial wall the next day sends nothing.
  - Web: `GymPage.test.tsx` covers the three button states and `aria-pressed`. `NotificationSettings.test.tsx` checks the new label.
- [ ] **Step 2: Run, confirm RED:** `npx vitest run --root apps/worker --maxWorkers=2 test/gym-follow-route.test.ts test/gym-page-route.test.ts test/purge.test.ts test/export-route.test.ts test/push-new-set.test.ts` and `npx vitest run --root apps/web src/gympage src/push`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Worker, shared and web suites and `npm run typecheck`: green.** `git diff --stat` shows nothing under `apps/worker/src/setter/`, `apps/web/src/setter/` or `apps/web/src/design/`.
- [ ] **Step 5: Commit** `feat(gym-page): follow any gym; followed gyms get new-set pushes (K21)`.

---

### Task 3: End to end, the check a climber would do, STATUS

**Files:**
- Modify: `apps/web/e2e/gym-page.spec.ts` (mocked page payload gains `following` and `home`; a follow test), `apps/web/e2e/notifications.spec.ts` (label), `docs/STATUS.md`

**Interfaces:** consumes Tasks 1 and 2.

- [ ] **Step 1: e2e.** `gym-page.spec.ts`:
  - On `/gym/memorial` with `home: false, following: false`, tapping `Follow` sends `PUT /api/gyms/memorial/follow` and the button reads `Following` (`aria-pressed=true`). Tapping again sends `DELETE` and it reads `Follow`.
  - A mocked 500 returns the button to its old state and shows `Couldn't save. Try again.`
  - On `/gym/sst` with `home: true` there is no button and `Home gym` shows. No console errors.

  `notifications.spec.ts`: the new label.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/gym-page.spec.ts apps/web/e2e/notifications.spec.ts --project=mobile`, then `--project=desktop`: green. Then the worker, shared and web suites and `npm run typecheck`. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md).** `preview_start` the local app with the local worker and D1 (migrations 0069 and 0070 applied **locally only**). Use test values from the project's own seed or fixtures, never real credentials.
  1. Sign in with the preview sign-in as a climber whose home gym is Silver Street. Open the Memorial gym page at 390 px, tap Follow, reload and see `Following` kept. Then check desktop width.
  2. In the local setter tool (as the local owner), publish a whole Memorial wall for today.
  3. Run the sweep through the local scheduled endpoint (`wrangler dev --test-scheduled`, `curl "http://localhost:8787/__scheduled?cron=*/10+*+*+*+*"`) with the clock at or after the next hour. If the clock can't be moved locally, say so and rely on the worker test for the hour.
  4. Open the inbox and see `New set on … at Memorial City` with `N climbs`. Tap it and see the map open on Memorial.
  5. Open the push url `/?gym=memorial&wall=<id>` directly and see that wall's sheet open.
  6. Check the console is clean. Take screenshots at 390 px of the Following state and the inbox row.

  A real phone push can't be checked locally. Say "push delivery not verified on a device" in the report.
- [ ] **Step 4: STATUS row** under K14, same format: "K15 new-set push on Kaya's rule (a whole wall dated today pushes at the next hour; otherwise 18:00 gym time; one push per wall per day; at most one new-set push an hour), with K21 follow any gym (Follow on the gym page; followed gyms' new sets push). No news push yet." Add the branch and session.
- [ ] **Step 5: Commit** `test(gym-page): follow and new-set push end to end, status (K15, K21)`.

## Out of scope

- A gym-news push (K21's second half; no news push kind exists).
- A daily push cap across all kinds.
- Holding quiet-hour new-set pushes to 08:00.
- A "wall done" flag written by the setter tool.
- Followed gyms listed on Home or the profile (Kaya's "Locations").
- Android push (K16).
- Grades or the set's grade spread in the push.
- Making suspension silence every push kind.
