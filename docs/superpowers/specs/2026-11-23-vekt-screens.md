# VEKT screen inventory

Status: draft, 2026-11-23. Built from the brief (`2026-11-23-vekt-brief.md`), the flows (`2026-11-23-vekt-flows.md`) and the voice (`2026-11-23-vekt-voice.md`). Every screen lists its job, where you enter it, what's on it in priority order, its actions, its states, and the proven pattern it borrows. Grey wireframes are drawn from this document.

## 1. Structure

### Navigation

Four tabs, with Map as home:

| Tab | Job | Proven pattern |
|---|---|---|
| **Map** | Where the battle is | Home-is-the-board: Clash of Clans village, Pokémon GO map, Splatoon turf |
| **Divisions** | Where you stand and how high you can go | Duolingo leagues, Clash Royale arenas |
| **Crew** | Your gang and its ground | Clash of Clans clan tab |
| **Profile** | Who you are as a climber | Overwatch career profile, Spotify Wrapped identity |

Other rules:
- Logging lives in the wall sheet, never in a tab. You log where the wall is, as Strava segments live on the activity they belong to.
- Moments (take, unlock, promotion, month poster) are overlays queued by the attention budget, never screens you navigate to.
- The app opens on Map every time, with no splash screen and no feed.
- Apple's guidance puts 3 to 5 tabs as the readable range, and 4 sits inside it.

### Global player states

Every screen handles each of these:

| State | Meaning |
|---|---|
| Signed out | Can look at everything public. The first write asks for sign-in. |
| New (before first wall) | Ticks print in house ink. First-time tooltips are on. The ink slot is shown locked. |
| Provisional | Division set from "What do you usually send?", still calibrating from ticks. |
| Regular | Everything on. |
| In a crew / Crew leader | Crew lens has your colour. Leader tools are on. |

### Global conditions

| Condition | Behaviour |
|---|---|
| Loading | The map structure draws first. Inks fill in when data arrives. No spinners over the map. |
| Offline | Ticks queue locally and the rows ink as sent. One line: "Saved. It counts once you're back online." |
| Quiet day (nothing changed since last visit) | No since-last-visit line, no headline, no card. |
| First days of the month | Board is clean: "New month. Every wall's open." |
| Final weekend of the month | Month-race line on Map and the TV. |
| Live update | Changes animate in place. Nothing jumps. |

## 2. Screens

### 2.1 Map (home)

**Job:** show whose ink is where, and what to climb today, within 3 seconds.
**Enter:** app open, Map tab, or a link to a wall.

**On screen, top to bottom:**
1. Title and gym.
2. Division selector (Base, Core, Prime, Apex). Opens on yours.
3. **Standing line:** "4 walls in your ink. Ana's got 6."
4. **Rival card:** "Ana took Arch on Tuesday." Or the one interrupting card this open, if the queue has one.
5. **Headline line**, only for a big shift since your last visit.
6. **The map:**
   - inks and screens;
   - your threatened walls drift;
   - live pulse on walls being climbed;
   - your private scars.
7. **Missions line:** "This session: take a wall in Core, send 2 slabs."
8. **Me / Crew switch.** Crew shows areas in crew colours and banners, and overextension.

**Actions:** tap a wall or area to open its sheet; switch division; switch lens; tap the rival card to open that wall.

**States:**
- Signed out: no standing, rival or missions lines. A "Tick it to put your ink here" prompt on the first wall tap.
- New player: tooltips for the first tick.
- No crew: the Crew lens shows other crews, plus a "Start or join a crew" line.
- Offline: the cached map with the offline line.
- Loading, quiet day and month edges: as in the global conditions.

**Proven:** the board as home (Clash, Pokémon GO); a rival or revenge entry (Clash of Clans revenge, Strava segments); live presence (Strava Beacon); missions (Pokémon GO field research, without daily pressure).

### 2.2 Wall sheet (over the map)

**Job:** the race on one wall, and the place you tick.
**Enter:** tap a wall on Map, the rival card, a headline, or a ping.

**On screen:**
1. Wall name, division, set date.
2. **Position sentence:** "You're 2nd on Arch. Two more takes it." Or the holder view: "Arch is yours till Saturday. Lap it again to keep it."
3. A scar note, if you lost it: "You held Arch for 12 days."
4. **Climbs in your division**, in wall order:
   - hold colour and grade;
   - FA name;
   - **Send** and **Flash** on each.
