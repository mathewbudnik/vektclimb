# Back-end speed and cost: audit notes (2026-12-21)

Reader: be-perf. Read-only. Checkout: `.claude/worktrees/audit-1221` (main at 9833906f).
Nothing was run: no dev server, no tests, no wrangler, no EXPLAIN. Query counts are from reading the code; where a
claim depends on how SQLite plans a query it says "likely" and names the check to run.

Platform facts used (Cloudflare docs, looked up 2026-12-21):
- Workers static assets are served `Cache-Control: public, max-age=0, must-revalidate` unless a `_headers` file says otherwise.
- Subrequests per invocation (D1 calls count): 10,000 by default on Workers Paid; 1,000 to Cloudflare services on Free.
- D1: Free = 5 million rows read per day, then queries fail until midnight UTC; Paid = 25 billion per month included.
- I do not know which plan the account is on. Every "rows read" number below matters much more on Free.

## 1. What the app calls when it opens

### Climber map (`/`, signed in, Silver Street, game on)

Started before the JS loads (`apps/web/index.html:23-41`): `/api/me?gym=`, `/api/gyms/:slug`, `/api/gyms/:slug/state`.
Then from `apps/web/src/screens/Map.tsx:114-121` and the HUD: WebSocket `/api/gyms/:slug/live`, `/api/me/sent`,
`/api/crews/mine` (if in a crew), `/api/reports/mine`, `/api/me/weeks` (TodayCapsule), `/api/me/inbox` (bell),
push key/prefs. Opening the layers menu adds `/popularity`, `/friends-tonight`, `/api/me/projects`.

Every signed-in request first pays the session check: `getAuth(c).api.getSession` (Better Auth reads the session and
the user: 2 D1 queries, no cookie cache configured, `apps/worker/src/auth.ts:164-226`) plus one `players` read
(`auth.ts:258-266`) = 3 D1 queries, and a new `betterAuth(...)` instance is built per request (`auth.ts:244-251`).

| Endpoint | D1 queries per request (incl. auth) | Query in a loop | Indexes | Payload drivers | Cache header | Repeated work |
|---|---|---|---|---|---|---|
| `GET /api/gyms/:slug` (`routes/gym.ts:335-353`) | ~16 signed in, ~12 signed out: gym row, session (2), ensureBounties (gymLeague, voidGone, "has week" = 3), walls, climbs, viewer scouting (2), loadBounties (gymLeague again, bounties, ledger), hidden grades, pending sets, open jobs | none; climbs SQL has 2 correlated subqueries per climb (moderation_holds PK, climb_scouts unique index: both indexed) | `xp_ledger` has no index for the bounty-ledger read (see be-perf-1) | ~110 KB JSON / ~16 KB gzip for 25 walls + 319 climbs (measured on `apps/web/e2e/fixtures/sst-gym.json`); `iso` 21 KB + `prism` 17 KB are derived geometry | `public, max-age=60` signed out (browser only: no edge cache), `private, no-store` signed in | gym row read 3 times; `joinSeams` + `buildIsoPrism` for every wall on every request; `ensureBounties` (also run by the cron every 10 min) on every read |
| `GET /api/gyms/:slug/state` (`gym.ts:487-496`) | 1 + a Durable Object call (in-memory) | no | ok | layers + territory + crew map | `no-store` | fetched AND sent again as the WebSocket's first message on every open |
| `GET /api/me` (`routes/me.ts:34-108`) | ~14: auth 3, gym, 6 in parallel, gymLeague, gradeBadges (2), seen | no | ok | small | `no-store` | 5 sequential round trips; gym row + config read twice |
| `GET /api/me/sent` (`routes/sent.ts`) | 4 | no | ok (`ascents_user_idx`) | ids | `private, no-store` | - |
| `GET /api/me/weeks` (`routes/weeks.ts:14-43`) | 3 + 3 + spray | no | ok | 12 weeks | `private, no-store` | reads every ascent and spray send the player ever logged, each time (be-perf-9) |
| `GET /api/me/inbox` (`routes/inbox.ts`, `inbox/items.ts:286-449`) | ~25-30: auth 3, gym, seen, prefs, 6 item queries, wall+region names for every gym (1 + 2 per gym = 7), social batch (5), friend grades (~9 when on), names, plus a DO call per gym with a lost wall | no | ok | max 50 items | `private, no-store` | unit names for all three gyms rebuilt per request |
| `GET /api/gyms/:slug/popularity` | 3 | no | `ascents_gym_logged_idx` used | counts | `public, max-age=60` | client sends `cache: 'no-cache'` (`map/usePopularity.ts:8`), so the 60 s is never used |
| `GET /api/gyms/:slug/friends-tonight`, `/crew-tonight` | 3 auth + 4-6 | chunks of 80 authors | ok | counts | `private, no-store` | - |
| `GET /api/climbs/:id` (`routes/climb.ts:67-150`) | ~9 signed out, ~20 signed in | no | ok | small | `private, no-store` | hidden-grade + hide-setters each read `setter_gyms` |
| `POST /api/log` (`routes/log.ts:526-587`, `processLog`) | ~25 sequential for one send: auth 3, gym, rate limit (2), dedupe, grades of sets, placement, climbs, grades of sets, prior sends, placement window, hourly cap, visit, tries, batch, DO applyAscents, capture pay, losers, fresh progress, bounty claim (3-5) | yes: `triesBefore` per send (`log.ts:364`), `claimClimbBounties` 3-5 per send (`bounties.ts:189-221`), `applyFreshProgress` per wall, `heldSince` per take | `xp_ledger.ref_id` not indexed (be-perf-1) | small | `no-store` | everything after the batch is awaited before the tick answers |
| `GET /api/me/sessions` (`routes/sessions.ts:33-113`) | ~10 | no | correlated `xp_ledger ... ref_id = a.id` per ascent, not indexed (be-perf-1) | 12 weeks | `private, no-store` | - |

