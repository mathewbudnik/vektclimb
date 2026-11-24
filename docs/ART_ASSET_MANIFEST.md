# VEKT // Art Asset Manifest for Web UI

All production art assets generated with **Nano Banana** are deployed in `apps/web/public/assets/sprites/` and served at root path `/assets/sprites/...`. Both solid archival cream (`#F4F3EE`) and transparent RGBA variants are available.

---

## 1. Domain Tokens (Tiers, Styles, Territory States)
Folder: `/assets/sprites/domain_tokens/` (and `/transparent/` for alpha backgrounds)

| Asset Path | Component Placement | Semantic Purpose |
| :--- | :--- | :--- |
| `/assets/sprites/domain_tokens/tier_01_base.png` | `src/map/TierSelector.tsx` | `BASE` Tier (V0–V2) — Bedrock foundation plinth |
| `/assets/sprites/domain_tokens/tier_02_core.png` | `src/map/TierSelector.tsx` | `CORE` Tier (V3–V4) — Ascending cobalt twin-steps |
| `/assets/sprites/domain_tokens/tier_03_prime.png` | `src/map/TierSelector.tsx` | `PRIME` Tier (V5–V7) — Vermilion triad chevron |
| `/assets/sprites/domain_tokens/tier_04_apex.png` | `src/map/TierSelector.tsx` | `APEX` Tier (V8+) — Obsidian & ochre diamond pinnacle |
| `/assets/sprites/domain_tokens/style_01_slab.png` | `src/profile/Ribbon.tsx`, Climb Cards | `SLAB` — 30° friction slope with contour lines |
| `/assets/sprites/domain_tokens/style_02_crimp.png` | `src/profile/Ribbon.tsx`, Climb Cards | `CRIMP` — Micro-ledge with vertical tension vector |
| `/assets/sprites/domain_tokens/style_03_overhang.png` | `src/profile/Ribbon.tsx`, Climb Cards | `OVERHANG` — Acute inverted roof triangle |
| `/assets/sprites/domain_tokens/style_04_compression.png` | `src/profile/Ribbon.tsx`, Climb Cards | `COMPRESSION` — Dual opposing vice wedges (`><`) |
| `/assets/sprites/domain_tokens/style_05_dynamic.png` | `src/profile/Ribbon.tsx`, Climb Cards | `DYNAMIC` — Kinetic projectile dart shard |
| `/assets/sprites/domain_tokens/state_01_held.png` | `src/screens/Stack.tsx`, `WallSheet.tsx` | `HELD` — Fortified territory citadel banner |
| `/assets/sprites/domain_tokens/state_02_contested.png` | `src/screens/Stack.tsx`, `WallSheet.tsx` | `CONTESTED` — High-voltage hazard zebra chevrons |
| `/assets/sprites/domain_tokens/state_03_fading.png` | `src/screens/Stack.tsx`, `WallSheet.tsx` | `FADING` — Slate monolith dissolving into dither |

---

## 2. Minimalist UI Icon Sprites
Folder: `/assets/sprites/ui_minimal/` (and `/transparent/`)

| Asset Path | Component Placement | Semantic Purpose |
| :--- | :--- | :--- |
| `/assets/sprites/ui_minimal/01_map_cube.png` | `src/design/TabBar.tsx` (`/`) | `MAP` tab icon — Axonometric wireframe hex cube |
| `/assets/sprites/ui_minimal/02_send_velocity_arrow.png` | `src/design/LogButton.tsx` | `SEND` button — Forward velocity chevron arrow |
| `/assets/sprites/ui_minimal/03_close_geometric_x.png` | `src/map/WallSheet.tsx`, Modals | `CLOSE` button — Bauhaus interlocking 'X' cross |
| `/assets/sprites/ui_minimal/04_toggle_slider_switch.png` | `src/design/Chip.tsx`, View toggles | `TOGGLE` — Capsule track with active puck |
| `/assets/sprites/ui_minimal/05_profile_totem.png` | `src/design/TabBar.tsx` (`/profile`) | `PROFILE` tab icon — Modular tangram totem |
| `/assets/sprites/ui_minimal/06_add_tangram_plus.png` | Header / Actions | `ADD` button — Faceted tangram plus cross |
| `/assets/sprites/ui_minimal/07_filter_horizontal_faders.png`| Filter Modals | `FILTER` — Triple horizontal slider tracks |
| `/assets/sprites/ui_minimal/08_menu_monolith_louvers.png` | Drawer / Menu | `MENU` — Architectural cantilevered slabs |
| `/assets/sprites/ui_minimal/09_search_orthogonal_reticle.png`| Search Bars / GPS Locate | `SEARCH` — Concentric crosshair reticle |
| `/assets/sprites/ui_minimal/10_stats_elevation_bars.png` | `src/screens/Stack.tsx` | `STATS` — Ascending elevation monoliths |
| `/assets/sprites/ui_minimal/11_anchor_ring_prism.png` | Sector Pins / Anchors | `ANCHOR` — Inverted prism & toroid ring |
| `/assets/sprites/ui_minimal/12_compass_facet_star.png` | Map Orientation | `COMPASS` — Faceted 4-point wind rose |

