# Front-to-back API contract audit (api-contract), 2026-12-21

Read-only. Checkout: `.claude/worktrees/audit-1221` at `9833906f`. Nothing was run (no servers, tests or builds); every claim below comes from reading both ends of a call.

## What I read

- Web: every `fetch(` in `apps/web/src` outside `lab/` and tests (about 130 call sites), the three setter helpers (`setter/api.ts`, `apiPublish.ts`, `plastic/apiPlastic.ts`, `apiMedia.ts`), the native shim (`native/shim.ts`, `native/feel.ts`, `native/platform.ts`), all six offline queues (`log/queue.ts` + `useLogQueue.tsx`, `tryQueue`, `tagQueue`, `noteQueue`, `rateQueue`, `spray/logQueue.ts`), the setter day queue (`setter/day/jobs.ts`) and the setter offline queue (`setter/live/offlineQueue.ts`, first 120 lines).
- Worker: `index.ts` in full (mounts, middleware, no `onError`), every route registration (grep of `.get/.post/.put/.patch/.delete`), and the handlers for log, tries, project, tag, note, rating, check-in, inbox seen, league seen, recap, scout, climb comments, session comments, missing climb, spray log, setter swap, Plastic send, plus the setter error helpers (`setter/access.ts`).
- Shared: `packages/shared/src/api.ts` (first 150 lines and the log response), `setterJobs.ts` swap rules, grade constants.
- Config: `apps/worker/wrangler.jsonc` (vars and assets only), `apps/web/capacitor.config.ts`.

Not read: `.dev.vars` or any secret file; most setter handlers line by line (only their registrations and error codes); the feed, gym page, lists, imports and export handlers beyond their registrations; Better Auth's own routes; spray handlers other than the log post.

## How the contract is built (the good news)

- Shared zod schemas in `packages/shared` are used on both sides. The worker validates request bodies with `safeParse` and answers `{error:'invalid', field}`; the web app parses nearly every response with the same schema (`XxxSchema.parse(await res.json())`).
- Every refusal I read is JSON `{error: <code>}`; auth helpers throw `HTTPException` with a JSON body (`unauthorized` 401, `profile_incomplete` / `suspended` / `deleted` 403).
- The climb log is properly idempotent: `clientId` per send, unique index on the server, a parallel-post race is re-run, rate limiting is answered as HTTP 200 with `rate_limited` rows so the queue keeps them. 401/403 hold the queue and say why; 400 splits the batch and drops only the bad send.
- Spray logs carry a client id and replay safely (handler read). Spray comments send a client-made id too (`spray/socialApi.ts:64`); I did not read that handler's replay branch. Setter day changes are documented as safe to send twice (`setter/day/jobs.ts:2`); I verified that for `swap` (a replay answers as `done`) and `off` (already off answers ok) and did not read the `new`, `edit`, `open`, `publish` and `climb` handlers line by line.
- Plastic send: read `plastic/write.ts:165-300`. A second POST for the same wall cannot make climbs twice. New-set mode: a finished record answers `already_sent`; an unfinished one under 2 minutes old answers `busy`; after that it is taken over with a compare-and-set (`retake`) and the set Plastic already made is found by its VEKT note before anything is created. Add-to-live mode: any earlier record at all answers `live_unfinished` ("check Plastic by hand"). The route also refuses a `planKey` that no longer matches (`stale`).
- Unknown `/api/*` paths cannot fall through to the SPA: `run_worker_first: ["/api/*"]`.
- Every server query-parameter name I compared matches the client (`gym`, `since`, `floor`, `week`, `cursor`, `climbs`, `climb`, `period`, `rev`, `set`, `open`, `mine`, `date`, `from`/`to`, `view`/`before`, `kind`/`durationMs`).
- The setter API's `fail()` only ever answers 400, 401, 403, 404 or 409 (`setter/access.ts:12`); there is no 429 on the setter side. The only `forbidden` 403 is a bad media signature and the only `read_only` 409 is media on a stripped or past climb (`setter/media.ts:321,125`); I found no separate "look-only" role refusal beyond `not_staff` / `admin_only`. `setter/routes.ts` (mount order and middleware) was not opened.
- Every setter error code the client branches on is one the server sends (checked `taken`, `slot_taken`, `last_admin`, `count_changed`, `unknown_tag`, `published`, `nothing_taken`, `other_mode`, `stopped`); `nothing_left` and `unreadable` are raised by the client itself.

## Call table

"Parsed" = the client parses the response with the shared schema. "Cast" = the client trusts the shape with a TypeScript cast. Handler paths are under `apps/worker/src/`.

### Session and account

