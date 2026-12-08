# Setter round 4 Implementation Plan: the crew's picking flow

> **For agentic workers:** this is a round plan. Each track below is handed to its own session, which writes its own task plan first (`docs/superpowers/plans/2026-12-0X-setter-r4-<track>.md`, using superpowers:writing-plans) and then builds it with superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** make the setting day work the way the Momentum crew actually works: pick a part of the wall, take colour and grade pairs that can change all morning, climbs placed for you, mark them Complete, and one person publishes the whole day after a check.

**Architecture:** four tracks on top of rounds 1 to 3, split by file so no two sessions write the same file. Step 0 adds three empty slots to shared screens first, the way round 3 did. Statuses keep their stored numbers; only what the app offers and how publishing works change. Where each climb sits on the wall is worked out from the wall's line and the stretch it is in, so nobody places dots by hand.

**Tech stack:** Cloudflare Workers + Hono + D1 (`apps/worker`), Vite + React 19 + TanStack Router/Query + Tailwind (`apps/web`), zod schemas (`packages/shared`), Vitest.

**Spec:** the owner's notes in `docs/superpowers/specs/2026-12-07-setter-round4-notes.md` (sections 1 to 12 and the open questions). Background: `docs/superpowers/specs/2026-12-07-setter-audit.md`, `2026-12-06-plastic-audit.md`, `2026-12-06-setter-apps-research.md`, and the round 3 plan `2026-12-07-setter-round3.md` (its "What every track must follow" still applies, with the changes below).

## Global Constraints

- Base: `origin/main` **after** the round 3 R + B pull request (`claude/setter-r3-live-effb89`) is merged. Nothing in this round starts before that.
- Migrations: main ends at 0047; round 3's spares 0048–0054 stay reserved. Round 4 uses **0055 (track P)** and **0056 (track S, only if needed)**. Local only; no remote migration without the owner's yes.
- Owner's words on look: "It still should look like a modern sleek app... I also don't want a ton of random text." Warnings and marks are short; icons and colour carry most of it.
- Owner's goal, the test for every screen: "Every user should know what's going where. They should know who's next to them... the colors that they're eligible to pick... grades." Information, not guardrails: nothing in this round blocks a pick; only Publish refuses.
- Boulder rules are unchanged on rope walls unless a track says so; rope walls keep round 3's anchor board and checks.
- Nothing paid: R2 stays off; push uses the keys already in the repo.
- Hard rules from CLAUDE.md: Plastic read-only; no deploy, push, merge or remote migration without the owner's yes; commit locally; no secrets; never edit climber screens.
- Done means checked: every screen clicked through at 390 px and desktop, light and dark, console clean, two browser contexts where two setters matter, screenshots in `docs/screenshots/setter-r4/<track>/`.
- Words: the crew says "zone" for a 4-boulder area, but Plastic's "Zone 21" is a whole wall. The app keeps "stretch" in code; on screen a stretch is shown by its place ("Geo 20, left", "Geo 20, 2nd from left") and the holder's initials, not by a number.

## Review Focus

1. **Two setters change pairs at once.** Ana swaps grades with Ben while Ben is changing his own colour. One of the two saves must get 409 and the other must land whole; neither climb may end up with half a swap. Owner: Track W, test `swap refuses when either climb moved on`.
2. **Publishing the day while someone is mid-edit.** The head setter presses Publish day while Jo's climb is open with an unsaved change. If Jo's wall was ready and went live, Jo's later save must get 409 (the climb's version moved); if Jo's climb wasn't Complete, Jo's whole wall stays planned and nothing of it goes live. Owner: Track P, test `publish day ignores climbs that are not Complete and bumps the versions it publishes`.
3. **A wall planned with fewer climbs than its stretches.** A plan shrinks from 12 to 7 climbs after stretches were claimed. Sections and auto-placement must still give every held climb a spot inside its holder's section, and never put two climbs on one spot. Owner: Track S, test `places climbs of a short last stretch inside that stretch`.
4. **A colour retired after it was taken.** A pair whose colour was retired since breakfast must still show its colour, still be checked, and Publish must name it rather than fail silently. Owner: Track P, test `publish check names a climb whose colour is retired`.
5. **Distance on a structure with several walls.** Same colour and grade on Geo 20's right end and Geo 21's left end are close on the floor even though they are on different walls. The distance count runs along the structure (walls in `wallOrder`, then stretch, then place), not inside one wall. Owner: Track K, test `counts distance across the walls of one structure`.

---

## Step 0: slots (one small commit, before any track)

Made by the coordinating session on `claude/setter-r4-seams` from main, merged first. No behaviour change. Each slot renders a stub that returns null; `apps/web/src/setter/seams.test.tsx` asserts each renders nothing and the owning track updates that line.

