# S2 Hold editor: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A gym's staff mark the holds on a spray wall's published photo from their phone. Each hold is an outline (a polygon) on the photo. Staff tap the photo to drop a new outline, then drag its points to fit the hold, move it, resize it or delete it, with pinch zoom and pan, undo and redo, and an explicit Save. Climbers get the same pinch-zoom viewer on `/spray/<id>` (S1 deferred it to S2) and a read route for the holds that S3 to S5 will draw on. S2 has no problems, roles or logging: those are S3 to S5.

**Architecture:**
- **Tables.** Migration `0074_spray_holds.sql` (re-check the number at build time and take the next free one; the drizzle `meta/_journal.json` stops at 0034 and is not updated for later migrations, so add no journal entry):
  - `spray_holds`: one row per hold. It belongs to a **photo** (`spray_wall_photos.id`), never to a wall, so S6's reset leaves old problems on the old photo's holds. Points are stored as JSON text of `[x, y]` pairs in 0..1 of that photo's width and height. A deleted hold is **soft-deleted** (`removed_at`), so a hold id that S3 to S10 point at always resolves.
  - `spray_hold_saves`: one row per save. It is the rate-limit count, the concurrency token that every statement in the save batch is guarded on, and a record of who changed the holds (staff id, never a player id).
  - `spray_wall_photos` gains `holds_version integer NOT NULL DEFAULT 0` (`ALTER TABLE … ADD COLUMN`, which SQLite does in place).
