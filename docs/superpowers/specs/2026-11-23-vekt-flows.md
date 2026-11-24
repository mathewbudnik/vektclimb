# VEKT flows (in progress)

Status: working draft with the owner, 2026-11-23. It follows the brief (`2026-11-23-vekt-brief.md`). Each flow lists when it happens, what the player should feel, and the steps.

## Flow 1: Walk in and check the map (agreed)

**When:** the player arrives at the gym or opens VEKT anywhere.
**Feel:** "I know what to climb today," within about 3 seconds.

1. VEKT opens straight onto MAP, in your tier, on the individual lens. There is no splash screen and no feed.
2. **Your standing on the map** comes first, in walls and named against a rival, never as a percentage: "4 walls in your ink. Ana's got 6." Your shape on the map grows and shrinks with it.
3. **Rival card:** the person nearest you, and what they just took. For example, "Ana took Arch on Tuesday. She holds 2 more walls than you." Tapping it opens Arch.
4. **The map:**
   - your walls print in your ink and screen, and everyone else's in theirs;
   - open walls stay paper;
   - your threatened walls drift, slowly misregistered;
   - a **live pulse** shows on walls where someone is climbing right now.
5. **A losing beat.** A lost wall should feel like losing a piece of yourself (the endowment effect). Your ink is scraped off and the other climber's prints over it, but it always comes with the way back ("Take it back"), never with shaming copy.
6. **Session missions:** one line with up to three missions, e.g. "This session: take a wall in Core, send 2 slabs." They pay XP toward levels, banners and inks. They never touch territory, and missing one costs nothing.
7. **Me / Crew switch.** Crew shows areas in crew colours with banners, and overextension status.

Later: "Your wall was taken" alerts, which need push notifications.

## Flow 2: Log a send (agreed)

**When:** the player taps a wall from the map, the rival card or a pulse.
**Feel:** the send landed somewhere, instantly.

1. The wall sheet shows:
   - the wall and your tier;
   - your position and gap in one sentence, e.g. "You're 2nd on Arch. Two more takes it." The player always knows what unlocks more territory.
   - this wall's climbs in your tier.
2. **Each climb has two actions, "Send" and "Flash."** A logged send is a **tick** (see `2026-11-23-vekt-voice.md`). Each is one tap.
3. The row inks in your colour within one frame and a small stamp lands. It never waits on the network.
4. The sentence updates to the new position and gap, then shows what else moved: XP, mission progress, and the crew line if your crew moved.
5. Style is optional. "What was it mostly?" appears only on untagged climbs. It feeds your style mastery, which works like a skill tree.
6. Undo stays available for a few seconds.

## Flow 3: Take a wall (agreed)

**When:** the server confirms your send took the wall.
**Feel:** "That's mine now," and everyone who climbs there will see it.

1. **Takeover on the map.** The previous holder's ink is overprinted by yours: your outline draws in, your ink floods the wall, and a wave runs to the walls around it.
2. **Your standing updates:** "5 walls in your ink. Ana's got 6."
3. **A card presses up over the map** and dismisses itself after about 3 seconds unless tapped. It says: "Arch went. Your ink's on it. Ana's one tick behind." It also shows any reward this builds toward and any mission completed.
4. **Crew line,** if an area flipped.
5. **Defend window:** "Arch is yours till Saturday. Lap it again to keep it."
6. **The other side.** Ana's next open leads with the rival card: "Mat took Arch."

**Celebration scales with rarity:**

| Moment | Treatment |
|---|---|
| Counted tick | Stamp and the updated sentence |
| Take a wall | Card that dismisses itself after about 3 seconds |
| First wall ever, or first in a new tier | Bigger card that stays until dismissed, plus a title unlock |
| Dethrone a holder of 30+ days | Dethroning moment: "Ana held Arch for 41 days. It didn't hold." |
| Crew flips an area | Crew card that every member sees on next open |
| Gym holder at month end | Full poster on the phone and the gym TV |

Achievements and rewards go into their own catalogue (planning step 5).

