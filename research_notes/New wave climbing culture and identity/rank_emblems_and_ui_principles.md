# Rank emblems, tier ladders, reward objects and the UI principles behind them

Research status note for the report writer: web search and fetch were weak for this topic. Fandom, Liquipedia, Epic's help page and Chess.com's help page blocked or failed on fetch, and no search result described the actual artwork of any game's rank icons. Structural facts (tier counts, divisions) are sourced. Visual descriptions of emblems are NOT sourced anywhere below; where I give them they sit under Inferences and are labelled "recalled, unverified" (from my own background knowledge, to be checked against the images before a 3D artist relies on them). Apple HIG and Material Design were read in full from primary pages and are solid.

## 1. How the rank ladders are built (structure, divisions, rendering, small-size reading)

### Takeaway
Every ladder surveyed uses the same skeleton: roughly 7 to 10 named tiers, 3 to 5 sub-divisions inside each, and an uncapped "leaderboard" top tier shown as a number rather than a new icon. Sourced detail on the artwork itself was not found; the sourced facts are about structure and about which cues are carried by colour versus shape.

### Cited Findings
- Valorant: nine core ranks Iron to Radiant; every rank except Radiant has 3 tiers (25 ranks total); Radiant is limited to the top 500 players in a region; Immortal and Radiant show a number for standing comparison. Launch-era icons were criticised because some ranks were hard to tell apart at a glance; a fan redesign (not official) made silhouettes more distinct per rank and used more intuitive colours. Ascendant (green) was added in Episode 5. — [PC Gamer](https://www.pcgamer.com/all-valorant-ranks-list/); [Wikipedia Valorant](https://en.wikipedia.org/wiki/Valorant); [Dexerto fan redesign](https://dexerto.com/valorant/valorant-players-incredible-rated-overhaul-solves-icon-complaints-1362347); [Win.gg](https://win.gg/news/here-are-all-the-valorant-ranks-in-order-after-episode-5/)
- League of Legends: Emerald was inserted between Platinum and Diamond in the 2023 changes; a report says Riot planned to overhaul emblems and regalia with the helmet-style emblems removed and replaced by winged borders; Reddit reaction summarised by Dot Esports said the winged borders felt less prominent than the helmets and less tied to Runeterra regions. Riot's own patch post contains no emblem design rationale. — [Dot Esports](https://dotesports.com/?p=532244); [Riot: Changes to Ranked in 2023](https://www.leagueoflegends.com/en-us/news/game-updates/changes-to-ranked-in-2023/); [Clutchpoints](https://clutchpoints.com/league-of-legends-emerald-rank-climbing-easier)
- Overwatch 2: eight skill tiers (Bronze, Silver, Gold, Platinum, Diamond, Master, Grandmaster, Champion) plus a Top 500 title; 5 divisions per tier numbered 5 (lowest) to 1 (highest). Champion was added in the Season 9 rework. — [Blizzard news](https://overwatch.blizzard.com/en-us/news/23857518/initializing-systems-updating-competitive-play-for-overwatch-2/); [esports.gg](https://esports.gg/guides/overwatch/all-overwatch-2-ranks-explained)
- Apex Legends: Rookie, Bronze, Silver, Gold, Platinum, Diamond, Master, Apex Predator; EA says every ranked tier except Master has four subdivisions (IV to I); Apex Predator is the top 750 players per platform (leaderboard position, not fixed threshold). Some third-party sources disagree on whether Rookie has divisions. — [EA Help](https://help.ea.com/en/articles/apex-legends/ranked/) (via search summary; the direct fetch timed out); [Dexerto](https://dexerto.com/apex-legends/apex-legends-ranks-explained-ranked-reloaded-splits-tiers-in-order-1842058)
- Rocket League: Bronze, Silver, Gold, Platinum, Diamond, Champion, Grand Champion, Supersonic Legend; Epic says each rank has four Divisions (I to IV); Hotspawn says tiers I to III exist Bronze through Grand Champion; Supersonic Legend has no tiers or divisions and is placed by MMR points. The two sources conflict on division/tier counts. — [Epic Help](https://www.epicgames.com/help/en-US/c-Category_RocketLeague/a000084481) (search summary); [Hotspawn](https://www.hotspawn.com/rocket-league/guide/all-rocket-league-ranks-explained)
- CS2 Premier: no icon ladder; the CS Rating number is coloured by band (Gray, Light Blue, Blue, Purple, Pink, Red, Gold), each band 5,000 points wide, and the colour is display only. Sources disagree on whether Red (25,000+) or Gold (30,000+) is the top band. — [PC Gamer](https://www.pcgamer.com/counter-strike-2-ranks-premier); [metabot.gg](https://metabot.gg/en/cs2/guides/cs2-premier-rating-explained); [One Esports](https://www.oneesports.gg/counter-strike-2/new-cs2-ranking-system-cs-rating-colors/)
- Dota 2: since Nov 2017 a seasonal system of eight ranked tiers (Herald through Divine, plus Immortal above); each rank except Immortal has five stars; Immortal shows a leaderboard position. — [Wikipedia Dota 2](https://en.wikipedia.org/wiki/Dota_2); [PC Gamer](https://www.pcgamer.com/dota-2-gets-multi-tiered-rank-medal-system/); [Dexerto](https://dexerto.com/dota2/dota-2-ranks-explained-seasonal-medals-mmr-distribution-1718475)
- Street Fighter 6: leagues Rookie, Iron, Bronze, Silver, Gold, Platinum, Diamond, Master, each with five ranks (Rookie lacks sub-ranks); a single Japanese Red Bull source says Master was later split into High, Grand and Ultimate Master with Legend as the top 500. — [Red Bull](https://www.redbull.com/us-en/street-fighter-6-ranked-system); [TechRadar](https://www.techradar.com/how-to/street-fighter-6-online-ranks)
- TFT and Chess.com leagues: not retrievable (Riot TFT page surfaced only in search; Chess.com help 404). See Gaps.
- Commercial rank-icon asset packs describe the common construction: a small number of base emblem shapes shared across tiers, four metal colours (Bronze, Silver, Gold, Platinum), and 4 to 5 division variants; clear symbols such as shields, laurel wreaths, gems, fists and swords are said to help players recognise tier instantly. — [BeeMax pixel rank emblems](https://beemaxstudio.itch.io/pixelart-rank-emblems-for-your-project); [LayerLab tier icon pack](https://layerlab.itch.io/2d-tier-icon-pack-1)

### Inferences
- Structural convention (sourced above, pattern is inference): a nine-tier ladder with 3 sub-divisions matches the Valorant model exactly (Iron to Radiant = nine). Overwatch (5) and Dota (5 stars) use five; Apex and Rocket League four. Three is the lightest to read and fits VEKT's nine tiers.
- The top tier is consistently handled as a different kind of thing: no sub-divisions, a numeric leaderboard position (Valorant Radiant/Immortal, Dota Immortal, Overwatch Top 500, Apex Predator, SF6 Legend). Useful pattern for a final VEKT tier.
- CS2 shows a "colour-only" ladder is possible when the badge is a number; it carries tier in hue alone, which does not satisfy colour-blind or silhouette-first readability.
- Recalled, unverified (my own background knowledge, not from fetched sources; check images before using): Valorant icons are a flat-shaded shield/chevron-like faceted badge whose silhouette adds angular wing or spike elements at higher ranks, with the sub-tier shown as 1 to 3 small pips or a Roman/number on the badge; Overwatch 2 icons are a round metallic emblem with a tier-specific crest and a small division numeral below; Apex ranked badges are a hex/diamond-like faceted gem form that gains a frame and plates per rank, and Predator is a distinct red-black skull-like badge; Rocket League badges are a metallic shield-shaped crest with a rank numeral/chevrons, and Supersonic Legend is a distinct white swirling emblem; Dota medals are a round medallion where Herald through Divine add wing-like side pieces and the star count is drawn as small stars along the bottom, Immortal being a distinct gold flaming design; LoL uses a crest/regalia on a banner or wings (the 2023 move to winged borders is cited above). These descriptions need verification.

### Gaps
- No source describing how any official rank icon looks (silhouette, material, parts added per tier), or how each reads at 24 to 48 px. Fandom, Liquipedia and official rank-art pages blocked or were not returned.
- No official TFT, Chess.com league or Riot emblem-design write-up.
- No GDC Vault talk specific to rank emblems found.

## 2. General design rules stated for rank emblems (silhouette, consistent base, material progression, restraint, small size)

### Takeaway
No practitioner source on rank-specific rules was retrieved. The strongest sourced rules come from Apple HIG and Material Design (simplicity, one concept, consistency of detail level, details lost at small sizes) and from player criticism of Valorant's launch icons (silhouettes too similar). The remaining rules below are inference.

### Cited Findings
- Valorant launch icons drew criticism for ranks being hard to distinguish at a glance; the fan fix was more distinct silhouettes and more intuitive colours. — [Dexerto](https://dexerto.com/valorant/valorant-players-incredible-rated-overhaul-solves-icon-complaints-1362347)
- Apple (app icons): "Embrace simplicity"; find one concept and express it with a minimal number of shapes; an icon with fine visual features can look busy under shading and details are hard to discern at small sizes; avoid extremely thin line weights and sharp corners which lose crispness at small size; avoid nonessential text. — [Apple HIG: App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons.md)
- Apple (document icons, 16 px): consider reducing complexity in small versions; remove detail lines altogether at 16x16 and keep only the core shape; "uncomplicated shapes and a reduced palette of distinct colors". — [Apple HIG: Icons](https://developer.apple.com/design/human-interface-guidelines/icons.md)
- Asset-pack practice: a few shared base shapes, four metal colours, sub-division variants. — [BeeMax](https://beemaxstudio.itch.io/pixelart-rank-emblems-for-your-project)
- Rank-icon thumbnails are designed to work both as a long banner and a square crop; ArtStation Highguard Ranked UI breakdown traces the work from a Figma art spec to Unreal Engine (summary from search, page not fetched). — [ArtStation project listing](https://imjeremy.artstation.com/projects/oJLANJ)

### Inferences
- Rules a 3D artist can apply (inference from the Apple/Material text plus the Valorant critique; not sourced as rank-specific rules):
  1. Silhouette first: the outline alone should identify the tier when the object is filled black at 32 px. Change the outline between tier groups (add or remove points, wings, crowns), not just the colour.
  2. One base form for the whole ladder (e.g. one shield, one disc or one gem cut); tiers modify it, they do not replace it, so the ladder reads as one family.
  3. Material progression carries the "value" reading: matte stone/iron, dull bronze, cool silver, warm gold, then high-polish platinum, then crystal/glass, then something luminous. Colour alone fails for colour-blind users, so pair with silhouette change.
  4. Restraint at low tiers: lowest tiers are plain, low-contrast, no extra parts; ornament, glow and extra geometry are saved for the top three. This also keeps effort proportional to prestige.
  5. 24 to 48 px: drop interior engraving, thin lines and text; keep 2 to 3 big value shapes; division pips must be large enough to count (three dots or three bars, never Roman numerals at 24 px).
  6. Sub-division is shown with a count of simple repeating marks (pips, chevrons) outside the main form, so the emblem itself does not change within a tier.

### Gaps
- No primary rule-set from a rank-icon artist (GDC, ArtStation) was found. The six rules above are a synthesis, not a quote.

## 3. How Duolingo, Strava, Peloton, Whoop, Nike Run Club, Zwift, Apple Fitness, Garmin treat badges, streaks, leagues and trophies

### Takeaway
Only Duolingo and Apple Fitness yielded retrievable material, and even that is thin on materials and colour. Duolingo is the clearly playful reference (character-led, transformation celebrations); Apple Fitness awards are the adult reference (see inference). Strava, Peloton, Whoop, Nike Run Club, Zwift and Garmin were not researched in the available calls and must be treated as a gap.

### Cited Findings
- Duolingo achievements were redesigned so they are no longer buried on the profile, with new badges featuring "world characters" (Duo wearing a crown, Bea shooting a bow); badges have difficulty levels from beginner milestones to year-long streaks, and a newer category rewards personal bests (most XP in a day, longest streak, best league finish). — [Duolingo blog: achievement badges](https://blog.duolingo.com/achievement-badges)
- Duolingo streak milestones: the team replaced Duo holding number balloons with a transformation into a fire-themed "power up" form, ending as a flaming phoenix; the team chose a phoenix because a bird in profile appears in many cultures' flags and emblems and reads as universal; flame sketches such as a s'more, candle, lab beaker were dropped as not universal; timing and energy of the animation were treated as equal in importance to the design; a share card says "I just reached a streak!". — [Duolingo blog: streak milestone design and animation](https://blog.duolingo.com/streak-milestone-design-animation/)
- Duolingo leagues: ten tiers Bronze up to Diamond (and a tournament beyond), with a visual restyle and plans for themed leagues per a user-written newsletter; a Mary Sue list names the upper tiers Diamond, Obsidian, Pearl, Amethyst, Emerald, Ruby, Sapphire, Gold with gem rewards. Both are secondary and may be dated. — [Duoplanet](https://newsletter.duoplanet.com/posts/duolingo-leagues-are-changing); [The Mary Sue](https://themarysue.com/all-duolingo-leagues-explained)
- Apple Fitness awards: earned through specific challenges (new Move record, perfect exercise week, 100 Move goals); iOS 16 added dedicated awards for Fitness+ workouts; the 10-year Activity rings award came with 10 animated stickers and an animated Messages badge; a physical-magnet maker said Apple's awards are flat in design when recreated. No design-process source retrieved. — [MacRumors](https://www.macrumors.com/2022/07/07/apple-fitness-gains-dedicated-awards-in-ios-16/); [MacRumors review of Activity Awards](https://www.macrumors.com/review/activity-awards-magnets); [iDownloadBlog](https://www.idownloadblog.com/?p=1034307)

### Inferences
- Adult versus playful (inference, partly from recalled app visuals, unverified): playful = mascot or character on the badge, saturated multi-colour, rounded forms, bouncy motion and copy that addresses the user with jokes. Adult/athletic = no mascot, one object per reward, one or two colours plus metal, numerals and data on the object (distance, date, duration), restrained motion, copy that states the fact.
- The Duolingo streak lesson that transfers: choose a universal silhouette object (they chose a bird in profile because flags and emblems use it) and spend motion budget on the milestone moment, not on the static icon.
- Recalled, unverified: Apple's awards are rendered as a metal-and-enamel looking medallion with a specular sweep that follows device tilt, with the ring colours as the key accent; Strava trophies are flat, mostly single-colour glyph badges with a number; Peloton and Zwift use level/colour-coded flat badges and jerseys. These need checking.

### Gaps
- Nothing retrieved on Strava, Peloton, Whoop, Nike Run Club, Zwift, Garmin badges or streak design.
- No source on Duolingo's league badge materials; Duolingo's league redesign blog URL guessed returned 404.
- No designer interview on Apple's Fitness award rendering.

## 4. Layers of visual hierarchy: utility icons, reward objects, celebration moments (Apple HIG, Material)

### Takeaway
Both Apple and Material explicitly split flat, streamlined interface icons from richer product/app icons that may carry shading, texture and highlight. Neither forbids depth for brand or reward objects; both forbid it for system icons.

### Cited Findings
- Apple: interface icons "typically use streamlined shapes and touches of color", unlike app icons which can use "rich visual details like shading, texturing, and highlighting". Interface icons must share size, level of detail, stroke thickness and perspective; adjust size for visual weight; optically (not geometrically) centre asymmetric glyphs; match icon weight to adjacent text; use vector (PDF/SVG); PNG is used for assets with shading and highlights and has no scaling so supply multiple versions. — [Apple HIG: Icons](https://developer.apple.com/design/human-interface-guidelines/icons.md)
- Apple app icons: layered with background and foreground layers that get specular highlight, refraction and translucency from the system; prefer clearly defined edges on foreground layers (avoid soft and feathered edges); vary opacity across layers for depth; consider filled overlapping shapes for depth; let the system do blurs/highlights and avoid baking in specular highlights, drop shadows between layers, bevels, blurs and glows (if you do, test them). — [Apple HIG: App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons.md)
- Apple: keep core features consistent across appearances (default, dark, clear, tinted); dark icons should be more subdued; avoid excessively bright images. — [Apple HIG: App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons.md)
- Material Design 1 (no longer maintained, but explicit): system icons are flat and front-facing at 24 dp, 2 dp stroke, 2 dp corner radius, square terminals, "do not tilt, rotate, or make icons appear dimensional", bold geometric shapes, no thin strokes, keylines (18 square, 20 circle); product icons are 48 dp, "simple, bold, and friendly", with simulated depth from paper that is cut, folded and lit with matte finish, subtle highlights and consistent shadows; use existing system icons whenever possible. — [Material Design 1: Icons](https://m1.material.io/style/icons.html)
- Material (current): system icons "simple and modern", paired down to minimal form; keylines keep proportion consistent; guidance favours geometric forms and avoids thin strokes; sizes 24 dp system, 48 dp product. — [material.io system icons](https://material.io/design/iconography/system-icons.html)
- Apple's HIG states layer separation: tvOS and visionOS icons use two to five layers that produce parallax and depth. — [Apple HIG: App icons](https://developer.apple.com/design/human-interface-guidelines/app-icons.md)

### Inferences
- A three-layer system for VEKT, derived from the above (inference): (1) utility layer: flat monoline glyphs in the Phosphor/SF Symbols style, one stroke weight, tinted by state; (2) reward layer: single rendered objects (tier emblem, streak flame, XP, quest token, badge) with controlled material and one key light, shown at 24 to 96 px; (3) celebration layer: the same reward objects at large size with motion, particles and light sweeps, used only at moments of earning.
- The rule that makes this work in practice: the reward object in layer 2 must be the very same object as in layer 3 (no second illustration), only scaled and animated.
- Apple's advice to avoid baked-in highlights applies to app icons the system relights. For in-app reward art VEKT controls its own lighting, so baked lighting is acceptable but should stay consistent across the set (one light direction, one softness).
- A rendered object should have a flat fallback silhouette for 24 px and for tinted/mono states, mirroring Apple's mono/tinted variants.

### Gaps
- Current Material 3 text not fetched; I used Material 1 (outdated but explicit) and the material.io summary.
- No source for celebration-moment design at the system level (Apple's celebration animations, Material motion).

## 5. What makes 3D icons childish versus premium

### Takeaway
Only vendor and trade-blog material was retrieved; it consistently ties "toy-like" to soft plasticky material, soft lighting and bold colour, and "premium" to glass/metal, controlled highlights and subdued palettes. Treat as practitioner opinion, not tested findings.

### Cited Findings
- Icon vendors and trade writers describe the current toy-like 3D style as clean rendering with soft lighting and bold colours; one vendor describes a set of chunky modular pieces as toy-like; another contrasts "soft plastic-like materials suited to friendly interfaces" with metallic styles of reflective surfaces and stronger highlights, and a "glare" set with controlled gentle glare suggesting glass and metal. — [Icons8 3D clean kit](https://icons8.com/clipart/3d/clean-kit); [Icons8 glare](https://icons8.com/clipart/3d/glare); [Icons8 plush](https://icons8.com/illustrations/styles/3d-plush-icons); [ManyPixels trends](https://www.manypixels.co/blog/post/the-key-trends-in-icon-design-in-2022)
- A trend guide pairs multi-material glass, metal and plastic textures layered subtly with premium products and fintech; another source says slight depth makes icons feel more premium. — [Clay: Skeuomorphism best practices](https://clay.global/blog/skeuomorphism-ui); [svgowl](https://svgowl.com/blog/icon-design-trends)
- When Apple moved to iOS 7 the community called some of the new icons childish and lurid (colour intensity, not dimension, was the complaint). — [Creative Bloq: iOS 7 icons](https://www.creativebloq.com/iphone/what-apple-got-right-and-wrong-ios-7s-icon-design-11135279)
- Critics say heavy skeuomorphic realism looks dated outside a few utility cases. — [Clay](https://clay.global/blog/skeuomorphism-ui)

### Inferences
- A usable rule table (inference, assembled from the vendor descriptions plus Apple's "clearly defined edges" and "avoid soft and feathered edges"):
  - Childish: inflated rounded volumes, thick bevels with equal radius everywhere, saturated multi-hue palettes (3+ hues), soft ambient light with weak shadow, matte plastic, cartoon eyes or faces, bouncy overshoot motion, centred symmetrical "sticker" composition.
  - Premium/serious: hard chamfered or faceted edges, a tight radius hierarchy (sharp primary edges, tiny bevel), one hue per object plus a neutral metal, polished metal/anodised and glass/crystal materials, a single strong key light with a rim light and a hard-edged specular, darker environment with deep contrast, short ease-out motion with a single light sweep.
- Colour discipline: restrict VEKT to a neutral metal family plus one accent per tier; reserve a full-saturation hue for the top tiers only.
- This section is the least rigorously supported; the premium characteristics list is largely inference.

### Gaps
- No controlled study or art-director interview on toy-versus-serious 3D.

## 6. Published process notes from game UI artists on rank icons

### Takeaway
Little retrievable. Only search-listed ArtStation, Dribbble and asset-pack pages surfaced; none was fetched in detail.

### Cited Findings
- ArtStation Highguard Ranked UI breakdown: Figma art spec to final Unreal Engine implementation, spec refined after UX wireframing. — [ArtStation](https://imjeremy.artstation.com/projects/oJLANJ) (search summary only)
- ArtStation rank-icon sketch project: thumbnail sketches designed to work as long banner and square crop, shown against an in-game screenshot. — [ArtStation](https://quartervirus.artstation.com/projects/Ov5X0e) (search summary only)
- ArtStation badge concept: palette exploration, silhouette design and final rendered art. — [ArtStation](https://grafit.artstation.com/projects/AZeb0y) (search summary only)
- Dribbble rank collection with bronze/silver/gold series for colour progression reference. — [Dribbble](https://dribbble.com/sobolevmag/collections/1476271-Rank)

### Inferences
- The consistent workflow across these listings (inference): thumbnail silhouettes first in black, then palette, then rendering, which matches rule 1 in section 2.

### Gaps
- No GDC Vault, Riot, Blizzard, Psyonix or Valve emblem process talk found. Game UI Database and Interface In Game were not queried. Recommend the report writer treat the whole section as unsupported beyond the above.

## Overall gaps for the report writer
- Rank-icon artwork descriptions for all ten named games (the main ask) are unsourced here; they require visiting each game's official rank art page or wiki and are only given as recalled, unverified.
- Strava, Peloton, Whoop, Nike Run Club, Zwift and Garmin treatment of badges and streaks: not researched.
- Primary Apple material on Fitness award rendering and Material 3 icon text: not retrieved.
