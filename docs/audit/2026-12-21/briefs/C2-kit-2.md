# Fix brief C2-kit-2

4 confirmed findings. Each was found by one reader and confirmed by a second who traced the code.

## style-3 (medium, effort S)
**Accent color (beta) recolors only half the app**

- File: `apps/web/src/styles/tokens.css:126`
- What goes wrong: Settings sheet > Accent color (beta) > Momentum (mapfirst/sheets/SettingsSheet.tsx:275, settings/MapPages.tsx:88) sets html[data-accent], which changes --indigo, --bar and --ink-yours-text but not --select. So .vekt-cta buttons and text-yours turn amber while every .vekt-glass-fill action, every GlassSwitch (settings/rows.tsx:70), the whole setter side and the hard-coded KIT_ACCENT '#FF4FA3' (climbsheet/zoneTint.ts:7: climb sheet at Memorial, all spray sheets) stay pink. A climber sees an amber Sign in beside pink switches and a pink Log tile.
- Suggested fix: Give --select/--on-select the same [data-accent] overrides and read var(--select) in zoneTint.ts; or remove the beta row.
- Second reader's note: The token gap is real: tokens.css:126-145 override --indigo, --on-accent, --accent-mark, --bar and --ink-yours-text but not --select/--on-select (tokens.css:59-60), and the row is live in the map-first Settings sheet (mapfirst/sheets/SettingsSheet.tsx:275, settings/MapPages.tsx:88). .vekt-glass-fill (design/sheet.css:10), GlassSwitch ON (settings/rows.tsx:70), the setter accent (setter.css:18) and KIT_ACCENT (climbsheet/zoneTint.ts:7) all stay pink. One correction: the finder's 'amber Sign in' example is wrong. Sign in (you/sheetParts.tsx:145) is a GlassTile fill and stays pink. What does turn amber is .vekt-cta and text-yours users still on the map-first path (log/TickMoment, filters/FilterSheet, spray non-glass branches). So the beta option recolors a minority of controls; the half-and-half result is real.

## fe-perf-12 (low, effort S)
**The halftone header photos are far larger than the space they fill**

- File: `apps/web/src/styles/tokens.css:559`
- What goes wrong: public/halftone/*.jpg are 900 px baseline JPEGs of 130-370 KB each. A new visitor's first screen is the welcome poster (screens/Welcome.tsx:146); its 305 KB picture is only discovered after the JS, CSS and welcome chunk load, so the poster shows its plain wash first. Opening the inbox sheet pulls 357 KB for a 168 px strip (mapfirst/sheets/InboxSheet.tsx:120).
- Suggested fix: Re-encode as WebP or AVIF at the displayed size (likely under 60 KB each) and preload the welcome picture from the welcome route.
- Second reader's note: Half right. The files are 900 px baseline JPEGs of 130-370 KB (hand-crimp 305 KB at Welcome.tsx:146, hand-edge 357 KB at InboxSheet.tsx:120), and they are CSS backgrounds (tokens.css:559-562), so the browser finds them only after the stylesheet and markup exist. But 'far larger than the space they fill' is wrong: a 390 px phone at 3x is 1170 device pixels wide, so the full-bleed poster and the ~358 px wide inbox strip both use the full 900 px width. Do not shrink the width. What remains is re-encoding (WebP/AVIF, saving on halftone dots unmeasured and dot patterns compress poorly) and preloading the welcome picture; for the inbox strip a cropped file of the 168 px tall band would also help.

## style-21 (low, effort S)
**.vekt-cta has a pink focus ring; glass buttons have a white one**

- File: `apps/web/src/styles/tokens.css:511`
- What goes wrong: .vekt-cta:focus-visible uses --accent-mark; design/glass.css:175-177 states the app's one focus ring is --fg, not the accent. Tabbing through a screen with both shows two ring colors.
- Suggested fix: Use var(--fg) for .vekt-cta's focus ring.
- Second reader's note: tokens.css:510-512 gives .vekt-cta:focus-visible a 2px --accent-mark (pink) outline, and it is the only rule for it (no later override found). The global ring (tokens.css:314) and glass ring (design/glass.css:175-177, with a comment saying the app has one focus ring, --fg, not the accent) are white. Keyboard-only, so low.

## motion-12 (low, effort S)
**Reduced motion does not stop CSS transitions that move or resize things**

- File: `apps/web/src/styles/tokens.css:842`
- What goes wrong: With Reduce Motion on, the global rule zeroes animation-duration but not transition-duration, so transition-driven movement still plays: the map board's boulder growing to 1.22 on select (setter/board/MapBoard.tsx:939, 300 ms), the lens item's scale (setter/day/lens/LensRow.tsx:379), [data-map-tools] sliding (tokens.css:892), and width/height bars (map/WallSheet.tsx:155-188, screens/Onboarding.tsx:159, beta/AddBetaSheet.tsx:190, setter/zone/ZoneParts.tsx:231, log/SendGauge.tsx:54).
- Suggested fix: In the reduce block, zero transition-duration for these (or for transform/width/height transitions generally), leaving colour and opacity fades.
- Second reader's note: styles/tokens.css:824-849: the reduce block zeroes animation-duration and scroll-behavior for everything but sets transition: none only for .vk-svg and the press/chip classes. Transform and size transitions without a motion-safe guard still run, e.g. setter/board/MapBoard.tsx:939 (transition-[transform] duration-300), setter/day/lens/LensRow.tsx:379 (transform 200ms inline), tokens.css:892 ([data-map-tools]). I did not open each of the listed width/height bars; the three I checked are as stated.