## Flow 4: Lose a wall, then take it back (agreed)

**When:** someone takes one of your walls while you're away.
**Feel:** a sting first, then a target.

1. Your next open leads with the rival card: "Ana took Arch. Two ticks and it's back." Tapping it opens Arch.
2. **The scar (private).** On your map only, Ana's ink sits over Arch, with the edges of your old ink still showing, like a poster pasted over another. It stays until you retake the wall or the month resets. Other players' maps stay clean.
3. The sheet leads with what you had and the gap: "You held Arch for 12 days. Ana's got 5 ticks to your 3. Two more takes it back."
4. Several losses become one card: "You lost 2 walls. Arch is closest: two ticks."
5. **The retake.** Your fresh ink overprints the scar: "Back in your ink." A quick retake earns a recognition ("Took Arch back in 2 days"), and retakes count toward a revenge-style achievement.

## What the whole gym sees, and the attention budget (agreed)

- **Public:**
  - the top 3 per division, with movement shown plainly;
  - headlines for big shifts only: a top-3 player dethroned from a long-held wall, a top-3 change, an area flip, the gym title. Example: "Ana held Arch for 41 days. Mat took it."
- **Attention budget:**
  - At most one interrupting card per open. Priority runs from your own loss, to your own take, to a gym headline.
  - At most one headline line on the map at a time, and none on quiet days.
  - The gym TV carries the headlines.
  - No pop-ups for routine events.
  - Later push alerts get a hard weekly limit that the player controls.

## STACK becomes Divisions (agreed)

The original reference (`design-refs/app-screens-topography-stack-ribbon.jpg`) was "Division // Stack". The four tier planes are the division ladder, modelled on Duolingo leagues and Clash Royale arenas.

- **Your plane** shows your division's standings: the top 3, you, and what's shifting. It uses the same Me / Crew switch as MAP, so both climbers and crews are ranked.
- **The plane above** shows the way up, tied to calibration: "Two more V5 ticks and you're in Prime."
- **A promotion** lifts your mark off your plane onto the next: "Four V5s this month. You're not sandbagging Core anymore. Welcome to Prime."
- **The existing roll and fan animation** is how you browse divisions.
- **The split of jobs:** MAP answers *where* the battle is, and Divisions answers *where you stand and how high you can go*.
- **Possible later:** swipe sideways through past months (the archive).

## Flow 5: First open (agreed)

**When:** a new climber opens VEKT, probably from a QR code at the gym or a friend's link.
**Feel:** "This is my gym, and I want my colour on it," before being asked for anything. No menu fatigue: get them onto the map fast.

1. The map opens straight away, signed out, showing the gym in everyone's inks, the top 3 and a headline.
2. **Sign-in is asked for only at the first action** (a tick, or anything else that writes). Google or email.
3. Age check (13+) and a display name.
4. **"What do you usually send?"** The answer sets a provisional division: "We'll sort out where you really climb from your ticks."
5. **First tick, guided by first-time tooltips.** The tooltips disappear once the player has been through the flow.
6. **The ink is earned at the first wall** (the Pokémon GO pattern):
   - until then, ticks print in plain house ink;
   - from day one, a locked "Your ink unlocks with your first wall" slot is visible on the profile, so it's obvious early;
   - the first wall opens the ink and screen picker, which previews the choice on that wall;
   - earned inks show as locked, along with what unlocks them.
7. Crews, the Kaya link and the how-to appear only when they're relevant.

## Flow 6: Crews (agreed)

**Feel:** this is my gang. We've got a flag, and we're taking ground together.

1. **Discovery happens when it's relevant:**
   - a friend's invite link or QR code;
   - a prompt after a few sessions: "Low Tide runs Zones 6–12. Start a crew or ask to join one."
2. **Create:** a name, a crew colour, a banner and an invite link. The creator is the leader.
3. **Join:** through an invite link, or by asking to join, which the leader approves. Up to 6 members.
4. **Crew screen:**
   - the banner;
   - the areas held;
   - the overextension status;
   - the month's record;
   - a roster that shows what each member added, never a ranking.
