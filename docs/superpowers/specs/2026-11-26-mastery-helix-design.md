# Mastery helix (PROFILE): design brief, 2026-11-26

This replaces the Mastery V brief (`2026-11-25-mastery-v-design.md`). The owner chose the direction: a 3D triple helix with a skill web inside it. The owner drafted it with Gemini, and this brief includes the owner's refinements from our 2026-11-26 design session.

## What it is

A three-stranded 3D helix floats on PROFILE and turns slowly, so it feels alive. The three strands are the three pillars: Terrain, Holds and Movement. Inside the helix is a web of 30 climbing styles ordered by progression (10 rungs from V0 foundation at the base to V8+ peak at the top) that light up dynamically as you send.

Your helix is your climbing signature. Its height (the grades you send), how thick each strand is (how much you send in that pillar), and the lit constellation inside it all differ from one climber to the next.

What the owner kept from the V work: the Strava-segment stats sheet (grade pyramid, flash rate, hardest send, total sends) and the idea that it grows as you send.

## Colours & Visual Language (updated 2026-11-26)

Three flat-toned strand colours that blend with VEKT Indigo (`#6F00FF`) on `#F4F3EE` paper, shaded cleanly toward a flat darker tone and `#F4F3EE` highlights (never black mud). No red. Indigo is the only colour for lit and mastered states, so the lit nodes are the strongest thing on screen.

| Element | Colour |
|---|---|
| Terrain strand | Cobalt `#3D7BFF` |
| Holds strand | Teal `#19B5A5` |
| Movement strand | Amber `#F2A541` |
| In-progress segments, Mastered seals, lit links | VEKT Indigo `#6F00FF` |

The legend dots and the pillar bar use exactly the strand colours.

- **Machined dual-rail strands:** Extruded 8-sided chamfered ribbons with crisp `1px` ink bevel edges (`EdgesGeometry`), a custom GLSL dual-rail groove + vernier caliper graduation shader, radial socket struts, and an inner parallel guide wire.
- **5° globe cant & freeform rotation:** By default and on reset, the helix tilts at a `5°` axial cant (`-5°` roll, `~4.9°` pitch) and auto-spins around its tilted polar axis like a globe. Dragging in any direction rotates freely (`yaw` + `pitch`), while two-finger drag, wheel, or the `V0–V8+` scrubber pans vertically in Inspect mode.
- **5-segment progress & completion seals:** Locked wireframe socket → Rank I (`L1–3`) & Rank II (`L4–7`) with 5 discrete send-segments in `#6F00FF` Indigo → Mastered (`L8–10`) solid Indigo octagonal seal with a crisp checkmark (`✓`) in both 3D and 2D badges.
- **Links between styles, unnamed:** Styles that go together on real boulders are joined by edges. An edge lights Indigo once both ends have a send. Edges and links carry no invented hybrid names. The node sheet lists them under "Goes with" (linked style names, active or not started).
- **Spotlight isolation:** Selecting a pillar (`Terrain` / `Holds` / `Movement`) or tapping a style node dims unrelated strands, nodes, and edges into quiet gray and hides unrelated labels.
- **Chrome:** Rounded pills (`rounded-full`) and borderless typographic hierarchy matching `Map` and `Divisions`, with `1px` elevation ticks on the left (`V0–V8+`). Red `#F15060` is never used here.

## How it grows

- **Height means grade.** The taller the helix, the higher the grades you send. The solid helix reaches up to your hardest grade (the V0–V8+ axis already says this); above that it shows as a faint dashed wireframe. A breakthrough send high on the scale lifts the solid part even at low volume. When the data has no grade for a style, its rung stands in for it.
- **Thickness means volume.** Each strand's thickness grows with the number of sends in that pillar, log-scaled and clamped so a zero strand is still a thin visible line. More volume gives a thicker helix, and a pillar you neglect stays thin.
- **Day one.** With zero sends the helix is compact: a short dashed wireframe covering the first rungs, an inviting prompt instead of the rung ticker, and 0% on every pillar. It grows to the full ten rungs with the first send.
- **Real data only.** On PROFILE only styles that map directly to a bucket the server reports light up (Slab, Crimp, Overhang, Compression, Dynamic to Dyno). Every other node stays locked until the server reports it.
- **Dynamic node lighting.** Nodes light up wherever you actually send them along the 10-rung scaffold.
- **Archetype title.** The header names your strongest skew in plain words, such as "Slab specialist", "Power climber" or "All-rounder", next to your overall level.

## The 30 nodes: progression scaffold (10 rungs × 3 pillars)

Ordered from V0 foundation (Rung 1, base) to V8+ peak (Rung 10, top) so natural cross-strand pairs sit on adjacent rungs and edges read cleanly:

| Rung | Terrain | Holds | Movement |
|---|---|---|---|
| 1 (V0) | Slab | Jug | Smearing |
| 2 | Vert | Sidepull | Flagging |
| 3 | Dihedral | Undercling | Mantle |
| 4 | Arete | Crimp | Drop knee |
| 5 | Traverse | Pinch | Heel hook |
| 6 | Overhang | Sloper | Toe hook |
| 7 | Prow | Volume | Compression |
| 8 | Lip | Pocket | Deadpoint |
| 9 | Cave | Gaston | Dyno |
| 10 (V8+) | Roof | Dual-tex | Coordination |