### Setter side (`/setter`)

| Endpoint | D1 queries | Poll | Notes |
|---|---|---|---|
| `GET /api/setter/gyms/:slug/day/:date` (`setter/day.ts:196-205`, `loadDayChecked` 49-160) | ~20-22, all sequential | every 4 s while visible (`apps/web/src/setter/api.ts:130`) | builds the whole day, then compares `rev` and answers 204 (be-perf-3) |
| `GET /api/setter/walls/:id` | not counted | every 10 s (`api.ts:156`) | same rev-then-204 shape |
| `GET /api/setter/gyms/:slug/floor` (`setter/floor.ts:21-89`) | ~7 | every 30 s (`api.ts:265`) | no rev: re-sends every wall outline, zone, parts, floor lines and pads each time (be-perf-12) |
| `GET /api/setter/gyms/:slug` (`setter/gym.ts:33-62`) | ~9 | once | fine |
| `requireStaff` (`setter/access.ts:48-60`) | session 2 + staff 1 (+1 gym) | every call | same uncached session cost |

## 2. Scheduled work

`wrangler.jsonc` triggers: `*/10 * * * *` (main) and `5,35 * * * *` (Plastic sync, one gym per run, so each gym every 90 min).

Main tick (`apps/worker/src/index.ts:201-264`), in order, all in one invocation:
1. per game-on gym: `ensureBounties` + `ensureWeek` (about 6 queries when nothing is due).
2. `runCharacters`: 6 queries + a DO call per gym with characters on; a rebuild when a character sends.
3. `lockDueScouts` (`scout.ts:51-71`): one join over every unlocked climb that has a scout, in every gym and every past set, each tick. Climbs with 1-2 scouts on ended sets never lock, so they are re-read forever (low).
4. `purgeDeleted`, `sweepBeta`: bounded at 50 per run. Fine.
5. `pushSweep` (`push/sweep.ts:66-80`, `sweepPlayer` 160-294): for every player with a device, runs the full inbox build. See be-perf-2.
6. `makeDueRuns`, `pruneExportRequests`: small.

GymRoom alarm (`gym-room.ts:827-868`): every 15 minutes per room, forever. Each run: 2 scans of the gym's ascents for holds that came due, then `recompute(true)` = `loadContext` (7 queries: walls, regions, live sets, climbs, live-set ascents, character sends) + the whole `crew_members` table + crew names + storage writes. See be-perf-7 and be-perf-8.