| Client | Method + path | Handler | Match |
|---|---|---|---|
| `session.ts:12` | GET `/api/me?gym=` | `routes/me.ts:35` | Parsed (`MeSchema`). 401 = signed out. Server also sends `gradeSeen`, which nothing reads. |
| `spray/logQueue.ts:149`, `health/sync.ts:17`, `native/shim.ts:73` | GET `/api/me` | same | Cast (`id` only). |
| `session.ts:25` | GET `/api/auth/providers` | `index.ts:193` | Parsed. |
| `session.ts:72,74` | POST `/api/auth/dev`, `/api/auth/preview` | `index.ts:194-195` | `{error}` read; ok. |
| `session.ts:89,94,101,104`, `native/social.ts:59-66`, `settings/hooks.ts:10` | Better Auth routes (`sign-out`, `sign-in/social`, `email-otp/*`, `get-session`), POST `/api/auth/apple/code` | `index.ts:196-199` → `auth.ts` | Not checked field by field. |
| `session.ts:77,81,84` | POST `/api/me/home-gym`, `/api/me/profile`, `/api/me/terms` | `routes/me.ts:184`, `:144`, `routes/privacy.ts:31` | `{error, field}` read via `ApiError`; ok. |
| `profile/api.ts:5,8` | POST `/api/me/ink`, `/api/crews/ink` | `routes/me.ts:167`, `routes/crew.ts:221` | ok. |
| `safety/api.ts:6,70,73` | POST `/api/me/privacy`, `/delete`, `/restore` | `routes/privacy.ts:15,39,73` | ok. |
| `safety/api.ts:94-95` | GET `/api/me/export`, `/export/ascents.csv` | `routes/export.ts:14,265` | Blob download; 429 handled. Native sends the user to the website instead. |
| `safety/api.ts:116-127` | POST `/api/me/imports/preview`, POST/GET `/api/me/imports`, DELETE `/:id` | `routes/imports.ts:162,178,216,225` | Cast; 413/429/403 mapped. |
| `safety/api.ts:37-44` | GET/POST `/api/blocks`, DELETE `/api/blocks/:userId` | `routes/blocks.ts:14,25,43` | Cast. |
| `safety/api.ts:39,53` | POST `/api/reports`, GET `/api/reports/mine` | `routes/reports.ts:124,198` | ok. |
| `safety/api.ts:135,143` | GET `/api/admin/reports`, POST `/resolve` | `routes/reports.ts:259,313` | ok (owner only, 404 otherwise). |
| `push/api.ts:7-28` | GET `/api/push/key`, POST `/subscribe`, `/unsubscribe`, `/native`, `/native/release`, `/prefs` | `routes/push.ts:90,92,129,139,174,183` | Cast. |

### Gym, map, live

| Client | Method + path | Handler | Match |
|---|---|---|---|
| `gym/fetchGym.ts:11` | GET `/api/gyms/:slug` | `routes/gym.ts:337` | Parsed (`GymPayloadSchema`). |
| `map/usePopularity.ts:11` | GET `/api/gyms/:slug/popularity` | `routes/gym.ts:365` | Parsed. |
| `map/useCrewTonight.ts:10`, `map/useFriendsTonight.ts:10` | GET `/crew-tonight`, `/friends-tonight` | `routes/gym.ts:406,428` | 401 avoided by `enabled`. |
| `live/useGymLive.ts:97`, `climb/ClimbRaceLine.tsx:17`, `screens/Stack.tsx:23` | GET `/api/gyms/:slug/state` | `routes/gym.ts:487` | Cast (`GymState`). |
| `live/useGymLive.ts:130` | WebSocket `/api/gyms/:slug/live` | `routes/gym.ts:509` | Shim rewrites to `wss://` on native. |
| `tv/Tv.tsx:250` | GET `/api/gyms/:slug/crews` | `routes/gym.ts:499` | Only the TV page calls it. |
| `stack/useLeague.ts:11,48` | GET `/api/gyms/:slug/league?floor&week`, POST `/league/seen` | `routes/league.ts:28,190` | Parsed; `seen` answer ignored. |
| `gympage/api.ts:15-40` | GET `/page`, POST `/posts`, DELETE `/posts/:id`, PUT/DELETE `/follow` | `routes/gymPage.ts:101,248,291,217,238` | 403 `not_staff`, 409 `too_many` mapped. |
| `spray/leaderboardApi.ts:8` | GET `/api/gyms/:slug/spray-leaderboard?period` | `spray/leaderboard.ts:41` | Parsed. |
| `log/CheckInStatus.tsx:52,62` | GET/POST `/api/checkin` | `routes/checkin.ts:46,18` | Parsed. |
| `replay/SinceLastVisit.tsx:32` | GET `/api/replay?since&gym` | `routes/replay.ts:25` | ok. |
| `map/useRecaps.ts:6` | GET `/api/recap` | `routes/recap.ts:9` | ok. |
| `map/WallSheet.tsx:995`, `profile/TrophyCase.tsx:67` | `<a href>` GET `/api/recap/:setId` | `routes/recap.ts:22` | Works on the web. Broken in the native app: see api-contract-1. |
| `missing/api.ts:6` | POST `/api/missing-climbs` | `routes/missingClimb.ts:19` | One row per player per wall, so a repeat is harmless. |

