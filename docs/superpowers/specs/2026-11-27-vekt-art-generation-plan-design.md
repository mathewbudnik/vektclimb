# VEKT art generation plan (Nano Banana)

Status: draft for the owner, 2026-11-27. Approach A (style bible first) picked by the owner the same day.

## 1. Why

The owner wants VEKT to have as much personality and creative design as possible. The flows are close
to shippable on Phosphor placeholders, and the art phase needs a plan that covers everything a
climber sees: backgrounds, icons, templates, crew pictures, avatars, defaults, and the moments that pop
up during play. Art is being generated with Google's Nano Banana (Gemini image) through Gemini and
Antigravity.

The first Gemini batch (`apps/web/public/assets/sprites/`, commit `50a3b21`) shows the risk this plan
fixes: it came out in a Swiss-poster navy/orange/yellow style that doesn't match the Indigo audit,
with labels like `[01 MAP` baked into the pixels and opaque paper backgrounds. Without one locked
anchor and a pipeline, every batch drifts.

### 1.1 What "alive" means (owner, 2026-11-27, after two test rounds)

The owner's references for personality are **Duolingo and Clash Royale**: their celebrations feel
alive. Keep VEKT's current style (the indigo palette and the faceted cube-head climber, which the
owner liked); take the *aliveness* from those two, not their look.

What makes them alive is mostly motion and reaction, not still images:
- **A character who reacts to you** (Duolingo): the climber cheers, slumps, gloats, gets knocked
  off. Squash on landing, overshoot, settle.
- **The reward is the show** (Clash Royale): anticipation before the reveal (wobble, crack, burst),
  pieces arriving one at a time, things slamming down, a small screen shake.
- Numbers count up, the run flame flares, and haptics land on the same beat as the art.

What this changes in the plan:
- Nano Banana's main job is the **cast and props**: the climber in key poses and the objects that
  get opened, flipped or slammed. Section 6.5 moments come before the icon families.
- The icon tests (sheet 1 swords/person, then the 4×3 You/Contested/Flash/Bounty grid) didn't land
  with the owner, and the coin didn't read as a bounty at all. Icons stay on Phosphor until the
  moments are working; revisit them after.
- Motion gets its own pass per moment (8.4), checked by feel in a running prototype, not on a sheet.

**Spike result (2026-11-27, owner: rejected).** `art/spikes/take-wall.html` animated code-drawn
primitives (a plain cube for the wall, the climber as one still image, faint shards on a flat indigo
field). It read as nothing: the cube isn't a wall, nothing is a reward, and motion on empty shapes
isn't a celebration. Lesson: **the look comes first and has to be real illustration**: a
recognisable climbing wall with holds, a reward object worth getting, light and depth behind it, a
character drawn in a celebrating pose. Only once a still frame looks like a game reward screen does
it get animated, from layered parts of that art. Hand-coded shapes are placeholders only.