Plastic sync (`sync/scheduled.ts:117-182`, `plastic/client.ts`): one `wallsForGym` request per turn; a full read (1 map + 1 per wall set + 3, with a 300 ms gap, roughly 30-40 requests and 10-15 s) only when the fingerprint changed, a strip is pending, or 6 hours passed. Read-only documents only. Bearer cached in KV for 50 minutes. This is economical. Gaps: no timeout on any request (be-perf-6); `sync_runs` rows are never pruned (about 4 per gym per day, small).

## 3. Findings

### be-perf-1 (medium, defect, S): `xp_ledger` has no index on `ref_id`, and hot paths look rows up by it
`apps/worker/src/db/schema.ts:386` defines only `xp_ledger_user_idx (user_id)` and `xp_ledger_gym_time_idx (gym_id, created_at)`; no migration adds another.
Lookups by `ref_id`:
- `routes/gym.ts:193-200` (every `GET /api/gyms/:slug`, signed in or not): `WHERE gym_id = ? AND kind = 'bounty' AND ... ref_id IN (this week's bounties)`. The only usable index is the gym prefix, so it walks every ledger row the gym has ever had to find about a dozen.
- `routes/log.ts:130` (capture XP insert), `log.ts:215` (replayed sends), `log.ts:253` (prior sends of the climb), `routes/sessions.ts:48` (one subquery per ascent in the You tab), `routes/scout.ts:101`: `ref_id = ?` with no index. SQLite either scans the table per lookup or builds a throwaway index per statement; both read the whole table.
Scenario: after a season the ledger holds ~100k rows for Silver Street (one per first send, plus bounty, podium, hold rows). Each map open reads all of them; each logged repeat and each You-tab open reads the whole table. Slower every week, and on the Free plan this alone can spend the 5M rows/day.
Fix: migration `CREATE INDEX xp_ledger_ref_idx ON xp_ledger (ref_id)` (and add it to `schema.ts`). Needs the owner's yes to apply remotely. Check before and after with `EXPLAIN QUERY PLAN` on the `gym.ts` ledger query.

### be-perf-2 (medium, defect, M): the push sweep rebuilds every device-holder's inbox every 10 minutes
`apps/worker/src/push/sweep.ts:121-133` loops every player with a push device and `sweepPlayer` (160-294) calls `inboxItems` with all social kinds on (`sweep.ts:171-187`): 6 item queries + a 5-statement batch + friend grades ("about nine queries" per the comment at 184) + names + `push_sent` read. Roughly 20-30 D1 queries per player per tick, sequential, whether or not anything happened.
Scenario: 300 climbers with notifications on = 6,000-9,000 D1 queries per tick, 144 ticks a day (about 1 million queries a day), close to the 10,000 subrequests-per-invocation default on Paid and far past the 1,000 on Free. When the cap is hit the players sorted last (`ORDER BY p.id`) never get pushes, and the steps after it in the same tick (`makeDueRuns`, `pruneExportRequests`) fail too.
Fix: first find who has anything new since the last tick with a handful of set-based queries (new `layer_events`, new sets ready, comments/reactions/follows created since `now - LOOKBACK`), then run `sweepPlayer` only for those players. Smaller step: move `pushSweep` to its own cron trigger so it cannot starve the other steps.