| Slot (component, file) | Placed in | Props | Owner |
|---|---|---|---|
| `publishing/PublishDayButton` | `BoardScreen.tsx`, header, right of the date | `{ slug: string; date: string; day: SetterDay }` | P |
| `publishing/FixListLink` | `GymScreen.tsx`, the Today card | `{ slug: string; date: string }` | P |
| `sections/SectionStrip` | `board/WallBoard.tsx`, under each boulder wall's heading, above the stretch cards | `{ slug: string; wall: SetterDay['walls'][number]; me: string; admin: boolean; onClaim: (stretch: number) => void }` | S |
| `swaps/SwapButton` | `EntrySheet.tsx`, the slot-controls row after Release | `{ slug: string; climb: SetterClimb; date: string; onDone: () => void }` | W |

- [ ] Add the four stubs and their slots; update `seams.test.tsx`.
- [ ] Run `npm test --workspaces --if-present` and the three typechecks: all green, counts unchanged except the seams test.
- [ ] Commit: `chore(setter): round 4 slots (publish day, fix list, sections, swap)`.

## Four tracks

| Track | What | Branch | Migration | Starts |
|---|---|---|---|---|
| **P** | Statuses and publishing the day | `claude/setter-r4-publish` | 0055 | after Step 0 |
| **S** | Sections on the wall, climbs placed for you | `claude/setter-r4-sections` | 0056 if needed | after Step 0 |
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
- **What "publish the day" does:** every wall with a pending set on that date whose climbs all pass the check is published, in one go. **Open owner question:** what happens when a climb or two isn't ready. Build the default that loses nothing: the button first shows what isn't ready, by wall ("Geo 21: 3 not complete, 1 without a grade"), with two choices, **Publish the ready walls** (a wall with anything not ready keeps its whole pending set and can be published later, tomorrow included) and **Wait**. Publishing part of one wall and keeping the rest is not built: `publishSet`'s finished-only mode deletes unfinished climbs, and a wall can hold only one pending set. If the owner wants per-climb hold-back, that is a later change to `publish.ts` and the one-pending rule.
- **The fix list** (note 9, the pass before lunch): one screen for a date listing only climbs that would fail the check or are not Complete, grouped by wall, each row opening the entry sheet. Reachable from the Today card (slot) and the board's publish sheet.

### Files

- Edit: `packages/shared/src/setter.ts` (only `STATUS_NAMES` comment and new `OFFERED_STATUSES`; one allowed edit), `apps/worker/src/setter/sets.ts` (per-wall publish runs `publishCheck`), `apps/web/src/setter/ClimbScreen.tsx`, `WallScreen.tsx`, `wallList.ts` (status pickers use `OFFERED_STATUSES`; ropes: `ClimbScreen` grade labels by wall kind).
- New: `packages/shared/src/setterPublish.ts`, `apps/worker/src/setter/publishDay.ts`, `apps/worker/migrations/0055_setter_statuses.sql`, `apps/worker/test/setter-publish-day.test.ts`, `apps/web/src/setter/apiPublish.ts`, `apps/web/src/setter/publishing/` (`PublishDayButton.tsx`, `PublishDaySheet.tsx`, `FixListLink.tsx`, `FixListScreen.tsx`, tests). Routes: `/setter/$gym/fix/$date` at the end of `routes.tsx`; one route line in worker `routes.ts`; one export line in shared `index.ts`.
- Must not touch: `publish.ts`, `EntrySheet.tsx`, `board/*` except through the slot, `setterChecks.ts`, `claims.ts`.

### Interfaces

- Produces (shared `setterPublish.ts`):
  - `export const OFFERED_STATUSES: readonly number[]` (in `setter.ts`)
  - `export type PublishProblem = 'not_complete' | 'no_grade' | 'no_colour' | 'no_spot'`
  - `export function publishCheck(c: { status: number; grade: number | null; colorId: string | null; pin: [number, number] | null; colorRetired?: boolean }): PublishProblem[]` (empty = ready; a retired colour still counts as a colour, named in the fix list as "colour retired")
  - `export const PublishDayResultSchema = z.object({ published: z.array(z.object({ wallId: z.string(), climbs: z.number() })), heldBack: z.array(z.object({ climbId: z.string(), wallId: z.string(), problems: z.array(z.string()) })) })`
- Worker: `GET /gyms/:slug/day/:date/ready` (any staff) → `{ walls: { wallId, ready: number, problems: { climbId, problems: PublishProblem[] }[] }[] }`; `POST /gyms/:slug/day/:date/publish` (admin) body `{}` → `PublishDayResult` (`heldBack` lists every climb of every wall left planned). Calls `publishSet(env, setId, at, { extra })` once per ready wall; notices through track B's `holderDrafts` ("Sam published the day: Geo 20, Geo 21. It's live on the map.").
- Consumes: track S's `placeInSections` only through the stored pins (S writes them); no import.

