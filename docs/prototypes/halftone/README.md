# Halftone mock-ups: three directions (2026-12-13)

Phases 0 and 1 of the owner's redesign plan (`~/Desktop/anti-slop-design/handoff/02-vekt-plan.md`). Static pages only. Nothing in `apps/` was changed.

## How to open

- `index.html`: all three directions together, light or dark. Keys 1, 2, 3 open one direction with its eight screens and notes; 0 comes back; D switches light and dark.
- `a/`, `b/`, `c/`: one direction each. Add `?theme=dark` for dark and `?screen=NAME` for one screen at phone size (`map-menu`, `map-sent`, `map-more`, `climb`, `you`, `send`, `onboard`, `empty`).
- `shots/`: the side-by-side sheets sent to the owner.
- `before/`: the live app on 2026-12-13 at 390 px, light and dark, signed out.

The map uses the wall shapes and climbs from `docs/prototypes/flick-log/` (copied into `shared/map-data.js`). The pages are posed: nothing can be pressed.

## Audit of the live app (phase 0)

Looked at vektclimb.com at 390 px, signed out, in light and dark (`before/`). Gym and Feed only show a sign-in button when signed out, and You shows an example climber, so the signed-in versions of those three were **not looked at today**; the notes on them come from the signed-in screenshots other sessions saved on 2026-12-11 and 2026-12-12 (`docs/screenshots/log-kaya-flow-2026-12-11/`).

From the code, the app today: Chivo at weights 400 to 600 (`tokens.css` and `native/fonts.ts`; Hanken Grotesk is installed but only named in two map files), white and `#121214` pages, grey tiles, indigo `#6F00FF` for the main action and the active tab, pill buttons, hairlines, Remix line icons, five tabs.

**Keep**

- The map as the home screen, and the wall shapes on it.
- Hold colours on climbs. They match the tape on the wall, so no direction recolours them, and the map ground stays neutral so every colour reads.
- The 3D Climber DNA helix on You. Each direction puts it in a different frame and leaves the helix alone.
- Indigo as the accent, the plain wording, light and dark modes, Remix icons.
- The facts on a climb's page: colour and grade, place on the wall, set date, sends, your history, grade feel, stars, comments.
- The grade path on You.

**Change**

