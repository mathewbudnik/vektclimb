# VEKT screen inventory

Started 2026-12-12. A working draft, filled in as the owner answers questions. One row per screen.

**The goal:** every screen and flow VEKT needs to replace Plastic (setters), Kaya (climbers) and Stōkt (spray walls), each copied from a real screen in a working app. Everything is built to this list first; the visual design pass comes after.

**Order of areas** follows the pitch order: 1) the setter tool, for the Silver Street crew; 2) the member app and the cost story, for the route setting director and the GMs; 3) the territory game, for friends play-testing.

## How to read the rows

- **Reference:** the real screen the VEKT screen copies. A blank path means no screenshot is saved yet.
- **VEKT state:** read from the code and `docs/STATUS.md`, not from use.
  - **Missing:** no screen.
  - **Built, unchecked:** the screen exists, but nobody has used it signed in on the live site. The whole setter tool is in this state: setter sign-in is still off live.
  - **Rough** or **Solid:** only the owner, or a signed-in click-through, can give these. None given yet.
- **Owner's notes:** what to change from the reference, in the owner's words where we have them, with the date.

Where the references live:

- Plastic, screen by screen from its own code: `docs/superpowers/specs/2026-12-09-plastic-rebuild-map.md` (written before PRs #69–#79, so its VEKT column is partly out of date).
- Plastic, the owner's phone recording of 2026-12-11 (Assignment, zone page, gym map, gym overview): notes in the shared notes folder, `setter-plan-walkthrough-2026-12-11.md`. The recording is in the owner's Downloads.
- Kaya and Stōkt, screen by screen: `docs/superpowers/specs/2026-12-09-kaya-rebuild-map.md`. Screenshots: `docs/research/kaya/store-screenshots/`, `docs/research/kaya/stokt/`, and three Kaya screens in the main checkout at `docs/screenshots/kaya-tour-2026-12-10/`.
- Territory: `docs/superpowers/specs/2026-12-12-territory-core-design.md` on branch `claude/territory-core-833b5a` (PR #91, not merged). Models: INTVL and Duolingo.

## The two sides of the app (owner, 2026-12-12)

"We have to very much divide the app into the setter side and the individual user side."

| | Climber side | Staff side |
|---|---|---|
| Who | Every account | Momentum employees who have been given access |
| What they see | The gym's climbs, logging, their profile, the territory game: "essentially what Kaya does for the user" | The setting day, walls and climbs, spray wall set-up, gym admin |
| What they never see | Anything on the staff side, and no climb until it is published | |

- **Nothing reaches climbers until it is published.** Today the crew finishes around 4:00, publishes in Plastic around 3:30 to 4:00, and the climbs show for climbers around 5:00.
- **Spray walls follow the same split:** uploading and publishing a spray wall is a staff job, not something any climber can do.
- **In the code today** (read, not checked signed in): the staff side is `/setter`, reached from a "Setter tools" row on You that only staff and owners see; the server checks a staff role (admin or setter) on every staff request; spray wall photos, publishing and the hold editor are staff-only on the server, but their screens sit under the climber-side `/spray/...` addresses, not inside the staff side.

## States every screen needs (owner, 2026-12-12: plan "even skeleton loaders")

Each row in this inventory is not done until all of these are designed for it:

| State | What it is |
|---|---|
| Loading | A skeleton in the shape of the loaded screen (same header, same map area, same rows), so nothing jumps when the data arrives. Plastic shows a grey skeleton on every tab switch; VEKT shows one only on first load, then keeps what it has on screen while it refreshes. |
| Empty | What the screen says when there is nothing yet ("Phil hasn't picked today's zones yet"), as a fact, with the one thing you can do. |
| Saving and saved | Every edit shows that it saved. |
| Undo | Every delete, strip, move or swap offers Undo straight away (row 1.27). |
| Someone else changed it | The screen updates live and says who ("AK took the V6"). |
| No signal | Gym wifi drops. The screen keeps what it has, says it is offline, and sends changes when it is back. |
| Error | What went wrong in plain words, and Try again. Never a raw error. |
| Not allowed | A setter who opens a head-setter screen is told so and sent back, not shown a blank page. |

## Rules for the setter side (owner, 2026-12-11 and 2026-12-12)

- **The map is the interface (owner, 2026-12-12).** "I don't want drop down menus. I'm looking for an intuitive, interactable map that shows icons of everything... I want to see more of the map." Lists are fine for small jobs (print tags, a wall's tags: "we don't need a crazy screen for it"), but anything about where a climb is happens on the map, by tapping and dragging. No dropdowns anywhere on the setter side. The owner's message ended "...[that's] not what the app is supposed to be"; Claude reads this as: screens made of lists and forms are not the app, the map is. The owner did not object when this was played back. The list-heavy sketches (tag several, removed climbs, zone page, Set-up) should be redrawn starting from the map.
- **Every setter can edit everything (owner, 2026-12-12).** "None of the setters will sabotage and break the app. I just want people to be able to edit, people to do things, because we can have conversations in person on what we're doing or what's changing. I don't want this to feel like you're being stuck in any way. I want everything to be extremely adjustable." So there are no head-setter-only screens or buttons for the work itself: picking zones, the bank, sections, adding someone, grades, restore, plan, numbers, colours, tags, targets, walls, schedule. The safety comes from Undo and the removed-climbs list, not from locking things. This overrides Claude's earlier call (open question 15) that Plan, Numbers and Set-up are head setter only. **The only admin-only actions are inviting and removing people** (owner, 2026-12-12): "I only really want inviting people, deleting people, just those roles to be specific admin roles. The more dangerous things." Admin is the owner for now; which senior setters also get it is decided "when we're actually inviting people and building that out".
- **Anyone can start the day (owner, 2026-12-12).** "I don't want to make it head setter exclusive because sometimes the head setter's out of town, or someone else needs to step up and set up the day." Whoever starts it, "everyone can see, okay, this plan started, dive in", then each setter picks their section. "A cloud collaboration kind of thing." Wherever this file says Phil or the senior setter picks zones, read: whichever setter starts the day.


- "An overglorified whiteboard", "an overglorified spreadsheet with buttons". No feature a spreadsheet user wouldn't miss.
- Phone first, and clean on a laptop too (the senior setter plans on a laptop).
- Every action has a way back: back, delete or undo.
- Nothing hidden in menus.
- No bugs on the live link. The crew plays with it freely; there is no demo.
- Facts, not orders: no "due" or "overdue" wording.
- For the design pass later, not now (owner, 2026-12-12): "extremely intuitive design, modern design principles"; touches like liquid glass are welcome. DESIGN.md currently says flat, plain pages; the design pass settles it.

---

## Area 1: the setter tool (replaces Plastic)

### 1a. The setting day

This is the flow the crew will judge. The main screen is not settled: it depends on what the real whiteboard shows (open question 1).

| # | Screen | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 1.1 | **The day** (main screen): a picture of the walls being set today, with every setter's section, climbs, grades and colours on it, live | Plastic Assignment (one tab per zone) for what it covers. For the live part: a shared Excel or Google Sheets file, where you see what other people are grabbing as they do it (owner, 2026-12-12) | Built, unchecked, **but not this**: `/setter/$gym/day/$date` is boxes and text with no wall picture (notes folder `auto-pool/5-390-take-my-stretch-took-4.jpg`); `/setter/$gym/assignment` copies Plastic's tabs | **Visuals, not text** (owner, 2026-12-12): "Hummingbird 1, 2, 3 or Comp Wall 1, 2, 3 is not intuitive. I need visuals and I want actual icons." "I don't love the zone names. I don't love text. I want interactive." Shows zones, climbs, who is where, grades and colours. "Super minimalist": few buttons, no confusion. Not the bare whiteboard (a list of grades with an initial and colour beside each), which is what the crew uses today. One page for the whole day (2026-12-06). Zone names are "fine for now" but not enough by themselves: "the numbers are annoying to keep track of"; plain walls are too hard to tell apart, so the screen needs an indicator of who has which zone and where it is, on a picture of that part of the gym (2026-12-12). Where to tap should be obvious: "a modern app". **A first click-through mockup was shown in chat on 2026-12-12 (gym map from above, real Silver Street wall shapes); the owner's reaction decides the picture (open question 3).** **Owner on the mockup, 2026-12-12:** "this looks much better", "I think this flow makes sense", the claim icons "look solid", seeing the bank "makes sense". Changes: sections are not a fixed four per wall. The whole stretch picked for the day is cut evenly into one section per setter in that day (8 setters across Hummingbird 7 and 8 means 8 sections; 7 setters means 7 bigger sections and 28 climbs). Density differs by zone and the crew is still working out how far 32 boulders go, so nothing about section size is fixed. Seeing what others are grabbing matters most when people go for the same grades. Tap or drag should both work; "a super seamless feel". |
| 1.2 | **Pick today's zones** (senior setter): tap the zones on the gym map; the grades for the bank fill in from the curve | Plastic: Gym overview bell curve, then Reset counts grid per zone. Reference image: notes folder `plastic-zone6-gym-curve-targets.jpg` | Built, unchecked: `/setter/$gym/plan` with auto pool from the grade curve | **Who is in today fills itself in** (owner, 2026-12-12): the app tracks which setters with access have logged in to the setter side that day ("if there's 10 setters and only 8 log in, we know what 8"), and that updates for Phil without anyone typing a number. The section count comes from it. "Phil selects the zones. He knows the map." Everyone knows the map (2026-12-12). Planning is grades only; no typing counts (2026-12-09, 2026-12-11). Never cap how many zones. A redesign is waiting in session `map-and-simplify-the-set`. |
| 1.3 | **The bank:** the day's grades, which setters pull from | Plastic workaround: the senior setter puts all the day's climbs in one zone | Built, unchecked: pool sheet on the day board | Each setter writes their own colour; colour is not planned (2026-12-12). Setters swap grades freely; nobody is told (2026-12-11). |
| 1.4 | **Take your section and dot your four climbs:** tap a section of wall, tap your name, pull four climbs from the bank, dot them down | None in Plastic. This is the owner's ask | Part built, unchecked: stretch claims, wall sections, dot placing | "Just click the section of the wall that they're going to set", "click their name", "dot down their 4 climbs" (2026-12-12). "Very clear zone walls where everything is." Probably the same screen as 1.1. |
| 1.5 | **See everyone live:** what others have taken and what they are on right now | A shared Excel or Google Sheets file | Missing (claims update live; nothing shows who is looking at what) | "An interactive cloud kind of establishment"; "they can see other people's climbs" (2026-12-12). "Andy is looking at that V6", so people talk in person; a climb can't be taken twice (2026-12-06, 2026-12-11). |
| 1.5a | **Add someone to the day** after it has started: share climbs with them, or append a section | None | Missing | "Some sort of ability to add someone else to the day, something simple" (2026-12-12). Sections already claimed never move. |
| 1.6 | **Finish a climb:** any setter can mark a boulder finished | Plastic: status chip on the climb card, which bounces you to Tags and Location | Built, unchecked: two statuses (Not set, Complete), climb page opens at the missing field | "Everyone has the ability to say a boulder's finished" (2026-12-12). Nothing should block it; each boulder starts with a simple spec. A short style list that matches the climber side (2026-12-11). |
| 1.7 | **End-of-day check and publish:** one senior setter goes through every boulder, confirms the grade swaps and changes, checks each off, then publishes | Plastic: Checked off status per climb, Publish Set per zone | Built, unchecked: each set goes up whole, wall by wall, from the setting day once every boulder has a grade and colour (`docs/plan/setting-day.md`). Publish day and the fix list are gone (D10); `/setter/$gym/fix/$date` sends you to that day's board | "The head setter or one of the seniority setters will go through and check things off, make sure everything's good, make sure all the swaps, grade swaps, everything that happens, that's when that gets buttoned up" (2026-12-12). Done by one or two people at the end. Publish around 3:30 to 4:00; climbers see it around 5:00. Publish only when every climb is finished (owner, 2026-12-12). |
| 1.8 | **Move a climb to another zone** | Plastic: delete and re-add | Built, unchecked: same-day move (#70), drag a dot | "This is the big one" (2026-12-09). |
| 1.9 | **Tag many climbs at once** | Plastic: one climb at a time | Built, unchecked: tag mode | The tag list is fine; one at a time is the complaint (2026-12-09). |

### 1b. Walls, climbs and the gym

| # | Screen | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 1.10 | **Gym map** (setter view) | Plastic `/map/:gym`, flat | Built, unchecked: `/setter/$gym`, 3D walls | 3D by the owner's choice. |
| 1.11 | **Zone (wall) page:** climbs left to right, tabs Map, Wall, Gym, Setters, Tags, Photo | Plastic zone page | Built, unchecked: `/setter/$gym/wall/$wall` | "Tab after tab" is complaint 1 (2026-12-06). Do the tabs stay? |
| 1.12 | **Climb page / add a climb** | Plastic climb dialog and + | Built, unchecked: `/setter/$gym/climb/$climb`, add dialog | Minimal core climb info (2026-12-12). |
| 1.13 | **Place a climb's dot** on the phone | Plastic Location modal (needs a computer) | Built, unchecked | One tap, in the same flow as grade and colour (2026-12-06). **Owner, 2026-12-12, the main Plastic complaint here:** "You have to manually drag and drop all the dots for all the climbs... zoom in, tap multiple times, make sure it's aligned with the dots next to it. There's no auto locking dots. It doesn't zone into a specific distance from the wall. It's all manual... not consistent... inefficient." Claude's call from that: dots are never placed freehand. When a setter takes a section, its four dots appear already on the wall line, a fixed distance off it, evenly spaced left to right. Dragging a dot slides it along the wall only; tapping the wall adds one; "Space evenly" re-spaces a wall. Sketch shown 2026-12-12; owner: "that looks a lot better for sure." Dots never go off the wall: "they're never putting [climbs] on a freestanding volume. It's always following the footprint of the wall" (owner, 2026-12-12), so there is no freehand exception. |
| 1.14 | **Reset a wall** (full or fill-in), strip by colour, tag or anchor | Plastic reset page | Built, unchecked: `/setter/$gym/wall/$wall/reset` | |
| 1.15 | **Wall ages:** which wall is oldest | Plastic gym map age badges, Walls list on Gym overview | Built, unchecked: Gym list | Oldest wall goes next; 6-week goal at SST and Memorial, top-out boulder and island exempt; shown as facts (2026-12-08, 2026-12-11). |
| 1.16 | **Gym overview:** bell curve against targets, colour bars | Plastic Gym overview | Built, unchecked | Keep, but out of the setting flow (2026-12-11). |
| 1.17 | **Ropes:** the same day flow as boulders, with dots on anchors | Plastic rope walls | Built, unchecked (anchors, 5.x grades, strip by anchor exist in the code; no lead or top rope switch found) | Katy only. 2 routes per setter (2026-12-07). Owner, 2026-12-12: "it's very much the same way, putting your dots on the map, but instead it's on anchors. There's specific anchors in the gyms." "Grade system's a little different. There's lead and top rope. Most of the gym is lead, but there should be a button to specify that." Claude's calls: a rope route's dot locks to an anchor, not anywhere along the wall; each route has a Lead / Top rope switch that starts on Lead; sections for a ropes day are cut by anchors, not by wall length. **3D for rope walls is unresolved** (owner: "if we just make taller walls, it'll look kind of lame... a lot of overhang, a lot of geometric shapes... I don't really know what direction to go"). Claude's call for now: ropes use the from-above map only, with anchors as fixed points; no 3D rope walls until there is a real model of them, which is an art job for the design pass. Offered by the owner: compare ropes and boulders side by side in Plastic (read only) before building. |
| 1.18 | **Print tags** | Plastic placards | Built, unchecked: `/setter/$gym/cards` | Grade, clear colour with its name, QR, wall line; no setter name (2026-12-07). |

### What the crew opens Plastic for outside a setting day (owner, 2026-12-12)

- **Change a grade** when it turns out wrong or climbers complain: "maybe a V7 is too hard... the community votes it that it's V8, so we just will sometimes bump it to V8". Grade swaps too.
- **Add tags** to a climb.
- **Fix a climb that didn't upload to Kaya.**
- "More admin stuff": **look at the analytics pages, look over the walls, pre-plan a day.**

The owner named nothing else. Rows the owner did not name are marked "not named" below; they are candidates to tuck under the head setter's set-up or to leave off the crew's link (open question 15).

| # | Screen | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 1.18a | **Climbs where climbers disagree with the grade:** a short list, each with the votes and a one-tap regrade | Plastic "stiffness" per climb, read climb by climb | Part built, unchecked: the climb page shows the easier / as set / harder votes; no list across the gym | The regrade case above (2026-12-12). Only a setter's regrade moves the curve; climbers' grades go to this list (2026-12-09). |
| 1.18b | **Did it reach climbers:** each published climb shows that it is live for climbers | Plastic "Published to KAYA" on the card, which sometimes fails | Not audited | "Sometimes something bugs and doesn't upload to Kaya" (2026-12-12). In VEKT the map, list and notices read the same data, so this should be a plain confirmation. |

### 1c. Set up and admin (head setter)

| # | Screen | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 1.19 | **Sign in:** Google, Apple, a code by email, or an email and password | Plastic login (email and password, Google) | Part built: Google, Apple and emailed codes exist in the code; emailed codes and Apple are off on the live site; no passwords | "Do both Google accounts, email codes. I want other ways to log in too": Apple, Google, and a password that is saved hashed (2026-12-12). "I don't know what people's emails are", so a setter signs in their own way and asks for access (row 1.21). What each needs: Google is free now; emailed codes and password reset emails need paid email sending; Apple needs the Apple Developer enrolment. |
| 1.20 | **Practice copy of a gym** | None | Missing | Real walls and current climbs, safe to delete and rearrange, not overwritten by the Plastic sync (owner yes, 2026-12-12). "We need a practice copy of the gym to be able to actually test": create, publish and strip climbs. The same copying is how Silver Street's existing boulders get carried over when a gym moves onto VEKT, and how new gyms start (2026-12-12). |
| 1.21 | **Give people access:** invite only. The head setter or owner enters a person's email; that email is let in when it signs in | Plastic Users (add by email, invite) | Built, unchecked: `/setter/$gym/users` adds by email, changes role, removes; a listed email gets in on sign-in. No invite email is sent | **No way to ask for access** (owner, 2026-12-12): "I don't want to get spammed by that." "We find out a good email from that user and we can just send them an invite, invite only, and then auto approval." Supersedes the approve-or-deny idea from earlier the same day. |
| 1.22 | **Colours, tags, grade targets** | Plastic settings pages | Built, unchecked | |
| 1.23 | **Walls admin:** add, rename, retire, draw the line, change the live set | Plastic wall settings | Built, unchecked | |
| 1.24 | **Setter stats and reports** | Plastic Setters page, reports | Built, unchecked | |
| 1.25 | **Calendar and tasks** | None in Plastic | Built, unchecked | Calendar must not read like homework (2026-12-08). **Not named 2026-12-12; candidate to leave off the crew's link.** |
| 1.25a | **Weekly setting schedule:** which gym is set on which day, stored once by the head setter | None | Missing (gym settings has a rotation field only) | The schedule is the same every week: 7 a.m. Monday, Tuesday, Thursday, Friday (2026-12-12). Which gym falls on which day is not written down yet. The app uses it to open the right gym's day by itself. |
| 1.26 | **What climbers see:** hide grades, hide setters, gym info, contacts, auto reports, export | Plastic "KAYA settings" | Built, unchecked | **Not named 2026-12-12.** Hide grades and hide setters are head-setter set-up; contacts, auto reports and export are candidates to leave off the crew's link. |
| 1.27 | **Undo, and bring climbs back:** undo right after any action; a list of removed climbs that any setter can restore (owner, 2026-12-12), one climb, a wall, or the whole gym | None in Plastic: restoring means emailing Kaya | Not audited. Deletes are soft in the data (`deleted_at`), so the climbs still exist; no restore screen found | "We need fail safes. If you accidentally delete part of a wall, you can undo and bring those climbs back." "There was a time where Phil accidentally deleted all the climbs in the gym. We had to contact Kaya, send an email to them to get those climbs back. It was a whole tedious process. We should just give them the opportunity to correct that themselves." (2026-12-12). Every action needs a way back (2026-12-12). |
| 1.28 | **Spray wall set-up for staff:** photograph a wall, publish it, mark its holds, reset it | Stōkt wall setup (the vendor does it for a fee) | Built, unchecked; staff-only on the server, but the screens live on the climber side (`/spray/$wallId/holds`) | Belongs on the staff side with the rest of the gym admin (2026-12-12). |
| 1.29 | **The way in and out of the staff side** | Plastic is a separate website from Kaya | Built, unchecked: "Setter tools" row on You, "Back to VEKT" in the setter menu | The whole structure has to make sense as two sides of one app (2026-12-12). The gates must be obvious, above all the way for a setter to reach the setter side (2026-12-12). **Landing (owner, 2026-12-12):** a hybrid. The app reopens where you left off, except that a setter account opening the app at a setting time lands straight on the day, "ready to set". The crew sets at 7 a.m. on Monday, Tuesday, Thursday and Friday. "I don't want a bunch of screens that you have to navigate through. I just want it to be there, and you just have the screen that you need." |

### 1d. Moving a gym from Plastic to VEKT, and a trial day

Owner, 2026-12-12: how does a trial day work while climbers are still on Kaya? Can VEKT's boulders be pushed into Plastic or Kaya? There is no Kaya API key.

What is known:

- **Plastic to VEKT works today.** VEKT reads Plastic with the owner's login about every 90 minutes.
- **VEKT to Plastic has no supported route.** Plastic's own app was mapped screen by screen (`2026-12-09-plastic-rebuild-map.md`) and has exports but no import, no CSV upload, and no public API. Kaya shows whatever is in Plastic; there is no separate way in.
- **Writing into Plastic with a script: the owner's decision, 2026-12-12, is yes.** "We can do the script. The rule's not a hard rule. That's just something kind of arbitrary I talked about." Entering the set in Plastic by hand from a sheet "seems kind of tedious. It doesn't really make sense"; on a real day "people would instantly feel if VEKT is more effective, more efficient". `CLAUDE.md` still says "Plastic is read-only... never write to it"; that line has to be reworded before any session builds this. The owner narrowed this the same day (section 1d-2): Plastic and Kaya must not break, and what exists must not be altered. Claude's cautions: the script acts on Momentum's live account with the owner's login, through calls Plastic doesn't publish, so it should only ever add and publish the day's climbs, show what it will do before it does it, and be tried on one wall first.
- **Each gym is fed by one source, Plastic or VEKT.** The switch exists in the sync code (a VEKT-fed gym is skipped by the Plastic sync). A gym switches once, when its climbers move to VEKT's member app.

| # | Screen or step | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 1.30 | **Trial day, for real:** the crew runs a real setting day in VEKT, and the set reaches climbers on Kaya through Plastic | None | Missing | Owner, 2026-12-12: not side by side with hand entry. |
| 1.31 | **Send the day to Plastic:** VEKT writes the day's climbs into Plastic with the owner's login (new set per zone, each climb's grade, colour, setter, spot and tags, then publish), so Kaya shows them as usual | Plastic's reset form, climb card and Publish Set, done by hand today | Missing. VEKT only reads Plastic today. The names of Plastic's write calls are known from the 2026-12-09 mapping; none has ever been sent | Owner yes, 2026-12-12. **It writes once, when the senior setter publishes the day** (owner, 2026-12-12), after a preview of what it will send. |
| 1.32 | **Switch a gym to VEKT:** its current Plastic climbs become the starting data and the Plastic sync stops for that gym | None | Switch exists in the sync code; no screen; not checked | Happens once per gym, when climbers move to VEKT. |

### 1d-2. Plastic and Kaya must not break (owner, 2026-12-12)

The owner's rule, in their words: "Plastic is what is being used. Kaya is what is being used. So no matter what, those climbs, what exists right now, cannot be altered or changed... Otherwise we'll start breaking things, and people are going to raise questions when their Kaya is not working." "Plastic can't break. Kaya can't break. No matter what happens, our daily workflow is getting published to Kaya." "They should get published to both... wire it so VEKT starts working on its own, and it just follows once we start using VEKT more. But that transition still needs to happen."

This outranks everything else in section 1d and 1e. What it means, as Claude's calls:

**Guard rails on anything VEKT sends to Plastic**

1. **The only thing VEKT sends is a finished setting day, for the walls in that day.** It does what a setter does by hand in Plastic's reset form for those walls and nothing else. It never edits, regrades, re-tags, moves or deletes any other climb in Plastic.
2. **How Plastic's own reset treats the old climbs on a wall is checked before anything is sent.** A reset by hand strips the old set on that wall; VEKT must do exactly the same as the form and no more. The first one-wall test settles this with the owner watching.
3. **Changes to climbs that are already up** (a regrade, a tag, a move, bringing a climb back) **stay in Plastic, by hand, as today**, until the gym has switched. In VEKT those tools work fully in the practice copy. On the real gym, before the switch, VEKT shows them but says "Change this in Plastic for now". Cost: on the real gym VEKT is the day tool only, at first. Sending single edits can be added later, one kind at a time, each tried on one climb first.
4. **One off switch.** A single setting stops every write to Plastic at once. With it off, VEKT is back to copying Plastic and the crew works in Plastic as today.
5. **A written record of every send:** what, when, who, and what Plastic answered. If anything looks odd in Kaya there is something to check against.
6. **Any day can be run the old way.** Nothing in VEKT has to be used for the set to reach Kaya.

**The transition, in steps. Each step is entered only by a person's decision, and each can be stepped back from.**

| Step | Who leads the real gym | What VEKT does | What climbers see |
|---|---|---|---|
| 0. Now | Plastic | Copies Plastic about every 90 minutes. Writes nothing. | Kaya, as today |
| 1. Practice | Plastic | The crew plays in the practice copy. Writes nothing. | Kaya, as today |
| 2. Trial days | Plastic | A day is run in VEKT and sent to Plastic at publish (guard rails above). Hand entry is the fallback. | Kaya, as today |
| 3. Both | Plastic for climbers, VEKT for the crew | Every setting day is run in VEKT and goes to both. VEKT's member app can open to climbers alongside Kaya. | Kaya, and VEKT for those who try it |
| 4. Switch | VEKT | The copy from Plastic stops for that gym. | VEKT. Momentum's decision, not the owner's alone, since it ends a paid tool. |

Gap G1 (the copy from Plastic overwriting a VEKT day) is part of step 2 and has to be solved before it.

### 1e. Calls Claude made (owner delegated these, 2026-12-12)

Owner: "I more want to be the creative designer, and you make the logical, objective decisions to make this a good product... explain the pros and cons so I can help guide." These are Claude's calls with the reason and the cost of each. The owner can overrule any of them.

| # | Question | The call | Why | What it costs |
|---|---|---|---|---|
| C1 | The send to Plastic fails or half-finishes | Publishing in VEKT and sending to Plastic are two separate steps. VEKT publishes first and keeps the day as its own record. The send then goes climb by climb and shows a count ("24 of 30 sent"). Before any retry it reads Plastic back and only sends what is missing, so a retry can never make duplicates. When it ends it reads Plastic once more and says "Plastic matches" or lists what differs. It never deletes anything in Plastic to fix a mismatch; it shows the list and a person decides. | A half-sent set with duplicates is the worst outcome on a pitch day, and VEKT already knows how to read Plastic, so checking is cheap. | Slower than one bulk send (a minute or two). More to build than "fire and hope". |
| C2 | Fallback when the send cannot finish | A "Not sent yet" list: the climbs still missing from Plastic, laid out in the order Plastic's form asks for them, for one person to type in. Rule for the trial: if the send has not finished within 20 minutes of publish, switch to the list. | Climbers arrive around 5:00; the set has to be in Plastic regardless of what VEKT does. | The hand-entry sheet the owner found tedious still exists, but only as the fallback. |
| C3 | Gym wifi drops mid-day | First version: the screen keeps showing what it last had, says "Offline" plainly, blocks edits while offline, and reconnects by itself. No offline edit queue yet. | Queued offline edits from several phones are where shared apps produce silent wrong data (two setters taking the same climb). Phones in a gym almost always have mobile data. Simpler is the owner's tie-breaker. | A setter with no signal at all cannot claim or finish until it returns. Add a queue later only if the crew actually hits this. |
| C4 | Practice copy | One shared practice copy per gym, so the crew can try the live collaboration together. It shows as its own entry in the gym picker ("Silver Street (practice)") and carries a banner on every screen: "Practice. Nothing here reaches climbers." It never sends to Plastic and never notifies. Any setter can refill it from the real gym ("Copy the real gym again"). | Shared is the only way to test seeing each other's sections. The banner is the standard guard against doing real work in a test area or the reverse. | A banner on every practice screen takes a line of space. |
| C5 | What the crew gets first | The web link, added to the phone's home screen. The iPhone test build (TestFlight) follows when notifications matter. Android stays on the web link until the Play build. | The link works today on iPhone and Android with nothing to install. TestFlight needs each setter invited and the first build of each version reviewed by Apple before outside testers can install it. | No notifications on the web link, so "the day has started" is said out loud for the first look. |
| C6 | A setter who is also a climber | One account. Staff see a "Setter" entry on the climber side and "Back to VEKT" on the staff side. On a setting morning a setter lands on Today. | Two accounts per person is the commonest cause of "I can't get in". Already how the code works. | None found. |
| C7 | Trial day | Preconditions: (1) the send has been tried on one wall with the owner watching Plastic; (2) the crew has done one dry-run day in the practice copy. On the day: an ordinary setting day, one stretch, not before a comp or event. Phil and the crew know beforehand. One person is named to watch Plastic. The whiteboard is still filled in as a backup. Give-up points: if VEKT is not usable by 15 minutes after start, use the whiteboard; if the send has not finished 20 minutes after publish, use the "Not sent yet" list. | A trial that fails in front of the crew costs more than a trial that runs a week later. Each give-up point is decided now so nobody has to decide it under pressure. | Two rehearsals before the real day. |
| C8 | What counts as the trial working | Four numbers and one sentence: minutes from start until every setter has a section; minutes from the last climb finished until published; how many fixes were needed in Plastic afterwards; how many times someone had to ask how to do something; each setter's one-line verdict. Compared with the same four on a normal Plastic day the week before. | These are the figures the business case is missing (the timed reset). | Someone has to time a normal day first. |

### 1f. Store rules that shape the plan (checked 2026-12-12)

For the session that does the App Store and Google Play work. Sources are Apple's and Google's own pages unless marked.

| Rule | What it means for VEKT |
|---|---|
| Apple guideline 4.8: an app that signs people in with a third-party login (Google) must also offer a login that collects only name and email and lets the email stay private. Sign in with Apple is the usual way to meet it. | Apple sign-in has to be working before the iPhone app goes to App Review. It is built and switched off today. |
| Apple 5.1.1(v): an app that lets people create an account must let them start deleting it inside the app. Google Play asks for the same plus a web link to request deletion. | "Delete my account" is a required screen on the climber side, and a public web page for it. Not yet checked whether VEKT has either. |
| Apple 1.2 and Google Play's user content policy: an app with posts, comments or video needs a way to filter objectionable content, report it, and block a user; Google also wants terms accepted before posting. | Applies to the feed, comments and beta video on the climber side. Passed to the member-app plan. |
| TestFlight: up to 10,000 outside testers by email or link; the first build of each version goes through Apple's beta review. The 100 limit for internal testers comes from a third-party page, not confirmed on Apple's. | Fine for a crew of ten. Allow a day or two for the first review. |
| Google Play: a personal developer account created after 13 Nov 2023 must run a closed test with at least 12 testers opted in for 14 days in a row before it can publish. Organisation accounts are exempt (per third-party guides). | The Android release has a built-in two-week wait and needs 12 people. The crew plus friends covers it; start that clock early. |

### 1g. Not screens: what else has to exist (Claude's list, 2026-12-12)

The owner asked what else needs thinking about or building. These are not in any row above. Each has Claude's call; none is agreed.

| # | Gap | Why it matters | Claude's call |
|---|---|---|---|
| G1 | **Which side is in charge of Silver Street during the transition.** Today VEKT copies Plastic about every 90 minutes. On the trial day VEKT writes the set to Plastic. If the copy from Plastic runs in the middle, it could overwrite what the crew just did. | The trial day could lose work without anyone touching anything wrong. | A per-gym, per-day switch: on a day started in VEKT, the copy from Plastic pauses for the walls in that day until the send has finished and Plastic matches. Must be designed with row 1.31, not after it. |
| G2 | **Where the "climbers disagree" votes come from.** While climbers are on Kaya, their grade votes are in Kaya, which VEKT must not call. | The regrade list (1.18a) is empty until climbers use VEKT's member app, unless Plastic shows the votes. | Check, read only, whether Plastic's own screens show the community grade. If yes, read it from there. If no, the list waits for the member app and comes off the crew's first link. |
| G3 | **Backups of VEKT's own data.** The owner's worst Plastic story is a whole gym deleted. Undo and the removed list cover what a person does; they do not cover a bug in VEKT. | A VEKT bug that damaged the data would be worse than Plastic's. | Cloudflare D1 keeps a rolling restore point (Time Travel) at no cost; confirm it is on for the live database and write down how to restore, then try a restore once on a copy before the crew's link goes out. |
| G4 | **Knowing when something breaks.** Nothing tells the owner about an error on a setter's phone. | The crew would hit a bug, say nothing, and quietly decide the app is flaky. | Two things, both free: a "Something's wrong" button on every staff screen that sends the owner a note with the screen and time, and the worker's own error log checked after each setting day during the trial weeks. |
| G5 | **Live updates are a check every 4 seconds** (found in the code: `apps/web/src/setter/apiLive.ts`). | "See what people are grabbing" can lag by up to 4 seconds, and two setters can tap the same climb in that gap. | Keep the 4-second check for the first link; it is simple and free. Make the clash safe instead of rare: the first tap to reach the server wins and the other setter is told "Anna took that V6" and the climb goes back. Faster live updates only if the crew notices the lag. |
| G6 | **Hold colours for a colour-blind setter.** The day map relies on coloured dots. | Roughly one man in twelve has some colour-blindness; red and green holds are the usual problem. | Every colour dot also has its name on tap, and the bank and lists write the colour in words. Costs nothing if done from the start. |
| G7 | **Terms and a privacy page.** Both stores need a privacy policy, and Momentum's management will ask who owns the setting data. | Blocks store review and the director's yes. | `apps/web/src/legal` exists; check what it covers. The data-ownership answer belongs in the cost story (separate session). |
| G8 | **A second person who can keep it running.** One person built it. | The first question a director or GM will ask. | Belongs in the cost story (separate session). For the plan here: keep `docs/STATUS.md` and this file current enough that someone else could pick it up. |
| G9 | **Automated tests of the day with several people at once.** The crew's rule is "bug-free". | Hand-checking eight setters at once is not possible for one person. | Before the crew's link: a test that runs a whole day with eight simulated setters (start, claim, clash, finish, publish) on every change. This is the main guard for build step 10. |
| G10 | **Memorial, and later Utah.** Everything above is Silver Street. | The director will ask how a second gym is added. | Already in the code for three gyms. Plan nothing more until the Silver Street trial has run; adding a gym is the practice-copy mechanism pointed at another gym. |

---

## Area 2: the member app (replaces Kaya and Stōkt) and the cost story

Stub. Rows come from the Kaya rebuild map (K1–K25, S1–S11) once area 1 is agreed.

| # | Flow | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 2.1 | Sign up, pick a gym | Kaya onboarding | Built; live sign-in is off | |
| 2.2 | Gym map | Kaya gym map (`kaya-tour-2026-12-10/1-map-390.jpg`, main checkout) | Built, live | |
| 2.3 | Log a climb: list, climb page, send sheet | Kaya, from the owner's recording (#88) | Built, live; signed-in logging not checked live | |
| 2.4 | Gym page | Kaya gym page | Built, live | |
| 2.5 | Feed and session page | Strava feed | Built, live | |
| 2.6 | You: logbook, progress, lists, projects | Kaya logbook, Strava You | Built, live | |
| 2.7 | Spray walls: wall, problem, set a problem, hold editor, lists, leaderboard | Stōkt (`docs/research/kaya/stokt/`) | Built, live; not checked signed in or on a real phone | |
| 2.8 | Ropes for climbers (Katy) | Kaya | Missing | |
| 2.9 | Gym challenges and comps | Kaya challenges | Missing | |
| 2.10 | Beta video | Kaya | Built, switched off (needs R2) | |
| 2.11 | The cost story (a page or a document, not a screen) | `docs/research/momentum-business-case-2026-12-11/` | Draft | Waits on Momentum's real spend and a timed reset. |

## Area 3: the territory game

Stub. No single reference app; INTVL for capture on a map, Duolingo for streaks, goals and leagues.

| # | Flow | Reference | VEKT state | Owner's notes |
|---|---|---|---|---|
| 3.1 | The map with territory on | INTVL | Built; off in production | |
| 3.2 | What a send did to the wall (race line, capture moment) | Strava segment, Duolingo lesson complete | In PR #91, not merged | |
| 3.3 | Today's goals, weekly goal and streak | Duolingo quests and streak | Part built; rest in PR #91 | |
| 3.4 | Grade path on You | Duolingo path | In PR #91 | |
| 3.5 | Divisions | Duolingo leagues | Built; off in production | |

---

## Open questions

1. ~~What is on the whiteboard?~~ Answered 2026-12-12: a list of grades from the curve; each setter writes their initial and colour next to one. See row 1.1.
2. ~~Does the whiteboard plan colour?~~ Answered 2026-12-12: no. The grades are planned; each setter writes their own colour beside the grade they take.
3. ~~List or drawn on the wall?~~ Answered 2026-12-12: drawn, visual, interactive, on the gym map from above (the owner approved the mockup's flow).
4. What does "actual icons" mean: icons for what (walls, setters, hold colours, actions)? To ask.
5. ~~Do zone names go?~~ Answered 2026-12-12: names stay for now, but the picture has to carry where things are.
6. On a phone, 16 grade chips don't fit along one wall when two walls are in view. The mockup shows hold colours on the map and grades for the section you tap. Is that enough, or must every grade be readable on the map at once?

7. ~~How does the app know how many setters are in?~~ Answered 2026-12-12: automatically, from who has logged in to the setter side that day; Phil sees it update.
8. ~~Late arrivals: re-cut?~~ Answered 2026-12-12: no re-cut. The crew changes every day and nearly everyone is in early. A late setter usually doesn't mean more climbs; they share climbs from someone's four. The app needs one simple way to add someone to the day, and optionally to append a section of wall for them. Row 1.5a.
9. Later: other Momentum gyms, the Utah ones included, each with their own crew list (owner, 2026-12-12: "long term").

10. ~~What happens after the boulders are up?~~ Answered 2026-12-12: anyone can mark a boulder finished; one senior setter does a pass at the end that settles swaps and grade changes and checks everything off; then it is published. See rows 1.6 and 1.7.
11. ~~Who gets into the staff side?~~ Answered 2026-12-12: whoever the owner or the head setter gives access to, by email invite or by approving a request, as in Plastic. No extra roles asked for; admin and setter stay.
12. ~~Where does a setter land?~~ Answered 2026-12-12: where they left off, but straight on the day at a setting time.
13. ~~Is the schedule the same every week?~~ Answered 2026-12-12: yes. The gym-per-day table itself is a setting the head setter fills in (row 1.25a).
14. ~~What is Plastic opened for outside a setting day?~~ Answered 2026-12-12; see the section before 1c.

15. ~~Staff-side structure and the five unnamed screens.~~ Owner, 2026-12-12: "most setters are probably not going to log into the other parts of the app. It should just auto default them in, and then they have the option to leave and navigate around. We should just do what makes more sense." **Claude's call under that:** a setter sees Today and Gym; the head setter also sees Plan, Numbers and Set-up; calendar, tasks, contacts, auto reports and export stay built but are left off the crew's link until someone asks for one.
16. ~~How does the crew sign in?~~ Answered 2026-12-12: every way: Google, Apple, emailed codes, and email with a password. See row 1.19.
17. Is anything the crew needs missing from area 1? Owner added 2026-12-12: invite only, the practice copy, and self-service restore. Asked again whether to move on.

18. ~~Side by side, and when to write to Plastic?~~ Answered 2026-12-12: a script writes the day into Plastic, once, at publish.
19. Areas 2 and 3 (member app, territory game): being planned in a separate session started 2026-12-12, in `docs/plan/screen-inventory-member.md`.

20. ~~Build order.~~ Agreed 2026-12-12.
21. The owner wants to plan as much as possible before building, down to loading skeletons, and to see mockups of how each setter screen lays out its information (2026-12-12). Mockups shown so far: claim flow (two versions); Today before zones are picked, Today loading, the climb sheet, the end-of-day pass. Owner on the Today states and end-of-day pass sketch, 2026-12-12: "this is a good flow. This looks like it makes sense." Restore list and add someone to the day shown 2026-12-12; owner: **any setter can bring removed climbs back**, not only the head setter. Gym map with wall ages, zone page and regrade list shown 2026-12-12; owner: **any setter can change a grade**. Plan, Numbers and Set-up shown 2026-12-12 (reaction awaited). Every setter screen now has a rough sketch. Still to draw: Gym and regrade list, the head setter's Plan, Numbers and Set-up.

22. ~~When a setter starts the day, how do the others find out?~~ Answered 2026-12-12: a notification. It needs the App Store app (the web link has none), so on the web link the day simply shows when a setter opens it. New row to add under 1a: "Day started" notification to every setter with access at that gym; tapping it opens Today.
23. **Claude's guesses still waiting on the owner** (each is in a sketch, none agreed): (a) the day can be started for a later date as well as today; (b) publish is allowed with climbs unfinished, which stay with their setters; (c) a climb is listed as disagreed when more than half of voters picked another grade, with no minimum number of votes; (d) removed climbs are kept 30 days; (e) grades show on the map on tap, hold colours always (open question 6); (f) "actual icons" (open question 4) still not pinned down. (a) answered 2026-12-12: "Usually just that morning. Sometimes Phil will plan... You're going to be given an option. You could even plan the week if you wanted to, like on a Sunday." So it is one screen: Today has Start the day; the same screen takes another date, and days set up ahead show as waiting. Morning-of is the default path and must need no extra taps. (b) answered 2026-12-12: **no; finish first.** Publish waits until every climb in the day is finished, and the screen names the climbs holding it up. Any setter can mark one finished or take it out of the day (back to the bank), so the day is never stuck. The end-of-day sketch showed the opposite and is wrong on this. (c) and (d) stay as Claude's calls unless the owner objects. (e) owner, 2026-12-12: "Whatever's more simple keeps the app minimal and intuitive to use... offer the features that Plastic does, but in a more concise manner." Claude's call from that: **hold colours always show on the map; grades show when you tap a section**; the bank shows which grades are taken and left. (f) Claude's call: icons are the app's existing Remix line set, used only where a word alone would be unclear; settled in the design pass.
25. **When two choices are otherwise equal, pick the simpler one** (owner, 2026-12-12). Standing tie-breaker for every row in this file: fewer screens, fewer buttons, fewer labels.
24. App Store and Google Play work (which notifications depend on) is for another session (owner, 2026-12-12); this session plans screens only.

25a. C5 confirmed by the owner, 2026-12-12: the crew gets the web link first, without notifications.
25b. Map-first wall page (tap dots, then Tag, Grade, Move, Remove) shown 2026-12-12; owner: "this looks fine... I think this is better when you're editing." It replaces the tag-several list, the move-a-climb screen and the zone page list. Owner: "this is still a simple mock-up. I would want this to look good, look cool" (for the design pass) and "we can make the map use our 3D layout and allow them to interact with the map". Claude's call: the gym overview uses the existing 3D walls; the editing views (the day, a wall's dots) stay straight from above, because lining dots up is more exact from above. The design pass can revisit it.
25c. **Tags must line up with the climber DNA on the profile** (owner, 2026-12-12). Checked in the code the same day: they already do. The setter side's 18 built-in tags are the DNA's 18 skills with the same ids (`packages/shared/src/setterTags.ts` `BUILTIN_TAGS`, `packages/shared/src/dna.ts` `DNA_SKILLS`): terrain (slab, vertical, dihedral, arête, overhang, roof), holds (jug, sidepull, crimp, pinch, sloper, pocket), movement (mantle, drop knee, heel hook, toe hook, compression, dyno). A gym's own tags (League Boulder and so on) don't feed the DNA. Rule for the tag screen: the 18 come first, grouped by the three DNA strands; gym tags after. The sketches' tag names (Crimpy, Slopers, Top-out) were placeholders and are wrong.
25d. Switching gym (Claude's call, 2026-12-12): the gym's name at the top of every staff screen is the switch. Tapping it shows the setter's gyms as cards, each with its small map, and the practice copy as its own card. No dropdown. Asked the owner how a ropes setting day at Katy differs from a boulder day.
26. Sketches shown 2026-12-12 for tagging many climbs at once, moving a climb between zones, printing tags and spray wall set-up; owner: "that works", print tags and wall tags are fine as simple lists. Still unplanned on the setter side: sketches for spray wall set-up, print tags, ropes and working at two gyms, moving a climb between zones, tagging many at once; bringing setter history over from Plastic; the cost story for the director and GMs.

27. The cost story for the director and GMs is being planned in its own session, started 2026-12-12, in `docs/plan/cost-story.md`.

## Build list

### Area 1, the crew's link (owner, 2026-12-12: "this looks good")

1. **Get in:** staff sign-in on the live site with Google first, then a password; invite only, by email (1.19, 1.21).
2. **Practice copy of Silver Street** (1.20), so nothing the crew does touches live data.
2a. **Undo and bring climbs back** (1.27): built before the crew can delete anything, not at the end.
3. **The day on the map:** land on Today, who is in fills itself in, the senior setter picks zones, sections cut per setter, claim, bank, colours, live view (1.1 to 1.5, 1.29).
4. **Add someone to the day** (1.5a).
5. **Finish, end-of-day pass, publish, and "it reached climbers"** (1.6, 1.7, 1.18b).
6. **Gym:** map, wall, climb; change a grade, add tags; the list of climbs where climbers disagree (1.10 to 1.13, 1.18a).
7. **Head setter:** Plan, Numbers, Set-up, the weekly schedule, spray wall set-up moved to the staff side (1.2, 1.15, 1.16, 1.21 to 1.25a, 1.28).
7a. **Send the day to Plastic at publish** (1.31): reword the read-only line in `CLAUDE.md` first; try it on one wall with the owner watching Plastic.
8. **A signed-in bug sweep** at phone width and on a laptop (1.27). Nothing goes to the crew before this passes.
9. **The trial day** (1.30): a real setting day at Silver Street run in VEKT, timed against a normal Plastic day.

Areas 2 and 3: not ordered yet.
