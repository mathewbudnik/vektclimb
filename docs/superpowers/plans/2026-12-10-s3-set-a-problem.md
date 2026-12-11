# S3 Set a problem: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any signed-in climber can set a problem on a published spray wall, as on Stōkt. They tap holds on the zoomable wall photo and give each one a role: start (1 or 2 holds; a single start hold means both hands, shown with two tails), hand, foot (double-tap is the shortcut) or finish (1 or 2). They add a name (with a Random button), a V grade or "V?", a foot rule (preset or their own words), up to 3 style tags and a description, then keep it as a draft or publish it. Setters edit and delete their own problems. Gym staff can hide any problem on their gym's walls. A read-only problem page draws the holds with role marks that differ by shape as well as colour, and lists the roles in text. S4 will open it from its list and S5 will log on it. S3 has no browse list for other people's problems, no logging and no "I sent it" (see Departures).

**Architecture:**
- **Tables.** Migration `0075_spray_problems.sql`. Re-check the number at build time and take the next free one; `meta/_journal.json` gets no entry, as in S1 and S2.
  - `spray_problems`: one row per problem. It belongs to a wall **and a photo** (`spray_wall_photos.id`), so S6's new photo leaves it on the photo it was set on. `setter_id` is a `players.id` and **nullable**: the purge sets it to NULL and the problem stays, anonymous.
  - `spray_problem_holds`: `(problem_id, hold_id, role)`, one row per hold used, and one role per hold. `hold_id` points at `spray_holds.id`, which is never hard-deleted (S2), so a hold always resolves.
  - `spray_problem_saves`: one row per create, edit, delete or hide. It is the rate-limit count, the guard token every later statement of that write checks, and a per-player history that the purge removes (`user_id`, listed in `OWN_TABLES`).