- The look is even from screen to screen: every screen is a white or black page with grey tiles and one indigo pill. Nothing is big, so nothing reads as the main thing. Each direction picks one large thing per screen.
- There is no imagery anywhere. Onboarding is a title and a list; signed-out Gym and Feed are one line and a button; a send has no picture. These are where the halftone photos go.
- Logging takes a tab, a list, a climb page and a sheet. With hold-and-slide on the map, the Log tab goes, and its other jobs (the climb list and filters, today's session and goals, logging a past day) need a new home. Each direction gives a different answer.
- The first visit opens on a "Which gym do you climb at?" sheet over a greyed map. That first screen is where an onboarding image belongs.
- The map with the game on still has a hatch on held walls and a grid on the floor. The 2026-12-12 decision took the dot texture off the plain map; the mock-ups draw the map flat in every direction.
- The climb page gives its top third to a small map crop and puts the timer above ratings and comments.

## The three directions

All three keep indigo `#6F00FF` as the accent, keep hold colours, keep the map and lists free of dot textures, and put photos only on You, the send moment, onboarding and empty states (C also puts a strip on the climb page).

| | A. Cut corner | B. Poster | C. Cut-up |
|---|---|---|---|
| From | the yellow and black brand board | the purple hero with huge type | the duotone photo collage |
| Shape | blocks with one cut corner, pills | hairlines, outlined pills, no cards | slanted edges, tilted panels |
| Type | Urbanist 700 to 800 for headings, Chivo for the rest | Chivo only, at 200 weight and very large, and at 400 small | Barlow Condensed capitals for headings, Chivo for the rest |
| Photos | black dots on indigo | deep indigo dots on lighter indigo, full-bleed, with the big word over them | line screen with grain, in indigo and orange, cut into panels |
| Hold menu | ring segments attached to the climb | three large words beside the thumb | three slanted tabs fanned above the thumb |
| Tabs | four: Map, Gym, Feed, You | none | three: Map, Feed, You |
| Climb details | a sheet over the map | a full page led by the grade | a full page with a panel strip |
| Climb list and filters | a Map / List switch on the map | a drawer pulled up from the bottom of the map | filters fade climbs on the map; the list is on each wall's page |
| Today's session | a pill under the gym name | in the drawer | first post on Feed while it runs |
| Logging a past day | a row on the climb sheet | a row on the climb page | in the logbook on You |
| Second colour | none | none | orange `#F08A4B`, only in photo panels |

The hold menu's shape is being worked on separately in `docs/prototypes/flick-log/` (fan, list, wedges, swipe, hold). The three shapes here show how each direction would dress it; they are not a pick.

## Sample photos

The plan says image slots stay flat until phase 3. These mock-ups use two test photos instead, because the question is what halftone does to the app and a flat box does not show that. Every one is labelled "Sample photo, not final" on the page. They were made on this laptop with the handoff's own scripts, with no dev server running.

| File | Prompt | Seed | Aspect |
|---|---|---|---|
| `assets/raw/hand-crimp-seed3.png` | climber's chalked hand gripping a small crimp hold on a grey climbing wall, studio light, high contrast, plain background, photograph | 3 | 1:1 |
| `assets/raw/climber-reach-seed11.png` | indoor bouldering, a climber seen from behind reaching high for a hold on a steep overhanging wall, plain pale wall, few large holds, hard side light, strong contrast, photograph | 11 | 4:5 |

Engine: `gen_image.py`, local, `mflux-community/z-image-turbo-mflux-q4`. The treatments are in `assets/treat.sh`, which re-makes every treated file from the two raw ones.

`assets/helix-light.png` and `assets/helix-dark.png` are the existing helix renders from `docs/screenshots/helix-blender/`, made smaller.

## Where this differs from the handoff

- Folder: the plan says `docs/redesign/` on a `claude/redesign-explore` branch; this is `docs/prototypes/halftone/` on `claude/beautiful-merkle-3ee39d`, as the task asked.
- Screens: the plan says Map, wall sheet and You; these are the map as the logger, a climb's details and You, plus the image moments.
- Before-screenshots: the plan lists eight screens at two widths; these are the six main screens plus onboarding at 390 px, signed out.
- Checkpoint 0 (what survives) was not asked before phase 1. The mock-ups assume: hold colours stay, the map stays flat and unrestyled, the helix stays.
- The brief says the app ships Hanken Grotesk and calls the map a halftone map. The code loads Chivo, and the map's dot texture was removed on 2026-12-12.
- `references/inspiration/` in the skill folder is empty. The three boards were read from the screenshots on the Desktop dated 2026-12-13 (2.35, 2.47 and 2.48 AM).
- The checklist's typecheck, unit and e2e runs were skipped, since nothing in `apps/` changed.

## Photo set for the app (2026-12-13)

Made for the restyle session; treated files are in `apps/web/public/halftone/` (see its README),
remade with `bash assets/treat-app.sh`. All generated locally with
`gen_image.py --engine local --aspect 4:5`; none is a real route. The hands end with
"hard side light, deep shadows, strong contrast, plain pale background, sharp focus, photograph, no text";
the climbs end with "climber large in the frame, plain pale overcast sky behind, hard side light,
deep shadows, strong contrast, sharp focus, photograph, no text".

| Raw | Prompt start | Seed |
|---|---|---|
| `raw/hand-halfcrimp-seed21.png` | extreme close-up of a climber's chalked hand in a half crimp on a thin edge of grey granite, knuckles raised | 21 |
| `raw/hand-sloper-seed5.png` | close-up of a climber's chalked hand pressed flat over a rounded sloper hold on a grey climbing wall, wrist and forearm in frame | 5 |
| `raw/hand-reach-seed14.png` | close-up of a climber's arm reaching up, fingertips just catching a small hold on a grey climbing wall, chalk dust in the air | 14 |
| `raw/climb-arete-seed31.png` | side view of a climber mid-move on a steep overhanging granite arete, body tensioned, one arm reaching for the next hold, no rope | 31 |
| `raw/climb-arete-seed64.png` | low angle view of a climber on a severely overhanging granite prow, arms locked off, one leg flagged out, no rope | 64 |
| `raw/climb-prow-seed17.png` | a climber with a heel hook on the sharp prow of a tall dark boulder, silhouette against a bright sky, seen from the side, no rope | 17 |
| `raw/climb-roof-seed42.png` | a climber hanging from the lip of a big overhanging roof on a dark boulder, feet cut loose from the rock, seen from the side, no rope | 42 |

Two more were generated and thrown away: a hand pinch (seed 8, near-copy of the half crimp) and a
face climb (seed 9, feet standing on nothing). The model drew ropes despite "no rope".
