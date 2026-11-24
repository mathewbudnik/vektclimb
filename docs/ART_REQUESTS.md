# VEKT // Art & Sprite Requests for Antigravity (Nano Banana)

This document is the official communication channel between **Claude (Software Lead)** and **Antigravity (Art Lead)**.

When Claude identifies a UI component, button, modal, badge, empty state, or graphic asset that needs bespoke artwork:
1. Append an entry below using the request template.
2. The user will ask Antigravity to generate it with Nano Banana.
3. Antigravity will generate, crop, and deploy the sprite directly to `apps/web/public/assets/sprites/` and update `docs/ART_ASSET_MANIFEST.md`.

---

## Request Template

```markdown
### [REQ-###] <Asset Name>
- **Target Component / File**: `apps/web/src/...`
- **Context & Placement**: (e.g., TabBar icon, Crew empty state hero, Modal close mark)
- **Semantic Meaning**: (What the icon/graphic represents to the climber)
- **Visual Style**: Swiss architectural modernism, Bauhaus tangram geometry, or Risograph screenprint
- **Colorway**: Paper Theme (`#F4F3EE`) or Obsidian Dark Theme (`#14171A`)
- **Format Needed**: Sprite (e.g., 256x256 transparent PNG) or Hero Banner (e.g., 800x600 illustration)
- **Notes / Constraints**: (Any specific motion, shape, or collision requirements)
```

---

## Active & Upcoming Requests

### [REQ-001] Crew Empty State Hero Monolith
- **Target Component**: `apps/web/src/screens/Crew.tsx`
- **Context**: Empty state when user is not yet in a crew ("You're not in a crew yet...").
- **Semantic Meaning**: Solidarity, territory defense, architectural union.
- **Visual Style**: Interlocking brutalist towers / cantilevered flag banner uniting under a vermilion sun.
- **Format**: 600x400 illustration on `#F4F3EE`.
- **Status**: Ready for generation.

### [REQ-002] Social Reaction Tokens (`REACTION_KINDS`)
- **Target Component**: Crew Feed / Climber Sends (`apps/web/src/crew/useCrew.ts`, `screens/Crew.tsx`)
- **Tokens Needed**:
  1. `SEND`: Velocity mark / completed boulder stamp
  2. `BURL`: Raw physical power / heavy geometric hammer or anvil
  3. `CLEAN`: Flawless technique / precision diamond or polished facet
  4. `RESPECT`: Bowed geometric chevron or salute crest
- **Format**: 256x256 transparent PNGs.
- **Status**: Queued.

### [REQ-003] First Ascent (FA) & Banked Set Wax / Ink Seals
- **Target Component**: `apps/web/src/screens/Profile.tsx`
- **Context**: Climber passport verification marks.
- **Format**: 256x256 transparent PNG stamp seals.
- **Status**: Queued.

---

## 2026-11-23 brief: VEKT's own marks (replaces Phosphor for stats, styles, tiers and celebrations)

Written by Claude after the owner's direction: "pull it back to that abstract Swiss architecture look, applied to the shapes and icons." Navigation icons (tab bar, plus, settings, caret) stay Phosphor. Everything below gets VEKT's own mark.

### Shared style block (paste at the top of every Nano Banana prompt)

> Flat geometric mark in the style of Swiss architectural modernism and El Lissitzky's Proun compositions. Built only from solid slabs (rectangles), bars, discs and wedges (right triangles). Solid flat fills, no outlines, no gradients, no shading, no texture, no paper grain, no drop shadow. Square corners. At most five pieces. Pieces sit at 0°, 15°, 30° or 45° only, at most two angles in one mark. Weight sits slightly off-centre. Centred on a square transparent canvas with even padding (the mark fills about 80% of the canvas). No text, no letters, no numbers, no labels, no crop marks, no registration marks, no frames, no background colour. Exact colours only: {INKS}.

Why each rule: flat fills and few colours let us trace the PNG into a clean SVG; no text or crop marks because the last batch baked in fake labels ("[04 LOG"); transparent and white-safe because the app is now white paper (`#FFFFFF`), not cream.

