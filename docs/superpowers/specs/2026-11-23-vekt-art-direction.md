# VEKT art direction: the rules

Status: draft for the owner to correct row by row, 2026-11-23. Replaces the three generated directions in `2026-11-23-vekt-identity.md`.

## Where this comes from

The owner picked three real works:

- **El Lissitzky, Proun 1D (1920).** A black-and-white lithograph with a few solid forms held in tense, off-centre balance and a lot of white space.
- **El Lissitzky, Proun 99 (c. 1923–25).** Metallic paint that catches the light.
- **Anton Stankowski, Berlin layout (c. 1969).** A city identity made from fixed rules: the same pieces placed the same way on every sign, poster and form.

They also set one rule for the icon: one or two colours, simple, recognisable from across a room. The icon is parked for now.

The method follows Stankowski. We don't put the art in the app. We pull a few rules out of it, and each layer of the app follows its rules. When a new screen comes along, it gets built from the rules, not invented.

The structure below follows the design-system layers: tokens (colour, type, spacing, edges, motion), then shapes and icons, then where everything is used.

## 1. Colour

From Proun 1D: true black on white. From Proun 99: metal, but only where something was earned.

| Token | Value | Use | Never |
|---|---|---|---|
| Paper | `#FFFFFF` | Every background | Cream or off-white, a named AI tell |
| Ink | `#000000` | Text, rules, solid shapes | Tinted near-black such as `#111` |
| Quiet ink | `#6B6B6B` | Secondary text only (5.3:1 on white) | Shapes or large areas |
| Primary: electric indigo | `#6F00FF` (6.7:1 on white) | VEKT's own colour. Your walls, your numbers, your crew, the active tab | Gradients, glows, or blends into other colours |
| Rival | Riso Bright Red `#F15060` | Walls other people hold | Errors or warnings |
| Overprint | Indigo and red layered, not mixed | Contested walls on the map only (in the map's own print style) | Anywhere else |
| Player ink | From the rewards catalogue | That player's walls and banner only | App chrome |
| Run | Riso Orange `#FF6C2F` | The run (weekly streak) flame and its number | Anything else |
| Veks | Riso Yellow `#FFE800` | The veks bolt icon only (never yellow text on white) | Text |
| Seals | Riso Green `#00A95C` | The seal count icon | Hold-coloured seal ticks keep their hold colour |
| Style inks | Steep `#FF48B0` pink, Crimp `#0078BF` blue, Slab `#00838A` teal, Compression `#914E72` burgundy, Dyno `#407060` hunter green | The style's chip when active, its chart, its share of the grain bar | Ownership, chrome |
| Gold, Silver, Bronze | Metallic inks | Podium rewards and titles only | Anything not earned at a podium |

Rules:
- Colour means meaning (decided 2026-11-23, owner): every stat and style has one ink, taken from real risograph inks so they sit together, and keeps it everywhere (icon, chart, celebration). Indigo is still you and red is still rivals; ownership colours never go to stats.
- Indigo is always a flat, solid ink. Purple-to-blue gradients are the most common AI-generated tell, so indigo never fades, glows or blends.
- The Purple starter ink (`#765BA7`) sits too close to indigo and needs replacing in the rewards catalogue.
- Tones come from halftone dots or dithering, never from grey fills (the 1-bit rule). Quiet ink is the one exception, and it's for text only.
- Metal is the only place light appears. A slow sheen in motion, nowhere else, carries Proun 99.

## 2. Shape kit

From Proun 1D: a few solid forms, off balance, with white space doing half the work.

The four pieces:

| Piece | Form | Reads as |
|---|---|---|
| Slab | Rectangle, any proportion | A wall, a hold, territory |
| Bar | Long, thin rectangle | Progress, time, a line of climbs |
| Disc | Circle | A person, a live session, a point |
| Wedge | Right triangle, a slab with a diagonal cut | Direction, a take, momentum |

Composition rules:
- Solid fills only. No outlines. The map is outside the shape kit (see the note under the table in section 6).
- Square corners inside compositions. (App chrome follows the proven-app skeleton, which rounds cards and chips.)
- At most five pieces in one composition.
- At most two angles in one composition, picked from 0°, 15°, 30° and 45°. Two angles together give the Proun tension; one angle is calm.
- At least 40% of the frame stays empty.
- Off-centre. The weight sits towards one corner, never in the middle.
- Shapes never carry text. Text sits beside a shape, not on it (from the Berlin layout).

Where compositions appear: crew banners, take and lose moments, empty screens, the month poster, and the gym TV idle screen.
Where they never appear: lists, forms, settings, the wall sheet's climb list.

## 3. Type and layout

From the Berlin layout: one typeface, fixed placement. **Layout anatomy comes from proven apps (decided 2026-11-23, owner):** each screen copies the skeleton of its closest Strava or Duolingo screen (where the header sits, what's bold, what's centred, cards, chips, tabs). VEKT's identity sits on top of that skeleton: indigo, Chivo, Phosphor duotone, the seal, volts, motion, and generated illustrations.

| Rule | Value |
|---|---|
| Typeface | **Chivo** (Omnibus-Type, free), one family only. Regular 400 for text, ExtraBold 800 for headings and big numbers. Chosen 2026-11-23; see the note below the table. |
| Sizes | 13, 15, 17, 24, 40, 64 px. Nothing in between. |
| Numbers | Tabular figures so columns line up. Big numbers are 40 or 64. |
| Case | Sentence case. No all caps, no monospace, no slash-separated labels. |
| Alignment | As the proven app does it. Screen titles centred in the header (Strava). Body text and card content flush left. Celebration moments may centre. |
| Grid | 4 columns on a phone, 16 px side margins, 8 px base unit. |
| Zones | Top: where you are (gym, division). Middle: the picture (map or composition). Bottom: the data (rows). The order is the same on every screen. |
| Separation | White rounded cards (16 px radius) on a light grey page, as Strava's You tab. Hairline rules between rows inside a list. No drop shadows. Pill chips for filters (Strava's sport chips), active chip outlined in indigo. Tabs are underlined, never boxed. |
| Copy | Follows the voice doc: show the score, don't narrate it. |