5. **Pings, preset only,** from the crew screen or any wall sheet: "Arch is under threat," "Need one tick on Zone 10," "At the gym tonight," "Clean send."
6. **Leaving:** walls stay with the climber (walls are individual), but their share of the crew's areas leaves with them. The leader can hand over leadership.

**Banner and colour:**
- **Crew colour** is chosen separately. It is what prints on the map in the crew lens.
- **Banner builder.** It starts from about 10 presets built from Swiss architecture and Bauhaus shapes. The leader customises one with a shape picker, a style picker and a colour picker. There's no image upload. This is where the abstract shape language lives. It is a later build, not part of the pilot's first slice.

## Flow 7: Unlock a reward (agreed)

**Feel:** "I earned that, and not everyone has it."

1. **Earn it.** What unlocks what is set in the rewards catalogue (planning step 5).
2. **The moment follows the rarity ladder:**
   - a common unlock is a line in the sentence;
   - a rare ink or title card gets a card that stays until dismissed.
3. **Equip it from the profile locker.** Everything earned is there. Everything not earned shows locked, with how to get it.
4. **Others see it** on your walls (ink, screen, finish) and next to your name in the standings (title).

**Permanence (the Overwatch model):**
- Earned things are never taken away: inks, screens, banners, past-season rewards.
- Titles are dated and permanent: "Gym holder, November 2026."
- Only the live "top right now" finish (e.g. the animated gym-holder screen) shows while the spot is held.

## Flow 8: Month end and the reset (agreed)

**Feel:** the month meant something, and the new one is wide open.

1. **Tension in the final days.** On the final weekend, a quiet line shows on the map: "Two days left. Low Tide's on 58% of the areas; 60 takes the gym." The TV shows the same race.
2. **The month closes at midnight, gym time,** on the last day.
3. **The month's poster (recap card)** is waiting on the next open. It's the monthly Wrapped beat. Printed in your ink and shareable as an image, it shows:
   - your walls at their peak;
   - your best tick;
   - titles and inks earned;
   - where you finished in your division;
   - who held the gym.
4. **The gym holder is crowned:**
   - their banner goes up on the TV for the new month;
   - members get the dated title;
   - the crew starts the new month under the heaviest upkeep.
5. **Clean slate.** Every wall resets to open, with no head start for last month's holders: "New month. Every wall's open."
6. **What stays:**
   - level, XP, mastery and the locker;
   - the record of months and walls held;
   - the division, which carries over and keeps calibrating.

## Flow 9: The gym TV (agreed)

**For:** making the battle public in the room, and turning watchers into players.

1. The live map cycles through divisions, about 20 seconds each. When a wall is taken, the cycle jumps to that division and plays the takeover live.
2. Standings: the top 3 per division, crew rankings, and what moved today.
3. Headlines, one at a time and only big shifts.
4. The month race, e.g. "Low Tide's on 58% of the areas. Four days left. 60 takes the gym."
5. New sets: "Zone 10 got stripped. New set, new race."
6. **A join QR code, always in a corner:** "Scan to put your ink on Silver Street."
7. After a crowning, the gym holder's banner hangs for the month.

## Names (agreed, the Battle.net model)

- **Display name:** chosen by the player and shown everywhere public (map, standings, headlines, TV).
- **Real name:** on the account, visible only to friends. This needs a friends list (mutual, by invite or request), which is a flow still to design.
- **Check:**
  - display names pass a word filter;
  - for under-18s, showing the real name to friends is off by default, and they can turn it on.

## Flow 10: Set change (agreed)

**When:** the setters strip a wall and the gym's climb data shows a new set.
**Feel:** set day is an event, with a fresh race and a shot at a first ascent.

1. The wall goes to paper on the map, marked as a new set. Headline and TV: "Zone 10 got stripped. New set, new race."
2. **The old set is banked.** The last holder gets permanent credit (XP and a Set Banner in their ink): "Zone 10's old set is banked. You held it 18 days: +240 XP and a Set Banner."
3. **First ascents.** The first person to tick each new climb gets the FA, and their name stays on that climb for the life of the set: "FA: Mat."
4. **The race starts from the first tick.** There is no co-op fresh-set phase. The relative-points rules stop strong climbers farming easy new problems.