5. Standings on this wall (top few, with you).
6. "Ping the crew about Arch," if you're in a crew.

**Actions:** Send, Flash, Undo (a few seconds), Saw it (on a friend's or crewmate's tick), optional style or crux question after a tick, ping the crew.

**States:**
- **New set:** paper wall, "New set, new race," FAs up for grabs.
- **Diminishing returns:** "Fifth lap on Arch today. Your skin's paying more than the wall is."
- **Over your level / calibration flag:** quiet, no copy until a bump happens.
- **Offline:** queued ticks.
- **Signed out:** the actions ask for sign-in.
- **No climbs in your division** on this wall: says so, and points to the nearest wall that has some.

**Proven:** Strava's segment view (position, gap, leaderboard on the thing itself); one-tap logging (Duolingo's "one lesson counts").

### 2.3 Moments (overlays, queued)

At most one interrupting moment per open, in this priority order:
1. Your loss.
2. Your take.
3. Promotion.
4. Unlock.
5. Gym headline.

Everything else becomes a line.

| Moment | Form |
|---|---|
| Tick | Stamp in the row and the updated sentence (not an overlay) |
| Take a wall | Card presses up, dismisses itself after about 3 seconds |
| First wall | Card that stays until dismissed. Opens the **ink picker**. |
| Dethrone (30+ days) | Dethroning card |
| Crew flips an area | Crew card; every member sees it on next open |
| Promotion | Divisions animation: your mark lifts to the next plane |
| Rare unlock | Card that stays until dismissed, with "Equip" |
| Month poster | Full-screen recap on the first open of a new month, shareable |

**Proven:** celebration scaled to rarity (Duolingo milestones, Apple HIG restraint); Spotify Wrapped for the poster.

### 2.4 Divisions

**Job:** who runs each division, where you rank, and the way up.
**Enter:** the Divisions tab, or a promotion moment.

**On screen:**
1. The exploded planes (the existing roll-and-fan animation), with your plane in focus.
2. **Your plane:** the top 3 and you, with movement: "Ana runs Core with 6 walls. You're 3rd."
3. A **Climbers / Crews / Friends** switch for the standings.
4. **The plane above:** the way up, tied to calibration: "Two more V5 ticks and you're in Prime."
5. **Full standings**, one tap away, as a plain ranked list.

**Actions:** roll through planes; switch the standings view; tap a name to see their public profile (and add them as a friend, but only by QR in person).

**States:**
- Signed out: standings only, no "you".
- Provisional: "Placing you. Three more ticks."
- Top division: no plane above, so the way up becomes "Hold Apex."
- No friends: the Friends view says how to add one at the gym.

**Proven:** Duolingo leagues, Clash Royale arenas, Strava friend leaderboards.

### 2.5 Crew

**Job:** your gang, its ground, and how you coordinate.
**Enter:** the Crew tab, a crew card, an invite link.

**States, by who you are:**
- **No crew:**
  - the crews at your gym, with banner, colour and areas held;
  - "Ask to join" on each;
  - "Start a crew."
- **Member:**
  - banner;
  - areas held;
  - overextension status;
  - the month's record;
  - roster rows saying what each member added ("Sam ticked Arch and Zone 10 into the crew");
  - pings.
- **Leader:** everything a member sees, plus:
  - join requests;
  - invite link and QR;
  - crew colour;
  - **banner builder** (about 10 Swiss and Bauhaus presets, with shape, style and colour pickers);
  - remove a member;
  - hand over leadership.

**Actions:** ask to join, accept an invite, send preset pings, leave the crew.

**Edge states:** a pending join request; a full crew ("Low Tide is full"); the last member leaving dissolves the crew.

**Proven:** Clash of Clans clans (banner, roster, request to join, roles), without chat. Duolingo Friend Streak shows that motivation without messaging works.

### 2.6 Profile

**Job:** who you are as a climber, and what you've earned.
**Enter:** the Profile tab, or a friend's name.

**On screen:**
1. Display name, equipped dated title, your ink shown on a wall.
2. Level sentence: "Level 7. 480 XP to 8."
3. **DNA.** One bar per style, crossing like strands (decided 2026-11-23, replaces the curved ribbon). Tap and the bars straighten into the mastery tree.
4. Edge per style, as plain rows.
5. Record:
   - walls held this month;
   - months held;
   - FAs;
   - dated titles;
   - Set Banners.
6. **Locker** entry.
7. **Friends** entry, with your QR code.
8. Settings.