- **Rules in one place.** `packages/shared/src/sprayProblems.ts` holds the constants, the zod schemas, the role rules (`checkRoles`), the foot-rule presets, the text checks (`hasLink`, the visible-text rules) and `randomProblemName`. The worker validates with it and the web screens use it to stop bad input before sending.
- **Routes.** A new `apps/worker/src/spray/problems.ts` exports `sprayProblemRoutes`, mounted on `/api/spray` beside `sprayRoutes` and `sprayHoldRoutes`:
  - `POST /api/spray/walls/:id/problems` creates a problem (any signed-in player who isn't suspended). The phone makes the id, so a retry creates nothing new.
  - `GET /api/spray/walls/:id/problems` returns only **the caller's own** problems on the wall (drafts and published), so drafts can be found again. S4 adds everyone's list.
  - `GET /api/spray/problems/:id` returns one problem with its holds' outlines, roles and a removed flag.
  - `PATCH /api/spray/problems/:id` is the setter's edit, guarded on `baseVersion`. It can publish a draft.
  - `DELETE /api/spray/problems/:id` is the setter's soft delete.
  - `POST /api/spray/problems/:id/hide` lets staff of the wall's gym hide or unhide a problem.
- **Moderation.** `spray_problem` becomes a report target (K8 and C1 reports, `moderation_holds`, the owner's `/admin/reports`). Blocks hide problems both ways. The word filter runs in `'comment'` mode on the name, the description and a custom foot rule.
- **Web**, in `apps/web/src/spray/`:
  - `problemPick.ts`: the hold-picker reducer (pure).
  - `problemMarks.ts`: role-mark geometry (pure): tails, the double outline and the dim mask.
  - `ProblemLayer.tsx`: an SVG that draws the role marks.
  - `HoldPicker.tsx`: the keyboard hold picker.
  - `ProblemSetter.tsx` at `/spray/$wallId/new` and `/spray/problem/$problemId/edit`.
  - `ProblemView.tsx` at `/spray/problem/$problemId`.
  - `MyProblems.tsx`: the setter's list on the wall page.
  - `problemsApi.ts`, `useProblems.ts` and `problemsCopy.ts`.
  - The wall page gains `Set a problem` and `Your problems`.

**Tech Stack:**
- Cloudflare Worker (Hono, D1), with zod in `packages/shared`.
- React 19 with TanStack Router and Query.
- Vitest. Worker tests run on the `sets-fixture` SQLite fixture with `setter-fixture.ts` and S2's helpers in `spray-holds-route.test.ts`. Web tests use `renderToStaticMarkup` and `vi.mock` with no DOM library, so the picker and mark logic are tested as pure functions.
- Playwright, with a mocked API and synthetic pointer events.

**Spec:** `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`:
- §11 S3 (:681): "Set a problem: tap holds, double-tap for feet, start (with matched starts), finish, foot rule, name, grade, tags, draft or public, "I sent it" (the angle shows from the wall)". Done when: "A problem saved on a phone shows its roles drawn correctly". Waits on: S2 (done, `docs/STATUS.md` S2 row).
- The S3 fold (:704): ungraded "?" problems; staff-managed foot-rule presets with free text still allowed; setter rules (rename or regrade always, delete only if nobody has sent it, a deleted account leaves the problem anonymous).
- §6.2, the setting flow: tap holds, double-tap for feet only, start tails (two tails on one hold for a matched start), finish holds drawn with a double outline, a foot-rule chip, and details (name with Random, description, angle, grade, style tags, public or private, "I sent it"). Anyone on the wall may set. "The setter can always edit the name and grade, but can only delete a problem nobody else has sent. Admins rename, hide spam and fix holds after sends."
- §6.6 borrows 2 (roles by shape: tails, double outline, fill), 3 (tap for a hand hold, double-tap for feet), 4 (foot-rule presets and free text, as a filter) and 6 (old problems survive a reset on their photo).
- §6.5 and §6.7: one reviewer disliked the dimmed wall; a "?" grade; remember the last sort (S4).
- §6.8: `spray_problems (wall, photo version, name, grade, foot rule, setter, public or draft, created, retired)` and `spray_problem_holds (problem, hold, role: start, hand, foot, finish)`.
- §6.9 parity row for S3, plus the rows for S4 (filters by grade, tags, setter, hold, liked, sent, mine; sort by publish date; foot-rule filter; offline), S5 (log, crowd grade, likes, comments), S6 (old problems kept), S7 (lists, benchmarks, circuits), S8 (mirror), S9 (private problems going public at a comp's start), S10 (hold heatmap, setting accuracy) and S11 (setter leaderboards). They were read so S3's schema needs no rework (see Rulings, "Forward fit").
- The base is the S1 and S2 plans and their code: `apps/worker/src/spray/{routes,holds,body}.ts`, `0073`, `0074`, `packages/shared/src/{spray,sprayHolds}.ts`, and `apps/web/src/spray/*`. `docs/STATUS.md` S1/S2 rows; `docs/overnight/2026-12-10-climber.md` S1/S2 notes, including S2's cut of hold points to 16 after a parse measured about 8 ms against the Workers Free 10 ms CPU budget.
- Public Stōkt research: `docs/research/kaya/stokt/README.md` (store screenshots 01, 02, 03 and 08 show the role marks and the details screen) and `docs/research/kaya/gap-check-2026-12-10.md` (rows on ownership rules, "?" grades and foot-rule presets). No Kaya or Stōkt server is called by this plan or its build.

## What exists today (read before starting)

- **S1** (`spray/routes.ts`) exports `fail`, `NO_STORE` and `ID_SHAPE`. `wallFor` is private, so S3 writes its own one-read wall lookup. Staff are found with K14's `staffAt(c, gymId)` → `{ staffId } | null` (an owner gets `staffId: null`). A wall is `draft | published | retired`, and its current photo is `spray_walls.current_photo_id`.
- **S2** (`spray/holds.ts`, `0074`):
  - Holds belong to a photo and are soft-deleted (`removed_at`).
  - `GET /photos/:id/holds` leaves removed holds out, so **a problem cannot be drawn from `useHolds`**: the problem response carries its own holds.
  - The `PUT` saves a whole set. It soft-deletes omitted holds and can reshape any hold's points.
  - Points are 3 to **16** per hold (`SPRAY_HOLD_POINTS_MAX = 16` in code; the S2 plan's 24 is out of date).
  - Shared geometry: `holdAt`, `pointInPolygon`, `centroid`, `boundsOf`, `scaleAbout`, `toPx` and `polygonAreaPx`.
- **S2 web:**
  - `PhotoViewer` takes `{ photo, url, alt, mode, touch, children, onIntent, findTarget, onSettle, onKey, wheel }`. It imports `viewerHelp(mode)` from `holdsCopy.ts`, which in Edit mode says "Tap the photo to add a hold", so S3 needs a `help` override prop.
  - `gesture.ts` emits `tap` only in `edit` mode. In edit mode a drag that starts on a hold reported `selected: false` pans, so the picker can never move a hold.
  - `HoldLayer`'s `Outline` draws only `plain`/`selected` and its SVG is `aria-hidden`. S3 draws roles in a new `ProblemLayer` and leaves `HoldLayer` alone.
  - The keyboard hold `<select>` is inline in `HoldEditor.tsx` (`data-hold-picker`, options from `selectionOrder`). It is not a component, so S3 copies the pattern into `HoldPicker.tsx` and does not refactor S2.
  - `useBlocker({ shouldBlockFn, enableBeforeUnload, withResolver: true })` is used at `HoldEditor.tsx:483`.
- **Moderation and safety:**
  - `moderation.ts` `isClean(text, 'comment')`.
  - `comments.ts` `guardCommentPost`, which suspends first and then runs the filter.
  - `blocks.ts` `blockedWith`.
  - `routes/climbComments.ts`, whose `VISIBLE` predicate covers blocks both ways, gone authors, unresolved `moderation_holds` (except for the author) and the viewer's own reports.
  - `routes/reports.ts`:
    - `REPORT_TARGETS` lives in `packages/shared/src/api.ts:908`.
    - Five per-type maps: `ownerOf`, `refreshNames`'s early return, `realLabel`, the resolve map, and the purge.
    - `HIDE_AT = 3`.
  - `screens/AdminReports.tsx` `TYPE: Record<ReportTarget, string>`.
  - `safety/ReportSheet.tsx`.
  - **There is no link-rule helper in the repo**: comments allow any text. S3 adds `hasLink` (see Rulings).
- **Grades:** boulder grades are integers, V0 = 0 to V17 (`MAX_BOULDER_GRADE = 17` in `setterRopes.ts`). `gradeLabelOf(null, 'boulder')` gives `V?`. **There is no Font scale anywhere in the repo.**
- **Style tags:** `SETTER_TAGS`, the 18 DNA skill ids from `dna.ts` `DNA_SKILLS` (terrain, holds, movement). Climbs and climbers' DNA already use them.
- **Setter display:**
  - `feed/person.ts` `feedPeople(db, rel, ids)` handles hidden names (moderation hold or name switched off reads "A climber") and gone accounts.
  - S3 sends only `{ userId, name }` and never `ink` or `grade`: the problem stays game-free.
- **Purge and export:**
  - `purge.ts` `OWN_TABLES` deletes by `user_id`. Explicit statements handle tables keyed otherwise, for example `climbs.fa_user_id` is set to NULL.
  - `routes/export.ts` `GET /api/me/export` lists every own-row table.
  - Tests: `purge.test.ts`, `export-route.test.ts`, `reports.test.ts`, `blocks.test.ts`.
- **Migrations:** this branch ends at `0074`. `origin/main` ends at `0057`. No local branch carries a `0075`.

## Rulings (each can be vetoed; the code has one place to change)

| Question | Ruling | Why | Cost if wrong |
|---|---|---|---|
| Who may set | **Any signed-in player** (`requirePlayer`, so profile finished and 18+) who is **not suspended** (`refuseIfSuspended`), on a **published** wall's **current** photo with at least 2 live holds. Staff get no extra setting rights. | Owner: full Stōkt parity, where any user sets (§6.2). | None. |
| Roles | One role per hold per problem: `start`, `hand`, `foot`, `finish`. Rules (`checkRoles`): **1–2 start**, **1–2 finish**, **2–60 holds in all** (`SPRAY_PROBLEM_HOLDS_MIN/MAX`), no hold twice. `hand` means any limb may use it, `foot` means feet only. The reasons, first failing wins: `no_start`, `too_many_starts`, `no_finish`, `too_many_finishes`, `too_few`, `too_many`, `duplicate`. | Stōkt's four marks (§6.2, store shot 03). A climb with only a start and a finish is valid (a one-move dyno). | None. |
| Matched start | **Derived, not stored**: exactly one start hold means both hands start on it, drawn with **two tails**; two start holds get one tail each. No column. | It is how Stōkt draws it (store shot 08). One start hold with one free hand is not a real case. | If the owner wants "one start hold, other hand anywhere", add a nullable `start_matched` column later (additive). |
| Tap gestures | A row of role chips (`Start`, `Hand`, `Foot`, `Finish`, a radio group, default `Hand`) sets the **active role**. **Tap** a hold that isn't picked to give it the active role. Tap it again with the same active role to unpick it. Tap a hold with another role to change it to the active role. **Double-tap** a hold (two taps on the same hold within 350 ms, `DOUBLE_TAP_MS`) makes it `foot`, whatever the active role: the second tap first undoes the first tap's change. A tap that would make a third start or finish is refused with a plain line (`Start holds: 2 at most. Tap one to remove it first.`). Taps on empty photo do nothing. | Spec S3 says "double-tap for feet". The owner asked for role chips. The chips make start and finish one-handed on a phone, and double-tap stays as Stōkt's shortcut. The 350 ms wait never delays the first tap: the effect is immediate and corrected on the second tap. | A climber who double-taps by accident gets a foot hold and taps again. |
| Picker in the viewer | `PhotoViewer mode="edit"` with a `findTarget` that returns `{ kind: 'hold', id, selected: false }` from S2's `holdAt` (smallest hold containing the point, else nearest outline within 22 screen px) or `{ kind: 'empty' }`. It never returns `selected: true`, `point` or `mid`, so **no drag can move or reshape a hold**: a drag pans, two fingers pinch. A new optional `help` prop on `PhotoViewer` replaces `viewerHelp(mode)`. | It reuses S2's gesture machine and hit test unchanged. | None. |
| Keyboard path | On the focused viewer (edit mode shows S2's centre cross), `Enter` gives the hold under the cross (`holdAt` at the view centre) the active role, through the picker's `onKey`. No new `PhotoViewer` prop is needed for it. Also, `HoldPicker.tsx` is a `<select>` labelled `Choose a hold`. Options run in `selectionOrder` (top to bottom, then left to right) and read like `Hold 12, start` or `Hold 13, not used`. Beside it sit five buttons: `Start`, `Hand`, `Foot`, `Finish`, `Not used`. They apply to the chosen hold and go through the same reducer and limits. The chosen hold is drawn with the selected style. The select is visible, not `sr-only` as in S2's editor: picking is the main job here. | The owner asked for a keyboard path that reuses S2's select pattern. | None. |
| Role marks (drawn) | All strokes use `vector-effect: non-scaling-stroke` with a 3 px black under-stroke at 45%, as S2. **Hand**: a plain white outline, 2 px. **Foot**: the outline filled at 45% opacity, outline 1.5 px. **Start**: a white outline, plus 1 or 2 **tails**, each a 14 screen-px line straight down from the hold's lowest point (two tails 8 px apart), plus a small `S` letter badge. **Finish**: a **double outline**, the outline plus a copy scaled ×1.35 about the centroid (`scaleAbout`), plus a small `T` badge (for top). Colours are a second cue only: start green, finish magenta, foot cyan, hand white. Hexes come from the existing hold-colour names (`holdName`'s set) and are checked at 3:1 against the dimmed wall. A **legend** row under the photo draws the four marks with their words. A **text list** says `Start: 1 hold, both hands`, `Hands: 6 holds`, `Feet: 3 holds`, `Finish: 1 hold`. | §6.6 borrow 2 says roles go by shape, not colour. The owner asked for colour plus a shape or letter. Letters help on a busy wall, and `F` is avoided because foot and finish both start with it. | The badge letters could clutter small holds. They are hidden below 24 screen px of hold size, and the shapes still show. |
| Dimming | The problem view dims the photo 45% outside the problem's holds, using an SVG mask with a hole per hold. A `Dim the wall` switch (on by default, remembered in `localStorage` key `vekt.spray.dim`) turns it off. The picker never dims: every live hold shows a thin 50% white outline so it can be tapped, and picked holds show their role marks. | Stōkt dims (§6.2), and one reviewer found that unpicked holds were hard to see. The switch covers both. | None. |
| Removed holds (S2 `PUT` against problems) | **Allow, and mark the hold as gone. The S2 route and editor are unchanged.** Removing a hold that a problem uses is allowed. The problem keeps its `spray_problem_holds` row. The problem response returns that hold with `removed: true` and its last outline. The view draws it dashed and says `1 hold on this problem was taken off the wall.` (or `{n} holds…`). **Reshaping** a hold moves its outline under every problem that uses it, because the outline belongs to the photo. | S6's row asks for a *warning* that lists what a removed hold breaks, not a refusal. A hold that is physically off the wall must be removable. A 409 would fail a whole 600-hold save over one hold. S2's undo-after-save brings the same id back, and the problem is whole again. Reshaping is staff fixing an outline. | Until S6 adds the warning, staff can break problems without seeing it. The problem says so plainly, and nothing is deleted. |
| Which holds a save may use | Create and every holds edit must name only **live** holds (`removed_at IS NULL`) **of the problem's photo**, and that photo must be the wall's **current** photo. Both are checked **inside the first statement of the batch**: a count of matching live holds must equal the number sent. A pre-read is not enough, because an S2 save can land between. A miss gives one read to explain it: 409 `not_current`, or 400 `invalid` `reason: 'hold_gone'`. When an edit is opened, the picker drops removed holds and says `{n} holds were taken off the wall and have been left out.` | A problem never gains a hold that isn't on the wall. | None. |
| Holds on an old photo | Once the wall has a newer photo (S6), a problem's **holds** can't be edited (409 `not_current`). Its name, grade, description, tags and foot rule still can. | S2's rule is that only the current photo changes. S6 can open this up. | None. |
| Editing a published problem | The setter can always change **name, grade, description, tags and foot rule**. **Holds** can be changed too while nobody else has logged the problem. In S3 nobody can log, so that is always. **S5 adds the refusal** (409 `has_sends`) in the same `PATCH` guard. Published → draft is **not allowed** (400 `invalid` `reason: 'status'`). | Spec: rename and regrade always. Stōkt lets staff "fix holds after sends", so after S5 the setter's own hold edits stop once others have climbed it. | None in S3. |
| Delete | The setter soft-deletes (`deleted_at`). The row and its hold rows stay, and it reads as 404 to everyone. There is no hard delete and no undelete route. **S5 adds** "only if nobody else has sent it". Until then delete always works. | Spec fold; S5 owns sends. A soft delete keeps S10's and the purge's references whole. | None. |
| Staff hide | Staff of the wall's gym (`staffAt`) can hide or unhide any **published** problem there: `hidden_at` and `hidden_by_staff` (a staff id, or NULL for an owner). A hidden problem is 404 to everyone except its setter and that gym's staff. They see it with `The gym hid this problem.` Staff can't see drafts or edit text. | Spec §6.2: admins hide spam. Renaming and fixing holds after sends come with S5 and S6. | Staff can't fix a typo. The setter can, or the owner removes it via reports. |
| Reports | `spray_problem` joins `REPORT_TARGETS`. Wiring: `ownerOf` (`setter_id`, live rows only), `refreshNames` (no name, early return), `realLabel` (`name`, then ` · ` and the first 80 characters of the description), the resolve map (**remove** = `deleted_at = now, description = NULL, name = 'Removed problem'`; suspend hits the setter when there is one), `AdminReports.tsx` `TYPE` (`Spray problem`) and `ReportSheet` (the person reasons). Three reporters hide it via `moderation_holds` (K8's rule). The setter still sees it. | Any climber can publish text, so it is reported like a comment. | Older cached clients fail to parse `/api/reports/mine` once a `spray_problem` report exists. This was already accepted for K23. It clears on the next app update. |
| Text hygiene | **Name**: trimmed, 1–40 characters (`SPRAY_PROBLEM_NAME_MAX`), no control or format characters, at least one visible character (S1's wall-name rule). **Description**: trimmed, at most 500 (`SPRAY_PROBLEM_DESC_MAX`, same as `COMMENT_MAX`), newlines allowed, no bidi controls (`CommentBodySchema`'s rule), empty means NULL. **Custom foot rule**: 1–30 characters, the name rule. All three go through `isClean(text, 'comment')` → 400 `text_not_allowed` with `field` (the word is never echoed) **and** through `hasLink`, which refuses `://` and `www.` case-insensitively → 400 `invalid` `reason: 'link'`. Text is shown as text and never turned into links. | The owner said to use the same hygiene as comments. No link helper exists, so S3 adds the smallest one in shared, not a domain matcher, because grade-like text such as "V4.no" would trip one. | Plain domains ("example.com") pass. They show as text, not links. |
| Foot rule | `foot_rule` is a key: `marked` (`Marked feet only`, the default), `any` (`Any feet`), `follow` (`Feet follow hands`), `none` (`No feet`), or `custom` with `foot_rule_text`. The presets are `SPRAY_FOOT_RULES` in shared. **Staff-managed presets are not built in S3** (Departure): S4 owns the filter that needs them and adds a nullable `spray_walls.foot_presets` (keys like `w:<id>`) with no change to `spray_problems`. | Keys keep the S4 filter exact. A custom text never collides with a preset. | None. |
| Grade | `grade` is an integer 0–17 (V0–V17, `MAX_BOULDER_GRADE`) or **NULL, shown as `V?`** (ungraded, an open project). It uses `gradeLabelOf(grade, 'boulder')`. **No Font or Dan-Kyu** (Departure): the app has no Font scale. A later display switch would be a label change on the same integer. | Owner: use the app's grade model. The spec fold asks for "?". | None. |
| Style tags | At most **3** (`SPRAY_PROBLEM_TAGS_MAX`), each one of the 18 `SETTER_TAGS` skill ids, stored as JSON text `tags` and shown with the existing tag words. | Stōkt's style chips (§6.2). Climbs and DNA already use these ids, so S4's tag filter and later DNA share them. | None. |
| Random name | A `Random` button fills the name from `randomProblemName(rand)`: an adjective and a noun from two fixed lists of 40 words each in shared. The test runs every pair through `isClean(…, 'name')`. Words are plain and climbing-neutral, with no game words. | §6.2 parity. | None. |
| Draft and published | `status` is `draft` or `published`, stored as **unchecked text** (S9 adds a `comp` hidden state, and S1's walls do the same). A draft is the setter's only, and staff can't see it. **Publish** is `PATCH { status: 'published' }` or the create body's `status`. It sets `published_at` once and never changes it after. `created_at` stays separate. | S4 sorts by publish date. S9 needs a third state with no table rebuild. | None. |
| Rate and size limits | Each one is checked **inside the first statement of the batch**: **20 creates per player in any rolling 24 h** (`SPRAY_PROBLEMS_PER_DAY`; deleted ones count). **10 open drafts per player per wall** (`SPRAY_DRAFTS_PER_WALL`). **30 writes per player per rolling hour** (`SPRAY_PROBLEM_SAVES_PER_HOUR`, counting creates, edits, deletes and hides). **2,000 live problems per photo** (`SPRAY_PROBLEMS_PER_PHOTO`, drafts included). Any of these → 429 `rate_limited` with `limit: 'day' \| 'drafts' \| 'hour' \| 'photo'`. Body cap **32 KiB** (`SPRAY_PROBLEM_MAX_BYTES`), read with S1's `readImageBody`, so oversize → 413 `too_large`. | The owner suggested 20 a day and "3 drafts". 10 drafts suits Stōkt's private problems, which climbers use as personal projects and S9 uses to stage comp problems. The hourly cap protects D1's daily writes: at most about 62 rows per edit. | Each limit is one constant. |
| Atomic writes and guard | **Create**: one `db.batch`. (1) `INSERT INTO spray_problem_saves … SELECT … WHERE` the day, hour, draft and photo counts hold, the wall is published, the photo is current, every hold is live on it, and the id is unused. (2) `INSERT INTO spray_problems … WHERE EXISTS (save row)`. (3) `INSERT INTO spray_problem_holds SELECT … FROM json_each(?) WHERE EXISTS (save row)`. **Edit**: (1) the save row guarded the same way plus `version = baseVersion`, setter is the caller, not deleted, and (for holds) photo current and holds live. (2) `UPDATE spray_problems SET …, version = version + 1 WHERE id = ? AND EXISTS (save row)`. (3) when holds change, delete rows not in the set and (4) upsert the role only where it differs, both guarded. **Delete and hide**: a guarded save row plus one `UPDATE`. A first statement with `changes === 0` gives one read to name the reason. | S2's shape: the batch is one transaction and its first statement is the gate. A per-request token (the save row id) means a stale request writes nothing. | None. |
| Idempotent create | The phone makes the problem id (`crypto.randomUUID()`) when the flow opens. If `POST` finds that id already belongs to the same setter on the same wall, it answers **200** with the stored problem and writes nothing. If the id belongs to anyone or anything else → 409 `id_taken`. A new problem → **201**. | A retry after gym wifi drops must not make two problems. | None. |
| Concurrency on edit | Optimistic: every `PATCH` sends `baseVersion`. A stale one → 409 `problem_changed` with `{ version }`. The setter screen then offers `Load the saved version` (with a confirm) and `Save mine over it` (re-sends with the new base). Nothing is merged. | It is one person on two phones, so this is rare. It copies S2's pattern. | None. |
| D1 limits | Holds go in **one** bound JSON string, `[{"h":id,"r":role}]` (60 at most, about 3.5 KB). No list of ids is bound. Statement counts: create about 4 lookups (session, player, suspension, wall) + 3 in the batch = **7**. Edit about 4 + 4 = **8**. Read about 3 auth + 1 gym id + 1 `staffAt` + 1 problem + 1 holds + `relationsOf` (3) + `feedPeople` (≤ 3) = **≤ 13**. Every case is under the Free plan's 50. The builder checks the current D1 Free limits (queries per invocation, bound parameters, statement size, rows written per day) in the Cloudflare docs, and the tests count statements. | Free plan, no paid service. | Changing one constant. |
| CPU | Validation costs O(holds), with no geometry checks on the server. Hold shapes were checked at the S2 save. | Workers Free has a 10 ms CPU limit, and S2's parse already used about 8 ms. S3 adds no polygon work. | None. |
| Who may read a problem | `GET /api/spray/problems/:id` → 404 `not_found` (`private, no-store`, byte-equal to an unknown id) when any of these hold: the problem is missing or deleted; its wall is retired; its photo is discarded; it is a **draft** and the caller isn't the setter; it is **hidden** and the caller is neither the setter nor that gym's staff; it is under an unresolved **moderation hold** and the caller isn't the setter; the setter and the caller have a **block** either way; or the **caller reported it**. Otherwise 200 for any signed-in player. A problem on an old published photo stays readable (S6). | It reuses K8's `VISIBLE` rules, and S1's photo rule for the wall and photo. | None. |
| Setter shown | `setter: { userId, name } \| null`, resolved with `feedPeople`. A hidden name reads `A climber` with `userId: null`. A deleted (still restorable) or purged account gives `null`, shown as `A climber`. There is never an ink, grade, level or crown. `own: boolean` says whether the caller set it. | Spec: a deleted account leaves the problem anonymous. Game-free. | None. |
| Purge | **Explicit statements, not only `OWN_TABLES`** (Departure from the brief's wording). In `purgeOne`'s batch: (1) reports and `moderation_holds` on the player's **drafts and deleted** problems; (2) those problems' `spray_problem_holds`; (3) those problems; (4) `UPDATE spray_problems SET setter_id = NULL WHERE setter_id = ?`, so published live problems stay, **anonymous, keeping their name and description**. `spray_problem_saves` joins `OWN_TABLES` (`user_id`). | Spec fold: "a deleted account leaves the problem anonymous". Others' S5 sends and S6 survival need the problem. It is the `climbs.fa_user_id` pattern. | If the owner wants the name and description cleared too, it is one more `SET`. |
| Export | `GET /api/me/export` gains `sprayProblems`: every problem the player set, deleted ones included with `deletedAt`, as `{ id, gymSlug, wall, name, grade, footRule, description, tags, status, createdAt, publishedAt, updatedAt, deletedAt, hidden, holds: [{ holdId, role }] }`. No other player's id. Hold outlines are left out: they are the gym's data. | K13: everything stored about the player. | None. |
| Blocks and suspension | Blocked either way → the problem is 404 (above). A suspended player can't create, edit or publish (403 `suspended`, checked **before the body is read**), but can still delete their own and read problems. | K8 and C1 rules. | None. |
| Caching | Every route sends `Cache-Control: private, no-store` and `Vary: Cookie`. S4 decides the offline copy, keyed by problem id and `version`. | As S2. | None. |
| My problems list | `GET /api/spray/walls/:id/problems` returns `{ items: [{ id, name, grade, status, hidden, holdCount, updatedAt, publishedAt }] }`: the caller's own non-deleted problems on that wall (any photo), newest `updated_at` first, at most 100. There is no list of other climbers' problems in S3 (S4). | Drafts must be findable to edit or publish them, and the e2e needs a path to them. | Until S4, other climbers' problems open only from a link. |
| Leaving with unsaved work | `useBlocker` as in `HoldEditor.tsx` asks `Leave without saving? This problem isn't saved yet.` (`Leave` / `Stay`). There is no local backup: `Save as draft` keeps work on the server. | Simpler than S2's backup. A draft is one tap. | A killed tab loses an unsaved problem, which takes about a minute to redo. |
| Forward fit (S4–S11) | S4: index `(photo_id, status, deleted_at, published_at)`, `tags` JSON, `foot_rule` keys, `setter_id` for the setter filter, `spray_problem_holds(hold_id)` index for "problems using this hold". S5: sends point at `spray_problems.id`; the `has_sends` guard slots into the `PATCH` and `DELETE` first statements. S6: `photo_id` on the problem, holds that never vanish, and the hold index for "what a removed hold breaks". S7: lists reference problem ids; circuits (numbered, and able to revisit a hold) get their own table, because the `(problem_id, hold_id)` key forbids a repeat. S8: a mirror is a nullable `mirror_of` column later. S9: a new `status` value. S10: `setter_id`, `grade` and the hold index. S11: `setter_id` and `published_at`. **Nothing in S3 needs a rebuild later.** Later items add nullable columns or new tables only. | The owner asked that S3's schema need no rework. | None. |
| Game-free and 18+ | Every route calls `requirePlayer`. There is no XP, level, division, territory, ink, crown, scout or bounty, and nothing reads `gameOn`. | Owner. | None. |

## Departures from the spec row (for the owner)

| Spec says | S3 does | Where it goes |
|---|---|---|
| "I sent it" in the setting flow (§6.2, S3 row) | Not built. | **S5**, which owns ascents, sessions and the pyramid. It adds the toggle to the Check step and logs a real send at publish. |
| Setter can delete only if nobody has sent it | Delete always works (nobody can send yet). | **S5** adds the 409 `has_sends` guard. |
| Staff-managed foot-rule presets | Fixed presets plus free text. | **S4**, with the foot-rule filter (a nullable `spray_walls.foot_presets`). |
| Grade carousel with Hueco, Font, Dan-Kyu (§6.2) | V0–V17 and `V?` only. | Later, as a display switch on the same integer, if the owner wants it. |
| Admins rename and fix holds after sends | Staff hide and unhide only. The owner removes via reports. | **S5/S6** (after sends exist). |
| Browse list (other climbers' problems) | Only the caller's own list. | **S4**. |
| Matched start as its own gesture | Derived: one start hold means both hands. | A nullable column later, if needed. |
| Brief: purge deletes spray problems | Drafts and deleted problems are deleted. Published ones become anonymous (name and description kept). | Owner veto possible (one `SET`). |
| Brief: "3 drafts" | 10 open drafts per wall. | One constant. |

## Global Constraints

- **Done when** (spec S3): a problem saved on a phone shows its roles drawn correctly. The check is in Task 3:
  - In the Android emulator at phone size, as a local non-staff player, open a published SST spray wall with marked holds → `Set a problem`.
  - Tap 2 start holds, 4 hand holds, double-tap 2 foot holds, and pick `Finish` and tap 1 hold, all with adb taps.
  - `Next` → name `Test crimp line`, `Random` once then type the name back, grade `V3`, foot rule `Marked feet only`, tag `holds-crimp` → `Next` → `Publish`.
  - The problem page shows 2 single-tailed starts with `S`, 4 plain hands, 2 filled feet and 1 double-outlined finish with `T`, with the text list `Start: 2 holds · Hands: 4 holds · Feet: 2 holds · Finish: 1 hold`.
  - A second player opening the link sees the same marks.
  - Then edit it down to 1 start hold: two tails appear.
  - If two `adb shell input tap` calls can't land within 350 ms (`DOUBLE_TAP_MS`), try `adb shell "input tap x y & input tap x y"`. If that still fails, set the feet with the `Foot` chip and write "double-tap not verified on the emulator" (the reducer test and Playwright still cover it).
- **The staff and suspension checks come before the body is read** on `POST`, `PATCH` and hide. A test asserts the stream was never pulled for a suspended player and for a non-staff player on hide.
- **Only S3 files plus these limits on existing files:**
  - `apps/worker/src/index.ts`: one `app.route('/api/spray', sprayProblemRoutes)` line after S2's.
  - `apps/worker/src/db/schema.ts`: mirror the three tables.
  - `packages/shared/src/index.ts`: `export * from './sprayProblems';`.
  - `packages/shared/src/api.ts`: `'spray_problem'` appended to `REPORT_TARGETS` **and** to the hand-written person-reasons `z.enum([...])` in `ReportSchema` (it lists its targets by hand; `MyReportsSchema`, `AdminResolveSchema` and `AdminReportsSchema` derive from `REPORT_TARGETS`). Nothing else.
  - `apps/web/src/safety/api.ts`: `'spray_problem'` added to the `Exclude<…>` list of `MyReportIds` (hidden server-side, like `climb_comment`). Nothing else.
  - `apps/worker/src/routes/reports.ts`: one entry in each of `ownerOf`, `realLabel` and the resolve map, plus `spray_problem` in `refreshNames`'s early return. Nothing else.
  - `apps/worker/src/purge.ts`: the four statements and `'spray_problem_saves'` in `OWN_TABLES`.
  - `apps/worker/src/routes/export.ts`: one query and one key.
  - `apps/web/src/screens/AdminReports.tsx`: one `TYPE` entry.
  - `apps/web/src/safety/ReportSheet.tsx`: only if its types need it (they shouldn't: non-climb targets take the person reasons).
  - `apps/web/src/spray/PhotoViewer.tsx`: one optional `help?: string` prop (default unchanged).
  - `apps/web/src/spray/SprayWallScreen.tsx`: a `Set a problem` link and `<MyProblems>` under the photo, for published walls.
  - `apps/web/src/router.tsx`: three lazy routes.
  - Existing tests: only `export` on helpers the new tests import (`spray-holds-route.test.ts`), plus new cases appended to `reports.test.ts`, `purge.test.ts` and `export-route.test.ts`.
- **Off limits:** `apps/web/src/setter/` and `apps/worker/src/setter/` (imports only), `apps/web/src/design/` (import only), `map/*`, `routes/gym.ts`, `routes/gymPage.ts`, `spray/holds.ts`, `spray/routes.ts`, `HoldEditor.tsx`, `HoldLayer.tsx`, `holdEdits.ts`, `gesture.ts`, and the props of `Sheet`, `Segmented` and `Frame`.
- **No email or staff id** in any problem response. The only player ids are `setter.userId` (as K8 sends `author.userId`) and none for an anonymous setter. A test greps raw bodies.
- **Never hard-delete a problem or a problem-hold row** except in the purge. A test counts rows after delete, hide and a holds edit that drops a hold (the dropped row goes; the problem row stays).
- **Constants** in `packages/shared/src/sprayProblems.ts`:
  - `SPRAY_PROBLEM_HOLDS_MIN = 2`, `SPRAY_PROBLEM_HOLDS_MAX = 60`, `SPRAY_PROBLEM_STARTS_MAX = 2`, `SPRAY_PROBLEM_FINISHES_MAX = 2`.
  - `SPRAY_PROBLEM_NAME_MAX = 40`, `SPRAY_PROBLEM_DESC_MAX = 500`, `SPRAY_FOOT_RULE_TEXT_MAX = 30`, `SPRAY_PROBLEM_TAGS_MAX = 3`.
  - `SPRAY_PROBLEM_MAX_BYTES = 32_768`.
  - `SPRAY_FOOT_RULES` (keys and labels).

  In the worker, `problems.ts`: `SPRAY_PROBLEMS_PER_DAY = 20`, `SPRAY_DRAFTS_PER_WALL = 10`, `SPRAY_PROBLEM_SAVES_PER_HOUR = 30`, `SPRAY_PROBLEMS_PER_PHOTO = 2000`.

  On the web: `DOUBLE_TAP_MS = 350` in `problemPick.ts`.
- **Layout and wording:**
  - 390 px first.
  - Every control at least 44 px (`min-h-11 min-w-11`).
  - Inset focus rings: `outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg`.
  - Plain wording: no AI one-liners, no "due", "overdue" or "days left". Exact strings are in Task 2.
  - Reduce-motion: step changes and the dim switch don't animate unless `prefers-reduced-motion: no-preference` (120 ms fade).
  - Colour is never the only cue (Rulings, Role marks).
- **Migration:** `0075_spray_problems.sql` is additive. Remote D1 needs the owner's yes, and it must be applied **before** the worker that reads it is deployed (after 0073 and 0074).
- **Test runs** rewrite `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json`. Put them back with `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- **Commands:**
  - `npx vitest run --root apps/worker --maxWorkers=2` (one file: add the path)
  - `npx vitest run --root packages/shared`
  - `npx vitest run --root apps/web`
  - `npm run typecheck` (root, every workspace)
  - `npx playwright test apps/web/e2e/spray-problems.spec.ts --project=mobile`, then `--project=desktop`

## Review Focus

Each line is a test in the owning task. Read these first.
- People: S is staff at SST, P and Q are non-staff players, M is staff at Memorial only, O is an owner with no staff row, X is suspended.
- `w` is a published SST wall whose current photo is `p2` (2048×1536) with 20 live holds `h1..h20`, plus `hr`, which was removed by an S2 save. `p1` is its older published photo, with holds `g1..g5`.
- `pr` is P's published problem on `p2`, `dr` is P's draft, and `old` is P's problem on `p1` (inserted directly).

1. **Role rules** (Task 1, `sprayProblems.test.ts`, `checkRoles` and the schema).
   - 1 start + 1 finish → ok. 0 starts → `no_start`. 3 starts → `too_many_starts`. 0 finishes → `no_finish`. 3 finishes → `too_many_finishes`.
   - 1 hold → `too_few`. 61 → `too_many`. The same hold id twice (with different roles) → `duplicate`.
   - A role outside the four → schema `shape`. An extra key on a hold or on the body → `shape`. A non-UUID hold id → `shape`.
   - Grade `-1`, `18`, `3.5` and `"V3"` → `shape`. `null` and `0` → ok.
   - Tags: 4 → `shape`; `'crimpy'` (not a skill id) → `shape`; a duplicate tag → `shape`.
   - `footRule: 'custom'` with no text → `shape`. A preset key with text → `shape`.
2. **Text hygiene** (Task 1, shared and route).
   - Name `''`, `'   '`, `'​'`, 41 characters, and a name containing `‮` → 400 `invalid` `shape`.
   - Description of 501 characters → `shape`. A description with newlines → ok, stored trimmed. A whitespace-only description → stored NULL.
   - `'see https://x.io'` in the name, `'WWW.spam'` in the description, and `'ftp://a'` in a custom foot rule → 400 `invalid` `reason: 'link'`.
   - A spaced slur (S1's `SLUR` test string) in each of the three fields → 400 `text_not_allowed` with that `field`. The response body does not contain the word.
   - Every `randomProblemName` pair passes `isClean(…, 'name')` and is at most 40 characters.
3. **Create** (Task 1, `spray-problems-route.test.ts`).
   - P creates with id `u1`, 2 starts, 4 hands, 2 feet, 1 finish, published → 201. The rows: 1 problem (`photo_id = p2`, `setter_id = P`, `version 0`, `published_at` set), 9 hold rows, 1 save row.
   - The same body again → 200, same problem, still 1 problem row and 9 hold rows, still 1 save row.
   - Q posts id `u1` → 409 `id_taken`, nothing written.
   - Using `hr` (removed) → 400 `invalid` `reason: 'hold_gone'`. Using `g1` (old photo) → 400 `hold_gone`. Using a Memorial hold id → `hold_gone`. In every case zero rows are written.
   - Wall `w` drafted (no published photo) → 404. Retired → 404. A wall id at Memorial with no photo → 404.
   - **Race**: an S2 `PUT` that removes `h3` runs, then a create naming `h3` → 400 `hold_gone`, zero rows. Use `DB.batch` ordering: run the S2 save to completion, then the create.
   - **Race**: a new photo published on `w` after the create's pre-reads → 409 `not_current`, zero rows. Stub the pre-read, or publish between the lookup and the batch via a wrapped `DB.batch`.
   - The 21st create in 24 h → 429 `limit: 'day'`. The 11th open draft on `w` → 429 `limit: 'drafts'` (a draft on another wall is unaffected). The 31st write in an hour → 429 `limit: 'hour'`. The photo at 2,000 live problems (seeded with SQL) → 429 `limit: 'photo'`. Every 429 writes zero rows.
   - Two parallel creates by P with different ids when P is at 19 creates today → exactly one 201 and one 429.
   - A 40 KiB body with no `Content-Length` → 413 `too_large`, stream cancelled. Invalid UTF-8 → 400. Not JSON → 400. Empty → 400 `empty`.
   - X (suspended) → 403 `suspended`, stream **never pulled**. Signed out → 401. Profile unfinished → 403 `profile_incomplete`.
   - M and O create on `w` → 201 (anyone may set). Staff get no difference.
4. **Read and visibility** (Task 1).
   - P, Q, S and M each `GET pr` → 200, with holds carrying role and points.
   - `GET dr` → 200 for P. 404 for Q **and for S**, byte-equal to `GET /api/spray/problems/<random uuid>`.
   - After S hides `pr`: Q → 404; P and S → 200 with `hidden: true`; M (other gym) → 404.
   - Q blocks P → Q's `GET pr` → 404, and P's `GET` of Q's problem → 404.
   - Three reporters → `pr` held → 404 for Q, 200 for P. Q reports `pr` → 404 for Q only.
   - P soft-deleted (account `deleted_at` set) → `GET pr` for Q → 200 with `setter: null`. P's name hidden by moderation → `setter: { userId: null, name: 'A climber' }`.
   - `old` on `p1` → 200 for Q, with `photo.current: false` and `canEditHolds: false` for P.
   - After an S2 save removes `h5`, which `pr` uses → `GET pr` lists `h5` with `removed: true` and its last points. A later S2 save that brings `h5` back → `removed: false`.
   - After an S2 save reshapes `h6` → `GET pr` returns the new points.
   - `w` retired → `GET pr` → 404.
   - No raw body contains an email or a staff id. The only player id is `setter.userId`.
   - `SprayProblemSchema.parse` succeeds on every 200 body, and the exact key sets hold.
5. **Edit, publish, delete, hide** (Task 1).
   - P `PATCH dr { baseVersion: 0, status: 'published' }` → 200, `published_at` set, `version 1`. Publishing again leaves `published_at` unchanged.
   - Publishing a draft whose hold an S2 save removed → 400 `hold_gone`. Publishing a draft after the wall got a new photo → 409 `not_current`. A draft on a photo already at 2,000 live problems still publishes. Refusals write nothing.
   - `PATCH pr { status: 'draft' }` → 400 `reason: 'status'`.
   - P renames `pr` with `baseVersion` stale → 409 `problem_changed` `{ version }`, nothing written.
   - Two parallel edits on the same base → exactly one 200.
   - A holds edit that changes 1 role and drops 1 hold → that role row updated, the dropped row deleted, the others untouched. Sum the `changes` of the batch statements: 2 hold rows written.
   - A holds edit on `old` → 409 `not_current`. A name edit on `old` → 200.
   - Q `PATCH pr` → 404 (not Q's; read-visible but not editable gives 404 `not_found`, not 403, so drafts can't be probed). X (suspended) `PATCH` → 403 `suspended`, stream never pulled.
   - P `DELETE pr` → 204. The row stays with `deleted_at`, and `GET` → 404 for everyone. `DELETE` again → 404. A suspended P can still `DELETE`.
   - S `POST /hide { hidden: true }` on `pr` → 200. M → 403 `not_staff`, stream never pulled. P (not staff) → 403. S hiding `dr` (a draft) → 404. S unhides → visible again.
6. **Moderation, purge, export** (Task 1, appended to the existing files).
   - `reports.test.ts`:
     - Q reports `pr` (`spray_problem`) → `{ ok: true }`.
     - P reporting own `pr` → 400 `self`.
     - Three reporters → a hold.
     - Owner `/admin/reports` lists `Spray problem` with the label `name · description`.
     - Owner resolve `remove` → `deleted_at` set, `description` NULL, name `Removed problem`, and the problem is 404 to Q.
     - `suspend7` suspends P.
     - Reporting `dr` (a draft Q can't see) → 404 `target_not_found`.
   - `purge.test.ts`:
     - P has `pr` (published), `dr` (draft) and a deleted problem, each with reports. After the purge: `dr` and the deleted problem are gone with their hold rows, reports and holds.
     - `pr` stays with `setter_id` NULL, the same name, description and hold rows.
     - P's `spray_problem_saves` are gone.
     - Q's `GET pr` → 200 with `setter: null`.
   - `export-route.test.ts`: P's export has `sprayProblems` with all three (the deleted one with `deletedAt`), holds `[{ holdId, role }]`, no other player's id, and no points.
7. **Pure picker and marks** (Task 2, Vitest, no DOM).
   - `problemPick.ts`:
     - Tap `h1` with active `hand` → hand. Tap again → unpicked.
     - Active `start`: tap `h1`, `h2` → 2 starts. Tap `h3` → refused, state unchanged, `notice: 'start_full'`.
     - Active `finish` on a hand hold → finish.
     - Double-tap `h4` within 349 ms with active `hand` → foot, and the state equals a single `setRole(h4, 'foot')` from before the first tap. The same two taps 351 ms apart → picked then unpicked.
     - A double-tap on a start hold → foot.
     - `load(problem)` drops `removed` holds and reports `dropped: n`.
     - `validate` mirrors `checkRoles` in every case of Review Focus 1.
     - `counts` → `{ start, hand, foot, finish }`.
   - `problemMarks.ts`:
     - One start hold → two tail segments starting at the hold's lowest point, 8 screen px apart. Two start holds → one tail each.
     - Tail length is 14 screen px at any `k`.
     - The finish ring is the outline scaled ×1.35 about the centroid, and every point stays inside 0..1 (clamped).
     - The badge is hidden when the hold's longest side is under 24 screen px.
     - The dim mask has one hole per problem hold.
   - `problemsCopy.ts`: every exact string. `roleSummary({start:1,…})` → `Start: 1 hold, both hands`. Plurals.
8. **Screens** (Task 2, `renderToStaticMarkup`).
   - The `Set a problem` link shows on a published wall to any signed-in player. It does not show on a draft wall (staff view).
   - The setter shows `This wall has no holds marked yet. Ask the gym's staff to mark them.` with fewer than 2 live holds.
   - The role chips are a radio group with counts. `Next` is disabled with a reason line until `checkRoles` passes.
   - The Details step has every field, and `Random` fills the name.
   - The Check step shows `Save as draft` and `Publish` (an edit of a published problem shows `Save changes`).
   - The problem view has the legend, the text list, the removed-holds line, `The gym hid this problem.`, `Edit` and `Delete` only for the setter, `Hide` only for staff, and `Report` for others.
   - Every button has `min-h-11` and the focus classes.
   - The viewer's help line is the picker's own, not S2's "Tap the photo to add a hold".

**Also checked** (Task 1 unless noted):
- The same `GET` with `GAME_OFF_GYMS='*'` and `''` → equal bodies. No game words in any body.
- S2's `spray-holds-route.test.ts`, `spray-route.test.ts`, `reports.test.ts`, `purge.test.ts` and `export-route.test.ts` pass unchanged apart from the appended cases.
- A problem id longer than 64 characters or containing `/` → 404 without a query.
- Statement counts (wrap `DB.prepare` with a counter) for create, a 60-hold edit, a read with 60 holds, and my list. Record them in the Task 1 commit body; assert create ≤ 10, edit ≤ 10, read ≤ 15 and my list ≤ 6.
- `git diff --stat` shows nothing under `setter/`, and only the listed lines in `reports.ts`, `purge.ts`, `export.ts`, `api.ts` and `PhotoViewer.tsx`.

---

### Task 1: Problem tables, rules, routes, moderation, purge and export (worker + shared)

**Files:**
- Create:
  - `apps/worker/migrations/0075_spray_problems.sql`
  - `packages/shared/src/sprayProblems.ts`
  - `packages/shared/src/sprayProblems.test.ts`
  - `apps/worker/src/spray/problems.ts`
  - `apps/worker/test/spray-problems-route.test.ts`
- Modify (limits in Global Constraints):
  - `packages/shared/src/index.ts`, `packages/shared/src/api.ts`
  - `apps/worker/src/db/schema.ts`, `apps/worker/src/index.ts`
  - `apps/worker/src/routes/reports.ts`, `apps/worker/src/purge.ts`, `apps/worker/src/routes/export.ts`
  - `apps/worker/test/spray-holds-route.test.ts` (`export` on helpers only)
  - `apps/worker/test/reports.test.ts`, `purge.test.ts`, `export-route.test.ts` (appended cases)

**Interfaces:**
- Migration (exact):
  ```sql
  -- S3: spray wall problems. Any signed-in climber sets one on a published wall's current photo. A problem belongs to that photo
  -- (spray_wall_photos.id), so a new photo (S6) leaves it on the one it was set on. setter_id is a players.id, NULL after the purge
  -- (the problem stays, anonymous). status (draft|published, later more) is checked in the app. Rows are soft-deleted.
  CREATE TABLE `spray_problems` (
  	`id` text PRIMARY KEY NOT NULL,
  	`wall_id` text NOT NULL,
  	`gym_id` text NOT NULL,
  	`photo_id` text NOT NULL,
  	`setter_id` text,
  	`name` text NOT NULL,
  	`grade` integer,
  	`foot_rule` text NOT NULL,
  	`foot_rule_text` text,
  	`description` text,
  	`tags` text DEFAULT '[]' NOT NULL,
  	`status` text DEFAULT 'draft' NOT NULL,
  	`version` integer DEFAULT 0 NOT NULL,
  	`created_at` integer NOT NULL,
  	`updated_at` integer NOT NULL,
  	`published_at` integer,
  	`deleted_at` integer,
  	`hidden_at` integer,
  	`hidden_by_staff` text
  );--> statement-breakpoint
  CREATE INDEX `spray_problems_photo_idx` ON `spray_problems` (`photo_id`, `status`, `deleted_at`, `published_at`);--> statement-breakpoint
  CREATE INDEX `spray_problems_setter_idx` ON `spray_problems` (`setter_id`, `wall_id`, `status`);--> statement-breakpoint
  CREATE INDEX `spray_problems_wall_idx` ON `spray_problems` (`wall_id`, `published_at`);--> statement-breakpoint
  -- One row per hold a problem uses, one role each (start|hand|foot|finish, checked in the app). hold_id is a spray_holds.id,
  -- never hard-deleted, so a removed hold still draws (marked gone).
  CREATE TABLE `spray_problem_holds` (
  	`problem_id` text NOT NULL,
  	`hold_id` text NOT NULL,
  	`role` text NOT NULL,
  	PRIMARY KEY (`problem_id`, `hold_id`)
  );--> statement-breakpoint
  CREATE INDEX `spray_problem_holds_hold_idx` ON `spray_problem_holds` (`hold_id`);--> statement-breakpoint
  -- One row per create, edit, delete or hide: the rate limits, the token each write's later statements are guarded on, and
  -- the player's history (purged with them via OWN_TABLES).
  CREATE TABLE `spray_problem_saves` (
  	`id` text PRIMARY KEY NOT NULL,
  	`problem_id` text NOT NULL,
  	`user_id` text NOT NULL,
  	`kind` text NOT NULL,
  	`created_at` integer NOT NULL
  );--> statement-breakpoint
  CREATE INDEX `spray_problem_saves_user_idx` ON `spray_problem_saves` (`user_id`, `kind`, `created_at`);
  ```
  Later items add nullable columns or tables, never constraints. The expected ones are S5's sends table, S8's `mirror_of` and S4's `spray_walls.foot_presets`.
- `packages/shared/src/sprayProblems.ts` (signatures; doc comments may be worded freely):
  ```ts
  export const SPRAY_PROBLEM_ROLES = ['start', 'hand', 'foot', 'finish'] as const;
  export type SprayRole = (typeof SPRAY_PROBLEM_ROLES)[number];
  export const SPRAY_FOOT_RULES = { marked: 'Marked feet only', any: 'Any feet', follow: 'Feet follow hands', none: 'No feet' } as const;
  export type FootRuleKey = keyof typeof SPRAY_FOOT_RULES | 'custom';
  export const hasLink: (s: string) => boolean;                       // /:\/\/|www\./i
  export const SprayProblemNameSchema;                                // trim, 1..40, visible, no Cc/Cf
  export const SprayProblemDescSchema;                                // trim, ≤500, CommentBodySchema's rule, '' → null
  export const SprayProblemHoldSchema;                                // strict { h: uuid, r: SprayRole }
  export const SprayProblemCreateSchema;                              // strict { id: uuid, name, grade: int 0..17 | null, footRule: { key, text? }, description?, tags: SETTER_TAGS[] ≤3 unique, status: 'draft'|'published', holds }
  export const SprayProblemPatchSchema;                               // strict { baseVersion, …any subset of the above except id; status only 'published' }, at least one change
  export const SprayProblemSchema;                                    // the read shape (below)
  export const SprayMyProblemsSchema;                                 // { items: [{ id, name, grade, status, hidden, holdCount, updatedAt, publishedAt }] }
  export type RoleProblem = 'no_start' | 'too_many_starts' | 'no_finish' | 'too_many_finishes' | 'too_few' | 'too_many' | 'duplicate';
  export function checkRoles(holds: { h: string; r: SprayRole }[]): RoleProblem | null;
  export function roleCounts(holds: { r: SprayRole }[]): Record<SprayRole, number>;
  export const footRuleLabel: (key: FootRuleKey, text: string | null) => string;
  export function randomProblemName(rand: () => number): string;     // `${ADJ} ${NOUN}`, both lists 40 words
  ```
  Read shape:
  ```ts
  SprayProblem = {
    id, version, name, grade: number | null, footRule: { key: FootRuleKey; text: string | null }, description: string | null,
    tags: string[], status: 'draft' | 'published', createdAt, updatedAt, publishedAt: number | null,
    wall: { id, name, angleDeg }, gym: { slug, name },
    photo: { id, width, height, version: number, current: boolean },
    setter: { userId: string | null; name: string } | null, own: boolean,
    canEdit: boolean, canEditHolds: boolean, canHide: boolean, hidden: boolean,
    holds: { id: string; role: SprayRole; points: Pt[]; removed: boolean }[],   // ordered start, hand, foot, finish, then by hold created_at
  }
  ```
  `canEdit` = own and not suspended. `canEditHolds` = `canEdit`, photo current and wall not retired. `canHide` = staff of the gym and published. `hidden` is only ever true for the setter or staff (anyone else gets 404).
- `apps/worker/src/spray/problems.ts`:
  - The header comment covers: S3 problems; who may set, read, edit and hide; soft delete; the guard pattern; game-free.
  - Exported constants as in Global Constraints. `HOUR_MS` and `DAY_MS`.
  - `problemFor(c, id, viewerId): Promise<ProblemRow | Response>`. It checks `ID_SHAPE`, then makes one read joining `spray_problems`, `spray_walls` and `spray_wall_photos` with the visibility predicate below. It returns 404 `not_found` for every hidden case.
    ```sql
    -- ?1 problem, ?2 viewer, ?3 viewer is staff at the problem's gym (0/1, from staffAt after a gym_id pre-read)
    WHERE k.id = ?1 AND k.deleted_at IS NULL AND w.status != 'retired' AND p.discarded_at IS NULL
      AND (k.status = 'published' OR k.setter_id = ?2)
      AND (k.hidden_at IS NULL OR k.setter_id = ?2 OR ?3 = 1)
      AND (k.setter_id IS NULL OR k.setter_id = ?2 OR k.setter_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2))
      AND (k.setter_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'spray_problem' AND h.target_id = k.id AND h.resolved_at IS NULL))
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'spray_problem' AND r.target_id = k.id)
    ```
    `staffAt` runs on every read (it gives `canHide` and decides the hidden rule): read `gym_id`, then `staffAt`, then the visible read.
  - `holdsOf(db, problemId)`: `SELECT ph.hold_id, ph.role, h.points, h.removed_at FROM spray_problem_holds ph JOIN spray_holds h ON h.id = ph.hold_id WHERE ph.problem_id = ?`.
  - **`POST /walls/:id/problems`**, in this order:
    1. Headers (`NO_STORE`, `Vary: Cookie`).
    2. `requirePlayer`.
    3. Wall lookup: `ID_SHAPE`, then one read of the wall with its current photo. Missing, draft, retired or no current photo → 404.
    4. `refuseIfSuspended`. Nothing has been read from the body yet.
    5. `readImageBody(c, SPRAY_PROBLEM_MAX_BYTES)`, a strict UTF-8 decode and `JSON.parse` → `SprayProblemCreateSchema` → 400 `invalid` with `reason: 'shape'` or `'link'`. Then `checkRoles` → 400 `invalid` with that reason.
    6. `isClean` on name, description and custom foot text → 400 `text_not_allowed` `{ field }`.
    7. One `db.batch` (`token = randomUUID()`, `now`, `holds = JSON.stringify(body.holds)`):
       ```sql
       -- 1: the gate. Every limit, the wall and photo, every hold live on it, and the id unused.
       INSERT INTO spray_problem_saves (id, problem_id, user_id, kind, created_at)
       SELECT ?1, ?2, ?3, 'create', ?4
       WHERE NOT EXISTS (SELECT 1 FROM spray_problems WHERE id = ?2)
         AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND kind = 'create' AND created_at > ?5) < ?6
         AND (SELECT count(*) FROM spray_problem_saves WHERE user_id = ?3 AND created_at > ?7) < ?8
         AND (?9 = 'published' OR (SELECT count(*) FROM spray_problems WHERE setter_id = ?3 AND wall_id = ?10 AND status = 'draft' AND deleted_at IS NULL) < ?11)
         AND (SELECT count(*) FROM spray_problems WHERE photo_id = ?12 AND deleted_at IS NULL) < ?13
         AND EXISTS (SELECT 1 FROM spray_walls w WHERE w.id = ?10 AND w.status = 'published' AND w.current_photo_id = ?12)
         AND (SELECT count(*) FROM spray_holds WHERE photo_id = ?12 AND removed_at IS NULL
              AND id IN (SELECT json_extract(value, '$.h') FROM json_each(?14))) = json_array_length(?14);
       -- 2
       INSERT INTO spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, foot_rule_text, description, tags, status, version, created_at, updated_at, published_at)
       SELECT ?2, ?10, ?15, ?12, ?3, …, 0, ?4, ?4, CASE WHEN ?9 = 'published' THEN ?4 END WHERE EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1);
       -- 3
       INSERT INTO spray_problem_holds (problem_id, hold_id, role)
       SELECT ?2, json_extract(value, '$.h'), json_extract(value, '$.r') FROM json_each(?14) WHERE EXISTS (SELECT 1 FROM spray_problem_saves WHERE id = ?1);
       ```
       (Bind numbering is illustrative. The builder keeps every value bound, with no string building except fixed SQL.)
    8. When statement 1's `changes === 0`, one read explains it, in this order:
       - The id exists, is the caller's and is on this wall → 200 with the stored problem.
       - The id exists otherwise → 409 `id_taken`.
       - Wall not published, or not current any more → 404 or 409 `not_current`.
       - Holds not all live → 400 `invalid` `reason: 'hold_gone'`.
       - Otherwise the first limit that fails → 429 with `limit`.
    9. 201 with the `SprayProblem` (read back with `problemFor`).
  - **`GET /walls/:id/problems`**: `requirePlayer`; the wall must not be retired (a draft wall gives 404 to non-staff, as S1). Then `SELECT k.id, k.name, k.grade, k.status, k.hidden_at IS NOT NULL AS hidden, k.updated_at, k.published_at, (SELECT count(*) FROM spray_problem_holds WHERE problem_id = k.id) AS hold_count FROM spray_problems k WHERE k.wall_id = ? AND k.setter_id = ? AND k.deleted_at IS NULL ORDER BY k.updated_at DESC, k.id LIMIT 100`.
  - **`GET /problems/:id`**: `requirePlayer`, `problemFor`, `holdsOf`, then `feedPeople` for the setter with `relationsOf`. Build `SprayProblem`, parse with the schema, return it.
  - **`PATCH /problems/:id`**, in this order:
    1. `requirePlayer`.
    2. One read: the problem's setter, status, photo, wall and version. When it's missing, deleted, not the caller's, or not visible to them → 404.
    3. `refuseIfSuspended`.
    4. Read the body (cap) and run `SprayProblemPatchSchema`, `checkRoles` when `holds` is present, and `isClean`.
    5. `status: 'draft'` on a published problem → 400 `reason: 'status'`.
    6. The batch:
       - (1) A save row `kind = 'edit'` WHERE `version = baseVersion`, `setter_id = caller`, `deleted_at IS NULL`, the hour limit holds, and, **when holds are sent or a draft is being published**, the photo is current and every hold in the set (the one sent, or else the problem's stored rows) is live on it (the create's subquery). There is no photo cap on publish: drafts already count toward it.
       - (2) `UPDATE spray_problems SET <changed fields>, version = version + 1, updated_at = ?, published_at = COALESCE(published_at, CASE WHEN ?status = 'published' THEN ?now END) WHERE id = ? AND EXISTS (save row)`.
       - (3) Only when holds are sent: `DELETE FROM spray_problem_holds WHERE problem_id = ? AND hold_id NOT IN (SELECT json_extract(value,'$.h') FROM json_each(?)) AND EXISTS (save row)`.
       - (4) Only when holds are sent: `INSERT … SELECT … FROM json_each(?) WHERE EXISTS (save row) ON CONFLICT (problem_id, hold_id) DO UPDATE SET role = excluded.role WHERE role != excluded.role`.
    7. When (1) wrote nothing, one read: 404, 409 `problem_changed` `{ version }`, 409 `not_current`, 400 `hold_gone`, or 429.
    8. 200 with the problem.
  - **`DELETE /problems/:id`**:
    1. `requirePlayer`, then the setter-only lookup (404 otherwise).
    2. The batch: a save row `kind = 'delete'` (hour limit), then `UPDATE spray_problems SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL AND EXISTS (save row)`.
    3. 204. There is no `refuseIfSuspended`: a suspended player may still remove their own.
  - **`POST /problems/:id/hide`**:
    1. `requirePlayer`; one read of `gym_id` and status (missing, deleted or draft → 404).
    2. `staffAt` else 403 `not_staff`; then `refuseIfSuspended`. Both run before the body.
    3. The body, strict `{ hidden: boolean }`.
    4. The batch: a save row `kind = 'hide'` (hour limit, `user_id` = caller), then `UPDATE … SET hidden_at = CASE WHEN ? THEN ? END, hidden_by_staff = CASE WHEN ? THEN ? END, updated_at = ?`. The version is not bumped, so the setter's edits don't conflict.
    5. 200 `{ hidden }`.
- `reports.ts`:
  - `ownerOf.spray_problem`: `SELECT setter_id AS owner, 1 AS named FROM spray_problems WHERE id = ? AND deleted_at IS NULL` (without the deleted filter when `includeDeleted`). When `viewerId` is given and the problem is a draft the viewer can't see, return null, the same way `list` is treated.
  - `refreshNames`: early return.
  - `realLabel`: `SELECT name || CASE WHEN description IS NULL THEN '' ELSE ' · ' || substr(description, 1, 80) END AS label FROM spray_problems WHERE id = ?`.
  - Resolve map: `UPDATE spray_problems SET deleted_at = ?, description = NULL, name = 'Removed problem', updated_at = ? WHERE id = ? AND deleted_at IS NULL`.
- `purge.ts`, in `purgeOne`'s batch, before `OWN_TABLES`:
  ```ts
  ...['reports', 'moderation_holds'].map((t) =>
    q(`DELETE FROM ${t} WHERE target_type = 'spray_problem' AND target_id IN (SELECT id FROM spray_problems WHERE setter_id = ?1 AND (status = 'draft' OR deleted_at IS NOT NULL))`, id)),
  q(`DELETE FROM spray_problem_holds WHERE problem_id IN (SELECT id FROM spray_problems WHERE setter_id = ?1 AND (status = 'draft' OR deleted_at IS NOT NULL))`, id),
  q(`DELETE FROM spray_problems WHERE setter_id = ?1 AND (status = 'draft' OR deleted_at IS NOT NULL)`, id),
  q('UPDATE spray_problems SET setter_id = NULL WHERE setter_id = ?', id),
  ```
  Add `'spray_problem_saves'` to `OWN_TABLES`.
- `export.ts`: one more query in the `Promise.all` (problems joined to their wall and gym, plus one query for their hold roles, grouped in JS) and the key `sprayProblems`.

- [ ] **Step 1: Failing tests (RED).**
  - `sprayProblems.test.ts`: Review Focus 1, the shared parts of 2, and `randomProblemName` (every pair, with a seeded `rand`).
  - `spray-problems-route.test.ts`:
    - Reuse S2's helpers (`player`, `staff`, `ownerPlayer`, `mkWall`, `photoUp`, `publish`, `putHolds`, `rings`, `count`), exporting them if needed. Build `w` with `p1` and `p2`, holds on both, and `hr` removed.
    - A streamed `postProblem(p, wallId, body, { length? })` returns the response and the pull count, as S2's `putStream`.
    - Cover Review Focus 2 to 5 and every "Also checked" item.
    - A plain flow: P creates, Q reads the same roles and points.
  - The appended cases in `reports.test.ts`, `purge.test.ts` and `export-route.test.ts` (Review Focus 6).
- [ ] **Step 2: Run and confirm RED for the right reasons** (no table, no routes, no target):
  - `npx vitest run --root apps/worker --maxWorkers=2 test/spray-problems-route.test.ts test/reports.test.ts test/purge.test.ts test/export-route.test.ts`
  - `npx vitest run --root packages/shared`
- [ ] **Step 3: Implement** the migration, the schema mirror, the shared file, `problems.ts`, the mount, and the report, purge and export lines.
- [ ] **Step 4: Green.**
  - The worker suite, the shared suite and `npm run typecheck`.
  - These pass unchanged: `spray-route.test.ts`, `spray-holds-route.test.ts`, `spray-image.test.ts`, `climb-comments*.test.ts`, `blocks.test.ts`, `game-off-guards.test.ts`.
- [ ] **Step 5: Commit** `feat(spray): problem tables, rules and routes, reports, purge and export (S3)`. Put the measured statement counts in the body.

---

### Task 2: Hold picker, set and edit flow, problem view (web)

**Files:**
- Create in `apps/web/src/spray/`:
  - `problemPick.ts`, `problemPick.test.ts`
  - `problemMarks.ts`, `problemMarks.test.ts`
  - `ProblemLayer.tsx`, `ProblemLayer.test.tsx`
  - `HoldPicker.tsx`
  - `problemsApi.ts` (keys `sprayProblemKey(id)` and `sprayMyProblemsKey(wallId)`; `createProblem`, `fetchProblem`, `patchProblem`, `deleteProblem`, `hideProblem`, `fetchMyProblems`; errors carry `code`, `reason`, `limit`, `field` and `version`)
  - `useProblems.ts`
  - `problemsCopy.ts`, `problemsCopy.test.ts`
  - `ProblemSetter.tsx` (router-free `ProblemSetterView`), `ProblemSetter.test.tsx`
  - `ProblemView.tsx` (router-free `ProblemViewView`), `ProblemView.test.tsx`
  - `MyProblems.tsx`, `MyProblems.test.tsx`
- Modify:
  - `PhotoViewer.tsx` (the `help` prop)
  - `SprayWallScreen.tsx` (the `Set a problem` link and `<MyProblems>`) and its test
  - `screens/AdminReports.tsx` (the `TYPE` entry)
  - `router.tsx` (three lazy routes)

**Interfaces:**
- `problemPick.ts`:
  ```ts
  export const DOUBLE_TAP_MS = 350;
  export type PickState = { roles: ReadonlyMap<string, SprayRole>; active: SprayRole; chosen: string | null; last: { id: string; t: number; before: ReadonlyMap<string, SprayRole> } | null; notice: 'start_full' | 'finish_full' | 'too_many' | null };
  export type PickAction =
    | { type: 'tap'; id: string; t: number } | { type: 'active'; role: SprayRole } | { type: 'choose'; id: string | null }
    | { type: 'setRole'; id: string; role: SprayRole | null } | { type: 'load'; holds: { id: string; role: SprayRole; removed: boolean }[] };
  export function initPick(): PickState;
  export function pick(s: PickState, a: PickAction): PickState;          // refused → same roles, notice set
  export function loadDropped(holds: { removed: boolean }[]): number;
  export const pickedHolds: (s: PickState) => { h: string; r: SprayRole }[];
  export const pickProblem: (s: PickState) => RoleProblem | null;        // checkRoles
  export const pickCounts: (s: PickState) => Record<SprayRole, number>;
  ```
- `problemMarks.ts` (photo pixels; `k` screen px per photo px):
  ```ts
  export type Seg = readonly [Pt, Pt];
  export function tails(points: Pt[], photo: PhotoSize, count: 1 | 2, k: number): Seg[];
  export function finishRing(points: Pt[], photo: PhotoSize): Pt[];      // scaleAbout ×1.35, clamped
  export function badgeAt(points: Pt[], photo: PhotoSize, k: number): Pt | null;  // null under 24 screen px
  export const TAIL_PX = 14, TAIL_GAP_PX = 8, FINISH_SCALE = 1.35, BADGE_MIN_PX = 24;
  ```
- `ProblemLayer({ holds, allHolds?, photo, k, dim, chosen })`:
  - `holds` are the problem's `{ id, role, points, removed }`.
  - `allHolds` are drawn faint for picking (picker only).
  - Marks are as in Rulings. Removed holds are dashed.
  - The SVG is `aria-hidden`. The text list and legend sit outside the viewer.
  - Each mark has `data-role` and `data-removed` for tests.
- `HoldPicker({ holds, order, state, dispatch })`: the `<select>` `Choose a hold` and the five role buttons.
- `ProblemSetterView({ wallId, problemId?, go, back })`, inside `Frame title="Set a problem"` (`Edit problem` when editing). It has three steps, shown as `Step 1 of 3: Holds` and so on, plain text plus `Back` / `Next`:
  - **Holds:**
    - `PhotoViewer mode="edit" touch="none"` with `help={pickHelp}`, `findTarget` as in Rulings, and `ProblemLayer` with `allHolds`.
    - Below it, the role chips: a `Segmented label="Role"`, each option `Start 1` and so on. Labels carry counts; the visible count updates and is announced through a live region.
    - Then `HoldPicker`, the reason line (`problemsCopy.roleProblem`), and `Next` (disabled while `pickProblem` fails).
  - **Details:**
    - `Name` input with a `Random` button.
    - `Grade` `<select>` (`V?`, `V0` … `V17`).
    - `Foot rule` radio group (the four presets and `Your own words`, which shows a text input).
    - `Style` chip toggles: 18 skills with the existing tag words, 3 at most, the 4th disabled with `3 styles at most.`.
    - `Description` textarea (500 characters, counter shown at 450 and up).
    - The wall's angle shown as text (`30° wall`).
  - **Check:** the photo with `ProblemLayer` dimmed, the summary text, then `Save as draft` and `Publish`. Editing a published problem shows only `Save changes`.
  - Errors use `problemsCopy.saveError`. A 409 `problem_changed` shows its alert with two buttons.
  - Leave prompt as in Rulings.
  - States: signed out, offline, loading, error, missing, wall not published, fewer than 2 holds, and an edit of someone else's problem (`You can only edit problems you set.`).
- `ProblemViewView({ problemId, go, back })`, inside `Frame title={name}`:
  - A top line: `{grade label} · {footRule label} · {wall name} {angle}°`.
  - The `PhotoViewer` (`mode="view"`, `touch` from zoom as on the wall page) with `ProblemLayer`.
  - The `Dim the wall` switch, the legend, and the text list.
  - Below the text list: the removed-holds line, tags, the description, `Set by {name}` (`Set by A climber` when anonymous), and `Draft` or `The gym hid this problem.` when it applies.
  - Actions:
    - The setter: `Edit` and `Delete`, with the confirm `Delete this problem? It will be taken off the wall for everyone.` (`Delete` / `Cancel`).
    - Staff: `Hide` / `Show again`.
    - Others: `Report` (the existing `ReportSheet` with `targetType: 'spray_problem'`).
- `MyProblems({ wallId, go })`: a heading `Your problems`, then rows of `name · grade` with `Draft` / `Hidden by the gym` / `Published` and a hold count, each opening the problem. Empty: `Problems you set on this wall show here.`
- `problemsCopy.ts` (exact strings):
  - `pickHelp` → `Tap a hold to give it the role you picked. Tap it again to remove it. Double-tap for a foot hold. Pinch or use the zoom buttons to zoom.`
  - `roleProblem(r)`:
    - `no_start` → `Pick a start hold.`
    - `too_many_starts` → `Start holds: 2 at most.`
    - `no_finish` → `Pick a finish hold.`
    - `too_many_finishes` → `Finish holds: 2 at most.`
    - `too_few` → `Pick at least 2 holds.`
    - `too_many` → `A problem can have up to 60 holds.`
    - `duplicate` → `Each hold can have one role.`
  - `notice`:
    - `start_full` → `Start holds: 2 at most. Tap one to remove it first.`
    - `finish_full` → `Finish holds: 2 at most. Tap one to remove it first.`
    - `too_many` → `A problem can have up to 60 holds.`
  - `roleSummary(counts)` → `Start: 1 hold, both hands` / `Start: 2 holds`, `Hands: {n} holds`, `Feet: {n} holds`, `Finish: {n} hold(s)`. A role with zero holds is left out, except Start and Finish.
  - `removedLine(n)` → `1 hold on this problem was taken off the wall.` / `{n} holds on this problem were taken off the wall.`
  - `droppedLine(n)` → `{n} holds were taken off the wall and have been left out.` (singular `1 hold was …`)
  - `saveError(e)`:
    - `problem_changed` → `This problem was changed on another phone after you opened it.` (buttons `Load the saved version` / `Save mine over it`)
    - `not_current` → `This wall has a newer photo now. Holds on this problem can't be changed.`
    - `hold_gone` → `A hold you picked was just taken off the wall. Check your holds and try again.`
    - `text_not_allowed` → `That {field: name / description / foot rule} isn't allowed. Change it and try again.`
    - `link` → `Links aren't allowed in problems.`
    - `rate_limited`:
      - `day` → `You've set 20 problems today. Try again tomorrow.`
      - `drafts` → `You have 10 drafts on this wall. Publish or delete one first.`
      - `hour` → `Too many changes in the last hour. Try again later.`
      - `photo` → `This wall has 2,000 problems, the most it can hold.`
    - `suspended` → `Your account can't set problems right now.`
    - `id_taken` and anything else → `Couldn't save. Check your connection and try again.`
  - `leavePrompt` → `Leave without saving? This problem isn't saved yet.` (`Leave` / `Stay`)
  - `noHolds` → `This wall has no holds marked yet. Ask the gym's staff to mark them.`
  - `notYours` → `You can only edit problems you set.`
  - `hiddenLine` → `The gym hid this problem.`
  - `stylesMax` → `3 styles at most.`
  - Legend words: `Start`, `Hand`, `Foot`, `Finish`.
- `SprayWallScreen`: for a published wall with a photo, a `TEXT_BUTTON` link `Set a problem` (`data-set-problem`) to `/spray/{id}/new`, then `<MyProblems>`.
- Router (lazy, `pendingComponent: SprayWallLoading`, `pendingMs: 0`): `/spray/$wallId/new`, `/spray/problem/$problemId`, `/spray/problem/$problemId/edit`. TanStack ranks the static `problem` segment above `$wallId`. A router test confirms `/spray/problem/abc` opens the problem view, not the wall page.
- No XP, level, division, territory, ink, crown, scout or bounty anywhere.

- [ ] **Step 1: Failing tests (RED).**
  - `problemPick.test.ts`, `problemMarks.test.ts` and `problemsCopy.test.ts` per Review Focus 7.
  - `ProblemLayer.test.tsx`: `data-role` per mark, two tails for a single start, dashed removed holds, and a mask hole count.
  - `ProblemSetter.test.tsx`, `ProblemView.test.tsx` and `MyProblems.test.tsx`, plus the updated `SprayWallScreen.test.tsx`, per Review Focus 8. Use `vi.mock` of `./useProblems`, `./useSpray`, `./useHolds`, `./usePhotoUrl`, `../session` and the router, as S2's tests do.
- [ ] **Step 2: Run and confirm RED:** `npx vitest run --root apps/web src/spray`.
- [ ] **Step 3: Implement.** Then run the web suite and `npm run typecheck` until green. `git diff --stat` shows nothing under `setter/`, `design/` or `map/`, and one prop in `PhotoViewer.tsx`.
- [ ] **Step 4: Check it in the browser** (CLAUDE.md rule).
  - Setup: `preview_start` `worker` (local) and `dev`, migrations 0073 to 0075 applied locally only. Use a local non-staff player at `sst` on a published wall that has 20+ marked holds (made by a local staff player through S2's editor).
  - At 390 px:
    - `Set a problem` → pick 2 starts, 4 hands, double-click 2 holds for feet, then `Finish` + 1 hold.
    - A third start is refused with the line shown.
    - `Next` → Details (`Random` fills the name; 4th style disabled) → `Next` → Check → `Publish`.
    - The problem view shows every mark, the legend and the text list.
    - `Dim the wall` off and on.
    - `Edit` → remove one start → two tails → `Save changes`.
  - As a staff player: `Hide`, then the setter sees `The gym hid this problem.` and a second player gets the missing state.
  - Keyboard (desktop): `Choose a hold` → `Hold 3` → `Start`; Tab order runs chips, picker, Next.
  - Console clean.
  - Screenshots at 390 px: the Holds step with mixed roles, the Check step, and the problem view.
- [ ] **Step 5: Commit** `feat(spray): set, edit and view a problem with role marks (S3)`.

---

### Task 3: End to end, the done-when check, STATUS

**Files:**
- Create: `apps/web/e2e/spray-problems.spec.ts`
- Modify: `docs/STATUS.md`

- [ ] **Step 1: e2e** (mocked API, the style of `spray-holds.spec.ts`; the photo is drawn in the page and the holds come from the mock):
  - Climber, mobile:
    - `/spray/<id>` → `Set a problem` → taps on 9 holds with the chips (2 start, 4 hand, 1 finish), plus a double-tap on 2 more for feet → `Next` → name, `V3`, `Marked feet only`, one style → `Next` → `Publish`.
    - The `POST /api/spray/walls/<id>/problems` body has a UUID `id`, `status: 'published'`, 9 holds with the right roles, and `grade: 3`.
    - The mock answers 201, and the app lands on `/spray/problem/<id>` with marks `data-role` counts `start 2`, `hand 4`, `foot 2`, `finish 1`.
  - Retry: the first `POST` aborts (network), and `Publish` again sends **the same id**.
  - Mocked 409 `problem_changed` on an edit → the alert and both buttons. `Save mine over it` re-sends with the new `baseVersion`.
  - Mocked 429 `limit: 'drafts'` → the drafts line. Mocked 400 `hold_gone` → its line.
  - Edit to a single start hold → `PATCH` with 1 start, and the view shows 2 tails on it.
  - A removed hold in the mocked problem → the dashed mark and `1 hold on this problem was taken off the wall.`
  - Staff (mock `canHide`) → `Hide` sends `POST …/hide`. Setter → `Delete` → confirm → `DELETE`, and the app goes back to the wall page.
  - Leave the setter with picked holds → the leave prompt.
  - No console errors. Run at mobile and desktop.
- [ ] **Step 2: Run** `npx playwright test apps/web/e2e/spray-problems.spec.ts --project=mobile`, then `--project=desktop`, until green. Then the sweep:
  - The worker, shared and web suites, and `npm run typecheck`.
  - `spray.spec.ts`, `spray-holds.spec.ts`, `map.spec.ts`, `gym-page.spec.ts`.
  - Then `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json`.
- [ ] **Step 3: The done-when** (CLAUDE.md verification rule).
  - Setup:
    - `preview_start` `worker` and `dev`, then `npm run db:migrate:local` (**never** `--remote`).
    - Local test players come from preview sign-in (seed or fixture values only).
    - S has a local `setter_staff` row at `sst`. The SST wall has a published photo with holds marked by S, reusing S2's local walls and holds.
  - Android emulator, as P (not staff):
    - Open the wall → `Set a problem`. Use `adb shell input tap` for 2 starts and 4 hands; two fast taps on 2 holds for feet; `Finish` + 1 hold.
    - `Next`, fill the details, `Publish`.
    - The problem page shows the marks and the text list as in Global Constraints. Screenshot.
    - Relaunch the app: the problem is under `Your problems` and opens the same.
    - `Edit` → one start → two tails. Screenshot.
    - Stop the emulator.
  - As Q in the browser pane at 390 px, open the problem's link: the same marks. `fetch('/api/spray/problems/<id>')` in `javascript_tool` shows `own: false`, `canEdit: false`.
  - As S: `Hide`. Q reloads and gets the missing state.
  - As S, in S2's editor: delete one of the problem's hand holds and `Save`. P's problem page shows the dashed hold and the line. `Undo` + `Save` in the editor restores it.
  - Screenshots: the problem view on the emulator, the Holds step at 390 px, Q's view at 390 px, and the removed-hold line.
- [ ] **Step 4: STATUS row** under S2, in the same format:
  - Description: "S3 spray wall problems: any signed-in climber sets a problem on a published spray wall from `/spray/<id>` → Set a problem: tap holds with a role (start 1–2, hand, foot, finish 1–2; double-tap for a foot hold; one start hold means both hands), then name (Random button), V grade or V?, foot rule (presets or own words), up to 3 styles, description, and save as a draft or publish. Role marks differ by shape and letter, not only colour (tails and S for start, double outline and T for finish, filled feet), with a text list. Setters edit and delete their own; staff hide problems on their gym's walls; reports, blocks and the word filter apply. A problem belongs to the photo it was set on; a hold taken off the wall shows as gone on old problems. Account deletion keeps published problems, anonymous. Not yet: browsing others' problems (S4), "I sent it" and logging (S5). Not in the game (`docs/superpowers/plans/2026-12-10-s3-set-a-problem.md`)".
  - Branch: `claude/kaya-climber-map-532c02`.
  - State: "Committed; browser-checked at 390 px and desktop; problem set and drawn in the Android emulator. Not pushed. Migration 0075 is local only: remote D1 needs the owner's yes and must be applied after 0073 and 0074, BEFORE the worker is deployed."
- [ ] **Step 5: Commit** `test(spray): set a problem end to end, status (S3)`.

## Out of scope

- Browsing other climbers' problems, filters, sort, offline copy, next and previous (S4).
- "I sent it", logging, crowd grade, likes, comments, and the "delete only if nobody sent it" guard (S5).
- The reset warning, copying problems to a new photo, and the heatmap (S6, S10). Lists, benchmarks and circuits (S7). Mirror (S8). Comps (S9). Leaderboards (S11).
- Staff-managed foot-rule presets (S4). Font or Dan-Kyu grades. Staff renaming or fixing holds after sends.
- Any change to S2's hold editor or hold routes.
- R2 or any paid service. Any remote migration, push or deploy (needs the owner's yes).
