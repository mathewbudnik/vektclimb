# Setter round 2, stage 4: one-sheet entry and bulk tagging — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A setter finishes a climb at the wall from one sheet (spot, style chips, Done) and can tag many climbs at once.

**Architecture:** A new `EntrySheet` component wraps round 1's wall view and `PUT /climbs/:id`; the board and the wall screen open it. Bulk tagging is one new route that edits `tags_json` on many climbs and bumps each version.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Goal 6; "One-sheet entry"; `POST /climbs/tag`).

## Global Constraints

- Local only: no deploy, no push, no remote migration.
- Edit only the setter folders, `packages/shared/src/setter.ts`, setter tests.
- No migration in this stage.
- Done sets status 5 (Complete) and saves spot and tags in one `PUT /climbs/:id` with the climb's `version`; 409 `stale` reloads the sheet with "Someone else changed this climb. Here's the latest."
- The sheet shows colour and grade read-only. Everything else from round 1's editor (notes, name, gem, benchmark, points, risk, intensity, complexity, setters, date) sits under a collapsed "More".
- Style chips: all 18 tags in three labelled groups (Terrain, Holds, Movement), labels without the prefix ("crimp", "drop knee").
- Bulk tag respects stage 3's guards: in a pending set a setter can only tag slots they hold (admins any); skipped climbs are reported, not an error.
- Plain copy; VEKT look; 390 px and desktop, light and dark; screenshots under `docs/screenshots/setter-r2/stage4/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. Done with no spot tapped still saves (the climb gets a spot at publish, as round 1 does).
2. Bulk-tagging 60 climbs is one request and one D1 batch, not 60 requests.
3. Bulk tag on a live (current set) climb reaches the climber map's `climbs.style_tags_json`, as a single edit does (`mirror.ts`).
4. Removing a tag a climb doesn't have, or adding one it has, changes nothing and doesn't bump its version.
5. The sheet opened for a climb the setter doesn't hold in a pending set is read-only with "This one is {holder}'s."

---

### Task 1: Bulk tag route

**Files:** Modify `apps/worker/src/setter/climbs.ts`, `packages/shared/src/setter.ts`; Test `apps/worker/test/setter-bulk-tag.test.ts`

**Interfaces — Produces:** `BulkTagSchema = z.object({ ids: z.array(z.string()).min(1).max(200), add: z.array(Tag).max(18).default([]), remove: z.array(Tag).max(18).default([]) })`; `POST /climbs/tag` → `{ changed: string[], skipped: { id: string, reason: 'not_yours' | 'not_found' }[] }`. All ids must be in one gym (400 `mixed_gyms`). For each climb whose tag set actually changes: `tags_json` rewritten (order: existing order, then added in `SETTER_TAGS` order), `version + 1`, `updated_at`; live climbs mirrored with `mirrorStatement`. One `db.batch`.

- [ ] **Step 1: Failing tests:** add `holds-crimp` to three climbs → all three changed, versions bumped; add again → `changed` empty, versions unchanged (Focus 4); remove; a live climb's `climbs.style_tags_json` follows (Focus 3); a pending-set slot held by another setter is skipped with `not_yours`, an admin's call changes it; unknown id skipped `not_found`; ids from two gyms → 400; 60 ids → 200 with 60 changed (Focus 2: assert a single batch by spying on `db.batch` or counting statements if the fixture allows; otherwise assert the route makes no per-id round trip by reading the code path in review).
- [ ] **Step 2–4:** fail, implement, worker setter tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): tag many climbs at once`.

### Task 2: The entry sheet, and Tag on multi-select

**Files:** Create `apps/web/src/setter/EntrySheet.tsx`, `apps/web/src/setter/StyleChips.tsx`, `apps/web/src/setter/entry.ts`, `entry.test.ts`; Modify `BoardScreen.tsx` / `board/*` (Finish opens the sheet), `WallScreen.tsx` (tapping a "Not set" climb in a pending set opens the sheet; multi-select gains "Tag" which opens `StyleChips` with Add / Remove and calls `POST /climbs/tag`, then shows "{n} tagged, {m} skipped: they're someone else's."), `ClimbScreen.tsx` (uses `StyleChips` for its tag field), `api.ts`

**Interfaces — Produces:** `EntrySheet({ slug, climbId, onClose })`; `StyleChips({ value: string[], onChange, groups?: ('terrain'|'holds'|'movement')[] })` (the board's pool sheet switches to it with `groups: ['holds','movement']` and single-select); `entry.ts`: `doneEdit(climb: SetterClimb, patch: { pin: [number, number] | null, tags: string[] }): ClimbEdit` (everything else copied from the climb, `status` 5 unless it is already ≥ 5) and `tagLabel(tag: string): string`.

- [ ] **Step 1: Failing tests** for `doneEdit` (keeps every other field; status 1 → 5; status 6 stays 6; null pin allowed) and `tagLabel` (`holds-crimp` → `crimp`, `movement-drop-knee` → `drop knee`).
- [ ] **Step 2–4:** fail, implement, web tests + typecheck pass.
- [ ] **Step 5: Browser check** (stack: `.superpowers/sdd/local-stack.md`): from the board, Finish a held slot: tap the wall, two chips, Done → the chip shows a tick; reopen and see it saved; open More and edit notes; open another setter's slot → read-only line (Focus 5); on the wall screen select several climbs → Tag → add "crimp" → the list shows it; 390 px and desktop, light and dark, console clean, screenshots saved.
- [ ] **Step 6: Commit** `feat(setter): finish a climb from one sheet; tag a selection`.
