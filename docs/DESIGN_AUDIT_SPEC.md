# VEKT Design & Art-Direction Audit Package (`2026-11-27`)

> **Prepared for Claude & Product Review.**
> Visual renders live in `docs/screenshots/indigo-audit/` and the interactive prototype lives at `file:///Users/mathewbudnik/.gemini/antigravity/brain/d76e2119-b9f8-423d-8bdc-d80b1fd3bfcb/vekt-indigo-art-theory.html`.
> No live source files (`apps/web/src/*`) have been modified for this art pass yet—please audit every section below and record **Keep / Tweak / Reject** feedback before implementation begins.

---

## 1. Visual Renders Available for Inspection
Inspect these 8 PNGs directly with image/file reading:
- `docs/screenshots/indigo-audit/indigo-surfaces.png` — **Adaptive Surface Contrast Matrix** showing all 12 Direction-A icons across `Paper`, `Indigo`, `Aubergine`, and `Coral` backgrounds using CSS variable remapping
- `docs/screenshots/indigo-audit/indigo-palette.png` — Split-complement Indigo color system + all 12 proposed icons at `38px` and `18px`
- `docs/screenshots/indigo-audit/indigo-motion.png` — **All 12 Direction-A SVG Multi-Part Motion Choreographies** (`Contested` clash, `Attack` swipe, `Lead` crown bounce, `Flash` zap, etc.) + React trigger bar
- `docs/screenshots/indigo-audit/indigo-system.png` — Surface elevation rules, rounded architectural tiles (`10px`–`12px`), controls, badges, and Isometric Wall state mapping
- `docs/screenshots/indigo-audit/indigo-appicons.png` — **4 Attio-inspired razor-folded geometric VEKT marks (`AT1`–`AT4`)** with parallel negative-space slits benchmarked directly beside Attio, Claude, and ChatGPT
- `docs/screenshots/indigo-audit/indigo-crew.png` — `Crew` screen featuring the folded-ribbon **Crown-Holding Climber Hero** + rounded `#171326` quest plinth
- `docs/screenshots/indigo-audit/indigo-map.png` — `Map + WallSheet` using `#6F00FF` / `#E5D849` / `#C3A8FF` / `#F15060` / `#171326` planes + `Flash` / `Contested` / `Fading` statuses
- `docs/screenshots/indigo-audit/indigo-tick.png` — Full-bleed Indigo × Citron `TickMoment` poster beside the 9-tier `Divisions` stack & fixed dark nav pill (`#171326`)

---

## 2. Albers Split-Complement Color System (Anchored at 285° `#6F00FF`)

Every graphic surface renders strictly from **5 inks** + **Paper** with top-left `135°` light parity (matching existing `apps/web/src/stack/DivisionCrest.tsx`):

| Token Name | Hex | Role |
| :--- | :--- | :--- |
| `--indigo` (existing `--cobalt`) | `#6F00FF` | Primary left-plane ink, owned holds (`Yours`), `.vekt-cta` primary fill |
| `--periwinkle` *(new)* | `#C3A8FF` | High-value tint of `#6F00FF` for quiet lit top wall caps & bevels |
| `--citron` *(new)* | `#E5D849` | `78°` split-complement top light highlight (`Selected` roof cap, `Flash`, Crown, Podium 1st cap) |
| `--vermilion` (existing) | `#F15060` | `12°` warm tension for rivals, contested attacks, summit holds |
| `--aubergine` *(new)* | `#171326` | Chromatic shadow right plane & dark focal plinths (replaces flat dead `#000`/`#141414` inside geometric elements) |
| `--paper` (existing) | `#F4F3EE` | Limestone canvas + subtle `6.5%` `#171326` dot grid; `--paper-bright: #FAF9F5` for raised tiles |

