# Setter round 4 Implementation Plan: the crew's picking flow

> **For agentic workers:** this is a round plan. Each track below is handed to its own session, which writes its own task plan first (`docs/superpowers/plans/2026-12-0X-setter-r4-<track>.md`, using superpowers:writing-plans) and then builds it with superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** make the setting day work the way the Momentum crew actually works: pick a part of the wall, take colour and grade pairs that can change all morning, climbs placed for you, mark them Complete, and one person publishes the whole day after a check.

**Architecture:** four tracks on top of rounds 1 to 3, split by file so no two sessions write the same file. Step 0 adds three empty slots to shared screens first, the way round 3 did. Statuses keep their stored numbers; only what the app offers and how publishing works change. Where each climb sits on the wall is worked out from the wall's line and the stretch it is in, so nobody places dots by hand.

**Tech stack:** Cloudflare Workers + Hono + D1 (`apps/worker`), Vite + React 19 + TanStack Router/Query + Tailwind (`apps/web`), zod schemas (`packages/shared`), Vitest.

**Spec:** the owner's notes in `docs/superpowers/specs/2026-12-07-setter-round4-notes.md` (sections 1 to 12 and the open questions). Background: `docs/superpowers/specs/2026-12-07-setter-audit.md`, `2026-12-06-plastic-audit.md`, `2026-12-06-setter-apps-research.md`, and the round 3 plan `2026-12-07-setter-round3.md` (its "What every track must follow" still applies, with the changes below).

## Global Constraints

- Base: `claude/setter-r4-seams` (main at d59a3f62 plus the Step 0 slots), or `origin/main` once that branch is merged.
- Migrations: main ends at 0047; round 3's spares 0048–0054 stay reserved. Round 4 uses **0055 (track P)** only; 0056 is its spare. Local only; no remote migration without the owner's yes.
- Owner's words on look: "It still should look like a modern sleek app... I also don't want a ton of random text." Warnings and marks are short; icons and colour carry most of it.
- Owner's goal, the test for every screen: "Every user should know what's going where. They should know who's next to them... the colors that they're eligible to pick... grades." Information, not guardrails: nothing in this round blocks a pick; only Publish refuses.
- Boulder rules are unchanged on rope walls unless a track says so; rope walls keep round 3's anchor board and checks.
- Nothing paid: R2 stays off; push uses the keys already in the repo.
- Hard rules from CLAUDE.md: Plastic read-only; no deploy, push, merge or remote migration without the owner's yes; commit locally; no secrets; never edit climber screens.
- Done means checked: every screen clicked through at 390 px and desktop, light and dark, console clean, two browser contexts where two setters matter, screenshots in `docs/screenshots/setter-r4/<track>/`.
- Words: the crew says "zone" for a 4-boulder area, but Plastic's "Zone 21" is a whole wall. The app keeps "stretch" in code; on screen a stretch is shown by its place ("Geo 20, left", "Geo 20, 2nd from left") and the holder's initials, not by a number.

## Review Focus

1. **Two setters change pairs at once.** Ana swaps grades with Ben while Ben is changing his own colour. One of the two saves must get 409 and the other must land whole; neither climb may end up with half a swap. Owner: Track W, test `swap refuses when either climb moved on`.
2. **Publishing the day while someone is mid-edit.** The head setter presses Publish day while Jo's climb is open with an unsaved change. If Jo's climb was Complete it went live and Jo's later save must get 409 (its version moved); if it wasn't, it stays unpublished, Jo is told, and Jo's save still lands. Owner: Track P, test `publish day ignores climbs that are not Complete and bumps the versions it publishes`.
3. **A wall planned with fewer climbs than its stretches.** A plan shrinks from 12 to 7 climbs after stretches were claimed. Sections and auto-placement must still give every held climb a spot inside its holder's section, and never put two climbs on one spot. Owner: Track S, test `places climbs of a short last stretch inside that stretch`.
4. **A colour retired after it was taken.** A pair whose colour was retired since breakfast must still show its colour, still be checked, and Publish must name it rather than fail silently. Owner: Track P, test `publish check names a climb whose colour is retired`.
5. **Distance on a structure with several walls.** Same colour and grade on Geo 20's right end and Geo 21's left end are close on the floor even though they are on different walls. The distance count runs along the structure (walls in `wallOrder`, then stretch, then place), not inside one wall. Owner: Track K, test `counts distance across the walls of one structure`.