### Tasks (the track's own plan breaks these down)

- [ ] **P1 Statuses:** test `offered statuses are Not set and Complete`; migration test `pending set statuses 2–4 become 1 and 6 becomes 5; past sets untouched`; pickers switched. Commit.
- [ ] **P2 publishCheck:** tests for each problem, `a retired colour is still a colour`, `style is not required`. Commit.
- [ ] **P3 Per-wall publish uses the check:** test `per-wall publish refuses a climb without a grade and names it`. Commit.
- [ ] **P4 Day ready read and publish:** tests `publish day ignores climbs that are not Complete and bumps the versions it publishes` (a wall with one not-Complete climb stays planned, whole), `publish day publishes every fully ready wall in one call`, `setter gets 403 on publish day`, `publish check names a climb whose colour is retired`, `a second publish of the same day publishes nothing and says so`. Commit.
- [ ] **P5 Screens:** Publish day sheet (counts, the not-ready list, the two choices), the fix list. Browser check at 390 px and desktop, light and dark, with one climb missing a grade and one not Complete. Commit with screenshots.

---

## Track S: sections on the wall, climbs placed for you

Owner's notes 2 and 3. "First thing that we do in a day is the setters pick a section of the wall to set in." "I don't even think that people should be manually placing their dots... You just pick your colors and it essentially auto places." The owner approved the sketch: the wall's line with its parts drawn under it and initials on taken parts.

**Start here.** Read notes 2, 3; `apps/worker/src/setter/publish.ts` (`spread`, `anchorPoint`), `apps/web/src/setter/board/WallBoard.tsx`, `EntrySheet.tsx`, `WallView3D.tsx`, `entry.ts`, `packages/shared/src/setter.ts` (`SetterDay` walls: `polyline`, `stretchSize`, `stretches`).

### Decisions

- **A section is a stretch drawn as a piece of the wall's line.** The working assumption from the notes: each reset divides the wall evenly by its number of stretches (from the plan), left to right. No new table; geometry is computed. If the owner says the areas are fixed places, a later change stores them per wall (migration 0056 is held for that and is not used otherwise).
- **Claiming from the strip:** tap an open section to claim it (the existing claim route); taken sections show the holder's initials; yours is outlined. The stretch cards stay below the strip for taking pairs.
- **Placement:** a climb's spot is computed from its section and its place in it: the section's piece of line divided evenly by the stretch size, the climb at the middle of its place. Written when a climb is taken or moved (so the board, the 3D view and the publish check all see it) and recomputed on publish for any climb still without one. A spot a setter did tap is kept (the tap stays available under More as a correction, not a step).
- **Rope walls are not changed:** a route's spot already comes from its anchor (round 3).
- **Entry sheet:** the "Tap the wall where it starts" line and the required tap go; the 3D view shows the computed dot. Also fix the round 3 leftover: the sheet's heading reads the grade by wall kind (5.x on rope walls).

### Files

- New: `packages/shared/src/setterSections.ts` (+ test), `apps/web/src/setter/sections/SectionStrip.tsx` (+ test).
- Edit: `apps/worker/src/setter/claims.ts` (write the computed pin on take and move), `apps/worker/src/setter/publish.ts` (use `placeInSections` before falling back to `spread`), `apps/web/src/setter/EntrySheet.tsx`, `apps/web/src/setter/entry.ts`.
- Must not touch: `sets.ts`, `setterChecks.ts`, `BoardScreen.tsx`, `board/PoolSheet.tsx`, `board/SlotChip.tsx`, anything under `publishing/` or `swaps/`.

### Interfaces

- Produces (shared `setterSections.ts`):
  - `export type Section = { stretch: number; line: [number, number][]; mid: [number, number] }`
  - `export function sectionsOf(line: [number, number][], stretches: number): Section[]` (equal lengths along the line; a closed outline uses its first half, as `spread` does)
  - `export function placeInSections(line: [number, number][], stretches: number, stretchSize: number, stretch: number, pos: number): [number, number]`
- Consumes: nothing from other round 4 tracks. Track W calls the take/move routes as they are; the pin follows automatically.

### Tasks

- [ ] **S1 Geometry:** tests `sections cover the line end to end in order`, `places climbs of a short last stretch inside that stretch`, `no two places in one wall share a spot`, `a closed outline uses its first half`. Commit.
- [ ] **S2 Worker writes the spot:** tests `taking a slot gives the climb its section spot`, `moving a climb moves its spot`, `a spot the setter tapped is kept`, `publish places a climb with no spot inside its section`. Commit.
- [ ] **S3 Section strip:** the strip on the board (open, taken with initials, yours outlined; tap open to claim; admin sees Assign as today). Test that it renders one piece per stretch and the initials. Commit.
- [ ] **S4 Entry sheet:** no required tap; computed dot shown, and Done sends it unchanged (test in `entry.test.ts`: `done keeps the computed spot`); rope heading in 5.x. Browser check at 390 px and desktop, light and dark, two setters claiming from the strip in two contexts. Commit with screenshots.

