# Divisions stack on phones: fast and readable

2026-11-28. Owner tried the live app on an iPhone: the Divisions floor stack is slow to open and renders as a grey smear (the focused floor on top of nine washed-out floors). This spec fixes speed and phone readability while keeping the stack's identity: iso floors, division colours, crests, the Alphane prism.

## What we measured (before)

Playwright, Chromium, 390×844, CPU throttled 4× (`apps/web/e2e/stack-perf.spec.ts`), gym data held back so only the stack's mount is measured:

| | long tasks | frame rate |
|---|---|---|
| Open Divisions | 310 ms + 140 ms | ≈42 fps |
| Tap Alphane | 57–105 ms | ≈52 fps |

Spikes on the same harness:

- Stack removed entirely: open has no long task, tap has none (Board and chip row are not the problem).
- Map drawn only on the focused floor, no CSS filter: open 85–113 ms, tap two ≈55 ms tasks (the map is remounted on the old and the new floor).
- No map anywhere: open 60–69 ms, tap none.

Causes in `Planes.tsx`: every one of the 9 floors is a full-size `<svg>` (figure width × height) drawing the whole gym (walls, zones, halftone pattern fills), every floor is animated by GSAP with CSS `filter: saturate()` and `will-change: transform, opacity, filter`, floors 5–8 run infinite CSS animations (motes, bolts) that repaint their layer every frame, and labels sit inside the scaled layers so the focused floor's label and leader jut left by the 1.16× scale.

## Decisions (Claude's calls, owner vetoes later)

1. **Plain slabs, one map.** Every floor is a plain slab: plate top and the two visible side faces in the division's colours, the plate outline, nothing else. No walls, no halftone, no tier flourishes on slabs. Reason: the slab colour already says which division it is; the walls on nine tiny plates were unreadable grey noise on a phone and cost most of the frame budget.
2. **The gym map is drawn once**, in its own overlay layer that sits on the focused floor's plate: floor lines, zones, walls in that floor's tier ink, plus the tier flourishes (Platinum+ fins, Spectre/Jade/Terranova/Alphane sparks and bolts). Wall geometry is computed once per gym; a focus change only re-inks walls when the tier changes (React re-render of the same elements, never a remount). The map first mounts after the slabs have painted (inside `startTransition`), so the open never pays for slabs and map in one task.
3. **No CSS `filter` anywhere in the stack, ever.** Unfocused and locked floors use pre-mixed colours: `color-mix(in srgb, <division colour> P%, var(--bg))`, opaque, so overlapping slabs never smear. Focused: the true colours. Rest (reached, unfocused): 55% colour. Locked (above your highest floor): 30% colour, outline in `var(--hair)`.
4. **Small layers, transform only.** Each slab is its own small `<svg>` sized to the plate plus slab thickness plus 16 px padding (not the whole figure), animated by GSAP on CSS `transform` only (`will-change: transform`). Opacity is never tweened except the reduced-motion 150 ms cross-fade and the map's 150 ms fade-in. The map overlay is hidden at a tap and fades in on the new floor once the spring lands.
5. **Labels out of the scaled layers.** Each floor's label (crest, name, your-floor underline, leader line) is its own small `<svg>` that moves only vertically, tracking the plate's left corner. Labels are right-aligned to a column that ends left of the stack; the leader runs from the end of the name to the plate's left corner at rest scale (the focused slab, drawn on top, covers the last few px). Nothing of a label draws left of its crest. The vertical tick at the old spine is dropped.
6. **Phones (< 1024 px) get the standings first** (added after the parent session's mobile UI plan, `docs/superpowers/specs/2026-11-28-mobile-ui-plan-design.md` § Divisions, found no standings row visible at 375×667). First screen: the floor chip row, a compact league card (crest, name, days left, a one-line promote/drop rule), This week / Last week, then at least 3 standings rows. The stack is not mounted on phones until the climber taps "See the ladder" in the league card; it opens in a bottom sheet with room for readable labels. Reason: the stack is the showpiece, not the content; a sheet gives it a full-width stage and costs nothing on open. Desktop keeps the stack beside the board.
7. **The floor chip row uses layout-pass's shared `ChipRow`** (fea3c70, copied byte-for-byte). This session changes only the call site.

## Done means

- `stack-perf.spec.ts` at 390×844, 4× throttle: open has no long task over 50 ms and ≥ 55 fps; tapping Alphane has no long task over 50 ms and ≥ 55 fps.
- Unit tests and `stack.spec.ts` / `division-ranks.spec.ts` pass at 390 and 1920 (isolated config, own port, `reuseExistingServer: false`).
- New e2e checks: labels clear of every slab, leaders never left of their label, labels don't overlap each other, all inside the figure (focus 0, 5, 8; 390 and 1920; 1280 labels inside the figure); at 375×667 the chips, compact card, week switch and 3 rows are on the first screen with no horizontal overflow; the ladder sheet opens, picks and closes.
- Checked at 375×667, 390×844 and 1280×800 (and 1920) with screenshots.
- Checked in a browser at 390 px and desktop, screenshots sent; iPhone Safari (iOS Simulator) checked for the smear if the simulator is available, else reported "not verified on WebKit".

## Out of scope

WeekResult, the ChipRow component itself (layout-pass), router/bundle (another session), the Helix, other screens, the selected chip's crest canvas animation.
