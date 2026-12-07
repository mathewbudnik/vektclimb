# Setter round 2, stage 5: spread targets — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A head setter sets the gym's target grade spread (and an override per wall); the plan and the board draw it over the planned spread and say where the plan misses it.

**Architecture:** Targets are whole-number weights per grade stored as JSON on `setter_gyms` and `setter_walls`. A pure function scales the weights to a plan's size and reports the gaps; the plan screen and board header draw them.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Goal 7; Data rows for stage 5; `PUT /gyms/:slug/targets`; Screens "Targets").

## Global Constraints

- Local only: no deploy, no push, no remote migration.
- Migration: `apps/worker/migrations/0039_setter_targets.sql` adds `setter_gyms.grade_targets_json text` (next free number if taken; say so). `setter_walls.grade_targets_json` exists since stage 1.
- Weights: keys "0".."17", values integers 0–99. No targets set = no target line and no gap messages anywhere.
- A gap is reported when planned − expected is ≤ −2 or ≥ +2 climbs at a grade, where expected = round(total × weight / sum of weights). Text: "2 short at V4", "3 over at V7".
- A wall's own targets apply to that wall's plan; the day's chart uses the gym's.
- Gaps are information, never a block.
- Plain copy; VEKT look; 390 px and desktop, light and dark; screenshots under `docs/screenshots/setter-r2/stage5/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. All-zero weights behave as "no targets" (no divide by zero).
2. A plan of 0 climbs shows no gaps.
3. Climbs with no grade are left out of the comparison and of the total.
4. A setter (not admin) can read targets but not write them (403 `admin_only`).
5. Grades above V10 that the count grid folds into its last column are compared the way the grid shows them.

---

### Task 1: Targets in shared and the worker

**Files:** Create `apps/worker/migrations/0039_setter_targets.sql`, `packages/shared/src/setterTargets.ts` (+ `.test.ts`), `apps/worker/src/setter/targets.ts`, `apps/worker/test/setter-targets.test.ts`; Modify `packages/shared/src/setter.ts`, `index.ts`, `apps/worker/src/setter/routes.ts`, `due.ts` (`PUT /walls/:id/settings` accepts optional `gradeTargets`), `day.ts` (`SetterDay` gains `targets: GradeTargets | null` and each wall `targets: GradeTargets | null`)

**Interfaces — Produces:** `GradeTargetsSchema = z.record(z.string().regex(/^([0-9]|1[0-7])$/), z.number().int().min(0).max(99))`; `expected(targets: GradeTargets | null, total: number): Record<string, number> | null`; `gaps(targets, planned: Record<string, number>): { grade: number, diff: number, text: string }[]`; routes `GET /gyms/:slug/targets` (staff) → `{ gym: GradeTargets | null, walls: { id, name, targets: GradeTargets | null, rotationWeeks: number | null, stretchSize: number }[] }`, `PUT /gyms/:slug/targets` (admin) body `{ targets: GradeTargets | null }`.

- [ ] **Step 1: Failing tests:** `expected({ "2": 1, "4": 2, "6": 1 }, 8)` → `{ "2": 2, "4": 4, "6": 2 }`; `gaps` with planned `{ "2": 2, "4": 1, "6": 5 }` → `3 short at V4`, `3 over at V6`; all-zero and null targets → `null` / `[]`; total 0 → `[]`; route tests for read, admin write, setter write 403, wall override through settings, and the day carrying both.
- [ ] **Step 2–4:** fail, implement, tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): grade spread targets`.

### Task 2: Targets screen, and targets on the plan and the board

**Files:** Create `apps/web/src/setter/TargetsScreen.tsx`, `apps/web/src/setter/SpreadChart.tsx`; Modify `routes.tsx` (`/setter/$gym/targets`), `SetterShell.tsx` (menu "Targets", admins), `PlanScreen.tsx`, `BoardScreen.tsx`, `api.ts`

**Interfaces — Produces:** `SpreadChart({ planned: Record<string, number>, expected: Record<string, number> | null })`: one bar per grade V0–V10+ with the count on it and, when `expected` is set, a tick mark at the expected height; used by the plan screen (replacing its own bars) and the board header. Under the plan's chart: the `gaps` lines; each picked wall with its own targets shows its own gap lines under its grid.

Targets screen: a row of number steppers V0–V10+ for the gym with a live preview chart for "a 40-climb gym"; per wall: rotation weeks, stretch size (the same fields as the What's due sheet), and "Own spread" toggle that reveals the same steppers.

- [ ] **Step 1–3:** implement with a small test for any pure helper added; web tests + typecheck pass.
- [ ] **Step 4: Browser check** (stack: `.superpowers/sdd/local-stack.md`): set gym targets, open the plan: ticks appear and a "short at" line shows and clears as counts change; give one wall its own spread; the board header shows the ticks; a non-admin sees no Targets menu entry; 390 px and desktop, light and dark, console clean, screenshots saved.
- [ ] **Step 5: Commit** `feat(setter): targets screen; targets on the plan and the board`.
