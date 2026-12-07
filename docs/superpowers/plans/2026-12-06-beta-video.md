# Beta Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Climbers attach one short send or try clip per climb. Signed-in climbers watch every climber's beta from the wall sheet and the session page.

**Architecture:**
- Clips stream through the worker into an optional R2 binding (`BETA`).
- D1 `beta_clips` links clip → climb → climber.
- Media is served by short-lived HMAC-signed URLs with Range support, so `<video>` works for cookie and bearer sign-ins alike.
- The web app gets a `beta/` folder (data hook, strip, add sheet, full-screen player), wired into `WallSheet`, `SessionPage` and `AdminReports`.

**Tech Stack:** Hono on Cloudflare Workers, D1 (sqlite via `node:sqlite` in tests), R2, Zod in `@vekt/shared`, React 19 + TanStack Query + Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-beta-video-design.md` (mockup `docs/superpowers/specs/beta-video/mockup.html`)

## Global Constraints

- **Limits:**
  - At most 60 s; the client refuses anything over 60.5 s.
  - At most 100,000,000 bytes, checked by the server via `Content-Length`.
  - Poster at most 300,000 bytes, JPEG only.
- **Content types:**
  - Allowed clip types: `video/mp4` (`.mp4`), `video/quicktime` (`.mov`), `video/webm` (`.webm`). Posters `image/jpeg`.
  - The stored type comes from that list, never echoed. Every media response sends `X-Content-Type-Options: nosniff`.
- **Clips and keys:**
  - One clip per `(user_id, climb_id)`; posting again replaces it, deleting the old objects.
  - R2 keys: `beta/<clipId>.<ext>`, `beta/<clipId>.jpg`. The binding is `BETA?: R2Bucket`, optional. Absent means `enabled: false` and no beta UI.
- **Signing and access:**
  - Signed URLs last 3600 s. HMAC-SHA256 over `` `${clipId}.${kind}.${exp}` ``, where kind is `video|poster`. The key is `'beta-clip:' + BETTER_AUTH_SECRET`; the sig is base64url.
  - Watching needs sign-in. The list and counts leave out clips that are held, reported by you, blocked in either direction, or whose climber is deleted (`players.deleted_at`) or suspended (`players.suspended_until > now`).
- **Retention and data:** clips go 30 days after `climbs.removed_at`. The migration is `0033_beta_clips.sql`, local only. No remote migration and no deploy.
- **Look:** Strava-pass tokens (white `#FFFFFF` / `#121214` pages), indigo only on yours, the active state and the primary button. Remix Line icons. Chivo ≤600. The player is black in both themes.
- **Copy (exact):**
  - "Beta"
  - "Add beta"
  - "Post beta"
  - "Send" / "Try"
  - "Sign in to watch beta"
  - "Up to 60 seconds: trim it in Photos first"
  - "Over 100 MB: trim it or record at 1080p"
  - "This video type won't play here. Try an .mp4 or .mov"
  - "Report clip"
  - "Delete clip"
  - "Up to 60 seconds. Climbers signed in to VEKT can watch it. Delete it any time from the clip."
  - "▶ n beta" in row meta: the `play-circle-line` icon, then `` `${n} beta` ``.
- **Repo rules:** don't edit `screens/Profile.tsx` or `Settings.tsx`. After test runs, restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`.

## Review Focus

1. **A tampered or expired media URL:** 403. It never serves another clip's bytes. Task 2 tests `sig` swapped between clips and `exp` in the past.
2. **A Range request** (`bytes=0-1`, `bytes=100-`): 206 with the right `Content-Range` and length. No Range gives 200 with full length. Task 2 tests both.
3. **An upload with no `Content-Length`, a disallowed type** (`text/html`), **or over 100 MB:** 411, 415 and 413, with nothing written to R2. Task 2 tests each, plus that the bucket stays empty.
4. **A replaced clip:** the old video and poster objects are gone, and only one row remains. Task 2 tests that.
5. **A blocked climber's clip, or a clip on a climb you can't see:** absent from both list and counts. Task 2 tests blocks in both directions; Task 3 tests held and reported.

---

### Task 1: Data, shared schemas, binding