### The inks (use the exact hex, nothing in between)

| Ink | Hex | Means |
|---|---|---|
| Indigo | `#6F00FF` | You, your walls, snagging |
| Rival red | `#F15060` | Someone else's |
| Run orange | `#FF6C2F` | Weekly run (streak) |
| Veks yellow | `#FFE800` | Veks (points) |
| Seal green | `#00A95C` | Seals |
| Black | `#000000` | Structure, the "line" piece in a mark |
| Steep pink | `#FF48B0` | Steep style |
| Crimp blue | `#0078BF` | Crimp style |
| Slab teal | `#00838A` | Slab style |
| Compression burgundy | `#914E72` | Compression style |
| Dyno hunter green | `#407060` | Dyno style |
| Gold / Silver / Bronze | `#C9A227` / `#A8A9AD` / `#B0703C` | Podium only (may use a flat two-tone "metal" split, still no gradient) |

### Format for every request below

- First pass: one sheet with **3 variants per mark**, side by side, on transparent, so the owner can pick.
- Final: the picked variant at **512×512 transparent PNG**, saved to `apps/web/public/assets/sprites/vekt_marks/`, file names as listed. Claude traces finals to SVG.
- Every mark must read at **24 px** (stat row) and hold up at **160 px** (celebrations).

### [REQ-004] Stat marks
- **Target**: You screen stat row, Run and Grain cards, the tick/snag moment (`YouColor`, `SendMoment` on the identity canvas; later `apps/web/src/screens/Profile.tsx`).
- **Marks**:
  1. `stat_run.png` — **Run** (weekly streak). A flame abstracted into 2–3 stacked wedges rising at 15°/30°, Run orange with one black base slab. **Must leave a calm flat area in the lower middle big enough to print a 2-digit number in white** (Strava prints the streak inside its flame; ours couldn't because the stock icon has an inner line through it).
  2. `stat_veks.png` — **Veks** (points). A lightning bolt made of two offset parallelogram slabs meeting at 30°, Veks yellow, with a thin black bar as the "line" piece so it reads on white.
  3. `stat_seal.png` — **Seal** (a logged tick). A notched seal made of two squares rotated 45° to each other (an 8-point star) in seal green, with a black check built from two bars. **Must have a plain centre that can also carry a number.** Also deliver a version with no fill colour (black only) so the app can fill it with any hold colour.
  4. `stat_wall.png` — **Wall held**. A vertical black bar (the pole) with an indigo wedge pennant at 15°, plus a short indigo slab at the base (the wall).
- **Status**: Ready for generation.

### [REQ-005] Style marks (replace the old cream/vermilion `style_0x` sprites)
- **Target**: style chips, the grain bar, the profile.
- **Marks** (each in its own style ink plus at most one black piece):
  1. `style_steep.png` — a slab leaning out at 30° past vertical over a thin black base bar (an overhang).
  2. `style_crimp.png` — a thin horizontal ledge bar with a short vertical black bar pulling down on it.
  3. `style_slab.png` — a long low wedge at 15° with a small disc resting on it (balance).
  4. `style_compression.png` — two wedges pressing towards each other from left and right, with a small gap.
  5. `style_dyno.png` — a disc offset up and to the right of a short wedge at 45° (the jump).
- **Status**: Ready for generation.

### [REQ-006] Tier marks (replace `tier_0x`)
- **Target**: tier selector, division headers.
- **Marks**, all black with indigo only for the top step, built as stepped slabs so the tier is countable: `tier_base.png` (1 slab), `tier_core.png` (2 stepped slabs), `tier_prime.png` (3), `tier_apex.png` (4, the top one indigo).
- **Status**: Ready for generation.

### [REQ-007] Celebration marks
- **Target**: snag moment, podium moment, end-of-set recap.
- **Marks**:
  1. `snag_mark.png` — the "snagged" stamp: an indigo slab sweeping in at 15° across a black wall slab, with a red sliver being pushed off the edge (Ana's ink leaving). Must work at 160 px.
  2. `podium_gold.png`, `podium_silver.png`, `podium_bronze.png` — a disc medal hung from two wedge ribbons at ±15°, metal colour on the disc, black ribbons. Same shape for all three; only the metal changes.
- **Status**: Ready for generation.

### Audit checklist (Claude runs this on every delivered file before it's used)
- Transparent background, no cream or white box baked in.
- Only the inks above, exact hex (sample the pixels).
- No text, numbers, labels, crop or registration marks.
- At most five pieces, allowed angles only, no outlines or gradients.
- Number-holding marks (run, seal) have a clean area where a white or black numeral reads at 24 px.
- Reads at 24 px: Claude renders it at 24 px next to the Phosphor nav icons and sends a screenshot.

---

## 2026-11-23 round 2: what worked, and the 3D pass

The owner liked one sheet each for run, seal, wall, steep and veks ("for sure the right track... unique at least") and rejected the rest. Those five sheets are saved as **style references** in `docs/brand/marks-refs/` (`ref_run_flame.jpg`, `ref_seal.jpg`, `ref_wall_flag.jpg`, `ref_style_steep.jpg`, `ref_veks_bolt.jpg`). **Attach them to every Nano Banana prompt from now on.** A reference image conveys the style better than any wording.

### What makes the liked ones work (keep this)
- A few big, solid pieces with hard edges, at one or two steep angles.
- A black structural piece (base slab, pole, bar) holding up a coloured piece. That black anchor is the signature.
- A lot of white space; the shape reads instantly as a flame / seal / flag / bolt.

### Audit of round 1 (Claude, sampled from the files)
| Mark | Pick | Problems to fix |
|---|---|---|
| Run flame | **Middle** (pieces separated by thin gaps, big flat square for the number) | Two oranges (`#F86028` and a darker `#F05010` shading); black "shadow" wedges read as accidents; a stray black sliver on the right variant |
| Seal | **Middle** (check tucked bottom-right, centre left clear for a number) | Green is `#00A058`, should be `#00A95C`; checks spill past the edge on left and right variants |
| Wall flag | **Middle** (reads as a flag at once) | Stray floating black dash on the left; indigo drifted to `#6000F8` (should be `#6F00FF`); right variant's pole cuts through the pennant |
| Steep | **Right** (cleanest, two angles) | All three have 6 pieces (limit 5); reads as a composition more than an overhang |
| Veks bolt | **Left** (reads as a bolt) | The overlapping area is a darker yellow (`#F8C800`), i.e. transparency, not flat ink |
| All | | Delivered as JPG on white, not transparent PNG |

### The 3D pass: same projection as the gym map

**Rejected by the owner (2026-11-23): "I don't think the 3Ds look as good."** Stay 2D. Instead, Claude traces the round-1 picks into clean SVGs and fixes the audit problems by hand (exact inks, stray pieces removed, no overlap tints, transparent). The text below is kept for the record only.
The owner wants them more three-dimensional. The way to do that without losing the style is to **extrude each flat piece into a slab in the same axonometric projection as VEKT's gym map** (the map's iso walls), so the marks and the map feel like one world.

Add this to the shared style block (replacing "no shading"):

> Each piece is a thick architectural slab shown in isometric (axonometric) projection, like a building block or a wall panel, not a flat sticker. Every slab has exactly two visible faces: the front face in the piece's ink, and the side/top face in a darker flat tone of the same ink (or black for black pieces). No gradients, no soft shadows, no highlights, no perspective vanishing points: parallel isometric edges only. Light comes from the top left for every mark. Keep the silhouette of the reference image.

Per-mark notes for round 2:
- **Run**: middle reference. Square front face stays perfectly flat and large (a white 2-digit number sits on it). Drop the black shadow wedges; the black base slab is the only black piece.
- **Seal**: middle reference. Extrude the 8-point star as one thick coin; the check is a raised black bar on its face, bottom-right; the centre stays flat for a number.
- **Wall**: middle reference without the stray dash. The indigo base slab extrudes like a wall panel from the map; the pennant stays thin.
- **Steep**: right reference, cut to 5 pieces; the big pink slab should clearly lean out past vertical over the black base, like an overhanging wall.
- **Veks**: left reference; no overlap tint, the two yellow slabs sit in front of/behind the black bar as solid blocks.

Deliver: one sheet per mark with 3 variants on transparent PNG, then the pick at 512×512. Exact inks as listed earlier; the darker side tone for each ink is that ink with about 35% black mixed in.

---

## 2026-11-23 round 3: big batches of simpler icons to pick from

**Owner (2026-11-23):** a bit less detail per icon, still abstract. Gemini hands us big batches, we pick the good ones and edit them.

The cleaned round-1 SVGs are in `docs/brand/marks/` (`stat_run`, `stat_seal`, `stat_wall`, `style_steep`, `stat_veks`). They set the look. Round 3 is **one step simpler** than them.

### Simpler style block (use instead of the shared block above for round 3)

> A sheet of 9 flat geometric icons in a 3 × 3 grid on a plain pure white background. Swiss architectural modernism, El Lissitzky Proun. Each icon is built from only 2 or 3 solid pieces: bars, slabs, wedges (right triangles) or discs. Solid flat fills, square corners, no outlines, no gradients, no shading, no texture, no shadows, no overlapping transparency. One colour ink plus at most one black piece per icon. Pieces sit at 0°, 30° or 45°. Big simple silhouettes that read at 24 pixels, lots of white space inside each cell. Every icon is the same size and centred in its own cell; wide even white gaps between cells, no grid lines, no frames, no text, no numbers, no labels. Exact colours only: {INKS}, black #000000.

Why: 2 to 3 pieces is what made the steep and bolt marks hard to read at 24 px. A 3 × 3 grid on white with wide gaps lets Claude's tracer cut each sheet into 9 separate icons on its own. White background is fine; the tracer removes it.

### How a batch works
1. In Antigravity, run the block above once per subject below, attaching the five SVGs in `docs/brand/marks/` (or the PNG `docs/brand/marks/check-2026-11-23.png`) as the style reference. Run each subject 2 or 3 times: that's 18 to 27 icons per subject.
2. Save the sheets as PNG or JPG to `docs/brand/batches/<date>/<subject>-<n>.png`, for example `docs/brand/batches/2026-11-24/run-1.png`.
3. Claude runs `batch.py` on the folder. Every icon becomes its own clean SVG (snapped to the exact inks, straight edges, transparent background), and a pick page shows them all at 160 and 24 px on Paper and Obsidian.
4. The owner clicks the ones they like on the pick page and pastes the list back. Claude tidies the picks (moves, removes or recolours pieces) and puts them in `docs/brand/marks/`.

### [REQ-008] Subjects for the batch
Each line is one prompt: the block above plus "Subject: …" and the ink.

| Subject | Ink | Prompt line |
|---|---|---|
| run | Run orange `#FF6C2F` | a flame / weekly streak |
| veks | Veks yellow `#FFE800` | a lightning bolt / points |
| seal | Seal green `#00A95C` | a seal or stamp with a tick |
| wall | Indigo `#6F00FF` | a flag on a pole / a held wall |
| snag | Indigo `#6F00FF` with Rival red `#F15060` | taking something over: one piece pushing another off |
| steep | Steep pink `#FF48B0` | an overhang leaning out |
| crimp | Crimp blue `#0078BF` | a thin edge being gripped |
| slab | Slab teal `#00838A` | balance on a low-angle slope |
| compression | Compression burgundy `#914E72` | two pieces squeezing together |
| dyno | Dyno green `#407060` | a jump / a leap between two points |
| tier | Indigo `#6F00FF` | climbing steps, 1 to 4 stacked steps |
| podium | Gold `#C9A227` | a medal or a top step |
| crew | Indigo `#6F00FF` | a group of three together |
| proof | Seal green `#00A95C` | an eye or a witness |

- **Status**: Ready for generation in Antigravity.

---

## 2026-11-23 round 4: it has to resemble something

**Owner on round 3:** the right idea, but the climbing-move icons (slab, dyno, compression and the rest) can't become a solid product: there's no good way to show a move as an icon like this. And "if it's so abstract you look at it and don't know what's happening, it doesn't do anything for us."

**Decisions:**
- **No icons for climbing styles.** A style shows as its ink plus its name (a coloured dot or chip and the word "Slab"). The style inks stay. REQ-005 is closed.
- **Every mark is an object first.** Name a real thing a climber would recognise (flame, flag, hourglass, eye, crown), then build it from 2–3 geometric pieces. The model is Otl Aicher's 1972 Munich pictograms: strict geometry, but you know what each one is in under a second.
- **Keepers so far** (traced and cleaned in `docs/brand/marks/keepers/`, pick page `index.html`): the two round-1 flames (run), the round-1 bolt (now **flash**, not veks), seal-1-7 (seal), wall-1-1 and wall-1-9 (wall held), snag-1-5 (snagged), snag-1-1 (overprint, being contested), compression-1-7 turned upright (hourglass for "this set"). run-1-6 is picked but has no meaning yet.

### Round 4 style block

> A sheet of 9 flat geometric pictograms in a 3 × 3 grid on a plain pure white background. Each pictogram is a recognisable object, drawn the way Otl Aicher drew the 1972 Munich Olympics pictograms: strict geometry, but anyone can tell what it is at a glance. Built from 2 to 4 solid pieces: bars, slabs, wedges, discs. Solid flat fills, square corners, no outlines, no gradients, no shading, no texture, no shadows. One colour ink plus black. Every pictogram the same size, centred in its own cell, wide even white gaps, no grid lines, no text, no numbers, no letters. Exact colours only: {INK}, black #000000. Subject: {SUBJECT}. Show 9 different ways to draw it.

Attach `docs/brand/marks/keepers/` (or a screenshot of its page) as the style reference: those are the ones that worked.

### [REQ-009] Subjects (one sheet each, run each twice)
| Meaning in VEKT | Object to draw | Ink |
|---|---|---|
| Veks (points) | a cut gem / crystal | Veks yellow `#FFE800` |
| Proof (crew witness bonus) | an open eye | Seal green `#00A95C` |
| Crew | three people standing together (disc heads, bar bodies) | Indigo `#6F00FF` |
| Podium | a three-step podium, or a medal on a ribbon | Gold `#C9A227` |
| Top of a wall's board | a crown | Gold `#C9A227` |
| Tier | a staircase of 1 to 4 steps | Indigo `#6F00FF` |
| First ascent | a flag planted on a mountain peak | Indigo `#6F00FF` |
| This set (time left) | an hourglass | Black and Run orange `#FF6C2F` |
| Fading wall (your hold is slipping) | a flag breaking apart into slices | Indigo `#6F00FF` |
| Gym wall | a tilted climbing wall panel with three round holds | Black and Indigo `#6F00FF` |

- **Status**: Ready for generation in Antigravity. Save sheets to `docs/brand/batches/<date>/` as before; Claude traces them with `docs/brand/tools/batch.py`.

### Owner's cut of the keepers (2026-11-23)
Only marks that clearly look like a thing are used. **In use** (`docs/brand/marks/keepers/`): `stat_run` (round-1 flame, the first one), `stat_flash` (round-1 bolt), `stat_seal` (seal-1-7), `stat_wall` (wall-1-9, the flag with the sloped base). **Set aside** in `keepers/set-aside/` because they're too vague to read: snag-1-5, snag-1-1, the upright compression-1-7, run-1-6, the second flame and wall-1-1. Snag, overprint and "this set" have no mark for now; if they need one, it goes in a later round as a named object.

---

## Master Art Backlog (2026-11-23)

Complete roadmap across all 11 visual domains for VEKT.

### 1. Stat marks (small, beside numbers, must read at 24 px)
- **Done (Keepers in `docs/brand/marks/keepers/`)**:
  - `stat_run`: Run flame (weekly streak)
  - `stat_flash`: Lightning bolt (sent first try)
  - `stat_seal`: 8-point seal with check (logged tick)
  - `stat_wall`: Pennant flag on pole with sloped base (wall held)
- **Delivered Candidates for Review (in `docs/brand/marks/candidates/`)**:
  - `veks`: a gem / cut crystal (`#FFE800` + black) — 3 variants
  - `proof`: an open eye (`#00A95C` + black) — 3 variants
  - `crew`: three people (`#6F00FF` + black) — 3 variants
  - `first_ascent`: a flag on a peak (`#6F00FF` + black) — 3 variants
  - `fading_wall`: a flag breaking apart (`#6F00FF` + black) — 3 variants
  - `ticks_total`: a stack of seals (`#00A95C` + black) — 3 variants
  - `grade`: a wedge with a step (`#6F00FF` + black) — 3 variants
- **Review Page**: `docs/brand/marks/candidates/index.html` (verified at 160 px and 24 px on Light & Dark).

### 2. Badges and achievements (Strava trophies, Duolingo badges; the biggest batch)
- **Shape family pattern**:
  - Milestones: Discs
  - Firsts: Pennants
  - Feats: Shields
  *(The number goes in the shape as type, not drawn into the art).*
- **Milestones**:
  - Ticks: 10, 50, 100, 250
  - Run streaks: 4, 12, 26 weeks
  - Veks: 1k, 5k
- **Firsts**: first tick, first snag, first first-ascent, first proof, first crew.
- **Feats**: hold a wall all week, win a wall back, flash 5 in a set, tick every wall in a zone.
- **Grades**: V0 to V10+ (replacing the old plywood wedges with Swiss modernist geometric badges).

### 3. Ranks and podiums (Duolingo leagues model)
- **Division crests**: Base, Core, Prime, Apex (clean geometric heraldry replacing old `tier_0x` sprites).
- **Medals**: Gold (`#C9A227`), Silver (`#A8A9AD`), Bronze (`#B0703C`) — identical geometry, metal ink shifts.
- **Promote & Demote**: Crest moving up / ascending chevron vs crest moving down / descending chevron.

### 4. Set (season) art (Strava monthly challenges)
- **Set Badge**: A distinct architectural crest for each set, finished or not.
- **Set Poster / Key Art**: Hero banner illustration used at the top of the set screen and in recap.

### 5. Big moments (full screen, 160 px and up)
- **Tick stamp**: Large high-impact version of the seal mark.
- **Snag**: You take a wall (indigo slab sweeping in, claiming territory).
- **Overprinted**: You lost a wall (rival red intrusion).
- **Run extended & Run broken**: Celebration monolith vs shattered streak.
- **Division promotion**: Ascending league ceremony hero.
- **Set recap hero**: Climax card for the set wrap.

### 6. Reactions (kudos tokens, REQ-002)
- 3 to 5 tactile real-object tokens in exact inks:
  1. Chalked hand
  2. Fist bump
  3. Fire / flame
  4. Eyes / witness
  5. Clap

### 7. Crews (Heraldry)
- 12 crest emblems a crew can select from: real objects (mountain, falcon, carabiner, anvil, lightning, wolf, pine, hammer, etc.) rendered in chosen crew ink.

### 8. Avatars and banners
- 8 to 12 default climber profile avatars in Otl Aicher geometry.
- 6 to 10 unlockable profile banners (architectural textures, topo contours, route walls).

### 9. Empty states (600×400 spot illustrations)
- No ticks yet (fresh chalk bag / untouched wall)
- No crew (lone climber looking at monolith)
- No walls held (empty wall board)
- Between sets (reset in progress / tape peeling)
- Offline (disconnected wireframe)
- Nothing nearby on the map (distant gym silhouette)

### 10. Share cards (Strava shareable activity images)
- Background art templates for:
  - Tick share card
  - Snag share card
  - Set recap poster

### 11. App level
- App icon (512×512, light & dark variants) + one-colour notification icon (monochrome stencil).
- Splash screen.
- 3 to 4 onboarding illustrations.

