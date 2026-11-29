# Mastery Helix on phones (2026-11-28)

Owner, on an iPhone: the helix "feels awful on mobile". This spec makes the You tab helix light, legible and touch-friendly at 390 px without changing the model, the data, the nav depths or the NodeSheet. Builds on `2026-11-26-mastery-helix-design.md`.

## What we measured (before)

Playwright, production build, 390×844, CDP CPU throttle ×4, tapping You from Settings (3 runs each):

| Case | Worst long task | 3D chunk (247 KB gzip) |
|---|---|---|
| Signed in | 437 ms | downloaded |
| Signed out | 185 ms | downloaded |
| Day one | 177 ms | downloaded |

With `MasteryHelix` stubbed out the same runs show **no** long tasks, so the whole cost is the helix (three.js parse, WebGL init, shader compile).

Day one draws a faint dashed three-rung wireframe with tiny diamonds; the hint is cut off ("Scout a climb you sent to light its st…"). Several controls are under 44 px (pillar pills and Inspect 40 px, the Inspect pillar switcher 36 px, rung scrub and node chips about 24 px, signature callouts about 20 px).

## Decisions (Claude's calls, owner can veto)

1. **Phones get a 2D helix; wide screens keep 3D.** Below 1024 px wide (the `lg` breakpoint where the app gets its side rail) the helix is an SVG drawing of the same triple helix, projected from `geometry.ts`. Reason: an iPhone pays ~200–450 ms of blocked main thread and a quarter megabyte for a decoration the climber glances at; SVG costs neither.
2. **Same seam as 3D.** The 2D renderer reads the same `useHelixNav` refs (`yaw`, `pitch`, `panY`, targets) and emits the same `ProjectionFrame` through `onProject`, so `HelixOverlay`, `NodeSheet` and `useHelixNav` keep working unchanged. Reason: one nav model, one overlay, two renderers; nothing about depths or the sheet forks.
3. **3D is still there on phones, behind an explicit "3D" button** in the Inspect header. Only that tap loads the three.js chunk. Back to orbit returns to 2D. Pillar pills and Inspect stay 2D (they both call `enterInspect`, so tying 3D to Inspect would load it on every pill tap).
4. **Renderer is picked on the first render**, synchronously from `matchMedia('(min-width: 1024px)')`, never in an effect, so a phone never starts the 3D import. It follows later width changes.
5. **Gestures don't fight the page.** Orbit: `touch-action: pan-y`; a vertical swipe scrolls the page, a horizontal drag turns the helix, a tap opens Inspect at the front rung. Inspect: `touch-action: none`; horizontal drag turns, vertical drag and the wheel move up and down the grades. No pitch drag on the 2D helix (it would steal vertical swipes for little gain).
6. **Readable drawing.** Strands are round-capped pillar-colour lines (front 6 px, back 4 px at 45%), solid up to the climber's reach and a thin neutral line above it. Lit styles are indigo dots, mastered ones carry a white tick, locked ones are small hollow rings. Lit links are thin indigo lines. The helix is stretched horizontally to about 56% of the stage width so strands separate at 390 px.
7. **Day one reads as an invitation, not a broken sketch.** The three starting rungs fill the stage (as the 3D camera did), drawn as solid pillar-colour lines at half strength with hollow rings in pillar colour at V0–V2, never dashed. The hint wraps to two lines instead of truncating.
8. **Motion is rAF on refs only**, no CSS or WAAPI animation (reduced-motion profile test asserts zero `document.getAnimations()`). Slow auto-spin in orbit (0.2 rad/s, as 3D) runs only while the helix is on screen and the tab is visible; under reduced motion frames are drawn on demand.
9. **Every helix control is at least 44 px tall** on phones: pillar pills, Inspect, signature callouts, Inspect pillar switcher, rung scrub ticks, node chips, Back, 3D. No helix copy uses `truncate` where a phone could cut it: archetype heading, day-one hint and rung readout wrap.

## Done means

- At 390×844 with CPU ×4, tapping You shows no long task over 50 ms (signed in, signed out, day one) and no script containing `WebGLRenderer` is downloaded until "3D" is tapped.
- Desktop (1920×1080) still draws the 3D helix.
- Unit tests, `profile*.spec.ts` and `mastery-helix.spec.ts` pass on an isolated Playwright config (free ports, `reuseExistingServer: false`).
- Checked by hand at 390 px and desktop like a climber, with screenshots.

## Out of scope

Profile layout outside the helix (phone layout session), router and tab bar (nav-speed session), the 3D renderer's internals, the model and its data feed.
