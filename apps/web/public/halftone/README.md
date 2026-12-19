# Halftone photo set

Photos for the halftone restyle, in the treatment of the onboarding photo the owner liked
(2026-12-13). Since 2026-12-18 the seven the app uses are printed in the app icon's colours
(aubergine dots on magenta, the owner's pick); `climb-pillar` and `climb-roof` are still indigo.

**Every picture here is generated on this laptop (mflux, Z-Image Turbo). None is a photograph
of a real climber, and none shows a real route or boulder.** The four `climb-*` pictures are
only "the kind of climb" the owner described (steep overhanging rock, climber mid-move). Do not
caption them with a route name. Pictures of real climbs need photos the owner supplies.

Each picture has a `-dark.jpg`. The app is dark only (2026-12-14), so the `-light.jpg` of the four pictures it uses was deleted; the rest still have one, unused.
All are 900 px wide JPGs; `hand-crimp` is square (900 x 900), the rest are 4:5 (900 x 1117).
Use them as full-bleed `background-size: cover` images; they are not transparent.

| File (add `-light.jpg` / `-dark.jpg`) | What it shows | Intended screen |
|---|---|---|
| `hand-crimp` | Chalked hand crimping a small gym hold. The photo the owner liked, unchanged. | Onboarding / sign-in |
| `hand-edge` | Hand on a thin rock edge, long shadow down the wall | Empty states (no sends yet) |
| `hand-sloper` | Hand over a rounded gym hold, forearm in frame | Empty states, Gym tab header |
| `hand-reach` | Arm reaching up to a small hold on a gym wall. Weakest of the hands at small sizes. | Spare |
| `gym-reach` | Indoor climber from behind reaching for a hold (the round 1 and 2 sample) | Send moment, You header |
| `climb-arete` | Side view of a climber on a steep granite arete, rope visible | Send moment (new grade) |
| `climb-overhang` | Climber under a big overhanging prow, low angle | Wall taken / promotion |
| `climb-pillar` | Climber on the edge of a dark pillar. Mostly silhouette. | Spare |
| `climb-roof` | Climber at the lip of a roof. Mostly silhouette. | Spare |

Text over a photo: white passes on the dark-dot areas only when it sits on a fade or a glass
panel, as in `docs/prototypes/halftone/round2/`. Measure before shipping text straight on dots.

To print one: `python3 tools/halftone-photo.py RAW.png OUT.jpg`, adding `--contrast 0.8 --floor 0.1`
for every raw but `hand-crimp` and `gym-reach`. The raws, prompts and seeds are in
`docs/prototypes/halftone/assets/` (`raw/`, `treat-app.sh`, and the table in
`docs/prototypes/halftone/README.md`). The folder is about 4 MB in total.