---

## Step 0: slots (one small commit, before any track)

Made by the coordinating session on `claude/setter-r4-seams` from main (round 3 and this plan are in main since PRs #54 and #57). **Done 2026-12-07.** Each track branches from `claude/setter-r4-seams` until it is merged, then from main. No behaviour change. Each slot renders a stub that returns null; `apps/web/src/setter/seams.test.tsx` asserts each renders nothing and the owning track updates that line.

| Slot (component, file) | Placed in | Props | Owner |
|---|---|---|---|
| `publishing/PublishDayButton` | `BoardScreen.tsx`, header, its own line under the date and warning count | `{ slug: string; date: string; day: SetterDay }` | P |
| `publishing/FixListLink` | `GymScreen.tsx`, right under the Today card (the card is one link, so the slot sits beside it, not inside) | `{ slug: string; date: string }` | P |
| `sections/SectionStrip` | `board/WallBoard.tsx`, under each boulder wall's heading, above the stretch cards | `{ slug: string; wall: SetterDay['walls'][number]; me: string; admin: boolean; onClaim: (stretch: number) => void }` | S |
| `swaps/SwapButton` | `EntrySheet.tsx`, its own line under the Move and Release row, only on a climb you hold | `{ slug: string; climb: SetterClimb; onDone: () => void }` (the day comes from the climb's set) | W |

- [x] Add the four stubs and their slots; update `seams.test.tsx`.
- [x] Run `npm test --workspaces --if-present` and the three typechecks: all green, counts unchanged except the seams test.
- [x] Commit: `chore(setter): round 4 slots (publish day, fix list, sections, swap)`.

## Four tracks

| Track | What | Branch | Migration | Starts |
|---|---|---|---|---|
| **P** | Statuses and publishing the day | `claude/setter-r4-publish` | 0055 | after Step 0 |
| **S** | Sections on the wall, climbs placed for you | `claude/setter-r4-sections` | none | after Step 0 |
| **K** | Checks and picking: what's next to you, what fits here | `claude/setter-r4-checks` | none | after Step 0 |
| **W** | Swaps and changing your own pairs | `claude/setter-r4-swaps` | none | when K has landed (its re-check runs K's rules) |

Owner's rule is two or three sessions at once: P, S and K together; W in the first free seat after K. Merge order: Step 0, then P, S, K in any order, then W.

---

## Track P: statuses and publishing the day

Owner's notes 9, 11, 12. "It should say not set, complete, and then a button to publish." "Once all of the boulders that have been worked on are all set, you could just hit publish set... There's just a publish assignment button." "A setter can't just push something that's ungraded."

**Start here.** Read the round 4 notes 9–12; `packages/shared/src/setter.ts` (statuses), `apps/worker/src/setter/sets.ts` (publish route), `publish.ts` (read only: `publishSet`), `assignment.ts`, `apps/web/src/setter/ClimbScreen.tsx`, `WallScreen.tsx`, `wallList.ts`, `BoardScreen.tsx`.

### Decisions

- **Statuses on screen:** Not set and Complete only. Stored numbers stay (1 and 5) so history and reports keep working. Migration 0055 maps setter climbs in **pending** sets: 2–4 → 1, 6 → 5. 7 (cut short) and past/current sets are left as they are and still read with their old names in history. `STATUS_NAMES` keeps all seven for reading; a new `OFFERED_STATUSES = [1, 5]` drives every picker.
- **Publish checks:** a climb can go live only if it has a **grade**, a **colour**, and a **spot** (after track S, every climb in a stretch has a spot without anyone placing it; before S lands the check still runs). A style is not required (owner, note 11).
- **Who publishes the day:** admins (head and senior setters). Setters mark Complete; the wall screen's per-wall Publish stays for admins as it is.
- **What "publish the day" does (owner, 2026-12-07: "We don't leave climbs that are unfinished. Everything gets pushed. If something accidentally gets forgotten, we should get like a notification saying, hey, this climb isn't published. Then you're able to actually react to that notification."):** one press publishes every wall set that day. There is no "wait" and no choosing. A climb that can't go live (not Complete, or no grade, colour or spot) is the rare forgotten one: it stays in its set, unpublished, and its holder and every head setter get a notice naming it ("Your orange V5 on Geo 20 isn't published: no grade"). The notice opens that climb; once it is fixed and Complete, **Publish this climb** puts it on the map (`addLiveClimb`, which already adds one climb to a set that is up).
- **How a forgotten climb is kept:** `publishSet` today deletes unfinished climbs in its finished-only mode. Track P adds a `keepUnready: true` option: ready climbs go live, the set becomes current, and unready climbs stay in it with no live climb. A set with nothing ready is not published and every one of its climbs is reported.
- **Still showing after the notice:** the Today card and the board say "1 climb not published" (through the fix-list slot) until it is published or deleted.
- **The fix list** (note 9, the pass before lunch): one screen for a date listing only climbs that would fail the check or are not Complete, grouped by wall, each row opening the entry sheet. Reachable from the Today card (slot) and the board's publish sheet.

### Files

- Edit: `packages/shared/src/setter.ts` (only `STATUS_NAMES` comment and new `OFFERED_STATUSES`; one allowed edit), `apps/worker/src/setter/publish.ts` (the `keepUnready` option; track P is the only round 4 track that edits this file), `apps/worker/src/setter/sets.ts` (per-wall publish runs `publishCheck`), `packages/shared/src/setterLive.ts` (notice kind `unpublished` with its push switch "A climb of yours wasn't published"), `apps/web/src/setter/ClimbScreen.tsx`, `WallScreen.tsx`, `wallList.ts` (status pickers use `OFFERED_STATUSES`; ropes: `ClimbScreen` grade labels by wall kind).
- New: `packages/shared/src/setterPublish.ts`, `apps/worker/src/setter/publishDay.ts`, `apps/worker/migrations/0055_setter_statuses.sql`, `apps/worker/test/setter-publish-day.test.ts`, `apps/web/src/setter/apiPublish.ts`, `apps/web/src/setter/publishing/` (`PublishDayButton.tsx`, `PublishDaySheet.tsx`, `FixListLink.tsx`, `FixListScreen.tsx`, tests). Routes: `/setter/$gym/fix/$date` at the end of `routes.tsx`; one route line in worker `routes.ts`; one export line in shared `index.ts`.
- Must not touch: `EntrySheet.tsx`, `board/*` except through the slot, `setterChecks.ts`, `claims.ts`.

### Interfaces

- Produces (shared `setterPublish.ts`):
  - `export const OFFERED_STATUSES: readonly number[]` (in `setter.ts`)
  - `export type PublishProblem = 'not_complete' | 'no_grade' | 'no_colour' | 'no_spot'`
  - `export function publishCheck(c: { status: number; grade: number | null; colorId: string | null; pin: [number, number] | null; colorRetired?: boolean }): PublishProblem[]` (empty = ready; a retired colour still counts as a colour, named in the fix list as "colour retired")
  - `export const PublishDayResultSchema = z.object({ published: z.array(z.object({ wallId: z.string(), climbs: z.number() })), heldBack: z.array(z.object({ climbId: z.string(), wallId: z.string(), problems: z.array(z.string()) })) })`
- Worker: `GET /gyms/:slug/day/:date/ready` (any staff) → `{ walls: { wallId, ready: number, problems: { climbId, problems: PublishProblem[] }[] }[] }`; `POST /gyms/:slug/day/:date/publish` (admin) body `{}` → `PublishDayResult` (`heldBack` lists each climb left unpublished and why). Calls `publishSet(env, setId, at, { keepUnready: true, extra })` once per wall; `POST /climbs/:id/publish` (its holder or an admin; the set must be current and the climb must pass `publishCheck`) → `SetterClimb`. Notices through track B's `noticeInserts`: holders get "Sam published the day: Geo 20, Geo 21. It's live on the map."; each unpublished climb's holder and every admin get the `unpublished` notice, linking to `/setter/$gym/fix/$date`.
- Consumes: track S's `placeInSections` only through the stored pins (S writes them); no import.

### Tasks (the track's own plan breaks these down)

- [x] **P1 Statuses:** test `offered statuses are Not set and Complete`; migration test `pending set statuses 2–4 become 1 and 6 becomes 5; past sets untouched`; pickers switched. Commit.
- [x] **P2 publishCheck:** tests for each problem, `a retired colour is still a colour`, `style is not required`. Commit.
- [x] **P3 Per-wall publish uses the check:** test `per-wall publish refuses a climb without a grade and names it`. Commit.
- [x] **P4 Keep unready climbs:** tests in `setter-publish.test.ts`: `keepUnready publishes the ready climbs and leaves the others in the set with no live climb`, `a set with nothing ready stays planned`, `finished-only mode still deletes, as before`. Commit.
- [x] **P5 Publish day:** tests `publish day publishes every wall set that day in one call`, `publish day ignores climbs that are not Complete and bumps the versions it publishes`, `a forgotten climb's holder and each admin get an unpublished notice naming it and why; the publisher is not told about their own`, `publish check names a climb whose colour is retired`, `setter gets 403 on publish day`, `a second publish of the same day publishes nothing and says so`. Commit.
- [x] **P6 Publish one climb later:** tests `the holder publishes a forgotten climb once it is Complete and graded, and it joins the live set`, `refused while it still fails the check, naming why`, `someone who doesn't hold it gets 403`. Commit.
- [x] **P7 Screens:** Publish day (one confirm naming the walls and the climb count; afterwards what went live and any climb that didn't, with why), the fix list with **Publish this climb** on a fixed row, "N not published" on the Today card. Browser check at 390 px and desktop, light and dark, with one climb missing a grade and one not Complete; follow the notice from the bell to the climb, fix it and publish it. Commit with screenshots.

---

## Track S: sections on the wall, climbs placed for you

Owner's notes 2 and 3. "First thing that we do in a day is the setters pick a section of the wall to set in." "I don't even think that people should be manually placing their dots... You just pick your colors and it essentially auto places." The owner approved the sketch: the wall's line with its parts drawn under it and initials on taken parts.

**Start here.** Read notes 2, 3; `apps/worker/src/setter/publish.ts` (`spread`, `anchorPoint`), `apps/web/src/setter/board/WallBoard.tsx`, `EntrySheet.tsx`, `WallView3D.tsx`, `entry.ts`, `packages/shared/src/setter.ts` (`SetterDay` walls: `polyline`, `stretchSize`, `stretches`).

### Decisions

- **A section is a stretch drawn as a piece of the wall's line.** Owner, 2026-12-07: the areas are "divided fresh each reset", not fixed places. So each reset divides the wall evenly by its number of stretches (from the plan), left to right. No new table; geometry is computed. Track S needs no migration.
- **Claiming from the strip:** tap an open section to claim it (the existing claim route); taken sections show the holder's initials; yours is outlined. The stretch cards stay below the strip for taking pairs.
- **Placement:** a climb's spot is computed from its section and its place in it: the section's piece of line divided evenly by the stretch size, the climb at the middle of its place. Written when a climb is taken or moved, so the board, the 3D view and the publish check all see it. A spot a setter did tap is kept (the tap stays available under More as a correction, not a step).
- **Rope walls are not changed:** a route's spot already comes from its anchor (round 3).
- **Entry sheet:** the "Tap the wall where it starts" line and the required tap go; the 3D view shows the computed dot. Also fix the round 3 leftover: the sheet's heading reads the grade by wall kind (5.x on rope walls).

### Files

- New: `packages/shared/src/setterSections.ts` (+ test), `apps/web/src/setter/sections/SectionStrip.tsx` (+ test).
- Edit: `apps/worker/src/setter/claims.ts` (write the computed pin on take and move; `publish.ts` is track P's and is not edited: a climb never taken into a stretch keeps today's even spread), `apps/web/src/setter/EntrySheet.tsx`, `apps/web/src/setter/entry.ts`.
- Must not touch: `sets.ts`, `setterChecks.ts`, `BoardScreen.tsx`, `board/PoolSheet.tsx`, `board/SlotChip.tsx`, anything under `publishing/` or `swaps/`.

### Interfaces

- Produces (shared `setterSections.ts`):
  - `export type Section = { stretch: number; line: [number, number][]; mid: [number, number] }`
  - `export function sectionsOf(line: [number, number][], stretches: number): Section[]` (equal lengths along the line; a closed outline uses its first half, as `spread` does)
  - `export function placeInSections(line: [number, number][], stretches: number, stretchSize: number, stretch: number, pos: number): [number, number]`
- Consumes: nothing from other round 4 tracks. Track W calls the take/move routes as they are; the pin follows automatically.

### Tasks

- [x] **S1 Geometry:** tests `sections cover the line end to end in order`, `places climbs of a short last stretch inside that stretch`, `no two places in one wall share a spot`, `a closed outline uses its first half`. Commit.
- [x] **S2 Worker writes the spot:** tests `taking a slot gives the climb its section spot`, `moving a climb moves its spot`, `a spot the setter tapped is kept`, `releasing a climb back to the pool clears a computed spot`. Commit.
- [x] **S3 Section strip:** the strip on the board (open, taken with initials, yours outlined; tap open to claim; admin sees Assign as today). Test that it renders one piece per stretch and the initials. Commit.
- [x] **S4 Entry sheet:** no required tap; computed dot shown, and Done sends it unchanged (test in `entry.test.ts`: `done keeps the computed spot`); rope heading in 5.x. Browser check at 390 px and desktop, light and dark, two setters claiming from the strip in two contexts. Commit with screenshots. Two setters checked in two Playwright browser contexts at 390 px on 2026-12-08 (shots 10 to 16). **Open:** the rope 5.x heading and the desktop dark sheet were not opened in a browser.

---

## Track K: checks and picking

Owner's notes 1, 7, 8. "Hey, there's someone next to you that has a V5 as well." "Same grade, same color... if it's maybe 15 boulders apart or something like that or more, it's probably fine." "Front and back is still a problem, just less of a priority." "Show which colours work in a spot before the setter chooses." "Little icons displaying the color of the boulders, just like how plastic has it."

**Start here.** Read notes 1, 6–8; `packages/shared/src/setterChecks.ts` and its tests; `apps/web/src/setter/board/board.ts` (`wouldWarn`), `PoolSheet.tsx`, `SlotChip.tsx`, `Hands.tsx`, `Swatch.tsx`.

### Decisions

- **Duplicate by distance.** Order every slot of one structure by `wallOrder`, then `stretch`, then `pos` (live climbs on walls not being reset count, in their wall's order). Same colour and grade fewer than `DUPLICATE_NEAR = 15` places apart: the `duplicate` warning as today. Same pair on the structure but 15 or more apart, or on its other face: a new quieter kind `duplicate-far`, shown as a note, not counted in the board's warning total. "Front and back" is read as "another wall of the same structure"; nothing finer is known.
- **Same grade next door:** new kind `grade-neighbour`: two neighbouring places (across stretch and wall boundaries, as the colour neighbour rules do) with the same grade. Mild: shown on the chip and in the pool sheet, worded "Next to Jo's V5".
- **What fits here:** in the pool sheet, rows that would raise no warning come first with a small "fits" mark; rows that would warn come after with their one-line reason. Nothing is hidden or blocked.
- **Colour icons, from Plastic itself** (looked at in Chrome with the owner's login, 2026-12-07; reference pictures in `docs/screenshots/setter-r4/reference/`): on the wall map a climb is a **filled circle in the hold colour with the grade inside it** ("v5"), white text, dark text on yellow; in the climb list each card has a **thick colour bar down its left edge**. Build both: board chips, pool rows and Hands show the filled circle with the grade inside in place of the small swatch beside the grade (the colour's name stays under it, so colour is never the only signal); wall-list rows get the left colour bar. A two-colour hold splits the circle.
- **Too many warnings:** keep the existing first-reason-per-row rule; the new mild kinds never outrank a colour clash.

### Files

- Edit: `packages/shared/src/setterChecks.ts` (+ tests), `apps/web/src/setter/board/board.ts`, `board/PoolSheet.tsx`, `board/SlotChip.tsx`, `board/Hands.tsx`, `apps/web/src/setter/Swatch.tsx` (a `GradeDot` beside the existing swatch), `apps/web/src/setter/wallList.ts` and the row markup it feeds (colour bar).
- Must not touch: `WallBoard.tsx`, `BoardScreen.tsx`, `EntrySheet.tsx`, anything in `apps/worker/` (checks are shared code the worker already calls).

### Interfaces

- Produces: `WarningKind` gains `'duplicate-far' | 'grade-neighbour'`; `export const DUPLICATE_NEAR = 15`; `export const MILD_KINDS: readonly WarningKind[] = ['duplicate-far', 'grade-neighbour', 'style-cluster']` (left out of `warningCount`). `checkDay(input)` signature unchanged.
- Consumes: nothing new.

### Tasks

- [x] **K1 Distance duplicate:** tests `same pair 14 places apart warns`, `same pair 15 places apart is a far note`, `counts distance across the walls of one structure`, `live climbs count in their wall's order`, existing duplicate tests still pass (update the ones that assumed "anywhere on the structure"). Commit.
- [x] **K2 Grade neighbour:** tests `same grade next door across a stretch boundary`, `across two walls of one structure`, `not on a rope wall's same anchor` (rope rules stay round 3's). Commit.
- [x] **K3 Pool sheet order and marks; chips and Hands show the new kinds; board total leaves mild kinds out.** Tests in `board.test.ts`. Browser check at 390 px and desktop, light and dark, with a neighbour holding the same grade and a far duplicate. Commit with screenshots.
- [x] **K4 Colour icons:** `GradeDot` (test: text is dark on yellow and light on purple, by contrast, not by name; two colours split), used on chips, pool rows and Hands; colour bar on wall-list rows. Compare side by side with the two reference pictures at 390 px. Commit with screenshots.
- Track K as built (2026-12-07, branch `claude/setter-r4-checks-7ff73f`), where the plan was silent:
  - A pool slot and a live climb have no known place, so each counts as anywhere on its wall; a wall is as long as the climbs it holds. Same pairs joined by a chain of near pairs are one `duplicate`; when the pair also sits 15 or more places away, one `duplicate-far` names them all.
  - `grade-neighbour` is skipped inside one stretch (already a hand repeat), for the same colour (already a duplicate) and on rope walls.
  - `wouldWarn` lists a `duplicate` that names the picked slot once placed when it also names a placed or live climb (a twin still in the pool could go anywhere), and drops a `duplicate-far` for a pair the board already named.
  - `SetterDaySchema`'s warning kinds in `packages/shared/src/setter.ts` gained the two new kinds (one line; the board could not parse them otherwise).
  - Ink on a circle is white where white reaches 3:1 contrast, dark otherwise: dark on Silver Street's yellow, orange and pink.
  - Left for whoever owns `BoardScreen.tsx` and `WallBoard.tsx`: a same-grade note uses the same red "!" and red list text as a warning, because chips only receive `warned: boolean`. A quieter mark needs a second prop there.
  - Screenshots: `docs/screenshots/setter-r4/checks/`. The 390 px ones were taken with Playwright; the built-in browser pane's phone emulation widened the page once the stretch row loaded.

---

## Track W: swaps and changing your own pairs

Owner's notes 5, 7 and 10. "If I grab an orange V5... I want to set an orange V2. And then my purple is going to be V5." "My V5 becomes 6, their V6 becomes V5... It should just be a swap button." The plan is pairs, and a swap "stays free: the plan follows the swap and the checks run again".

**Start here** (after K has landed). Read notes 5, 7, 10; `apps/worker/src/setter/climbs.ts` (version guard, track B's `edited` notice), `claims.ts`, `day.ts` (how the plan's counts come from the climbs), `apps/web/src/setter/EntrySheet.tsx` (slot controls only, through the slot).

### Decisions

- **Two swaps:** swap **grades** or swap **colours** between two climbs in the same pending set or the same day. Places and holders stay put; only the two values move. Swapping "who set it" is left out (it is what a grade swap replaces in Plastic).
- **Who:** the holder of either climb, or an admin. The other holder is told with track B's `edited` notice ("Ben swapped grades with your orange V6 on Geo 20: it's now V5"). No consent step; the owner asked for one button.
- **Your own pairs:** "Change" on your own climb picks a new colour and grade from the gym's colours (not only the pool). The plan's counts follow (they are read from the climbs). The checks re-run on the next board read.
- **Atomic:** one `db.batch`, each update guarded by its climb's version; if either version moved, neither changes (409).

### Files

- New: `apps/worker/src/setter/swaps.ts`, `apps/worker/test/setter-swaps.test.ts`, `packages/shared/src/setterSwaps.ts`, `apps/web/src/setter/apiSwaps.ts`, `apps/web/src/setter/swaps/` (`SwapButton.tsx`, `SwapSheet.tsx`, `ChangePairSheet.tsx`, tests). One route line in worker `routes.ts`; one export line in shared `index.ts`.
- Must not touch: `climbs.ts`, `claims.ts`, `EntrySheet.tsx` (slot only), `board/*`, `setterChecks.ts`.

### Interfaces

- Produces (shared `setterSwaps.ts`):
  - `export const SwapBodySchema = z.object({ a: z.object({ id: z.string(), version: z.number() }), b: z.object({ id: z.string(), version: z.number() }), what: z.enum(['grade', 'colour']) })`
  - `export const ChangePairSchema = z.object({ version: z.number(), colorId: z.string(), grade: z.number().int().nullable() })`
- Worker: `POST /climbs/swap` → 200 `{ a: SetterClimb, b: SetterClimb }` | 409 `{ error: 'stale' }` | 403 `{ error: 'not_yours' }`; `PUT /climbs/:id/pair` (holder or admin, pending set only) → `SetterClimb`.
- Consumes: track B's `noticeInserts`, `afterResponse`, `pushNotices` from `notify.ts`; track K's checks only through the day read.

### Tasks

- [ ] **W1 Swap route:** tests `swaps grades between two setters' climbs`, `swap refuses when either climb moved on`, `a setter who holds neither gets 403`, `the other holder gets an edited notice; the swapper does not`, `refuses climbs from a current set`. Commit.
- [ ] **W2 Change pair route:** tests `holder changes colour and grade of their own climb`, `the day's plan counts follow`, `a retired colour can't be chosen`. Commit.
- [ ] **W3 Screens:** Swap button opens a sheet listing the day's other climbs (yours first, then by wall), choose grade or colour, confirm. Change pair sheet from your own chip. Browser check in two contexts (Ana swaps with Ben; Ben sees the notice and the new grade), 390 px and desktop, light and dark. Commit with screenshots.

---

## Not tracks: what only the owner can decide or do

- **Where climbers see the climbs.** Plastic feeds Kaya, which Momentum's climbers use. VEKT publishes to VEKT's map. Until this is decided (climbers move to VEKT, or the gym runs both), a gym can't switch off Plastic. No track depends on it, but going live does.
- **Round 4 questions:** none open. Answered 2026-12-07: the 4-boulder areas are divided fresh at each reset, not fixed places (track S); everything is published and a forgotten climb raises a notice (track P); Plastic's colour icons were read from Plastic itself (track K).
- **When a question is about how Plastic works, look in Plastic** (owner, 2026-12-07): open `set.plastick.rocks` in Chrome, where the owner is signed in, and read the screen. Read only: never save, publish, strip or edit there.
- **Going live, each needs a yes:** merge and deploy; remote migrations 0043–0047 and this round's; push keys (VAPID, APNs) as Worker secrets; trying the setter tool on an iPhone; R2 for photos when you're ready to pay for it.
- **Ropes on the climber side:** Katy's climbers don't see rope climbs (the sync skips rope walls and there is no ropes map). That is climber-app work, outside the setter rounds.
