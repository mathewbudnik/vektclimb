# Checkpoint 09: STACK

Not deployed (per controller). Run locally: `npm run build -w apps/web && npm run preview -w apps/web`, open `/stack`.

## What shipped

- **STACK screen** (`apps/web/src/screens/Stack.tsx`, `stack/Planes.tsx`, `stack/model.ts`): four exploded iso planes, BASE at the bottom to APEX on top, each drawn from the gym footprint (floor diamond, slab edge, wall outlines in thin ink). Geometry comes from `@vekt/geometry` `isoProject` and the gym payload only.
- **Focus and fan**: the player's own tier is preselected (BASE when signed out). Tapping a plane or its label focuses it (`aria-current`); planes above rise and those below sink on Y with a small sideways drift (the Z of the fan), GSAP with the house spring, first paint fans open from a collapsed stack. Reduced motion: no travel, 150 ms cross-fade.
- **Territory on the focused plane**: a dithered band along each held wall, vermilion for the player's walls at `heldPct` density, ink for others, cobalt overprint for CONTESTED, dashed outline for FADING. Live: planes and numeral follow `useGymLive` diffs.
- **Numeral**: best `heldPct` among layers the player holds in their tier, with `SECTOR NN` (count held). Signed in holding nothing: `00` / `SECTOR 00`. Signed out: no numeral, `SIGN IN TO HOLD A SECTOR` linking to `/onboarding`.
- **Position bar**: four-segment hairline dither strip; the player's tier segment fills vermilion to their control %.
- **Readout**: `TIER // HELD nn · CONTESTED nn · FADING nn` for the focused tier.
- No glow, blur, gradients or cards. Dither is SVG `<pattern>` tiles only.

## Tests

- `apps/web/e2e/stack.spec.ts`: 4 planes, tap CORE focuses, no blur/shadow in computed styles, numeral and SECTOR, live diff updates them, `00` state, signed out, reduced motion.
- `apps/web/src/stack/model.test.ts`: sectorOf, tierTally, pad2.

## Screenshots (`docs/checkpoints/shots/`, mocked data)

`09-stack-signed-in-*`, `09-stack-signed-out-*`, `09-stack-core-focused-*` at 390x844 and 1920x1080. Regenerate: `SHOTS=1 npx playwright test stack-shots`.

## Known gaps

- Region-unit layers colour every wall of the region identically (a region layer has one holder).
- The numeral is for the player's own tier; focusing another tier changes the planes and the tally line, not the numeral.
- Added `@vekt/geometry` to apps/web dependencies (it already resolved through workspace hoisting).
