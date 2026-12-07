# Setter round 2, stage 7: reports — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A head setter sees what each setter set, the gym's live spread by grade, colour and style against its target, and how climbers sent, tried and graded each live climb.

**Architecture:** Three read-only routes in a new `apps/worker/src/setter/reports.ts` over `setter_climbs`, `climbs`, `ascents`, `climb_tries`; one screen with three tabs. No new tables.

**Tech Stack:** as stage 1.

**Spec:** `docs/superpowers/specs/2026-12-06-setter-round2-design.md` (Goal 9; "Reports (stage 7)").

## Global Constraints

- Local only: no deploy, no push, no remote migration. No migration in this stage.
- Read-only: these routes write nothing.
- Any staff member can read reports.
- No climber's name or id appears in a report: only counts and grades.
- Before writing SQL, read the real column names in the migrations for `ascents`, `climb_tries` and `climbs` (`consensus_grade`); don't guess them.
- "Stiffness" = consensus grade − setter grade, shown as "+1 harder than set", "−1 easier than set", "as set"; blank when either is missing.
- Date ranges are `from`/`to` days in the gym's zone, inclusive; default the last 8 weeks.
- Plain copy; VEKT look; tables scroll sideways on a phone with the first column fixed; 390 px and desktop, light and dark; screenshots under `docs/screenshots/setter-r2/stage7/`.
- Commit after each task. End commit messages with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A climb set by two setters counts once for each of them and once in the gym total.
2. A gym not run in VEKT (no setter climbs) still gets Spread and Climbs from the game's live climbs; Setters says "Setter names start once this gym is run in VEKT."
3. A climb with no sends and no tries is listed with zeros (those are the ones a head setter wants to see), not dropped by an inner join.
4. Stripped and deleted climbs don't count in Spread; they do count in a setter's totals for the range they were set in.
5. A range with nothing in it renders empty tables with one plain line, not an error.

---

### Task 1: The three report reads

**Files:** Create `apps/worker/src/setter/reports.ts`, `apps/worker/test/setter-reports.test.ts`; Modify `packages/shared/src/setter.ts`, `apps/worker/src/setter/routes.ts`

**Interfaces — Produces:**
- `GET /gyms/:slug/reports/setters?from=&to=` → `{ from, to, total: number, setters: { staffId, name, climbs: number, sets: number, gems: number, grades: Record<string, number>, styles: Record<string, number> }[] }` (climbs whose `date_set`, else their set's `set_date`, falls in the range; ordered by climbs desc).
- `GET /gyms/:slug/reports/spread` → `{ total, grades: Record<string, number>, colors: { colorId: string|null, name: string, hex: string, count: number }[], styles: Record<string, number>, targets: GradeTargets | null, walls: { id, name, total, grades: Record<string, number> }[] }` over live climbs.
- `GET /gyms/:slug/reports/climbs` → `{ climbs: { id, wallName, colorName: string|null, hex: string|null, grade: number|null, consensus: number|null, stiffness: number|null, sends: number, tries: number, ageDays: number, setters: string[] }[] }` over live climbs.
- Matching zod schemas `SetterReportSettersSchema`, `SetterReportSpreadSchema`, `SetterReportClimbsSchema`.

- [ ] **Step 1: Failing tests** seeded through the fixture and the setter routes: each Review Focus item 1–5, the range edges (a climb set on `to` counts, the day after doesn't), stiffness +1 / −1 / null, non-staff 403.
- [ ] **Step 2–4:** fail, implement, tests + typecheck pass.
- [ ] **Step 5: Commit** `feat(setter): setter, spread and climb reports`.

### Task 2: The Reports screen

**Files:** Create `apps/web/src/setter/ReportsScreen.tsx`, `reports.ts` (+ test); Modify `routes.tsx` (`/setter/$gym/reports?tab=setters|spread|climbs`), `SetterShell.tsx` (menu "Reports"), `api.ts`

**Interfaces — Produces:** `stiffnessLabel(n: number | null): string` and `sortClimbs(rows, key: 'sends'|'tries'|'stiffness'|'age'|'grade', dir)` in `reports.ts`.

Setters tab: range picker (8 weeks, 3 months, this year, custom), one card per setter: climbs, sets, gems, a small grade histogram (reuse `SpreadChart` from stage 5), top three styles. Spread tab: the gym's `SpreadChart` with target ticks and gap lines (`gaps` from stage 5), colour counts as swatches with numbers, style counts as a ranked list, then each wall as a row with a mini chart. Climbs tab: a sortable table (wall, colour swatch + grade, climbers' grade, stiffness label, sends, tries, days up, setters); quick filters "Nobody's tried", "Harder than set", "Easier than set".

- [ ] **Step 1: Failing tests** for `stiffnessLabel` and `sortClimbs`.
- [ ] **Step 2–3:** implement; web tests + typecheck pass.
- [ ] **Step 4: Browser check** (stack: `.superpowers/sdd/local-stack.md`; SST's local data has real sends): each tab at 390 px and desktop, light and dark; sort and each quick filter; an empty range (Focus 5); console clean; screenshots saved.
- [ ] **Step 5: Commit** `feat(setter): reports screen`.
