# The bar

A flow is shippable when every screen in it passes all of these. Each line can be checked, either in the browser or by a test.

## Works
- [ ] **No console errors** while clicking through. A 401 when signed out is expected.
- [ ] **The main path works end to end, locally.** It uses the real SST data from the local worker and D1 seed, not just mocks.
- [ ] **Every state is designed:**
  - loading
  - empty
  - error, with a retry
  - offline (queued, then synced)
  - signed out
- [ ] **Back and close return to where you were.** Nothing traps the user.
- [ ] **No layout shift** when data arrives.

## Looks (DESIGN.md)
- [ ] It works at **390×844** and at **desktop width (1280+)**:
  - no clipped text
  - no horizontal scroll
  - nothing hidden under the tab bar
- [ ] **Matches its model screen** (formula table in `docs/reset-2026-11-24.md`): header position, what's bold, alignment and spacing, side by side.
- [ ] **Text rules:**
  - Chivo
  - sentence case
  - no `//` separators
  - no spaced uppercase mono labels
  - no narrated two-beat headlines
- [ ] **Colours** are tokens or the documented division and helix palettes, with no stray hex values. Indigo means yours; red means rivals.
- [ ] **Type is 12 px or larger.** Numbers use tabular figures.
- [ ] **Icons are Phosphor duotone placeholders**, all from one set.

## Feels
- [ ] **Tap targets are at least 44 px.** Press feedback on every tap.
- [ ] **Reduced motion works:** no motion is needed to understand the screen.
- [ ] **Celebrations follow Duolingo's lesson-complete pattern:** what you earned, then continue.

## Accessible
- [ ] Buttons and inputs have **labels**. **Focus order** is sensible. Text **contrast** is at least 4.5:1.

## Pinned
- [ ] An **e2e spec covers the main path** and the states above at both viewports.