### Climbs, logging, sessions

| Client | Method + path | Handler | Match |
|---|---|---|---|
| `log/useLogQueue.tsx:30` | POST `/api/log` | `routes/log.ts:526` | Parsed, strict enums (see api-contract-3). Idempotent on `clientId`. |
| `log/tryQueue.ts:62`, `projects/useClimbState.ts:104` | POST `/api/climbs/:id/tries` | `routes/projects.ts:13` | No client id (api-contract-7). 409 `sent` handled. |
| `projects/useClimbState.ts:138` | PUT `/api/climbs/:id/project` | `routes/projects.ts:56` | Idempotent. |
| `projects/useClimbState.ts:16`, `projects/useProjects.ts:8` | GET `/api/me/climbs?gym`, `/api/me/projects` | `routes/projects.ts:76,111` | Parsed. |
| `log/tagQueue.ts:54` | PUT `/api/climbs/:id/tag` | `routes/tags.ts:28` | Upsert; 403 `no_send` keeps the row. |
| `log/noteQueue.ts:72` | PUT `/api/me/sends/:clientId/note` | `routes/tags.ts:56` | Upsert; 404 `no_send` keeps the row. |
| `log/TagStep.tsx:45` | GET `/api/me/tags?climbs` | `routes/tags.ts:77` | Parsed. |
| `log/rateQueue.ts:66`, `climb/useRating.ts:13` | PUT `/api/climbs/:id/rating` | `routes/ratings.ts:16` | Upsert; 409 `grade_hidden`, 403 `no_send`, 429 all handled. |
| `log/TagStep.tsx:170` | POST `/api/climbs/:id/scout` | `routes/scout.ts:20` | Cast; one vote per player on the server. |
| `climb/useClimbPage.ts:21` | GET `/api/climbs/:id` | `routes/climb.ts:67` | Parsed. |
| `climber/social.ts:17` | GET `/api/climbs/:id/senders` | `routes/climb.ts:156` | Parsed. |
| `climb/useClimbComments.ts:13,20,32` | GET/POST `/api/climbs/:id/comments`, DELETE `/api/climb-comments/:id` | `routes/climbComments.ts:37,74,113` | No client id on the post (api-contract-8). |
| `session.ts:111` | POST `/api/fa-name` | `routes/fa.ts:10` | ok. |
| `sent/useSent.ts:15` | GET `/api/me/sent?gym` | `routes/sent.ts:11` | Parsed. |
| `sessions/useSessions.ts:8`, `useWeeks.ts:8,20` | GET `/api/me/sessions`, `/api/me/weeks`, PUT `/api/me/goal` | `routes/sessions.ts:33`, `routes/weeks.ts:46,54` | Parsed. |
| `sessions/ascentApi.ts:26,30` | DELETE/PATCH `/api/me/ascents/:id` | `routes/ascents.ts:42,67` | 409 and 429 mapped to words. |
| `sessions/useSessionDetail.ts:30`, `Comments.tsx:20,33` | GET `/api/sessions/:userId/:gym/:day`, POST `/comments`, DELETE `/api/comments/:id` | `routes/sessionDetail.ts:132,205,241` | No client id on the post (api-contract-8). |
| `feed/api.ts:34,42` | PUT `/api/sessions/:gym/:day/privacy`, GET `/api/me/session-privacy` | `routes/sessionPrivacy.ts:21,54` | ok. |
| `profile/useProfile.ts:8`, `progress/useProgress.ts:8`, `dna/useDna.ts:8` | GET `/api/me/profile`, `/progress`, `/dna` | `routes/me.ts:217`, `routes/progress.ts:16`, `routes/dna.ts:10` | Parsed. |
| `inbox/useInbox.ts:10,26` | GET `/api/me/inbox?gym`, POST `/seen` | `routes/inbox.ts:21,76` | Parsed. |
| `lists/api.ts:20-49` | GET `/api/me/lists?climb`, GET/PATCH/DELETE `/api/lists/:id`, POST `/api/lists`, PUT/DELETE `/:id/climbs/:climbId` | `routes/lists.ts:66,121,170,198,86,215,251` | ok. |
| `climber/api.ts:9`, `climber/social.ts:29` | GET `/api/climbers/:id`, `/:id/followers|following` | `routes/climber.ts:149,166` | Parsed; 401 shows the sign-in prompt. |

