# K10 Climber profiles: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping a climber's name in the feed opens `/climber/$id`: their name, hardest send and best flash, the grade pyramid (30 days / 3 months / all time), their recent sessions (each opens its session page), and a Follow / Following button. A new **Private account** switch in Settings → Privacy cuts that page down to the name and the follow button for everyone but the climber themselves.

**Architecture:** One new read route, `GET /api/climbers/:id` (`apps/worker/src/routes/climber.ts`). It decides who may open the page with the code the feed already uses (`relationsOf`, `feedPeople`, `blockedWith`), plus a stricter rule than `personVisible`. The page exists only for a viewer who sees the climber's real name. Every refusal returns the same 404. The climbing part comes from one `ascents` read for that climber: real sends only (`counts_for_territory = 1 OR reason = 'game_off'`, hold passed, `NOT_VOID`, `REPEAT_LIVE`), dated by `effective_at`, minus every send on one of the climber's private session days. The pyramid comes from the existing `progressOf` and the sessions from the existing `groupSessions`, so the page can never disagree with You's pyramid or the session page about what a send is. One column, `players.private_account` (migration `0064`), set through the existing `POST /api/me/privacy` and read back on `GET /api/me`. The web page is a new `apps/web/src/climber/` folder. The pyramid markup is shared with You by extracting `PyramidTabs` from `ProgressSection.tsx`, not copied. Feed names become links in `feed/cards/parts.tsx`, which is the feed's own file, not a shared design component.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 K10 (:658): "Climber profiles `/climber/$id`: grade, pyramid, recent sessions, follow. A private-account setting." Done when: "opening a name in the feed shows their profile; a private one shows only the name".
- The fold-in note (:703): "K10: follow a setter's or climber's profile".
- §3.15 (:243): "Public or private account | Partly: hide-my-name and per-session privacy".
- §7 game-off table (:550-563) and §7.1 (:566-571): core screens stay game-free.

The plan builds on:
- follows: `routes/follows.ts`, `feed/audience.ts` `canFollow`
- the feed's person and name rules: `feed/person.ts` `feedPeople`, `names.ts` `playersSeenBy`, `feed/visible.ts` `personVisible`
- per-session privacy: `session_privacy`, `feed/audience.ts` `privateSessions`
- the session page's audience: `routes/sessionDetail.ts` `openSession`
- You's pyramid: `progress.ts` `progressOf`, `web/profile/progress/ProgressSection.tsx`
- K6 voids: `voids.ts`
- K9's `follow` inbox item: `inbox/items.ts`

## What exists today (read before starting)

**Follows**
- `follows (follower_id, followee_id, created_at)`.
- `POST /api/follows/:id` inserts with `INSERT OR IGNORE` after `canFollow`. `canFollow` refuses self, characters, deleted or missing players, blocks either way, and hidden or held names outside the viewer's crew, all with the same 404. It does **not** check `suspended_until`.
- `DELETE /api/follows/:id` always answers `{ ok: true }`.
- A block deletes follows both ways (`routes/blocks.ts`).
- K9 derives a `follow` inbox item from every `follows` row (`inbox/items.ts`, id `follow:<follower>`, url `/feed`), so any new follow row notifies, whatever the followee's settings.
- Web: `feed/api.ts` exports `follow` and `unfollow`.
- `FollowButton` (`feed/cards/parts.tsx`) renders nothing once you follow and invalidates `['feed']`. `FOLLOWING_KEY = ['feed', 'following-list']` sits under that prefix.

**Names**
- `playersSeenBy` / `namesSeenBy` (`names.ts`) return `HIDDEN_NAME = 'A climber'` in these cases:
  - deleted or missing players;
  - held names (moderation hold), for everyone but the player;
  - `show_name = 0`, for viewers outside the player's crew. Crewmates see the real name.
- `feedPeople` builds `FeedPerson { userId, name, ink, grade, followable, following }`:
  - `followable` mirrors `canFollow`;
  - `gone` = deleted, missing or character;
  - `hidden` = name off or held.
  - It does not read `suspended_until`.
- `personVisible` lets a hidden name's posts reach their crew **and anyone who followed before** (as "A climber"). That is right for the feed and too loose for a profile page.

**Sessions**
- `session_privacy (user_id, gym_slug, day, private, updated_at)`. `privateSessions(db, userIds, sinceDay)` returns `sessionId(user, gym, day)` strings.
- `openSession` (the session page) shows a session to someone other than its owner only if:
  - its owner passes `personVisible`;
  - it is not private;
  - it has at least one scored send (`groupSessions(..., { scoredOnly: true })`; "scored" is real send plus hold passed).
- The session page windows sends by `effective_at`. The feed's `sendRows` windows by `logged_at`. Use `effective_at` here.

**Pyramid**
- `GET /api/me/progress` reads **every** non-void ascent of the player (no real-send filter, no hold check) and runs `progressOf(rows, now, homeTz)`. That is right for the climber's own You and wrong for other viewers:
  - a `stale` or `unverified` send at a game-on gym would show;
  - a send on a private day would show.
- `progressOf` returns `pyramid {d30, d90, all}`, `bests` and `currentRun`. Each `Best` carries `ascentId`, `at`, `gym` and `day`, and `weekRun` names weeks. None of these may leave the worker on this page.
- `PyramidView` in `ProgressSection.tsx` is not exported, and `ProgressSection` is tied to `useProgress` (`/api/me/progress`). It imports `progress.css`, which defines `--pyr-flash` and `--pyr-send`.