**Still tests (2026-11-28, owner).** Three take-a-wall stills from Gemini: A summit flag, B ink
takeover, C trophy wall. The owner liked A best but called it over the top and AI-looking ("the
climbing wall looks kind of ridiculous"). A restrained A swung to a plain poster. A strict Proun
version (an indigo wedge through a red slab) was too abstract: "I can't really tell what's going
on." The target sits between those two.

### 1.2 Research: how proven apps make reward moments (2026-11-28)

- **Built as rigs, not paintings.** Duolingo builds characters in Rive from modular poses and
  state machines (8 head × 8 body animations combine into 64+ variations), and its motion team
  owns lesson-complete screens. Spotify Wrapped moved its animation from engineers to motion
  designers and used Rive for 2025. ([Rive on Duolingo](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life),
  [Rive on Duolingo's creative technologists](https://rive.app/blog/creative-technologists-duolingo-s-solution-to-the-designer-to-developer-handoff),
  [Spotify engineering on Wrapped 2023](https://engineering.atspotify.com/2024/1/exploring-the-animation-landscape-of-2023-wrapped),
  [Rive on Wrapped 2025](https://rive.app/blog/spotify-used-rive-for-spotify-wrapped-2025))
- **Abstract shapes carry energy; the text carries the meaning.** Wrapped is a toolkit: a shape
  grammar, a palette and motion rules. The shapes never have to "say" anything, because big type and
  the user's own data do. ([It's Nice That on Wrapped 2022](https://itsnicethat.com/features/spotify-wrapped-campaign-identity-2022-graphic-design-301122),
  [Spotify Design on Wrapped 2022 motion](https://spotify.design/article/making-moves-designing-motion-for-2022-wrapped))
- **One clear reward object.** Apple Fitness shows locked awards as flat monochrome and earned ones
  as full-colour 3D medals; the change itself is the payoff. Clash Royale's chest hides the value
  until the opening, and the build-up is the core of the moment.
  ([iDownloadBlog on Apple's animated badges](https://www.idownloadblog.com/?p=349154),
  [Deconstructing Clash Royale](https://mobilefreetoplay.com/?p=887),
  [Rive chest animation](https://contra.com/p/cgBYLNQU-treasure-chest-opening-animation-in-rive))
- **AI looks like AI when a single generation gets dropped in unedited.** Studios use the output
  as raw material: keep the pose and idea, redraw clean vector, cut the extras, composite.
  ([Fahrenheit](https://www.fahrenheitmarketing.com/services/strategy/why-your-ai-images-look-like-ai-and-how-to-fix-it/),
  [UX Collective on de-slopifying](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9),
  [Evil Martians on AI plus illustrators](https://evilmartians.com/chronicles/ai-vs-human-illustrators-ai-plus-human-illustrators))

**What this means for VEKT (Claude's read, owner to confirm):** every still so far asked one
picture to do everything (tell the story, look rich, be the reward) and got either a busy painting
or an unreadable poster. Split the jobs:
1. **The reward object is the wall itself, as a token.** Draw the real wall's silhouette from the
   map geometry, extruded like a medal or badge. It flips from the rival's red to your indigo, the
   way Apple's awards go from grey to colour. It's concrete (it's *your* wall, its real shape) and
   graphic at the same time. It's vector from real data, so AI isn't needed for it.
2. **Abstract Proun shapes are the energy behind it:** wedges and bars that burst out when it
   flips. They don't have to explain anything.
3. **The text does the telling:** "Arch is yours." is big and plain.
4. **The climber is the character:** AI-made poses, redrawn as clean vector parts, react beside the
   token.
5. **Motion is built as a rig** (Rive, or SVG parts + `motion`), with the build-up as the core.

## 2. Goals, non-goals, anti-goals

**Goals**
- One complete list of every art asset the app needs, each with where it shows, size, format,
  static or animated, and its states.
- A prompt kit that makes any batch, by anyone (owner, Antigravity, Claude writing prompts), match the
  same style.
- A short pipeline from a Gemini output to a file wired into `apps/web`.
- An order that follows the reset (`docs/reset-2026-11-24.md`): log a climb, then the tick moment, then
  profile and map.

**Non-goals**
- Writing product code. Wiring assets in is a later plan per flow.
- Picking the final app icon or wordmark. The identity marks (`AT1`–`AT4`, `I1`–`I4`) are still in the
  owner's audit. This plan only says how to produce the winner in every size.
- Video or 3D renders.

**Anti-goals (a failure even if the files exist)**
- Batches that look like they came from different apps.
- Blurry raster icons at 18–24 px.
- AI art sold to users. Anything paid or tied to a paid tier gets an artist's final
  (see 4.3).
- Art that slows the map or the log. Art never blocks a log or delays the tick.
- System emojis, purple-to-blue gradients, glows, or soft drop shadows.

## 3. Constraints

- **Style anchor:** the Indigo audit (`docs/DESIGN_AUDIT_SPEC.md`, PNGs in
  `docs/screenshots/indigo-audit/`). It's the owner's latest direction. Where it disagrees with the
  Nov-23 art direction (white paper, flat 1-bit), the audit wins and `DESIGN.md` should get a dated
  line once the style bible is approved. *Claude's call.*
- **Nano Banana facts (third-party sources, checked 2026-11-27; confirm in Google's docs):**
  - Up to 14 reference images per prompt in Gemini or the API. Antigravity caps it at 3, so every
    family's reference set below is ranked and the first 3 are the ones that matter.
  - Outputs are 1K, 2K or 4K, in about ten aspect ratios from 21:9 to 9:16. Generate at 2K.
  - No real transparent backgrounds. Asking for PNG doesn't give alpha. Generate on a flat key colour
    and cut out afterwards (section 7).
  - It draws text badly at small sizes. No text in any generated asset. Text is always live type in
    Chivo.
- **Who runs it:** the owner or Antigravity runs Gemini. Claude writes prompts, cleans up and wires in.
  Claude never calls an image API, spends money, or uploads the owner's files without a yes.
- **Shared UI files:** Antigravity owns UI and design files on `pilot`. Check
  `docs/DESIGN_HANDOFF.md` before wiring into `Profile.tsx`, `Stack.tsx`, `Board.tsx`, `Planes.tsx`,
  `WeekResult.tsx`, `DivisionCrest.tsx` or `profile/helix/*`.
- **Product facts the art must respect:** 18+ audience (edgier emblems such as Skull, Bomb and Oni are
  fine). Floor 7 is **Terranova**. There is no "Supernova" (the `supernova` banner id in
  `identityCatalog.ts` needs a rename; follow-up). Rewards are never random, and celebrations
  scale with rarity (rewards catalogue §7). Reduced motion: every animation has a still end frame
  and a fade-only version.
- **Phosphor stays** as the placeholder until each family's art is approved and wired.

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Style bible first: one approved master sheet, then whole families generated against it, in flow order | About a day up front. Every later batch matches. |
| B | Art per flow, as each flow is built | Faster start, but it drifts the way the first batch did. |
| C | Gemini for concepts only, all finals redrawn by hand | Most consistent, most labour, and loses the personality Gemini brings to big art. |

A borrows one rule from C: **anything shown at 48 px or smaller is rebuilt as a clean SVG**, using
Gemini's output as the drawing to trace.

### 4.1 What Nano Banana is good for here

| Use | Examples | What ships |
|---|---|---|
| **Final art** | Moment posters, mascot poses, avatars, crew pictures, backgrounds, empty states, onboarding, share templates | WebP from the cleaned output |
| **Concept to trace** | Icons, map markers, crests, emblems at small sizes | Hand-built SVG polygons in `--vk-*` tokens |
| **Motion parts** | The pieces of an animation (seal halves, crown, sparks, the poster with and without the climber) | Separate layers, animated in CSS or `motion` |

Nano Banana never produces animation itself. Motion is always parts plus code.

### 4.2 Rarity and how loud the art gets

Celebration scales with rarity (rewards §7). Line → toast → card → full screen. The art per tier:
- **Line:** icon only, no image.
- **Toast:** icon plus a small spot illustration (96 px).
- **Card:** a 1:1 poster (320 px shown) plus parts motion.
- **Full screen:** a 9:16 poster, parts motion, haptics (`design/haptics.ts`).

### 4.3 The AI art rule in practice

"No AI art sold" (business model). Free, earned and default art can be AI-made. If a cosmetic is ever
sold or gated behind a paid tier, its shipped art is an artist's final, and the Gemini version is only
a brief. Each row below is marked **free** unless noted.

## 5. Style bible (phase 0, do this first)

### 5.1 The anchor, in words (paste at the top of every prompt)

> VEKT style. Flat vector illustration built from sharp faceted polygons, like folded paper or cut
> polymer. Every form has exactly three tonal planes lit from the top left at 135°: a light top plane,
> a mid front plane, a dark side plane. Strict palette, no other colours: electric indigo #6F00FF,
> periwinkle #C3A8FF, citron #E5D849, vermilion #F15060, aubergine #171326, paper #F4F3EE, white
> #FFFFFF. Solid fills only, crisp hard edges, no outlines, no gradients, no glow, no soft shadows,
> no texture except where asked. Bold, simple silhouettes readable at small size. Off-centre,
> confident composition with generous empty space. Energy of a climbing gym: athletic, cheeky, a bit
> rebellious, adult. No text, no letters, no numbers, no logos, no watermark.

### 5.2 Negative block (paste at the end of every prompt)

> Avoid: gradients, purple-to-blue blends, glow, bloom, lens flare, drop shadows, 3D render, clay,
> plastic shine, photorealism, outlines or strokes, hatching, noise, paper texture, text, letters,
> labels, frames, borders, UI mockup, emoji style, cute kawaii faces, extra colours outside the
> palette.

### 5.3 Consistency rules

1. Every prompt = anchor block + family template + subject line + negative block. Never write a
   freehand prompt.
2. Always attach the reference set for the family (5.5), master sheet first.
3. One subject per image. For sets (avatars, emblems), generate a 3×3 grid sheet in one image so the
   set shares a hand, then cut it up.
4. Background: solid **#00FF00** for anything that needs a cut-out (icons, parts, avatars, markers);
   paper **#F4F3EE** only for full-bleed art.
5. Same light direction every time (top left, 135°), matching `DivisionCrest.tsx`.
6. Ink meaning holds: indigo = you, vermilion = rivals, citron = selected / earned highlight, aubergine
   = shadow and focal plinths. A rival never wears indigo.
7. Generate 4, keep 1 for hero art (bible, character sheet, full-screen moments). Generate 2 for
   everything else, and make every set (avatars, emblems, crew pictures, icon concepts) as 3×3 grid
   sheets, so ~170 files take roughly 150 generations, not 700. Log every kept prompt (8.1
   `prompts.md`) so it can be re-run.
8. If an output drifts, add the drifted image's fix to the subject line, not to the anchor. The anchor
   only changes by the owner's say-so, with a dated line here.

### 5.3a Meaning inks (the only colours added to the core seven)

The anchor's seven inks cover chrome and most art. A few families carry meaning in their own colours,
and for those the subject line adds their inks, and the palette-snap step (8.2) uses core + those
inks. *Claude's call, from the builder check.*

| Family | Extra inks | Source |
|---|---|---|
| Division crests, league hero, week result (DV-01/02, MO-14/15) | that floor's `hi/mid/sh/dark` four, e.g. Terranova `#FFC778 #FF4E2A #871022 #2B040D` | `DivisionCrest.tsx` ramps |
| Mastery medals, podium (GL-06, MO-15) | bronze, silver, gold ramps from the same file | `DivisionCrest.tsx` floors 0–2 |
| Style glyphs and mastery (GL-04, MO-12) | Steep `#FF48B0`, Crimp `#0078BF`, Slab `#00838A`, Compression `#914E72`, Dyno `#407060` | art direction §1 |
| Run flame (GL-02, MO-13) | Run orange `#FF6C2F` | art direction §1 |
| People (characters, avatars) | depends on the faces decision (owner question, section 11) | — |

Prompts name the extra inks by hex in the subject line. They never go into the anchor block.

### 5.4 The master reference sheet

One 16:9 image, 2K, made from the anchor and the three audit PNGs as references. It contains:
- the seven palette swatches as faceted cubes;
- the "you" icon and "contested" icon from the audit, redrawn;
- one climber character (the crew crown-climber, full body, mid-move);
- one cube wall in each state (held, contested, fading, selected);
- one paper background tile with the 6.5% aubergine dot grid.

The owner reviews it Keep / Tweak / Reject. When kept, it's saved as
`art/bible/master-sheet.png` and is reference #1 for everything after. A second sheet,
`art/bible/character-sheet.png` (the climber in front, three-quarter and side views, plus 4 poses),
is made right after and is reference #1 for anything with a person in it.

### 5.5 Reference sets (ranked; Antigravity uses the first 3)

| Family | 1 | 2 | 3 | 4+ (Gemini only) |
|---|---|---|---|---|
| Icons, markers, glyphs | master sheet | `indigo-palette.png` | `indigo-motion.png` | `indigo-surfaces.png` |
| Characters, avatars, mascot | character sheet | master sheet | `indigo-crew.png` | kept avatars so far |
| Moments, posters, backgrounds | master sheet | `indigo-tick.png` | `indigo-map.png` | character sheet |
| Crests, emblems, banners | master sheet | `indigo-tick.png` (crest strip) | a kept emblem | `indigo-surfaces.png` |
| Templates (share, poster, TV) | master sheet | `indigo-system.png` | `indigo-tick.png` | kept moment poster |

## 6. Asset inventory

Columns: **ID** · **Element** · **Where it shows** · **Size / format** (shown size; source is 2K) ·
**Motion** · **States** · **P** (priority: P0 = log + tick, P1 = profile + map, P2 = crew + divisions,
P3 = launch polish).

Formats: **SVG** = hand-traced vector in `--vk-*` tokens. **WebP** = raster at 1×/2×/3× with a PNG
fallback only for share images. **Parts** = layered pieces for motion.

### 6.1 App identity

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| ID-01 | App icon | Home screen, PWA | 1024 master → 512, 192, maskable 512, 180 apple-touch; PNG from SVG | — | light, dark | P3 |
| ID-02 | Favicon | Browser tab | 32, SVG | — | light, dark | P3 |
| ID-03 | Wordmark lockup | Sign-in, TV, share footer | SVG | — | on paper, on indigo, on aubergine | P3 |
| ID-04 | Launch splash | PWA start | 9:16 WebP | mark folds in, 600 ms | — | P3 |
| ID-05 | Notification icon | Push (later) | 96, monochrome SVG | — | — | P3 |
| ID-06 | Link preview | OG image for shared links | 1200×630 PNG | — | default, crew invite | P3 |

The mark itself comes from the owner's `AT`/`I` audit pick, not from new generation.

### 6.2 UI icons (SVG, rebuilt from concepts)

The 12 Direction-A glyphs already exist as SVG in `icons.tsx` and the audit, with CSS motion. They
need a refine pass, not new generation. The rest of the UI still uses Phosphor and needs the same
treatment.

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| UI-01…12 | map, divisions, crew, you, send, clean, respect, lead, flash, attack, contested, fading | Tab bar, feed reactions, map key | 18/24/38, SVG | existing `k-*` keyframes | idle, active, pressed; per surface paper / indigo / aubergine / coral | P0 refine |
| UI-13 | log (stamp) | Log button, wall sheet | 24, SVG | stamp press | idle, pressed, disabled | P0 |
| UI-14 | sent / flash / tick marks | Climb row chips | 18, SVG | pop on toggle | off, on | P0 |
| UI-15 | close, back, more, plus, check | Sheets, headers | 24, SVG | — | default, pressed | P0 |
| UI-16 | share, copy, invite | Crew, tick moment | 24, SVG | — | default, copied | P1 |
| UI-17 | bell, settings, search, filter, info, lock | Headers, settings | 24, SVG | — | default | P1 |
| UI-18 | camera, video, comment | Feed (18+, comments and video allowed) | 24, SVG | — | default | P2 |
| UI-19 | offline, sync, held (queued) | Offline notice, queued logs | 18, SVG | sync spin | offline, syncing, done | P0 |
| UI-20 | proof (witness) | "Get proof, +10" | 18, SVG | — | none, proofed | P1 |

### 6.3 Climbing glyphs (SVG)

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| GL-01 | Veks bolt (XP) | Everywhere XP shows | 18/24, SVG | count-up flick | — | P0 |
| GL-02 | Run flame (weekly streak) | Profile, tick moment, week result | 18/38, SVG | flicker loop when live | live, at risk, out | P0 |
| GL-03 | Seal | Seals count | 18, SVG | — | — | P1 |
| GL-04 | Styles: Steep, Crimp, Slab, Compression, Dyno | Style chips, helix, mastery | 24, SVG | — | default, active (style ink) | P1 |
| GL-05 | Tier bands | `TierSelector` pills | 18, SVG | — | each tier, selected | P1 |
| GL-06 | Mastery medals | Profile mastery | 38, SVG | sheen on earn | bronze, silver, gold | P1 |
| GL-07 | Level badge | Profile, tick level-up | 38, SVG | — | per level band (1–4, 5–9, 10–14, 15–20) | P1 |

### 6.4 Map markers (SVG, sit on the isometric map)

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| MK-01 | Area marker | `AreaMarkers.tsx` | 32–44, SVG | — | yours, rival, contested, open | P1 |
| MK-02 | Bounty marker, hold | `map/BountyMarkers.tsx` (bounties branch) | 32, SVG | idle bob | open, claimed | P1 |
| MK-03 | Bounty marker, climb | same | 32, SVG | idle bob | open, claimed, share left | P1 |
| MK-04 | Bounty marker, sealed | same | 32, SVG | slow shimmer | sealed, broken | P1 |
| MK-05 | FA open | Fresh sets | 32, SVG | — | open, taken | P1 |
| MK-06 | Live session pin | Who's climbing now | 24, SVG | pulse | you, crewmate, other | P2 |
| MK-07 | Wall state caps | `IsoWall` faces | code, not art | — | held, contested, fading, selected | — |

MK-07 stays in code (`IsoWall`/`Dither`). It's listed so nobody generates it.

### 6.5 Moments (the pop-ups)

Each moment is **key art + parts + a motion spec**. Copy is live type from the voice spec, never in
the image.

| ID | Moment | Tier | Key art | Parts for motion | Motion (≤ 1.2 s, then still) | P |
|---|---|---|---|---|---|---|
| MO-01 | Tick (stamp and sentence) | line/toast | ink stamp shape | stamp, splat | stamp drops, squash, splat ring | P0 |
| MO-02 | Take a wall ("Arch is yours.") | full screen | 9:16 poster: climber topping out on a faceted wall, indigo | climber, wall, citron burst | wall flips to indigo, burst, climber settles | P0 |
| MO-03 | First wall ever | full screen, stays | 9:16 poster, bigger, the crown | climber, crown, confetti shards | crown drops onto climber | P0 |
| MO-04 | Near miss ("2 ticks to take it") | toast | spot: climber reaching, one hold short | hand, hold | reach pulse | P0 |
| MO-05 | Lose a wall ("Ana took Arch") | card | 1:1: wall cracking to vermilion | wall halves | crack + tilt, no celebration | P0 |
| MO-06 | Bounty! +XP | card | 1:1: bounty coin/plaque in citron | plaque, sparks | plaque slams in, count-up | P0 |
| MO-07 | Sealed reveal | card | 1:1: sealed capsule, aubergine with citron seam | top half, bottom half, light rays, reward plaque | shake 2×, seal breaks, halves fly, plaque counts up | P0 |
| MO-08 | +10 bounty share | toast | spot: small split plaque | — | slide in | P0 |
| MO-09 | First ascent! | card | 1:1: flag planted on a fresh wall | flag, wall | flag plants and unfurls | P0 |
| MO-10 | Take line ("You took the Cave from Ana") | line | none; uses UI-11 attack glyph | — | glyph swipe | P0 |
| MO-11 | Level up | line, or card if a screen unlocks | 1:1: level badge on plinth | badge, plinth | rise from plinth | P1 |
| MO-12 | Mastery gold | card, stays | 1:1: style medal + climber in that style | medal, climber | medal sheen | P1 |
| MO-13 | Run kept (weekly streak) | toast | spot: flame | flame | flare | P1 |
| MO-14 | Week result: promoted / safe / dropped | full screen | 9:16 per outcome: climb up the slab stack / hold steady / slide down | crest, slabs | crest rises or drops a slab | P2 |
| MO-15 | Week result: podium | card | 1:1: 3-step podium, citron cap for 1st | podium blocks, crest | blocks cascade up (as `k-pod`) | P2 |
| MO-16 | "Bounties +N" week line | line | none; GL-01 + MK-04 glyph | — | — | P2 |
| MO-17 | Crew quest complete | card | 1:1: crew mascot holding the crown up | mascot, crown | crown lift | P2 |
| MO-18 | Crew took an area ("Low Tide took Portside") | toast | spot: crew flag on area | flag | plant | P2 |
| MO-19 | Month poster | full screen + share | 9:16 poster template, the month's held walls | — | — | P3 |
| MO-20 | Gym title | full screen + TV | 9:16 big card | crown, wall | — | P3 |

Background for all full-screen moments: indigo `#6F00FF` field, as in `indigo-tick.png`. Lose and
drop moments use aubergine, never vermilion full-bleed.

### 6.6 People: avatars and crew pictures

VEKT has no avatar component yet. Proposal (*Claude's call*, owner can veto): every climber gets a
**default faceted avatar** picked deterministically from their name (like `starterLoadoutFor`), can
swap to any other default, and can upload a photo later. The default set is AI-made and free.

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| AV-01 | Default avatars, 24 | Profile, roster, feed, podium, TV | 40/64/128 shown; 512 WebP | — | — | P1 |
| AV-02 | Avatar ring | Around any avatar | code, uses division colour | — | per division (9), crew leader crown | P1 |
| AV-03 | Avatar placeholder | Loading, deleted user | SVG | — | — | P1 |
| CR-01 | Crew mascot (crown climber) | Crew header hero, quest complete | 320 shown; WebP + parts | idle sway | idle, celebrate, losing | P2 |
| CR-02 | Default crew pictures, 12 | Crew header, roster, TV, invite | 64/128 shown; 512 WebP | — | — | P2 |
| CR-03 | Crew banner presets, ~10 | Crew header strip, leader picks (flows spec) | 1170×390 WebP, Swiss/Bauhaus compositions in the palette | — | — | P2 |

Avatar subjects (24, one grid sheet of 9 at a time): faceted heads in the climber's style, mixed
skin tones and hair, some wearing beanies, chalk on faces, a few with headphones, one with a helmet;
plus 6 non-human (chalk bag, crimp hand, shoe, carabiner, sloper face, crash pad with eyes). Adult,
not cute.

Crew picture subjects (12): shield, flag, monogram-free crests built from the shape kit (slab, bar,
disc, wedge) in different ink pairings, so no two crews look alike.

### 6.7 Identity cosmetics (`identityCatalog.ts`)

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| IC-01 | Emblems: Oni, Bomb, Skull, Kitsune, Shaka, Dice, Rocket, Split, Phantom, Bolt, Crown, Duel, plus the 8 starter climbing emblems (crimper, dyno, slab, roof, jug, anchor, crux, chalk) | Player card, roster, feed | 38 SVG (traced) + 256 WebP for the card | `k-emblem-pop` on equip | locked, unlocked, equipped; rarity frame starter / specialist / champion / seasonal | P1 |
| IC-02 | Banners, 10 | Player card background, profile header | 1170×390 WebP via `artworkUrl` | slow drift for champion only | locked, unlocked | P1 |
| IC-03 | Card trims | Player card edge | code (CSS borders), per trim | sheen on champion | — | — |
| IC-04 | Set Banner (wall-shaped, in your ink) | Profile | code from wall geometry | — | normal, gold edge | — |
| IC-05 | Rarity frames | Around emblems and banners | SVG | — | 4 rarities | P1 |

Titles are text only.

### 6.8 Divisions

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| DV-01 | Division crests ×9: Bronze, Silver, Gold, Platinum, Diamond, Spectre, Jade, Terranova, Alphane | Divisions strip, roster, avatar ring | exist in `DivisionCrest.tsx`; refine pass to match bible, SVG | existing `div-*` sheen | locked, current, passed | P2 |
| DV-02 | League hero background | Divisions top card | 1170×600 WebP, aubergine plinth with the floor's ink | — | per division (9) | P2 |
| DV-03 | Promotion / drop band art | Board rows | code | — | — | — |

### 6.9 Backgrounds, empty states, onboarding

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| BG-01 | Paper dot grid | App background | CSS pattern (code) | — | — | — |
| BG-02 | Paper grain | Map print surface (exists `print/paper-grain.png`) | keep | — | — | — |
| BG-03 | Aubergine plinth texture | Focal cards | CSS (code) | — | — | — |
| ES-01 | No crew yet | Crew | 240 shown, WebP | idle | — | P2 |
| ES-02 | No ticks yet ("Everyone's a punter on day one") | Profile | 240, WebP | — | — | P1 |
| ES-03 | No walls held | Profile, crew walls | 240, WebP | — | — | P1 |
| ES-04 | Offline | Map offline notice | 160, WebP | — | — | P0 |
| ES-05 | TV empties: no holders, no crews, no fresh sets, no FAs | `tv/Tv.tsx` | 480, WebP | — | 4 | P3 |
| ES-06 | Error / not found | Router | 240, WebP | — | — | P3 |
| OB-01 | Sign-in hero | Onboarding step 1 | 9:16 WebP | — | — | P1 |
| OB-02 | Kaya import | Onboarding step 3 | 1:1 WebP | — | — | P1 |
| OB-03 | How-to 1–3: log a climb, take a wall, hold it with your crew | Onboarding | 1:1 WebP + parts | small loop each | 3 | P1 |

### 6.10 Templates (share and screens)

| ID | Element | Where | Size / format | Motion | States | P |
|---|---|---|---|---|---|---|
| TP-01 | Session share card | Share after a session (Strava-style) | 1080×1920 and 1080×1080; frame art WebP, data drawn live | — | default, took walls, flashed | P1 |
| TP-02 | Player card | Crew, profile | code (`PlayerCard.tsx`) with IC art | — | — | — |
| TP-03 | Crew invite card | Invite link, share | 1080×1080; art + live code `K7M2QX` | — | — | P2 |
| TP-04 | Week result share | Divisions | 1080×1920 | — | promoted, safe, dropped, podium | P2 |
| TP-05 | Month poster | Month end | 1080×1920 + print A3 | — | — | P3 |
| TV-01 | Gym TV idle and frames | `tv/Tv.tsx` | 1920×1080 WebP backgrounds | slow drift | idle, leaderboard, FA wall | P3 |

### 6.11 Retire

The first sprite batch (`public/assets/sprites/ui_icons`, `ui_minimal`, `ui_refinements`,
`domain_tokens`, `v_progression`, the `wedge_*` PNGs) is replaced by the families above. Only
`vekt_marks/ticks_offset_twin.svg` is in use (`TickMoment.tsx:93`); it stays until MO-01/MO-02 ship.
Delete the rest only once nothing references it, and only on the owner's yes.

**Count:** about 170 finished files across 11 families (counting sets by their members), of which
P0 is about 30.

## 7. Prompt kit

### 7.1 Prompt shape

```
[ANCHOR BLOCK 5.1]
[FAMILY TEMPLATE]
Subject: [one line from the tables below]
[NEGATIVE BLOCK 5.2]
```

### 7.2 Family templates

- **Icon concept:** "A single icon on a solid #00FF00 background, centred with 15% padding, 1:1. Built
  from at most 9 faceted polygons. Must read at 24 pixels. Isometric where it has depth."
- **Map marker:** "A single map pin icon on solid #00FF00, 1:1, seen from slightly above to sit on an
  isometric map. A faceted base plinth under the symbol. At most 7 polygons."
- **Moment poster (full screen):** "A vertical 9:16 poster, solid indigo #6F00FF background. The
  subject sits in the upper 60%; the bottom 35% stays empty indigo for live text. Off-centre, heroic,
  dynamic diagonal."
- **Moment card:** "A square 1:1 illustration on solid #00FF00. The subject fills the centre 70%."
- **Motion parts:** "The same illustration as the reference, but split: show only [part], alone, on
  solid #00FF00, same scale and position as in the reference."
- **Character / avatar sheet:** "A 3×3 grid of nine separate square portraits on solid #00FF00, even
  gutters, each a head and shoulders of a different adult climber in the VEKT faceted style, same
  light, same scale."
- **Emblem sheet:** "A 3×3 grid of nine separate emblems on solid #00FF00, even gutters, each a bold
  badge-like symbol with a faceted plinth."
- **Background / banner:** "A wide 3:1 abstract composition in the VEKT shape kit: slabs, bars,
  discs and wedges, at most five pieces, two angles from 0/15/30/45°, 40% empty space, weight towards
  the left so text can sit on the right."
- **Empty state / onboarding spot:** "A square spot illustration on solid #00FF00, one climber
  character from the character sheet doing [action], with a small faceted prop. Humorous, dry."

### 7.3 P0 subject lines (write these first)

| ID | Subject |
|---|---|
| Bible | "A brand reference sheet on paper #F4F3EE, 16:9: a row of seven palette cubes; a faceted person icon and a crossed-swords icon; one full-body climber mid-move reaching for a hold; four isometric cube walls (indigo with periwinkle top, red-and-white, pale fading, indigo with citron top); a small square of paper with a faint aubergine dot grid." |
| Character | "Character turnaround of one adult climber: front, three-quarter, side, plus four poses (reaching, topping out with arms up, chalking up, falling onto a pad). Faceted, indigo body planes, citron and vermilion accents, cube head with no face details." |
| MO-01 | "An ink stamp impact: a chunky faceted indigo stamp mark with a citron splash ring." |
| MO-02 | "The climber standing on top of a tall faceted indigo wall, one arm raised, a citron starburst behind." |
| MO-03 | "The climber on a wall top lifting a citron faceted crown overhead, shards of indigo and citron flying." |
| MO-04 | "The climber's faceted hand stretched towards a hold just out of reach, a gap between them." |
| MO-05 | "A faceted indigo wall block split down the middle, the right half turning vermilion, falling apart; aubergine background instead of #00FF00." |
| MO-06 | "A thick faceted citron bounty plaque, like a minted coin crossed with a gym hold, with small indigo sparks." |
| MO-07 | "A sealed capsule made of two faceted aubergine halves joined by a glowing citron seam line, a wax-seal-like disc on the front." (then parts: top half, bottom half, seal disc, rays) |
| MO-08 | "The bounty plaque split into two pieces, one small." |
| MO-09 | "A vermilion and citron faceted flag planted on top of a fresh white wall block with paper-clean faces." |
| UI-13/14/15/19 | One icon concept each: stamp; check; lightning (flash); a cross; a back chevron; a cloud with a slash; two circling arrows. |
| GL-01/02 | "A lightning bolt as a faceted citron and indigo prism." "A faceted flame of orange #FF6C2F with citron core." (Run orange is the one allowed extra ink.) |
| ES-04 | "The climber sitting on a crash pad holding a phone with no signal, shrugging." |

P1–P3 subject lines get written per batch, from the "Key art" and "Subjects" columns, before that
batch runs.

### 7.4 Batch order

0. Bible + character sheet → owner Keep/Tweak/Reject.
1. P0: MO-01…10 key art and parts, UI-13…15/19, GL-01/02, ES-04, UI-01…12 refine.
2. P1: avatars, emblems, banners, markers (needs the bounties branch merged for MK-02…05 to wire),
   glyphs, onboarding, profile empties, session share.
3. P2: crew mascot, crew pictures and banners, divisions, week result, crew moments.
4. P3: identity sizes (after the mark pick), TV, month poster, gym title, error pages, OG image.

Each batch ends with a contact sheet the owner marks Keep / Tweak / Reject before anything is wired.

## 8. Pipeline: Gemini output to the app

### 8.1 Folders

```
art/                                  # repo root, not shipped
  bible/                              # master-sheet.png, character-sheet.png
  raw/<family>/<id>-<n>.png           # every kept Gemini output, untouched
  prompts.md                          # one entry per kept output: id, date, prompt, refs, tool
apps/web/public/art/<family>/         # shipped files
  <family>-<name>[-<state>]@<scale>x.webp
apps/web/src/design/art/<family>/     # traced SVGs as React components / sprite symbols
```

Families: `id`, `ui`, `glyph`, `marker`, `moment`, `avatar`, `crew`, `emblem`, `banner`, `division`,
`empty`, `onboarding`, `template`, `tv`. Names are kebab-case and match the IDs' plain names (e.g.
`moment-sealed-reveal-top@2x.webp`, `marker-bounty-sealed.svg`).

Raw PNGs are untrusted downloads: keep them in `art/raw/`, run any Python on them with `-I`.

### 8.2 Clean up (every raster)

1. Cut the #00FF00 key to alpha (a small script with a tolerance and 1 px edge choke so no green
   fringe).
2. Snap colours to the palette: quantise to the 7 inks plus that family's meaning inks (5.3a), no dither,
   so stray off-palette pixels vanish and fills go flat.
3. Trim to content, pad to the target aspect, centre per the template.
4. Export WebP at 1×/2×/3× (quality 85). Share images also PNG.
5. Check against budgets: icons 0 (SVG), spots ≤ 25 KB @2×, cards ≤ 60 KB, full-screen ≤ 150 KB,
   any one screen ≤ 300 KB of art.

### 8.3 Trace (anything ≤ 48 px)

1. Run the cleaned concept through `vtracer` (polygon mode) to get starting shapes.
2. Rebuild by hand as a 48×48 viewBox of ≤ 12 polygons, like the audit glyphs, with fills as
   `var(--vk-lit|mid|shadow|spark|rival)` so `[data-surface]` remapping works.
3. Group moving pieces in named `<g class="vp-…">` so the `k-*` keyframes can drive them.
4. Check at 18 px on paper, indigo, aubergine and coral.

### 8.4 Motion

- **Parts + CSS / `motion` (default).** Each moment's parts are positioned layers. Short choreography
  (≤ 1.2 s) uses CSS keyframes (as `tokens.css` `k-*`) for icons and the `motion` library (already in
  `package.json`) for moment sequences and count-ups. Every animation has a still end frame;
  `prefers-reduced-motion` gets a fade only.
- **Lottie:** not used now. Add it only if a moment needs path morphing that parts can't do, and then
  author it by hand in After Effects or Figma from the same parts.
- **Sprite sheets:** avoid; only for a frame-by-frame effect (e.g. ink splat), max 12 frames,
  one WebP strip.
- Haptics fire on the beat the art lands (`design/haptics.ts`).

### 8.5 Wiring

- Emblems and banners go in through the existing `artworkUrl` hooks in `identityCatalog.ts`.
- Icons replace Phosphor through `icons.tsx` (a `<VektGlyph>` as the audit proposes, keeping
  `iconPaths` for monochrome map overlays).
- Each family is wired in its own per-flow plan, checked in the browser at 390 px and desktop with a
  screenshot, per the CLAUDE.md verification rule.

## 9. Left to the builder

- The exact cut-out and palette-snap script (any language; Python with `-I` on raw files).
- Which tool traces, as long as the result is hand-cleaned polygons in `--vk-*` tokens.
- Batch sizes inside a phase.
- P1–P3 subject lines, written from the inventory before each batch.

## 10. Calls Claude made (owner can veto)

1. The Indigo audit is the style anchor, over the Nov-23 white-paper art direction.
2. Generate on #00FF00 and cut out, since Nano Banana has no transparency.
3. ≤ 48 px is always a hand-traced SVG.
4. Default avatars (24, AI-made, free) plus photo upload later; no avatar component exists yet.
5. Motion is parts plus CSS / `motion`; no Lottie for now.
6. Lose and drop moments use aubergine, not full-bleed vermilion, so a loss never looks like a
   celebration.
7. Raw outputs and prompts live in `art/` at the repo root; shipped files in `apps/web/public/art/`.
8. The first sprite batch is retired once replacements ship.
9. Core seven inks plus per-family meaning inks (5.3a), not one strict palette everywhere.
10. Generation volume: 4-keep-1 only for hero art, 2 for the rest, grid sheets for sets.

## 11. Open for the owner

1. **Faces. Decided 2026-11-27 (owner): faceless cube heads**, as in the crew render. Avatars vary by
   head colour planes, hair/beanie/helmet shapes, chalk marks and props, never by skin tone or facial
   features; AV-01 subjects follow that. Original question: faceless cube-head figures (as in the crew render) or human faces with skin tones and
   hair? Every character, avatar, mascot and moment inherits this, and it's the first thing the
   character sheet locks.
2. **Paid cosmetics.** Will any emblem, banner or crew banner ever sit behind the climber tier? If yes,
   those rows need an artist's final and the AI version is only a brief.
