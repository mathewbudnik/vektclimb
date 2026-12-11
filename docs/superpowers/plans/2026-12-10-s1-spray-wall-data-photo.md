# S1 Spray wall data and photo: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each gym gets up to two spray walls, each with a fixed angle, a name and a photo. Staff add a wall, then take or choose a photo of it, check the preview and publish it. Signed-in climbers see a published spray wall from the map's gym sheet and open it at `/spray/<wallId>`, which shows the wall's name, angle and photo. S1 has no holds, problems or logging: those are S2–S5.

**Architecture:**
- **Tables.** Two new tables in migration `0073` (re-check the number at build time: the K25 plan is being written in parallel; take the next free number if `0073` is gone):
  - `spray_walls`: one row per spray wall (gym, name, fixed angle, symmetric, draft / published / retired, the current photo).
  - `spray_wall_photos`: one row per uploaded photo. A photo is a draft until published; publishing gives it the wall's next version number and makes it the wall's `current_photo_id`. Published photo rows are never deleted or overwritten, so S2's holds and S6's "old problems stay on their photo" can key on the photo id.
- **Storage.** Photo bytes go in the existing `BLOBS` KV namespace under `spray/<gymId>/<wallId>/<photoId>.<ext>`. A key is written once and never overwritten (the photo id is the version). No R2, no new namespace, nothing that needs billing.
- **Routes.** One new folder, `apps/worker/src/spray/`:
  - `routes.ts`: `sprayGymRoutes` (mounted on `/api/gyms`) and `sprayRoutes` (mounted on `/api/spray`):
    - `GET /api/gyms/:slug/spray-walls`
    - `POST /api/gyms/:slug/spray-walls` (staff)
    - `GET /api/spray/walls/:id`
    - `PATCH /api/spray/walls/:id` (staff)
    - `PUT /api/spray/walls/:id/photo` (staff; the raw image is the body)
    - `POST /api/spray/walls/:id/publish` (staff)
    - `POST /api/spray/walls/:id/retire` (staff)
    - `GET /api/spray/photos/:id` (the bytes)
  - `image.ts`: a pure `inspectImage(bytes)` that checks magic bytes and file structure, reads width and height, and strips metadata segments. It never decodes pixels.
  - `body.ts`: `readImageBody(c, max)`, a byte version of K24's streamed `readBody` (stops at the cap whatever `Content-Length` says).
