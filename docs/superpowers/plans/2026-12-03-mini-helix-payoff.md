# Mini Helix on the After-Logging Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The after-logging sheet shows a 3D mini helix, pre-rendered in Blender, that fills with the XP a send earned and spins once on a level-up. It replaces the sheet's flat level bar.

**Architecture:** Blender renders the frames once per theme (fill in 2% steps, then a short spin at full). They ship as WebP files in `public/`. A pure module maps level progress to a frame sequence. A small React component preloads that sequence and plays it in place of the level bar in `TickMoment.tsx`.

**Tech Stack:** Blender 5.3 (Cycles, Metal), Python 3 with Pillow (dev-only frame conversion), React 19, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-climber-dna-design.md`, section 7 and slice 1 of section 9 (approved 2026-12-03). This plan covers slice 1 only. Tags, DNA on You, other people's DNA and the XP banner each get their own plan.

## Before Task 1: where this runs

- The sheet is the one in the identity pass (commit `845f0e1`) plus the check-in plan's task 6 wording. Both live on `claude/check-in-payoff` once that session merges the identity branch and finishes its task 6. **Do not start until that branch has task 6 committed.** Then cut `claude/mini-helix` from it in a new worktree.
- Copy into the new worktree, from `.claude/worktrees/helix-day-one` (all uncommitted there): the spec, this plan, `docs/screenshots/helix-blender/mini3d.py`, `docs/screenshots/helix-blender/` (`links.json` is not needed) and `docs/screenshots/helix-mini/`.
- Never merge or push other branches. Commit only what each task lists.

## Global Constraints

- Colours: terrain `#6F00FF` light / `#8A35FF` dark, holds `#F15060` / `#FF6B7B`, movement `#E5D849` (as in `mini3d.py`). Coral in the helix does not mean rivals.
- The cable look from `mini3d.py` is the only helix look; no flat 2D fallback (owner, 2026-12-03).
- XP and level show only after the server answers, as today.
- Nothing moves for a repeat, a zero or capped payment, a queued log or a failed log.
- At 10 percent or less, the helix shows the 10 percent frame; the number beside it is exact.
- Continue works during every animation; the helix never takes focus or taps.
- Reduced motion: show the final frame, no spin, no glow.
- The drawing is `aria-hidden`; the level text stays the accessible statement.
- Light and Dark follow `useDomTheme()`; a theme switch swaps frames without replaying.
- Per theme, all frames together stay at or under 700 KB; one play fetches at most 35 frames.
- Plastic read-only, no deploy, no push, commit only as each task says.

## Review Focus

1. **A send that crosses two levels at once:** the helix plays one fill, one spin, and lands on the final level's remainder; the text shows the final level.
2. **Frames slow to load on gym Wi-Fi:** the helix shows the "before" frame at once and starts playing only after the sequence is decoded, or after 1.5 s it jumps to the final frame without playing.
3. **The sheet closes mid-animation (Continue tapped):** no errors, no state updates after unmount.
4. **Theme switched while the sheet is open:** the frame stays on the same index in the other theme.
5. **XP arrives with no level data (`run.level` missing):** no helix, no crash; the XP slab still shows.

---

### Task 1: Render the frames and ship them

**Files:**
- Create: `art/helix/mini3d.py` (from `docs/screenshots/helix-blender/mini3d.py`)
- Create: `tools/helix-mini-frames.py`
- Create: `apps/web/public/assets/helix-mini/light/*.webp`, `apps/web/public/assets/helix-mini/dark/*.webp`
- Test: `apps/web/src/helix/miniAssets.test.ts`

**Interfaces:**
- Produces: files `f00.webp` … `f50.webp` (fill at 0%, 2% … 100%, one full turn over the fill) and `s01.webp` … `s17.webp` (one spin at full, 18 steps with `f50` as step 0), per theme, 176 × 224 px, transparent background.

- [ ] **Step 1: Write the failing test** in `miniAssets.test.ts`, reading the directory with `node:fs`:

```ts
for (const theme of ['light', 'dark']) {
  test(`${theme} frames are complete and small`, () => {
    const dir = new URL(`../../public/assets/helix-mini/${theme}/`, import.meta.url);
    const names = readdirSync(dir).sort();
    expect(names).toEqual([...Array.from({ length: 51 }, (_, i) => `f${String(i).padStart(2, '0')}.webp`), ...Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}.webp`)].sort());
    const total = names.reduce((n, f) => n + statSync(new URL(f, dir)).size, 0);
    expect(total).toBeLessThanOrEqual(700 * 1024);
  });
}
```

- [ ] **Step 2: Run it.** `npm test -w apps/web -- miniAssets` → FAIL (no directory).

- [ ] **Step 3: Change `art/helix/mini3d.py`** so the animation mode renders 51 fill frames (`g = i/50`, rotation `2π·i/50`) named `f00.png`…`f50.png`, then 17 spin frames (`rotation 2π·k/18`, k = 1…17) named `s01.png`…`s17.png`. Keep everything else in the scene as it is. Top-of-file comment: how to run it (`Blender -b --factory-startup -P art/helix/mini3d.py -- cable <outdir>/ <light|dark> anim`), and that renders run one theme at a time (two at once ran out of GPU memory).

- [ ] **Step 4: Write `tools/helix-mini-frames.py`** `main(src_dir, theme)`: resize each PNG to 176 × 224 with Lanczos, save WebP quality 75 with alpha into `apps/web/public/assets/helix-mini/<theme>/`. Run with `python3 -I`.

- [ ] **Step 5: Render and convert both themes.** Run Blender in the background, one theme after the other (about 6 minutes each), then the converter.

- [ ] **Step 6: Run the test.** → PASS. Measured on the mock frames: about 620 KB per theme.

- [ ] **Step 7: Commit** `art/helix/mini3d.py`, `tools/helix-mini-frames.py`, the frames and the test: `git commit -m "feat(helix): pre-rendered 3D mini helix frames, Light and Dark"`

### Task 2: Which frames to play

**Files:**
- Create: `apps/web/src/helix/miniFrames.ts`
- Test: `apps/web/src/helix/miniFrames.test.ts`

**Interfaces:**
- Produces:
  - `fillStep(progress: number): number`: `progress` 0…1 to a fill step 5…50 (`round(progress·50)`, clamped; below 5 shows 5, the 10 percent rule).
  - `type MiniPlay = { from: number; to: number; levelUp: boolean; remainder: number }` (each a 0…1 progress).
  - `framesFor(p: MiniPlay): string[]`: frame names in play order.
  - `miniFrameUrl(theme: 'light' | 'dark', name: string): string` → `/assets/helix-mini/<theme>/<name>.webp`.

- [ ] **Step 1: Write the failing tests:**

```ts
expect(fillStep(0)).toBe(5);
expect(fillStep(0.42)).toBe(21);
expect(fillStep(1.3)).toBe(50);
expect(framesFor({ from: 0.4, to: 0.46, levelUp: false, remainder: 0 })).toEqual(['f20', 'f21', 'f22', 'f23']);
expect(framesFor({ from: 0.5, to: 0.5, levelUp: false, remainder: 0 })).toEqual(['f25']); // nothing to play
const up = framesFor({ from: 0.9, to: 1, levelUp: true, remainder: 0.2 });
expect(up.slice(0, 6)).toEqual(['f45', 'f46', 'f47', 'f48', 'f49', 'f50']);
expect(up.slice(6, 23)).toEqual(Array.from({ length: 17 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`));
expect(up.at(-1)).toBe('f10');
expect(up.length).toBeLessThanOrEqual(35);
expect(miniFrameUrl('dark', 'f07')).toBe('/assets/helix-mini/dark/f07.webp');
```

- [ ] **Step 2: Run.** `npm test -w apps/web -- miniFrames` → FAIL.
- [ ] **Step 3: Implement** in `miniFrames.ts`. A level-up plays `from` to 50, the 17 spin frames, then the single remainder frame. When `from` to 50 is more than 17 steps, keep every other step so the total stays at or under 35.
- [ ] **Step 4: Run.** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(helix): mini helix frame sequence for a fill and a level-up"`

### Task 3: The MiniHelix component

**Files:**
- Create: `apps/web/src/helix/MiniHelix.tsx`
- Test: covered by Task 4's e2e (the repo tests components in the browser)

**Interfaces:**
- Consumes: `framesFor`, `fillStep`, `miniFrameUrl`, `MiniPlay` (Task 2); `useDomTheme()` (`design/useDomTheme.ts`).
- Produces: `MiniHelix({ play, size, run, reduced, delayMs }: { play: MiniPlay; size: number; run: boolean; reduced: boolean; delayMs?: number })`. It renders one `<img>` inside a `<span data-mini-helix data-frame={name} data-done={'' when finished}>` with `aria-hidden="true"`, `draggable={false}`, `pointer-events: none`, height `size` px, width `size·176/224`.

- [ ] **Step 1: Implement.**
  - First render: the frame for `play.from`, so the sheet never shows an empty box.
  - `run` false or `reduced` true: show the last frame of `framesFor(play)` straight away and set `data-done`.
  - Otherwise, after `delayMs` (default 700, matching the old bar), decode every frame of the sequence (`new Image()` + `decode()`) and then step through it with `requestAnimationFrame`. Fill frames share 0.9 s, spin frames 0.6 s, the remainder frame shows at once. If decoding takes over 1.5 s, jump to the last frame.
  - During the spin, a CSS `filter: drop-shadow(0 0 <size·0.1>px #E5D849)` fades in and back out.
  - Cancel the timer and the animation frame on unmount.
  - Theme change: keep the current frame name and swap its URL.
- [ ] **Step 2: Typecheck.** `npm run typecheck -w apps/web` (or the repo's `tsc -b`) → no errors.
- [ ] **Step 3: Commit** `git commit -m "feat(helix): MiniHelix plays the pre-rendered frames"`

### Task 4: Put it on the sheet

**Files:**
- Modify: `apps/web/src/log/TickMoment.tsx` (the `[data-tick-level]` block: today a "Level N" row over a 3 px bar)
- Modify: `apps/web/e2e/log-anywhere.spec.ts`
- Screenshots: `docs/screenshots/helix-mini-live/`

**Interfaces:**
- Consumes: `MiniHelix` (Task 3), `MiniPlay` (Task 2). In `TickMoment`, `before` and `after` already exist as 0…1 progress; `levelUp` and `lvl` too.

- [ ] **Step 1: Write the failing e2e tests** next to the existing tick-moment cases, reusing their route mocks:
  - **XP paid:** `[data-tick-moment] [data-mini-helix]` is visible; after the play, it has `data-done`, and `data-frame` equals the expected fill step for the mocked level (compute with `fillStep`); `[data-tick-level]` still contains `Level 4` and `XP to next`. The old bar is gone: `[data-tick-level] .bg-hair` has count 0.
  - **Level up:** with mocked XP above `xpToNext`, `data-frame` ends on the remainder frame and `[data-tick-level]` reads `Level up!`.
  - **Repeat (0 XP):** `data-frame` never changes from its first value (sample at 0 ms and 1500 ms).
  - **Reduced motion** (`page.emulateMedia({ reducedMotion: 'reduce' })`): `data-done` is set within 100 ms of the sheet showing.
  - **Continue mid-play:** tapping Continue at 800 ms closes the sheet with no console errors.
- [ ] **Step 2: Run them.** `npx playwright test log-anywhere` on the isolated ports the repo uses for parallel sessions → the new cases FAIL.
- [ ] **Step 3: Replace the bar** with `<MiniHelix size={88} play={{ from: before, to: after, levelUp, remainder }} run={(synced?.xp ?? 0) > 0} reduced={reduced} />`, placed before the text column so the row reads `[ +25 XP slab ][ helix ][ Level 4 / 70 XP to next ]`. `remainder` is `(lvl.xp + xp − (lvl.xp + lvl.xpToNext)) / next level's span` when that is known, else 0.1. Keep the text column, its `data-tick-level` and its copy as they are. No other element on the sheet changes.
- [ ] **Step 4: Run** the e2e file and `npm test -w apps/web` → all PASS.
- [ ] **Step 5: Check it as a climber would.** Start the dev server with `preview_start`, sign in with the local test account, log a send at 390 px and at desktop, in Light and Dark, and once with reduced motion. Check the console for errors. Save end-state screenshots to `docs/screenshots/helix-mini-live/` (`sheet-{light,dark}-{390,1440}.png`, `levelup-dark-390.png`).
- [ ] **Step 6: Commit** `git commit -m "feat(tick): the 3D mini helix fills in place of the level bar"`

## Self-review notes

- Spec section 7 rows covered here: XP earned (Tasks 3–4), level reached (Tasks 2–4), nothing moves for repeat/zero/queued/failed (Task 4 `run` flag; queued and failed never reach `synced`), 10 percent floor (Task 2), reduced motion (Tasks 3–4), 3D look and frame budget (Task 1).
- Left for later plans, by the spec's own order: the XP banner on other screens, the helix on You's level row, tags, DNA, other people's DNA.
- Unknown until Task 4 Step 5: how 88 px sits beside the gold slab at 390 px. If the row wraps, drop to 72 px; the frames are sharp down to that.