---

## Track K: checks and picking

Owner's notes 1, 7, 8. "Hey, there's someone next to you that has a V5 as well." "Same grade, same color... if it's maybe 15 boulders apart or something like that or more, it's probably fine." "Front and back is still a problem, just less of a priority." "Show which colours work in a spot before the setter chooses." "Little icons displaying the color of the boulders, just like how plastic has it."

**Start here.** Read notes 1, 6–8; `packages/shared/src/setterChecks.ts` and its tests; `apps/web/src/setter/board/board.ts` (`wouldWarn`), `PoolSheet.tsx`, `SlotChip.tsx`, `Hands.tsx`, `Swatch.tsx`.

### Decisions

- **Duplicate by distance.** Order every slot of one structure by `wallOrder`, then `stretch`, then `pos` (live climbs on walls not being reset count, in their wall's order). Same colour and grade fewer than `DUPLICATE_NEAR = 15` places apart: the `duplicate` warning as today. Same pair on the structure but 15 or more apart, or on its other face: a new quieter kind `duplicate-far`, shown as a note, not counted in the board's warning total. "Front and back" is read as "another wall of the same structure"; nothing finer is known.
- **Same grade next door:** new kind `grade-neighbour`: two neighbouring places (across stretch and wall boundaries, as the colour neighbour rules do) with the same grade. Mild: shown on the chip and in the pool sheet, worded "Next to Jo's V5".
- **What fits here:** in the pool sheet, rows that would raise no warning come first with a small "fits" mark; rows that would warn come after with their one-line reason. Nothing is hidden or blocked.
- **Colour icons:** owner wants Plastic's colour icons. **Reference first** (memory `vekt-reference-first`): ask the owner for a Plastic screenshot of the icon before drawing it; until then `Swatch` is unchanged. Do not invent a hold shape.
- **Too many warnings:** keep the existing first-reason-per-row rule; the new mild kinds never outrank a colour clash.

### Files

- Edit: `packages/shared/src/setterChecks.ts` (+ tests), `apps/web/src/setter/board/board.ts`, `board/PoolSheet.tsx`, `board/SlotChip.tsx`, `board/Hands.tsx`, `apps/web/src/setter/Swatch.tsx` (only once the reference arrives).
- Must not touch: `WallBoard.tsx`, `BoardScreen.tsx`, `EntrySheet.tsx`, anything in `apps/worker/` (checks are shared code the worker already calls).

### Interfaces

- Produces: `WarningKind` gains `'duplicate-far' | 'grade-neighbour'`; `export const DUPLICATE_NEAR = 15`; `export const MILD_KINDS: readonly WarningKind[] = ['duplicate-far', 'grade-neighbour', 'style-cluster']` (left out of `warningCount`). `checkDay(input)` signature unchanged.
- Consumes: nothing new.

### Tasks

- [ ] **K1 Distance duplicate:** tests `same pair 14 places apart warns`, `same pair 15 places apart is a far note`, `counts distance across the walls of one structure`, `live climbs count in their wall's order`, existing duplicate tests still pass (update the ones that assumed "anywhere on the structure"). Commit.
- [ ] **K2 Grade neighbour:** tests `same grade next door across a stretch boundary`, `across two walls of one structure`, `not on a rope wall's same anchor` (rope rules stay round 3's). Commit.
- [ ] **K3 Pool sheet order and marks; chips and Hands show the new kinds; board total leaves mild kinds out.** Tests in `board.test.ts`. Browser check at 390 px and desktop, light and dark, with a neighbour holding the same grade and a far duplicate. Commit with screenshots.
- [ ] **K4 Colour icons:** only after the owner's reference picture. Commit separately.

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
- **Round 4 questions:** what happens to unfinished climbs when the day is published (track P builds "publish the ready walls, the rest stay planned" plus "wait"); whether the 4-boulder areas are fixed places (track S assumes not); a Plastic screenshot of its colour icons (track K waits for it).
- **Going live, each needs a yes:** merge and deploy; remote migrations 0043–0047 and this round's; push keys (VAPID, APNs) as Worker secrets; trying the setter tool on an iPhone; R2 for photos when you're ready to pay for it.
- **Ropes on the climber side:** Katy's climbers don't see rope climbs (the sync skips rope walls and there is no ropes map). That is climber-app work, outside the setter rounds.
