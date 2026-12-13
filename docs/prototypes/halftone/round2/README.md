# Halftone round 2: glass controls with halftone photos

Open `index.html`. Round 1 is one folder up and unchanged.

## What the owner said about round 1 (2026-12-13)

- The only screen they really liked was direction B's onboarding: one full-bleed halftone photo, the thin VEKT word, one line of copy, two buttons. They liked it for being the most minimal.
- They still want the liquid glass look for buttons and icons.
- Much of the rest read as too playful and not professional enough. They named the angled and stacked photo panels.

## What this round keeps and drops

- Kept: that onboarding screen, first in every row. One straight full-bleed photo per image screen, deep indigo dots on indigo.
- Dropped: cut corners, tilted or stacked panels, the orange second colour, giant grades and words on working screens, uppercase small labels. DESIGN.md's "Keep out" list already ruled out several of these; round 1 should have checked it.
- Working screens follow DESIGN.md: white or `#121214` page, Chivo 400 to 600, title 17, heading 22, body 15, meta 13, indigo only on the active or primary thing.

## The three variants

They differ only in how glass meets the photo.

1. **Glass buttons.** The liked screen with glass buttons. Copy and buttons sit on the fade at the bottom of the photo. Round icon buttons on a photo are glass over the dots.
2. **Glass sheet.** The photo runs to the bottom. A glass sheet over it holds the copy and buttons, and the dots show through it. On You the name sits on a glass card over the photo.
3. **Glass on the map only.** The liked screen as it was, solid buttons. Glass only on the controls that float over the map. You has no photo.

The map, the confirmation bar and the climb sheet are the same in all three.

## Where each glass piece starts from

Per DESIGN.md "How surfaces and effects get built". All are HTML and CSS with `backdrop-filter`; none is SVG.

| Piece | Reference |
|---|---|
| `.glass` values (tint, blur 22 px, saturate 180%, edge highlights) | `docs/prototypes/flick-log/template.html`, the glass version the owner asked for |
| Floating tab bar, a capsule with the active tab in a lighter inner pill | iOS 26 tab bar as in Apple Music and the App Store |
| Gym name and session capsules, round buttons at the map's edge | Apple Maps floating controls |
| Confirmation bar | the flick-log prototype's glass toast |
| Climb details sheet with a grabber over the map | Apple Maps place card |
| Glass buttons and sheet over a photo | Apple Music Now Playing controls over artwork; Instagram story reply pill |

Still SVG: the map's walls and climb dots, drawn from gym data, and Remix icons. DESIGN.md allows both.

These references were named from memory of those apps. No screenshots of them were collected for this round.

## Checks

- Every screen captured at 390 x 844, light and dark, with no console errors and nothing overflowing the phone.
- Text contrast measured against the pixels actually rendered behind each text run (text hidden, 5th-percentile pixel). Everything passes 4.5:1, or 3:1 for text of 24 px and up.
- Blur over the dots is 9 px, so the dots soften but still read as dots.

## Not in this round

- The game layer (wall ownership colours, Crew / Individual switch, crown line) is still not drawn.
- The hold menu belongs to the petal-menu session. `ref/` holds two of its screenshots, copied unchanged.
- No new photos. Another session had dev servers running, so no image generation was run.
- Gym and Feed with content, the climb list and filters are not drawn.
