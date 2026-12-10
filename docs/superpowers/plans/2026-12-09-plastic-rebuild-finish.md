# Plastic rebuild, the rest: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the setter side's Plastic rebuild: gym tags with tag-first bulk tagging (PR 4), the Solo/Collab picker and the post-status prompts (PR 6), a read-only Comments & ratings row (PR 8), then settle RIC, section 10 and the "Later" row.

**Architecture:** Each PR is its own branch and pull request, cut from `origin/main` (PR 6 and PR 8 stack on the one before until it merges, then rebase). Tags become per-gym rows (migration 0056) that climbs reference by key; the worker checks keys against the gym's list instead of a fixed shared list. The web reads the gym's tags once (`useGymTags`) and every tag picker, label and chart goes through it.

**Tech Stack:** Vite + React 19 + TanStack Router/Query + Tailwind (`apps/web`), Hono on Cloudflare Workers + D1 (`apps/worker`), zod schemas in `packages/shared`, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md` (§5.1, §5.2, §5.8, §7, §8, §10). Hand-overs: side-session-notes `setter-gym-tags-handover.md`, `setter-zone-polish.md`. Owner's tag call: memory `vekt-climb-tags-fast.md`.

## Global Constraints

- Plastic is read only. Look at it in the owner's Chrome, on the default gym only (opening another gym saves it as default, a write).
- No push, merge, deploy or remote migration without the owner's yes. Each PR ends with the owner asked "Push and open the PR?" and later "Merge #N?".
- Touch only `apps/web/src/setter/`, `apps/worker/src/setter/`, setter migrations, setter worker tests and shared setter types. Climber screens and `gym-room.ts` are another session's.
- Never commit `docs/screenshots/setter-r4/reference/plastic-setters.jpg`. After test runs, `git checkout -- docs/screenshots apps/web/e2e/fixtures/sst-gym.json` unless the change was meant.
- Tests: `npx vitest run --root apps/web --maxWorkers=2` and `npx vitest run --root apps/worker --maxWorkers=2`. Subagents start no dev servers; the controller does browser checks, one server at a time, stopped right after.
- Copy is plain and specific (memory `vekt-no-ai-one-liners`); no "due" wording.
- Every PR updates `docs/STATUS.md`.

## Review Focus

1. **A climb holding a key that isn't in the gym's list** (a Plastic number like `252`, an old helix id, a removed gym tag). Expect: it shows ("Plastic tag 252" or the tag's old name), a setter can take it off, and saving the climb's other fields still works. Test in Task 2 and Task 3.
2. **Tag mode while the list polls** (every 4–10 s). Expect: a tap shows at once and isn't undone by the next poll; the change is saved per tap. Test in Task 4.
3. **Tag mode with a filter or Hide Completed on.** Expect: only the cards shown can be tapped; hidden climbs keep their tags. Test in Task 4.
4. **A gym tag reaching climbers.** Expect: the climber map only ever gets the 18 skill ids, never `tag-<uuid>`. Test in Task 2.
5. **The status prompt after an offline (queued) status change.** Expect: it still opens Location or Tags, since those edits queue the same way. Test in Task 7.

---

## PR 4: Gym tags, with tagging many climbs at once as the main path

Branch: this worktree's `claude/setter-plastic-finish-2f16f1`. Carries migration 0056 (sorts before 0057 already on main; D1 applies any unapplied file, so check `wrangler d1 migrations list --local` shows it applied).

### Task 1: Bring in the tags table, routes and Tags screen

**Files:** cherry-pick 420f4e7e and b3dff1e9 from `claude/setter-gym-tags-61fe4e`. Expect conflicts in `apps/web/src/setter/tags.ts`, `tags.test.ts` (renamed `.tsx`), `routes.tsx`, `ManageScreen.tsx`.

**Produces:** `setter_tags` table; `GET/POST /gyms/:slug/tags`, `PUT/DELETE /gyms/:slug/tags/:id`; shared `TAG_TYPES`, `TAG_TYPE_NAMES`, `TAG_ICONS`, `BUILTIN_TAGS`, `isBuiltinKey(key)`, `SetterTagSchema`, `GymTagBodySchema`; worker `listTags(db, gymId): Promise<SetterTag[]>`; web `useGymTags(slug)` (in `TagsScreen.tsx`), `tagName(tags, key)`, `groupTags(tags, { keep })`, `TagBadge`.

- [ ] **Step 1:** `git cherry-pick 420f4e7e b3dff1e9`; resolve conflicts keeping both sides' additions. Drop the cherry-picked `docs/screenshots/setter-r4/tags/*.jpg` only if they conflict; otherwise keep.
- [ ] **Step 2:** Move `useGymTags` out of `TagsScreen.tsx` into `apps/web/src/setter/tags.ts`'s neighbour `apps/web/src/setter/apiTags.ts` (`tags.ts` stays free of API code, as its header says). Re-export nothing; update the import in `TagsScreen.tsx`.
- [ ] **Step 3:** Run both vitest suites. Expected: PASS (setter-tags, setterTags tests included).
- [ ] **Step 4:** Commit: `feat(setter): gym tags table, routes and Tags screen (cherry-picked from setter-gym-tags)`.

### Task 2: The worker accepts the gym's tags, and climbers only see the 18 skills

**Files:**
- Modify: `packages/shared/src/setter.ts:24-26` (`Tag`), and its users at lines ~107, ~129-130, ~200
- Create: `apps/worker/src/setter/tagCheck.ts`
- Modify: `apps/worker/src/setter/climbs.ts` (PUT `/climbs/:id`, POST `/climbs/tag` ~line 98), `strip.ts` (strip by tags), `mirror.ts`
- Test: `apps/worker/test/setter-gym-tags-use.test.ts`

**Decisions:**
- Shared `Tag` becomes `TagKey = z.string().min(1).max(60)` for `ClimbEditSchema.tags` (max 30), `BulkTagSchema.add/remove` (max 30) and the strip-by-tags schema. `SETTER_TAGS` and the old refined `Tag` stay for `TakeSchema` and `ClimbStyleSchema`: the board's single style stays one of the 18 skills (it feeds climber DNA).
- `checkTags(db, gymId, next: string[], had: string[]): Promise<string | null>` in `tagCheck.ts` returns the first key in `next` that is neither a live (unretired) gym tag nor already in `had`, else null. Routes answer 400 `{ error: 'unknown_tag', tag }`.
- Bulk tag: `next = [...kept, ...b.add.filter((t) => !kept.includes(t))]` in the order given; one `listTags` read per request; an `add` key that isn't live at the gym is 400 `unknown_tag` before anything is written.
- `mirror.ts`: write `JSON.stringify(tags.filter(isBuiltinKey))` to climber `style_tags_json`.

- [ ] **Step 1: Write the failing tests** (seed a gym with a gym tag `League Boulder` via `POST /gyms/:slug/tags`, key read back from the list):
  - `bulk tag adds a gym tag` → climb's `tags` contains the `tag-…` key.
  - `bulk tag refuses a key the gym doesn't have` → 400, `error: 'unknown_tag'`, nothing changed.
  - `bulk tag adds and removes in one call` → `{add:[gymKey], remove:['holds-crimp']}` leaves `[gymKey]` on a climb that had `['holds-crimp']`.
  - `a climb keeps a key it already has` → climb seeded with `tags_json '["252","terrain-cave"]'`; `PUT /climbs/:id` with those tags plus a new grade → 200; `PUT` with `["252"]` (one taken off) → 200.
  - `PUT refuses a new unknown key` → tags `['nope']` → 400 `unknown_tag`.
  - `a retired gym tag can't be added, but stays where it is` → after `DELETE /gyms/:slug/tags/:id`, adding it to another climb is 400; the climb that had it still saves with it.
  - `climbers only get the skills` → publish/mirror a climb with `[gymKey, 'holds-crimp']`; climber `climbs.style_tags_json` is `["holds-crimp"]`.
  - `the board's style stays a skill` → `POST` to the ClimbStyleSchema route with a gym key → 400 (unchanged behaviour).
- [ ] **Step 2:** Run `npx vitest run --root apps/worker --maxWorkers=2 setter-gym-tags-use`. Expected: FAIL.
- [ ] **Step 3:** Implement the decisions above. Fix existing tests that asserted the old 400 for non-skill keys only where the new rule changes the answer.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(setter): climbs take the gym's own tags; climbers still get only the skills`.

### Task 3: Every tag picker and label reads the gym's tags

**Files:**
- Modify: `apps/web/src/setter/StyleChips.tsx` → grouped by `groupTags`, chips show `TagBadge` icon + name
- Modify: `climb/ClimbRows.tsx` (Tags row summary and picker), `TagSheet.tsx`, `EntrySheet.tsx`, `entry.ts` (`tagNotice`), `board/PoolSheet.tsx`, `board/SlotChip.tsx`, `board/WallBoard.tsx`, `ReportsScreen.tsx`, `data/FeedbackTab.tsx`, `data/tagLayout.ts`, `zone/ZoneParts.tsx` (filter's Tag group), `zone/tabData.ts` + `zone/TagsTab.tsx` (Tags tab grouped by gym groups), `zone/zoneList.ts` (`climbTags`)
- Test: `apps/web/src/setter/tags.test.tsx`, `climb/climb.test.tsx`

**Interfaces:**
- `StyleChips` props become `{ tags: SetterTag[]; value: string[]; onChange; single?; disabled?; warnings?; skillsOnly?: boolean }`. `skillsOnly` limits to built-ins (the board's pool sheet). Keys in `value` that aren't in the shown groups render first in an "On this climb" group as pressed chips named by `tagName` (unknown and not numeric-free → `Plastic tag 252` for an all-digit key, else `tagLabel(key)`); tapping one takes it off.
- `tagName(tags, key)` gains the "Plastic tag N" case for all-digit keys.
- Every caller gets `tags` from `useGymTags(slug).data ?? []`. Before it loads, `StyleChips` shows the built-ins (`BUILTIN_TAGS` mapped to `SetterTag` with `id = key`, `retired: false`) so the dialog never renders empty.

- [ ] **Step 1: Write the failing tests:**
  - `StyleChips groups a gym tag under Custom` → render with tags incl. `{key:'tag-1', name:'League Boulder', type:'custom'}`; a fieldset with legend "Custom" holds a button named "League Boulder".
  - `a stored key not in the list shows and can come off` → value `['252']`; button "Plastic tag 252" is pressed; click → `onChange([])`.
  - `skillsOnly hides gym tags` → no "League Boulder" button.
  - `ClimbRows Tags summary uses names` → tags `['tag-1','holds-crimp']` → summary text "League Boulder, Crimp".
- [ ] **Step 2:** Run `npx vitest run --root apps/web --maxWorkers=2 tags climb`. Expected: FAIL.
- [ ] **Step 3:** Implement; replace every remaining `tagLabel(` call in the files above with `tagName(tags, …)`. `grep -rn "tagLabel(\|DNA_SKILLS" apps/web/src/setter` afterwards should list only `tags.ts` and the skills-only pool code.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(setter): tag pickers, labels and charts use the gym's tags`.

### Task 4: Tag mode on the zone page: pick a tag, tap the climbs that have it

The owner's main path (memory `vekt-climb-tags-fast`). The select-then-Tag sheet stays as the second way.

**Files:**
- Create: `apps/web/src/setter/zone/TagMode.tsx` (the bar), `apps/web/src/setter/zone/tagMode.ts` (state helpers)
- Modify: `apps/web/src/setter/WallScreen.tsx` (a tag icon in the header next to select; card taps while in tag mode)
- Test: `apps/web/src/setter/zone/tagMode.test.tsx`

**Interfaces:**
- `tagMode.ts`: `type Pending = Map<string, boolean>` (climb id → has the tag after the tap); `hasTag(climb: { id: string; tags: string[] }, tag: string, pending: Pending): boolean`; `settle(pending: Pending, climbs: { id: string; tags: string[] }[], tag: string): Pending` drops entries the server now agrees with.
- `TagModeBar({ tags, picked, onPick, count, onDone })`: a sticky bar under the header: a horizontal scroll of the gym's live tags as chips (grouped order from `groupTags`), "N climbs have it", Done.
- WallScreen: `tagMode: { tag: string | null; pending: Pending } | null`. While on, cards render with `selectable` and `selected = hasTag(c, tag, pending)`; a tap flips `pending` at once and calls `tagClimbs({ ids: [c.id], add | remove: [tag] })`. A failed call reverts that climb's entry and shows the existing error line. Each refresh runs `settle`. Only `rows` (the filtered, Hide-Completed list) is tappable. Picking another tag clears `pending`. Select mode and tag mode are exclusive. Shown only when `editable`.

- [ ] **Step 1: Write the failing tests:**
  - `hasTag prefers the tap over stale data` → climb tags `[]`, pending `{c1: true}` → true.
  - `settle keeps a tap the poll hasn't caught up with` → pending `{c1:true}`, climbs `c1.tags=[]` → still has c1; with `c1.tags=[tag]` → empty.
  - `TagModeBar lists live tags only and counts` → a retired tag isn't a chip; "3 climbs have it".
  - `tapping a card calls tagClimbs once with add, a second tap with remove` (WallScreen-level test with a mocked `tagClimbs`, following `zone/zone.test.tsx`'s setup).
  - `a hidden climb is never tagged` → with Hide Completed on, a completed climb has no card and `tagClimbs` is never called for it.
- [ ] **Step 2:** Run `npx vitest run --root apps/web --maxWorkers=2 tagMode`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(setter): tag mode: pick a tag, then tap the climbs that have it`.

### Task 5: Docs, browser check, hand to the owner

- [ ] Update `docs/STATUS.md`: "Live now" gains #69–#79 (deployed 2026-12-09 at 0863f502, migration 0057 state as found in the merged PRs); the in-progress rows for reset parity, climber view, map filter and zone polish 1–2 leave; PR 4 row added with "carries migration 0056".
- [ ] Spec §5.8 Tags row and §7 item 4 → Match; §5.1 adds tag mode.
- [ ] Rebase on `origin/main`, run both suites, restore `docs/screenshots` and the fixture.
- [ ] Browser (controller): Settings → Tags add "League Boulder"; zone page tag mode tags three climbs; climb dialog shows it under Custom; take a Plastic-number tag off. At 390 px and desktop. Stop the servers.
- [ ] SendUserFile one screenshot per step; ask "Push and open the PR?"; end the turn.

---

## PR 6: Zone polish parts 3–4 (Solo/Collab, prompts after a status change)

Branch: `claude/setter-zone-polish-34`, from PR 4's branch; rebase on `origin/main` once #PR4 merges.

### Task 6: Solo / Collab setter picker

**Files:** Modify `climb/ClimbRows.tsx` (Setter row), `ClimbCard.tsx` (avatar becomes a button), `WallScreen.tsx`; test `climb/climb.test.tsx`.

**Decisions:** The Setter row opens with a Solo | Collab switch. It starts on Collab when the climb has 2+ setters, else Solo. Solo: a tap sets `setterIds` to `[id]` (tapping the one already picked clears it). Collab: taps add and remove, as today. The rows only report changes; the climb page's own Save still saves (VEKT's version check stays; Plastic's save-on-tap is §6 item 1). The card's avatar opens the climb page with the Setter row open (`row=setter`, Task 7's search param); `ClimbCard` gains `onSetter?: () => void`.

- [ ] **Step 1: Failing tests:** `Solo replaces the setter` (setterIds `['a']`, Solo, tap b → `set('setterIds',['b'])`); `Collab adds` (→ `['a','b']`); `starts on Collab with two setters` (Collab pressed); `card avatar calls onSetter`.
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** Implement. **Step 4:** Both suites PASS. **Step 5:** Commit `feat(setter): Solo and Collab setter picker`.

### Task 7: Open Location or Tags after a status change

**Files:** Modify `routes.tsx` (climb route `validateSearch` → `{ row?: 'setter' | 'location' | 'tags' }`), `ClimbScreen.tsx` (pass `initiallyOpen={search.row ?? null}`), `WallScreen.tsx` (StatusSheet `onPick`), create `zone/afterStatus.ts`; test `zone/afterStatus.test.ts`.

**Interface:** `afterStatus(c: { status: number; pin: unknown; tags: string[] }, next: number): 'location' | 'tags' | null`: `next > 1 && !c.pin` → `'location'`; else `next >= 5 && c.tags.length === 0` → `'tags'`; else null (Plastic, SingleWallContainer.jsx:703-707).

**Decision:** When `onPick` resolves with no refusal line (saved or queued offline), and `afterStatus` gives a row, navigate to `/setter/$gym/climb/$climb` with `search: { row }`. A refusal opens nothing.

- [ ] **Step 1: Failing tests:** the three `afterStatus` cases plus "placed and tagged → null"; route parse ignores `row=bogus`.
- [ ] **Step 2–4:** FAIL, implement, both suites PASS. **Step 5:** Commit `feat(setter): open Location or Tags after a status change, as Plastic does`.

### Task 8: Docs, check, hand over

- [ ] Spec §5.1 "After a status change" and §5.2 Solo/Collab → Match. STATUS row. Rebase, both suites, browser at 390 px and desktop (status change on an unplaced climb lands on Location; Solo/Collab). Screenshots, ask, end turn.

---

## PR 8: Comments & ratings row (read only) and the research write-ups

Branch: `claude/setter-climb-feedback`, from PR 6's branch; rebase once it merges.

### Task 9: The row

**Files:** Modify `climb/ClimbRows.tsx` (new `feedback?: ReactNode` prop rendered as a "Comments & ratings" row after Name, before the R/I/C scales), `ClimbScreen.tsx`; create `climb/FeedbackRow.tsx`; test `climb/climb.test.tsx`.

**Decisions:** No new route: `ClimbScreen` uses the existing gym feedback query (`GET /gyms/:slug/feedback`, the hook `FeedbackTab` uses) and picks the entry with `setterClimbId === climbId`. Counts only, as `feedback.ts` promises: sends, tries, consensus grade (`gradeLabel`), the soft / solid / hard votes (easier / asSet / harder) and `feedbackLean`, and reactions total. No stars, comments, names or gender: VEKT has none of those per climb. A climb with no live climb yet (not published) shows "Climbers see this climb once it's published." A live climb with nothing logged shows "No sends or grade votes yet."

- [ ] **Step 1: Failing tests:** `shows sends and votes` (entry with sends 4, votes {easier 1, asSet 2, harder 0}, consensus V4 → text "4 sends", "Soft 1", "Solid 2", "Hard 0"); `no live climb` → the published line; `live, empty` → the empty line.
- [ ] **Step 2–4:** FAIL, implement, both suites PASS. **Step 5:** Commit `feat(setter): Comments & ratings row on the climb page, from climbers' sends and grade votes`.

### Task 10: RIC and section 10, settled read only

- [ ] **RIC:** read each Momentum gym's climb-type settings through Plastic's GraphQL read the worker already uses (`PLASTIC_REFRESH_TOKEN`, query from Appendix A, gym settings fields), never by opening another gym in the UI. If RIC is off at all three, write "PR 5 dropped: RIC is off at SST, Memorial and Katy (read 2026-12-09)" into spec §8 and §7 item 8. If any gym has it on, stop and tell the owner; that becomes its own PR.
- [ ] **Section 10:** answer each item from the owner's Chrome on the default gym only, by looking (set history pages, an old set's climbs, status chips, Settings → Tags, Export's CSV header if the button shows it without downloading). Items that need a write or the server's code (view-only refusals, report email contents, how the server picks dates) are written up as "can't be settled read only" with the reason. Update §10 in place.
- [ ] Commit `docs(setter): RIC decision and section 10 answers`.

### Task 11: Docs, check, hand over

- [ ] Spec §5.2 Comments row → Match (counts). STATUS. Rebase, suites, browser check of the row on a published climb at 390 px and desktop, screenshots, ask, end turn.

---

## After PR 8: the "Later" row

Each item gets its own short plan (an addendum to this file) once PR 8 is merged, written from a fresh look at Plastic and the code then on `main`:

- **Wall-shape editor:** edit an existing wall's line and zone (VEKT already adds a wall by tapping its line, `admin/NewWallScreen.tsx`).
- **Map editor:** place, move, rotate and scale walls on the gym plan (admin only; Plastic keeps this for its own staff).
- **KAYA gym menu, contacts, news posts:** setter-side admin screens and a read route only. Climber screens belong to the `kaya-climber` session; leave it a note in the shared notes folder with the route shapes.
- **Automated reports:** monthly or quarterly report rows and a preview, behind a switch that stays off: sending needs email, which is on hold under the no-paid-services rule. Say so in the PR.
- **Missing map filters and map ⋮ items** (§5.6 "Missing"): colours, strip by anchors, print from the map, comments CSV.
