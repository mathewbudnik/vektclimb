# CLAUDE.md // VEKT Project Directives & Art Pipeline

## Project Overview
**VEKT** is a real-world territory-control bouldering game on commercial gym walls (pilot at Momentum Silver Street [SST], Houston) built on Plastic setter route data.
- **Frontend**: Vite + React 19 + TanStack Router + Tailwind CSS (`apps/web`)
- **Backend / Storage**: Cloudflare Workers + D1 (`apps/worker`)
- **Shared Schemas**: TypeScript packages in `packages/shared/`

---

## Art & Design Pipeline (Antigravity & Nano Banana)

**Antigravity** is the **Art Lead**, generating production-grade Swiss Architectural / Bauhaus Tangram artwork using **Nano Banana**.

### 1. Available Sprites & Assets
All generated production art assets are deployed to:
`apps/web/public/assets/sprites/`

In your React components, reference them directly by root URL (served by Vite):
```tsx
// Example: Tiers in TierSelector.tsx
<img src="/assets/sprites/domain_tokens/transparent/tier_01_base.png" alt="Base" className="size-6 object-contain" />
```

Available asset suites in `apps/web/public/assets/sprites/`:
1. **`domain_tokens/`** (and `/domain_tokens/transparent/`):
   - **Tiers**: `tier_01_base.png`, `tier_02_core.png`, `tier_03_prime.png`, `tier_04_apex.png`
   - **Styles**: `style_01_slab.png`, `style_02_crimp.png`, `style_03_overhang.png`, `style_04_compression.png`, `style_05_dynamic.png`
   - **Territory States**: `state_01_held.png`, `state_02_contested.png`, `state_03_fading.png`
2. **`ui_minimal/`** (and `/ui_minimal/transparent/`):
   - `01_map_cube.png`, `02_send_velocity_arrow.png`, `03_close_geometric_x.png`, `04_toggle_slider_switch.png`, `05_profile_totem.png`, `06_add_tangram_plus.png`, `07_filter_horizontal_faders.png`, `08_menu_monolith_louvers.png`, `09_search_orthogonal_reticle.png`, `10_stats_elevation_bars.png`, `11_anchor_ring_prism.png`, `12_compass_facet_star.png`
3. **`v_progression/`**:
   - Plywood wedge markers for grades `V0` through `V10+`.

Full documentation of all existing assets is in:
`docs/ART_ASSET_MANIFEST.md`

### 2. Requesting New Artwork from Antigravity
When you build a component that needs new bespoke art (e.g. empty states, achievement stamps, crew heraldry, reaction tokens):
- **DO NOT** hand-code crude SVG polygon paths or settle for flat text boxes.
- Log the request in **`docs/ART_REQUESTS.md`** following the template:
  - Target component & screen
  - Semantic meaning to the climber
  - Visual theme (Paper `#F4F3EE` vs Obsidian `#14171A`)
  - Format (e.g. 256×256 transparent PNG sprite or 600×400 hero illustration)
- Prompt the user to switch to Antigravity to run the generation with Nano Banana.

---

## Verification rule (owner, 2026-11-23)

Nothing is "done" until it has been checked the way a user would use it, with a screenshot as proof.

- **Every stage that produces something you can see** (an app screen, a flow, a canvas board, an artifact): open it in a browser, click through it exactly as a climber would, and check the console for errors.
  - Local app (Vite dev server): use the built-in browser pane (`preview_start` from `.claude/launch.json`).
  - claude.ai artifacts and the identity canvas: use Claude in Chrome. The owner's rule counts as asking to verify, so it overrides any artifact type's "don't verify unless asked".
  - Mobile layouts: check at phone width (390 px) as well as desktop.
- **Proof before claiming done.** Send at least one screenshot (SendUserFile) of the checked state with the closing message. For interactive pieces, screenshot the end state after clicking through, not just the first frame.
- **If it can't be checked** (no browser, page won't load, sign-in needed), say plainly "not verified" and why. Never imply it was checked.
- Fix what the check finds before handing over, then re-check.
