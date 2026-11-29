# VEKT v2 Implementation Handoff (Ready for Execution)

> **2026-11-29:** dark-first is dropped (owner: paper with the dot grid). The map section is superseded by docs/superpowers/specs/2026-11-29-map-gaps-design.md.

> **Audience:** Autonomous / Claw coding agents continuing **Sprint 2 → Sprint 4** on `/Users/mathewbudnik/vektclimb`.  
> **Source of Truth Visuals:** [docs/screenshots/v2-mockups/](./screenshots/v2-mockups/) (`map-crew-full-pad.png`, `map-individual-full-pad.png`, `crew-screen-roster.png`, `send-solo-helix-triad.png`).  
> **Exact Map Geometry:** [sst-pad-geometry.json](./superpowers/specs/sst-pad-geometry.json).  
> **Live Pre-Prod Interactive Reference (if daemon running):** `http://127.0.0.1:4190/mockups`.

---

## 1. Current Repository State (Sprint 1 Complete)

### Already Landed in Working Tree (`pilot` branch)
- **Sprint 1 + Direction-A Icons (`apps/web/src/`):**
  - `styles/tokens.css`: Tactile `.vekt-cta` (3px Duolingo lip), `.vekt-chip` (`min-h-11`), semantic tokens.
  - `design/icons.tsx`, `design/identityCatalog.ts`, `design/useLoadout.ts`, `design/PlayerCard.tsx`: 12 faceted glyphs + 8–9 starter climbing emblems (`crimper`, `dyno`, `slab`, `roof`, `jug`, `anchor`, `crux`, `chalk`).
  - `map/IsoWall.tsx`, `map/print.tsx`, `map/areaPlacement.ts`, `map/TierSelector.tsx`: Isometric halftone prism walls (`MAP_VIEW = Math.PI / 4`, `GRID = 40`).
  - `screens/Crew.tsx`, `log/TickMoment.tsx`: Strava Club skeleton (`Overview | Roster | Walls | Activity`), Weekly Crew Quest, `Roster` emblem wells.

### Preserved Contracts (NEVER Break)
- **E2E Selectors (`docs/DESIGN_HANDOFF.md`):** Preserve `data-climb-grade`, `data-state`, `data-hold-dot`, `data-segment-duel`, `data-crew-quest`, `data-crew-name`, `data-invite-code`, `data-crew-score`, `data-roster`, `data-held-walls`, `data-feed`, `data-feed-item`, `data-reaction`, `data-wall-id`, `data-zone-of`, `data-area-id`.
- **Naming:** Keep `Rank 7 / Floor 7` named **`Terranova`** (`Moravský Kras, CZ`, `#FF4E2A`).
- **Port Guard:** Do **NOT** use Vite/Playwright default port `4173` (owned by sibling worktree `.claude/worktrees/loop`). Use isolated port `4183` / isolated config when running Playwright locally.
- **Node/Toolchain Note:** If `node` / `npm` aren't in default shell `PATH`, export `/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/v24.14.0/bin:$PATH` (project uses `npm run` / `npx`, not `pnpm`).
- **Safety:** Never push/merge/deploy or hit remote D1/Plastic/Kaya endpoints without explicit owner approval. Commit only when asked.

---

## 2. Owner-Approved Design Spec (Mockups v1–v16)

All four target views in `docs/screenshots/v2-mockups/` have been reviewed and signed off by the owner:

