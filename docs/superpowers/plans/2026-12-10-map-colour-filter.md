# Map filter: colours Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add a Colours pick to the zone map's Filter sheet (Plastic’s GymMapFilterModal has it), so a setter can show only the climbs of chosen hold colours.

**Architecture:** `colorId` is already on each floor climb (`packages/shared/src/setterFloor.ts`). Add `colorIds: string[]` to `MapFilter` and `colorId` to `MapClimb`, one clause in `passesMapFilter`, counted in `mapFilterCount` and `mapFilterLabel`, stored with the other filter fields, and a Colours group in `MapFilterSheet` listing the gym’s colours.

**Tech Stack:** React 19, vitest with no DOM.

**Spec:** `docs/superpowers/specs/2026-12-10-plastic-parity-gap-list.md`, row 4. Rating, ascents, comments, grade accuracy are climber data VEKT doesn’t hold; points, anchors, lead, setter media and beta videos aren’t in the floor read yet. Not in this plan.

## Global Constraints

- Only `apps/web/src/setter/zone/` (`zoneList.ts`, `MapParts.tsx`, `mapFilter.test.ts`, `GymScreen.tsx` only if needed to pass the colour list) and `docs/STATUS.md`. No worker or shared changes, no shared components or tokens.
- A stored filter from before this change (no `colorIds`) must still read: treat missing as none.
- Same list, toggle and count behaviour as Walls and Setters: picks that no longer exist still show until cleared.
- Copy plain. Tests: `npx vitest run --root apps/web --maxWorkers=2` and `npm run typecheck`; restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`. Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- A climb with no colour (`colorId` null) when a colour is picked: hidden.
- Stored filter without `colorIds`, and one with an unknown colour id.
- The count and label ("Filter · 2") include the colours.

---

### Task 1: Colours in the map filter

**Files:** Modify `apps/web/src/setter/zone/zoneList.ts`, `MapParts.tsx`, `mapFilter.test.ts`; `GymScreen.tsx` only to pass the gym’s colours (id and name, from the same data the strip-by-colour list uses).

**Interfaces:** `MapFilter.colorIds: string[]`; `MapClimb.colorId: string | null`; `MapFilterSheet` gets a `colors: { id: string; name: string }[]` prop.

- [ ] Tests first: colour pick keeps only those colours; null colour hidden; empty pick shows all; count and label; `readMapFilter` of an old stored value without `colorIds`; round trip through `writeMapFilter`.
- [ ] Implement in `zoneList.ts`, then the sheet group (after Date set / Age, as Plastic orders it: grade range, colours, date set).
- [ ] Typecheck, web suite, STATUS row, gap-list row 4 note (colours done; rest needs data). Commit.