### be-perf-3 (medium, defect, M): the setter board poll does ~20 D1 queries every 4 seconds to answer "nothing changed"
`apps/web/src/setter/api.ts:124-132` polls `GET /api/setter/gyms/:slug/day/:date` every 4 s. `apps/worker/src/setter/day.ts:196-205` builds the full day (`loadDayChecked`, 49-160: walls, sets, all pending/current climbs, stretches, colors, clashes, staff, wall settings, gym slug, stale weeks, rope turnover, targets, max live grade, blends, unread) one query after another, then compares the `rev` and returns 204.
Scenario: six setters with the board open on a setting day = 90 polls a minute = ~1,900 D1 queries a minute and each poll re-reads every climb of every pending and current set. Each poll is also ~20 sequential round trips, so the 204 itself is slow.
Fix: answer the rev check from two or three cheap reads (count/sum(version)/max(updated_at) over the gym's pending+current `setter_climbs`, stretches count, a gym settings stamp, unread) and build the day only when it moved; run the independent reads with `Promise.all` or one `db.batch`.

### be-perf-4 (medium, defect, S): hashed JS/CSS files are re-checked with the server on every open
No `_headers` file exists in `apps/web/public` (or anywhere in the repo), and `apps/worker/wrangler.jsonc:7-11` serves `../web/dist` as static assets. Cloudflare's default for those is `Cache-Control: public, max-age=0, must-revalidate`.
Scenario: every open of vektclimb.com in a browser or installed PWA sends a conditional request for each `/assets/*-<hash>.js|css` chunk and waits for a 304 before using it, on gym Wi-Fi or cellular. Not verified against the live site (no network calls allowed): confirm with the response headers of one `/assets/` file.
Fix: add `apps/web/public/_headers` with `/assets/*` -> `Cache-Control: public, max-age=31536000, immutable`. `index.html` keeps the default. The native shells load bundled files and are not affected.

### be-perf-5 (medium, defect, M): `GET /api/gyms/:slug` does 12-16 D1 queries and rebuilds geometry on every map open
`apps/worker/src/routes/gym.ts:335-353` + `loadGymPayload` (247-324). Details in the table above. Specific waste:
- `ensureBounties` (3 queries, `bounties.ts:145-173`) runs on every read although the 10-minute cron runs the same thing (`index.ts:219`).
- the gym row is read by `gymBySlug`, then twice more by `gymLeague` (`league.ts:16-21`), and `hiddenGradeSets` joins it again.
- `joinSeams` and `buildIsoPrism` run for every wall per request; outlines only change when an admin edits a wall.
- signed-out responses are `public, max-age=60` but nothing caches them at the edge, so each anonymous open still runs it all.
Scenario: every app open and every refetch (see be-perf-10) pays the full cost; it is the largest single read the climber app makes.
Fix: drop `ensureBounties` from the read (the cron and `/league` already do it), pass the loaded gym row into the bounty/league helpers, and cache the viewer-independent part (walls + climbs + config) for 30-60 s (Cache API or Workers Caching) with the viewer's scouting flags and bounty claims merged on top or fetched separately.

### be-perf-6 (medium, defect, S): no timeout on any outbound request
`apps/worker/src/plastic/client.ts:39` and `:54` (Plastic token refresh and GraphQL), `apps/worker/src/push/webpush.ts` `sendPush` (the `fetch(sub.endpoint ...)` call), `apps/worker/src/push/apns.ts` `sendApns`, and `apps/worker/src/apple.ts` have no `signal`.
Scenario: a push service or Plastic accepts the connection and never answers. `sweepPlayer` awaits `Promise.all` of the device sends (`sweep.ts:261-264`), so the main cron tick hangs there until the platform kills it: later players get no push that tick and `makeDueRuns`/`pruneExportRequests` do not run. A hung Plastic request holds the sync turn the same way; the gym then waits 90 minutes for its next turn. A take nudge (`pushSweepFor` in `waitUntil`) is cut at 30 s.
Fix: `signal: AbortSignal.timeout(10_000)` on each of these fetches (15 s for Plastic's wall-set reads). The existing catch blocks already treat a throw as a failed send or a failed turn.

### be-perf-7 (medium, defect, M): the GymRoom alarm reloads everything from D1 every 15 minutes, and the hold checks scan every ascent the gym ever had
`apps/worker/src/gym-room.ts:827-868`. Each alarm: `SELECT DISTINCT user_id FROM ascents WHERE gym_id = ? AND counts_for_territory = 1 AND hold_until ...` (839-845) and the same shape again in `claimReleasedBounties` (874-880): no index covers `hold_until`, so both walk all of the gym's ascents through a `gym_id` index. Then `recompute(true)` reloads the context (7 queries, incl. all live-set ascents; likely also driven from the gym's whole ascent history because the set filter is on the joined table), reads the whole `crew_members` table (`readCrews`, 387-392) and re-scores.
Scenario: 96 runs a day per gym. With 100k ascents at Silver Street that is roughly 30 million rows read a day for a job that usually finds nothing due. Fine on Paid, fatal on Free.
Fix: a partial index `ascents (gym_id, hold_until) WHERE hold_until IS NOT NULL` for the two due-hold reads; in the alarm call `recompute(false)` when the context is still in memory and no hold came due (fade is time-based and needs no reload). Check the live-set ascent read with `EXPLAIN QUERY PLAN`.

### be-perf-8 (low, defect, S): rooms for gyms with the game off still run that alarm forever
`gym-room.ts:160` arms the alarm on first load and `doAlarm`'s `finally` (866) re-arms it unconditionally. Rooms for `memorial` and `katy` get created by: the early `/state` preload for any gym (`apps/web/index.html:31`), `notifyRoom` from the Plastic sync's set lifecycle (`sets/fresh.ts:46-52`, not gated by `gameOn`), `forgetEverywhere` (`names.ts:125-135`), `crewChanged` (`routes/crew.ts:70-84`) and the purge rebuild.
Scenario: two rooms each run the full reload 96 times a day to score a game nobody plays there.
Fix: pass "game on" into the room (or check `GAME_OFF_GYMS` in `doAlarm`) and do not re-arm when it is off; skip `notifyRoom`/`forgetNames`/`crewChanged` for game-off gyms.

### be-perf-9 (medium, defect, M): `/api/me/weeks` reads the player's whole history on every map open
`apps/worker/src/routes/weeks.ts:14-43`: every ascent the player ever logged (4-table join), every goal row and every spray send (`since: 0`), sorted and grouped in the Worker, to return 12 weeks and two streak numbers. Called by the Today capsule on the map (`apps/web/src/map/TodayCapsule.tsx:14`).
Scenario: a regular with 3,000 sends reads ~12,000 rows and builds 3,000 `Intl` day strings per open; it grows with every session.
Fix: bound the read to what the streak needs (walk back week by week until the streak breaks) or keep a small per-player per-week rollup written by `/api/log`; `bestStreak` can be stored.

### be-perf-10 (medium, defect, S): the map's gym query has no `staleTime`, so it refetches on every focus
`apps/web/src/screens/Map.tsx:114`: `useQuery({ queryKey: ['gym', slug], queryFn: ... })` with a default `QueryClient` (`apps/web/src/main.tsx:15`). The same query on the climb screens sets `staleTime: 60_000` (`climb/ClimbScreen.tsx:76`, `ClimbSendResult.tsx:26`, `ClimbRaceLine.tsx:27`); the setter uses of the key (`setter/GymFloorMap.tsx:594`, `setter/day/DayScreen.tsx:19`, `setter/data/CardsScreen.tsx:240`) do not.
Scenario: a climber checks a text between attempts and comes back: the app refetches the full gym payload (be-perf-5: ~16 queries, ~110 KB) each time, signed-in responses being `no-store`. Set changes already arrive over the socket (`useGymLive` refetches on a `set` message).
Fix: `staleTime: 60_000` on the map's and the setter's gym queries, matching the climb screens.

### be-perf-11 (medium, defect, M): every signed-in request pays 3 D1 reads and a new Better Auth instance before the route starts
`apps/worker/src/auth.ts:164-251` builds `betterAuth(...)` per request with no `session.cookieCache`; `sessionAndPlayer` (258-266) then reads `players`. A map open fires 8-10 signed-in requests, so 25-30 D1 reads are spent on the same session.
Fix: turn on Better Auth's signed cookie cache with a short life (for example 5 minutes), and cache the `players` row check the same way or fold it into the session read. Owner note: a signed-out or deleted session would then stay valid on other devices for up to that life; the delete and sign-out routes can clear the cookie on the device that asked.

### be-perf-12 (low, defect, S): the setter map poll re-sends all wall geometry every 30 seconds
`apps/web/src/setter/api.ts:265` (`refetchInterval: 30_000`) -> `apps/worker/src/setter/floor.ts:21-89`: polylines, zones, parts, floor lines, pads and every climb, with no `rev`/204 as the day and wall reads have.
Fix: add the same `rev` + 204 answer, or split the static drawing (fetched once) from the climbs.

### be-perf-13 (medium, defect, M): logging a send waits on ~25 sequential D1 round trips
`apps/worker/src/routes/log.ts:203-524`. After the write batch (437) the handler still awaits, in order: the room, `heldSince` per take (451-465), capture pay, the losers read, `applyFreshProgress` per wall (494-499) and `claimClimbBounties` (3-5 queries per send, `bounties.ts:189-221`). `triesBefore` runs once per new send (364).
Scenario: the tick confirmation a climber waits for at the wall is the sum of all of it; an offline queue of 10 sends replays as 60-80 queries.
Fix: keep in the response path only what the response carries (room diffs, capture XP, bounties); move fresh-set progress and the loser lookup into `waitUntil`; read tries and bounty rows for all sends in one query each.

### be-perf-14 (low, defect, S): no Smart Placement, so each of those round trips crosses from the user's edge to the database
`apps/worker/wrangler.jsonc` has no `placement` block. Handlers make 12-25 D1 calls in sequence (tables above); the Worker runs where the user is and D1 lives in one region.
Fix: `"placement": { "mode": "smart" }`. Needs a deploy (owner's yes) and a before/after look at request duration. Not verified: where the D1 primary is.

### be-perf-15 (low, defect, S): early-fetch preloads that the app never uses
`apps/web/index.html:31` always preloads `/api/gyms/:slug/state`; `Map.tsx:115` only reads live state when the game is on, so at Memorial and Katy the request is wasted (and wakes that gym's room, be-perf-8). `/api/me?gym=` is preloaded for signed-out visitors too and answers 401.
Fix: skip the `/state` preload for gyms in the game-off list (the page can read the same build-time flag) and skip `/api/me` when no session cookie marker exists.

### be-perf-16 (low, defect, S): the map asks for live state twice on open
`apps/web/src/live/useGymLive.ts:180-181`: `startPolling()` fetches `/state`, then `open()` connects the socket, whose first message is the same snapshot (`gym-room.ts:893-907`).
Fix: fetch `/state` only if the socket has not delivered a snapshot within about a second, or keep the preload and skip the socket's first apply when `asOf` matches.

### be-perf-17 (low, defect, S): `/popularity` is cacheable for 60 s but the client forbids it
`apps/web/src/map/usePopularity.ts:8` passes `cache: 'no-cache'`; the route sets `public, max-age=60` (`routes/gym.ts:371`). Each open of the Traffic layer re-runs a 7-day ascent read.
Fix: drop `cache: 'no-cache'` (React Query's 30 s `staleTime` already bounds staleness).

### be-perf-18 (low, defect, S): a VAPID token is signed for every device on every push
`apps/worker/src/push/webpush.ts` `vapidAuthHeader` imports the key and signs an ES256 JWT per `sendPush` call; APNs caches its token for 50 minutes (`push/apns.ts:27-42`). The audience is the push service origin, so one token per origin lasts 12 hours.
Fix: cache per `(origin, key)` like `apnsJwt` does.

### be-perf-19 (low, defect, S): `lockDueScouts` re-reads every unlocked scouted climb every 10 minutes
`apps/worker/src/scout.ts:51-71`: no bound on set age, and climbs with fewer than 3 scouts on ended sets never lock, so the list only grows.
Fix: add `AND (s.ended_at IS NULL OR s.ended_at > ?)` with a few days' margin, or `HAVING count(*) >= 3` in SQL.

### be-perf-20 (low, defect, S): the inbox loads wall and region names for every gym on every request
`apps/worker/src/inbox/items.ts:74-78` (`allUnitNames`): 1 + 2 queries per gym for each `GET /api/me/inbox`, to name a handful of lost walls.
Fix: look up only the unit ids that the lost-wall and bounty rows returned.

## 4. Not shipped / not audited here

- `apps/web/src/lab`, `/mastery-proto`, `/dna-spike`: prototypes, not read for this area.
- Not read: spray routes (`apps/worker/src/spray/*`), feed, crew page, league board, gym page, setter reports/exports/media, imports/export. Their query shapes are unknown to this pass.
- `apps/worker/.dev.vars` was not opened. No secret was seen in the files read (the Google iOS client id in `wrangler.jsonc` is public by design, as its comment says).

## 5. Suggested order

1. be-perf-1 (index), be-perf-4 (`_headers`), be-perf-10 (staleTime), be-perf-6 (timeouts): small, safe, no visible change.
2. be-perf-5 and be-perf-11: the two that shorten every map open.
3. be-perf-3 and be-perf-2: the two that grow with setters and with notification users.
4. be-perf-7/8, 9, 13: before the pilot grows past one gym.