1. **Surface & Plinth System (Dark-First Blueprint):**
   - Canvas: **Aubergine Matte** `#171326` (`--canvas-bg`), elevated tiles `#211B38` (`--tile-bg`), primary ink `#F4F3EE`, muted ink `rgba(244,243,238,0.68)`, hairline `rgba(195,168,255,0.16)` (`strong: 0.34`), crew-accent text `#C3A8FF` (dark) / `#5A00D1` (light).
   - Background texture behind tiles: Subtle isometric blueprint floor grid (same `GRID = 40` diamond/orthogonal language as Silver Street's floor slab), **not** cheesy decorative shapes.
   - **Chamfered 8-Sided Plinths (`.vekt-plinth`):** SVG octagon frame (`points="9,1.5 27,1.5 34.5,9 34.5,27 27,34.5 9,34.5 1.5,27 1.5,9"`) with inner dashed target ring behind `DivisionCrest` V-Wings and key emblems (`plinthBg: #12101C`, `plinthEdge: #C3A8FF`).

2. **Map Screen (`Crew Map` vs `Individual Map` + Full Pad + 4-Tier Gradient Merge):**
   - **Strict Mode Separation:** Top toggle `Crew Map | Individual Map` (never mix rival crew noise into solo individual maps).
   - **4-Tier Risograph Halftone Contest Blend:** Competing actors/crews blend smoothly edge-to-edge on the isometric prism faces & caps AND across the floor pad perimeter across 4 stages:
     - `Low (20%)`: challenger emerging on trailing wall end
     - `Mid (50%)`: deadlocked 50/50 smooth center fade
     - `High (80%)`: challenger dominating before flip
     - `Taken Over (100%)`: clean single-actor ownership
   - **Full Pad Fill + Unified Vector Overhang Lips (`sst-pad-geometry.json`):**
     - Pad color fills all the way to Silver Street's real outer pad boundary (`regionPadsPlan`), colored via solid owner tint or linear horizontal contest gradient.
     - **Shared Corridor Fix (`Portside` `sst-r4503` vs `Arch` `sst-r4488`):** Fill both polygons up to the shared aisle midline (`[674.0, 93.0]` → `[672.5, 231.0]`), but stroke **only** their exterior Silver Street edges (`sharedCorridorExteriorStrokesPlan`) so no phantom dividing line or double-border overlap appears down the open walkway.
     - **Consistent Inner Dotted Overhang Contour (`overhangLipsPlan`):** Draw ONE unified Paper (`#F4F3EE`, `stroke-opacity: 0.52` on dark, `#141414` `0.42` on light, `stroke-dasharray="3.5 3"`, `stroke-linecap="round"`) outer overhang lip per climbing island—**never** stroke individual overlapping `w.zone` polygons with internal cross-seams or vary overhang dot colors by crew.
     - **Zero Bleed Behind Walls:** Perimeter closures trace wall bases tightly (`Zones 13–18` anchored cleanly at `[94.5, 252.0]`/`[94.5, 307.8]` on top-left and `[704.0, 510.0]`→`[704.0, 542.0]`→`[678.0, 542.0]` at `Zone 13`; `Zones 4–5` flush to right gym wall `[912.9, 274.6]` & `[912.3, 577.5]`).
   - **Interactive Zone Stats Inspection:** Clicking any region pie badge (`data-pick-reg` / area marker) selects it (dashed Citron `#E5D849` ring) and updates the live **Selected Zone Stats** readout (`pts` breakdown + exact sends/points needed to flip or lock).

3. **Crew Screen Cohesion (`crew-screen-roster.png`):**
   - Full-bleed geometric `BannerArtwork` header with inline `Banner` theme picker (`Thermal`, `Cobalt Surf`, `Glacier Mint`, `Solar Flare`, `Blossom Dusk`, `Terracotta`), seat summary (`4 / 8 climbers`), invite code chip, and non-duplicated underlined sub-tabs (`Overview | Roster | Walls | Activity | Banner`).
   - Clean `Roster` rows: **Single chamfered V-Wing `DivisionCrest` plinth** per climber row (`Mat`, `Ada`, `Bo`, `Cy`), floor rank + title subtitle, walls & veks right-aligned — zero square letter-box clutter.
   - Move personal `<PlayerCard />` + `<CardCustomizer />` from `Crew.tsx` to `Profile.tsx` (`You` tab).

4. **Send Screen (`TickMoment`) + Live Mastery Helix Triad (`send-solo-helix-triad.png`):**
   - Three cohesive payoff states without generic boxed wrappers (`Unboxed`):
     1. `Crew Wall Flip` (full iso wall claim hero + points/XP/streak delta)
     2. `Crew Contested Push` (live merged contest progress wall + overtake readout)
     3. `Individual Solo + Live Helix Triad`
   - **VEKT Color Theory Triad on `MasteryHelix` (`apps/web/src/profile/helix/model.ts`):**
     - **Terrain:** Indigo `#6F00FF` (UI highlight `#C3A8FF`, shade `#4E00B8`)
     - **Holds:** Citron `#E5D849` (shade `#B8AC32`)
     - **Movement:** Coral `#F15060` (shade `#C43A48`)
   - Interactive 10-rung vertical helix (`V0`–`V8+` matching real `RUNG_SPECS`, `SENDS_PER_LEVEL = 5`) highlighting the active Paper-framed rung as sends increment (`+ Send Next Grade ->` advances `V4` → `V5` etc.) alongside 5-pip skill bars (`Overhang 5/5`, `Sloper 4/5`, `Toe hook 5/5`, or `Prow / Volume / Compression` at `V6`, etc.).

---

## 3. Execution Roadmap for Claw Agents (Sprints 2 → 4)

### Sprint 2 — Surface Tokens, Helix Triad & Profile Card Home
1. **`apps/web/src/styles/tokens.css` & dark-first theme vars:**
   - Wire Aubergine Matte surface tokens (`#171326` canvas, `#211B38` tile, `#F4F3EE` ink, `#C3A8FF` accents, chamfered `.vekt-plinth` utility classes). Preserve daylight fallback tokens where needed for tests.
   - Add subtle isometric blueprint grid background pattern (matching Silver Street `GRID = 40` geometry).
2. **`apps/web/src/profile/helix/model.ts` + `MasteryHelix.tsx` + `HelixOverlay.tsx`:**
   - Update `PILLAR_COLOR`, `PILLAR_SHADE`, and `PILLAR_UI_COLOR` to the approved VEKT Triad (`terrain: '#6F00FF'` / ui `'#C3A8FF'`, `holds: '#E5D849'`, `movement: '#F15060'`).
   - Update corresponding unit assertion in `apps/web/src/profile/helix/model.test.ts` (around line 148).
   - Ensure active rung highlight ring + live rung-step transitions work smoothly in `HelixOverlay` and `TickMoment`.
3. **`apps/web/src/screens/Profile.tsx` & `apps/web/src/screens/Crew.tsx`:**
   - Relocate personal `<PlayerCard />` / `<CardCustomizer />` onto `Profile.tsx` (`You` tab).
   - Clean up `Crew.tsx` to Strava Club `BannerArtwork` header + `Banner` tab picker + single `.vekt-plinth` `DivisionCrest` per `Roster` row while preserving `[data-crew-quest]`, `[data-roster]`, `[data-held-walls]`, `[data-feed]`, `[data-reaction]`.

### Sprint 3 — Separate Crew/Solo Maps, 4-Tier Halftone Blend & Full-Pad Floor Geometry
1. **Separate `Crew | Individual` Map Toggle (`apps/web/src/map/` & `TierSelector.tsx` / `GymMap.tsx`):**
   - Enforce clean separation of Crew territory vs Individual solo logbook map layers (zero rival crew clutter in Individual view).
2. **4-Tier Risograph Gradient Blend (`apps/web/src/map/print.tsx` & `IsoWall.tsx`):**
   - Implement horizontal user-space gradient stops (`lo` / `hi` ratios at `20% / 50% / 80% / 100%`) over halftone dot patterns on prism walls + caps + pads.
3. **Full-Pad Fill + Vector Overhang Lips (`apps/web/src/map/FloorZones.tsx` & `GymMap.tsx`):**
   - Integrate `regionPadsPlan`, `sharedCorridorExteriorStrokesPlan`, and `overhangLipsPlan` from `docs/superpowers/specs/sst-pad-geometry.json` into Silver Street map floor rendering.
   - Render unified Paper/Ink dotted overhang lips (`stroke-dasharray="3.5 3"`), zero internal cross-seams, and clean exterior-only corridor borders for `Portside` + `Arch`.
4. **Interactive Zone Stats Panel (`apps/web/src/map/AreaMarkers.tsx` & `GymSheet.tsx`):**
   - Clicking any region pie badge focuses it with a dashed Citron ring and displays exact points/gap telemetry.

### Sprint 4 — Send Payoff (`TickMoment.tsx`) + End-to-End Verification
1. **`apps/web/src/log/TickMoment.tsx`:**
   - Upgrade payoff hero to unboxed isometric halftone wall + Crew Flip / Contested Push / Solo Helix Triad live rung evolution card, preserving `.vekt-cta` `Continue` button and reduced-motion guards.
2. **Full Verification Suite (must run cleanly after final edits):**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/v24.14.0/bin:$PATH"
   npm run typecheck
   npx vitest run
   npm run build
   ```
   - Run Playwright suites (`crew`, `division-ranks`, `log`, `stack`, `map`, `profile`, `mastery-helix`) using an isolated port (`4183`, never `4173`), inspect desktop (`1400px`) + mobile (`390px`) screenshots directly in the browser/Playwright before marking complete per `CLAUDE.md` verification rule.