**Why Chivo.** These are Claude's reasons; the owner can veto.
- **Its weight matches the shapes.** VEKT's art is solid slabs and bars. Type sitting next to heavy solid shapes needs a dense, dark bold or it looks thin and weak. Chivo's heavy weights are some of the densest among the free grotesks.
- **Numbers are VEKT's loudest type.** Chivo's figures are sturdy and easy to tell apart at 64 px, and it stays plain at 13 px.
- **It's a gym face, not a startup face.** Chivo is slightly old-school and industrial, closer to hardware, plywood and bolts than to a SaaS dashboard. Hanken and Public Sans are cleaner, but more anonymous.
- **It isn't an AI default.** Inter, Space Grotesk, Geist, IBM Plex and Archivo are what generated designs reach for. Chivo isn't one of them.
- **One family does everything** (the Berlin rule). No second typeface. Chivo Mono is excluded too.
- **To check when building:** tabular figures in the shipped font files, and how the 800 weight looks at 24 px.

## 4. Icons and images

**Decided 2026-11-23 (owner): no code-drawn images.** Icons, illustrations and pictures come from real assets, not shapes typed out as SVG coordinates. Every hand-coded attempt (shape-kit icons, printed blocks, race bars) read as flat or unclear.

- **Icons: Phosphor, duotone style** (MIT licence, phosphoricons.com). The line layer is black; the second tone is indigo when the thing is yours or the tab is active, white otherwise. Current picks: map-trifold (Map), ranking (Divisions), users-three (Crew), user-circle (Profile), check-fat (ticks).
- **Unique images: generated, then picked by the owner.** Gemini or Nano Banana (or Figma AI) for one-off pictures and custom marks, exported as SVG or PNG. Every generated asset is checked before use: no fake text, no stray artefacts, fits the inks.
- **The tick is Phosphor's seal-check** (owner's pick, 2026-11-23), spinning in like a medal with the ink registering after (see the motion study on the identity canvas).
- **Colour by meaning (decided 2026-11-23):** tab icons are one ink (indigo when active, white when idle). The seal tick takes the hold colour of the boulder you sent; a rival's tick on your wall prints red. Podium finishes get Phosphor's medal in gold, silver or bronze, with the biggest moment in the app (burst in, wobble, one sheen), because they are rare.
- **Motion on icons is wanted** (owner, 2026-11-23): icons should react, e.g. the duotone fill sliding in when a tab turns active or a tick landing. Timing follows section 5.
- Every icon has a text label in the tab bar. No icon stands alone without one.
- The shape kit (section 2) stays for layout compositions only if the owner keeps it; it is no longer the source for icons.
- **The race bars are dropped** as drawn: the owner couldn't tell what they were. The gym race needs a clearer form.