---

## 3. How to Use in React Components

```

---

## 4. VEKT Swiss Modernist Marks & Master Sprites (2026-11-23 Suite)
Folder: `/assets/sprites/vekt_marks/`
Both `.png` (512×512 transparent RGBA) and `.svg` (vector) are deployed, along with `.dark.png` / `.dark.svg` variants for dark mode.

### Stat Marks (UI Stat Row & Cards, 24px–160px)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `ticks_offset_twin` | Total Ticks — Offset twin green seals with check & black foundation seal |
| `grade_staircase_clean` | Grade Marker — 3-tier ascending volume wedge with clean vertical risers (zero-clipping) |
| `fa_alpine_swallowtail` | First Ascent — 60° alpine crag ridge crowned with summit pole and swallowtail flag |
| `veks_gem_triad` | Veks — 3-facet brilliant cut gem with black shadow facet & radiant yellow faces |
| `proof_eye_aicher` | Proof — Otl Aicher 30° green chevrons with center solid black pupil disc |
| `crew_trio_aicher` | Crew — 3 climbers with 30° chamfered shoulders, center indigo leader |
| `fading_sliced_exact` | Fading Wall — Direct stat_wall sibling with pennant in 3 drifting horizontal slices |

### Social Reactions (REQ-002, Crew Feeds & Replays)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `reaction_chalk_hand` | Chalked Hand — Open geometric hand dipped in Seal Green |
| `reaction_fist_bump` | Fist Bump (Power / Burl) — Clenched horizontal fist in Indigo |
| `reaction_fire` | Stoke Fire — Multi-wedge flame in Run Orange |
| `reaction_eyes` | Twin Eyes (Witness / Spectator) — Verified send witness mark |
| `reaction_clap` | Send Clap (Respect) — Meeting geometric hands with impact spark |

### Ranks, Podiums & Movement
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `division_base`, `division_core`, `division_prime`, `division_apex` | 4 Division Crests (Base, Core, Prime, Apex) |
| `podium_gold`, `podium_silver`, `podium_bronze` | Medals — 1 unified ribbon-suspended disc with metal shifts |
| `movement_promote`, `movement_demote` | League Movement — Ascending indigo vs descending red chevrons |

### Badges & Achievements
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `badge_milestone_ticks`, `badge_milestone_streak` | Milestones (Discs) — Circular containers with calm typographic centers |
| `badge_first_pennant` | Firsts (Pennants) — Suspended swallowtail pennant container |
| `badge_feat_shield` | Feats (Shields) — Cantilevered shield with gold trim |

### Crew Crest Heraldry
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `crew_emblem_falcon` | Falcon / Hawk — Aerial predator in Indigo |
| `crew_emblem_carabiner` | Carabiner — Architectural climbing D-ring with gate |
| `crew_emblem_anvil` | Anvil — Heavy forge / raw power |
| `crew_emblem_pine` | Pine Tree — Triple-tier stepped alpine evergreen |
| `crew_emblem_crown` | Board Crown — King of the wall 5-point crown |
| `crew_emblem_compass` | Compass Rose — 4-point faceted wind rose |

### Big Moments (160px–512px Full Screen)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `moment_snag_hero` | Snagged! — 15° Indigo slab sweeping in across black wall, ejecting red sliver |
| `moment_overprint_lost` | Overprinted! — Rival Red slab crushing into territory |
| `moment_run_extended` | Run Extended — Celebratory flame erupting with radiant wings |
| `moment_run_broken` | Run Broken — Flame cleaved into falling geometric slabs |

### Empty States (600×400 Spot Art)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `empty_no_ticks` | No Ticks Yet — Virgin wall panel with dashed hold outlines |
| `empty_no_crew` | Lone Climber — Solitary climber facing imposing brutalist monoliths |
| `empty_no_walls` | No Walls Held — Bare territory flagpole overlooking empty terrain |
| `empty_between_sets` | Between Sets — Wall board with industrial setter tape cross |

### App Level
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `app_icon_512`, `app_icon_dark_512` | 512×512 Master App Icons (Paper & Obsidian) |
| `notification_icon_stencil` | 24×24 Monochrome Stencil for mobile status bars |
tsx
// Example in TierSelector.tsx:
const TIER_ICONS: Record<TierName, string> = {
  BASE: '/assets/sprites/domain_tokens/transparent/tier_01_base.png',
  CORE: '/assets/sprites/domain_tokens/transparent/tier_02_core.png',
  PRIME: '/assets/sprites/domain_tokens/transparent/tier_03_prime.png',
  APEX: '/assets/sprites/domain_tokens/transparent/tier_04_apex.png',
};

<img src={TIER_ICONS[t]} alt="" className="size-6 object-contain" />
```