**Links between styles**

- Curated cross-strand rungs join styles that naturally pair on real gym boulders (for example `Slab–Smearing`, `Vert–Flagging`, `Corner–Mantle`, `Arete–Crimp`, `Overhang–Heel hook`, `Prow–Compression`, `Cave–Toe hook`, `Roof–Toe hook`, `Dyno–Volume`, `Coordination–Dual-tex`).
- An edge lights when both of its styles have at least one send. Edges are unnamed.
- **Node states:**
  - **Locked:** faint 1 px dashed outline, with dotted filaments to linked nodes.
  - **In progress:** solid outline with an indigo progress ring toward the next level.
  - **Mastered:** solid indigo fill, beacon glow, and level badge.
  - **Edges:** solid indigo when both ends are active; dotted hairline otherwise.
  - **Progress:** the segment bar and the next-milestone text use the same maths, so a node one send from its next level never reads as full.

## Depths (owner, 2026-11-26)

1. **Orbit (inline hero on PROFILE).** The helix turns slowly on its own. Horizontal drag spins it 360° (`touch-action: pan-y` so vertical page scroll stays unobstructed; a plain mouse wheel scrolls the page). Pinch, Ctrl+wheel or the Inspect button enter Inspect. Header shows archetype, level, mastered count and send total, with the pillar split bar below.
   - **Swiss scientific diagram cues (A + B):** Up to 3 non-overlapping 1 px Swiss leader-line callouts point to your top signature/breakthrough nodes, paired with a faint `V0 → V8+` elevation scale and a single bottom focal readout showing the front-facing rung as it turns.
2. **Zoom / Inspect (full-screen stage, rotation stopped).** Entered by pinching/scrolling in, tapping a region/rung, or tapping a pillar in the split bar. The stage smoothly expands over the viewport (above the tab bar on desktop / full screen on mobile) and body scroll is locked until it closes. Rotation stops and the camera eases to face that region. All visible nodes reveal their Chivo names, progress rings, and lit edges. Drag vertically (or scrub the elevation ruler) to pan along the helix; pinch out or tap Back to return to Orbit.
3. **Node sheet (Strava segment model).** Tap a node (bead or label) and the camera centers on it. A generously sized sheet (`~78%` max-height) opens, showing:
   - Header: Node name, pillar & level, and progress bar to next level
   - 3-up Stat Row: **Sends**, **Flash rate**, **Hardest send**
   - **Grade pyramid (`V0–V10+`)**
   - **Goes with** (tappable linked styles, each marked active or not started, that jump straight to the linked node)
   - **Your climbs** (gym lines logged with this style)
   - **Next milestone**

   Back goes up one depth.

## After a send

When a climb is logged, the reward flies into the helix, pulses the matching nodes and fills their rings, and a level-up plays a Duolingo-style callout reading e.g. "Crimp level 6". Built after PROFILE, as part of the tick moment.

## Look

- **Swiss scientific diagram:** Paper `#F4F3EE` background, sharp 1 px ink lines, stepped flat/toon-shaded strands with crisp ink contours, elevation ticks, no soft drop shadows. Chivo type in sentence case; no `//` or spaced uppercase labels.
- **Opening motion:** the helix rises and turns into place, and the web lights from the bottom up.
- **Camera:** moves ease in and out and are interruptible.
- **Reduced motion:** no auto-rotation and no intro, only crossfades (`frameloop="demand"`). Drag and wheel handlers request their own frame, so the helix still turns when you move it.

## Build

- **Real 3D (`three` + `@react-three/fiber` v9) + Projected SVG/DOM overlay:** Lazy-loaded so only PROFILE / prototype routes pay for the 3D chunk. 3D handles the helix geometry, toon shading, ink contours, beacons, and camera; projected 2D SVG/DOM renders razor-sharp Chivo labels, leader lines, elevation ticks, and accessible hit targets.
- **Data:** Typed model + fixtures (`Slab specialist`, `Power climber`, `Day 1 empty`, and others) for the prototype. PROFILE maps the five server style buckets straight to their nodes and fabricates nothing else.
- **Prototype route:** `/mastery-proto` exists in dev builds only (`import.meta.env.DEV`). Its Playwright spec runs against the dev server.

## Order of work

1. **Prototype gate (`/mastery-proto`).** Interactive prototype inside `apps/web` (under the real `Frame` + `TabBar` shell) with a fixture switcher (`Slab specialist`, `Power climber`, `Day 1 empty`). Covers orbit, zoom/pillar inspect with rotation stopped, vertical pan, node sheet + linked-style jumping, and Back. Checked at 390×844 and 1280×800 with screenshots and zero console errors.
2. **Build it into PROFILE**, replacing the old Ribbon / Mastery V.
3. **Post-send pulse and level-up**, as part of the tick moment.

## Done means

- Works on `/mastery-proto` (and then PROFILE) with the fixtures, with visibly distinct silhouettes per climber.
- Unit tests cover growth math (height from grade, thickness from volume, archetype, progress-bar and milestone consistency), progression ordering, dynamic node/edge lighting, and V0–V10+ pyramids.
- e2e tests cover orbit, zooming/inspecting (rotation stops), opening a node, jumping via a linked style, Back, and reduced motion.
- Clicked through at 390×844 and 1280×800 with screenshots and zero console errors.
