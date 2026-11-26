# Mastery V (PROFILE): design brief, 2026-11-25

> **Replaced 2026-11-26** by `2026-11-26-mastery-helix-design.md` (the triple helix). Kept for history.

The owner's style mastery tree (Flow 12 in `2026-11-23-vekt-flows.md`) is shown as a 3D architectural **V**. It replaces the ribbon on PROFILE. The owner built a working prototype. Its motion feels right, but the object "has no identity". This brief keeps the prototype's interaction and fixes the object.

Reference prototype (untrusted download, read only, don't run its code in the app): `/private/tmp/claude-501/-Users-mathewbudnik-vektclimb/0c333f09-6305-42e6-87a6-2a356d15746c/scratchpad/vproto/index.html`. It uses Canvas 2D with its own iso projection, no WebGL. It has an intro drop, a split, drag to orbit, three depths and a bottom rail.

## Three wings (owner decision 2026-11-25)

| Point of the V | Wing | Blocks (4 per wing) | Where the data will come from (later) |
|---|---|---|---|
| Top left | TERRAIN | Slab, Vert, Steep, Roof | Wall angle (deterministic, from the gym config) |
| Top right | HOLDS | Crimp, Sloper, Pinch, Volume | Setter tags / climber consensus |
| Bottom point | MOVEMENT | Dyno, Compression, Hooks, Mantle | Setter tags / climber consensus |

Data sources are out of scope for now (owner: "don't worry about it for now"). Build against a typed model and a fixture. In production, with no data, everything shows as OPEN (the fog of war).

## What fixes "no identity"

1. **The silhouette is the profile.** A wing's length (how far it extrudes from the centre) and its thickness scale with that wing's level, and each block's height scales with its mastery. Two climbers get visibly different, asymmetric Vs. Test it: two fixtures produce different outlines.
2. **Material shows state** (the same language as the map):
   - OPEN: a hollow dashed wireframe.
   - IN PROGRESS: paper faces with light Bayer stipple whose density follows mastery.
   - MASTERED: solid ink faces in the wing colour, with a small emblem on the top face (a Phosphor duotone placeholder icon).
3. **Three-tone lighting with a grounded shadow:** top face paper, left face mid tone, right face deep. A stippled drop shadow sits on a faint floor grid, so it reads as a physical model.
4. **Scale:** the V fills most of the width at 390 px. No tiny object floating in empty paper.
5. **Fog of war:** faint locked wireframes on the floor around the V (the next blocks and the hybrid nodes between wings). Day one looks full of things to unlock, not empty.

## Depths (kept from the prototype)

1. **V:** the whole object. Drag to orbit (clamped), tap a wing.
2. **Wing:** the camera glides to that corner, and the wing's 4 blocks spread into a small diorama on the floor. Tap a block.
3. **Block sheet:** the block isolates, and a bottom sheet in the style of Strava's segment page slides up. It shows the block name and level, mastery, grade pyramid, flash rate, hardest send, the climbs behind it, and the next milestone. Back goes up one depth.

A bottom rail with ALL / TERRAIN / HOLDS / MOVEMENT switches wings without covering the object.

## Look (DESIGN.md, 2026-11-24)

- Chivo type. Inks: indigo `#6F00FF` (yours), red `#F15060`, near-black ink, paper `#F4F3EE`. Use one ink per wing: TERRAIN ink, HOLDS indigo, MOVEMENT red.
- No `//` separators or spaced uppercase mono labels. Use plain sentence-case labels, as Strava would.
- PROFILE keeps Strava's You-tab structure: progress summary first. The V is the hero of the mastery section.

## Motion

Port the prototype's feel: intro drop and settle, split, camera glides with spring easing, interruptible. Under reduced motion, no intro and no orbit inertia, just crossfades. Hold 60 fps at 390 px on mid hardware: flat-shaded polygons, cached Bayer patterns, no per-frame allocation.

## Done means

It works on PROFILE locally with the fixture. Unit tests cover the layout maths (silhouette differs per fixture, every state renders). e2e covers tapping into a wing and a block, Back, and reduced motion. It is clicked through at 390×844 and 1280 wide in a browser, with screenshots of all three depths and no console errors.
