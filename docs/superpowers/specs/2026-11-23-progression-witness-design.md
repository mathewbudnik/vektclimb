# Progression, witnesses and the climb collection (follow-up design)

Status: draft from the overnight run, 2026-11-23. Not approved. Lines marked **Check** need the owner's call before they're built.

Source: notes the owner shared from a conversation with a climber friend (kept in `docs/ideas/2026-11-23-progression-notes.md`). This doc doesn't copy those notes. It sets each idea against what VEKT already has (main spec `2026-11-22-vekt-design.md`, §5–§8) and keeps what makes the game better.

## Intent

VEKT is a territory game first: you take walls in your tier, and your crew takes areas and the gym. That stays the core. Personal progression is the layer for the climber who is losing the turf race, climbs alone, or just wants to get better. It gives them a reason to log every session. **Check:** the friend asked "competition or personal progression?" My answer is competition at the core, with progression feeding it. Logging is the shared input, so every progression feature has to make logging faster or more rewarding, never slower.

The one-line pitch the friend found ("it shows you what kind of climber you are, and helps you become a well-rounded one") fits the PROFILE screen. It's the second line of the pitch, after "take the walls".

## What VEKT already has

- **Location check at Log.** A send logged within 150 m of the gym is *verified* and earns territory and FA rights. An unverified send still counts for history and XP.
- **XP and levels.** These come from banking at a wall reset, plus 10 XP per unique send. Level never resets.
- **Style ribbon on PROFILE.** Five styles (slab, crimp, overhang, compression, dynamic) and titles. The ribbon is dark today, because the Plastic snapshot has no style tags and `styles.byWall` is empty until the owner supplies a map.
- **Set Banners and recap cards** per wall reset.
- **Crews, and reactions on crewmates' sends.**

## Decisions

### 1. Witnesses add to a solo send; they never take from it

The friend's tiers (solo earns less, witnessed earns full) would punish exactly the solo climber they were worried about. They would also change the territory maths, which is balanced and tested. The location check already answers "were you at the gym". So:

- **Solo, verified:** unchanged. Full territory, XP, collection card.
- **Witnessed:** a crewmate or friend taps "I saw it" on your send within 2 hours. The witness must have a verified location within that window, so nobody vouches from home. A witness gives:
  - the shiny version of the climb card (see 4);
  - +5 XP to both people;
  - a line in both replays ("Ana saw your V4 on Zone 10").
- **No extra territory points for witnessing.** Ownership stays a pure measure of sends. **Check:** if you want witnessing to pull people in harder, the next lever is that a witnessed send *resets the wall's shield timer for your crew*. That affects fade but not points.
- **How it's done:** the send's row has a "Saw it" action for anyone who can see it in the replay. There's also a QR code on your phone after logging that a friend scans. The QR is the growth path: a friend without VEKT scans it, signs up, and their first act is witnessing you.
- **Video logs: not built.** VEKT allows players from 13+, and storing video of minors is a privacy and moderation load we can't carry in a pilot. Video also costs storage, needs dispute review, and the location check already covers the cheating case. Revisit for adult-only crews.

### 2. Style tags from setters first, players second

Style mastery is only as good as its tags. The friend is right that random tags make titles feel random.

- **Setter tagging.** A setter view on `/owner` (setters are allowlisted like the owner). It lists the new climbs in a set, each with up to 2 styles, tapped in under a minute per set.
- **Player tagging fallback.** After a send, one optional tap: "What was it mostly?" with the 5 styles. A climb takes the majority tag after 3 votes, if no setter tag exists. Setter tags always win.
- This unblocks the dark style ribbon. **Check:** confirm SST has a setter willing to tag. Without one, player votes carry it, but they're slower.

### 3. Style mastery per style, and a lopsided reading

- **Tiers per style:** bronze, silver and gold. Thresholds are sends of that style within your tier band or one grade below: 5 for bronze, 20 for silver, 50 for gold. Gold unlocks the style's title. Titles keep the existing VEKT lexicon; there are no cute names like "Crimp Goblin" unless the owner wants them. **Check**
- **No radar chart.** The ribbon already shows five styles. A radar chart is the generic-dashboard version of the same thing and would be a design tell. The ribbon gains one plain sentence instead: "Overhang 41 sends, slab 3. Slab is your weakest style."
- **All-round grade.** PROFILE shows two numbers: max grade, and all-round grade (the highest grade you've sent in every style). "V4 max, V2 all-round" is honest and gives you a goal.
- **Wall mastery banners.** Ten sends on one wall across sets earns that wall's banner, printed in its shape from the map geometry.

### 4. The climb collection replaces packs

- Every first send of a climb drops that climb's card into your collection. A witnessed send makes it shiny. A climb retired at a wall reset makes the card rare, because nobody can get it any more.
- **No packs, no random draws, no purchases.** You collect what you climb.
- **The card itself:** a printed riso card per climb: wall shape in iso, hold colour as the spot ink, grade, set date and styles. It's generated as SVG from data, so there's no image storage. This is where the Gemini print assets (stamps, plates, halftone) belong.
- The collection is a new PROFILE section grouped by wall. Set pages fill in like an album, and a full set earns the Set Banner's gold edge.

### 5. Weekly rhythm

- **Weekly streaks, never daily.** "Climbed 3 sessions this week" is the streak; rest days are never punished. A session is a verified log on a calendar day.
- **Weekly weakness challenge (optional):**
  - Your weakest style.
  - Three sends.
  - Grades from one band below your tier, so the first wins are easy.
  - It's a quiet line on PROFILE and a replay entry when you finish it; you can dismiss it for the week.
- **Bonus XP for weak styles:** a send in your weakest style earns ×1.5 XP. It's XP only, never territory points, so the turf race stays fair. Favourite styles keep full XP.
- **Log reminder.** If you open VEKT at the gym (verified location) and haven't logged today, MAP's sheet starts with "Log today's sends" and your tier's climbs on the nearest wall. Push notifications wait until VEKT ships as an installed PWA. **Check**

### 6. Not now

- **Guess the Grade and Read the Beta** (daily off-wall games). Both need climb photos. Plastic is read-only and its photos belong to the gym. A photo pipeline means gym permission, uploads and moderation. They're the strongest ideas here for a later, non-climbing-day hook, so revisit them once a gym agrees to share photos.
- **Video logs** (see 1).

## Order to build

1. Setter and player style tags (unblocks everything below).
2. Witness ("Saw it" and QR) and the climb collection, built together because shiny cards need witnesses.
3. Mastery tiers, all-round grade, wall banners.
4. Weekly streak, weakness challenge, log reminder.

## Anti-goals

- Anything that blocks or devalues a solo log.
- Loot boxes, paid packs, or random rewards.
- Daily streaks.
- Radar charts, progress bars, badges as chips, and the other named AI design tells.
- Progression that changes territory points.