---

## 4. VEKT Swiss Modernist Marks & Master Sprites (2026-11-23 Suite)
Folder: `/assets/sprites/vekt_marks/`
Both `.png` (512×512 transparent RGBA) and `.svg` (vector) are deployed, along with `.dark.png` / `.dark.svg` variants for dark mode.

### Stat Marks (UI Stat Row & Cards, 24px–160px)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `ticks_offset_twin` | Total Ticks — Offset twin green seals with check & black foundation seal |
| `grade_staircase_clean` | Grade Marker — 3-tier ascending volume wedge with clean vertical risers (zero-clipping) |
| `fa_alpine_swallowtail` | First Ascent — 60° alpine crag ridge crowned with summit pole and swallowtail flag |
| `veks_gem_triad` | Veks — 3-facet brilliant cut gem with black shadow facet & radiant yellow faces |
| `proof_eye_aicher` | Proof — Otl Aicher 30° green chevrons with center solid black pupil disc |
| `crew_trio_aicher` | Crew — 3 climbers with 30° chamfered shoulders, center indigo leader |
| `fading_sliced_exact` | Fading Wall — Direct stat_wall sibling with pennant in 3 drifting horizontal slices |

### Social Reactions (REQ-002, Crew Feeds & Replays)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `reaction_chalk_hand` | Chalked Hand — Open geometric hand dipped in Seal Green |
| `reaction_fist_bump` | Fist Bump (Power / Burl) — Clenched horizontal fist in Indigo |
| `reaction_fire` | Stoke Fire — Multi-wedge flame in Run Orange |
| `reaction_eyes` | Twin Eyes (Witness / Spectator) — Verified send witness mark |
| `reaction_clap` | Send Clap (Respect) — Meeting geometric hands with impact spark |

### Ranks, Podiums & Movement
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `division_base`, `division_core`, `division_prime`, `division_apex` | 4 Division Crests (Base, Core, Prime, Apex) |
| `podium_gold`, `podium_silver`, `podium_bronze` | Medals — 1 unified ribbon-suspended disc with metal shifts |
| `movement_promote`, `movement_demote` | League Movement — Ascending indigo vs descending red chevrons |

### Badges & Achievements
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `badge_milestone_ticks`, `badge_milestone_streak` | Milestones (Discs) — Circular containers with calm typographic centers |
| `badge_first_pennant` | Firsts (Pennants) — Suspended swallowtail pennant container |
| `badge_feat_shield` | Feats (Shields) — Cantilevered shield with gold trim |

### Crew Crest Heraldry
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `crew_emblem_falcon` | Falcon / Hawk — Aerial predator in Indigo |
| `crew_emblem_carabiner` | Carabiner — Architectural climbing D-ring with gate |
| `crew_emblem_anvil` | Anvil — Heavy forge / raw power |
| `crew_emblem_pine` | Pine Tree — Triple-tier stepped alpine evergreen |
| `crew_emblem_crown` | Board Crown — King of the wall 5-point crown |
| `crew_emblem_compass` | Compass Rose — 4-point faceted wind rose |

### Big Moments (160px–512px Full Screen)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `moment_snag_hero` | Snagged! — 15° Indigo slab sweeping in across black wall, ejecting red sliver |
| `moment_overprint_lost` | Overprinted! — Rival Red slab crushing into territory |
| `moment_run_extended` | Run Extended — Celebratory flame erupting with radiant wings |
| `moment_run_broken` | Run Broken — Flame cleaved into falling geometric slabs |

### Empty States (600×400 Spot Art)
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `empty_no_ticks` | No Ticks Yet — Virgin wall panel with dashed hold outlines |
| `empty_no_crew` | Lone Climber — Solitary climber facing imposing brutalist monoliths |
| `empty_no_walls` | No Walls Held — Bare territory flagpole overlooking empty terrain |
| `empty_between_sets` | Between Sets — Wall board with industrial setter tape cross |

### App Level
| Asset Base Name | Semantic Purpose |
| :--- | :--- |
| `app_icon_512`, `app_icon_dark_512` | 512×512 Master App Icons (Paper & Obsidian) |
| `notification_icon_stencil` | 24×24 Monochrome Stencil for mobile status bars |