## 5. Motion

From the Prouns: forms that look mid-assembly. Every movement is a piece finding its place.

| Move | What it does | Time |
|---|---|---|
| Slide | A piece moves along one straight axis | 240 ms |
| Turn | A piece rotates to one of the set angles | 240 ms |
| Settle | A small overshoot, then rest | Added to the end of a slide or turn, 120 ms |
| Cut | Instant swap, used for reduced motion | 0 ms |

Rules:
- One thing moves at a time. Nothing loops, pulses or drifts.
- Motion answers something the player did or something that happened in the game. Nothing moves on its own to get attention.
- With reduced motion on, every slide and turn becomes a cut.

Game moments:

| Moment | Motion |
|---|---|
| Log a send | A bar extends along its axis and settles |
| Take a wall | Your indigo slab slides onto the wall along the wall's direction and settles. 480 ms, the one long move. |
| Lose a wall | Your slab slides off and the rival's red slab slides in |
| New set | The wall's slab is cut away and the wall shows open |
| Podium earned | The only sheen: light passes once across the metal |

## 6. Where each part gets its rules

| Part | Colour | Shapes | Type and layout | Motion |
|---|---|---|---|---|
| Map | Only the inks change: indigo for yours, red for rivals, white paper | Not used. The map keeps its own look | Top zone above it, data rows below | Take, lose, new set |

**The map is its own world (owner, 2026-11-23).** These rules are for the UI around the map, not the map itself. The map stays the 3D interactive gym built from Plastic's data: iso walls with halftone faces, grey pads in front of each wall, pan, zoom and turn. It takes the new inks (indigo, red, white paper) and loses the floor-plan outlines (stairs, balcony, buildings). It may get more design later, beyond plain wall panels, but the shape kit and the slab drawing don't apply to it.
| Wall sheet | Ink; your rank in indigo | None in the climb list | Rows with hairlines, big numbers at 40 | Slides up from the bottom |
| Take and lose moments | You or rival | One composition, at most five pieces | One big number and one name | The long take move |
| Standings rows | Your row in indigo | None | Tabular numbers, flush left | None |
| Crew banner | Crew ink | One composition from the kit, made with the banner editor | Name beside it, not on it | Pieces settle when the banner is saved |
| Profile DNA | Player ink | One bar per style (Steep, Crimp, Slab, Compression, Dyno). Stronger style: longer, thicker bar; the antistyle is the thinnest. Bars cross at the composition's angles. | Edge per style as plain rows below it | Tap: bars turn and slide into a straight row, which becomes the mastery tree. Level up: that bar extends and the composition settles. |
| Tab bar | Ink; the active tab in indigo | Four kit icons | Labels at 13 | None |
| Buttons and actions | Ink | None | Bold words, underlined when they're links | None |
| Onboarding | Ink | One composition per screen, at most | Large question at 40 | Slides between steps |
| Month poster | Player ink plus metal if earned | Composition from the month's data | Big numbers at 64 | Built one piece at a time when opened |
| Gym TV | You or rival per climber; crew inks | Idle composition | Big type, readable from 5 m | Take and lose, shown large |

## Open rows for the owner

1. ~~Main ink.~~ **Decided 2026-11-23:** electric indigo `#6F00FF` is the primary colour. Black stays for text and rules.
2. ~~Ribbon or bars.~~ **Decided 2026-11-23:** the DNA is crossed bars that straighten into the mastery tree on tap. The curved ribbon is dropped; the owner said it looks bad. The ribbon already built on `pilot` gets replaced at build time.
3. ~~One or two angles.~~ **Decided 2026-11-23:** two angles per composition, for the Proun tension and so the DNA bars actually cross. App chrome stays at 0°; angles only appear inside compositions.
4. ~~Where metal appears.~~ **Decided 2026-11-23:** podiums only. Long holds keep the Bleed screen; Dynasty shows in plain type.
5. ~~Typeface.~~ **Decided 2026-11-23:** Chivo. The owner's pick from an eight-way test, confirmed as Claude's call on design grounds.