### Paused for climbers (only with `?extras=1`)

| Client | Method + path | Handler |
|---|---|---|
| `feed/api.ts:26,30-31,37,46` | GET `/api/feed`, POST/DELETE `/api/follows/:id`, GET `/api/me/following`, POST `/api/feed/reactions` | `routes/feed.ts:83`, `routes/follows.ts:12,21,30`, `routes/feedReactions.ts:26` |
| `feed/checklistApi.ts:16-27` | GET `/api/me/checklist`, POST `/hide`, `/invited`, PUT `/api/me/body` | `routes/firstRun.ts:26,55,62,70` |
| `crew/useCrew.ts:18`, `session.ts:113-115` | GET `/api/crews/mine`, POST `/api/crews`, `/join`, `/leave` | `routes/crew.ts:301,133,171,205` |
| `beta/useBeta.ts:23-177` | `/api/beta/*` (status, list, counts, upload, poster, delete, media) | `routes/beta.ts:36-239` (reports `enabled:false` in production: no R2 binding) |

### Spray

| Client | Method + path | Handler | Match |
|---|---|---|---|
| `spray/api.ts:24,42` | GET/POST `/api/gyms/:slug/spray-walls` | `spray/routes.ts:114,138` | Parsed. |
| `spray/api.ts:32,49,68,87,94` | GET/PATCH `/api/spray/walls/:id`, PUT `/photo`, POST `/publish`, `/retire` | `spray/routes.ts:175,224,264,331,374` | Photo upload is the one fetch with a timeout. |
| `spray/api.ts:100,110,119` | GET `/api/spray/photos/:id`, GET/PUT `/holds` | `spray/routes.ts:396`, `spray/holds.ts:54,120` | Parsed. |
| `spray/problemsApi.ts:33-58` | POST `/walls/:id/problems`, GET/PATCH/DELETE `/problems/:id`, POST `/hide` | `spray/problems.ts:302,393,457,541,579` | 401 keeps a backup on the phone. |
| `spray/browseApi.ts:35-60` | GET `/photos/:id/problems`, GET/POST `/walls/:id/foot-rules`, DELETE `/foot-rules/:id` | `spray/browse.ts:237,304,318,368` | `{error, reason}` read. |
| `spray/socialApi.ts:49-67`, `spray/logQueue.ts:45` | social, activity, comments, logs (POST/PATCH/DELETE), like, vote | `spray/social.ts:154-695` | Client ids on log and comment posts. |
| `spray/listsApi.ts:60-94` | lists, list order, benchmark, save, saved, problem lists | `spray/lists.ts:255-852` | Parsed. |
| `spray/resetApi.ts:17-35` | GET `/walls/:id/photos`, `/photos/:id/hold-use`, POST `/hold-check` | `spray/reset.ts:43,98,126` | Parsed. |

### Setter (`/api/setter`, all through `call()` unless noted)

