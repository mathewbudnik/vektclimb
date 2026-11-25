# MAP: Plastic floor plan and hover highlight — design

Status: approved by the owner on 2026-11-22 (mockup `std-phones.html` in the brainstorm companion).

## Intent

The MAP should look solid and read like the real gym, and it should work the same way for any gym Plastic maps. Earlier sketches modelled each wall in 3D (leaning overhangs, a see-through "X-ray" mode, a hand-built arch and bowl). The owner turned these down because they would need hand-tuning for every gym and still didn't look right. Instead, MAP keeps the standard solid walls it already has and adds the detail Plastic already draws: the floor zone in front of each wall. It also adds a clear highlight when you point at a wall.

## Goals

- **Floor zones:** draw each wall's Plastic floor zone flat on the floor under the walls, in neutral ink, as part of the base drawing.
- **Hover highlight:** with a mouse, the wall under the pointer and its floor zone highlight, and everything else steps back. This works whether you point at the wall or at its zone.
- **Tapping a zone:** tapping or clicking a floor zone selects its wall, exactly like tapping the wall (lift, sheet).
- **Data pipeline:** zones come from Plastic data (captured once, read-only), are stored per wall, and are served in the gym payload. A wall with no zone still works.

## Non-goals

- No per-gym 3D modelling: no overhang lean, no arch or bowl shapes, no X-ray transparency.
- No ownership colours on the floor. The owner found blue and vermilion floor overlays strange. Ownership stays on the wall faces as today, and in the sheet text.
- No new climb marker. The hold-colour tick stays as it is (see Open items).
- No crew-replay changes. That work is in flight in another session (uncommitted `apps/web/src/replay/`).
- No MAP chrome restyle (tier tabs, title, readout, crosshairs). That belongs to the separate visual-language pass.

## Anti-goals

- Anything that only looks right for SST.
- Floor fills that compete with the walls. The zones are quiet context, never louder than a wall face.
- The named AI design tells (memory `vekt-avoid-ai-design-tells`): no new chips, boxes, mono labels or `//`.

## Approaches considered

1. **Per-wall 3D from Plastic's foot and top lines.** This gave real overhangs, but the data is ambiguous (padding versus overhang). It needed special cases for the arch and bowl, and broke the generic-gym goal. Rejected by the owner.
2. **Flat plan (Plastic's 2D drawing, restyled).** Simple and generic, but it lost the solid 3D walls the owner liked. Rejected by the owner.
3. **Standard solid walls plus Plastic floor zones (chosen).** It keeps today's extruded walls, which are already generic, and adds one flat polygon per wall from Plastic. Hover and tap reuse the existing selection path.

## Design

- **Data.** Each wall gets an optional `zone`: a closed polygon of plan points (in the same frame as `polyline`), or `null`. For SST, it comes from `data/snapshots/sst-2026-11-22.zones.json`, keyed by Plastic wall `sourceId`. This is Plastic's light fill `rgb(231,237,243)`, captured read-only and fitted to the snapshot frame. 23 of 25 walls have a zone; Zone 7 and Zone 13 have none.
- **Storage.** A new nullable `walls.zone_json` column. Because SST already has ascents, the seed can't be re-run, so zones load through a separate idempotent update (`UPDATE walls SET zone_json = … WHERE gym_id = … AND source_id = …`). The seed also writes `zone_json` when a snapshot has zones, so a fresh gym gets them in one step.
- **Payload.** `GymWall.zone: Pt[] | null` is plan points. The client projects them, the same way it already projects the floor grid. Older payloads without the field parse as `null`.
- **Drawing (base layer).** The order is floor grid, then all zones, then walls. A zone is filled with `map-ink-1` dither and has a hairline `var(--hair-strong)` edge with a non-scaling stroke. Zones are not drawn in the lift or shadow layers.
- **Hover (mouse only, never touch, never TV).** The existing `hoverId` also goes to the zone layer and the walls. The hovered wall's faces step up two dither levels and its zone fill goes to `map-ink-3`. Other walls and zones drop to 45% opacity, faded over 150 ms (instant with reduced motion). Selection, meaning the lift, the wash and the sheet, still wins: while a wall is selected, hover changes nothing.
- **Hit testing.** A zone carries `data-wall-id` of its wall, so the existing pointer and keyboard handlers treat it as that wall. Zones aren't in the tab order; the wall stays the focus target.

## Constraints

- Plastic access is read-only. Never call Plastic's GraphQL. Zone capture follows the snapshot capture procedure (the DOM read of `.map-transformer-element svg polyline`).
- Commit only when the owner asks. Migrations follow the existing drizzle and wrangler flow. Another session's uncommitted `0007_crew_replay.sql` exists, so this migration is numbered after it.

## Open items

- **Climb marker.** The owner wants something better than the vertical hold-colour tick. The tick stays as a placeholder, and the redesign is a separate design task.
- **Ownership display.** If the walls' cobalt faces aren't enough to show who holds what, revisit this in the visual-language pass. It shouldn't go back on the floor.
- **Zone capture for other gyms.** Add a capture step when the next gym is onboarded (same DOM read, add the light polygon).