**Files:**
- Create: `apps/worker/migrations/0033_beta_clips.sql`
- Modify: `apps/worker/src/db/schema.ts` (add `betaClips`, same shape)
- Modify: `apps/worker/src/index.ts` (`Env` gets `BETA?: R2Bucket`)
- Modify: `apps/worker/wrangler.jsonc` (replace the R2 comment with the commented binding `{ "binding": "BETA", "bucket_name": "vektclimb-assets" }` and the go-live steps)
- Create: `apps/worker/wrangler.local.jsonc` (gitignored; a copy of `wrangler.jsonc` with the binding on, for local `wrangler dev --config wrangler.local.jsonc`)
- Modify: `.gitignore`
- Create: `packages/shared/src/beta.ts`, export it from `packages/shared/src/index.ts`
- Modify: `packages/shared/src/api.ts`: `REPORT_TARGETS` gains `'clip'`
- Test: `packages/shared/src/beta.test.ts`

**Interfaces (produces):**
- `beta_clips(id text pk, user_id text, climb_id text, gym_id text, kind text, duration_ms integer, bytes integer, content_type text, has_poster integer default 0, created_at integer)`
  - Unique index `beta_clips_user_climb_idx(user_id, climb_id)`; index `beta_clips_climb_idx(climb_id, created_at)`.
- From `@vekt/shared`:
  - `BETA_MAX_BYTES = 100_000_000`
  - `BETA_MAX_POSTER_BYTES = 300_000`
  - `BETA_MAX_MS = 60_000`
  - `BETA_CLIP_TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' } as const`
  - `BETA_KINDS = ['send','try'] as const`; `BetaKind`
  - `BetaClipSchema = z.object({ id, userId, name, own: boolean, kind: z.enum(BETA_KINDS), durationMs: number, createdAt: number, videoUrl: string, posterUrl: string.nullable() })`
  - `BetaListSchema = z.object({ enabled: boolean, clips: z.array(BetaClipSchema) })`
  - `BetaCountsSchema = z.object({ enabled: boolean, counts: z.record(z.string(), z.number()) })`
  - `BetaUploadedSchema = z.object({ id: string })`
  - `betaTypeOf(contentType: string): keyof typeof BETA_CLIP_TYPES | null` (lowercases and drops `;` params)