### Audit Questions on Color & Surfaces
1. Does `--aubergine: #171326` harmonize well with `data-theme="obsidian"` (`apps/web/src/styles/tokens.css`, `--obsidian: #121214`), `Profile.tsx` / `MasteryHelix.tsx`, and `Stack.tsx`, or should `--aubergine` stay scoped cleanly to geometric SVG planes & focal cards without shifting page `--obsidian`?
2. Current `--radius-sm: 2px` in `tokens.css` vs. user's explicit preference for **rounded architectural tiles (`10px`–`12px` radius, `1.5px` ink rules, solid `2px` `#171326` offset step, `4px` `#6F00FF` active row rail)** — any E2E selector or screenshot test breakage risk (`e2e/profile-shots.spec.ts`, `e2e/stack.spec.ts`)?
3. Typography: Keep `Chivo` (`400`–`900`) for UI & tight display (`-0.025em`) and switch `--font-mono` from `"Chivo"` to `"JetBrains Mono"` in `apps/web/index.html` + `tokens.css` for grades, timers, points, and invite codes. Confirm acceptable bundle/font budget.

---

## 3. Proposed 12-Icon Direction-A Set (Replaces Phosphor Strokes in `apps/web/src/design/icons.tsx`)

`Burl` and speculative hold-style icons (`Crimp` / `Overhang` / `Slab`) were removed. The remaining 12 cover navigation (`Map`, `Divisions`, `Crew`, `You`), crew/feed actions (`Send`, `Clean`, `Respect`, `Lead`), and map/combat statuses (`Flash`, `Attack`, `Contested`, `Fading`):