| Client | Method + path | Handler |
|---|---|---|
| `api.ts:91,102,105` | GET `/me`, `/gyms/:slug`, `/gyms/:slug/due` | `setter/staff.ts:10`, `gym.ts:32`, `due.ts:96` |
| `api.ts:114`, `PlanScreen.tsx:126`, `board/StartDay.tsx:41` | GET/PUT `/gyms/:slug/day/:date` | `day.ts:196,215` |
| `api.ts:140,162,166,228,231` | GET `/walls/:id`, GET/PUT `/climbs/:id`, GET `/climbs/:id/walls`, POST `/climbs/tag` | `wall.ts:43`, `climbs.ts:194,211,202,103` |
| `api.ts:169,174,182,188,196,265` | GET `set-dates`, `assignment`, `targets`, `tasks`, `calendar`, `floor` | `assignment.ts:27,35`, `targets.ts:36`, `tasks.ts:92,187`, `floor.ts:21` |
| `api.ts:204-215`, `apiData.ts:83-93` | GET `reports/setters`, `spread`, `climbs`, `engagement` | `reports.ts:114,207,251,330` |
| `day/jobs.ts:75,80` | GET/POST `/gyms/:slug/jobs`, POST `/jobs/:id/edit|off|open|publish`, POST `/gyms/:slug/climbs/:id/set`, `/gyms/:slug/swap` | `jobs.ts:89,142,184,387,429,561,236,326` |
| `apiPublish.ts:30-42` | GET `day/:date/ready`, POST `day/:date/publish`, `/climbs/:id/publish`, `/sets/:id/publish` | `publishDay.ts:68,105,171`, `sets.ts:169` |
| `BoardScreen.tsx:111-146` | POST `/sets/:id/stretches/:n/claim|release`, `/climbs/:id/take|move|release` | `claims.ts:170,214,257,314,298` |
| `apiSwaps.ts:5-9` | POST `/climbs/swap`, PUT `/climbs/:id/pair`, `/finished` | `swaps.ts:20,97,138` |
| `WallScreen.tsx:289-300,789`, `GymScreen.tsx:413`, `AddClimbDialog.tsx:21`, `ResetScreen.tsx:102-104` | POST `/climbs/strip`, DELETE `/climbs/:id`, PUT `/sets/:id`, POST `/climbs`, `/sets/:id/fill`, `/walls/:id/sets` | `strip.ts:66,102`, `sets.ts:103,222,130,70` |
| `apiAdmin.ts:37-83` | admin walls, drawing, settings, live-set, label, order, retire, restore, delete, line, set delete, staff role, edit-many | `admin.ts:122-484`, `sets.ts:256,269`, `climbs.ts:298` |
| `TargetsScreen.tsx:67,105,175`, `GymScreen.tsx:87,129` | PUT `settings`, `targets`, `/walls/:id/settings`, POST `adopt` | `targets.ts:67,55`, `due.ts:163`, `gym.ts:62` |
| `apiRopes.ts:10-22` | GET `ropes`, PUT `/walls/:id/rope`, `rope-rotation`, `/climbs/:id/route`, POST `strip-anchors` | `ropes.ts:110,138,162,176,196` |
| `apiData.ts:45-73,78` | climber-view, real-grades, gym-menu, contacts, auto-reports, auto-report-runs, feedback | `climberView.ts:23,31,47`, `gymMenu.ts:21,28`, `contacts.ts:22-66`, `autoReports.ts:165-235`, `feedback.ts:113` |
| `apiData.ts:99` (`<a href download>`) | GET `export/:report.csv` | `exports.ts:107,128` (broken in the native app: api-contract-2) |
| `apiLive.ts:43-57` | notices, notices/read, push settings/subscribe/native/unsubscribe | `notices.ts:18-100` |
| `apiTags.ts:7`, `TagsScreen.tsx:136-248` | GET/POST/PUT/DELETE tags | `tags.ts:61,67,87,111` |
| `ColorsScreen.tsx:94-297` | GET/POST/DELETE `clashes`, POST/PUT/DELETE `colors` | `colors.ts:97,115,124,25,36,54` |
| `TasksScreen.tsx:59-185`, `CalendarScreen.tsx:67` | tasks create/edit/done/undone/delete, PUT `days-off` | `tasks.ts:103,116,130,137,144,171` |
| `UsersScreen.tsx:88,103`, `setters/SettersScreen.tsx:22` | POST/DELETE staff, GET `setters` | `staff.ts:49,63`, `setterCards.ts:52` |
| `board/ResetPlan.ts:94,100` | GET/POST `plans/reset` | `resetPlan.ts:112,181` |
| `apiMedia.ts:19-83` | media status, climb/set media GET/PUT, DELETE `/media/:id`, `<img src>` `/media/:id/file` | `media.ts:208-318` (503 `media_off` in production: no binding) |
| `plastic/apiPlastic.ts:30-45` | GET `/gyms/:slug/plastic`, GET/POST `day/:date/plastic[/:wall]` | `plasticSend.ts:172,178,198` |

## Endpoints with no caller in the web app

Confirmed by grepping the distinctive path segment across `apps/web/src` (non-test, non-lab), allowing for paths built from variables.

- POST `/api/me/grade/seen` (`routes/me.ts:108`). Nothing calls it and nothing reads `Me.gradeSeen`, yet `/api/me` runs a query for it on every call (`routes/me.ts:78`).
- POST `/api/reactions` (`routes/reactions.ts:18`): the client function `postReaction` exists (`session.ts:116`) but nothing imports it.
- PUT `/api/setter/gyms/:slug/tag-settings` (`setter/climberView.ts:62`).
- GET `/api/setter/gyms/:slug/wall-labels` (`setter/admin.ts:103`).
- POST `/api/setter/climbs/:id/style` (`setter/claims.ts:357`).
- GET `/api/setter/gyms/:slug/staff` (`setter/staff.ts:42`), GET `.../colors` (`setter/colors.ts:19`), GET `.../days-off` (`setter/tasks.ts:156`): the lists arrive inside other payloads; only the writes are called.
- Ops-only by design, no UI: GET `/api/health`, GET `/api/admin/sync`, GET `/api/setter/gyms/:slug/media/sweep`.
- GET `/api/gyms/:slug/crews` is called only by the TV page.

