# Checkpoint 02: MAP and wall sheet (read-only)

URL: https://vektclimb.dailylab.workers.dev (deployed with `npm run deploy`; this account has no preview URLs)

Live check: `curl https://vektclimb.dailylab.workers.dev/api/gyms/sst` returns 25 walls and 319 climbs (104 KB raw, 14 KB compressed), `Cache-Control: public, max-age=60`. `/api/gyms/sst/state` returns `{"layers":[],"asOf":…}`. `/api/gyms/nope` returns 404 `{"error":"gym_not_found"}`.

## What shipped

- **API** (`apps/worker/src/routes/gym.ts`): `GET /api/gyms/:slug` returns the gym (slug, name, config), every wall (polyline, labelAt, stored `iso` geometry, a server-built `prism`, current set id/status/start/fresh progress) and the current set's climbs sorted by wall then `spatialIndex`. A wall with no live set reads `stripped`. `GET /api/gyms/:slug/state` returns no layers until the territory engine lands. The slug is validated with zod (bad slug → 400); unknown slug → 404 JSON. Contracts live in `packages/shared/src/api.ts`.
- **Prism geometry** (`packages/geometry/src/prism.ts`): each Plastic outline is simplified and extruded into an isometric block: visible side faces only (outward normal toward the viewer), sorted back to front, each with a lit/shade value; a cap at wall height; the footprint. Built at request time; the client only renders.
- **MAP** (`apps/web/src/map/GymMap.tsx`, `IsoWall.tsx`): the SST floor as a dithered slab with a 40-unit plan grid and crosshair registration marks at its corners. Walls are opaque blocks with hairline ink edges, a paper cap, and Bayer-dithered faces (lit side light, shaded side denser; neutral density because no one holds anything yet). Climbs are hold-color ticks on the face in spatial order; climbs outside the selected tier drop to hairline ticks and walls with nothing in the tier recede. Callouts are dimension-style leader lines with a paper knockout: `NAME // —` (or `FRESH SET` / `STRIPPED`) on desktop, two-character keys (`14`, `PO`) on phones until you zoom in. A mono readout gives the plan coordinate under the view center and the scale; `FIT` returns to the whole floor.
- **Gestures**: one-finger pan, two-finger pinch, wheel/trackpad zoom around the cursor, 6 px tap slop. During a gesture the layers move by CSS transform only; the SVG redraws once when it ends.
- **Selection**: tapping a wall (or its callout, or Enter on the focused wall) lifts a copy 6 px up the iso Z axis with a hard 4 px ink shadow and washes the rest of the map to 30 % ink. GSAP with the house spring (k 1000, c 42), 290 ms; all compositor-only. If the sheet would cover the wall, the map springs it into view. Reduced motion: no transforms; the lift and the wash cross-fade in 150 ms.
- **Wall sheet** (`WallSheet.tsx`): Motion drawer, bottom sheet on phones (drag the header down to close) and a 440 px right panel on desktop; Escape or tapping empty map closes it. Wall name, set date, climb and tier counts, the tier's control bar as dither density (empty: `NO HOLDER YET`), the holder box (`—`), climbs as `Chip`s in spatial order (ungraded `V?` chips have a dashed edge), and the action dock: `LOG` with the tapped count, disabled, with a note that logging opens with sign-in.
- **Tier selector**: BASE / CORE / PRIME / APEX switch with band and climb count; defaults to BASE.
- **States**: loading (`PLOTTING SST // ISO 30°` with a plotter rule sweeping the grid), error (`SIGNAL LOST // RETRY` with a RETRY button), empty (`NO WALLS YET // SST`).
- **Task 7 carry-overs**: unit tests for `nextChipState`, haptic no-op without `navigator.vibrate`, click setting falling back to off when localStorage throws, LogButton disabled at 0; trailing slashes normalised in `themeForPath` and tab active state; e2e assertion that reduced motion removes the press compression.

## Performance

Playwright, Chromium, 4× CPU throttle: the wall lift runs 218–234 ms with average main-thread work of 1.3–1.6 ms per frame (rAF to the next task, so style + layout + paint), on both 390×844 and 1920×1080.

## Known gaps

- No territory yet: every wall shows neutral density, `—` readouts and no holder. Pooled thin-tier regions (spec §5.4) are not drawn as merged shapes until layers exist.
- The tier defaults to BASE for everyone until sign-in places players.
- Phones open at 1.5× the whole-floor fit, so the far left (Zone 16/17) and right (Arch) edges start just off screen; `FIT` shows everything. The floor is landscape, so a portrait phone still has paper above and below it.
- Pins come from the stored `iso_geometry_json` (built at height 40), so the prism uses the same height; overhang lean is not modelled (Plastic has no wall-type data).
- JS bundle is 578 kB (193 kB gzip), up from 470 kB, mostly GSAP; no code splitting yet.
- The e2e suite serves the real SST payload from `apps/web/e2e/fixtures/sst-gym.json` (regenerate with `npx tsx tools/gym-fixture.ts`); it does not hit the worker.

## Screenshots

`docs/checkpoints/shots/` (regenerate with `SHOTS=1 npx playwright test map-shots`):

- 02-map-default-390x844.png, 02-map-default-1920x1080.png
- 02-map-sheet-390x844.png, 02-map-sheet-1920x1080.png
- 02-map-loading-390x844.png, 02-map-loading-1920x1080.png
- 02-map-error-390x844.png, 02-map-error-1920x1080.png
