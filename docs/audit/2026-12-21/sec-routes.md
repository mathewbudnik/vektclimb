# Security audit: climber API routes (sec-routes)

Date: 2026-12-21. Read-only. Checkout: `.claude/worktrees/audit-1221` (current main).

## What I read

Read in full: `apps/worker/src/index.ts`, `apps/worker/src/auth.ts`, and all 42 files in `apps/worker/src/routes/`
(`log.ts` lines 1-582, `gym.ts`, `gymPage.ts`, `reports.ts`, `crew.ts`, `lists.ts`, `beta.ts`, `sessionDetail.ts`, `imports.ts`,
`league.ts`, `climb.ts`, `climber.ts`, `push.ts`, and every small file).
Read through a condensed view (every SQL statement and bind, not every line): `routes/export.ts` lines 30-98 and `routes/me.ts` lines 232-330.
Helpers read because routes lean on them: `names.ts`, `blocks.ts`, `beta.ts`, `comments.ts`, `voids.ts`, `game.ts`, `feed/visible.ts`,
`feed/person.ts`, `feed/audience.ts`, the request schemas in `packages/shared/src` (api.ts, feed.ts, lists.ts, tags.ts, limits.ts,
logbookImport.ts, beta.ts, missingClimb.ts, gymPage.ts), `apps/worker/wrangler.jsonc` (names of settings only), and the socket part of `gym-room.ts`.

Not read: `apps/worker/src/setter/*`, `apps/worker/src/spray/*` (other readers), the rest of `gym-room.ts`, `feed/sessions.ts`,
`feed/milestones.ts`, `inbox/items.ts` beyond a grep, `push/sweep.ts` beyond a grep, `league.ts`/`bounties.ts` internals, migrations.
`.dev.vars` was not opened. No secret values were seen in the files read; `wrangler.jsonc` holds a KV namespace id only.

## Overall picture

The core is sound. No route was found that reads or changes another user's record by guessing an id:
every write is keyed by the session user's id in the WHERE clause, and refusals are a uniform 404.
SQL is always bound; the only string-built SQL is placeholder lists (`?, ?, ?`), fixed column names from a server-side map
(`push.ts:195`), fixed table names (`beta.ts:165`) and constant fragments (`NOT_VOID`, `REAL_SEND`). No mass assignment: every body goes through a zod schema or a hand check and
fields are picked by name. The admin routes use `requireOwner` (session email in the `OWNER_EMAILS` setting, same 404 as an unknown route).
CSRF: `originCheck` refuses any non-GET without an allowed Origin. Most writes have a rate limit done as one count-and-insert statement.

Nothing critical. The findings are one native-app defect, a few privacy scope gaps, and missing limits.

## Middleware

| Layer | Where | What it does |
|---|---|---|
| `nativeCors` | index.ts:126, auth.ts:336 | CORS only for `capacitor://localhost` and `https://localhost`; exposes `set-auth-token` |
| `originCheck` | index.ts:126, auth.ts:364 | Non-GET needs Origin = request origin, `AUTH_URL`, or a native origin; else 403 `bad_origin` |
| `requireUser` | auth.ts:273 | Any session (profile done or not, deleted or not). Used by GET /api/me, profile, ink, home-gym, restore, apple code |
| `requirePlayer` | auth.ts:296 | Session + players row with birth year + not deleted. Everything else |
| `refuseIfSuspended` | auth.ts:309 | 403 while suspended: naming, comments, ratings, tags, lists, uploads, imports, send edits |
| `requireOwner` | auth.ts:326 | Session email in `OWNER_EMAILS`; anyone else 404 |
| `staffAt` | gymPage.ts:59 | Session email has a live `setter_staff` row at that gym, or is an owner |

## Route table

"Self" = scoped by `user_id = session user` in SQL. "zod" = schema from packages/shared unless noted.

