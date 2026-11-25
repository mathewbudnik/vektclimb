# Game feel, juice and reward pacing for a non-video-game mobile game (VEKT)

Research method note: about 24 tool calls (searches plus fetches). Several primary talks (Juice it or lose it, Art of Screenshake) are video-only and could not be read, so their concrete numbers are mostly missing and listed under Gaps rather than reconstructed from memory. Products not researched at all (Monument Valley, Alto, Threes, Teenage Engineering, Things 3, Nike Run Club, Headspace, Islanders, Townscaper) are called out as gaps.

## 1. Game-feel literature: feedback layers and timings

### Takeaway
Swink defines game feel as real-time control, simulated space and polish. The "juice" talks catalogue many small stacked reactions to one input. The only well-sourced hard numbers found are latency thresholds (about 100 ms for control, 5-50 ms for haptics), not per-layer durations. Per-layer ms values (anticipation, impact, follow-through) were not found in citable form.

### Cited Findings
- Swink's definition: "realtime control of virtual objects in a simulated space, with interactions emphasised by polish." Polish is the layer of animation, sound and effects that conveys weight and material. — [Wikiwand Game feel](https://www.wikiwand.com/en/articles/Game_feel); [Swink 6 components summary](https://gamejuice.pages.dev/articles/swink-6-components-game-feel)
- A secondary source puts the key threshold at about 100 ms, beyond which the sense of direct control breaks. The book's own wording was not verified. — [gamejuice summary via search](https://gamejuice.pages.dev/articles/swink-6-components-game-feel)
- "Juice It or Lose It" (Martin Jonasson and Petri Purho, GDC Europe 2012, Independent Games Summit) shows tricks that make a game more satisfying; juice described as things that wobble, squirt, bounce and make little noises, "maximum output for minimum input." — [GDC Vault](https://gdcvault.com/play/1016487/Juice-It-or-Lose); [Game Developer coverage](https://gamedeveloper.com/design/video-is-your-game-juicy-enough-)
- Counterpoint: Folmer Kelly's GDC Europe 2014 "Don't Juice It or Lose It" argued polish can cost immersion. — [GDC Vault](https://gdcvault.com/play/1020861/Don-t-Juice-It-or)
- "The Art of Screenshake" (Jan Willem Nijman, Vlambeer, Control Conference Amsterdam, Nov 2013) applies 30 small tweaks to a dull shooter: shake opposite the gunfire direction, muzzle flash, hit reaction, enemy knockback, camera lerp, hit pause, weapon recoil, 33% chance enemies explode harmlessly. — [Game Developer](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games); [recreation devlog](https://dkliao.itch.io/the-art-of-screenshake-recreation/devlog)
- Nuclear Throne pistol example (interview breakdown via search): camera kicked back 6 px, shake +4, shake decays quickly. Anecdotal, secondhand. — [Game Developer](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games)
- Hodent's seven usability pillars for game UX include "Signs and Feedback," adapted from Nielsen; good feedback reduces need for tutorial text. Her motivation framing uses self-determination theory: competence, autonomy, relatedness. — [Routledge / search summary](https://routledge.com/9781498775502); [Creative Bloq](https://www.creativebloq.com/features/how-neuroscience-and-ux-impacts-video-game-design)
- Material Design (legacy) gives mobile transitions of about 300 ms, exits about 195 ms, tablet about 30% longer, wearable about 30% shorter; named easings: standard, deceleration, acceleration, sharp. Useful as a non-game UI baseline. — [Material motion](https://m1.material.io/motion/duration-easing.html)
- Third-party (not official) compilations suggest 100-200 ms for buttons, 200-250 ms for expanding components, 300 ms alerts, 300-400 ms modals. Weak source. — [search result compilation](https://m1.material.io/motion/duration-easing.html)

### Inferences
- A usable feel recipe is: instant acknowledgement under 100 ms (press response), a short impact beat, then follow-through that settles. The exact split is a design judgement; no source here gives per-layer ms.
- Nijman's "opposite-direction shake," hit pause and knockback map to print terms as a registration offset, a held frame, and a displaced plate settling back.
- Kelly's critique supports restraint: feel should scale with action importance.

### Gaps
- Per-effect durations (hit pause ms, squash scale, easing curves) from the Jonasson/Purho and Nijman talks: both are video-only; transcripts not retrievable.
- Swink's exact 100 ms passage and his 6 components chapter text not verified.
- Hodent's feedback chapter text and her GDC 2017 engagement talk not retrieved.

## 2. Reward pacing, schedules and ethics

### Takeaway
Variable-ratio rewards strengthen loops but are classed as addictive design by deceptive-pattern researchers. Duolingo reserves full-screen celebrations for milestone days and treats them like power-ups. Apple's haptic guidance states that frequency dilutes meaning.

### Cited Findings
- Variable ratio schedule: rewards after an unpredictable number of actions; deceptive.design lists variable rewards, loot boxes, infinite scroll, autoplay and streaks under addictive design, citing Clark and Zack (2023), Zagal, Bjork and Lewis (2013, dark patterns in games), Schull (2012, Las Vegas machines). — [Deceptive Patterns: addictive design](https://deceptive.design/types/addictive-design); [Chapter 11](https://deceptive.design/book/contents/chapter-11)
- Compulsion loop entry notes variable schedules strengthen a loop. — [Wikipedia](https://en.wikipedia.org/wiki/Compulsion_loop)
- Duolingo streak milestones (one week, one month, 100 days, one year and beyond) are treated "like power ups"; the team iterated rough animation passes to tune "rhythm and energy"; "timing is everything." Duo transforms into a phoenix; share card included. — [Duolingo blog](https://blog.duolingo.com/streak-milestone-design-animation)
- A third-party teardown says full-screen milestone animations appear on milestone days only; an ordinary day 101 gets none. Third-party, not Duolingo. — [Deconstructor of Fun](https://duolingo.deconstructoroffun.com/mechanics/streaks)
- A Duolingo motion designer post (LinkedIn, via search) describes prototyping timing in After Effects/Play then rebuilding in Rive, and "don't bury the payoff." Anecdotal. — [LinkedIn result](https://co.linkedin.com/in/felipe-quintero-a3487b167)
- Apple HIG: avoid overusing haptics; frequent haptics become tiresome; "often, the best haptic experience is one that people may not be conscious of, but miss when it's turned off." — [Apple HIG Playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics.md)
- Apple Activity rings 10th anniversary (April 2025): limited-edition award for closing rings, plus animated stickers; Apple pages say nothing about animation or haptics. Forum claims about the "Catherine wheel" celebration are anecdotal and conflicting. — [MacRumors](https://www.macrumors.com/2025/04/14/apple-celebrates-10-years-of-activity-rings)

### Inferences
- Pacing principle: escalate celebration size with rarity of the event, and keep the ordinary event small and fast.
- Avoid random/variable-ratio payouts in VEKT; use fixed, earned, deterministic rewards plus rare milestone moments. This stays outside deceptive-design territory.
- Streak loss-aversion mechanics (listed as addictive by deceptive.design) should be avoided or softened; "losing a wall" is a legitimate game-state change and should be informative, not shaming.

### Gaps
- Headspace celebration pacing: nothing found.
- Primary academic evidence on variable-ratio effects in humans: not retrieved (a rat dopamine claim from a Substack was unverified and excluded).
- Duolingo actual durations and frequency data: not found.

## 3. Mobile haptics and response thresholds

### Takeaway
Nielsen's 0.1 s / 1 s / 10 s limits frame all feedback; haptic latency research says under 30-50 ms feels instant and mid-length vibrations read as rewarding. Apple says use short, consistent, optional haptics matched to the animation.

### Cited Findings
- Nielsen: 0.1 s feels like direct manipulation (show only the result); 1 s keeps flow uninterrupted (delays noticed, no special feedback needed); 10 s is the attention limit (needs percent-done and interrupt). Based on Miller 1968 and Card et al. 1991. — [NN/g article](https://www.nngroup.com/articles/response-times-3-important-limits/)
- Apple HIG: use system haptic patterns per documented meaning; keep haptics consistent so people learn cause and effect; complement visual and audio feedback; match haptic intensity and sharpness to the accompanying animation; prefer short haptics for discrete events; make haptics optional. Predefined notification (success, warning, error), impact (light, medium, heavy, rigid, soft) and selection generators. Core Haptics: transient vs continuous events with sharpness and intensity. Simulator cannot play haptics (WWDC 2021). — [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/playing-haptics.md)
- Mobile vibration of intermediate duration was rated rewarding and raised purchasing; very short or very long judged neutral or negative (conference paper, check effect sizes). — [EMAC 2020 proceedings](https://proceedings.emac-online.org/pdfs/A2020-64727.pdf)
- Kaaresoja et al. 2011: constant 18 ms feedback delay with low variance gave faster, more accurate keypad input; varied latency can convey tactile weight. — [IFIP/HAL](https://dl.ifip.org/IFIP-LNCS-6947/hal-01590872)
- Vibration latency detection threshold about 5.5 ms in rod-tapping; added latency made the surface feel softer. — [PubMed 28113957](https://pubmed.ncbi.nlm.nih.gov/28113957/)
- Haptic latency below about 30-50 ms generally perceived as instantaneous, task-dependent (industry report, automotive). — [Immersion/Weddle 2013](https://www.immersion.com/wp-content/uploads/2021/03/UX-Impacts-of-Haptic-Latency-in-Automotive_Weddle_2013.pdf)

### Inferences
- Web caveat: iOS Safari does not expose the Vibration API; real Core Haptics is not available to a web app. A PWA cannot match Apple's patterns. (Inference from general knowledge, not sourced here; verify before relying.)
- The 1 s limit suggests the full "send" reaction should land its main payoff well inside 1 s and finish its tail by roughly 1.5 s so it never blocks the next action.

### Gaps
- Audio-haptic-visual synchrony windows (multisensory binding): not found.
- Web Vibration API support on iOS and WWDC 2019/520 timings: not fetched.

## 4. Restrained and editorial products with game feel

### Takeaway
Only Mini Metro/Mini Motorways were substantively sourced. Their lesson: clarity at a glance plus audio as an information channel, with feedback tied to game state, not decoration.

### Cited Findings
- Mini Metro: Curry's goal was that players read network performance at a glance, with no submenus, hidden stats or scrolling; began as a Ludum Dare jam. — [Giant Bomb / Game Developer postmortem](https://www.gamedeveloper.com/audio/postmortem-dinosaur-polo-club-s-i-mini-metro-i-)
- Mini Metro audio: little distinction between sound design and music; multiple layers; minimalist, restrained sound; procedural score harder than expected. — [Disasterpeace](https://disasterpeace.com/blog/tag.trailer); [Designing Sound](https://designingsound.org/2016/02/18/the-programmed-music-of-mini-metro-interview-with-rich-vreeland-disasterpeace)
- Mini Motorways audio: tone down stress; sound as information (hear whether the city runs smoothly); early one-sound-per-car approach was overwhelming so music is tied to colour groups; interaction sounds are pitched to the current musical key so they blend; deliberately out-of-tune horns fire only as congestion grows. — [Game Developer](https://www.gamedeveloper.com/design/turning-road-noise-into-music-mini-motorways)
- Dorfromantik team: make the most frequent interaction feel as satisfying as possible; tiny animations and sounds add impact; nothing may disrupt the calm; sound accompanies place, undo and advance. — [Game Developer IGF interview](https://www.gamedeveloper.com/disciplines/sparking-joy-through-tile-placement-in-idyllic-village-builder-i-dorfromantik-i-); [Shacknews review](https://www.shacknews.com/article/130138/dorfromantik-review-peaceful-puzzler-that-makes-you-feel-right-at-home)
- Duolingo: Rive state machines with layered body and face animation; motion should settle rather than stop dead. Vendor-adjacent blogs. — [DEV Community](https://dev.to/uianimation/how-to-build-duolingo-style-app-animations-in-rive-for-react-native-34nl)

### Inferences
- Repeated, frequent actions (logging a send) deserve the best-tuned micro-feedback; rare events (taking a wall) can afford a longer sequence.
- Mini Motorways' "pitch matched to current musical state" translates to tuning all VEKT sounds to one key, so repeated sounds stay pleasant.
- Rule from Mini Metro: feedback should encode state (who owns what, who is under threat), not only reward.

### Gaps
- Nothing retrieved on Monument Valley, Alto's Odyssey, Threes, Teenage Engineering UIs, Things 3, Nike Run Club finish screen, or print-inspired motion design. Not researched within tool budget.
- Townscaper and Islanders sound/placement design: no developer source found.

## 5. Performance budgets for animation on mobile web

### Takeaway
Budget 16.7 ms per frame at 60 fps; animate transform and opacity on the compositor; SVG filters (especially feTurbulence) are expensive on iOS Safari; honour prefers-reduced-motion while keeping feedback motion.

### Cited Findings
- 16.7 ms frame budget at 60 fps; transform and opacity are cheap and can be GPU/compositor handled; layout and paint animations cost more; use will-change sparingly, layers cost memory. — [web.dev animations](https://web.dev/articles/animations-and-performance); [overview](https://web.dev/articles/animations-overview)
- feTurbulence plus feDisplacementMap animation was sluggish on iOS while fine on desktop, worse with concurrent animation; more octaves means slower; filters tolerable only in short bursts or small areas; a noise filter stuttered other animations in Safari; WebKit has an open bug about SVG filters not using GPU as Chrome does. Anecdotal forum and bug reports, not benchmarks. — [GSAP forum](https://greensock.com/forums/topic/33075-gsap-and-feturbulence-mobile-performance/); [Stuff and Nonsense](https://stuffandnonsense.co.uk/blog/toon-titles-two-quick-gotchas-about-smil-animations/); [WebKit bug 263848](https://bugs.webkit.org/show_bug.cgi?id=263848)
- prefers-reduced-motion (`reduce`): remove non-essential motion (parallax, zoom, animated gradients, surprising reveals); keep feedback motion that confirms an action; JS animations must be handled manually via matchMedia and a change listener. Vestibular disorders cause dizziness and nausea. — [web.dev prefers-reduced-motion](https://web.dev/articles/prefers-reduced-motion)

### Inferences
- Pre-render halftone and grain as static raster or SVG pattern textures; animate only transforms, opacity, and clip/mask position, never filter parameters.
- Under reduce: replace travel and shake with instant state change plus a 100-200 ms opacity/colour change; keep the result legible.

### Gaps
- Measured GSAP/SVG frame times on target devices: none found; VEKT needs its own profiling on a real iPhone.
- GSAP's matchMedia/reduced-motion API details not fetched.

## Translation to VEKT

Premise (inference from the above): print-style feel comes from physical-process metaphors: ink laid down, plate registration, paper shifting, halftone dot growth. Each layer below uses ink and paper motion, deterministic rewards, and one signature sound family. Durations are starting values to tune, not sourced figures, except where a threshold is cited.

1. **Acknowledge under 100 ms, always.** On the tap that logs a send, change something visible within one frame or two (ink-dot press: the hold's marker fills solid, or the button inverts to ink). Nielsen's 0.1 s and the haptic 30-50 ms results say this layer must never wait on network; log optimistically and reconcile after.

2. **Three layers, three sizes.** Log a send: small (about 250-400 ms total). Take a wall: medium (about 700-900 ms, still under Nielsen's 1 s flow limit for the main payoff). Lose a wall: medium-short and quieter (about 400-600 ms). Scale celebration with rarity and consequence, as Duolingo keeps big animation for milestones.

3. **Send recipe (anticipation, impact, follow-through).** Anticipation: marker pulls back 2-3 px (an 80 ms press). Impact: vermilion or cobalt solid stamps in with a hard, nearly linear 1-frame snap, a halftone dot cluster grows from the hold (scale and opacity only), plus a one-frame 1-2 px registration offset of the colour plate. Follow-through: plates settle back with a gentle ease-out over about 200 ms; dots relax. A single light-impact-style haptic plus one short soft ink sound.

4. **Take a wall.** Flood the wall's isometric faces with your solid colour as a wipe along the wall's own axis (like a roller pass), using clip-path or mask translate, not a filter. Overprint multiply on the previous owner's colour for one beat so the change reads. Hold a 60-80 ms pause on completion (Vlambeer-style hit pause as a held frame), then settle. Pair with a success-style haptic and the sound of a stamp in the key of the sound family. Reserve the loudest layer for this event only.

5. **Lose a wall.** Quieter and informative: the rival colour overprints with a slight 1-2 px misregistration that then locks, halftone dots in your colour dissolve out, one soft-impact haptic. Do not reuse the success pattern (Apple: contradictory haptics confuse); do not shame. Show what to do next (the nearest retake) in plain typography.

6. **Sound as state, not decoration.** One short family of paper and ink sounds (stamp, tap, soft rustle), all pitched to a single key so repeats never clash (Mini Motorways pitched interaction sounds to musical state; Dorfromantik kept sounds from breaking calm). Default sound low or off with a visible toggle; haptics optional per Apple.

7. **Fixed, earned, deterministic rewards.** No variable-ratio drops, loot-style reveals, or streak-loss guilt. The deceptive-patterns literature flags those as addictive design. Pay out the same recipe for the same action; vary only magnitude by the real game state (wall size, difficulty, rival ownership). Milestones are rare and fixed (first send, first wall, season rank).

8. **Performance rules for the map.** Animate only transforms, opacity and mask/clip positions on pre-rendered halftone and paper-grain textures; no animated feTurbulence or filter parameters (reported sluggish on iOS Safari). Cap simultaneous animated elements; test on a real mid-range iPhone against the 16.7 ms budget. Use will-change sparingly.

9. **Reduced-motion variant.** Under `prefers-reduced-motion: reduce`: no shake, registration offset, wipes or travel; keep a 100-200 ms colour/opacity change plus the end-state, because feedback motion that confirms an action is allowed to stay. Read the preference with matchMedia and listen for changes so GSAP timelines are killed or swapped live.

10. **Make the quiet moments feel alive too.** Frequent micro-feedback (hover/press on walls, selection tick, tab change) matters more than rare fanfare (Dorfromantik: tune the most frequent interaction first; Hodent: feedback reduces explanation). Build the idle state of the map (a slow paper-grain drift or a gentle ink-edge breathing on contested walls, pre-rendered, compositor only) before polishing the rare celebration.

Caveats for the writer: ms values in this section are proposals; iOS Safari does not give web apps Core Haptics (flagged above as unverified); several restrained-style references the owner named were not researched (see Gaps in section 4).