No client call points at a route that does not exist.

## Findings

### api-contract-1 (medium, defect): recap links do not work in the iOS/Android app
`apps/web/src/map/WallSheet.tsx:995` and `apps/web/src/profile/TrophyCase.tsx:67` are plain links to `/api/recap/:setId`, which needs the player's session (`routes/recap.ts:23`). The native shim only wraps `fetch` and `WebSocket`.
- WallSheet's link has `download`, so `externalHref` returns null (`native/feel.ts:15`) and the WebView itself navigates to `capacitor://localhost/api/recap/...`, a path the bundled app does not have. The climber leaves the map for a dead page.
- TrophyCase's link has `target="_blank"`, so it opens `https://vektclimb.com/api/recap/...` in the in-app browser, which has no bearer token and no cookie. The answer is `{"error":"unauthorized"}` as raw text.
Scenario: a Silver Street climber with a banked set opens the wall sheet in the iOS app and taps "New set recap". Not verified on a device (read from code only).
Fix: on native, fetch the SVG through `fetch` (which carries the token) and show it from a blob URL or the share sheet, as export already special-cases native.

### api-contract-2 (medium, defect): setter CSV downloads and setter media use bare `/api` links, which fail in the native app
`apps/web/src/setter/apiData.ts:99` builds `/api/setter/gyms/:slug/export/*.csv` for `<a href download>` in `ReportsScreen.tsx:150,225,388` and `data/ExportScreen.tsx:45`. Same mechanism as finding 1: `download` makes `externalHref` step aside, and the WebView asks `capacitor://localhost` for the file. Setter media (`media/Thumb.tsx:14,30`, `RowThumb.tsx:22`, `ClimbMedia.tsx:100`) puts the server's relative signed URL straight into `src`, unlike beta clips which go through `apiUrl()` (`beta/useBeta.ts:20`). Media is off in production today (no binding), so that half is latent.
Scenario: a head setter opens Reports in the iOS app and taps a CSV link; nothing downloads. Not verified on a device.
Fix: route these through `apiUrl()` for media and a fetch-to-blob (or "open on vektclimb.com") for CSV on native.

### api-contract-3 (medium, design-choice): nothing tells an installed app it is too old, and the app parses answers strictly
The native app ships a bundled web build (`capacitor.config.ts`: "Never set server.url") and talks to the live worker. Almost every read does `Schema.parse` with closed enums; `/api/health` returns a version that no client reads. The sharpest case is the log: `postLog` (`apps/web/src/log/useLogQueue.tsx:38`) parses `LogResponseSchema`, whose `kind`, `reason` (`LOG_REASONS`) and reject reasons are closed enums (`packages/shared/src/api.ts:421,441-451`). A parse error is not a `LogPostError`, so `sync()` falls to `retry()` (`useLogQueue.tsx:233`).
Scenario: a new reason is added on the server. A phone on last month's build logs a send; the server saves it; the phone cannot read the answer, keeps the send as "waiting" and reposts it every minute for good. The same skew turns any read whose shape grew a new enum value into "Couldn't load".
Fix options for the owner: a minimum-version field on `/api/me` or `/api/health` with an "update the app" screen; or make response enums tolerant (`.catch()` / fall back to a string) and treat an unreadable 2xx on `/api/log` as accepted.

### api-contract-4 (medium, defect): no request has a timeout, and queries never pass their abort signal
Only the spray photo upload (`spray/api.ts:60`) and the beta XHR (`beta/useBeta.ts:126`) time out. None of the other ~130 fetches has an `AbortController`, and no `queryFn` forwards TanStack's `signal`. The write queues run one request at a time behind a promise chain (`log/queue.ts:162,184`; `tryQueue.ts:101`; `setter/day/jobs.ts:130`).
Scenario: gym wifi accepts the connection and then stalls. `POST /api/log` (`useLogQueue.tsx:30`) hangs until the OS gives up (about a minute on iOS, longer elsewhere); every later LOG waits behind it and the climber sees "queued" with good signal back. Navigating away from a slow screen also leaves its request running.
Fix: one small `fetchWithTimeout` (10–15 s for JSON calls) used by the queues first, and `({ signal })` passed through in the query functions.