- **Geometry in one place.** `packages/shared/src/sprayHolds.ts` holds the constants, the zod schemas and the pure geometry: rounding, area, simple-polygon check, point in polygon, hit-testing, the tap-placed ring, scaling and moving. The worker validates with it, the editor draws and hit-tests with it, and S3/S4 reuse it.
- **Routes.** A new `apps/worker/src/spray/holds.ts` exports `sprayHoldRoutes`, mounted on `/api/spray` beside S1's `sprayRoutes`:
  - `GET /api/spray/photos/:id/holds` (any signed-in 18+ player who may see that photo; staff also learn whether it is editable)
  - `PUT /api/spray/photos/:id/holds` (staff of the photo's gym; the whole hold set for that photo, with the version it was based on)
- **Web.** In `apps/web/src/spray/`:
  - `viewer.ts`: pure pan and zoom maths (photo pixels to screen and back, fit, zoom about a point, pinch, clamp).
  - `gesture.ts`: a pure pointer state machine (`step(state, event) → { state, intents }`) that turns pointer events into tap, pan, pinch, drag-hold and drag-point intents, with slop and mode rules.
  - `PhotoViewer.tsx`: the photo plus an SVG overlay inside one transformed layer, driven by the two pure files. Used by the climber screen (no outlines) and by the editor.
  - `holdEdits.ts`: the editor's pure state (holds, selection, undo and redo stacks, dirty flag) as a reducer.
  - `HoldEditor.tsx` at `/spray/$wallId/holds` (router-free `HoldEditorView` for tests), with `useHolds.ts` and a local backup of unsaved work.
  - `SprayWallScreen.tsx`'s `<img>` becomes `PhotoViewer`; `StaffPhotoPanel.tsx` gains a `Mark holds` link.

**Tech Stack:** Cloudflare Worker (Hono, D1), zod in `packages/shared`, React 19 + TanStack Router/Query, Vitest (worker tests on the `sets-fixture` SQLite fixture with `setter-fixture.ts`; web tests use `renderToStaticMarkup` and `vi.mock`, with no DOM library, so all gesture and editor logic is tested as pure functions), Playwright (mocked API, synthetic pointer events).

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S2 (:680): "Hold editor for staff: draw, move, reshape and delete hold outlines on the photo, with pinch zoom on a phone". Done when: "50 holds marked on a phone without a desktop". Waits on: S1 (done, `docs/STATUS.md` S1 row).
- §6.1 step 4: holds are "polygons that follow the hold's shape, not circles; chips on a volume can be separate holds"; the editor does reshape, split, add, delete (Stōkt's is desktop only).
- §6.6 borrow 1: "Polygon holds on one straightened wall photo. Mark them by hand first; automatic detection later." Borrow 2: roles shown by shape (tails, double outline, fill). Borrow 6: old problems survive a reset on their photo.
- §6.8: `spray_holds (photo version, polygon in 0–1 coordinates)`; `spray_problem_holds (problem, hold, role)` in S3.
- §6.9: "Wall photo, polygon holds, editor (fix, split, add, delete)" → S1, S2. Resets keep old problems on their photo (S6). Mirror (S8). Offline (S4).
- §10 answer 7: the order is photo, publish, mark holds, then problems.
- Rows S3 to S11 and the folds (:711-714), read so S2's schema needs no rework: S3 taps holds and stores (problem, hold, role) and adds setter rules where staff "fix holds after sends"; S4 filters "by hold" and caches for offline; S6 warns "what a removed hold breaks" and adds a hold heatmap; S8 mirrors on symmetric walls; S10 heatmap counts hold use.
- S1 plan `docs/superpowers/plans/2026-12-10-s1-spray-wall-data-photo.md` and its code (`apps/worker/src/spray/*`, `0073_spray_walls.sql`, `apps/web/src/spray/*`, `packages/shared/src/spray.ts`) are the base.
- `docs/research/kaya/stokt/README.md` (public store screenshots, described only) and `docs/research/kaya/gap-check-2026-12-10.md`. No Kaya or Stōkt server is called by this plan or its build.

## What exists today (read before starting)

- **S1 routes** (`spray/routes.ts`): `fail`, `notStaff`, `NO_STORE`, `ID_SHAPE` and `wallFor` are module-private. Staff are K14's `staffAt(c, gymId)` (exported from `routes/gymPage.ts`). The photo route `GET /api/spray/photos/:id` answers 404 `not_found` `private, no-store` when the photo is missing, discarded, its wall retired, or (a draft photo or draft wall) and the caller isn't staff. A published photo of a published wall is every signed-in player's. Old published photos stay readable.
- **Publishing** gives a photo `version` and `published_at` and makes it `spray_walls.current_photo_id`. A wall becomes `published` only by publishing a photo, so a published photo always belongs to a published or retired wall.
- **`spray/body.ts` `readImageBody(c, max)`** streams the body to a byte cap (413 `too_large` before reading when `Content-Length` says so; 400 `empty`). S2 reuses it for the JSON body and decodes with `TextDecoder('utf-8', { fatal: true })`.
- **K24 `routes/imports.ts`** chunks rows into `json_each(?)` statements under a 64 KB JSON budget (`JSON_BUDGET`, `commitRows`), guards every chunk on the header row with `WHERE EXISTS`, and runs all of it in one `db.batch`. S2 copies that shape.
- **Map camera** (`map/camera.ts`, `map/useCamera.ts`): iso-projected and rotating, so not reusable here, but `useCamera.ts` shows the repo's pointer handling (a `Map<pointerId, Pt>`, no React state per move, `paint` on change). S2's viewer follows that style without importing it.
- **Router**: `@tanstack/react-router` ^1.170. Nothing in the app uses `useBlocker` yet. Confirm its signature in the installed version before using it (Task 2, Step 3).
- **Styles**: `lists/styles.ts` `FOCUS` (`focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg`), `TEXT_BUTTON`, `pill` as S1 uses it; `design/Segmented.tsx` (radio group with arrow keys); `tokens.css` has the reduced-motion media blocks.
- **Tests**: `apps/worker/test/spray-route.test.ts` has `player`, `staff`, `ownerPlayer`, `upload`, `publish` helpers on `setterFixture()`; `spray-images.ts` makes tiny JPEGs. The S2 test imports them (export them if they aren't; no other change to that file).

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| What a hold is (stored) | **A simple polygon**: 3 to 24 points (`SPRAY_HOLD_POINTS_MIN/MAX`), each `[x, y]` in 0..1 of its photo's width and height, rounded to 4 decimals (`SPRAY_COORD_DECIMALS`; 0.4 px on a 4,096 px photo). No circle, radius or rotation fields. | The spec pins polygons (§6.1, §6.6, §6.8, §6.9, and "reshape" in the S2 row). S3 draws roles from the outline (tails under the lowest edge, a double outline, a fill), which needs the real shape. One kind of shape means one hit test and one renderer. Chips on a volume are separate small polygons. | A point+size model later would need a migration; there is no reason to expect one. |
| How a hold is placed (gesture) | **Tap to place** an 8-point ring (`SPRAY_HOLD_RING_POINTS`) at the tap, sized like the last hold placed or resized (first one: 2% of the photo's short side as radius, `SPRAY_HOLD_DEFAULT_RADIUS`). The ring is built in **photo pixels** and then divided by width and height, so it is round on screen whatever the photo's shape. Then: drag a point handle to reshape, tap an edge's middle handle to add a point there, select a point and `Remove point` (never below 3), drag the selected hold's body to move it, `Smaller` / `Bigger` scale it about its centroid by 1/1.2 and 1.2. **No freehand tracing.** | 50 holds on a phone is the done-when: tap, tap, tap, with a nudge where a hold is odd-shaped. A finger tracing an outline covers the hold it traces; dragging points while zoomed is precise. This is minimal polygon parity: every Stōkt outline can be made by moving and adding points. | Odd shapes take a few more drags than a trace. Tracing can be added later as another way to make the same polygon. |
| Split (§6.9) | **Not built.** | Splitting fixes automatic detection that merged two holds. S2 has no detection; a staff member places two holds. Comes with detection ("Later" in §11). | None until detection exists. |
| Hold ids | `crypto.randomUUID()` made **on the phone** when a hold is placed, kept for the hold's life. The server refuses an id that already belongs to another photo (400 `invalid`, `reason: 'foreign_id'`) and leaves that row alone. | S3 problems point at hold ids. Ids made on the phone keep undo, the local backup and the save all talking about the same hold, and a save is idempotent. | None. |
| Deleting a hold | **Soft delete**: a hold missing from a saved set gets `removed_at`; its row stays. Reads leave removed holds out. Saving a set that contains a removed hold's id again (undo after save) clears `removed_at`. S2 has no problems, so it refuses nothing; **S3 rules** what happens when a hold used by a problem is deleted (refuse, or warn and keep the problem drawing the removed outline). | S3, S6 ("what a removed hold breaks") and S10 (heatmap) all need old ids to resolve. | Removed rows pile up slowly: at most the holds ever placed on a photo. |
| Which photos have holds | Holds are **read** on any published photo the caller may see (current or old). Holds are **written** only on the wall's **current** photo (`spray_walls.current_photo_id`) of a non-retired wall: an old photo answers 409 `not_current`, a draft photo 409 `not_published`. | Owner order: publish, then mark holds. S6 keeps old problems on old photos, so their holds must not move under them. | Fixing a mistake on an old photo needs SQL. S6 can open it up if wanted. |
| Bulk save versus per-hold routes | **One `PUT` with the whole set** for that photo, `{ baseVersion, holds: [{ id, points }] }`, applied atomically in one `db.batch`: hold ids in the set are upserted, live ids not in the set are soft-deleted. | Per-hold routes mean 50+ requests for the done-when, each with ~6 statements of auth, on gym wifi, and undo would need a compensating request per step. A whole set is idempotent and gives one clear moment for a version check. | A save sends the whole set (worst case about 260 KB; a typical 8-point set of 300 holds is about 50 KB). |
| Size limits | At most **600 holds** per photo (`SPRAY_HOLDS_MAX`), 3 to 24 points each, body at most **320 KiB** (`SPRAY_HOLDS_MAX_BYTES = 327_680`), streamed with `readImageBody` (413 `too_large`). | Stōkt's Medium tier is ≤600 holds, its usual commercial size; Momentum's two walls should sit well inside it. 600 × 24 points at 4 decimals is about 260 KB. | A huge wall over 600 holds: one constant (the byte cap moves with it). |
| D1 limits | Each chunk statement binds 4 to 5 values, never a list of ids; the hold JSON goes in one bound string per chunk, at most **64 KB** (`JSON_BUDGET`, as K24) and 200 holds. Worst case a save is about 6 auth/lookup statements + 1 foreign-id check + 1 log insert + 1 version bump + up to 5 upsert chunks + 1 soft-delete = **15**, under the Free plan's 50 per invocation. Upserts write **only changed rows** (`ON CONFLICT … DO UPDATE … WHERE points differ or removed`), so a save that moves one hold writes about 3 rows, not 600. The builder checks the current D1 Free limits (queries per invocation, bound parameters, statement size, rows written per day) in the Cloudflare docs, and the test measures statement counts. | Free plan, no paid service. Rows written per day is the limit a naive replace would hit. | If D1 counts differently, the chunk size is one constant. |
| CPU | Validation is O(holds × points²) for the crossing check: 600 × 276 segment pairs ≈ 166k checks, expected a few ms. The builder looks up the Workers Free CPU limit per request in the Cloudflare docs, measures a worst-case save (600 × 24-point rings) locally, and writes both numbers in the Task 1 commit body. If the measured time is over half the documented limit, cap points at 16 before committing. | Workers Free has a small CPU budget per request. | If it is too slow, cap points at 16. |
| Hostile numbers and shapes | The body is decoded strictly (`fatal: true`), parsed with `JSON.parse`, then **rounded first, validated after**, all in `parseHoldSet(raw, photo)`: every coordinate must be a finite `number` (refuses `null`, strings like `"0.5"`, `1e999` which parses to Infinity, `-0` is fine), in 0..1 inclusive; strict objects (extra keys → 400); no duplicate hold ids; after rounding, no two consecutive points equal (including last to first), area in photo pixels ≥ 36 px² (`SPRAY_HOLD_MIN_AREA_PX`) and ≤ 10% of the photo (`SPRAY_HOLD_MAX_AREA_FRACTION`), and the polygon is simple (no two non-adjacent edges touch or cross). Any failure is 400 `{ error: 'invalid', index, reason }` with `reason` one of `shape`, `range`, `duplicate_id`, `repeat`, `small`, `large`, `crosses`, `too_many`. Nothing is written. | Area and crossing are computed in **pixels** (x × width, y × height): in 0..1 space a tall photo would distort both. Rounding can create a repeat or a zero area, so it comes first. Self-crossing outlines make "inside" ambiguous for S3's taps. | A real hold under 6×6 px at 2,048 px is a screw-on chip; staff zoom in and make it a little bigger. |
| Concurrency | **Optimistic, with a version.** `spray_wall_photos.holds_version` starts at 0; every save sends `baseVersion`. The save batch's first statement inserts the `spray_hold_saves` row only if the photo is still at `baseVersion`, still current, its wall not retired, and the gym's hourly count is under the limit. Every later statement is guarded on `EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?token)`, and the version bump is one of them (S1's publish pattern). If the first statement wrote nothing, one read tells which: 404 (retired), 409 `not_current`, 409 `holds_changed` with `{ version }`, or 429 `rate_limited`. Two saves on the same base: exactly one 200; the other writes **zero** hold rows. | D1 runs a batch as one transaction, so the guard is atomic. | None. |
| Last writer | On 409 `holds_changed` the editor says `Someone else saved holds on this photo after you opened it.` with two buttons: `Load their holds` (drops the unsaved work after a confirm) and `Save mine over theirs` (re-sends the same set with `baseVersion` set to theirs). Nothing is merged. | Two staff on one wall at once is rare; a merge UI is not worth it. The choice is explicit, never silent. | A careless `Save mine over theirs` soft-deletes their new holds; their ids stay in the table. |
| Autosave or explicit Save | **Explicit Save** (a `Save` button that reads `Saved` when clean, and the count of unsaved changes). Unsaved work is also written to `localStorage` (`vekt.spray.holds.<photoId>`: `{ baseVersion, holds }`, no names, no ids of people) after each change, cleared after a good save. Opening the editor with a backup that differs from the server's set asks `You have unsaved holds on this phone from earlier. Restore them?` (`Restore` / `Discard`). Leaving with unsaved changes asks `Leave without saving? Your changes on this photo will be lost.` (router blocker plus `beforeunload`). | Autosave would write every few seconds (rows written per day, the rate limit, and two editors fighting), and would save an accidental drag the moment it happens. A phone can kill a backgrounded tab, so the backup keeps work without saving it to the server. | A staff member who forgets to save and clears site data loses work. |
| Undo | A client-side stack of whole-set snapshots (holds are immutable arrays, so a snapshot is a pointer), 100 deep, with `Undo` and `Redo` buttons (and Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z). Saving does not clear it: undoing past a save makes the set unsaved again. A point drag or hold move is one undo step (pushed on release), not one per pointer move. | Cheap and simple with immutable sets. | None. |
| View and Edit modes | The editor opens in **View**. A `Segmented` control `View` / `Edit` (label `Mode`) switches. **View**: one finger pans, two fingers pinch and pan, taps do nothing, no handles. **Edit**: one finger on empty photo pans if it moves past 8 px (`TAP_SLOP_PX`), and places a hold if it lifts within 8 px and 500 ms (`TAP_MS`) with no second finger during the gesture; a tap on a hold selects it; one finger on the **selected** hold's body drags it, on its point handle drags the point; on an unselected hold a drag pans. Two fingers always pinch and pan, and cancel any drag in progress (the hold returns to where it was). | Accidental-edit guards: a hold must be selected before it can move, a drag must pass the slop, a pinch never places or moves a hold, and View is the default. | Staff tap `Edit` once per visit. |
| Points that would cross | A point drag that would make the outline cross itself shows the outline in the error style while dragging and **snaps back** on release (no undo step). `Smaller` stops at the minimum area; `Bigger` stops at 10% of the photo. A tap-placed ring that would fall partly off the photo is clamped into 0..1 (points moved in). | The server refuses these; the editor never offers to send them. | None. |
| `touch-action` | **Editor**: `touch-none` on the viewer surface (all gestures are ours, and the editor is full screen). **Climber screen**: the photo sits in a scrolling page, so the surface is `touch-pan-y` while the photo is at fit (one-finger vertical swipes scroll the page; pinch still reaches us because the page can't zoom it) and `touch-none` once zoomed in (one finger pans the photo). A `Fit` button returns to fit. | Page scroll must keep working on the climber screen; the editor needs every gesture. | Some Android browsers start a page pan before the second finger lands; the second finger then gets a `pointercancel`, and the user tries again. Checked in the emulator. |
| Zoom | From fit (the whole photo visible) to 3 CSS px per photo pixel (`VIEW_MAX_SCALE`); the photo can't be panned out of view (its centre stays on screen). Pinch zooms about the fingers' midpoint; wheel (desktop) zooms about the pointer; `Zoom in`, `Zoom out` (×1.5) and `Fit` buttons, 44 px each. **No double-tap zoom** (it would fight tap-to-place). | 2,048 px at fit on a 390 px phone is about 0.19 px per pixel; ×3 is about 16 times closer, enough to place a point within a few photo pixels. | None. |
| Keyboard | The viewer surface is one focus stop (`tabIndex=0`, `role="application"` with `aria-label`, `aria-describedby` a visually hidden help line): arrows pan, `+` and `-` zoom, `0` fits. In Edit: `Enter` places a hold at the centre of the view (shown with a small cross while focused), `Tab` is left to the page, `Escape` clears the selection, `Delete`/`Backspace` deletes the selected hold, arrows move the selected hold by one screen pixel (Shift: ten). | The editor is pointer-first, but a staff member on a laptop can still do everything. | None. |
| Reduced motion | `Zoom in`/`Zoom out`/`Fit` animate the transform for 160 ms only under `prefers-reduced-motion: no-preference`; otherwise they jump. Gestures always follow the finger (no momentum fling). | Repo rule; a fling adds nothing to placing holds. | None. |
| How holds look | Two strokes, both `vector-effect: non-scaling-stroke`: 3 px black at 45% under 1.5 px white, so outlines read on any wall colour. The selected hold uses the one indigo accent and shows its handles: a 12 px dot drawn inside a 44 px transparent hit circle per point, and a smaller `+` dot on each edge's middle. No new colours, no role colours (S3). | Phone-first, 44 px targets, no new palette. | At 600 holds and full zoom-out the outlines crowd; staff zoom in. |
| Who may write | `staffAt` of **the photo's wall's gym** (any role, or an owner), checked right after `requirePlayer` and the photo lookup, **before** the body is read (the stream is never pulled for a non-staff caller, as S1). Then `refuseIfSuspended`. A non-staff player only ever sees 401, 403 `profile_incomplete`/`deleted`, 404 `not_found`, or 403 `not_staff`. | S1's order. | Same staff-email caveat as S1. |
| Who may read | For a **published** photo, `GET …/holds` answers exactly when `GET /api/spray/photos/:id` would answer the bytes: a published photo of a published wall to any signed-in player (current or old). The one difference: a **draft** photo's holds are 404 to everyone, staff included (the photo route gives staff a draft's bytes, but draft photos have no holds). Missing, discarded or retired: 404 `not_found` `private, no-store`, byte-equal to an unknown id. | One visibility rule for a photo and its holds. | None. |
| Rate limit | At most **60 saves per gym in any rolling hour** (`SPRAY_HOLD_SAVES_PER_HOUR`, a worker constant), counted from `spray_hold_saves.created_at`, checked **inside** the batch's first statement. No pre-check before reading the body. | Saves are explicit, so 60 an hour is far above real use and well under D1's daily write budget. The body is at most 320 KiB, so reading it before the in-batch check costs little. | Two staff saving every 30 s for an hour hit it. One constant. |
| Purge and export | **Untouched.** `spray_holds` and `spray_hold_saves` hold no player id and no free text; `created_by_staff` is a `setter_staff` id or NULL for an owner, as S1. | Same as S1. | As S1. |
| Caching | Both routes: `Cache-Control: private, no-store`, `Vary: Cookie`. No ETag in S2 (holds change; S4 decides its offline copy, keyed by photo id and `version`). | Hold sets are keyed by photo id and version, so S4 can cache them on the phone without HTTP caching. | None. |
| Response shape | `SprayHoldSet = { photoId, width, height, version, editable, holds: [{ id, points }] }`, holds ordered by `created_at, id`. `editable` is `staff && current photo && wall not retired`. The `PUT` answers 200 with the saved set (built from the parsed input, so no re-read), with points exactly as stored (rounded). | S3 and S4 need width and height to hit-test in pixels even when cached alone. | None. |
| What S3 gets from S2 | `holdAt(holds, p, photo, tolerancePx)` for tap-to-hold (smallest containing hold, else nearest outline within the tolerance, in pixels); `centroid` and the lowest point of `points` to place start tails; the outline itself for the double outline (S3 scales a copy about the centroid) and the fill; stable hold ids that never vanish (soft delete); `width` and `height` in every `SprayHoldSet` so a cached set hit-tests alone; `HoldLayer` takes an optional `styleOf(id)` (returning `'plain'`, `'selected'` or a role name) so S3 adds role styles without changing the layer's other props. | S3 should only add tables and screens, not reshape S2's data. | None. |
| Climbers in S2 | Climbers get the pinch-zoom `PhotoViewer` on `/spray/<id>` **without** outlines. The read route is built and tested for S3; nothing on the climber screen calls it yet. | Outlines without problems mean nothing to a climber. | None. |
| Game-free and 18+ | Every route `requirePlayer`; no XP, level, division, territory, ink, crown, scout or bounty; nothing reads `gameOn`. | Owner. | None. |

## Global Constraints

- **Done when** (spec S2): 50 holds marked on a phone without a desktop. The check (Task 3): in the Android emulator at phone size, as a local staff player, open a published SST spray wall → `Mark holds` → `Edit` → place 50 holds by tapping (adb taps), reshape two of them, delete one and undo it, `Save`; reload and the editor shows 50; a second, non-staff local player's `GET /api/spray/photos/<id>/holds` returns 50 holds. Real two-finger pinch on a real phone is **not** drivable by the agent: it is checked with synthetic two-pointer events (Playwright and the browser pane) and by hand in the emulator only if multi-touch emulation works; otherwise the report says "pinch not verified with real fingers".
- **Staff check before the body** on `PUT`. A test asserts the stream was never pulled for a non-staff player.
- **Only S2 files plus these limits on existing files:**
  - `apps/worker/src/spray/routes.ts`: the word `export` on `fail`, `NO_STORE` and `ID_SHAPE`. Nothing else.
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', sprayHoldRoutes)` line after S1's.
  - `apps/worker/src/db/schema.ts`: mirror the two tables and the new column.
  - `packages/shared/src/index.ts`: `export * from './sprayHolds';`
  - `apps/web/src/spray/SprayWallScreen.tsx`: `Photo` renders `PhotoViewer` instead of `<img>` (same alt text as its `aria-label`, same loading and error states).
  - `apps/web/src/spray/StaffPhotoPanel.tsx`: one `Mark holds` link when the wall has a published photo.
  - `apps/web/src/router.tsx`: one route.
  - `apps/worker/test/spray-route.test.ts`: `export` on helpers the new test imports, nothing else.
- **Off limits:** `apps/web/src/setter/`, `apps/worker/src/setter/` (imports only), `apps/web/src/design/` (import only), `map/*`, `routes/gym.ts`, `routes/gymPage.ts`, the props of `Sheet`, `Segmented`, `Frame`.
- **No player id, staff id or email** in any hold response. A test greps raw bodies.
- **Never hard-delete a hold row.** A test counts rows before and after a save that drops holds.
- Constants in `packages/shared/src/sprayHolds.ts`: `SPRAY_HOLDS_MAX = 600`, `SPRAY_HOLD_POINTS_MIN = 3`, `SPRAY_HOLD_POINTS_MAX = 24`, `SPRAY_COORD_DECIMALS = 4`, `SPRAY_HOLD_MIN_AREA_PX = 36`, `SPRAY_HOLD_MAX_AREA_FRACTION = 0.1`, `SPRAY_HOLDS_MAX_BYTES = 327_680`, `SPRAY_HOLD_RING_POINTS = 8`, `SPRAY_HOLD_DEFAULT_RADIUS = 0.02` (of the short side). Worker: `SPRAY_HOLD_SAVES_PER_HOUR = 60`, `JSON_BUDGET = 64 * 1024`, `HOLDS_PER_CHUNK = 200` in `spray/holds.ts`. Web: `TAP_SLOP_PX = 8`, `TAP_MS = 500`, `VIEW_MAX_SCALE = 3`, `UNDO_DEPTH = 100` in their files.
- 390 px first; every control at least 44 px (`min-h-11 min-w-11`); inset focus rings (`outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg`, or `FOCUS` from `lists/styles.ts`); plain wording (no AI one-liners; no "due", "overdue" or "days left"). Exact strings are in Task 2.
- Migration `0074_spray_holds.sql` is additive. Remote D1 needs the owner's yes and must be applied **before** the worker that reads it is deployed.
- Test runs rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`: put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/<file> --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first. S is staff at SST, P a non-staff player, M staff at Memorial only, O an owner with no staff row. `w` is a published SST wall whose current photo is `p2` (version 2, 2048×1536); `p1` is its older published photo; `d` is a draft photo on `w`.

1. **Hostile hold sets** (Task 1, `spray-holds.test.ts` for `parseHoldSet`, `spray-holds-route.test.ts` for the route; every case writes nothing and leaves `holds_version` unchanged).
   - A raw body `{"baseVersion":0,"holds":[{"id":"<uuid>","points":[[1e999,0.5],[0.2,0.2],[0.3,0.1]]}]}` → 400 `invalid`, `reason: 'shape'` (`JSON.parse` makes Infinity, which the schema's finite check refuses).
   - A raw body with a bare `NaN` token as a coordinate → 400 `invalid`, `reason: 'shape'` (not JSON).
   - A `null` coordinate → `shape`. A `"0.5"` string coordinate → `shape`.
   - `-0.0001` → `range`. `1.0001` → `range`. `0` and `1` exactly → accepted.
   - A hold with an extra key (`"role":"start"`), a body with an extra key → 400 `shape`.
   - 2 points, 25 points → 400 `shape`. 601 holds → 400 `too_many`.
   - The same id twice → 400 `duplicate_id` with the second index. An id that isn't a UUID → 400 `shape`.
   - Two consecutive equal points, and two points that only become equal after rounding to 4 decimals → 400 `repeat`.
   - Three points on a line (zero area), and a 4×4 px square on the 2048×1536 photo → 400 `small`. A square of 0.4×0.4 → 400 `large`.
   - A bow-tie (4 points crossing) and a 6-point outline whose first and fourth edges touch → 400 `crosses`.
   - Area in pixels, not in 0..1: on a 2048×320 photo, a hold `0.002` wide and `0.02` tall (4×6.4 px, 25.6 px²) → `small`, while the same 0..1 box on a 2048×2048 photo (4×41 px) → accepted.
   - A body of 400 KiB with no `Content-Length` → 413 `too_large`, the stream cancelled. Invalid UTF-8 → 400 `invalid`. A body that isn't JSON → 400 `invalid`. An empty body → 400 `empty`.
   - Worst-case valid set (600 holds × 24-point rings) parses and passes; its JSON is under `SPRAY_HOLDS_MAX_BYTES`. Its parse time is measured and written in the Task 1 commit body (not asserted: timing asserts flake under `--maxWorkers=2`).
2. **Who may write and read** (Task 1).
   - P's `PUT /api/spray/photos/p2/holds` with a good streamed body → 403 `not_staff`, and the stream was **never pulled**. M the same. Byte-equal whatever the body.
   - O's save → 200; the `spray_hold_saves` row has `created_by_staff` NULL; `setter_staff` unchanged.
   - A suspended staff member → 403 `suspended`, stream never pulled. A removed staff row → 403.
   - Signed out → 401 on both routes. Profile not finished → 403 `profile_incomplete`.
   - P's `GET …/p2/holds` and `…/p1/holds` → 200, `editable: false`. S's `GET …/p2/holds` → `editable: true`; `…/p1/holds` → `editable: false`.
   - `GET …/d/holds` → 404 for P **and** S, byte-equal to `GET …/<random uuid>/holds`. After `w` is retired, `GET …/p2/holds` → 404 for both.
   - For every case above **except S on the draft photo `d`** (photo route 200, holds route 404 by design), `GET …/holds` answers 404 exactly when `GET /api/spray/photos/:id` does, for the same caller and photo (one table-driven test).
   - No raw response body contains a player id, staff id or email.
3. **Which photo** (Task 1).
   - S's `PUT …/p1/holds` (old published photo) → 409 `not_current`, nothing written. `PUT …/d/holds` → 409 `not_published`. A retired wall's photo → 404.
   - A wall that publishes a new photo while a save is in flight: the in-flight save (base on the old current photo) → 409 `not_current`, zero hold rows written.
4. **Ids and soft delete** (Task 1).
   - S saves holds `a, b, c` → 3 live rows, version 1. S saves `a, c` with base 1 → version 2; `b` has `removed_at`; the table still has 3 rows; `GET` lists `a, c`.
   - S saves `a, b, c` with base 2 (undo after save) → `b` live again with the same id, `removed_at` NULL.
   - An id used by a hold on **another photo** (same wall `p1`, and a Memorial photo) → 400 `invalid` `reason: 'foreign_id'`; the other photo's row is byte-identical afterwards.
   - A save that changes one hold's points among 300 writes one hold row (count `changes` per chunk statement; the test sums them) plus the log row and the version bump.
   - A save of `[]` soft-deletes all live holds; version bumps; `GET` lists none.
5. **Concurrency and rate** (Task 1).
   - Two parallel saves on base 0 with different sets → exactly one 200 and one 409 `holds_changed` with `{ version: 1 }`; the table holds exactly the winner's set; the loser wrote zero hold rows and no log row.
   - A save with a stale `baseVersion` → 409 `holds_changed`, nothing written.
   - The 61st save at a gym within an hour → 429 `rate_limited`, zero hold rows written, version unchanged. A save at Memorial in the same hour is unaffected.
   - A failing batch (stub `DB.batch` to throw once) leaves the version and rows unchanged.
6. **Pure gesture, viewer and editor logic** (Task 2, Vitest, no DOM).
   - `viewer.ts`: `fit` of 2048×1536 into 390×700 centres the photo with scale 390/2048; `zoomAt` keeps the photo point under the pointer fixed (round trip `toScreen(toPhoto(pt)) === pt` within 1e-9); `pinch` from two start points to two moved points keeps both photo points under both fingers (within 0.5 px) when scale stays inside limits; `clamp` stops scale at fit and `VIEW_MAX_SCALE`, and keeps the photo centre on screen; `toNorm`/`fromNorm` round trip on a non-square photo.
   - `gesture.ts`: Edit mode, down-up within 7 px and 300 ms on empty → `tap`; 9 px → `pan` and no `tap`; 600 ms still → no `tap`; a second pointer down during a one-finger gesture → `pinch`, and the first finger lifting afterwards produces no `tap`; down on the selected hold's body then move 20 px → `dragHold` with that delta; down on an unselected hold then move 20 px → `pan`; down on a point handle → `dragPoint`; a second finger during `dragHold` → `cancelDrag` then `pinch`; `pointercancel` mid-drag → `cancelDrag`. View mode: the same inputs give `pan`/`pinch` only, never `tap` or drags.
   - `holdEdits.ts`: place → one hold, selected, dirty; undo → none, not dirty; redo → back; 101 placements keep 100 undo steps; a point drag that would cross → state unchanged and no undo step; `Remove point` at 3 points refused; `Bigger` stops at 10% of the photo, `Smaller` at 36 px²; delete then undo restores the same id; `markSaved(version)` clears dirty but keeps the stacks; undo after `markSaved` is dirty again; `placeRing` near a corner clamps every point into 0..1; a ring on a 2048×320 photo is round in pixels (all point distances to the centre equal within 0.5 px).
   - `sprayHolds.ts` `holdAt`: inside two nested holds picks the smaller; outside every hold but within the tolerance of an edge picks the nearest; beyond it → null; tolerance is in pixels (a tall photo doesn't stretch it).
7. **Editor screens** (Task 2, `renderToStaticMarkup`).
   - Every exact string in Task 2's copy list; `Mark holds` shows to staff only and only with a published photo; non-staff on `/spray/<id>/holds` see `Only this gym's staff can mark holds.`; a wall with no published photo shows `Publish a photo before marking holds.`; the 409 `holds_changed` alert shows both buttons; the restore prompt shows when a backup differs; the viewer surface has `touch-none` in the editor and `touch-pan-y` on the climber screen at fit; every button has `min-h-11` and the focus classes.

**Also checked** (Task 1 unless noted):
- `SprayHoldSetSchema.parse` succeeds on every response; exact key sets hold.
- The same GET with `GAME_OFF_GYMS='*'` and `''` → equal bodies; no game words in any body.
- The `walls`, `sets` and `climbs` tables and S1's `spray_walls` rows are unchanged by saves.
- A photo id longer than 64 characters or with `/` → 404 without a query.
- Statement counts (wrap `DB.prepare` with a counter): `GET` holds, a 3-hold save, and a 600-hold worst-case save. Record them in the Task 1 commit body; assert the worst case ≤ 20.
- `git diff --stat` shows one-word changes in `spray/routes.ts` and nothing under `setter/`.

---

### Task 1: Hold tables, geometry, read and save routes (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0074_spray_holds.sql`
  - `packages/shared/src/sprayHolds.ts`
  - `packages/shared/src/sprayHolds.test.ts`
  - `apps/worker/src/spray/holds.ts`
  - `apps/worker/test/spray-holds-route.test.ts`
- Modify (limits in Global Constraints): `packages/shared/src/index.ts`, `apps/worker/src/db/schema.ts`, `apps/worker/src/spray/routes.ts` (three `export` words), `apps/worker/src/index.ts`, `apps/worker/test/spray-route.test.ts` (`export` on helpers only, if needed).

**Interfaces:**
- Migration (exact):
  ```sql
  -- S2: spray wall holds. A hold belongs to one published photo (spray_wall_photos.id), never to a wall, so a reset (S6) keeps
  -- old problems on the old photo's holds. Points are JSON [[x,y],...] in 0..1 of that photo, 4 decimals. A deleted hold keeps
  -- its row (removed_at) so problem references (S3) and the heatmap (S10) always resolve. No player ids.
  CREATE TABLE `spray_holds` (
  	`id` text PRIMARY KEY NOT NULL,
  	`photo_id` text NOT NULL,
  	`wall_id` text NOT NULL,
  	`points` text NOT NULL,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	`removed_at` integer
  );--> statement-breakpoint
  CREATE INDEX `spray_holds_photo_idx` ON `spray_holds` (`photo_id`, `removed_at`);--> statement-breakpoint
  -- One row per save: the hourly limit, the token every statement of a save is guarded on, and who changed the holds (staff id or NULL for an owner).
  CREATE TABLE `spray_hold_saves` (
  	`id` text PRIMARY KEY NOT NULL,
  	`photo_id` text NOT NULL,
  	`gym_id` text NOT NULL,
  	`version` integer NOT NULL,
  	`hold_count` integer NOT NULL,
  	`created_by_staff` text,
  	`created_at` integer NOT NULL
  );--> statement-breakpoint
  CREATE INDEX `spray_hold_saves_gym_idx` ON `spray_hold_saves` (`gym_id`, `created_at`);--> statement-breakpoint
  CREATE INDEX `spray_hold_saves_photo_idx` ON `spray_hold_saves` (`photo_id`, `created_at`);--> statement-breakpoint
  ALTER TABLE `spray_wall_photos` ADD COLUMN `holds_version` integer DEFAULT 0 NOT NULL;
  ```
  Later items add nullable columns, never constraints: S8 may add `spray_holds.mirror_id`; S6 may add a "copied from hold" id.
- `packages/shared/src/sprayHolds.ts` (signatures; doc comments may be worded freely):
  ```ts
  export type Pt = readonly [number, number];          // 0..1 of the photo
  export type SprayHold = { id: string; points: Pt[] };
  export type PhotoSize = { width: number; height: number };
  export const SprayHoldSchema: z.ZodType<SprayHold>;  // strict; id uuid; 3..24 points; each a finite number pair (no range check here: parseHoldSet does it after rounding)
  export const SprayHoldSaveSchema;                    // strict { baseVersion: int >= 0, holds: SprayHold[] (max SPRAY_HOLDS_MAX) }
  export const SprayHoldSetSchema;                     // { photoId, width, height, version, editable, holds: SprayHold[] }
  export type SprayHoldSet = z.infer<typeof SprayHoldSetSchema>;
  export type HoldProblem = { index: number; reason: 'shape' | 'range' | 'duplicate_id' | 'repeat' | 'small' | 'large' | 'crosses' | 'too_many' };
  export const roundCoord: (n: number) => number;                        // to SPRAY_COORD_DECIMALS, -0 → 0
  export const toPx: (p: Pt, photo: PhotoSize) => Pt;                    // and fromPx
  export function polygonAreaPx(points: Pt[], photo: PhotoSize): number; // shoelace, absolute
  export function isSimplePolygon(points: Pt[], photo: PhotoSize): boolean; // no non-adjacent edges touch or cross, no repeats
  export function checkHold(points: Pt[], photo: PhotoSize): HoldProblem['reason'] | null; // range, repeat, small, large, crosses
  export function parseHoldSet(raw: unknown, photo: PhotoSize): { ok: true; baseVersion: number; holds: SprayHold[] } | { ok: false; problem: HoldProblem };
  export function centroid(points: Pt[], photo: PhotoSize): Pt;          // area centroid (S3 places tails from it and the lowest point)
  export function boundsOf(points: Pt[]): [number, number, number, number];
  export function pointInPolygon(p: Pt, points: Pt[], photo: PhotoSize): boolean; // even-odd, in pixels
  export function distanceToOutlinePx(p: Pt, points: Pt[], photo: PhotoSize): number;
  /** The hold a tap at `p` means: inside → the smallest-area hold containing it; else the nearest outline within `tolerancePx`; else null. */
  export function holdAt(holds: SprayHold[], p: Pt, photo: PhotoSize, tolerancePx: number): SprayHold | null;
  export function ringAt(center: Pt, radiusPx: number, photo: PhotoSize, n?: number): Pt[]; // built in px, clamped into 0..1, rounded
  export function scaleAbout(points: Pt[], factor: number, photo: PhotoSize): Pt[];
  export function moveBy(points: Pt[], dx: number, dy: number): Pt[];   // clamped so every point stays in 0..1
  ```
  `parseHoldSet` order: schema (`shape`, `too_many`) → round every coordinate → per hold `checkHold` → duplicate ids. First problem wins.
- `apps/worker/src/spray/holds.ts`:
  - Header comment: S2 hold sets; one photo's holds read by anyone who may see the photo, written whole by its gym's staff; soft delete; game-free.
  - `export const SPRAY_HOLD_SAVES_PER_HOUR = 60`; `const JSON_BUDGET = 64 * 1024`, `HOLDS_PER_CHUNK = 200`.
  - `photoFor(c, id): Promise<PhotoRow | Response>`: `ID_SHAPE` else 404 without a query; one read: `SELECT p.id, p.wall_id, p.gym_id, p.width, p.height, p.published_at, p.discarded_at, p.holds_version, w.status AS wall_status, w.current_photo_id FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id WHERE p.id = ?`. 404 when missing, discarded, or wall retired.
  - **`GET /photos/:id/holds`**: `requirePlayer`; `NO_STORE` + `Vary: Cookie`; `photoFor`; draft photo → 404; wall draft and not staff → 404 (the photo route's rule); `staffAt` only when the photo is current (for `editable`); `SELECT id, points FROM spray_holds WHERE photo_id = ? AND removed_at IS NULL ORDER BY created_at, id`; parse with `SprayHoldSetSchema`.
  - **`PUT /photos/:id/holds`**, in this order:
    1. `requirePlayer`; `NO_STORE`; `photoFor` (404); `staffAt(photo.gym_id)` else 403 `not_staff`; `refuseIfSuspended`. Nothing read from the body yet.
    2. Draft photo → 409 `not_published`; not `current_photo_id` → 409 `not_current`.
    3. `readImageBody(c, SPRAY_HOLDS_MAX_BYTES)`; strict UTF-8 decode and `JSON.parse` (failure → 400 `invalid`, `reason: 'shape'`).
    4. `parseHoldSet(raw, photo)` → 400 `{ error: 'invalid', index, reason }`.
    5. Foreign ids: `SELECT id FROM spray_holds WHERE id IN (SELECT value FROM json_each(?1)) AND photo_id != ?2 LIMIT 1` → 400 `invalid` `reason: 'foreign_id'`. (One bound string of at most 600 ids, about 23 KB.)
    6. One `db.batch`, `token = randomUUID()`, `now = Date.now()`:
       ```sql
       -- 1: the save row, only if the base, the photo and the hour's count all still hold
       INSERT INTO spray_hold_saves (id, photo_id, gym_id, version, hold_count, created_by_staff, created_at)
       SELECT ?1, ?2, ?3, ?4 + 1, ?5, ?6, ?7
       WHERE (SELECT count(*) FROM spray_hold_saves WHERE gym_id = ?3 AND created_at > ?8) < ?9
         AND EXISTS (SELECT 1 FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id
                     WHERE p.id = ?2 AND p.holds_version = ?4 AND w.current_photo_id = p.id AND w.status != 'retired');
       -- 2: the version
       UPDATE spray_wall_photos SET holds_version = holds_version + 1 WHERE id = ?2 AND EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?1);
       -- 3..n: one per chunk (≤ 200 holds and ≤ 64 KB of JSON), changed rows only
       INSERT INTO spray_holds (id, photo_id, wall_id, points, created_at, updated_at)
       SELECT json_extract(j.value, '$.id'), ?1, ?2, json_extract(j.value, '$.p'), ?4, ?4 FROM json_each(?3) j
       WHERE EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?5)
       ON CONFLICT (id) DO UPDATE SET points = excluded.points, updated_at = excluded.updated_at, removed_at = NULL
       WHERE spray_holds.photo_id = excluded.photo_id AND (spray_holds.points != excluded.points OR spray_holds.removed_at IS NOT NULL);
       -- last: soft-delete what the set left out
       UPDATE spray_holds SET removed_at = ?2, updated_at = ?2
       WHERE photo_id = ?1 AND removed_at IS NULL AND id NOT IN (SELECT value FROM json_each(?3))
         AND EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?4);
       ```
       `points` is serialised once on the server (`JSON.stringify` of the rounded pairs), so the text comparison in the upsert is exact. The chunk item is `{"id":…,"p":"<points json text>"}`.
    7. Statement 1 `changes === 0` → one read of the photo and wall: retired or gone → 404; not current → 409 `not_current`; `holds_version !== baseVersion` → 409 `{ error: 'holds_changed', version }`; else 429 `rate_limited`.
    8. 200 with the `SprayHoldSet` built from the parsed input (`version: baseVersion + 1`, `editable: true`).
- `apps/worker/src/index.ts`: `app.route('/api/spray', sprayHoldRoutes)` after the S1 line.

- [ ] **Step 1: Failing tests (RED).**
  - `sprayHolds.test.ts` (shared): every `parseHoldSet` case in Review Focus 1, the `holdAt` cases in Review Focus 6, `ringAt` roundness on a 2048×320 photo, `scaleAbout`/`moveBy` clamping, the 600 × 24 worst case (passes; time logged).
  - `spray-holds-route.test.ts`: reuse S1's helpers (`setterFixture`, `addMemorial`, `player`, `staff`, `owner`, the streamed `upload` with pull count, `publish`) to make `w` with `p1`, `p2` and draft `d`. A streamed `putHolds(p, photoId, body, { length? })` helper returns the response and the pull count. Cover Review Focus 1 to 5 and every "Also checked" item, and a plain flow: S saves 50 holds, P reads 50 with the same points.
- [ ] **Step 2: Run, confirm RED for the right reasons** (no table, no routes): `npx vitest run --root apps/worker --maxWorkers=2 test/spray-holds-route.test.ts` and `npx vitest run --root packages/shared`.
- [ ] **Step 3: Implement** the migration, schema mirror, shared file, `holds.ts`, the mount and the three `export` words.
- [ ] **Step 4: Green.** Worker suite, shared suite, `npm run typecheck`. `spray-route.test.ts`, `spray-image.test.ts`, `gym-page-route.test.ts`, `game-off-guards.test.ts` pass unchanged.
- [ ] **Step 5: Commit** `feat(spray): hold tables, geometry, read and save routes (S2)`, with the measured statement counts and the timing in the body.

---

### Task 2: Pinch-zoom viewer, hold editor, climber viewer (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `viewer.ts`, `viewer.test.ts`
  - `gesture.ts`, `gesture.test.ts`
  - `holdEdits.ts`, `holdEdits.test.ts`
  - `holdsBackup.ts`, `holdsBackup.test.ts` (localStorage read/write/clear, stubbed storage in the test)
  - `PhotoViewer.tsx`
  - `HoldLayer.tsx` (the SVG outlines and handles)
  - `useHolds.ts` (query `sprayHoldsKey(photoId)` and the save mutation)
  - `HoldEditor.tsx` (`/spray/$wallId/holds`, with router-free `HoldEditorView`), `HoldEditor.test.tsx`
  - `holdsCopy.ts`, `holdsCopy.test.ts`
- Modify: `api.ts` (add `sprayHoldsKey`, `fetchHolds`, `saveHolds`), `SprayWallScreen.tsx` (`PhotoViewer`), `StaffPhotoPanel.tsx` (`Mark holds`), `router.tsx` (one route, lazy like S1's), and the existing tests of those files for the new markup.

**Interfaces:**
- `viewer.ts`:
  ```ts
  export type View = { k: number; x: number; y: number };   // screen = photoPx * k + (x, y)
  export type Size = { w: number; h: number };
  export const VIEW_MAX_SCALE = 3;
  export function fitView(photo: Size, screen: Size): View;
  export function clampView(v: View, photo: Size, screen: Size): View;   // k in [fit.k, VIEW_MAX_SCALE]; photo centre stays on screen
  export function zoomAt(v: View, factor: number, at: Pt, photo: Size, screen: Size): View;
  export function pinchView(start: View, a0: Pt, b0: Pt, a1: Pt, b1: Pt, photo: Size, screen: Size): View;
  export function panBy(v: View, dx: number, dy: number, photo: Size, screen: Size): View;
  export const toPhotoPx: (v: View, screenPt: Pt) => Pt;     // and toScreen
  export const toNorm: (px: Pt, photo: Size) => Pt;          // and fromNorm
  ```
- `gesture.ts`:
  ```ts
  export type Mode = 'view' | 'edit';
  export type Target = { kind: 'empty' } | { kind: 'hold'; id: string; selected: boolean } | { kind: 'point'; id: string; index: number } | { kind: 'mid'; id: string; index: number };
  export type PointerIn = { type: 'down' | 'move' | 'up' | 'cancel'; id: number; x: number; y: number; t: number; target?: Target };
  export type Intent =
    | { kind: 'tap'; at: Pt; target: Target } | { kind: 'pan'; dx: number; dy: number }
    | { kind: 'pinch'; a0: Pt; b0: Pt; a1: Pt; b1: Pt } | { kind: 'dragHold'; id: string; dx: number; dy: number; done: boolean }
    | { kind: 'dragPoint'; id: string; index: number; at: Pt; done: boolean } | { kind: 'cancelDrag' };
  export type GestureState;                                  // opaque to callers
  export const initialGesture: GestureState;
  export function step(s: GestureState, e: PointerIn, mode: Mode): { state: GestureState; intents: Intent[] };
  export const TAP_SLOP_PX = 8, TAP_MS = 500;
  ```
  `target` is found by the component on `down` with `holdAt` (handles first, 22 px tolerance, the radius of a 44 px target).
- `holdEdits.ts`:
  ```ts
  export type EditState = { holds: SprayHold[]; selected: string | null; point: number | null; past: SprayHold[][]; future: SprayHold[][]; savedHolds: SprayHold[]; version: number; lastRadiusPx: number };
  export type EditAction =
    | { type: 'place'; at: Pt; id: string } | { type: 'select'; id: string | null } | { type: 'selectPoint'; index: number | null }
    | { type: 'moveHold'; id: string; dx: number; dy: number } | { type: 'movePoint'; id: string; index: number; to: Pt }
    | { type: 'addPoint'; id: string; afterIndex: number } | { type: 'removePoint' } | { type: 'scale'; factor: number } | { type: 'delete' }
    | { type: 'undo' } | { type: 'redo' } | { type: 'load'; set: SprayHoldSet } | { type: 'restore'; holds: SprayHold[] } | { type: 'markSaved'; version: number };
  export function initEdit(set: SprayHoldSet): EditState;
  export function edit(s: EditState, a: EditAction, photo: PhotoSize): EditState;   // refused edits return `s` unchanged (same object)
  export const isDirty: (s: EditState) => boolean;     // compares to savedHolds by serialised value
  export const changeCount: (s: EditState) => number;  // holds added, changed or removed against savedHolds
  export const UNDO_DEPTH = 100;
  ```
  The component shows a drag live with a transient preview outline and dispatches one `moveHold`/`movePoint` on release (`done: true`), so one drag is one undo step.
- `PhotoViewer({ photo, url, alt, mode, touch, children, onIntent })`: a `div` (`relative overflow-hidden select-none`, `touch-none` or `touch-pan-y` from `touch`) with pointer handlers that feed `step`; one inner layer with `transform: translate(x,y) scale(k)` and `transform-origin: 0 0` holding the `<img>` (`width`/`height` of the photo, `draggable={false}`) and the `children` SVG (`viewBox="0 0 W H"`). The view lives in a ref and is painted to the layer's style directly (no React render per move, as `useCamera`). `ResizeObserver` refits on size change. Wheel zooms about the pointer (`preventDefault` only inside the viewer). The zoom buttons sit in a corner row: `Zoom in`, `Zoom out`, `Fit` (icon buttons with those `aria-label`s, 44 px). Keyboard as in Rulings. `role="application"`, `aria-label={alt}`.
- `HoldLayer({ holds, selected, point, preview, photo, styleOf? })`: polygons with the two strokes; for the selected hold, point handles and edge-middle handles with `data-hold-point`/`data-hold-mid`, each a 44 px transparent circle in screen size (radius `22 / k` in photo px, recomputed on zoom end).
- `HoldEditorView({ wallId, go, back })` inside `Frame title="Mark holds"`:
  - States as `SprayWallView`: signed out, offline, loading, error, missing, plus `Only this gym's staff can mark holds.` (not `canEdit`) and `Publish a photo before marking holds.` (no current photo).
  - Top line: `{wall name} · {angle}° · Photo {version}`.
  - `Segmented label="Mode"` with `View` / `Edit`.
  - The `PhotoViewer` filling the space between the top line and the bottom bar (`touch="none"`).
  - Bottom bar (one row at 390 px, wraps on narrower): `Undo`, `Redo`, the count (`{n} holds`), `Save` (`pill`; reads `Save`, `Saving`, or `Saved`; disabled when clean or saving). With a hold selected, a second row: `Smaller`, `Bigger`, `Remove point` (only with a point selected), `Delete hold`, `Done`.
  - A visually hidden live region announces `Hold added. {n} holds.`, `Hold deleted.`, `Saved. {n} holds.`.
- `holdsCopy.ts` (exact strings):
  - `holdCount(n)` → `1 hold` / `{n} holds`; `unsaved(n)` → `1 unsaved change` / `{n} unsaved changes`.
  - `saveError(e)`:
    - `holds_changed` → `Someone else saved holds on this photo after you opened it.` (with buttons `Load their holds` and `Save mine over theirs`)
    - `not_current` → `This wall has a newer photo now. Holds can only be marked on the current photo.`
    - `not_published` → `Publish this photo before marking holds.`
    - `invalid` with `crosses` → `Hold {index + 1} crosses over itself. Move its points apart and save again.`; `small` → `Hold {index + 1} is too small. Make it bigger and save again.`; `large` → `Hold {index + 1} is too big. Make it smaller and save again.`; `too_many` → `A photo can have up to 600 holds.`; any other `invalid` → `Some holds couldn't be saved. Undo the last change and try again.`
    - `too_large` → `A photo can have up to 600 holds.`
    - `rate_limited` → `This gym has saved holds 60 times in the last hour. Try again later.`
    - `not_staff` → `Only this gym's staff can mark holds.`; `suspended` → `Your account can't save holds right now.`
    - else → `Couldn't save. Check your connection and try again. Your changes are still on this phone.`
  - `restorePrompt` → `You have unsaved holds on this phone from earlier. Restore them?` (`Restore` / `Discard`).
  - `leavePrompt` → `Leave without saving? Your changes on this photo will be lost.` (`Leave` / `Stay`).
  - `loadTheirsConfirm` → `Load their holds? Your unsaved changes on this phone will be lost.` (`Load their holds` / `Cancel`).
  - `viewerHelp` → `Pinch or use the zoom buttons to zoom. Drag to move around.`; in Edit add ` Tap the photo to add a hold. Tap a hold to change it.`
- `StaffPhotoPanel`: when `page.wall.photo` is set, a `TEXT_BUTTON` link `Mark holds` (`data-mark-holds`) to `/spray/{id}/holds`.
- `SprayWallScreen`: `Photo` renders `PhotoViewer` with `touch` from the view (`pan-y` at fit, `none` when zoomed), `mode="view"`, no children. Loading and error states unchanged.
- Router: `createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/holds', component: HoldEditorScreen, pendingComponent: SprayWallLoading, pendingMs: 0 })`, lazy like S1's.
- No XP, level, division, territory, ink, crown, scout or bounty anywhere.

- [ ] **Step 1: Failing tests (RED).** `viewer.test.ts`, `gesture.test.ts`, `holdEdits.test.ts` per Review Focus 6; `holdsBackup.test.ts` (write, read, clear; a corrupt value reads as none; a backup for another photo id is ignored); `holdsCopy.test.ts` (every string); `HoldEditor.test.tsx` and the updated `SprayWallScreen.test.tsx`/`StaffPhotoPanel.test.tsx` per Review Focus 7 (`vi.mock` of `./useSpray`, `./useHolds`, `./usePhotoUrl`, `../session` and the router, as S1's tests do).
- [ ] **Step 2: Run, confirm RED:** `npx vitest run --root apps/web src/spray`.
- [ ] **Step 3: Implement.** Before using `useBlocker`, read its type in `node_modules/@tanstack/react-router` (the installed 1.x signature, `shouldBlockFn` or `blockerFn`) and use that; if it can't show the app's own dialog, block with the browser's confirm and keep `beforeunload`. Then the web suite and `npm run typecheck`: green. `git diff --stat` shows nothing under `setter/`, `design/` or `map/`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md rule): `preview_start` `worker` (local) and `dev`, migration 0074 applied locally only, as a local staff player at `sst` with a published wall. At 390 px: `/spray/<id>` → zoom buttons work, the page still scrolls with a vertical swipe at fit; `Mark holds` → `Edit` → place 5 holds by clicking, drag a point, `Bigger`, delete one and `Undo`, `Save` → `Saved`; reload → 5 holds. Pinch: dispatch two-pointer `pointerdown`/`pointermove`/`pointerup` events on the viewer with `javascript_tool` and confirm the scale changed and no hold was added. Desktop: wheel zoom, keyboard (arrows, `+`, `Enter` adds at centre, `Delete`). Leave with an unsaved change → the leave prompt. Console clean. Screenshots at 390 px: the editor in Edit with a selected hold and its handles.
- [ ] **Step 5: Commit** `feat(spray): pinch-zoom photo viewer and staff hold editor (S2)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-holds.spec.ts`
- Modify: `docs/STATUS.md`

- [ ] **Step 1: e2e** (mocked API, the style of `spray.spec.ts`; the photo is drawn in the page and served from the mock):
  - Staff, mobile: `/spray/<id>` → `Mark holds` → the editor opens in View; tapping the photo adds nothing; `Edit`; 50 taps on a grid → `50 holds`; `Save` sends `PUT /api/spray/photos/<id>/holds` with `baseVersion: 0`, 50 holds, every point in 0..1 with at most 4 decimals, unique UUID ids; the mock answers version 1; `Saved`.
  - Pinch with synthetic two-pointer events (`page.dispatchEvent` on the viewer, two `pointerId`s) zooms; no hold is added; a one-finger drag after zooming pans.
  - Select a hold, drag a point handle, `Undo` restores it; `Delete hold`, `Undo` restores the same id (checked in the next `PUT` body).
  - Mocked 409 `holds_changed` → the alert and both buttons; `Save mine over theirs` re-sends with the new `baseVersion`.
  - Mocked 400 `invalid` `crosses` index 3 → `Hold 4 crosses over itself…`.
  - Reload with unsaved changes → the restore prompt; `Restore` brings them back.
  - Climber: no `Mark holds`; `/spray/<id>/holds` → `Only this gym's staff can mark holds.`; the viewer zooms with `Zoom in` and `Fit`.
  - No console errors.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-holds.spec.ts --project=mobile`, then `--project=desktop`: green. Then the sweep: worker, shared and web suites, `npm run typecheck`, and `spray.spec.ts`, `map.spec.ts`, `gym-page.spec.ts`. Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule).
  - `preview_start` `worker` and `dev`; `npm run db:migrate:local` (**never** `--remote`). Local test players from preview sign-in (seed or fixture values only); S has a local `setter_staff` row at `sst` (as S1's check), and the SST wall has a published photo (reuse S1's local walls).
  - Android emulator, as S: open the wall → `Mark holds` → `Edit` → 50 holds placed with `adb shell input tap` on a grid over the photo, reshape two by dragging points (`adb shell input swipe`), delete one and `Undo`, `Save`. Reload: `50 holds`. Try a pinch with the emulator's multi-touch controls; if it can't be done, write "pinch not verified with real fingers". Stop the emulator.
  - As P (not staff), in the browser pane: `/spray/<id>` shows no `Mark holds`; `fetch('/api/spray/photos/<id>/holds')` in `javascript_tool` returns 50 holds and `editable: false`.
  - Two staff tabs: save in one, then save in the other → the `holds_changed` alert; `Load their holds` loads them.
  - Screenshots: the editor with 50 holds at phone size (emulator), a selected hold with handles at 390 px, the 409 alert, P's zoomed photo at 390 px.
- [ ] **Step 4: STATUS row** under S1, same format:
  - Description: "S2 spray wall holds: staff mark holds on a spray wall's current published photo from `/spray/<id>` → Mark holds (`/spray/<id>/holds`): tap to drop an outline, drag its points to fit the hold, move, resize or delete it, pinch zoom and pan, undo and redo, then Save (whole set, version-checked so two staff can't overwrite each other unknowingly; unsaved work kept on the phone). Holds are polygons in 0..1 of their photo and belong to that photo, so a new photo (S6) leaves old problems on the old holds; deleted holds keep their row. Up to 600 holds a photo, 60 saves an hour per gym. Climbers get pinch zoom on the photo and a read route for holds (S3 draws them). No problems or roles yet; not in the game (`docs/superpowers/plans/2026-12-10-s2-hold-editor.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop; 50 holds marked in the Android emulator; pinch checked with synthetic two-pointer events, real fingers verified or not (say which). Not pushed. Migration 0074 is local only: remote D1 needs the owner's yes and must be applied BEFORE the worker is deployed."
- [ ] **Step 5: Commit** `test(spray): hold editor end to end, status (S2)`.

## Out of scope

- Problems, roles (start, hand, foot, finish), tails and double outlines (S3); browsing, filters, offline copy of holds (S4); logging (S5); the reset warning, copying holds to a new photo and the heatmap (S6, S10); mirror pairing (S8).
- Splitting holds, freehand tracing, automatic hold detection.
- Editing holds on an old (non-current) photo, and deleting a hold that a problem uses (S3 rules it).
- Showing hold outlines to climbers.
- Double-tap zoom, momentum fling, rotating the photo.
- R2 or any paid service. Any remote migration, push or deploy (the owner's yes).