## Flow 11: Friends (agreed)

**Feel:** the people you climb with are in the game with you.

1. **In person only.** Friends add each other by scanning a QR code at the gym, the Pokémon GO pattern. Both players must be members of the same gym, so nobody can be added from a gym they don't climb at.
2. Friendship is mutual.
3. **Friends get:**
   - your real name, under the name rules;
   - your full profile;
   - a "Friends" view in Divisions, to race your mates;
   - "Saw it" witnessing;
   - the same preset pings as crews.
4. Friends' big moments appear in your since-last-visit line.
5. Removing a friend is quiet, with no notification.

## Flow 12: Profile and style mastery (agreed)

**Feel:** "This is who I am as a climber, and I can see myself getting better."

1. **Top of the profile:**
   - your display name;
   - your equipped dated title;
   - your ink shown on a wall;
   - your level as a sentence ("Level 7. 480 XP to 8.").
2. **Record:** walls held this month, months held, FAs, dated titles, Set Banners.
3. **Style mastery, a branching skill tree:**
   - **Trunk:** five style levels ("Crimp 7, Slab 3"), grown by ticking climbs tagged with a style. Harder climbs relative to your level grow it faster.
   - **Branches:** technique nodes per style (heel hooks, toe hooks, mantles, deadpoints, and so on), unlocked by ticking climbs tagged with that move.
   - **Tags** come from setters, plus an optional "What was the crux?" after a tick. A climb takes the majority answer once enough people have voted. The tree fills in as tagging grows.
   - **Antistyle:** your weakest style is called out ("Slab's your antistyle. Trust your feet."). Earned boosters double the mastery gained in it for a session.
   - **Owner's visual idea, the DNA ribbon** (idea only, not yet designed): the mastery tree is shown as the twisting DNA-strand ribbon from the original reference (`design-refs/app-screens-topography-stack-ribbon.jpg`, "Style // Ribbon"). The strands are your styles, woven together. Tapping the strand opens it and zooms in, revealing how you rank in each style and the technique branches within it. The ribbon is the climber's identity at a glance, and opening it is how you explore the tree. **Update 2026-11-23:** the curved ribbon is dropped. The DNA is now crossed bars, one per style, that turn and slide into a straight row to become the tree (see the art direction doc).
4. **Edge per style,** as plain rows: "Overhang V4, your best. Slab V2, two behind."
5. **Locker:** inks, screens, titles and banners. Earned ones can be equipped, and locked ones show how to get them.

## Rules backlog, raised during the flows (for the game-rules document and the balance simulation)

- **Level from sends.** The level is calculated from your sends, never declared. The rough grade given at sign-up is provisional. Existing engine rules:
  - auto-promote on the 4th send above your band within 60 days;
  - hold a jump of 2+ tiers for 24 hours;
  - demotion is slow, with a 30-day lock.

  A flash at or near your max weighs extra toward calibration.
- **Points relative to your level** (starting shape):
  - +2 above your level: 180, and the send flags calibration;
  - +1: 140;
  - at your level: 100;
  - -1: 50;
  - -2: 10;
  - -3 or lower: 0 (XP only).

  Flash multiplier: x1.5 at your level, x1.2 one below, none lower. Goals: no farming easy climbs, and a V10 climber can't stomp the gym on V8s.
- **Diminishing returns replace the hard daily cap.** Per wall per day, sends count 100%, 100%, 70%, 50%, 35% and so on, with a floor of 10%. XP tapers more gently. High-volume sessions still pay.
- **Tier bands** are set from SST's real grade distribution: 4 or 5 bands, and the V8+ split (e.g. V6–8 and V9+).
- **Style mastery tree** (Duolingo-like):
  - mastery levels per style;
  - earned boosters, never bought, e.g. double XP in your weakest style.
- **Small-crew bonus** is a pilot balancing lever, from the brief.