- **Who is staff.** K14's read-only `staffAt(c, gymId)` in `routes/gymPage.ts` gains the word `export` and nothing else. The spray routes import it. It matches the session email to a live `setter_staff` row at that gym, or `OWNER_EMAILS`, and never writes. Nothing under `apps/worker/src/setter/` is edited or called.
- **Game-free.** Spray walls are not rows in `walls`, so the Plastic sync, territory, the league, XP, bounties and the map payload (`routes/gym.ts`) never see them. Nothing new reads `gameOn` or `GAME_OFF_GYMS`.
- **Web.** A new `apps/web/src/spray/` folder:
  - `SprayWallLinks` (the gym-sheet row, fed by its own query), `AddSprayWallSheet` (staff form, also used to edit), `SprayWallScreen` (`/spray/$wallId`, with a router-free `SprayWallView`), `StaffPhotoPanel` (take or choose, preview, publish, retire), `photo.ts` (downscale and re-encode in the browser, failing closed), `usePhotoUrl.ts` (authed `fetch` → blob → object URL, so the Capacitor app's bearer token is sent).
  - `map/GymSheet.tsx` gains one optional prop, `spray?: React.ReactNode`, rendered once in each of its two header branches right after the `Gym page` line (the same two places K14's `onGymPage` sits).
  - `screens/Map.tsx` passes it; `router.tsx` gains one route.
  - The iso map canvas is not touched.

**Tech Stack:** Cloudflare Worker (Hono, D1, Workers KV), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture with `setter-fixture.ts` `addStaff` and `owner`; web tests use `renderToStaticMarkup` and `vi.mock`), Playwright (mocked API).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S1 (:679): "Spray wall data and photo. The tables in §6.8, two spray walls per gym each with its fixed angle, take or upload a photo and publish it (stored in the existing `BLOBS` KV namespace), and each spray wall as a place on the gym map." Done when: "Both Silver Street spray walls (40°, 30°) with their photos open from the map, locally". Waits on: nothing.
- §6.8 (:502-516): where it lives (one more place on the gym map, `/spray/$wallId`, full-screen photo, VEKT's own look), the proposed tables (`spray_walls` with gym, name, fixed angle, symmetric; `spray_photos` with wall, version, width, height, storage key; `spray_holds`, `spray_problems`, `spray_problem_holds` later), photo storage in `BLOBS` under a `spray/` prefix (KV: 1 GB per account, 25 MiB per value), spray sends not counting in the territory game by default.
- §6.9 (:518-536): parity rows. S1 covers "Wall photo" (with S2 for holds). Partial and full resets keep old problems on their photo version (S6). Mirror on symmetric walls (S8). Offline browsing (S4).
- §6.1 and §6.6: one photo per wall; borrow "old problems survive a reset on the photo they were set on"; don't copy paid resets or deleting problems on reset.
- §10 answer 7 (:632): two spray walls per gym, each at a fixed angle that never changes (Silver Street 40° and 30°, Katy the same); no LEDs; the order is photo, publish, mark holds, then problems (S1 → S2 → S3 → S5).
- §11 order notes (:710): "S1 touches only new files plus one map entry point."
- S2–S11 rows (:680-700) and the folds under them (S3: setter rules, "?" grades, foot-rule presets; S4: try-me problem; S5: grade history; S10: staff stats), read so the S1 schema needs no risky later change (see Rulings: Schema).
- `docs/research/kaya/stokt/README.md` and `docs/research/kaya/gap-check-2026-12-10.md`: public sources only. Stōkt's own screenshots stay out of VEKT. No Kaya or Stōkt server is called by this plan or its build.

## What exists today (read before starting)

**KV (`BLOBS`)**
- Bound in `apps/worker/wrangler.jsonc:28` and typed `BLOBS: KVNamespace` in `apps/worker/src/index.ts:59`. Today it holds sync state, Plastic auth and recap SVGs (`sets/lifecycle.ts:142`, read by `routes/recap.ts`). Nothing binary is stored yet.
- `routes/recap.ts` serves a KV value through a Worker route. It is the only blob-serving route on KV.
- Locally, `wrangler dev --local` (the `worker` entry in `.claude/launch.json`) emulates KV in `.wrangler/state`.
- Test stub: `apps/worker/test/sets-fixture.ts:55-68` is a `Map<string, string>` with a one-argument `get`. It can't hold bytes or answer `get(key, 'arrayBuffer')`. Task 1 widens it.

**Media code to learn from, not to edit**
- `setter/media.ts` stores setter photos in R2 (off). Its `checkUpload` **requires and trusts** `Content-Length` and never sniffs the bytes. S1 does not copy that: it streams with a cap like K24.
- `routes/imports.ts:37-62` `readBody`: refuses a declared `Content-Length` over the cap with 413, then reads the stream and cancels it at the cap. `apps/worker/test/imports-route.test.ts:51, 491-506` shows how to send a `ReadableStream` body (`duplex: 'half'`) and test the cap.
- `apps/web/src/setter/media/downscale.ts`: re-encodes to JPEG at 2,000 px, but **sends the original file untouched when the browser can't decode it** (HEIC outside Safari). That would upload the camera's EXIF and GPS. S1 writes its own `spray/photo.ts` that refuses instead. `fitWithin(w, h, max)` from that file may be imported (imports from `setter/` are allowed; edits are not).
- Repo-wide, nothing sniffs image magic bytes today.

**Auth and the native app**
- `requirePlayer` (signed in, profile done, 18+, not deleted). `refuseIfSuspended(c, id)` throws 403 `suspended` (`auth.ts:308`).
- The Capacitor app sends its token as a bearer header through the fetch shim (`native/shim.ts`), `credentials: 'omit'`. A plain `<img src="/api/...">` in the app carries no token. `safety/api.ts:83` already does authed `fetch` → `blob()` → `URL.createObjectURL`. S1 does the same for photos.
- `originCheck` refuses a non-GET without a same-site or native `Origin` (403 `bad_origin`) before any route runs.

**Staff**
- `routes/gymPage.ts:56` `staffAt(c, gymId)` (K14): session email, lower-cased, matched to `setter_staff` with `removed_at IS NULL`, or on `OWNER_EMAILS` (`staffId: null`). Read only. Not exported today.
- Test helpers: `setterFixture()` (`signIn`, `addStaff(email, role, gym)`, `call`), `owner(f)` puts an account on `OWNER_EMAILS`; `addMemorial(db)` adds a second gym. See `apps/worker/test/gym-page-route.test.ts:1-40`.

**Gyms**
- `gyms.id` equals the slug (`db/snapshot.ts:209`), seeded by the snapshot import, not by migrations. Katy is `playable: false` (`packages/shared/src/gyms.ts:62`), so it isn't on the map yet.
- So a migration can't seed spray walls (the gym rows may not exist when it runs, and tests' `migratedDb` has none). Staff create them in the app (Rulings).

**Map and gym sheet**
- The gym sheet (`map/GymSheet.tsx`) opens from the map's Walls tool (`data-open-zones`). It has two header branches, Crew Map (`:258-270`) and plain (`:317-329`); each has K14's `{onGymPage && <button data-gym-page …>Gym page</button>}`. It has three list renderings below (crew sections, first-day "New this week", plain walls). The header is the one place shared by every case.
- `Map.tsx:541-563` renders `<GymSheet …>` with `signedIn`, `offline` (`:366`) and `navigate` in scope.
- `design/` may not be edited, and has no spray icon. The iso renderer draws Plastic walls only.

**Migrations**
- Highest today: `0072_logbook_imports.sql`. Style: plain SQL, backticked names, `--> statement-breakpoint`, no foreign keys, few CHECKs. `migratedDb` in `apps/worker/test/d1.ts` applies every file.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Tables S1 creates | **Two:** `spray_walls` and `spray_wall_photos`. Nothing else. | S1 needs a wall and its photos. Holds and problems need the hold editor and problem setter to exist first. | None. |
| Table name | `spray_wall_photos`, not §6.8's `spray_photos`. | Says what it holds; later tables (`spray_holds`, `spray_problems`) keep §6.8's names. | A rename before S2 lands is free. |
| Tables left for later | S2 `spray_holds` (photo id, polygon in 0–1 coordinates of that photo). S3 `spray_problems` (wall id, **photo id**, name, grade or "?", foot rule, setter, draft or public, created, retired) and `spray_problem_holds` (problem, hold, role). S5 sends, votes, likes and comments: reuse the climber tables where they fit, decided in S5. S7 lists, benchmarks and circuits. S9 comps. S10/S11 read sends; no table of their own expected. | §6.8's list, one PR at a time. | None. |
| Schema shaped for later items | `spray_walls.symmetric` now (S8 mirror, named in §6.8). `spray_wall_photos.version` plus `spray_walls.current_photo_id` now (S6 keeps old problems on their photo). Every photo row keeps `width` and `height` (S2's 0–1 polygons need the aspect ratio). Problems will key on `spray_wall_photos.id`, not on the version number. **No CHECK constraints** on status or angle (zod validates): a later state (S6 "resetting", S9 "comp only") is then an app change, not a table rebuild. Foot-rule presets (S3 fold) and leaderboard switches are nullable columns S3/S11 can `ADD COLUMN` safely. | The only later changes SQLite makes hard are constraint changes. Adding a nullable column is cheap. | None found. |
| How the walls come to exist | Staff create them in the app: `Add a spray wall` in the gym sheet, name, angle, and whether it's symmetric. **No seed, no migration rows.** At most **2** non-retired walls per gym (`SPRAY_WALLS_PER_GYM`); a third is 409 `wall_limit`. | Gym rows come from the snapshot import, so a migration can't seed them. Owner: two per gym. The done-when is the staff flow itself. | Katy's two walls wait until Katy is on the map (it isn't playable). Raising the cap is one constant. |
| Names and angles | Name: trimmed, 1 to 40 characters, no `\p{Cc}`/`\p{Cf}` (K11's `ListName` rule), and the comment word filter (`isClean(…, 'comment')`, 400 `name_not_allowed`). Unique per gym among non-retired walls, case-insensitive (a partial unique index on `(gym_id, lower(name))`): 409 `name_taken`. Angle: whole degrees, **0 to 70** (0 is vertical). **Two walls may share an angle.** | Names are what climbers tap, so two "Spray wall" rows would confuse. An angle clash is harmless and a gym may really have two 40° walls. | None. |
| Fixed angle | The angle can be changed only while the wall has never been published (`published_at IS NULL`). After that `PATCH { angleDeg }` is 409 `angle_fixed`. Name and `symmetric` stay editable. | Owner: each angle is fixed and never changes. Before the first publish a typo must be fixable. | A wall rebuilt at a new angle is a new wall (retire the old one). |
| Wall states | `draft` (staff only), `published` (every signed-in player), `retired` (nobody: 404 for staff too in S1). `draft → published` happens only by publishing a photo. `published → retired` and `draft → retired` by `retire`. No un-retire. Retire keeps every row and every KV value. | Nothing half-made reaches climbers. Retired data stays for S5 logbooks and S6. | Bringing a wall back needs a SQL fix or a later "restore". |
| Visibility to climbers | A draft or retired wall answers **404 `not_found`**, byte-equal to an unknown id, on `GET /api/spray/walls/:id` and on its photos, and is left out of the gym list. | A climber can't tell a draft from nothing. | None. |
| Who may write | `staffAt` of **the wall's gym** (any role, or an owner). Every write checks it right after `requirePlayer` and the wall or gym lookup, **before** the body is parsed or read: a non-staff player only ever sees 401, 403 `profile_incomplete`/`deleted`, 400 `bad_slug`, 404 `gym_not_found` / `not_found`, or 403 `not_staff`. Then `refuseIfSuspended` (403 `suspended`). | K14's order. An upload body is only pulled once the sender is known to be staff. | A staff email that differs from the climber-app email can't upload; add it in the setter app's Settings → Users. |
| Staff of gym A at gym B | 403 `not_staff` on every write to B's walls, including a wall id from B used through any route. Rights key on the wall's own `gym_id`, never on a slug the client sends. | Per-gym rights. | None. |
| Upload format | `PUT /api/spray/walls/:id/photo`, the raw image as the body (not multipart), `Content-Type` one of `image/jpeg`, `image/webp`, `image/png` (`SPRAY_PHOTO_TYPES`), else 415 `unsupported_type` before reading. | Same shape as the setter media route; no multipart parser in the Worker. | None. |
| Size cap | **Server cap 4 MiB** (`SPRAY_PHOTO_MAX_BYTES = 4_194_304`), enforced while streaming (`readImageBody`): a declared `Content-Length` over the cap is 413 before reading; a missing or lying length is cut off at the cap with the stream cancelled (413 `too_large`). An empty body is 400 `empty`. The browser aims for **1.5 MB** (`SPRAY_PHOTO_TARGET_BYTES`) at **2,048 px** on the long side (`SPRAY_PHOTO_MAX_SIDE`). Stored width and height must be 320 to 4,096 px per side (`SPRAY_PHOTO_MIN_SIDE`, `SPRAY_PHOTO_SERVER_MAX_SIDE`), else 422 `bad_size`. | KV allows 25 MiB per value and 1 GB per account; at ≤4 MiB, 2 walls × 3 gyms with a reset a month stays far under. 2,048 px is enough to draw holds on in S2. | A very dense wall might need 4 MiB at 2,048 px; the browser steps quality down before it gives up. |
| Bytes check | `inspectImage` checks the magic bytes **and** the structure, without decoding: JPEG must start `FF D8 FF`, walk its segments to a SOF0/1/2 for the size, then after SOS walk the scan data to the first real EOI (inside scan data `FF` is followed only by `00` or `D0`–`D7`), and that EOI must be the last two bytes of the file; PNG must start with its 8-byte signature, have `IHDR` first and `IEND` ending exactly at the end of the file; WebP must be `RIFF….WEBP` with the RIFF size equal to the file length minus 8, and a `VP8 `/`VP8L`/`VP8X` size. Anything else is 422 `not_image`. A sniffed type that differs from `Content-Type` is 415 `type_mismatch`. | Kills the "image plus appended HTML or ZIP" polyglot and wrong-label uploads. No decode means no decompression bomb on the server. | A camera file with trailing padding is refused; the app always re-encodes, so only hand-made uploads meet this. |
| EXIF and GPS | **Stripped twice, failing closed.** The browser always re-encodes through a canvas to JPEG, which drops EXIF; if it can't decode the file it refuses (`photo.ts`), never falling back to the original. The server also splices out JPEG `APP1` (EXIF, XMP), `APP13` (IPTC) and `COM` segments and PNG `eXIf`, `tEXt`, `iTXt`, `zTXt` chunks before storing. A WebP with an `EXIF` or `XMP ` chunk is refused (422 `metadata`) because removing it means rewriting the header. | A phone photo carries the gym's GPS and the device. Some browsers add a small EXIF block to canvas output, so refusing all EXIF would break uploads; stripping can't. | A WebP from some desktop tool is refused; the app never sends WebP. |
| Hostile content that passes | A JPEG with HTML in a segment the strip keeps is stored. It is harmless because the photo route sends the **stored, sniffed** `Content-Type`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` and `Content-Disposition: inline`. | Header defence covers what structure checks can't. | None. |
| People in photos | Upload and publish are staff only. Before Publish the screen says `Check the photo shows only the wall, with no one in it. Climbers at {gym} will see it once you publish.` Every read needs a signed-in 18+ player. No face detection or blurring. | A gym wall photo can catch a climber. Staff are the gym's own people and decide. | A photo with a person can be replaced by publishing a new one; the old one then shows only to staff in S6. Removing a published photo outright is not built (SQL plus a KV delete by the owner). |
| Drafts | One draft photo per wall. A new upload marks the earlier draft `discarded_at` and deletes its KV value (after the new row is in). A draft is visible to that gym's staff only. | A staff member retaking a photo doesn't pile up KV values. | None. |
| Publishing | `POST /api/spray/walls/:id/publish { photoId }`, one `db.batch`: the photo gets `version = coalesce(max(version), 0) + 1` for that wall and `published_at`; the wall gets `current_photo_id`, `status = 'published'` if it was `draft`, and `published_at` if it had none. The photo update is guarded (`published_at IS NULL AND discarded_at IS NULL AND wall_id = ?`); `changes === 0` is **409 `no_photo`**, and the wall is untouched. A missing or bad `photoId` is 400 `invalid`. A retired wall is 404. A unique index on `(wall_id, version)` backs it. | "Publish" never makes a wall visible without a photo. One batch keeps the two rows in step. | None. |
| A later photo (reset) | Publishing again makes the new photo current. Old published photos stay stored and stay readable by signed-in players while the wall is published (S6's old problems open on them). S1 shows only the current photo. | §6.6: keep old problems on their photo; S6 adds the warning and the history. | KV fills slowly with old photos; a full reset each month at 2 MB is 24 MB a year per wall. |
| Rate limit | At most **10 uploads per gym in any rolling hour** (`SPRAY_UPLOADS_PER_HOUR`, worker constant), counted from `spray_wall_photos.created_at` **including discarded rows**. Checked once before reading the body (429 `rate_limited`, nothing read), and again in the insert itself (`INSERT … SELECT … WHERE (count) < ?`); if the guarded insert writes nothing, the KV value just written is deleted and the answer is 429. Wall creation: covered by the 2-wall cap. | Per gym, not per staff member: owners have no staff id, and photos are rare. | Two staff retaking photos together could hit 10 in an hour. One constant. |
| Who is recorded | `created_by_staff` on walls and photos is the `setter_staff.id`, or NULL for an owner with no row there. **No player id** is stored. | Staff work belongs to the gym. | Purge and export need nothing (next row). |
| Purge and export | **Untouched.** The tables hold no player id, no free text from climbers, and no photos of the account holder by design. A purged staff member's walls and photos stay with the gym. | Same as setter-tool rows. | If the owner wants staff uploads tied to a person, a column and a purge line come with it. |
| Caching | Every JSON response: `Cache-Control: private, no-store`, `Vary: Cookie`. The photo route: a **published** photo of a **published** wall answers `Cache-Control: private, max-age=31536000, immutable`, `ETag: "<photoId>"`, and 304 to a matching `If-None-Match`. A draft photo (to its staff) is `private, no-store`. Every 404 on the photo route is `private, no-store`, so a KV value that hasn't reached a data centre yet is never remembered as missing. | The photo id is the version, so a published photo's bytes never change. `private` because reads need a sign-in. | A climber who opened a photo keeps it in their own browser cache after the wall is retired. Acceptable: they had already seen it. |
| How the app loads the photo | Authed `fetch('/api/spray/photos/<id>')` → `blob()` → `URL.createObjectURL`, revoked on unmount (`usePhotoUrl`). Not a bare `<img src>`. | The Capacitor app's token is a bearer header that only the fetch shim sends. The browser's HTTP cache still serves the immutable copy. | None. |
| Signed out | All spray routes need `requirePlayer`. The gym sheet shows no spray row when signed out or offline. `/spray/<id>` signed out shows `Sign in to see this spray wall.` | Every social read needs a sign-in; photos may show people. | Signed-out visitors can't see the walls. |
| Entry point | A one-line row in **both** gym-sheet header branches, right after `Gym page`, through one optional prop `spray?: React.ReactNode`. The row is `SprayWallLinks`: `Spray walls` then a text button per visible wall (`{name} · {angle}°`), and for staff with fewer than 2 walls an `Add a spray wall` text button. Every button is at least 44 px tall. Nothing is drawn on the iso canvas. | The header is the only part every sheet case shares (crew, first day, plain); two walls fit on one line. Drawing on the canvas needs placement data the walls don't have. | Climbers must open Walls first. A marker on the map later needs a spot on the floor plan. |
| Online only | The spray screens don't cache for offline. Offline, the gym sheet shows no spray row and `/spray/<id>` shows `You're offline. The spray wall needs a connection.` | S4 adds offline browsing. | None. |
| Game-off and game-on gyms | Identical responses with `GAME_OFF_GYMS='*'` and `''`. No XP, level, division, territory, crown, ink, scout or bounty anywhere. A spray wall never becomes a `walls` row. | Owner: spray walls are not in the territory game. | None. |
| Phones | Two photo buttons: `Take a photo` (`<input type="file" accept="image/*" capture="environment">`) and `Choose a photo` (no `capture`, so the library opens). HEIC from an iPhone decodes in Safari; where the browser can't decode a file, the app says so and uploads nothing. | `capture` alone hides the photo library on Android. | Android's picker is checked in the emulator (Task 3); iOS on a device is not verified in S1. |

## Global Constraints

- **Done when** (spec S1): both Silver Street spray walls (40° and 30°), with their photos, open from the map, locally. The check (Task 3):
  - Local worker and D1 with migration `0073` applied **locally only**.
  - As a local staff player at `sst`: Map → Walls → `Add a spray wall` twice (`40° wall`, 40; `30° wall`, 30), upload a photo for each, publish each.
  - As a second, non-staff player: Map → Walls shows `Spray walls  40° wall · 40°  30° wall · 30°`; each opens `/spray/<id>` with its photo.
- **Game-free**, 18+ (`requirePlayer` on every route), plain wording (no AI one-liners, no "due", "overdue" or "days left"). The exact strings are in Task 2.
- **Staff check before the body** on every write. A test asserts the upload stream was never pulled for a non-staff player.
- **Read-only staff check.** `routes/gymPage.ts` changes by exactly one word (`export` on `staffAt`). Nothing under `apps/worker/src/setter/` or `apps/web/src/setter/` changes (`git diff --stat` shows neither). A test asserts `setter_staff` is unchanged after an owner creates a wall.
- **No player id, staff id or email** in any spray response. A test greps raw bodies.
- **Never overwrite a KV key, never hard-delete a published photo row.** Draft KV values are deleted only when a newer draft replaces them.
- Ids: `crypto.randomUUID()`.
- Constants, in a new `packages/shared/src/spray.ts`:
  - `SPRAY_WALLS_PER_GYM = 2`
  - `SPRAY_WALL_NAME_MAX = 40`
  - `SPRAY_ANGLE_MIN = 0`, `SPRAY_ANGLE_MAX = 70`
  - `SPRAY_PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' } as const`
  - `SPRAY_PHOTO_MAX_BYTES = 4_194_304`
  - `SPRAY_PHOTO_TARGET_BYTES = 1_500_000`
  - `SPRAY_PHOTO_MAX_SIDE = 2048`
  - `SPRAY_PHOTO_SERVER_MAX_SIDE = 4096`, `SPRAY_PHOTO_MIN_SIDE = 320`

  `SPRAY_UPLOADS_PER_HOUR = 10` lives in `spray/routes.ts`, as `GYM_POSTS_PER_DAY` does.
- D1 statements: list GET ≈ 6 (`requirePlayer` 2, gym 1, `staffAt` session + 1, walls 1); wall GET ≈ 6; upload ≈ 8 (player 2, wall 1, staff 2, suspension 1, rate pre-check 1, insert-and-discard batch 1) plus one KV put and at most one KV delete. Write the measured counts in the Task 1 commit body. No statement binds a list of ids.
- KV reads: the photo route does one `BLOBS.get(key, 'arrayBuffer')` after the row check. A KV miss is 404 `no-store`.
- Migration `0073_spray_walls.sql`: two `CREATE TABLE`s and their indexes, additive. Remote D1 needs the owner's yes and must be applied **before** the worker that reads the tables is deployed.
- **Off limits:** `apps/web/src/setter/`, `apps/worker/src/setter/` (imports only), `apps/web/src/design/` (import only), `gym/GymPicker.tsx`, the iso renderer (`map/GymMap.tsx`, `map/IsoWall.tsx`), `routes/gym.ts` and the `sst-gym.json` fixture, and the props of `Sheet`, `Switch` and `Frame`.
- Limits on existing files:
  - `routes/gymPage.ts`: one word.
  - `apps/worker/src/index.ts`: two `app.route` lines.
  - `apps/worker/src/db/schema.ts`: mirror the two tables.
  - `GymSheet.tsx`: one optional prop, one line in each header branch.
  - `Map.tsx`: one prop on `<GymSheet>`.
  - `router.tsx`: one route.
  - `apps/worker/test/sets-fixture.ts`: the `BLOBS` stub learns bytes (below); no other change.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile`, then `--project=desktop`

## Review Focus

Each item has a test in the owning task. A reviewer should read these first.

1. **Oversized and hostile uploads** (Task 1, `spray-route.test.ts` and `spray-image.test.ts`). S is staff at SST with a draft wall `w`.
   - A 30 MB `ReadableStream` body with **no** `Content-Length` → 413 `too_large`; the stream's `pull` count shows at most `SPRAY_PHOTO_MAX_BYTES` + one chunk was read and the stream was cancelled; no `spray_wall_photos` row and no KV key.
   - `Content-Length: 30000000` → 413 with zero chunks pulled.
   - A 0-byte body → 400 `empty`.
   - `Content-Type: text/html` or `image/svg+xml` or `image/gif` → 415 `unsupported_type`, nothing read.
   - A PNG sent as `image/jpeg` → 415 `type_mismatch`.
   - A valid JPEG with `<html>…` appended after `FF D9` → 422 `not_image`. The same with `FF D9` added again after the HTML (re-terminated) → 422 `not_image`. A PNG with bytes after `IEND` → 422. A WebP whose RIFF size is wrong → 422. Random bytes → 422.
   - A JPEG with an `APP1` `Exif` segment holding a GPS tag and a `COM` segment → 201; the stored KV bytes contain neither `Exif\0\0` nor the comment text, and still start `FF D8` and end `FF D9`. A PNG with `tEXt` and `eXIf` → 201, stored without them. A WebP with an `EXIF` chunk → 422 `metadata`.
   - A JPEG 200×200 → 422 `bad_size`; 5000×300 → 422 `bad_size`.
   - A JPEG with an HTML string inside an `APP0` segment (kept) → 201, and the photo route answers it with the sniffed `Content-Type: image/jpeg`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`.
2. **Non-staff and other-gym staff writing** (Task 1). P has no staff row; M is staff at Memorial only; O is an owner with no row.
   - P's `PUT …/photo` with a valid JPEG stream: 403 `not_staff`, and the stream was **never pulled**. Same for M on an SST wall. P's and M's `POST /api/gyms/sst/spray-walls`, `PATCH`, `publish`, `retire`: all 403 `not_staff`, byte-equal whatever the body (good, `{}`, a filtered word).
   - A removed staff row (`removed_at` set): 403. A suspended staff member: 403 `suspended` on create and upload, and the stream was never pulled.
   - O creates a wall and uploads at SST: 201; `created_by_staff` is NULL; `setter_staff` is unchanged (same rows, `user_id` still NULL).
   - Signed out: 401. Profile not finished: 403 `profile_incomplete`.
   - The 11th upload at a gym within an hour → 429 `rate_limited` with zero chunks pulled, even when earlier drafts were discarded.
3. **Publishing without a photo** (Task 1).
   - A new draft wall, `publish {}` → 400 `invalid`; `publish { photoId: <random uuid> }` → 409 `no_photo`; the wall stays `draft` and absent for P.
   - `publish` with a photo id from **another** wall (same gym) → 409 `no_photo`, neither wall changes.
   - `publish` with an already-published or discarded photo id → 409 `no_photo`.
   - A good publish: the photo gets version 1, the wall `published` with `current_photo_id`. A second photo published → version 2, now current; photo 1's row and KV value are unchanged and still readable by P.
   - Two parallel publishes of two drafts (upload, upload: the first is discarded) → only the live draft publishes.
4. **Two walls per gym, names and angles** (Task 1).
   - SST: create `40° wall` (40) and `30° wall` (30) → 201 each; a third → 409 `wall_limit`; after retiring one, a third → 201.
   - A second `40° WALL ` (case and spaces) while the first is live → 409 `name_taken`; after the first is retired → 201.
   - The same angle twice with different names → 201.
   - Angle -1, 71, 40.5, `"40"` → 400 `invalid`. Name of 41 characters, an empty name, a name with U+200B → 400 `invalid`. A filtered word → 400 `name_not_allowed`.
   - `PATCH { angleDeg: 35 }` before the first publish → 200; after it → 409 `angle_fixed`; `PATCH { name }` after publish → 200.
   - Ten parallel creates at count 0 leave exactly 2 walls.
5. **Drafts and retired walls hidden; cache headers** (Task 1).
   - P's `GET /api/gyms/sst/spray-walls` lists published walls only; S's lists drafts too, with `canEdit: true`; nobody's lists retired walls.
   - P's `GET /api/spray/walls/<draft>` and `/<retired>` → 404 `not_found`, byte-equal to `/<random uuid>`. S gets the draft (200) and 404 for retired.
   - Photo route:
     - P, a published photo of a published wall → 200 with `Cache-Control: private, max-age=31536000, immutable`, `ETag: "<id>"`; with `If-None-Match: "<id>"` → 304, empty body.
     - P, a draft photo → 404 `private, no-store`, byte-equal to an unknown id. S, the same draft → 200 `private, no-store`, no `ETag`.
     - P, a published photo of a wall later retired → 404.
     - A row whose KV value is missing → 404 `private, no-store`.
   - Every JSON route answers `private, no-store`. No raw response body contains a player id, staff id or email.

**Also checked** (Task 1 unless noted):
- The same GETs with `GAME_OFF_GYMS='*'` and `''` return equal bodies; no key or string names XP, level, division, tier, ink, territory, crown, scout or bounty.
- `SprayWallListSchema.parse` and `SprayWallPageSchema.parse` succeed on every response; exact key sets hold.
- The `walls`, `sets` and `climbs` tables are unchanged after creating and publishing spray walls.
- An unknown slug is 404 `gym_not_found`; a bad slug is 400 `bad_slug`; a wall id longer than 64 or with `/` is 404 without a query.
- Uploading to a retired wall → 404.
- Discarding: upload twice; the first draft row has `discarded_at`, and its KV key is gone; the second is the draft.
- A failing insert batch (stub `DB.batch` to throw once) leaves no KV key behind.
- `inspectImage` unit cases: JPEG progressive (SOF2) size read; a JPEG with a segment length running past the end → `not_image`; PNG `IHDR` not first → `not_image`; WebP `VP8L` and `VP8X` sizes read.

---

### Task 1: Spray tables, image check, routes (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0073_spray_walls.sql`
  - `packages/shared/src/spray.ts`
  - `packages/shared/src/spray.test.ts`
  - `apps/worker/src/spray/image.ts`
  - `apps/worker/src/spray/body.ts`
  - `apps/worker/src/spray/routes.ts`
  - `apps/worker/test/spray-image.test.ts`
  - `apps/worker/test/spray-route.test.ts`
  - `apps/worker/test/spray-images.ts` (test helpers that build tiny JPEG, PNG and WebP byte arrays: `jpeg({ w, h, exif?, comment?, app0Text?, trailing?, sof?: 0 | 2 })`, `png({ w, h, text?, exif?, trailing? })`, `webp({ w, h, kind: 'VP8' | 'VP8L' | 'VP8X', exif?, badSize? })`)
- Modify:
  - `packages/shared/src/index.ts`: `export * from './spray';`
  - `apps/worker/src/db/schema.ts`: mirror both tables (style of `gym_posts`).
  - `apps/worker/src/routes/gymPage.ts`: `async function staffAt` → `export async function staffAt`. Nothing else.
  - `apps/worker/src/index.ts`: `app.route('/api/gyms', sprayGymRoutes)` after the `gymPageRoutes` line (`:114`), and `app.route('/api/spray', sprayRoutes)` after `/api/beta`.
  - `apps/worker/test/sets-fixture.ts`: the `BLOBS` stub stores `string | ArrayBuffer | Uint8Array` values and answers `get(key, type?)` with `'arrayBuffer'` (a copy as `ArrayBuffer`), `'text'` or no type (string, as today). Existing tests keep passing unchanged.

**Interfaces:**
- Migration (exact):
  ```sql
  -- S1: spray walls (Stōkt-style), separate from Plastic `walls`: never synced, never in territory, XP or the league.
  -- No player ids: created_by_staff is the setter_staff row, NULL for an app owner with no row at that gym.
  -- Status (draft|published|retired) and the angle (0-70) are checked in the app, not here, so later states need no rebuild.
  CREATE TABLE `spray_walls` (
  	`id` text PRIMARY KEY NOT NULL,
  	`gym_id` text NOT NULL,
  	`name` text NOT NULL,
  	`angle_deg` integer NOT NULL,
  	`symmetric` integer DEFAULT 0 NOT NULL,
  	`status` text DEFAULT 'draft' NOT NULL,
  	`current_photo_id` text,
  	`created_by_staff` text,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	`published_at` integer,
  	`retired_at` integer
  );--> statement-breakpoint
  CREATE INDEX `spray_walls_gym_idx` ON `spray_walls` (`gym_id`, `status`);--> statement-breakpoint
  CREATE UNIQUE INDEX `spray_walls_gym_name_uq` ON `spray_walls` (`gym_id`, lower(`name`)) WHERE `status` != 'retired';--> statement-breakpoint
  -- One row per uploaded photo. version is NULL while a draft and set once at publish; a published row is never deleted.
  CREATE TABLE `spray_wall_photos` (
  	`id` text PRIMARY KEY NOT NULL,
  	`wall_id` text NOT NULL,
  	`gym_id` text NOT NULL,
  	`version` integer,
  	`blob_key` text NOT NULL,
  	`content_type` text NOT NULL,
  	`bytes` integer NOT NULL,
  	`width` integer NOT NULL,
  	`height` integer NOT NULL,
  	`created_by_staff` text,
  	`created_at` integer NOT NULL,
  	`published_at` integer,
  	`discarded_at` integer
  );--> statement-breakpoint
  CREATE UNIQUE INDEX `spray_wall_photos_version_uq` ON `spray_wall_photos` (`wall_id`, `version`) WHERE `version` IS NOT NULL;--> statement-breakpoint
  CREATE INDEX `spray_wall_photos_wall_idx` ON `spray_wall_photos` (`wall_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `spray_wall_photos_gym_idx` ON `spray_wall_photos` (`gym_id`, `created_at`);
  ```
  `trim` happens in zod, so `lower(name)` is enough for the unique index.
- Shared `spray.ts` (exact shapes; doc comments may be worded freely):
  ```ts
  import { z } from 'zod';
  // constants as listed in Global Constraints
  export const SprayWallStatusSchema = z.enum(['draft', 'published', 'retired']);
  const visible = (s: string) => !/[\p{Cc}\p{Cf}]/u.test(s) && /[^\s]/u.test(s);
  export const SprayWallNameSchema = z.string().trim().min(1).max(SPRAY_WALL_NAME_MAX).refine(visible);
  export const SprayAngleSchema = z.number().int().min(SPRAY_ANGLE_MIN).max(SPRAY_ANGLE_MAX);
  export const SprayWallCreateSchema = z.object({ name: SprayWallNameSchema, angleDeg: SprayAngleSchema, symmetric: z.boolean().default(false) });
  export const SprayWallPatchSchema = z.object({ name: SprayWallNameSchema.optional(), angleDeg: SprayAngleSchema.optional(), symmetric: z.boolean().optional() })
    .refine((p) => p.name !== undefined || p.angleDeg !== undefined || p.symmetric !== undefined);
  export const SprayPublishSchema = z.object({ photoId: z.string().uuid() });
  export const SprayPhotoSchema = z.object({ id: z.string(), width: z.number().int(), height: z.number().int(), version: z.number().int().nullable() });
  export const SprayWallSchema = z.object({
    id: z.string(), name: z.string(), angleDeg: z.number().int(), symmetric: z.boolean(), status: SprayWallStatusSchema,
    photo: SprayPhotoSchema.nullable(),   // the current published photo
  });
  export const SprayWallListSchema = z.object({ canEdit: z.boolean(), canAdd: z.boolean(), walls: z.array(SprayWallSchema).max(SPRAY_WALLS_PER_GYM) });
  export const SprayWallPageSchema = z.object({
    gym: z.object({ slug: z.string(), name: z.string() }),
    wall: SprayWallSchema,
    canEdit: z.boolean(),
    draftPhoto: SprayPhotoSchema.nullable(), // always null for non-staff
    angleLocked: z.boolean(),                // published at least once
  });
  export type SprayWall = z.infer<typeof SprayWallSchema>;
  export type SprayWallList = z.infer<typeof SprayWallListSchema>;
  export type SprayWallPage = z.infer<typeof SprayWallPageSchema>;
  export type SprayPhoto = z.infer<typeof SprayPhotoSchema>;
  export const sprayPhotoTypeOf = (contentType: string): keyof typeof SPRAY_PHOTO_TYPES | null => { /* lower-case, strip params, own-key check */ };
  ```
  `canAdd` is `canEdit && liveWalls < SPRAY_WALLS_PER_GYM`. A wall that has status `retired` never appears in a response.
- `spray/body.ts`: `export async function readImageBody(c: C, max: number): Promise<Uint8Array>`. Copy `readBody`'s loop (`routes/imports.ts:38-53`): 413 `{ error: 'too_large', max }` when `Content-Length` > max (before reading) or when the stream passes max (after `reader.cancel()`); 400 `{ error: 'empty' }` when zero bytes arrive. Returns the bytes. No text decoding.
- `spray/image.ts`:
  ```ts
  export type Inspected =
    | { ok: true; type: 'image/jpeg' | 'image/png' | 'image/webp'; width: number; height: number; bytes: Uint8Array } // bytes = stripped copy
    | { ok: false; error: 'not_image' | 'metadata' };
  export function inspectImage(input: Uint8Array): Inspected;
  ```
  - JPEG: `FF D8 FF` start. Walk markers from offset 2: each segment `FF xx` with a 2-byte big-endian length (markers `D0`–`D7`, `01` have none). Leave `E1` (APP1), `ED` (APP13) and `FE` (COM) segments out of the output; copy every other segment. Read height/width from `C0`, `C1` or `C2`. At `DA` (SOS) copy the rest unchanged, while walking the scan data: a `FF` followed by `00` or `D0`–`D7` is scan data, a `FF D9` is the end of the image and must be the file's last two bytes (anything after it, even data that ends in another `FF D9`, is `not_image`). The walk must never run past the end. No SOF before SOS → `not_image`.
  - PNG: 8-byte signature, then chunks (4-byte length, 4-byte type, data, 4-byte CRC). `IHDR` first (width, height at data offsets 0 and 4). Drop `eXIf`, `tEXt`, `iTXt`, `zTXt`. The `IEND` chunk must end exactly at the file's end.
  - WebP: `RIFF`, little-endian size = length − 8, `WEBP`. Chunks: `VP8 ` (size from the frame header at data offset 6: 14-bit width and height), `VP8L` (signature `0x2F`, 14-bit width−1 and height−1), `VP8X` (24-bit width−1 and height−1 at data offsets 4 and 7). Any `EXIF` or `XMP ` chunk → `metadata`. Not stripped.
  - Size limits (`bad_size`) are checked by the route, not here.
- `spray/routes.ts`:
  - Header comment: S1 spray walls; staff are read with K14's `staffAt` (read only); bytes live in `BLOBS` under `spray/`; game-free; never a `walls` row.
  - `const NO_STORE = 'private, no-store'`, `const IMMUTABLE = 'private, max-age=31536000, immutable'`, `const HOUR_MS = 3_600_000`, `export const SPRAY_UPLOADS_PER_HOUR = 10`.
  - `fail(error, status, extra?)` and `notStaff()` as in `gymPage.ts`, all with `NO_STORE`.
  - `wallFor(c, id, opts: { staffView: boolean })`: refuses ids not matching `/^[\w-]{1,64}$/` with 404 (no query); `SELECT … FROM spray_walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?`; 404 `not_found` when missing, retired, or draft and not `staffView`.
  - **`GET /api/gyms/:slug/spray-walls`**: `requirePlayer`; `NO_STORE` + `Vary: Cookie`; slug and gym as K14's `gymFor` (`GymSlugSchema`, `gymBySlug`); `staffAt`; one read of the gym's non-retired walls with their current photo (`LEFT JOIN spray_wall_photos p ON p.id = w.current_photo_id`), filtered to `status = 'published'` unless staff; ordered `angle_deg DESC, lower(name), id`. Parse with `SprayWallListSchema`.
  - **`POST /api/gyms/:slug/spray-walls`**: `requirePlayer`; gym; `staffAt` else 403; parse `SprayWallCreateSchema` else 400 `{ error: 'invalid' }`; `refuseIfSuspended`; `isClean(name, 'comment')` else 400 `name_not_allowed`; one statement:
    ```sql
    INSERT INTO spray_walls (id, gym_id, name, angle_deg, symmetric, status, created_by_staff, created_at, updated_at)
    SELECT ?1, ?2, ?3, ?4, ?5, 'draft', ?6, ?7, ?7
    WHERE (SELECT count(*) FROM spray_walls WHERE gym_id = ?2 AND status != 'retired') < ?8
    ```
    A unique-index error → 409 `name_taken`; `changes === 0` → 409 `wall_limit`. 201 with the `SprayWall`.
  - **`GET /api/spray/walls/:id`**: `requirePlayer`; `NO_STORE` + `Vary: Cookie`; read the wall row (with gym), then `staffAt(c, wall.gym_id)`; apply the visibility rule (draft only to staff, retired to nobody); read the current photo and, for staff only, the live draft (`published_at IS NULL AND discarded_at IS NULL`, newest). Parse with `SprayWallPageSchema`. `angleLocked` is `published_at IS NOT NULL`.
  - **`PATCH /api/spray/walls/:id`**: player; wall (staff view); `staffAt(wall.gym_id)` else 403; parse; suspension; filter on a new name; `angleDeg` with `published_at` set → 409 `angle_fixed`; `UPDATE … SET …, updated_at = ? WHERE id = ? AND status != 'retired'` (unique error → 409 `name_taken`). 200 with the `SprayWall`.
  - **`PUT /api/spray/walls/:id/photo`**, in this order:
    1. `requirePlayer`; `NO_STORE`; wall (staff view, so a draft wall is found); `staffAt(wall.gym_id)` else 403; `refuseIfSuspended`.
    2. `sprayPhotoTypeOf(Content-Type)` else 415 `unsupported_type`.
    3. Rate pre-check: `SELECT count(*) FROM spray_wall_photos WHERE gym_id = ? AND created_at > ?` ≥ limit → 429.
    4. `readImageBody(c, SPRAY_PHOTO_MAX_BYTES)`.
    5. `inspectImage`; `not_image` → 422 `{ error: 'not_image' }`; `metadata` → 422 `{ error: 'metadata' }`; sniffed type ≠ header type → 415 `type_mismatch`; a side under 320 or over 4,096 → 422 `bad_size`.
    6. `id = randomUUID()`, `key = spray/<gymId>/<wallId>/<id>.<ext>`; `BLOBS.put(key, stripped)`.
    7. One `db.batch`:
       - the guarded insert (`INSERT … SELECT … WHERE (SELECT count(*) … created_at > ?) < ?`);
       - `UPDATE spray_wall_photos SET discarded_at = ? WHERE wall_id = ? AND published_at IS NULL AND discarded_at IS NULL AND id != ?1 AND EXISTS (SELECT 1 FROM spray_wall_photos WHERE id = ?1) RETURNING blob_key`.
    8. If the batch throws, `BLOBS.delete(key)` and rethrow (no KV value without a row, as `setter/media.ts` `store` does). Insert `changes === 0` → `BLOBS.delete(key)`, 429. Otherwise delete each returned old draft key (best effort), and answer 201 with the `SprayPhoto` (`version: null`).
  - **`POST /api/spray/walls/:id/publish`**: player; wall (staff view); `staffAt` else 403; parse `SprayPublishSchema` else 400 `invalid`; suspension; one `db.batch`:
    ```sql
    UPDATE spray_wall_photos SET published_at = ?1,
      version = (SELECT coalesce(max(version), 0) + 1 FROM spray_wall_photos WHERE wall_id = ?2)
    WHERE id = ?3 AND wall_id = ?2 AND published_at IS NULL AND discarded_at IS NULL;
    UPDATE spray_walls SET current_photo_id = ?3, status = CASE status WHEN 'draft' THEN 'published' ELSE status END,
      published_at = coalesce(published_at, ?1), updated_at = ?1
    WHERE id = ?2 AND status != 'retired'
      AND EXISTS (SELECT 1 FROM spray_wall_photos WHERE id = ?3 AND wall_id = ?2 AND published_at = ?1);
    ```
    First statement `changes === 0` → 409 `no_photo`. 200 with the `SprayWall`.
  - **`POST /api/spray/walls/:id/retire`**: player; wall (staff view); `staffAt` else 403; `UPDATE spray_walls SET status = 'retired', retired_at = ?, updated_at = ? WHERE id = ? AND status != 'retired'`. 204. No suspension check (taking a wall down is always allowed).
  - **`GET /api/spray/photos/:id`**: `requirePlayer`; id shape check (404); one read joining photo and wall; 404 when missing, discarded, wall retired, or (draft photo or draft wall) and not `staffAt(wall.gym_id)`. Published photo of a published wall: `If-None-Match` equal to `"<id>"` → 304 with the same cache headers. Else `BLOBS.get(blob_key, 'arrayBuffer')`, null → 404 `no-store`. Answer the bytes with `Content-Type` from the row, `Content-Length`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Disposition: inline`, and `IMMUTABLE` + `ETag` for published, `NO_STORE` for drafts. `staffAt` is only called for drafts, so a published read costs no session lookup beyond `requirePlayer`.

- [ ] **Step 1: Failing tests (RED).**
  - `spray-image.test.ts`: every `inspectImage` case in Review Focus 1 and "Also checked", on bytes from `spray-images.ts`.
  - `spray-route.test.ts`: `setterFixture()`, `addMemorial`, players with finished profiles (K14's `player` and `staff` helpers), `owner(f)`. A raw upload helper builds `app.request` with `body: ReadableStream`, `duplex: 'half'`, `origin`, the cookie and an optional `content-length`, and returns the response plus the stream's pull count (the `imports-route.test.ts:491-506` pattern). Cover Review Focus 1–5 and every "Also checked" item, and a plain flow: S creates `40° wall`, uploads, publishes; P lists it, opens it, fetches the photo bytes and gets the stripped bytes back.
  - Statement count: wrap `f.env.DB.prepare` with a counter around one list GET, one wall GET and one upload; record the numbers in the commit body and assert at most each plus 2.
  - `spray.test.ts` (shared): the name, angle, create, patch and publish schemas on the Review Focus 4 values; `sprayPhotoTypeOf('IMAGE/JPEG; charset=x') === 'image/jpeg'`, `'image/gif'` → null; `SprayWallListSchema` refuses three walls.
- [ ] **Step 2: Run, confirm RED for the right reasons** (no tables, no routes): `npx vitest run --root apps/worker --maxWorkers=2 test/spray-image.test.ts test/spray-route.test.ts` and `npx vitest run --root packages/shared`.
- [ ] **Step 3: Implement** the migration, schema mirror, shared file, `image.ts`, `body.ts`, `routes.ts`, the two mounts, the `export` word and the KV stub.
- [ ] **Step 4: Worker suite, shared suite and `npm run typecheck`: green.** These pass unchanged: `gym-page-route.test.ts`, `gym-follow-route.test.ts`, `gym-route.test.ts`, `imports-route.test.ts`, `profile.test.ts` and `sync-admin.test.ts` (they use the KV stub), `void-audit.test.ts`, `game-off-guards.test.ts`. `git diff --stat` shows nothing under `apps/worker/src/setter/` and one changed line in `routes/gymPage.ts`.
- [ ] **Step 5: Commit** `feat(spray): spray wall tables, photo upload and publish routes (S1)`. Put the statement counts in the body.

---

### Task 2: Spray wall screen, staff photo panel, entry from the gym sheet (web)

**Files:**
- Create:
  - `apps/web/src/spray/api.ts`
  - `apps/web/src/spray/copy.ts`
  - `apps/web/src/spray/useSpray.ts`
  - `apps/web/src/spray/photo.ts`
  - `apps/web/src/spray/usePhotoUrl.ts`
  - `apps/web/src/spray/SprayWallLinks.tsx`
  - `apps/web/src/spray/AddSprayWallSheet.tsx`
  - `apps/web/src/spray/StaffPhotoPanel.tsx`
  - `apps/web/src/spray/SprayWallScreen.tsx` (`/spray/$wallId`, and the router-free `SprayWallView`)
  - tests: `SprayWallScreen.test.tsx`, `SprayWallLinks.test.tsx`, `StaffPhotoPanel.test.tsx`, `AddSprayWallSheet.test.tsx`, `photo.test.ts`, `copy.test.ts`
- Modify:
  - `apps/web/src/router.tsx`: `createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId', component: SprayWallScreen, pendingComponent: SprayWallLoading, pendingMs: 0 })`, next to `/gym/$slug` (`:229`), imported the way that one is.
  - `apps/web/src/map/GymSheet.tsx`: `Props` gains `spray?: React.ReactNode`; `GymView` destructures it; each header branch gains `{spray}` on the line right after the `data-gym-page` button (`:269`, `:329`). Nothing else.
  - `apps/web/src/screens/Map.tsx`: on `<GymSheet>`, `spray={signedIn && !offline ? <SprayWallLinks slug={payload.gym.slug} gymName={payload.gym.name} onOpen={(wallId) => void navigate({ to: '/spray/$wallId', params: { wallId } })} /> : undefined}`.

**Interfaces:**
- `spray/api.ts`: `sprayListKey(slug)`, `sprayWallKey(id)`; `fetchSprayWalls(slug)`, `fetchSprayWall(id)` (404 → null; other non-OK throws `ApiError(status, code)`; 401 recognised with `signedOut` from `climber/api.ts`); `createSprayWall(slug, body)`, `patchSprayWall(id, body)`, `uploadSprayPhoto(id, blob)` (`PUT`, `Content-Type: blob.type`, the blob as the body), `publishSprayPhoto(id, photoId)`, `retireSprayWall(id)`; all `credentials: 'same-origin'`, parsed with the shared schemas (dynamic `import('@vekt/shared')`, as `lists/api.ts`).
- `spray/photo.ts`: `prepareSprayPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }>`:
  - `createImageBitmap(file, { imageOrientation: 'from-image' })`; failure throws `PhotoError('unreadable')`. **Never** returns the original file.
  - Size with `fitWithin(w, h, SPRAY_PHOTO_MAX_SIDE)` (import from `setter/media/downscale`); a result under 320 on a side throws `PhotoError('too_small')`.
  - `toBlob('image/jpeg', q)` for `q` in `[0.85, 0.75, 0.65]`, stopping at the first ≤ `SPRAY_PHOTO_TARGET_BYTES`; if none fits, redraw at 1,600 px and try `0.65`; if still over `SPRAY_PHOTO_MAX_BYTES`, throw `PhotoError('too_large')`; a result over the target but under the server cap is sent.
  - `bitmap.close()` in every path.
- `spray/usePhotoUrl.ts`: `usePhotoUrl(photoId: string | null): { url: string | null; failed: boolean; retry: () => void }`; authed `fetch` → `blob()` → `createObjectURL`; revokes the previous URL on change and unmount.
- `spray/copy.ts` (exact strings):
  - `angleLine(deg)` → `${deg}°`; `wallLinkLabel(w)` → `${w.name} · ${w.angleDeg}°`.
  - `uploadError(e: unknown)`:
    - `too_large` → `This photo is too big. Try another one.`
    - `unsupported_type`, `type_mismatch`, `not_image` → `This file isn't a photo the app can use. Try a JPEG.`
    - `metadata` → `This photo has camera data the app can't remove. Take or choose it again in the app.`
    - `bad_size`, `too_small` → `This photo is too small. Use one at least 320 pixels on each side.`
    - `unreadable` → `This photo couldn't be read on this device. Try another one, or a JPEG.`
    - `rate_limited` → `This gym has uploaded 10 photos in the last hour. Try again later.`
    - `suspended` → `Your account can't upload right now.`
    - `not_staff` → `Only this gym's staff can add photos.`
    - anything else → `Couldn't upload. Check your connection and try again.`
  - `wallError(e)`: `name_taken` → `This gym already has a spray wall with that name.`; `wall_limit` → `This gym already has 2 spray walls. Retire one to add another.`; `name_not_allowed` → `That name has words that aren't allowed.`; `invalid` → `Names can be 1 to 40 characters. Angles are whole degrees from 0 to 70.`; `angle_fixed` → `The angle can't change once the wall is published.`; else `Couldn't save. Check your connection and try again.`
  - `publishError(e)`: `no_photo` → `Upload a photo first.`; else `Couldn't publish. Check your connection and try again.`
- `SprayWallLinks({ slug, gymName, onOpen })`: `useQuery(sprayListKey(slug))` (`retry: false`, `staleTime: 30_000`). Renders **nothing** while loading, on error, or when there are no walls and `!canAdd`. Otherwise one wrapping row (`data-spray-walls`, `flex flex-wrap items-center gap-x-1`): muted `Spray walls`, then a `TEXT_ACTION`-style button per wall (`data-spray-wall={id}`, `min-h-11`, label `wallLinkLabel`; for staff, a draft adds muted ` · Draft`), then for `canAdd` a button `Add a spray wall` (`data-add-spray-wall`) that opens `AddSprayWallSheet`; a created wall navigates with `onOpen(id)`.
- `AddSprayWallSheet({ slug, gymName, wall?, angleLocked?, onDone, onClose })`: `Sheet title={wall ? 'Edit spray wall' : 'Add a spray wall'}` (`safety/PersonMenu`'s `Sheet`). Fields:
  - `Name` text input, `maxLength={40}`.
  - `Angle` number input (`inputMode="numeric"`, `min 0`, `max 70`, step 1) with a `°` suffix and the help line `How far the wall leans past vertical. It can't change once the wall is published.`; `disabled` with that line when `angleLocked`.
  - `Switch label="The holds are mirrored left to right"` (`push/NotificationSettings`'s `Switch`).
  - Button `Add wall` / `Save` (`pill`), disabled while empty or sending; errors from `wallError` in a `role="alert"` line, input kept.
- `SprayWallView({ wallId, back })`, inside `Frame title={wall name or 'Spray wall'}`:
  - Offline (`navigator.onLine === false` or a network failure): `You're offline. The spray wall needs a connection.` + `Try again`.
  - Signed out / profile not finished / 401: `Sign in to see this spray wall.` with the `Sign in` / `Finish profile` link (copy `gympage/GymPage.tsx`'s branch).
  - Loading: `Loading the spray wall` (`aria-busy`). Error: `Couldn't load the spray wall.` + `Try again`. Null (404): `<p data-spray-missing>This spray wall isn't available.</p>` + `Back to the map` link to `/`.
  - Line under the title: `{angleLine} · {gym name}`, plus ` · Draft` for staff on a draft.
  - The photo: `<img data-spray-photo src={url} alt="Photo of {name}, the {angle}° spray wall at {gym}" className="w-full max-h-[70dvh] object-contain bg-tile">` with `width`/`height` attributes from the payload (no layout jump). While the bytes load: a box of the photo's aspect ratio with `Loading the photo`. If the fetch fails: `Couldn't load the photo.` + `Try again`.
  - No published photo (staff on a draft wall): `No photo yet.`
  - For climbers, under the photo: muted `Problems for this wall aren't in the app yet.`
  - `canEdit`: `<StaffPhotoPanel …/>` below.
  - No pinch zoom in S1 (S2 builds it for the hold editor; S4 reuses it).
- `StaffPhotoPanel({ page })`, a `<section aria-labelledby>` headed `For staff`:
  - Status: draft → `Draft: climbers can't see this wall yet.`; published → `Published. Climbers signed in to VEKT can see it.`
  - Two buttons, each a `<label>` with `pill` styling around a hidden `<input type="file" accept="image/*">`, `min-h-11`: `Take a photo` (`capture="environment"`) and `Choose a photo` (no `capture`). The input's value is cleared after each pick.
  - After a pick: `Preparing the photo` → `Uploading the photo` (`role="status"`), then the uploaded draft shows (from `page.draftPhoto`, refetched) with `Check the photo shows only the wall, with no one in it. Climbers at {gym} will see it once you publish.` and a `Publish this photo` button (`pill`, `data-publish-photo`). On a wall that already has a photo the button reads `Publish this photo` too, and the note adds `It replaces the current photo.`
  - Errors from `uploadError` / `publishError` in a `role="alert"` line.
  - `Edit name or angle` text button → `AddSprayWallSheet` in edit mode.
  - `Retire this wall` text button → inline confirm `Retire {name}? Climbers won't see it any more, and it can't be brought back in the app.` with `Retire` / `Cancel`; on success navigate to `/`.
  - All buttons ≥ 44 px, inset focus rings (`focus-visible:outline-offset-[-2px]`, the K14 classes), no new colours (one indigo accent from `pill`).
- No XP, level, division, territory, ink, crown, scout or bounty anywhere.

- [ ] **Step 1: Failing tests (RED).**
  - `SprayWallScreen.test.tsx` (`renderToStaticMarkup`, `vi.mock` of `./useSpray`, `./usePhotoUrl`, `../session` and the router, as `gympage/GymPage.test.tsx` does): every state's exact strings; the photo's `alt`, `width`, `height`; staff see `For staff`, non-staff don't; a draft shows ` · Draft` to staff; `No photo yet.` on a photo-less draft; no game words in the visible text.
  - `SprayWallLinks.test.tsx`: nothing rendered while loading, on error, or with `{ walls: [], canAdd: false }`; two walls render `40° wall · 40°` and `30° wall · 30°` in that order; `Add a spray wall` only with `canAdd`.
  - `StaffPhotoPanel.test.tsx`: both file inputs exist, only the first has `capture`; the publish note and button appear only with a draft photo; each `uploadError` and `publishError` string through mocked failing mutations; the retire confirm text.
  - `AddSprayWallSheet.test.tsx`: labels, help line, disabled angle when `angleLocked`, each `wallError` string.
  - `photo.test.ts` (stub `createImageBitmap`, `document.createElement('canvas')` and `toBlob`): a decode failure throws `unreadable` and never returns the file; 4000×3000 is drawn at 2048×1536; quality steps down until ≤ 1.5 MB; still too big after 1,600 px → `too_large`; `close()` called every time.
  - `copy.test.ts`: every string above.
  - `GymSheet.test.tsx`: the `spray` node renders in both header branches when passed and not when absent; existing cases pass unchanged.
- [ ] **Step 2: Run, confirm RED:** `npx vitest run --root apps/web src/spray src/map/GymSheet.test.tsx`.
- [ ] **Step 3: Implement.** Then the web suite and `npm run typecheck`: green. `git diff --stat` shows nothing under `apps/web/src/setter/`, `apps/web/src/design/`, `map/GymMap.tsx` or `map/IsoWall.tsx`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md verification rule): `preview_start` the local app (`dev`) with the local worker (`worker`, `--local`) and migration 0073 applied locally only, signed in as a local test player with a local `setter_staff` row at `sst`. Map → Walls → `Add a spray wall` → `/spray/<id>` → `Choose a photo` (any local JPEG of a wall, no people) → preview → `Publish this photo`. At 390 px and desktop; console clean. At 390 px, with the gym sheet open as staff with two walls (the longest `Spray walls` row), the Walls list below the header is still visible and scrolls. Screenshot at 390 px. Task 3 does the two-player done-when.
- [ ] **Step 5: Commit** `feat(spray): spray wall screen, staff photo upload, gym sheet links (S1)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray.spec.ts`
- Modify: `docs/STATUS.md`

**Interfaces:** consumes Tasks 1–2.

- [ ] **Step 1: e2e** (`spray.spec.ts`, mocked API in the style of `gym-page.spec.ts`):
  - The test image is made in the page (`page.evaluate`: a 1200×900 canvas with drawn shapes → `toDataURL('image/jpeg')`), then passed to `setInputFiles` as a buffer. No image file is committed.
  - Climber: Map → `data-open-zones` → `Spray walls` row shows two walls, steepest first; tapping `40° wall · 40°` goes to `/spray/<id>`; the photo request goes to `/api/spray/photos/<id>` and the `<img>` gets a `blob:` URL; `Problems for this wall aren't in the app yet.` shows; no `For staff`.
  - Staff: `Add a spray wall` → fill `40° wall`, `40` → `Add wall` sends `POST /api/gyms/sst/spray-walls` with `{ name, angleDeg: 40, symmetric: false }` and lands on `/spray/<id>`; `Choose a photo` sends `PUT /api/spray/walls/<id>/photo` with `Content-Type: image/jpeg` and a body under 1.5 MB; the preview note shows; `Publish this photo` sends `POST …/publish { photoId }`; the status reads `Published…`.
  - A mocked 409 `wall_limit`, 413 `too_large` and 409 `no_photo` each show their line.
  - Retire: confirm → `POST …/retire` → back on the map.
  - `/spray/<unknown>` mocked 404 → `This spray wall isn't available.`
  - Signed out: no `Spray walls` row; `/spray/<id>` → `Sign in to see this spray wall.`
  - No console errors.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray.spec.ts --project=mobile`, then `--project=desktop`: green. Then the sweep: worker, shared and web suites, `npm run typecheck`, and the e2e specs that open the gym sheet: `map.spec.ts`, `gym-page.spec.ts`, `crew-map.spec.ts`, `log.spec.ts`, `shell.spec.ts`. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: Verification rule (CLAUDE.md), the done-when.**
  - `preview_start` `worker` and `dev`. Apply 0073 with `npm run db:migrate:local` (**never** `--remote`).
  - Two local test players from preview sign-in (values from the project's seed or fixtures, never real credentials), in two browser contexts. For S, insert a `setter_staff` row at `sst` with S's preview email (`wrangler d1 execute … --local`). Don't touch `.dev.vars`.
  - As S at 390 px: Map → Walls → `Add a spray wall` → `40° wall`, 40 → `Choose a photo` (a local wall photo with no people; never committed) → `Publish this photo`. Back on the map, `Add a spray wall` → `30° wall`, 30 → photo → publish. The `Add a spray wall` button is gone (2 walls).
  - Check KV: `npx wrangler kv key list --binding BLOBS --local --prefix spray/ --cwd apps/worker` lists two keys; the stored size is under 1.5 MB each.
  - As P (not staff) at 390 px and desktop: Map → Walls shows both; each opens its photo; no staff controls. A second load of the same photo is served from the browser cache (DevTools network: from disk or memory cache, or a 304).
  - Repeat P's view in the Android emulator if available (`Choose a photo` opens the Android picker for S; `Take a photo` opens the camera), then stop the emulator. Console clean.
  - Screenshots: the gym sheet with the `Spray walls` row at 390 px; S's staff panel with the preview and publish note at 390 px; P's `/spray/<id>` at 390 px and desktop.
- [ ] **Step 4: STATUS row** under K24, same format:
  - Description: "S1 spray walls: staff add up to two spray walls per gym (name, fixed angle 0–70°, mirrored or not) from Map → Walls → Add a spray wall, take or choose a photo (shrunk and re-encoded on the phone, camera data removed on the phone and again on the server, 4 MB cap, 10 uploads an hour per gym), check the preview and publish it; signed-in climbers open each published wall from the gym sheet at `/spray/<id>` and see its photo. Photos are stored in the existing `BLOBS` KV namespace; a new photo becomes the current one and old published photos are kept for S6. No holds, problems or logging yet; spray walls are not in the game (`docs/superpowers/plans/2026-12-10-s1-spray-wall-data-photo.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop with a staff and a non-staff player; Android-checked or not (say which). Not pushed. Migration 0073 is local only: remote D1 needs the owner's yes and must be applied BEFORE the worker is deployed. The real Silver Street photos are the owner's to take."
- [ ] **Step 5: Commit** `test(spray): spray walls end to end, status (S1)`.

## Out of scope

- Holds (S2), problems (S3), browsing and offline (S4), logging, votes, likes and comments (S5), the reset warning and photo history (S6), lists and benchmarks (S7), mirror (S8), comps (S9), stats (S10), leaderboards (S11).
- Pinch zoom on the photo (S2 builds it).
- Seeding walls by migration, and Katy's walls (Katy is not on the map yet).
- A marker for spray walls on the iso map canvas, and a spray icon in `design/`.
- Photo straightening, stitching several photos, automatic hold detection.
- Removing a published photo from the app (owner: SQL plus a KV delete).
- Un-retiring a wall.
- Signed-out viewing.
- R2, or any paid service. Any remote migration, push or deploy (the owner's yes).