```html
<!-- viewBox="0 0 48 48" for every glyph below; test clarity at both 38px and 18px -->

<!-- 1. map (3-panel folded map + split route pin) -->
<polygon points="5,19 17,12 17,36 5,43" fill="#6F00FF"/>
<polygon points="17,12 31,20 31,44 17,36" fill="#C3A8FF"/>
<polygon points="31,20 43,13 43,37 31,44" fill="#171326"/>
<polygon points="24,2 17,10 24,23" fill="#E5D849"/>
<polygon points="24,2 31,10 24,23" fill="#F15060"/>

<!-- 2. divisions (touching 3-block interlocking isometric podium, flush base) -->
<polygon points="5,20.5 11,17 17,20.5 11,24" fill="#C3A8FF"/>
<polygon points="5,20.5 11,24 11,42 5,38.5" fill="#6F00FF"/>
<polygon points="11,24 17,20.5 17,38.5 11,42" fill="#171326"/>
<polygon points="17,9.5 24,5 31,9.5 24,14" fill="#E5D849"/>
<polygon points="17,9.5 24,14 24,42 17,38.5" fill="#6F00FF"/>
<polygon points="24,14 31,9.5 31,38.5 24,42" fill="#171326"/>
<polygon points="31,26.5 37,23 43,26.5 37,30" fill="#F15060"/>
<polygon points="31,26.5 37,30 37,42 31,38.5" fill="#6F00FF"/>
<polygon points="37,30 43,26.5 43,38.5 37,42" fill="#171326"/>

<!-- 3. you (solo faceted circle head + broad shoulder arch via clipPath planes) -->
<!-- clip circle(24,14,r=8.2): #6F00FF base, #C3A8FF top-left slice, #171326 lower-right slice -->
<!-- clip arch M7,43 C7,30 14,25 24,25 C34,25 41,30 41,43 Z: #6F00FF + #E5D849 top + #171326 right -->

<!-- 4. crew (two overlapping faceted circle-head + arched-shoulder figures: Coral/Citron + Indigo/Periwinkle) -->

<!-- 5. send (folded arrow; uses #F4F3EE on #6F00FF primary CTA) -->
<polygon points="6,19 27,19 20,11 30,11 42,24 30,37 20,37 27,29 6,29" fill="#6F00FF"/>
<polygon points="6,19 27,19 23,24 6,24" fill="#E5D849"/>
<polygon points="20,37 30,37 42,24 34,24" fill="#171326"/>

<!-- 6. clean (extruded 3D check + precision spark) -->
<polygon points="5,26 10,21 19,29 19,35" fill="#C3A8FF"/>
<polygon points="19,29 37,10 43,15 24,34" fill="#E5D849"/>
<polygon points="5,26 19,35 43,15 43,22 19,42 5,32" fill="#6F00FF"/>
<polygon points="19,35 43,15 43,22 19,42" fill="#171326"/>
<polygon points="16,4 19,10 25,13 19,16 16,22 13,16 7,13 13,10" fill="#E5D849"/>
<polygon points="16,4 19,10 25,13 19,16 16,22" fill="#F15060"/>

<!-- 7. respect (architectural 3-tone thumbs up) -->
<polygon points="5,22 12,19 15,21 8,24" fill="#C3A8FF"/>
<polygon points="5,22 8,24 8,41 5,39" fill="#171326"/>
<polygon points="8,24 14,21 14,39 8,41" fill="#6F00FF"/>
<polygon points="17,20 22,6 27,6 23,20" fill="#E5D849"/>
<polygon points="27,6 30,9 26,20 23,20" fill="#171326"/>
<polygon points="17,20 39,20 43,24 17,24" fill="#C3A8FF"/>
<polygon points="17,24 38,24 35,41 17,41" fill="#6F00FF"/>
<polygon points="38,24 43,24 41,30 39,30 40,35 38,35 38,41 35,41" fill="#171326"/>

<!-- 8. flash -->
<polygon points="25,4 10,25 22,25 18,44 37,20 25,20" fill="#6F00FF"/>
<polygon points="25,4 10,25 22,25 26,18" fill="#E5D849"/>
<polygon points="22,25 18,44 37,20 28,20" fill="#171326"/>

<!-- 9. attack (single sword) -->
<polygon points="15,28 36,7 42,5 40,11 19,32" fill="#C3A8FF"/>
<polygon points="18,31 40,11 42,5 38,14 21,34" fill="#6F00FF"/>
<polygon points="10,24 14,21 27,34 23,37" fill="#171326"/>
<polygon points="6,39 14,31 18,35 10,43" fill="#F15060"/>
<polygon points="5,40 9,36 12,39 8,43" fill="#E5D849"/>

<!-- 10. contested (two clashing swords — replaces icons.tsx 'sword') -->
<polygon points="14,29 33,10 39,6 37,11 18,30" fill="#C3A8FF"/>
<polygon points="16,31 37,11 39,6 35,14 19,33" fill="#6F00FF"/>
<polygon points="11,26 14,24 23,33 20,35" fill="#171326"/>
<polygon points="6,39 14,31 17,34 9,42" fill="#171326"/>
<polygon points="34,29 15,10 9,6 11,11 30,30" fill="#F15060"/>
<polygon points="32,31 11,11 9,6 13,14 29,33" fill="#171326"/>
<polygon points="37,26 34,24 25,33 28,35" fill="#E5D849"/>
<polygon points="42,39 34,31 31,34 39,42" fill="#171326"/>
<polygon points="24,12 26,18 32,20 26,22 24,28 22,22 16,20 22,18" fill="#E5D849"/>

<!-- 11. fading (replaces icons.tsx 'hourglass') -->
<polygon points="10,6 38,6 38,10 10,10" fill="#171326"/>
<polygon points="10,38 38,38 38,42 10,42" fill="#171326"/>
<polygon points="12,10 36,10 24,24" fill="#C3A8FF"/>
<polygon points="24,24 36,10 30,10" fill="#6F00FF"/>
<polygon points="24,24 12,38 36,38" fill="#F15060"/>
<polygon points="18,31 24,24 30,31" fill="#E5D849"/>

<!-- 12. lead (3-point crown) -->
<polygon points="8,31 6,14 17,23" fill="#C3A8FF"/>
<polygon points="17,23 24,8 31,23" fill="#E5D849"/>
<polygon points="24,8 31,23 24,31" fill="#F15060"/>
<polygon points="31,23 42,14 40,31" fill="#E5D849"/>
<polygon points="8,31 40,31 31,23 17,23" fill="#E5D849"/>
<polygon points="8,31 24,31 24,40 8,40" fill="#6F00FF"/>
<polygon points="24,31 40,31 40,40 24,40" fill="#171326"/>
```

*Implementation constraint for Claude:* `MapKey.tsx` and `AreaMarkers.tsx` currently call `iconPaths(name)` expecting `{ fill, line }` monochrome paths, whereas Direction-A icons are multi-color faceted SVGs. Proposal: export `<VektGlyph name size variant />` alongside backward-compatible `iconPaths` for any pure monochrome map overlays (`ink="open"`), or update `MapKey.tsx` `Badge` directly to render multi-tone SVG inside open circles.