### api-contract-5 (medium, defect): the setter day queue throws a waiting change away after about 10 seconds of server trouble, or on an ended sign-in
`apps/web/src/setter/day/jobs.ts:151` keeps a change only for "no connection" or a 5xx, and a 5xx only for four tries 2.5 s apart. After that, and at once for a 401, the change is dropped together with everything built on it (`:159`), the phone's saved copy is rewritten without it (`keep()` at `:91`), and the board says "That didn't go through. Try again." (`DayBoard.tsx:141`). The sibling queue treats 5xx and 401 as "about the moment, not the save" and keeps waiting (`setter/live/offlineQueue.ts:101`).
Scenario A (likelier): the worker or D1 answers 500 for 10 seconds (a deploy, a D1 blip) while a setter has six boulder edits waiting. The first one is dropped after four tries, then each of the others in turn if the trouble lasts; the setter has to redo them.
Scenario B: the setter signs out in another tab, or the session is revoked, with changes waiting: each comes back 401 and is removed. (Normal expiry is unlikely mid-shift: no custom session length is set in `auth.ts`, so Better Auth's rolling default applies.)
Fix: keep the change on 5xx without a try limit (back off instead), and on 401 stop the loop, keep the list and resume after sign-in.

### api-contract-6 (low, defect): a successful day change whose answer cannot be parsed is reported as refused
Same block (`setter/day/jobs.ts:136,151-161`): `JobsReadSchema.parse(await send(...))` sits inside the `try`. A parse error is not a `SetterError`, so the change (already applied on the server) is dropped with an empty refusal code and a console error.
Scenario: version skew or an unexpected null in the jobs read; the setter is told the press did not take when it did. The next poll corrects the screen, but the message is wrong.
Fix: parse outside the send's try, or on parse failure refetch and drop the change without calling `onRefused`.

### api-contract-7 (low, defect): a try can count twice
`POST /api/climbs/:id/tries` takes `{delta, at}` with no client id (`apps/worker/src/routes/projects.ts:13-42`), and the queue re-posts a row whose answer was lost (`apps/web/src/log/tryQueue.ts:66-69`). The file's own header says so.
Scenario: + Try on weak signal; the server counts it, the answer is lost, the row is re-sent: 2 tries, and "sent on try N" is off by one for that climb.
Fix: send the row's own id and keep a small `(user_id, client_id)` table or column for dedupe, as `/api/log` does.

### api-contract-8 (low, defect): climb and session comments can post twice; spray comments cannot
`postClimbComment` (`apps/web/src/climb/useClimbComments.ts:20`) and `postComment` (`sessions/Comments.tsx:20`) send only `{body}`; the handlers mint the id (`routes/climbComments.ts:91`, `routes/sessionDetail.ts:221`). Spray comments send their own id (`spray/socialApi.ts:64`) and replay safely.
Scenario: the post reaches the server, the answer is lost, the climber sees an error and presses Post again: two identical comments.
Fix: client-made id in the body with `INSERT OR IGNORE`, the spray pattern.

### api-contract-9 (low, defect): a session that ends mid-use shows "Couldn't load", not "Sign in"
Only `GET /api/me` treats 401 as signed out (`apps/web/src/session.ts:13`) and only that call clears the native token (`native/shim.ts:73`). The profile, weeks, sessions, inbox, sent and league reads throw a plain `Error` on any non-2xx (`profile/useProfile.ts:9`, `sessions/useWeeks.ts:9`, `sessions/useSessions.ts:9`, `inbox/useInbox.ts:11`) and nothing invalidates the `me` query.
Scenario: the session is revoked (or the server errors) while the app is open. Screens with an error branch show a load error whose Retry fails again; the You view's trophy block has no error branch at all and stays on "Reading your trophies." (`you/YouView.tsx:179`, the query has `retry: false`). It clears only when `/api/me` goes stale (30 s) and is refetched by a focus or remount. A few screens already do it right (`climber/api.ts:17`, `spray/copy.ts:11`).
Fix: one shared reader that, on 401, invalidates `ME_KEY`.

### api-contract-10 (low, defect): dead endpoints and one dead field
Listed above under "Endpoints with no caller". The one with a running cost is `gradeSeen`: `/api/me` queries `player_grades` on every call (`apps/worker/src/routes/me.ts:78-98`) for a field no client reads, and its writer `POST /api/me/grade/seen` (`:108`) is never called. `postReaction` (`apps/web/src/session.ts:116`) is an unused export.
Fix: remove them, or note in STATUS that they are parked.

### api-contract-11 (low, defect): three refusal shapes and two non-JSON ones
Climber and setter routes answer `{error, field}`; spray answers `{error, reason}` (`spray/browse.ts`, read at `spray/browseApi.ts:22`); Plastic send answers `{error, message}` (`setter/plasticSend.ts:161-168`). `index.ts` has no `app.onError` or `app.notFound`, so an uncaught throw is the text "Internal Server Error" and an unknown `/api` path is the text "404 Not Found". Each client helper copes (`.json().catch()`), but the setter then shows the code `http_500` and each area needs its own reader.
Scenario: a D1 error inside a setter handler surfaces as an unexplained "That didn't go through" with no code in logs on the client side.
Fix: an `app.onError` and `app.notFound` that answer `{error:'server_error'}` / `{error:'not_found'}`, and settle on one detail key.

### api-contract-12 (low, defect): responses trusted without the shared schema
Casts instead of parses: `screens/Stack.tsx:25` and `live/useGymLive.ts:102` (`GymState`), `safety/api.ts:45,112,123`, `push/api.ts:9,28`, `log/TagStep.tsx:177`, `health/sync.ts:11`, `sessions/ascentApi.ts:32`, `session.ts:113,117`, and 15 `call<T>()` sites in the setter app (for example `ResetScreen.tsx:104`, `apiRopes.ts:22`, `TagsScreen.tsx:136,200,248`, `ColorsScreen.tsx:94`). `call()` also returns `null` for any 2xx without a JSON body (`setter/api.ts:61`), which a cast then hides.
Scenario: a handler renames a field; the typed side compiles, the screen reads `undefined`.
Fix: parse where a schema exists; for the rest, low priority.

### api-contract-13 (low, defect): the same grade ceiling is written three times in shared code
`MAX_BOULDER_GRADE = 17` (`packages/shared/src/setterRopes.ts:21`), `JobGradeSchema ... .max(17)` (`packages/shared/src/setterJobs.ts:18`) and `const MAX_GRADE = 17` (`logbookImport.ts:15`), next to a different `MAX_GRADE = 26` for ropes (`setter.ts:31`). The web side is clean: its grade, reason and tier tables are typed from shared (`setter/grades.ts`, `sessions/SessionsSection.tsx:18`, `screens/AdminReports.tsx:20`), so the compiler catches a missing key.
Scenario: the boulder ceiling moves to V18 in one place; the day board refuses a grade the wall editor accepts.
Fix: use `MAX_BOULDER_GRADE` in the other two.

### api-contract-14 (low, design-choice): a Plastic send that loses its connection says "Try again"
`plasticCall` only wraps HTTP answers (`apps/web/src/setter/plastic/apiPlastic.ts:14-23`); a dropped connection throws a `TypeError`, which `refusalText` maps to "That didn't go through. Try again." (`:79`). The send may be running or finished on the server. It is safe (verified in `plastic/write.ts`, see the top of these notes; the page also re-reads the preview at `PlasticSendScreen.tsx:68`), but the words point the owner at the one action the careful path avoids.
Fix: for a non-HTTP failure show the same line as `send_stopped`: "Open this page again to see what got there."

### api-contract-15 (low, defect): three day-board refusals have no words and fall to "Try again"
`REFUSED` in `apps/web/src/setter/day/DayBoard.tsx:55-71` has no entry for `not_finished` (`setter/jobs.ts:569`: a set goes up whole), `busy` (`jobs.ts:232,270,375`: twelve lost races in a row) or `not_run_by_vekt` (`requireVektRun`). All three show "That didn't go through. Try again." (`DayBoard.tsx:141`).
Scenario: two setters on one wall; one clears a boulder's grade while the other presses Publish. The publisher is told to try again, which will be refused again until the boulder is finished.
Fix: add the three lines ("One boulder isn't finished yet.", "Busy right now. Try again in a moment.", "Plastic runs this gym, so this is off.").

## Smaller things seen, not counted as findings

- The spray log queue clears a row on any 409 (`spray/logQueue.ts:68`). `duplicate_client_id` is rightly final; `problem_changed` (`spray/social.ts:123`) is answered when the write gate lost a race and might succeed on a retry. I did not read the gate SQL closely enough to say a queued log can be lost this way; worth a look by whoever fixes the queues.
- `/api/me` computes `gradeBadges` and reads `player_grades` on every call; see api-contract-10.
- Whether `/setter` has a way in from the native app's own screens was not checked; the routes are in the same bundle, so a setter can reach them. The `climbs.csv` link is hidden below the `lg` width, so on a phone only the `setters.csv`, `spread.csv` and Export-screen links are tappable.
- Not compared: `apps/worker/src/grade.ts` against the web's grade labels, and `apps/web/src/styles/palette.ts` `ACCENT_INKS` against `packages/shared/src/inks.ts`.
- Setter request and response bodies were not compared handler by handler; the setter rows of the table match on method, path and (where the client parses) the shared schema name only.

## Not shipped

`apps/web/src/lab` was excluded from every grep. Beta clips and setter media are built and wired but answer "off" in production (no R2 binding). The feed, crews and checklist calls only run with `?extras=1`.