- [ ] Test `betaTypeOf`: `'video/MP4'` → `'video/mp4'`; `'video/quicktime; codecs=hvc1'` → `'video/quicktime'`; `'text/html'` → `null`. Test `BetaListSchema` parses a sample. Run `npx vitest run packages/shared/src/beta.test.ts` and expect FAIL.
- [ ] Implement, run, expect PASS. Run `npm run typecheck` and expect PASS (a `'clip'` target will break exhaustive maps in `reports.ts`; add a `clip` placeholder entry there that Task 3 fills in, or leave the error for Task 3 if it's the only one. Prefer the placeholder so every task typechecks).
- [ ] Check that the worker test DB migrates: `npx vitest run apps/worker/test/health.test.ts`.
- [ ] Commit `feat(beta): beta_clips table, shared schemas, optional R2 binding`.

### Task 2: Worker routes: upload, list, counts, media, delete

**Files:**
- Create: `apps/worker/src/beta.ts` (signing + visibility SQL + object helpers)
- Create: `apps/worker/src/routes/beta.ts`; mount it at `app.route('/api/beta', betaRoutes)` in `index.ts`
- Modify: `apps/worker/test/sets-fixture.ts`: add an in-memory R2 stub `r2` (a Map of key → `{ bytes: Uint8Array, contentType }`) with `put(key, body: ReadableStream|ArrayBuffer|Uint8Array, { httpMetadata })`, `get(key, { range? })` returning `{ body, size, httpMetadata, range }`, `delete(key | keys[])` and `head`. Put it on `env.BETA` and return it from `fixture()` as `r2`. Add the option `fixture({ beta: false })` to leave it off.
- Test: `apps/worker/test/beta-route.test.ts`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces, in `src/beta.ts`:
  - `signMedia(env, clipId: string, kind: 'video'|'poster', now: number): Promise<string>` returns the query string `exp=…&sig=…`.
  - `verifyMedia(env, clipId, kind, exp: string|null, sig: string|null, now): Promise<boolean>`
  - `VISIBLE_CLIPS_SQL`: a SQL fragment with params `(viewerId, now)` that applies every visibility rule (Task 3 adds held/reported; it already exists in the fragment).
  - `deleteClipObjects(env, clipId: string, ext: string): Promise<void>`
- Routes (all JSON responses `Cache-Control: private, no-store`):
  - `GET /climbs/:climbId`: needs sign-in (401 `{error:'signed_out'}`). With no binding: `{enabled:false, clips:[]}`. Clips are ordered own first, then `created_at DESC`. `name` is the climber's display name, honouring name holds the way other lists do (reuse the helper that comments use for names).
  - `GET /counts?climbs=a,b`: at most 100 ids (400 over that); signed in; `{enabled, counts}` with only non-zero entries.
  - `PUT /climbs/:climbId?kind=&durationMs=`:
    - The raw body. The order: signed in → binding (503 `{error:'disabled'}`) → suspended (403) → climb exists with `removed_at IS NULL` (404) → `betaTypeOf(content-type)` (415) → `Content-Length` present (411) and ≤ max (413) → kind valid (400). `durationMs` is clamped to 0–60000.
    - Streams `c.req.raw.body` to `beta/<id>.<ext>`, then upserts the row (`ON CONFLICT(user_id, climb_id) DO UPDATE` with a new id). After commit, deletes the previous clip's objects.
    - Returns 201 `{id}`.
  - `PUT /clips/:id/poster`: owner only (404 otherwise); `image/jpeg` only (415); ≤300,000 (413); sets `has_poster=1`.
  - `DELETE /clips/:id`: owner only; row first, then objects; `{ok:true}`.
  - `GET /media/:id/video` and `/media/:id/poster`:
    - `verifyMedia`, else 403. Missing row or object gives 404.
    - Range support through `BETA.get(key, { range })`, 206 + `Content-Range: bytes s-e/size` + `Accept-Ranges: bytes`.
    - `Content-Type` from the row (poster `image/jpeg`), `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=3600`.

- [ ] **Write failing tests** in `beta-route.test.ts`. Use the `player()` and `call()` helpers from `projects-route.test.ts`; for raw bodies, call `app.request` with `body: new Uint8Array(n)` and explicit `content-type`/`content-length` headers. Seed a set and a climb, as `projects-route.test.ts` does.
  - `upload stores the clip and lists it with signed urls`: status 201; `r2.has('beta/<id>.mp4')`; the list has `own: true`, `kind: 'send'`, `videoUrl` matching `/^\/api\/beta\/media\/[^/]+\/video\?exp=\d+&sig=/`.
  - `signed out list is 401`.
  - `disabled without binding`: `fixture({beta:false})` gives `{enabled:false, clips:[]}`, and PUT gives 503.
  - `rejects html 415, no length 411, over 100 MB 413, removed climb 404, and writes nothing`: `r2.size === 0` after all four.
  - `second upload replaces the first and deletes its objects`: one row, the old keys gone.
  - `poster: owner only, jpeg only, ≤300000`.
  - `media: valid sig 200 full body; range bytes=0-1 206 'bytes 0-1/<n>' length 2; bytes=100- 206; expired 403; sig from another clip 403; nosniff header present`.
  - `blocked either way hides clips in list and counts`: insert into `blocks` each way.
  - `deleted or suspended climber's clip hidden`.
  - `delete: owner only, removes row and objects`.
  - `counts: over 100 ids 400; only non-zero`.
- [ ] Run `npx vitest run apps/worker/test/beta-route.test.ts` and expect FAIL.
- [ ] Implement `src/beta.ts` (Web Crypto `crypto.subtle` HMAC; compare sigs in constant time) and `routes/beta.ts`.
- [ ] Run the file and the full worker suite (`npm test -w apps/worker`). Expect PASS.
- [ ] Commit `feat(beta): upload, list, counts, signed media with range, delete`.

### Task 3: Reports, admin, purge, export, sweep

**Files:**
- Modify: `apps/worker/src/routes/reports.ts`:
  - `clip` target: owner `SELECT user_id AS owner, 1 AS named FROM beta_clips WHERE id = ?`; `refreshNames` returns early as for comments.
  - Admin label: `` `${grade} ${hold} · ${wall} clip by ${name}` `` (join `climbs`/`walls`/`players`).
  - Remove: delete the row and call `deleteClipObjects`.
- Modify: `apps/worker/src/beta.ts`: `VISIBLE_CLIPS_SQL` excludes `moderation_holds` with `resolved_at IS NULL` and the viewer's own `reports` on `('clip', id)`.
- Modify: `apps/worker/src/purge.ts`:
  - Before the batch, list the player's clips and delete their objects.
  - In the batch, delete `reports`/`moderation_holds` on their clips, then `beta_clips WHERE user_id = ?` (add it to `OWN_TABLES` after the reports deletion).
- Modify: `apps/worker/src/routes/export.ts`: `betaClips: [{ climbId, gradeLabel, holdColor, wall, kind, durationMs, bytes, createdAt }]`.
- Create: `sweepBeta(env, now): Promise<{ swept: number }>` in `src/beta.ts`. It deletes clips (objects first) whose climb has `removed_at <= now - 30 days`, at most 50 per run. Call it in `index.ts` `scheduled` next to `purgeDeleted`, in its own try/catch.
- Modify: `apps/web/src/screens/AdminReports.tsx`: a clip item shows its label and an "Open clip" link to `/?climb=<climbId>` if a climb deep link exists. Otherwise label only.
- Test: extend `apps/worker/test/reports.test.ts`, `purge.test.ts`, `export-route.test.ts`; add sweep cases to `beta-route.test.ts`.

- [ ] Failing tests:
  - `three reporters hide a clip from list and counts; reporter sees it hidden at once after one report`.
  - `admin remove deletes row and objects`.
  - `admin label reads 'V4 Yellow · The Arch clip by Lena'` (use the fixture's real names).
  - `purge removes clips, their objects, reports and holds`.
  - `export lists own clips without urls`.
  - `sweep deletes clips 30 days after removal, keeps 29-day ones`.
- [ ] Run them and expect FAIL. Implement. Run the full worker suite and expect PASS.
- [ ] Commit `feat(beta): clip reports, purge, export, 30-day sweep`.

### Task 4: Session detail carries clips

**Files:**
- Modify: `packages/shared/src/feed.ts`: `SessionDetailSchema.climbs[]` gains `climbId: z.string()` and `clipId: z.string().nullable()` (the session climber's visible clip on that climb).
- Modify: the session detail route (`apps/worker/src/routes/sessions*.ts`, the handler behind `GET /api/sessions/:id`): left-join `beta_clips` on `(user_id = session owner, climb_id)`, applying `VISIBLE_CLIPS_SQL` for the viewer.
- Test: `apps/worker/test/session-detail-route.test.ts`

- [ ] Failing test: `session climbs carry the climber's clip id; hidden when blocked`. Run, FAIL; implement; full worker suite PASS; `npm run typecheck` PASS (fix any web type fallout with the minimal change).
- [ ] Commit `feat(beta): session detail climbs carry clip ids`.

### Task 5: Web beta components

**Files (create in `apps/web/src/beta/`):**
- `useBeta.ts`:
  - `useBetaList(climbId: string | null, signedIn: boolean)` (key `['beta', climbId]`).
  - `useBetaCounts(climbIds: string[], signedIn: boolean)` (key `['beta-counts', sortedIds.join()]`).
  - `uploadBeta({ climbId, file, kind, durationMs, poster }, onProgress: (sent:number,total:number)=>void): Promise<{id}>`. XHR PUT with credentials, plus the bearer header if the app's fetch helper adds one (reuse its token getter). Then the poster PUT.
  - `deleteBeta(id)`. Invalidate `['beta', climbId]` and `['beta-counts']` after mutations.
- `media.ts`:
  - `readClip(file: File): Promise<{ durationMs: number; poster: Blob | null }>` (an off-DOM `<video>`, seek to `min(1, d/2)`, canvas ≤360 px, `toBlob('image/jpeg', 0.8)`; poster `null` on failure).
  - `clipProblem(file: File, durationMs: number): string | null` returns the exact copy for over 60.5 s, over 100,000,000 bytes, or a type outside `BETA_CLIP_TYPES` (empty `file.type` with a `.mov`/`.mp4` name is accepted).
- `BetaStrip.tsx`:
  - Props `{ climbId, name, signedIn, sentHere: boolean }`. Renders nothing when `enabled` is false.
  - Signed out: one muted line, "Sign in to watch beta".
  - Otherwise: header "Beta" and "n clips"; the Add beta tile (or "Your beta" first when you have a clip, still tappable to replace); tiles of 72×104, radius 10, poster or a neutral gradient, `m:ss` length, "Try" tag, and the first name under each (yours in accent text).
  - Opens `BetaPlayer` and `AddBetaSheet`. `data-beta-strip`, `data-beta-clip={id}`, `data-beta-add`.
- `AddBetaSheet.tsx`: a bottom sheet per the mockup.
  - The hidden `<input type="file" accept="video/*">` opens on mount.
  - Preview tile, then the Send/Try segment (default `sentHere ? 'send' : 'try'`).
  - Problems from `clipProblem` replace the button.
  - Uploading replaces "Post beta" with a bar and "Uploading · x of y MB". The fine-print copy sits below.
  - Errors from the server (413/415) map to the same copy.
- `BetaPlayer.tsx`:
  - A fixed full-screen black overlay (`role="dialog"`, `aria-label` "Beta for {name}").
  - Segment bars at top; close (`close-line`) and mute toggle (starts muted, `playsInline`, autoplay).
  - Tap the left or right third, or swipe, for previous/next. Esc or close shuts it.
  - Bottom: avatar initials, name ("You" for own), "Sent · Dec 4" or "Try · Dec 4", and a seek bar from `timeupdate`.
  - "…" menu: for others, "Report clip" (reuse the report sheet in `safety/`; extend `ReportMenu`'s target type to include `'clip'`) and Block (reuse `PersonMenu`'s block action). For own, "Delete clip" (confirm, then `deleteBeta`).
  - `data-beta-player`.
- Tests: `media.test.ts` (`clipProblem` cases with exact copy), `BetaStrip.test.tsx` (disabled renders nothing; signed out line; own clip first and tile count; "Try" tag), with the fetch mocking used in `projects/` or `sessions/` tests.

- [ ] Failing tests, run (`npx vitest run apps/web/src/beta`), FAIL; implement; PASS; `npm run typecheck` PASS.
- [ ] Commit `feat(beta): strip, add sheet and player`.

### Task 6: Wire into the wall sheet, session page, e2e

**Files:**
- Modify: `apps/web/src/map/WallSheet.tsx`:
  - Render `<BetaStrip>` right after `<TryStrip>` on the picked row, and also when `showStrip` is false but a climb is picked.
  - `useBetaCounts` for the listed climbs; a "▶ n beta" meta part in the row's grey line (`data-climb-beta={n}`).
- Modify: `apps/web/src/sessions/SessionPage.tsx`: in `ClimbRow`, when `c.clipId`, a 44 px button with `play-circle-line`, `aria-label` "Watch beta, {grade} {wall}". It opens `BetaPlayer` for `c.climbId`, starting at `c.clipId`.
- Modify: `apps/worker` local seeding, if needed: a dev-only script `apps/worker/scripts/seed-beta.mjs` that PUTs 3 clips via the API for the click-through (uses `docs` fixture videos generated by ffmpeg into the scratchpad, not committed). Optional; the e2e covers the upload.
- Create: `apps/web/e2e/fixtures/beta-tiny.mp4` (≤50 KB, 2 s, generated once with ffmpeg `testsrc`).
- Test: `apps/web/e2e/beta.spec.ts`. Follow the existing signed-in e2e mocking pattern (`7cfb0d5` mocks climbs/projects/progress): mock `/api/beta/*`. Pick a climb; the strip shows the mocked clips; Add beta → `setInputFiles(beta-tiny.mp4)` → Post beta → the PUT is sent with `content-type: video/mp4`; open a clip and the player dialog is visible; close.

- [ ] Write the e2e and run `npx playwright test apps/web/e2e/beta.spec.ts`; expect FAIL. Implement the wiring. Run it again and the existing wall-sheet/session specs; expect PASS. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] Commit `feat(beta): beta on the wall sheet and session page`.

### Task 7: STATUS and go-live notes

- [ ] Add an In progress row to `docs/STATUS.md`: branch `claude/beta-video-d5513a`, PR open, migration 0033 local only. The go-live steps: enable R2, `npx wrangler r2 bucket create vektclimb-assets`, uncomment the `BETA` binding, `npm run db:migrate:remote`, `npm run deploy`. Commit `docs: STATUS row for beta video`.