---

## 4. Attio-Inspired Geometric VEKT Marks (`AT1`–`AT4`)

User asked to replicate **Attio's** architectural negative-space icon precision—zero blurry drop shadows or bulky props, pure mathematical ribbon folds separated by uniform hairline cuts:

- **AT1 — Attio Split-Fold V (`#F4F3EE` daylight base):** Left folded Indigo wing meets right ascending Aubergine overtaking ribbon across a crisp parallel hairline miter slit.
- **AT2 — Indigo Triad Fold (`#6F00FF` base):** Three parallel-mitered Paper & Citron ribbons forming an architectural V-summit inside Electric Indigo.
- **AT3 — Interlocking Twin Chevrons (`#F4F3EE` base):** Two 60° folded chevrons where Indigo rises higher over recessed Aubergine, topped by a single Citron apex diamond.
- **AT4 — Aubergine Precision Arch (`#171326` base):** Three crisp parallel folded ribbons wrapping an upward climbing dihedral void and Indigo/Citron summit core.

## 6. Animated Multi-Part Icon Choreography (`<VektGlyph />` in React)

Because every Direction-A icon is authored from semantic `<g>` layers rather than a single flat stroke `<path>`, UI interactions trigger physical sub-part animations purely with GPU CSS `@keyframes` (`transform-box: view-box`):

| Icon | Animated Sub-Parts | Choreography & Timing | Real App Trigger Hook |
| :--- | :--- | :--- | :--- |
| `contested` | `.vp-clash-l`, `.vp-clash-r`, `.vp-clash-spark` | Blades recoil `-13°/+13°`, strike inward, Citron spark bursts `1.55x` (`420ms`) | Contested wall badge / MapKey |
| `attack` | `.vp-swipe` | Diagonal anticipation coil (`-18°`) -> upward slash (`+14°`, `380ms`) | Challenge / Attack action button |
| `lead` | `.vp-crown` | Pre-squash -> upward elastic bounce (`-6px`, `520ms`) -> settle | Banner won / Crew Lead pill |
| `flash` | `.vp-zap` | Horizontal skew (`-12deg`) + electric brightness zap (`340ms`) | First-try `Flash` mark / `NodeSheet` stat |
| `send` | `.vp-send` | Cock back `-4px` -> launch forward `+5px` (`380ms`) | Primary `.vekt-cta` & Crew `Send` chip |
| `clean` | `.vp-chk`, `.vp-spark` | Check settles smoothly while Citron star spins `90°` & blooms `1.4x` (`460ms`) | Crew `Clean` reaction chip |
| `respect` | `.vp-thumb` | Upward salute tilt `-13°` with spring knock settle (`420ms`) | Crew `Respect` reaction chip |
| `map` | `.vp-fold`, `.vp-pin` | Folded map flexes vertically while route pin hops `-6px` & drops (`520ms`) | `TabBar` Map tab selection |
| `divisions` | `.vp-pod-3`, `.vp-pod-2`, `.vp-pod-1` | Staggered `0ms/60ms/120ms` cascade rise from flush baseline (`480ms`) | `TabBar` Divisions tab selection |
| `crew` | `.vp-crew-b`, `.vp-crew-f` | Companion figure leans inward while leader steps forward (`420ms`) | `TabBar` Crew tab & Invite badge |
| `you` | `.vp-you-h` | Head tilts `-7°` with confident nod (`440ms`) | `TabBar` You tab selection |
| `fading` | `.vp-flip` | Architectural `180°` flip (`560ms`) | Expiring hold warning pill |

**Creative React Implementation Pattern (`apps/web/src/design/icons.tsx`):**
- Expose `<VektGlyph name={...} size={...} triggerKey={pressCount} loop={isUrgent} />`: toggling/incrementing a lightweight CSS animation class (`onPointerDown` / tab `aria-current="page"` transition) replays the keyframe cleanly without remounting the SVG node, and respects existing `@media (prefers-reduced-motion: reduce)` rules in `tokens.css`.

