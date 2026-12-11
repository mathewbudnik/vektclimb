# Drag and drop on the board and the zone map: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Setters can drag a pool climb into a slot, drag a placed climb to another slot in its stretch or into another stretch, and drag a climb's dot along its wall on the zone map. The existing buttons stay as the accessible and fallback path.

**Architecture:** Pointer Events (so touch and mouse work the same), not HTML5 drag-and-drop. A pure `drag.ts` decides what a drop means and which existing action to call (`take`, `move`, `release` + `take`, or a pin move). A small `useDrag` hook owns the pointer handling and the ghost. No worker changes: every drop calls an existing route.

**Tech Stack:** React 19, vitest with no DOM (pure helpers plus `renderToStaticMarkup`).

**Spec:** `docs/superpowers/specs/2026-12-10-plastic-parity-gap-list.md`, row 1. Plastic itself doesn't drag climbs; this is the crew's ask (owner, 2026-12-09, "moving them around and reordering").

## Global Constraints

- Only touch `apps/web/src/setter/` (board, zone and their tests) and `docs/STATUS.md`. No worker or shared changes, no migrations, no new dependency. No shared components or tokens (another session owns those): the ghost and drop highlights use existing Tailwind classes only.
- Every drop goes through the same web actions the buttons use (`on.take`, `on.move`, `on.releaseSlot`, the pin save), so the same rules, refusals and warnings apply. A refused drop shows the existing refusal line.
- Nothing is dragged unless the caller may act on it: a stretch held by someone else is not a drop target; a climb in someone else's stretch can't be picked up.
- Press and hold 250 ms or move 8 px before a drag starts, so a scroll or a tap never starts one. A tap still opens the climb as today.
- Esc or dropping outside a target cancels with no change. Buttons keep working and every drag has a button equivalent.
- Copy: plain, curly apostrophe (’). Never start a dev server from a subagent. Tests: `npx vitest run --root apps/web --maxWorkers=2` and `npm run typecheck`; restore `docs/screenshots/` and `apps/web/e2e/fixtures/sst-gym.json` with `git checkout --`.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Dropping a climb onto its own slot, onto an occupied slot in the same stretch (swap, as `move` does), onto an empty slot, and outside any target.
- Dropping onto a stretch someone else holds or an open stretch the caller hasn't claimed: no change and a plain refusal, or (open stretch) the existing claim-then-take path, never a silent half-move.
- Moving a placed climb to another stretch: if the take fails after the release, the climb must go back to the pool and the screen must say so, not vanish.
- A scroll gesture on a phone must not start a drag; a drag must not scroll the page under the finger.
- Dragging a dot on the zone map: the new spot stays on the wall (snapped to the wall's line) and is saved once, on release.

---

### Task 1: Board drag (pool → slot, slot → slot, slot → another stretch)

**Files:**
- Create: `apps/web/src/setter/board/drag.ts`, `apps/web/src/setter/board/useDrag.ts`, `apps/web/src/setter/board/drag.test.ts`
- Modify: `apps/web/src/setter/board/WallBoard.tsx`, `apps/web/src/setter/board/SlotChip.tsx` (props only), `apps/web/src/setter/BoardScreen.tsx` (wire the actions)

**Interfaces:**
- Produces:
  - `type DragSource = { kind: 'pool'; climbId: string } | { kind: 'slot'; climbId: string; stretch: number; pos: number }`
  - `type DropTarget = { stretch: number; pos: number }`
  - `type DropPlan = { do: 'none' } | { do: 'take'; climbId; stretch; pos } | { do: 'move'; climbId; pos } | { do: 'transfer'; climbId; fromStretch; stretch; pos } | { do: 'refuse'; reason: string }`
  - `planDrop(wall: DayWall, me: string, admin: boolean, src: DragSource, dst: DropTarget): DropPlan`. Pure. Rules: own slot ⇒ none; same stretch occupied or empty ⇒ move (the worker swaps); pool ⇒ take; slot to another stretch ⇒ transfer; a stretch held by someone else (and the caller isn't admin) ⇒ refuse with "That stretch is someone else’s."; a full pool or unknown ids ⇒ none.
  - `useDrag(opts): { bind(source): handlers; ghost: ReactNode; overId: string | null }`, with hit-testing by `data-drop="stretch:pos"` attributes and the 250 ms / 8 px start rule.
- Consumes: the board actions in `BoardScreen.tsx` (`take`, `move`, `releaseSlot`, claim). `transfer` is `releaseSlot` then `take`; on a failed take, say "Couldn’t move it. It’s back in the pool." and refresh.

- [ ] Tests for `planDrop`: each rule above, including the refuse case and an admin dropping onto a held stretch.
- [ ] Implement `drag.ts`, then `useDrag`, then wire pool chips and slot chips as sources and empty and occupied slots as `data-drop` targets, with a highlighted ring on the hovered target.
- [ ] Static-markup test: slots render `data-drop`, chips render the drag handle attributes, buttons are still present.
- [ ] Run typecheck and the web suite. Add a STATUS row. Commit.

### Task 2: Drag a climb's dot along its wall (zone map)

**Files:**
- Modify: the zone-page map dot and location code under `apps/web/src/setter/zone/` and the climb sheet's location picker (find where a dot's spot is saved today by re-tapping; `MapParts.tsx` and the climb location modal are the starting points). Create `apps/web/src/setter/zone/dotDrag.ts` with a pure `snapToLine(line: Pt[], p: Pt): Pt` (nearest point on the wall's line) and its test.

**Interfaces:**
- Consumes: the existing pin-save call the re-tap path uses. Produces: `snapToLine`.

- [ ] Test `snapToLine`: a point beside a straight line snaps to the foot of the perpendicular; past the end snaps to the end; on a bent line picks the nearest segment.
- [ ] Let the caller drag a dot on the zone map (same start rule as Task 1); on release, save the snapped spot once through the existing save; re-tap still works.
- [ ] Run typecheck and the web suite. Update the STATUS row and the gap-list row 1 to Done. Commit.
