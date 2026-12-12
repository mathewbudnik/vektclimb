# Spray walls: a tap gets the hold's real shape

The owner chose this as the first piece of hold detection ("build tap-each-hold marking first"). Whole-wall outlining and
combining photos are later work.

## What staff see
Tapping a hold in the hold editor drops the round outline at once, as before. A moment later it changes to the hold's own shape.
The count line reads "Finding the shape" meanwhile. If nothing hold-shaped is found, the round outline stays and can be dragged
into place as before. No new screen.

## Approaches
1. **Model on the phone (chosen).** SlimSAM-77 (Apache-2.0) with onnxruntime-web (MIT) in a web worker. Free, photos stay on the
   phone. Costs a one-time download of about 29 MB and a few seconds for each new part of the wall.
2. **Model on a server.** Faster on old phones, but it is a paid service.
3. **Colour and edge rules, no model.** No download, but it missed white holds on the grey wall in the drawn-wall test.

## How it works
- The photo is read in square pieces a third of its longer side, on a half-step grid, so a tap is always near the middle of one.
  The last few pieces read are kept; another tap in the same piece takes about 0.1 s.
- The tap is the model's one prompt. Its best-scoring answer is traced into at most 16 points. It is not used when it is larger
  than any hold (a tap on bare wall), scores under 0.85 or is ragged. A bolt-sized answer is not used unless a larger one
  around the tap scores nearly as well.
- The shape replaces the round outline only if nobody has touched that hold meanwhile. It adds no undo step of its own.
- Any failure (no model files, a bad outline, a piece edge cutting the hold) leaves the round outline.

## Files the app downloads
`tools/fetch-hold-model.mjs` puts the runtime (onnxruntime-web 1.31.1) and the two model files into the ignored folder
`apps/web/public/hold-model/`, checking each against a fixed SHA-256. `npm run deploy` runs it before the build. Nothing is
committed and `package.json` gains no dependency. A native build made after fetching would bundle the files.

## Measured
The app's own code, run in desktop Chromium on two real wall photos about 1150 px wide:

| | Steep wall | Other wall |
|---|---|---|
| Taps at a hold's middle that got a shape | 81 of 85 | 80 of 86 |
| Taps beside the bolt that got a shape | 81 of 85 | 80 of 86 |
| Taps on bare wall that got a made-up outline | 2 of 80 | 2 of 80 |

The holds that keep the round outline are mostly small footholds. "Middle" is the middle of the outline the model itself gave for a
tap beside the bolt, so these counts show consistency, not agreement with a person's tracing. Full-size photos and a real phone are
not yet tried.

## Dimmed wall and holds on holds (owner, 2026-12-12)
- Chosen holds stay bright and the rest of the wall is dimmed (the existing 45%): while picking a problem's holds (once one is picked),
  and in the hold editor (every marked hold).
- A hold on top of another is dimmed unless it is chosen itself. A tap already goes to the smallest outline under it.
- In the hold editor a second tap on the picked hold adds a hold on it, when the shape found there is clearly smaller (under 60% of the
  area) or nothing is found (and the round outline would itself be that much smaller). A tap on one of the picked hold's point handles still moves or adds a point.