**States:**
- Your own profile vs a friend's (adds their real name, if allowed) vs a stranger's public profile (display name, title, ink, record only).
- New player:
  - "No ticks yet. Everyone's a punter on day one."
  - a locked ink slot: "Your ink unlocks with your first wall."
- No style tags yet: "Styles show up once climbs here are tagged."

**Proven:** Overwatch career profile and collection; Riot's mastery redesign; Spotify Wrapped identity.

### 2.7 Mastery tree (zoomed DNA ribbon)

**Job:** see each style's level and its technique branches, and know what grows them.

**Shows:**
- the five style levels (the trunk);
- technique nodes per style, open or locked (the branches);
- your antistyle, called out;
- any active booster.

**States:** a branch with too few tagged climbs at the gym shows "Opens as climbs here get tagged."

**Proven:** Duolingo's skill path; RPG skill trees.

### 2.8 Locker

**Job:** equip what you've earned, and see what you haven't.

**Shows:**
- inks;
- screens;
- finishes;
- titles;
- banners.

Each item is earned (equip) or locked (how to get it). Live-only finishes show "Shows while you hold the gym."

**Proven:** the Overwatch collection; Fortnite's locker.

### 2.9 Friends

**Job:** your climbing people.

**Shows:**
- your friend QR code;
- a scanner;
- the friend list.

**Rules:** in person only, same gym only. Removing a friend is quiet.

**Proven:** Pokémon GO friend codes and QR.

### 2.10 Onboarding (just in time)

There's no front-loaded onboarding. The pieces appear at the moment they're needed:
- **Sign-in sheet,** on the first write (a tick, a join): Google or email.
- **Age check (13+) and display name,** right after sign-in.
- **"What do you usually send?"** Sets the provisional division.
- **First-tick tooltips,** on the map and wall sheet, gone after the first tick.
- **Ink picker,** opened by the first-wall moment. It previews your choice on that wall.
- **Kaya link,** offered from Profile later, only if relevant.

**Proven:** Duolingo's value before sign-up; Pokémon GO's delayed team choice.

### 2.11 Settings

**Covers:**
- display name, through the word filter;
- real-name sharing with friends (off by default under 18);
- notifications (later);
- privacy;
- linked accounts;
- sign out;
- **delete account** (required for a 13+ audience).

### 2.12 Month poster

**Job:** the month's recap, in your ink.

**Shows:**
- your walls at their peak;
- your best tick;
- titles and inks earned;
- your final place in your division;
- the gym holder.

**Actions:** share as an image.

**Enter:** automatically on the first open of a new month, then from Profile's record.

### 2.13 Gym TV (`/tv/<gym>`)

**Job:** the battle, public in the room, and the way new players join.

**Shows:**
- the live map cycling divisions, jumping to live takeovers;
- standings;
- one headline at a time;
- the month race;
- new sets;
- the gym holder's banner;
- **a join QR code** at all times.

**States:**
- Night or closed: a slow cycle of standings.
- No data: "New month. Every wall's open."

### 2.14 Owner and setter tools (`/owner`)

These are prerequisites for the game working, not for the players.

**Covers:**
- gym data sync status, including the frozen-sync alarm;
- setter tagging of styles and techniques per new set, in under a minute per set;
- wall correction;
- moderation of display names;
- purging demo data.

## 3. Prerequisites outside the screens

These must exist for the product to succeed at a pilot gym.

| Prerequisite | Why |
|---|---|
| Gym data sync (snapshot now, live gym data later) | Walls, climbs and set changes drive everything |
| Location check at tick time | Keeps territory honest |
| Calibration engine (level from ticks, relative points, diminishing returns, overextension) | Fairness: no sandbagging, no stomping |
| Offline tick queue | Phones at the wall lose signal |
| Word filter for display names | Public names on a gym TV, 13+ audience |
| Account deletion and minimal data | 13+ audience; a gym won't sign without it |
| First-party analytics (ticks, opens, takes, losses, D7/D14) | To tune the pilot from real numbers |
| Printed QR codes at the gym (join, friends) | The in-person growth loop |
| A TV screen and a browser at the gym | The public battle |
| A setter willing to tag | The mastery tree and ribbon depend on it |
| A gym agreement covering data, the TV and minors | Pilot access |

## 4. Not in this inventory (later)

- Push notifications and "your wall was taken" alerts.
- Crew chat.
- Gym vs gym.
- Outdoor crags.
- The month archive in Divisions (swiping sideways through past months).
- The climb collection cards.