**Feed names**
- `Who` and `Header` live in `apps/web/src/feed/cards/parts.tsx` (feed-only, not `design/`).
- `SessionCard` renders `Who` **outside** its `<a>` (no nested anchors).
- `MilestoneCard` and `TogetherCard` use `Header` with no wrapping anchor. `TogetherCard` also lists each person in a row.
- `RaidCard` is a game card.
- Feed cards print `person.name` as the server sent it.

**Settings**
- `screens/Settings.tsx` → Section "Privacy" holds `PrivacyToggle` ("Show my name to everyone", an optimistic switch calling `postPrivacy(showName)` in `safety/api.ts`), then `BlockedList`.
- `POST /api/me/privacy` (`routes/privacy.ts`) answers 400 `{ error: 'invalid', field: 'showName' }` unless `showName` is a boolean, then calls `forgetEverywhere`.

**Account data**
- `MeSchema.showName` is `z.boolean().default(true)`, read in `routes/me.ts:54` from `players`.
- `routes/export.ts` exports a `player` block (display name, birth year, created, terms). It exports no privacy setting today.
- `purge.ts` deletes the `players` row last.

**Setters**
- Setters are `setter_staff` rows (`routes/climb.ts:109`), not players. They have no account to show.

**Migrations**
- The highest is `0063_social_indexes.sql`. `0064` is free (`git log --all -- 'apps/worker/migrations/0064*'` is empty).
- Migrations after 0034 are plain SQL files with no journal entry. `migratedDb` in `apps/worker/test/d1.ts` applies every file in order.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| What "private account" covers | **The profile page only.** Others see the name and the follow button. Sessions keep following the per-session switch: a private account's public sessions still show in the feed (Following and Gym views), on session pages, in milestones, as recent senders on a climb page and in friends' grade pushes. The grade badge next to the name in the feed is unchanged. The Settings note says so in plain words (Task 2). | The spec's done-when is about the page. Making the whole account private means touching every reader that goes through `personVisible` and `feedPeople` (17 call sites in 11 files, each adding its own sets to the context), which is a task of its own and belongs in feed files that K10 does not own. | An owner who expects Instagram-style privacy finds the sessions still in the Gym feed. The follow-up is one `privateAccounts` set on `FeedCtx`, filled in `feedPeople` and checked in `personVisible` (owner and followers only). It is its own task, and it should come with follow requests (next row). |
| Follow on a private account | **A plain follow**, no request and no approval. Following a private account shows no more of the page than before (still name only). K9's `follow` item fires as for anyone. | Follow requests need a pending state, an approve/decline screen and a new inbox kind: too much for K10. With a plain follow, letting followers see more would make the switch meaningless (anyone can follow). | A follower who expected to see the pyramid sees only the name. Follow requests later: a `status` column on `follows`, with existing rows as `accepted`. |
| Who may open a page | **The viewer sees the climber's real name** (`feedPeople(...).people.get(id).name !== HIDDEN_NAME`), **and** the climber is not deleted, missing, a character or suspended now (`suspended_until > now`), **and** there is no block either way. Otherwise 404. Your own page always opens. Consequences: a hidden-name (`show_name = 0`) climber's page opens for their crewmates, who see the real name, and for nobody else. A held name's page opens for nobody else. A stranger who followed before the name went hidden gets a 404, even though `personVisible` still shows them the posts as "A climber". | One predicate, shared by the server and the web link (Task 2 links a name exactly when it isn't "A climber"), so a link never leads to a 404 for a reason the viewer could have known. "A climber" stays unlinkable and unopenable. | A crewmate opening a hidden-name crewmate's page sees their climbing. If the owner wants hidden names to have no page at all, add `|| hidden.has(id)` (one line) and drop the link for crewmates. |
| The 404 | One response for every refusal: unknown id, malformed id, character, deleted, suspended, blocked either way, hidden or held: status 404, body `{ "error": "not_found" }`, header `Cache-Control: private, no-store`. The private-account response is a 200 (by design: the name is already public in the feed). | No enumeration oracle on this route. | None new. `POST /api/follows/:id` still accepts a suspended player (existing `canFollow` gap, see Out of scope). |
| What "grade" is | `hardest` and `hardestFlash`: the V number of the hardest real send and the hardest real flash **of the page's own send set** (all gyms, private days removed). The feed's `gradeBadges` (per gym, league config) is not used. | The header and the pyramid can't disagree, and a private day can't leak through the header. No league or game config is read. | The page's "Hardest" can differ from the feed's badge (which is the viewer's home gym, private days included). Acceptable; the badge is a K-later cleanup. |
| Which sends count | Real sends, as every other-viewer reader counts them: `(a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= now) AND NOT_VOID AND a.effective_at <= now`, with `repeat = CASE WHEN REPEAT_LIVE THEN 0 ELSE a.is_repeat END` (a voided unique send hands over to a live repeat). Pyramid ranges and session days use `effective_at` (when it happened). | Same rule as the session page (`scoredOnly: !own`), milestones and the feed. With `GAME_OFF_GYMS = '*'` every live send is `game_off` and counts. A back-dated send at a game-on gym is `stale` and does not count, as in K9. | Your own page (`/climber/<you>`) can show fewer sends than You at a game-on gym. This shows only while some gym has the game on. |
| Private session days | Every send on a day the climber marked private (`privateSessions(db, [id], '0000-01-01')`, matched by `sessionId(userId, slug, localDay(tz)(effective_at))`) is removed **before** the pyramid, the header grades and the sessions list are built. The same holds on your own page. | "The page never reveals private sessions": a V7 sent on a private day must not appear as a pyramid row or as "Hardest V7". One code path for your own page and others' makes your page an honest preview. | None. Your own You still counts private days. |
| Recent sessions | Up to **10** sessions from the last **84 days** (by `effective_at`, as You's sessions list), newest first. Each has `{ id, gym, day, sends, flashes, hardest }` (hardest = the grade label of the highest-graded scored send), all from `groupSessions(rows, { now, scoredOnly: true })` with private days already removed and `scored > 0`. No Respect or comment counts, no walls taken, no XP, no tries. Each row opens `/session/<id>`. | Every listed session passes `openSession` for that viewer (the test checks it), so no row leads to a 404. Counts would need `reactionTallies` and comment filtering per viewer for little value. | A climber with more than 10 sessions in 84 days shows the newest 10 only. Paging later. |
| Response shape | `ClimberProfileSchema`: `{ userId, name, own, privateAccount, followable, following, climbing }`. `climbing` is `null` when `privateAccount && !own`, else `{ hardest, hardestFlash, pyramid: { d30, d90, all }, sessions }`. No `ink`, `grade` badge, `bests`, ascent ids, dates of bests, week runs, follower counts, tries or notes. The schemas are **not** `.strict()` (a phone on an older bundle must still parse a response that gained a field); the worker test asserts the exact key sets instead. | The exact-key test is the leak check: a field added later fails the test, not production. Ink is the map's territory colour (game); the avatar is initials from the name. | Follower and following counts are a later add. |
| Your own page | `GET /api/climbers/<your id>` returns `own: true` and `climbing` even when private. The web page adds one line, "This is how others see your profile.", plus "Others see only your name." when private. Your own name in the feed does not link (it reads "You"). | A way to check the switch. No redirect logic. | None. |
| The setting | `players.private_account integer DEFAULT 0 NOT NULL` (migration `0064`). `POST /api/me/privacy` accepts `{ showName?: boolean, privateAccount?: boolean }`. At least one key must be present, and each present key must be a boolean; otherwise 400 `{ error: 'invalid', field }` (`field` is the first bad key, or `showName` when the body has neither, so the existing 400 test still reads `showName`). `forgetEverywhere` runs only when `showName` is in the body. `MeSchema.privateAccount: z.boolean().default(false)`. | One privacy endpoint; old clients and old tests unchanged. | None. |
| Purge and export | Purge: the column lives on `players` and goes with the row, so `purge.ts` needs no change (the test asserts it). Export: `player.privateAccount` (boolean). | "Purge and export cover any new column." | None. |
| The K9 follow tap | K9's `follow` inbox item and its push open `/climber/<follower>` when the recipient sees the follower's real name, else `/feed` as now. The `follow` derivation in `inbox/items.ts` already has the name from `namesSeenBy`, so this is a one-line change at the url. | K9 recorded this as K10's one-line change. The guard keeps "A climber followed you" from opening a 404. | None. |
| Setter profiles (the fold-in) | **Not built.** Setters are `setter_staff` rows, not players; a setter who climbs has a climber page like anyone. | No account to show, and `apps/web/src/setter/` is off limits. | A "follow a setter" feature needs a setter-to-player link first: its own task. |
| Where names link | The feed only (the spec's done-when): `Who` (session cards), `MilestoneCard`'s header, and each person row in `TogetherCard`. Not `RaidCard` (game), not the Together header (several names in one string), not comments, the climb page's senders, the Following list or the session page header (Out of scope). | Smallest change that meets the done-when. Every link goes through one helper (`PersonName`) in `parts.tsx`. | More links later reuse `PersonName`. |

## Global Constraints

- **Done when** (spec K10): opening a name in the feed shows their profile; a private one shows only the name.
- **Game-free at every gym:** no XP, level, division, tier, trophies, territory, pieces, crown, ink or scout on this page or in its response. Nothing new calls `gameOn` or reads `gymLeague`. It works with `GAME_OFF_GYMS='*'` (sends with `reason = 'game_off'`, `counts_for_territory = 0`) and with the game on.
- 18+ app: no age gate. Plain wording, no "AI one-liners", no "due". The exact strings are in Task 2; use them.
- **Private account:** for everyone but the climber, the response holds only `userId`, `name`, `own`, `privateAccount`, `followable`, `following`, `climbing: null`. The follow button works as a plain follow, and K9's follow item still derives.
- **One 404** (body, status and `Cache-Control: private, no-store`) for unknown, malformed, character, deleted, suspended, blocked either way, and hidden or held names (outside the "sees the real name" rule). Every 200 is `private, no-store` too.
- The page never reveals comment text, notes, tries, private sessions or sends on a private day. Every session it lists opens for that viewer.
- D1: at most 100 bound parameters per statement. The route reads one climber, so no id list exceeds 1. Any list built later goes through `inChunks` / `marks` (`names.ts`). About 11 statements per request after sign-in (`relationsOf` 3; `feedPeople` 5: players, holds, then `playersSeenBy`'s crew, players and holds; players row 1; ascents 1; `privateSessions` 1); write the measured count in the Task 1 commit body.
- Migration `0064_private_account.sql`: one additive `ALTER TABLE players ADD ... DEFAULT 0 NOT NULL`, same style as `0062` (SQLite has no `ADD COLUMN IF NOT EXISTS`; D1's migrations table keeps it from running twice). Remote D1 needs the owner's yes, **before** the worker that reads the column is deployed.
- **Off limits:** `apps/web/src/setter/`, `apps/web/src/design/` (shared tokens, icons, `pill`, the tab bar; importing `pill` is fine, editing is not), and the props of `Switch`, `FollowButton` and `Header`. `Who` may gain one optional `go` prop and nothing else. `ProgressSection`'s rendered output for You must not change.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile`, then `--project=desktop`

## Review Focus

Each item has a test in the owning task; a reviewer should read these first.

1. **Private account leaks through no field** (Task 1). B turns Private account on. B's sends, private days and session rows are seeded with unique marker grades and labels (e.g. `V9`, `"MARK-B"`). Checks:
   - A's `GET /api/climbers/B` has exactly the seven keys (`Object.keys(body).sort()`), `climbing: null`, and the raw body text contains none of the seeded markers. Don't substring-search short words such as `xp` or `ink` in raw bodies: generated ids can contain them; the exact-key check covers field names.
   - The same holds when A follows B, and when A is B's crewmate.
   - B's own GET returns `climbing`.
   - Turning the switch off brings `climbing` back for A.
2. **Blocked both ways** (Task 1). A blocks B gives 404 for A→B and for B→A. B blocks A gives the same. Each body and header is byte-equal to an unknown id's 404. After unblocking, both pages open again (follows stay deleted, as `blocks.ts` does).
3. **Hidden-name players have no page** (Task 1 worker, Task 2 web).
   - Worker: `show_name = 0` gives 404 to a stranger and to a stranger who followed before the switch (whom `personVisible` still lets see the posts). It gives 200 to a crewmate and to self. A moderation hold on B's name gives 404 to everyone else, crewmates included. Deleted, character (`isCharacterId`) and suspended (`suspended_until` in the future) give the same 404; an expired suspension opens again.
   - Web: a feed person named "A climber" renders no link (`data-climber-link` absent).
4. **Game-off gyms** (Task 1). With `GAME_OFF_GYMS='*'`, sends stored as `counts_for_territory = 0, reason = 'game_off'` fill the pyramid, `hardest`, `hardestFlash` and the sessions. With the game on, a `stale` and an `unverified` send are absent, and a `held` send is absent until `hold_until` passes, then present. No response key or value names XP, level, division, tier or ink.
5. **Back-dated and voided sends in the pyramid** (Task 1).
   - A send logged today with `effective_at` 40 days ago appears in `all` and `d90` but not `d30`, and its session is listed on the back-dated day, not today.
   - A send with `effective_at` in the future (clock skew) is absent.
   - Voiding the only send of a climb drops its row and lowers `hardest`.
   - Voiding a unique send that has a live repeat keeps one send of that climb (`REPEAT_LIVE`).
   - A send on a private day (back-dated onto it, or logged on it) is absent from the pyramid, `hardest` and the sessions.

Also checked:
- Every listed session id passes `canOpenSession` for the viewer.
- K9's `follow` item derives when the followee is private, and its url is `/climber/<follower>` (or `/feed` for a hidden follower).
- `POST /api/me/privacy` with `{ privateAccount: 'yes' }` is 400.
- Export carries `privateAccount`.
- `void-audit.test.ts` stays green.

---

### Task 1: The climber read route and the private-account setting (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0064_private_account.sql`
  - `apps/worker/src/routes/climber.ts`
  - `apps/worker/test/climber-route.test.ts`
- Modify:
  - `packages/shared/src/api.ts`: `MeSchema.privateAccount`; new `ClimberSessionSchema`, `ClimberClimbingSchema`, `ClimberProfileSchema` and types, next to `ProgressSchema` (:708), reusing `PyramidSchema`.
  - `apps/worker/src/db/schema.ts`: mirror `privateAccount: integer('private_account').notNull().default(0)` on `players`.
  - `apps/worker/src/index.ts`: `app.route('/api/climbers', climberRoutes)`.
  - `apps/worker/src/routes/privacy.ts`
  - `apps/worker/src/routes/me.ts`: select `private_account`, set `privateAccount`.
  - `apps/worker/src/routes/export.ts`: `player.privateAccount`.
  - `apps/worker/src/inbox/items.ts`: follow url only.
- Test:
  - new `climber-route.test.ts`
  - extend `privacy-route.test.ts`, `me-route.test.ts`, `export-route.test.ts`, `purge.test.ts`, `inbox-social.test.ts`, `packages/shared/src/api.test.ts`
- Type ripple: `Me` gains a required output key (`privateAccount`). Grep for typed `Me` literals: `grep -rn "showName:" apps packages --include=*.ts --include=*.tsx | grep -v node_modules`. With `.default(false)`, untyped e2e mocks still parse.

**Interfaces:**
- Migration:
  ```sql
  -- K10: private account. When on, other climbers see only the name on the climber page. Off by default.
  ALTER TABLE `players` ADD `private_account` integer DEFAULT 0 NOT NULL;
  ```
- Shared (exact):
  ```ts
  /** One session on a climber page: `id` is the session id (`sessionPath(id)` opens it); `hardest` the top grade label. */
  export const ClimberSessionSchema = z.object({
    id: z.string(), gym: z.custom<GymSlug>(isGymSlug), day: z.string(),
    sends: z.number().int(), flashes: z.number().int(), hardest: z.string().nullable(),
  });
  export const ClimberClimbingSchema = z.object({
    hardest: z.number().int().nullable(), hardestFlash: z.number().int().nullable(),
    pyramid: z.object({ d30: PyramidSchema, d90: PyramidSchema, all: PyramidSchema }),
    sessions: z.array(ClimberSessionSchema),
  });
  /** GET /api/climbers/:id. `climbing` is null for someone else's private account. */
  export const ClimberProfileSchema = z.object({
    userId: z.string(), name: z.string(), own: z.boolean(), privateAccount: z.boolean(),
    followable: z.boolean(), following: z.boolean(), climbing: ClimberClimbingSchema.nullable(),
  });
  export type ClimberSession = z.infer<typeof ClimberSessionSchema>;
  export type ClimberProfile = z.infer<typeof ClimberProfileSchema>;
  ```
  `MeSchema` gains `privateAccount: z.boolean().default(false)` with a doc comment: "true: other climbers see only the name on the climber page."
- `routes/climber.ts`:
  - `export async function openClimber(db, viewerId, targetId, now): Promise<{ name; own; privateAccount; followable; following } | null>`:
    1. `own = targetId === viewerId`.
    2. If `isCharacterId(targetId)`, return null.
    3. Read `SELECT show_name, deleted_at, is_character, suspended_until, private_account FROM players WHERE id = ?`. Missing, deleted or character → null. `suspended_until > now` and not `own` → null.
    4. `rel = await relationsOf(db, viewerId)`; `{ people, gone } = await feedPeople(db, rel, [targetId])`; `person = people.get(targetId)!`.
    5. If not `own` and (`gone.has(targetId)` or `rel.blocked.has(targetId)` or `person.name === HIDDEN_NAME`), return null.
    6. Return `{ name: person.name, own, privateAccount: row.private_account === 1, followable: person.followable, following: person.following }`. `HIDDEN_NAME` comes from `names.ts`.
  - `export async function climbingOf(db, userId, now): Promise<ClimberClimbing>`:
    1. Read the sends:
       ```sql
       SELECT ${SEND_COLUMNS}, a.climb_id AS climbId, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat ${SEND_FROM}
       WHERE a.user_id = ? AND a.effective_at <= ? AND (a.counts_for_territory = 1 OR a.reason = 'game_off')
         AND (a.hold_until IS NULL OR a.hold_until <= ?)
       ```
       `SEND_COLUMNS` and `SEND_FROM` are exported from `feed/sessions.ts`; `SEND_FROM` carries `NOT_VOID`.
    2. Read `priv = privateSessions(db, [userId], '0000-01-01')`.
    3. Keep the rows with `isGymSlug(slug)` whose `sessionId(userId, slug, localDay(tz)(at))` is not in `priv` (`localDay` from `sessionGroups.ts`).
    4. Pyramid: `const p = progressOf(kept.map(toProgressRow), now, FALLBACK_TZ)`. Take `p.pyramid`, `p.bests.hardestSend?.value ?? null` and `p.bests.hardestFlash?.value ?? null`. Never pass `bests` on.
    5. Sessions: `groupSessions(kept.filter(r => r.at > now - 84 * DAY_MS), { now, scoredOnly: true }).filter(s => s.scored > 0).slice(0, 10)`. For each, `id: sessionId(userId, s.gym, s.day)`; `hardest` is the label of the scored climb with the highest `gradeNum` (null if none graded).
  - Route `GET /:id`:
    - `requirePlayer`, then `c.header('Cache-Control', 'private, no-store')`.
    - `open = await openClimber(...)`. On null, return `notFound()` (copy `sessionDetail.ts`'s helper: `Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })`).
    - Otherwise `climbing = open.privateAccount && !open.own ? null : await climbingOf(...)`.
    - Return `{ userId: id, ...open, climbing } satisfies ClimberProfile`.
    - The file must contain `REPEAT_LIVE` (it does), so `void-audit.test.ts` sees it as decided.
- `routes/privacy.ts` `POST /privacy`:
  ```ts
  const body = (await c.req.json().catch(() => null)) as { showName?: unknown; privateAccount?: unknown } | null;
  const has = (k: 'showName' | 'privateAccount') => body != null && k in body;
  if (!has('showName') && !has('privateAccount')) return c.json({ error: 'invalid', field: 'showName' }, 400);
  for (const k of ['showName', 'privateAccount'] as const) if (has(k) && typeof body![k] !== 'boolean') return c.json({ error: 'invalid', field: k }, 400);
  ```
  Then one `UPDATE players SET ... WHERE id = ?` per present key (in a `db.batch`). `forgetEverywhere` only when `has('showName')`.
- `inbox/items.ts` (K9's `follows` map, :251-260): replace `url: '/feed'` with `url: names.get(r.follower_id) === HIDDEN_NAME ? '/feed' : `/climber/${encodeURIComponent(r.follower_id)}``. `names` is the `namesSeenBy` map the derivation already uses for the title; import `HIDDEN_NAME` from `../names`. Nothing else in the file changes.

- [ ] **Step 1: Failing tests (RED).** `climber-route.test.ts`: copy the setup of `session-detail-route.test.ts` (`fixture()`, the fake `GYM_ROOM`, `call`, `player`, `climb`, `send` with `eff`, `counts`, `reason`). Add helpers `privateDay(user, day)` (insert into `session_privacy`), `block(a, b)`, `hold(user)` (insert into `moderation_holds`), `voidSend(id)` (insert into `ascent_voids`), and `follow(a, b)` through the route.
  - Review Focus 1-5, each as written above.
  - A plain page: name, `own: false`, `privateAccount: false`, `followable: true`, `following: false`; pyramid rows and `hardest` match the seeded sends; `hardestFlash` is the best flash; sessions newest first, at most 10, none older than 84 days. `ClimberProfileSchema.parse(body)` succeeds.
  - Every listed session id parses (`parseSessionId`) and `canOpenSession(db, viewer, target, NOW)` is non-null for it.
  - `following: true` after A follows B; `followable: false` after (as `feedPeople`).
  - Statement count: wrap `f.env.DB.prepare` with a counter around one GET, record the measured number (it includes `requirePlayer`'s own lookups) in the commit body, and assert it stays at most that number plus 2, so a per-session query added later fails.
  - `privacy-route.test.ts`:
    - `{ privateAccount: true }` alone is 200 and sets the column, and `GET /api/me` reads `privateAccount: true`;
    - `{ privateAccount: 'yes' }` is 400 with `field: 'privateAccount'`;
    - `{}` is 400 with `field: 'showName'`;
    - `{ showName: false, privateAccount: true }` sets both;
    - the existing showName tests pass unchanged.
  - `export-route.test.ts`: `player.privateAccount` is `true` after the switch.
  - `purge.test.ts`: a purged private account leaves no `players` row (assert the id is gone).
  - `inbox-social.test.ts`:
    - the `follow` item's `url` is `/climber/<follower id>` for a shown follower and `/feed` for a hidden one;
    - a follow of a private account still yields the item.
  - `api.test.ts`: `MeSchema` without `privateAccount` parses to `false`; `ClimberProfileSchema` parses a private body (`climbing: null`) and a shown one, and strips (does not reject) an unknown extra key.
- [ ] **Step 2: Run, confirm RED for the right reasons** (no route, no column): `npx vitest run --root apps/worker --maxWorkers=2 test/climber-route.test.ts test/privacy-route.test.ts test/inbox-social.test.ts`.
- [ ] **Step 3: Implement.** Write the migration, the schema mirror, the shared schemas, the route and its mount, the privacy body, `me.ts`, export, and the inbox url.
- [ ] **Step 4: Full worker suite, shared suite, `npm run typecheck`: green.**
  - `void-audit.test.ts`, `session-detail-route.test.ts`, `feed-*.test.ts`, `follows-route.test.ts` and `progress*.test.ts` pass unchanged.
  - K9 expectations of the follow url `/feed` change to `/climber/<follower id>` for a shown follower: in `inbox-social.test.ts`, `inbox-route.test.ts` (`href`) and `push-sweep.test.ts`, wherever they assert it. Change only those lines.
- [ ] **Step 5: Commit** `feat(climbers): climber page read and the private-account setting (K10)`. Put the statement count in the body.

---

### Task 2: The climber page, feed names as links, the Settings switch (web)

**Files:**
- Create:
  - `apps/web/src/climber/api.ts`
  - `apps/web/src/climber/useClimber.ts`
  - `apps/web/src/climber/ClimberScreen.tsx`
  - `apps/web/src/climber/ClimberScreen.test.tsx`
- Modify:
  - `apps/web/src/router.tsx`: one route.
  - `apps/web/src/profile/progress/ProgressSection.tsx`: extract and export `PyramidTabs`. You's output stays the same.
  - `apps/web/src/feed/cards/parts.tsx`: new `PersonName`; `Who` uses it.
  - `apps/web/src/feed/cards/MilestoneCard.tsx`, `apps/web/src/feed/cards/TogetherCard.tsx`: take an optional `go` prop and use `PersonName` for the person's name.
  - `apps/web/src/feed/cards/SessionCard.tsx`: pass its existing `go` to `Who`.
  - `apps/web/src/screens/Feed.tsx`: `Card` passes `go` to `MilestoneCard` and `TogetherCard` (it already passes it to `SessionCard` and `RaidCard`).
  - `apps/web/src/safety/api.ts`: `postPrivateAccount`.
  - `apps/web/src/screens/Settings.tsx`: the switch.
- Test:
  - new `ClimberScreen.test.tsx`
  - extend `apps/web/src/feed/feed.test.tsx` (links)

**Interfaces:**
- `climber/api.ts`:
  - `fetchClimber(id): Promise<ClimberProfile | null>`: `GET /api/climbers/${encodeURIComponent(id)}`, `credentials: 'same-origin'`. A 404 returns `null`; any other non-OK response throws. The body is parsed with `ClimberProfileSchema` (dynamic `import('@vekt/shared')` as `useProgress` does).
  - `climberKey = (id: string) => ['climber', id] as const`.
- `useClimber(id)`: `useQuery({ queryKey: climberKey(id), queryFn, retry: false, staleTime: 30_000 })`.
- `ProgressSection.tsx`:
  - Export `PyramidTabs({ pyramid }: { pyramid: Progress['pyramid'] })`: today's range tablist (default `d90`) plus `PyramidView`, with the per-range empty lines from `RANGES`.
  - `ProgressSection` renders `<PyramidTabs pyramid={data.pyramid} />` where it rendered the tablist and the view. Its loading, error and "No sends yet. Log a climb and your pyramid starts here." branches stay in `ProgressSection`.
  - Check: You at 390 px looks identical before and after (screenshot both).
- `ClimberScreen.tsx`: `ClimberView({ state, onRetry })` is route-free (tests render it). `ClimberScreen` is the route (`useParams({ from: '/climber/$id' })`). It uses `Frame` and page padding as `SessionPage` does (read it; add no new layout style). States and exact strings:
  - Loading: `Loading.` (`aria-busy="true"`, muted).
  - 404 (`null`):
    - `<p data-climber-missing>`: `This climber isn't available.`
    - a link `Back to Feed` → `/feed`, styled like the session page's missing state.
  - Error: `Couldn't load this climber.` and a `Retry` button (min-h-11).
  - Always shown at the top:
    - the 64 px initials avatar (reuse `Avatar` from `feed/cards/parts.tsx` with `size={64}`);
    - the name (`text-[22px] font-semibold`);
    - `FollowToggle` when `!own` and (`followable || following`).
  - Private (`climbing === null`): one muted line `This account is private.` Nothing else.
  - Own: one muted line `This is how others see your profile.`, plus `Others see only your name.` when `privateAccount`.
  - Shown (`climbing` not null):
    - Header stats in the `Stats` style (label over number): `Hardest` → `V{n}` or `–`; `Best flash` → `V{n}` or `–`.
    - Section `Grade pyramid` → `<PyramidTabs pyramid={climbing.pyramid} />`, or `No sends to show yet.` when `pyramid.all.sends === 0`.
    - Section `Recent sessions`. Each row is an `<a href={sessionPath(s.id)}>` with `router.navigate` on a plain click, as `SessionCard` does, `min-h-14`, `data-climber-session={s.id}`:
      - first line: `{weekday}, {Mon D} · {gym name}` (reuse `weekday` and `gymName` from `parts.tsx`; the short date as `shortDate` in `map/territoryCopy.ts`, or `Intl` with `timeZone: 'UTC'` on the day string);
      - second line, muted: `{n} send(s) · Hardest {label}`, or `{n} send(s)` when `hardest` is null.
    - Empty: `No public sessions in the last 12 weeks.`
    - Section headers use the Strava-pass section style from `ProgressSection` (`border-t-8 border-tile`, 15/600 title).
  - No XP, level, division, ink, trophies, crew or helix on this page.
- `FollowToggle({ id, following })` (in `ClimberScreen.tsx`):
  - When not following: `Follow`, the `pill` class from `design/pill`.
  - When following: `Following`, same pill with `aria-pressed="true"`.
  - Tapping calls `follow` or `unfollow` from `feed/api.ts`, then invalidates `climberKey(id)` and `['feed']` (which covers `FOLLOWING_KEY`).
  - It is optimistic and reverts on failure with `Couldn't save. Try again.` in a `role="alert"` line. Busy disables it.
- `parts.tsx` (the feed is router-free: `FeedList` and its tests render cards without a router, and links go through `go`, as `SessionCard`'s `<a href>` does; a TanStack `<Link>` here would throw in every card test):
  ```tsx
  export const climberPath = (id: string) => `/climber/${encodeURIComponent(id)}`;
  /** Whether a feed person has a page to open: not you, not "A climber" (Rulings: no page). */
  export const opensPage = (person: FeedPerson, you: boolean) => !you && person.name !== HIDDEN_NAME;
  /** A person's name in a feed card: a link to their climber page when `opensPage` and `go` is given, plain text otherwise. */
  export function PersonName({ person, you, go }: { person: FeedPerson; you: boolean; go?: (href: string) => void }) { ... }
  /** The same, around the avatar: a 40 px tap target that doesn't get clipped. */
  export function PersonAvatarLink({ person, you, go, children }: { person: FeedPerson; you: boolean; go?: (href: string) => void; children: ReactNode }) { ... }
  ```
  - `PersonName` renders `You` (no link) for you and plain text for `HIDDEN_NAME` or when `go` is absent.
  - Otherwise it renders `<a href={climberPath(id)} data-climber-link={id}>` with the click handler `SessionCard` uses (modifier keys and middle click fall through; a plain click calls `e.preventDefault(); go(href)`). Styling: `text-fg hover:underline` and a visible focus ring (`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg`).
  - No `after:` hit-area trick on the name: `Header` puts the name inside a `truncate` (overflow hidden) span, which would clip it. The tap target is the avatar link (40 px) plus the name line beside it.
  - `PersonAvatarLink` wraps the avatar in the same `<a>`, with `tabIndex={-1}` and `aria-hidden="true"` (one tab stop per person, the name), or returns `children` unchanged when there is no page.
  - `Who` gains an optional `go` prop and passes `avatar={<PersonAvatarLink ...><Avatar .../></PersonAvatarLink>}` and `name={<PersonName ... />}`. `Header`'s props are unchanged (`avatar` and `name` are already `ReactNode`). `MilestoneCard`'s `Header` call and `TogetherCard`'s per-row avatar and name use the same two helpers with the `go` they now receive. `RaidCard` and the Together header string are not changed.
- `safety/api.ts`: `postPrivateAccount(on: boolean)` posts `{ privateAccount: on }` to `/api/me/privacy` (same fetch and error handling as `postPrivacy`).
- `Settings.tsx`:
  - Under `PrivacyToggle`, add a second switch with the same markup and behaviour (optimistic, `useRefreshMe`, revert and `Couldn’t save. Try again.`).
  - Factor the shared markup into one local `PrivacySwitch({ id, label, note, value, save })` used by both, so the existing "Show my name to everyone" row renders exactly as before (`privacy.spec.ts` and `settings.spec.ts` are the check).
  - New row:
    - label: `Private account`
    - note: `Others see only your name on your profile. Your sessions still show in the feed; to hide one, make that session private.`
  - `MeSchema.privateAccount` feeds `value`.

- [ ] **Step 1: Failing tests (RED).**
  - `ClimberScreen.test.tsx` (`renderToStaticMarkup`, `vi.mock` of `./useClimber`, `../session` and the router as `SessionPage.test.tsx` does):
    - each state's exact strings;
    - a private profile renders the name and `This account is private.` and no `data-pyramid`, `Hardest`, `Recent sessions` or `data-climber-session`;
    - an own private profile renders the climbing plus both own lines;
    - session rows link to `/session/<encoded id>`;
    - `FollowToggle` reads `Following` with `aria-pressed="true"` when following;
    - no `XP`, `Level` or `Division` in the visible text (strip tags first, as `SessionPage.test.tsx`'s `text()` does; raw markup holds class names such as `shrink-0`).
  - `feed.test.tsx`: a session card for a shown person has `data-climber-link` with href `/climber/<id>`; the same card for "A climber" and for your own session has none; a milestone card and a together row link likewise.
- [ ] **Step 2: Run, confirm RED** (`npx vitest run --root apps/web src/climber src/feed`), then build.
- [ ] **Step 3: Web suite and `npm run typecheck`: green.** `git diff --stat` shows nothing under `apps/web/src/setter/` or `apps/web/src/design/`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md verification rule):
  - `preview_start` the local app with the local worker and D1, with migration 0064 applied locally only.
  - Signed in, open Feed, tap a climber's name, and see the page at 390 px and desktop.
  - Turn on Private account in Settings, reload, and see the switch kept.
  - You looks unchanged (screenshot it next to a pre-change one).
  - Console clean.
  - Task 3 does the two-player click-through.
- [ ] **Step 5: Commit** `feat(climbers): climber page, names in the feed open it, private-account switch (K10)`.

---

### Task 3: End to end, the check a climber would do, STATUS

**Files:**
- Create: `apps/web/e2e/climber.spec.ts`
- Modify: `docs/STATUS.md`. Also the e2e mocks of `GET /api/me`, only if a typed helper needs `privateAccount` (untyped literals parse with the default).

**Interfaces:**
- Consumes: Tasks 1 and 2.

- [ ] **Step 1: e2e** (`climber.spec.ts`, mocked API in the style of `sessions.spec.ts` / `person-menu.spec.ts`). The feed payload holds a session card by "Lena" (`u7`), one by "A climber" (`u8`), and your own card.
  - Tap `Lena` and land on `/climber/u7`, showing `Hardest V6`, the pyramid and two session rows. Tapping a row opens `/session/...`.
  - `u8`'s name is not a link (`data-climber-link` count 0 in that card).
  - Your own card's `You` is not a link.
  - `/climber/u9` mocked as 404 shows `This climber isn't available.` and `Back to Feed`.
  - A private mock (`climbing: null`) shows the name, `This account is private.` and `Follow`. Tapping `Follow` posts to `/api/follows/u10` and the button reads `Following`. A mocked 500 flips it back and shows `Couldn't save. Try again.`
  - Settings → Privacy shows `Private account` and its note. Tapping it posts `{ privateAccount: true }`.
  - No console errors.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/climber.spec.ts --project=mobile`, then `--project=desktop`: green.
  - Then the sweep: worker, shared and web suites, `npm run typecheck`.
  - Then the e2e specs that read the feed, `me` or Settings: `sessions.spec.ts`, `crew.spec.ts`, `person-menu.spec.ts`, `privacy.spec.ts`, `settings.spec.ts`, `profile.spec.ts`, `inbox.spec.ts`, `shell.spec.ts`.
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md).** `preview_start` the local app with the local worker and D1 (migration 0064 applied locally only). Sign in as two local test players (preview sign-in; values from the project's own seed or fixtures, never real credentials).
  - As B, log three sends today and one back-dated to last week, and make one other day private.
  - As A, open Feed and tap B's name. Check:
    - the pyramid matches B's public sends;
    - the private day is absent;
    - the back-dated send sits in last week's session;
    - Follow works.
  - As B, turn on Private account.
  - As A, reload B's page: only the name and `Following` remain.
  - As B, open the inbox: "A followed you". Tapping it opens A's page.
  - As B, turn the switch off again.
  - Do all of this at 390 px and desktop, and in the Android emulator if it is available (as K9 did). Console clean.
  - Screenshots:
    - B's page as A at 390 px and desktop;
    - B's private page as A at 390 px;
    - Settings → Privacy with the new switch at 390 px;
    - You at 390 px (unchanged).
- [ ] **Step 4: STATUS row** under K9, same format.
  - Description: "K10 climber profiles: tap a name in the feed to open `/climber/$id` with hardest send, best flash, the grade pyramid and the last 10 public sessions (real sends only, private days left out), and Follow / Following; a Private account switch in Settings → Privacy cuts the page to the name and follow button for others (sessions still follow the per-session switch); hidden names, blocks either way, deleted and suspended players all get the same 404; a follow notification now opens the follower's page (`docs/superpowers/plans/2026-12-10-k10-climber-profiles.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop. Not pushed. Migration 0064 is local only: remote D1 needs the owner's yes, and must be applied BEFORE the worker is deployed (`GET /api/me` reads the column)."
- [ ] **Step 5: Commit** `test(climbers): climber page end to end, status (K10)`.

## Out of scope

- A private account hiding sessions from the feed (Following and Gym), session pages, milestones, climb-page senders, friends' grade pushes or the feed's grade badge (Rulings, first row).
- Follow requests and approval.
- Follower and following counts.
- Profile photos.
- Links from comments, the climb page's recent senders, the Following list, the session page header, the Together header and `RaidCard`.
- Setter profiles (setters are not players).
- Adding the suspended check to `canFollow` (an existing gap: `POST /api/follows/:id` accepts a suspended player while the page 404s; one line in `feed/audience.ts`, left for the owner).
- Paging past 10 sessions.
- Ropes grades on the page (K12).
- Any remote migration, push or deploy (the owner's yes).