### index.ts
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| GET /api/health | anyone | none | none | none (returns package version) |
| GET /api/auth/providers | anyone | none | none | none |
| POST /api/auth/preview | anyone with the preview key; off in production | auth.ts:469, 487 | 5 tries / 10 min per IP | zod `PreviewBody`, `DisplayName` |
| POST /api/auth/dev | development: anyone; staging: passcode + `@vekt.test` | auth.ts:514-520 | no attempt limit | zod `DevBody` |
| POST /api/auth/apple/code | signed in | `requireUser` auth.ts:422 | own Apple account row; `sub` must match | zod, code max 2048 |
| GET/POST /api/auth/* | anyone | allow-list `isServedAuthRoute` auth.ts:46; rest 404 | emailed-code limits auth.ts:386 | Better Auth |

### gym.ts, league.ts, gymPage.ts (mounted at /api/gyms)
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| GET /:slug | anyone; viewer extras only with a cookie | gym.ts:343 | gym by slug | `GymSlugSchema` |
| GET /:slug/popularity | anyone | none | gym; counts only; private days removed | slug |
| GET /:slug/crew-tonight | signed in | `requirePlayer` gym.ts:407 | viewer + crew, blocks removed | slug |
| GET /:slug/friends-tonight | signed in | `requirePlayer` gym.ts:429 | followees, blocks removed, counts only | slug |
| GET /:slug/state | anyone | none | gym; holder ids public, names through `publicPlayers` | slug |
| GET /:slug/crews | anyone | none | top 5 crews, names and scores | slug |
| GET /:slug/live (WebSocket) | anyone | none; 500 sockets per gym | gym | slug |
| GET /:slug/league | anyone; "me" parts when signed in | league.ts:51 (optional) | gym, one group | slug, `floor`, `week` hand-checked |
| POST /:slug/league/seen | signed in | `requirePlayer` league.ts:191 | self | slug |
| GET /:slug/page | signed in | `requirePlayer` gymPage.ts:102 | gym; held posts hidden | slug |
| PUT, DELETE /:slug/follow | signed in | `requirePlayer` | self; 20 gyms max | slug |
| POST /:slug/posts | staff of that gym | `staffAt` gymPage.ts:254 | gym; 10 posts / 24 h per gym | `GymPostBodySchema`, word filter |
| DELETE /:slug/posts/:id | staff of that gym | `staffAt` gymPage.ts:296 | `gym_id` in WHERE | param only |

### /api/me/*
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| GET /api/me | signed in | `requireUser` | self | `?gym` slug check |
| POST /api/me/grade/seen | signed in | `requirePlayer` | self | `?gym` |
| POST /api/me/profile | signed in, not deleted, not suspended | me.ts:145-147 | self | zod `Profile` (name rules, 18+) ; no rename limit |
| POST /api/me/ink | signed in, not deleted, not suspended | me.ts:168-170 | self | `InkIdSchema` |
| POST /api/me/home-gym | signed in, not deleted | me.ts:185 | self | hand check `isGymSlug` |
| GET /api/me/profile | signed in | `requirePlayer` | self | `?gym` |
| POST /api/me/privacy | signed in | `requirePlayer` | self | hand check, booleans only |
| POST /api/me/terms | signed in | `requirePlayer` | self | `accept === true` |
| POST /api/me/delete | signed in | `requirePlayer` | self; all sessions dropped | none |
| POST /api/me/restore | signed in (deleted allowed) | `requireUser` | self, within 30 days | none |
| GET /api/me/checklist; POST /checklist/hide, /checklist/invited | signed in | `requirePlayer` | self | none |
| PUT /api/me/body | signed in | `requirePlayer` | self | `BodySizeSchema` strict |
| GET /api/me/dna | signed in | `requirePlayer` | self | none |
| PUT /api/me/sends/:clientId/note | signed in, not suspended | tags.ts:57 | `client_id` + `user_id` | `NoteBodySchema` (500) |
| GET /api/me/tags | signed in | `requirePlayer` | own tags + anonymous counts | max 20 climb ids |
| DELETE /api/me/ascents/:id | signed in, not suspended | ascents.ts:43 | `id` + `user_id`; 30 / h | param |
| PATCH /api/me/ascents/:id | signed in, not suspended | ascents.ts:68 | `id` + `user_id` | `EditAscentSchema` |
| GET /api/me/climbs, /api/me/projects | signed in | `requirePlayer` | self | `?gym` |
| POST /api/me/imports/preview | signed in, not suspended | imports.ts:163 | self; no limit | body stream capped at 256 KB |
| POST /api/me/imports | signed in, not suspended | imports.ts:179 | self; 5 / h, 10,000 rows | same |
| GET /api/me/imports; DELETE /api/me/imports/:id | signed in | `requirePlayer` | `id` + `user_id` | param |
| GET /api/me/inbox; POST /api/me/inbox/seen | signed in | `requirePlayer` | self | `?gym` |
| GET /api/me/export | signed in | `requirePlayer` | self; no limit | none |
| GET /api/me/export/ascents.csv | signed in | `requirePlayer` | self; 10 / h; 50,000 rows | none |
| GET /api/me/lists | signed in | `requirePlayer` | `owner_id` | `?climb` bound |
| GET /api/me/sessions, /progress, /weeks, /sent, /following, /session-privacy | signed in | `requirePlayer` | self | `?gym` where used |
| PUT /api/me/goal | signed in | `requirePlayer` | self | `GoalBodySchema` (1-7 or null) |

### Social
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| POST /api/follows/:playerId | signed in | `canFollow` follows.ts:16 | self as follower; no cap | param |
| DELETE /api/follows/:playerId | signed in | `requirePlayer` | self | param |
| POST /api/feed/reactions | signed in | `canOpenSession` / milestone card visible, feedReactions.ts:40-49 | self; toggle | `FeedReactionBodySchema` |
| GET /api/feed | signed in | `requirePlayer` | `visibleTo` per card | `view`, `before` checked |
| PUT /api/sessions/:gym/:day/privacy | signed in | `requirePlayer` | self; day must hold a send | `PrivacyBodySchema`, slug, real day |
| GET /api/sessions/:userId/:gym/:day | signed in | `openSession` sessionDetail.ts:41 (blocks, hidden names, private day) | target user; notes and tries owner-only | `parseSessionId` |
| POST /api/sessions/:userId/:gym/:day/comments | signed in, not suspended | same + not private | 30 / h (live rows only) | `CommentBodySchema` (500), word filter |
| DELETE /api/comments/:id | author or session owner | sessionDetail.ts:249 | by row | param |
| GET /api/climbers/:id, /:id/followers, /:id/following | signed in | `openClimber` climber.ts:30 | private account: name only | param |
| GET /api/lists/:id | signed in | `openList` lists.ts:27 | owner, or public and not blocked/held | param |
| POST /api/lists | signed in, not suspended | lists.ts:87-89 | self; 50 lists, 10 / h | `NewListSchema`, word filter |
| PATCH, DELETE /api/lists/:id; PUT, DELETE /api/lists/:id/climbs/:climbId | owner | `ownedList` lists.ts:47 | `owner_id`; 200 items | `ListPatchSchema` |
| POST /api/crews | signed in, not suspended | crew.ts:134-141 | self; 10 attempts / h | `CreateCrewSchema`, word filter |
| POST /api/crews/join | signed in | crew.ts:172-178 | self; 10 attempts / h; 8 members | `JoinCrewSchema` |
| POST /api/crews/leave, /api/crews/ink; GET /api/crews/mine | member | `inCrew` | own crew | `InkIdSchema` |
| POST /api/reactions | crewmate of the target's owner (FA: anyone) | reactions.ts:29-38 | self; toggle | `ReactionSchema` |
| GET, POST /api/blocks; DELETE /api/blocks/:userId | signed in | `requirePlayer` | `blocker_id` = self; no cap | zod, id max 64 |
| GET /api/push/key | anyone | none | public VAPID key | none |
| POST /api/push/subscribe, /unsubscribe, /native, /native/release, /prefs | signed in | `requirePlayer` | self; 10 devices; endpoint host allow-list | zod |
| POST /api/reports | signed in | `requirePlayer`; some targets check visibility (`ownerOf`) | 20 / 24 h | `ReportSchema`, note 200 |
| GET /api/reports/mine | signed in | `requirePlayer` | self | none |
| POST /api/missing-climbs | signed in, not suspended | missingClimb.ts:22-25 | 5 / h, 20 / day | `MissingClimbReportSchema`, word filter |
| GET /api/admin/reports; POST /api/admin/reports/resolve | owner | `requireOwner` reports.ts:260, 314 | all | `AdminResolveSchema` |
| GET /api/admin/sync | owner | `requireOwner` sync.ts:11 | all | none |

### Climbing
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| POST /api/log | signed in | `requirePlayer` log.ts:527 | self; 5 requests / min, 30 sends / h, 40 sends / request | `LogRequestSchema` |
| POST, GET /api/checkin | signed in | `requirePlayer` | self | `CheckInRequestSchema` |
| POST /api/fa-name | first counting sender of a Feature, not suspended | fa.ts:37 | climb | `FaNameSchema`, word filter |
| GET /api/recap, /api/recap/:setId | signed in | `requirePlayer` | KV key holds own id | `setId` regex |
| GET /api/replay | signed in | `requirePlayer` | self | `since` coerced int, `?gym` |
| GET /api/climbs/:id | anyone; viewer parts when signed in (cookie or bearer) | climb.ts:52 | public climb facts | param |
| GET /api/climbs/:id/senders | signed in | `requirePlayer` | `sendersFor` hides blocked, private, hidden | param |
| POST /api/climbs/:id/scout | signed in with a counting send | scout.ts:39-46 | self; one per climb; 5 per climb | `ScoutVoteSchema` |
| PUT /api/climbs/:id/tag | signed in with a send, not suspended | tags.ts:40 | self | `TagBodySchema` |
| PUT /api/climbs/:id/rating | signed in with a send, not suspended | ratings.ts:31 | self; 60 climbs / h | `RatingBodySchema` |
| GET /api/climbs/:id/comments | signed in | `requirePlayer` | filters in SQL | cursor regex |
| POST /api/climbs/:id/comments | signed in, not suspended | climbComments.ts:79 | self; 20 / h (deleted count) | `CommentBodySchema`, word filter |
| DELETE /api/climb-comments/:id | author | `author_id` in WHERE | self | param |
| POST /api/climbs/:id/tries | signed in | `requirePlayer` | self; no limit | `TriesBodySchema` |
| PUT /api/climbs/:id/project | signed in | `requirePlayer` | self; no cap | `ProjectBodySchema` |

### Beta clips (dormant: the `BETA` bucket is not bound in `wrangler.jsonc`)
| Route | Who | Check | Scope | Input |
|---|---|---|---|---|
| GET /api/beta/status | anyone | none | none | none |
| GET /api/beta/climbs/:climbId, /api/beta/counts | signed in | `signedIn` | `VISIBLE_CLIPS_SQL` | max 100 ids |
| PUT /api/beta/climbs/:climbId | signed in, not suspended | beta.ts:95-98 | one clip per user per climb; no quota | type allow-list, Content-Length up to 100 MB |
| PUT /api/beta/clips/:id/poster; DELETE /api/beta/clips/:id | clip owner | `user_id` in WHERE | self | JPEG, 300 KB |
| GET /api/beta/media/:id/video, /poster | anyone holding a signed URL | HMAC, about 1 h | clip | `exp`, `sig` |

## Findings

### sec-routes-1 (medium, defect) The phone apps read as signed out on the gym payload
`apps/worker/src/routes/gym.ts:343`: `const viewerId = c.req.header('cookie') ? await sessionUserId(c) : null;`
The iOS and Android apps send a bearer token and no cookie (`apps/web/src/native/shim.ts:53`, `credentials: 'omit'`). So in the apps
`GET /api/gyms/:slug` is always the anonymous payload: `scout.youScouted` and `scout.canScout` are false on every climb, bounties never
show `youClaimed` and a sealed reward the player earned stays hidden (`gym.ts:206-216`), a held FA name reads as gone to its own namer
(`gym.ts:81-83`), and the response is marked `public, max-age=60` although it was asked for by a signed-in person.
Scenario: a signed-in climber on the iPhone app loads the gym: every viewer-specific field is the signed-out value, where the same account in a browser gets its own.
How visible this is today: the screens that read these fields are the classic map (`apps/web/src/map/WallSheet.tsx:646`, `map/bountyCopy.ts`); nothing under `apps/web/src/mapfirst`
reads `canScout`, `youScouted` or `youClaimed`, and `climb/ClimbScreen.tsx:235` hardcodes `canScout: false`. So on the map-first build the effect is small; it becomes a
visible bug (scout offered twice, then 409 `already_scouted`) wherever the classic wall sheet is shown in the app.
`routes/climb.ts:53` already does it right (cookie or authorization header).
Fix: look for the authorization header too, and use the same "finished, live profile" rule `climb.ts:58-59` uses. Effort S.

### sec-routes-2 (medium, defect) A crewmate's private day still shows in the crew feed
`apps/worker/src/routes/crew.ts:247-256` (`feedFor`): the ascent query has no `session_privacy` filter and no `hold_until` filter.
`sendsToday` in `gym.ts:465-473` and the feed (`feed/visible.ts:32-34`) both hide a private day from everyone but its owner.
Scenario: A marks today's session private. B, in A's crew, opens `GET /api/crews/mine`: `feed` lists each of A's sends today with wall, grade and time.
Crews are paused for climbers unless `?extras=1`, but the route answers for anyone in a crew.
Fix: drop rows whose (user, gym, local day) is in `privateSessions`, except the viewer's own. Effort S.

### sec-routes-3 (medium, design-choice) The league board is public and carries ids, grades and send counts for hidden names
`apps/worker/src/routes/league.ts:28-51` needs no session. Each row (`league.ts:123-135`) has `userId`, `grade` (hardest and consistent),
`sends` and `veks`. A player with the name switched off shows as "A climber" but keeps their real `userId` and grade badge; elsewhere
(`feed/person.ts:66-79`) a hidden name's grade is nulled. `?floor=` and `?week=last` let anyone walk every floor.
An anonymous GET also runs `ensureBounties` and `ensureWeek` (`league.ts:36-45`), which write.
Scenario: a signed-out visitor requests `/api/gyms/sst/league?floor=0..8` and gets a stable id, grade and weekly send count for every
league member, hidden names included. The same id appears as `holder.userId` in the public `/state`, so walls can be tied to it.
Fix options: require a session; or drop `userId` and `grade` for rows whose name is hidden. Effort S.

### sec-routes-4 (medium, design-choice) "Private account" only covers the climber page
`private_account` is read in three places only: `routes/climber.ts:158`, `routes/climb.ts:197` and `spray/leaderboard.ts:35`.
`feed/visible.ts:19-24` (`personVisible`) and `routes/sessionDetail.ts:41-82` do not look at it, nor does `canFollow` (`feed/audience.ts:27`).
Scenario: B turns on Private account. Any signed-in climber who knows B's id (it is in the gym feed, the league board and B's climber page)
opens `GET /api/sessions/{B}/sst/{day}` and gets B's climbs, grades, start time and minutes at the gym for that day.
This matches the K10 plan (`docs/superpowers/plans/2026-12-10-k10-climber-profiles.md:91`, "the profile page only"), so it is the owner's call,
but the legal copy promises more. Same issue as `sec-spray-feed-5`; listed here because the session page is the widest door. Effort M if widened.

### sec-routes-5 (medium, defect) One client can fill a gym's live socket room
`apps/worker/src/gym-room.ts:16` (`MAX_SOCKETS = 500`) and `:896`; the route `apps/worker/src/routes/gym.ts:509-518` needs no session,
and `originCheck` skips GETs. There is no per-IP or per-user count.
Scenario: a script opens 500 WebSockets to `/api/gyms/sst/live`. Every climber after that gets 503 and their map stops updating live until the sockets drop.
Fix: cap sockets per `cf-connecting-ip` (tag the socket with the IP and count by tag), and close the oldest when over. Effort S.

### sec-routes-6 (medium, design-choice) Three accounts can hide a player's name, a crew name or a staff post, without being able to see it
`apps/worker/src/routes/reports.ts:74-87`: for `player`, `crew`, `fa`, `comment`, `climb_comment`, `clip` and `gym_post` the target is looked up by id only;
only lists and spray targets check that the reporter can open the item. `HIDE_AT = 3` (`reports.ts:22`), hold written at `reports.ts:175-188`.
Scenario: three throwaway accounts each POST `/api/reports` with `targetType: 'gym_post'` and a staff post's id. The post leaves the gym page
for everyone until the owner opens /admin/reports. The same works on any player's name (ids are public, see sec-routes-3), 20 items a day per account.
A blocked person can also report the blocker's comment. After a "keep" the same accounts cannot re-hide it, which limits the damage.
Fix options: exempt staff posts from auto-hide; require an account age or a send before a report counts toward the three; check visibility for comments and clips. Effort M.

### sec-routes-7 (medium, defect) The JSON export has no rate limit
`apps/worker/src/routes/export.ts:14-23` runs 34 queries with no LIMIT in one request (ascents, xp ledger, up to 10,000 imported rows, spray tables),
plus `pushPrefsOf`. The CSV export next to it is limited to 10 an hour (`export.ts:253-268`); this one is not.
Scenario: a signed-in script calls `GET /api/me/export` in a loop: each call is about 35 D1 reads over the player's whole history.
Fix: reuse `takeExport` (the `export_requests` table) for the JSON route. Effort S.

### sec-routes-8 (medium, design-choice) The production Worker also answers on workers.dev and on preview URLs
`apps/worker/wrangler.jsonc:37-38`: `"workers_dev": true`, `"preview_urls": true`, in the same config that sets `ENVIRONMENT: production`.
The whole API, with the production database and secrets, is reachable on the `*.workers.dev` host, where zone rules on vektclimb.com
(WAF, rate limiting, bot rules) do not apply, and `originCheck` accepts the request's own origin (`auth.ts:367`).
Preview URLs give every uploaded version of the Worker its own public address with the same production bindings.
The comment at `wrangler.jsonc:31-32` says workers.dev is kept on purpose for version previews, so this is the owner's call.
Fix options: turn both off for production and preview from a separate staging Worker; or keep them and accept that zone rules do not cover that host. Effort S.

### sec-routes-9 (low, defect) No security headers set in the repo
There is no `_headers` file in the repo, no CSP meta tag in `apps/web/index.html`, and `apps/worker/src/index.ts:126` adds only CORS and the origin check.
Unless they are added at the Cloudflare zone (not checkable from the repo), the app and the API send no `X-Frame-Options` / `frame-ancestors`, no `Strict-Transport-Security`, no `X-Content-Type-Options`, no `Referrer-Policy`.
Scenario: another site frames vektclimb.com (the session cookie is SameSite=Lax, so a framed top-level visit is signed out in most browsers,
which limits clickjacking, but nothing forbids the framing); JSON and the recap SVG (`recap.ts:28`) go out without `nosniff`.
Fix: a `_headers` file in the web build for the pages and one small middleware for `/api/*`. Effort S. May overlap with another reader.

### sec-routes-10 (low, defect) The session comment limit can be reset by deleting
`apps/worker/src/routes/sessionDetail.ts:226` counts the author's rows in the last hour; `:250` deletes the row outright.
Climb comments keep a wiped row for exactly this reason (`climbComments.ts:116-118`).
Scenario: post a comment, delete it, repeat: the count never reaches 30. Each post is an inbox item for the session's owner (push is capped at one per actor per hour).
Fix: soft-delete with the body wiped, as climb comments do, or count from a small attempts table. Effort S.

### sec-routes-11 (low, design-choice) A deleted send still lets its climber scout and name the climb
`apps/worker/src/routes/scout.ts:39-45` and `apps/worker/src/routes/fa.ts:29-36` read `ascents` without `NOT_VOID`
(also `viewerScouting`, `gym.ts:162-166`). Ratings and tags do check it (`ratings.ts:30`, `tags.ts:40`).
Scenario: a climber logs a send by mistake, deletes it, and can still cast one of the five scout votes (and earn the 15 XP), or keep the right to name the Feature
while the real first sender gets `not_fa_holder`.
This was decided in the K6 plan (`docs/superpowers/plans/2026-12-10-k6-edit-delete-ascents.md:79-80`, "Keep"), so it is listed only so the owner can confirm it still holds.
Fix if the owner changes the call: add the same NOT EXISTS on `ascent_voids` to the three queries. Effort S.

### sec-routes-12 (low, defect) Send and try times have no lower bound
`packages/shared/src/api.ts:397` (`tappedAt: min(0)`) and `:865` (`at: min(0)`); used at `apps/worker/src/routes/log.ts:288` and `apps/worker/src/routes/projects.ts:41`.
Only a back-dated send (`day`) is checked against the set's start (`visits.ts:89`).
Scenario: a client posts a send with `tappedAt: 0` and no `day`. It is saved as `stale` with `effective_at = 0`: it shows in that climber's logbook, pyramid and CSV in 1970,
before the climb existed, and at a game-off gym (Memorial, Katy) it is a real send on their climber page. Tries with `at: 0` make a `climb_tries` row per fake day.
Fix: clamp `effectiveAt` to no earlier than the set's start (or refuse as `bad_day`), and the try's day likewise. Effort S.

### sec-routes-13 (low, defect) A rename does not reach live maps
`apps/worker/src/routes/me.ts:144-165` saves a new display name without `forgetEverywhere`; every other name change calls it
(`privacy.ts:26`, `me.ts:176`, `reports.ts:112`). Scenario: a player the owner told to rename does so; the old name can keep showing on held walls until each gym room next re-reads names (I did not read how often that is).
There is also no limit on renames and names are not unique, so a player can take another climber's exact name (design-choice, not counted separately).
Fix: call `forgetEverywhere(c.env, [u.id])` after the upsert. Effort S.

### sec-routes-14 (low, defect) The owner's report page is unbounded
`apps/worker/src/routes/reports.ts:259-311`: every open report is read with no LIMIT, then one to two queries per item (`realLabel`).
Scenario: 50 sock-puppet accounts file 20 reports a day each; within a few days the page does thousands of queries per load and can fail, hiding the queue from the owner.
Fix: page it (newest 100 items) and batch the label reads. Effort M.

### sec-routes-15 (low, defect) The JSON export carries other players' ids
`apps/worker/src/routes/export.ts:51` exports `owner_id AS ownerId` for each session comment, and `reactions.targetId` (`export.ts:39`) is `{userId}:{gym}:{day}` for session reactions.
The file's own header (`export.ts:2`) says "No other player's id". Scenario: A comments on B's session, exports, and the file holds B's account id.
Fix: drop `ownerId`, or replace it with the session day only. Effort S.

### sec-routes-16 (low, defect, latent) Beta uploads have no quota (before R2 is switched on)
`apps/worker/src/routes/beta.ts:93-139`: any signed-in player may put a clip of up to 100 MB (`BETA_MAX_BYTES`) on any climb, one per climb, with no hourly limit and no total cap,
and without having sent the climb. The climb check (`beta.ts:103`) allows climbs on archived sets. `VISIBLE_CLIPS_SQL` (`beta.ts:54-59`) does not look at `private_account`.
The bucket is not bound today (`wrangler.jsonc:24`), so nothing is exposed yet.
Scenario once on: one account uploads 100 MB to each of 300 live climbs, 30 GB, and replaces them in a loop.
Fix before go-live: a per-user hourly upload count and a total-bytes cap in the insert statement; require a send. Effort M.

### sec-routes-17 (low, defect, latent) Magic-link sends and staging passcode tries are not limited
`apps/worker/src/auth.ts:376-379`: `OTP_PATHS` covers the two emailed-code routes only; `/api/auth/sign-in/magic-link` (served, `auth.ts:38`) has no D1 limit,
so once `EMAIL` is bound anyone can mail sign-in links to any address without limit. `auth.ts:513-520`: `/api/auth/dev` on staging compares the passcode with no attempt count.
Also `auth.ts:375`: 10 sign-in tries per email per 10 minutes means anyone who knows an address can keep its owner from signing in by code.
All three are off in production today (no `EMAIL` binding; dev sign-in is 404).
Fix: add the magic-link path to `OTP_PATHS`; reuse the preview-login attempt table for `/api/auth/dev`. Effort S.

### sec-routes-18 (low, design-choice) Small missing caps
- `apps/worker/src/routes/follows.ts:12-19`: no limit on follows; a script can follow every id it finds, and each person gets a "followed you" inbox item.
- `apps/worker/src/routes/blocks.ts:25-41`, `projects.ts:56-72`: rows without a cap (one per target, so bounded by players and climbs).
- `apps/worker/src/routes/imports.ts:162-176`: the preview parses 256 KB and hashes up to 2,000 rows with no hourly limit (the commit has one).
- `apps/worker/src/routes/log.ts:265-269`: the 30-sends-an-hour count is read before the batch, so parallel requests can pass it (bounded by 5 requests a minute x 40 sends).
- `apps/worker/src/routes/crew.ts:171-203`: an invite code never changes and there is no way to remove a member, so a leaked code stays good until the crew is full.
- `apps/worker/src/routes/push.ts:108-113, 154-159`: a push endpoint or device token moves to whoever registers it last; someone who learned another phone's token could take its notifications. Tokens are not exposed by any route read here.
Fix: add caps where cheap (follows per hour; preview per hour). Effort S each.

## Checked and found clean
- Sessions, lists, projects, comments, blocks, imports, ascents, notes, tags, ratings, push devices, privacy settings, exports: all scoped by the session user's id in SQL. No id-guessing path found.
- Admin gate: `requireOwner` on all three admin handlers; unset `OWNER_EMAILS` means nobody.
- Staff posts: `staffAt` is per gym and the delete carries `gym_id`.
- SQL from strings: placeholders and constants only.
- Mass assignment: none; `push/prefs` maps keys through a fixed column table.
- Signed media URLs: HMAC with a domain-separated key, expiry checked, constant-time verify, `nosniff` and CSP sandbox on the bytes.
- CSV export: cells starting with = + - @ are made inert (`packages/shared/src/setterData.ts:209-214`).
- Recap SVG text is escaped.
- Better Auth: unused routes are 404 by allow-list and also disabled inside Better Auth.

## Not shipped / dormant
- Beta clip routes: live code, but every one answers "disabled" until the `BETA` bucket is bound.
- Preview login and dev sign-in: 404 in production.