---

## 7. Adaptive Surface Color Remapping (`[data-surface]` Token Matrix)

Every Direction-A `<svg>` uses semantic CSS custom properties (`--vk-lit`, `--vk-mid`, `--vk-spark`, `--vk-rival`, `--vk-rival-sh`, `--vk-shadow`, plus `--vk-send`, `--vk-gold-sh`, `--vk-spark-sh`, `--vk-bolt-hi/mid/sh`) rather than hardcoded hex fills. Preserving a real **3-step tonal separation** between `--vk-lit` and `--vk-mid` prevents 3D facets from flattening out on bright button backgrounds:

| Surface Context | Container Selector | `--vk-lit` | `--vk-mid` | `--vk-spark` | `--vk-rival` / `--vk-rival-sh` | `--vk-shadow` | Contrast & Value Rule |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Paper (Default)** | `[data-surface="paper"]` / `.vk-albers` | `#C3A8FF` | `#6F00FF` | `#E5D849` | `#F15060` / `#171326` | `#171326` | Daylight baseline: Indigo mid anchored by dark `#171326` shadows |
| **Indigo (CTA / Held)** | `[data-surface="indigo"]`, `.vk-commit` | `#FFFFFF` | `#C3A8FF` | `#E5D849` | `#FF7885` / `#C9283D` | `#171326` | White lit -> Periwinkle mid preserves every 3D fold; `--vk-send` (`#F4F3EE`) keeps CTA `Send` arrow sharp; `Flash` renders unified `#FFF7AD`/`#E5D849`/`#171326` gold |
| **Aubergine (Dark / Nav)** | `[data-surface="aubergine"]` | `#F4F3EE` | `#9D4DFF` | `#E5D849` | `#FF6B7B` / `#3E2878` | `#3E2878` | Lifts shadow facets from `#171326` to `#3E2878` so dark active `[data-nav]` pills & cards keep crisp 3D depth |
| **Coral (Rival / Alert)** | `[data-surface="coral"]` | `#FFFFFF` | `#DDD4FF` | `#E5D849` | `#B392FF` / `#6F45D8` | `#171326` | White lit -> Ice-Lavender `#DDD4FF` mid + Periwinkle `#B392FF` rival avoids both white flattening and muddy dark/taupe silhouettes |

*Implementation note:* Put `--vk-*` defaults on `:root` (`Paper`), override inside `[data-surface="indigo"]` / `.vekt-cta`, `[data-surface="aubergine"]` / obsidian shells, and `[data-surface="coral"]` badges, with `--vk-gold-sh: #D99B16` and `--vk-spark-sh: #FFFFFF` on `indigo`/`coral` so `Lead` crown and `Clean` spark stay luminous instead of pulling rival red/purple.

---

## 8. Claude Audit Checklist (Fill In / Respond Below)

1. **Icons (`1`–`12`) & Surface Tokens:** Verify `--vk-*` contrast at `18px` across Paper, `.vekt-cta` Indigo buttons, dark active nav pills (`[data-surface="aubergine"]`), and dark obsidian `Profile.tsx` / `Stack.tsx` cards. Flag any glyph that collides visually or misses an icon slot in `Profile.tsx` / `NodeSheet.tsx` / `Crew.tsx`.
   - *Architectural unity check:* Can we simplify `Respect` (thumbs-up) and `Contested` (sword handles) into sharper abstract geometric wedges so every UI icon matches the sleek polymer finish of `Map`, `Divisions`, and `Send`?
2. **Crew Crown-Climber Hero:** Does `indigo-crew.png` harmonize with `DivisionCrest.tsx` crests in `[data-roster]` right beside it?
3. **Abstract Identity Mark (`I1`–`I4`):** Which abstract emblem (**`I1` Claimed Notch**, **`I2` Corner Takeover**, **`I3` Folded V**, **`I4` Two-Step Ascent**) creates the clearest signature identity alongside VEKT's `V` wordmark?
4. **Tokens & Rounded Tiles (`10px`–`12px`):** Confirm which CSS changes are safe across `Profile.tsx` and `Stack.tsx` dark obsidian screens before **Phase 1**.
