# For the owner to decide

Each item: what, screenshot, options, recommendation. Answer in a batch. Each answer becomes a backlog item.

## Carried from the 2026-11-26 audit
1. **"Next up" card.** A card on Profile showing the 2–3 styles closest to levelling, e.g. "Sloper is 1 send away". This is Duolingo's always-visible next goal. *Recommend: yes, planned together before building.*
2. **"Rank I/II" badge on each style.** It sits next to the style's level, so it's a second progression number. *Recommend: drop it; keep the level only.*
3. **XP unlockables.** Avatars, banners, skins. Needs a plan: what unlocks, at what XP. *Recommend: plan once the slice is done.*

## Added by the loop
4. **Two climbs on one wall can look identical** ("V2 Purple", "V2 Purple" on Arch, both set 12 Nov). A climber can't tell which one they sent. Options: (a) show the Plastic climb number or name if the data has it; (b) show its position on the wall (left to right); (c) a small photo later. *Recommend (a) if the data allows, else (b).* Shot: `shots/02-wall-sheet-before-390.jpg`.

12. **A wall contested by two rivals prints in indigo, "yours".** `print.tsx` `inkFor` gives every contested wall both inks (indigo + red), whoever is contesting. That came from before the reset, when indigo did not mean "yours". Now Arch, contested by Sam and Ana while you have no sends (or are signed out), reads as partly yours. Options: (a) both inks only when your side is one of the contestants, otherwise red plus a black hatch; (b) red at two densities for rival-vs-rival; (c) keep it. *Recommend (a).* Needs the layer to say who contests (the sheet already knows: "Ana has 3"). Shot: `shots/08-contested-indigo-before-390.jpg`.

13. **Following: where do you find people to follow, and do comments need moderation?** (1b, parked lap 15.) VEKT has no climber profile or search screen, so there's nowhere to put a Follow button. Options: (a) a tap-through climber card from the division board, crew roster and wall-sheet holders, with Follow on it; (b) follow from the crew roster only, for the pilot; (c) a search box. Comments: (i) reactions only for the pilot (they already work as kudos), or (ii) comments with report and delete. *Recommend (a) + (i): it reuses screens that already list climbers and needs no moderation tooling yet.* No shot: the screen doesn't exist.

## From the Strava and Kaya audit (`docs/competitive-audit-2026-11-26.md`)
5. **Gym-first or climber-first?** Kaya's moat is gyms' setting teams. VEKT could sell gyms a live game (TV, podiums, events). *Recommend: climber-first for the pilot, but design the new-set and TV moments as the gym pitch.*
6. **Notifications**: wall taken, new set, league week ended, crewmate sent. Which ones, and push or in-app? *Recommend: in-app inbox first, then web push for "wall taken" and "new set".*
7. **Social beyond the crew**: following plus a quiet gym feed with comments. *Recommend: yes, after the slice. Copy Strava's feed card, no autoplay.*
8. **Grade consensus**: blind vote before the setter grade is shown. *Recommend: yes. It's Kaya's weak spot and cheap to build.*
9. **Session history and a free season recap.** *Recommend: yes. The loop can build the history list once you OK the scope.*
10. **Import from Kaya.** Needs your explicit yes, per the hard rule. Check whether Kaya offers a user CSV export, which would avoid calling Kaya. *Recommend: research only, no calls.*
11. **Live Plastic sync** (read-only, Task 17), so new sets appear without a reseed. *Recommend: next big build after the slice.*

### Owner answers, 2026-11-26
- **6 to 11: yes, "apply all of these to get a leg up".** They are now in the backlog under 1b, in order.
- **Grade consensus:** the owner's design is Scout & Lock. The first scouts vote grade and style, earn XP and a badge, then the climb locks. Spec: `docs/superpowers/specs/2026-11-26-scout-and-lock-design.md`. Claude picked the numbers: 5 scouts, median lock, 3 of 5 to lock a style, +15 XP per vote, +10 for an accurate vote.
- **Live gym data:** the owner says Silver Street's publishes are visible and easy to find. **Open question:** what is the source? CLAUDE.md forbids calling Plastic's GraphQL, so the loop won't build this until the owner names it.
- **Still open:** 5 (gym-first or climber-first). Also: should scoring move to the consensus grade once a climb locks, or stay on the setter's grade? *Recommend: stay on the setter's grade for the pilot, and show the consensus beside it.*
- **5. Climber-first (owner, 2026-11-26).** Consumer app; replace Strava and Kaya for gym and training climbing, while Kaya keeps outdoor. If it gains traction, a better backend than Plastic's. Long game: 3D or CAD gym models, and home gyms.
- **Plastic GraphQL: reading is allowed (owner, 2026-11-26).** The owner still has to update the CLAUDE.md hard-rule line themselves (Claude was blocked from editing it), and to put the Plastic token in `.dev.vars`.
