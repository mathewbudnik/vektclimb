# Setter side: the whiteboard shell

Design, 2026-12-18. Owner's decisions from 2026-12-17/18 unless marked **[Claude]**, which are proposals the owner can overrule.

Research behind it (session scratchpad, not in the repo): other setter apps (A), every current setter screen and dead control (B), the owner's past rulings (C), interaction patterns from non-climbing apps (E). The main points are folded in below.

## 1. Why

The setter side has 63 screens, sheets and menus. It reads like old Plastic and mixes purple and pink. There are 22 places to get stuck, controls that look like buttons but aren't, and 4 features nothing links to. The climber side "feels great"; the setter side should feel the same.

What the research says:
- Setters rate DIY spreadsheets and whiteboards above every setter app (CBJ Grip List 2026: spreadsheets 3.58/5, the apps 3.3–3.6).
- Phil, the head setter, says Plastic can do most things, but its features are buried.
- No setter app lets you work on several zones at once or drag climbs onto a wall.

The owner's direction: **"a simple DIY whiteboard on an interactive, shiny map."** Give setters a list of grades and a list of colours and let them fill in the board. Keep the core jobs a gym needs to keep running. Make setting, placing and publishing extremely simple. "Everything overcomplicates it."

## 2. Goals, non-goals, anti-goals

**Goals**
- One setter app, the same on phone and computer. The computer gets more room, not more screens.
- Every zone in the day is visible and workable in one view. No tabbing between zones (Plastic's biggest pain).
- Placing climbs takes no fine adjustment. Drop a climb on a wall and it locks in place; the wall re-spaces itself.
- Batch actions everywhere: select all, strip a set, change many at once. Doing things one at a time is only for picking a grade or a colour.
- Every map and wall view pans, zooms and rotates smoothly, with the motion pass applied. Nothing choppy, jumping or cut off.
- Every visible control does something. No decoration that looks tappable.
- One look, matching the climber side: pink is the only accent, with the glass controls and grade pills already approved.

**Non-goals (this design)**
- Territory and climber stats (top-rated, most-sent). Liked, but they belong to the climber side.
- New Plastic or Kaya writes beyond what the Plastic send already does.
- Spray walls (Stōkt).

**Anti-goals: it has failed even if it works, if**
- a setter has to learn where things are hidden;
- a screen looks like Plastic's card list;
- a control appears that does nothing, or a page has no way back;
- planning controls clutter the default view for a setter who is just setting.

## 3. Constraints

- **Hard rules (CLAUDE.md):**
  - Plastic and Kaya must not break. In Plastic, VEKT only adds the boulders the crew set; it never edits or deletes other climbs.
  - No deploy, merge or remote migration without the owner's yes.
- **Shell:** the web app runs on the phone inside the Capacitor iOS shell. Touch rules:
  - hit targets of at least 44 pt;
  - long-press must not select text or open the iOS menu;
  - a one-finger pan still moves the map, so moving a dot needs a short hold;
  - haptic ticks through `apps/web/src/design/haptics.ts`.
- **Several setters at once:** usually 8 setters a day, sometimes 6–9, all live at the same time. What one setter does shows on everyone's map. The existing GymRoom live channel carries it.
- **Counts are never fixed:**
  - setters per day, boulders per day and boulders per zone all vary (one zone takes 10, 16 or 20);
  - stripping 32 and setting 24 spreads them wider.
- **Colours** come only from the gym's own list (Silver Street has 8 single colours, no two-tone, no white).
- **Grades:** V0–V8 as one row of big buttons, with V9–V13 as a small row under it. One tap each; no steppers or wheels.
- **Turnover:**
  - wall age is shown as a plain fact, never "due" or "overdue";
  - the oldest wall goes next;
  - the goal is 6 weeks at Silver Street and Memorial, with top-out and island walls exempt.
- **Undo:** every action has a way back. Restoring a removed climb, a wall or the gym stays possible.
- **Access:** invite only. Only inviting and removing people is admin-only. Everything else is open to any setter.

## 4. Approaches considered

- **A. New shell around the existing map board (picked by the owner, 2026-12-18).**
  - Build the new setter side as about 7 screens, reusing what already works:
    - the map board (`apps/web/src/setter/board/MapBoard.tsx`, `mapSpots.ts`);
    - `WallView3D`;
    - the day read/write API and the live channel.
  - The old 63 screens stay behind a hidden link until the new shell covers every core job, then they are deleted.
  - The crew never uses a half-pruned app, and the look is consistent from day one.
- **B. Prune in place.** Cut and merge screens in today's app a few at a time. Smaller steps, but the Plastic layout and mixed styles linger for weeks. Not picked.
- **C. Two apps: a Plastic copy for the head setter's computer and a simple phone app.** Briefly the direction on 12-17. Replaced the same day: the owner and others plan on their phones when Phil is away, so planning must work on both. Not picked.

## 5. Who does what (owner, 2026-12-17)

- **Nobody assigns.** The head or senior setter usually decides which zones are in the day, but anyone can. Each setter picks where they set, which grades and which colours.
- **Crew setters need only four things:**
  - the day's bank of boulders to choose from;
  - an easy way to coordinate and grab colours;
  - which zone they're in;
  - who is next to them and what colours are next to them.
- **Planning is a mode, not a person.** Anyone can open "Plan the day", on a phone or a computer.
- **Publishing:** anyone can, but in practice the head or senior setter does. Setters check off their own boulders.
- **Printing grade cards:** anyone.

## 6. The screens

About 7, against 63 today.

### 6.1 Board: the whiteboard (the default for everyone)

**Landing.** Opening the setter app during a setting day goes straight to the Board, and so does a setter's first screen. Otherwise the app reopens where you left off.

**On the map:**
- The day's zones are lit; the rest of the gym is dimmed. All of the day's zones are workable together. Nothing is opened one zone at a time.
- Boulders show as the approved grade pills in their hold colour.
- Each setter's boulders carry that setter's initials or their own setter colour, kept apart from hold colours. That shows who is next to whom and which colours are nearby. **[Claude]** One small initials chip per stretch, not one per boulder, to avoid overlapping marks.

**The bank** is a tray at the bottom with two rows:
- grades, each showing how many of that grade are left in the day's bank;
- the gym's colours.

**Placing:**
- Drag a grade from the bank onto a wall, or tap a spot and then tap a grade.
- The climb locks at a fixed distance from the wall on its climbing side.
- **Density:** the wall is a line with a count. Boulders are spaced evenly along it, never closer than a minimum gap.
- Dropping into a gap inserts the climb there, and the others slide along (owner: all of them reflow).
- Dropping onto a boulder swaps the two.
- What happens depends on where the finger lifts, never on how long it hovers.
- Moving a climb to another zone works the same way: drag it there.

**Taking:**
- A boulder you take from the bank is yours. It greys out in the bank on every phone at once, so two setters can't grab the same V7.
- **[Claude]** This replaces fixed sections of about four. Who is where then comes from where people's boulders sit on the wall, which is what the owner described ("what zone they are and who's next to them"). **Needs the owner's yes.**

**Editing one boulder:**
- Tap it for a small panel: grade row, colour row, Done (check off), Undo.
- Hold and drag onto another boulder to swap. This already exists and is liked.

**Selecting many:**
- Phone: a Select button, then tap boulders, or "All in this zone".
- Computer: drag a box, shift-click, or Cmd-A for the lit zones.
- The selection bar offers Change grade, Change colour, Tag, Done, Strip, Print cards, Move.
- **[Claude]** Strip asks once, naming the count and zones ("Strip 32 boulders on Hummingbird 8–10?"), and can be undone.

**Undo:**
- An Undo button stays on the board after every change.
- Two-finger tap also undoes on the phone (Procreate pattern).
- No toast messages (owner ruling).

**Complete:**
- One button that completes a zone (when one is selected) or the whole day.
- If anything isn't checked off, it stops and lists what's left by zone, e.g. "Hummingbird 9: V4 blue, V6 green not done". Each line jumps to that boulder.
- Completing publishes those climbs to climbers.
- Fallback: checked-off boulders auto-publish on their own after a delay. **[Claude]** 2 hours, matching what Kaya does now.
- On a gym Plastic still runs, Complete leads into the existing Plastic send for the finished boulders, unchanged. The owner still presses Publish Set in Plastic by hand.

**Views:**
- Pan, zoom and rotate everywhere.
- Tapping a wall's name opens the 3D wall (`WallView3D`), with pan, pinch, twist and "Whole wall" (from #180).
- **[Claude]** The same placing and swapping works on the 3D wall view.

### 6.2 List: the spreadsheet view of the Board

- A toggle on the Board, not a separate place.
- It shows the lit zones as a scrolling list grouped by zone, then grade. This is the owner's ask from 12-17 for VEKT's own climb list, and it replaces Plastic-style cards.
- Each row shows grade pill, colour, wall, setter initials and done or not.
- Selection and batch actions are the same as on the map.
- On a computer it can sit beside the map.

### 6.3 Plan the day (its own button, on phone and computer)

A short guided flow. When you Start, the Board changes for everyone and planning ends.

1. **Zones.**
   - Tap zones on the map to add them to the day.
   - Wall ages are shown as plain facts, oldest first.
   - Several zones can be picked together, across walls.
2. **How many.**
   - Each picked zone shows its current count and a new count, which you change by tapping the count.
   - **[Claude]** "Strip all" is on by default for a picked zone. You can untick to keep some boulders, for a fill-in.
   - Fewer new boulders than stripped simply spreads them wider.
3. **Grades.**
   - The day's bank is filled from the gym's grade curve automatically (no typing colour × grade counts).
   - Shown as one bar chart that fills as boulders get placed on the Board (Hearthstone mana-curve pattern).
   - Tap a bar to nudge a grade up or down.
4. **Start.**
   - One confirm naming what gets stripped ("Strip 32 on Hummingbird 8–10 and start the day?").
   - Then the Board updates for everyone.

A day can be planned ahead for a later date. Today's "Start the day" strips 8 walls in one tap with no confirm; this replaces it.

### 6.4 Print cards

- Pick zones on the map, or print from a selection.
- Pick a size, on US letter: **8 large, 16 standard, 32 small** per page. Plastic can't scale cards.
- Preview, then print or save as PDF.
- Card content (12-07 ruling): grade, a clearly visible colour with its name, QR and the wall line. No setter name.

### 6.5 Stats

One page:
- the gym's grade curve against the target;
- wall ages;
- setter counts.

The Reports page and the Setters tab are folded into it.

### 6.6 Settings

One quiet page, with a back arrow on every sub-page. Sub-pages:
- colours
- grades
- setters (invite and remove)
- walls (including wall line and rotation)
- tags (named; the list matches the climber DNA skills)
- what climbers see
- export
- Plastic send, while Plastic stays

### 6.7 Sign in and gym picker

Kept as they are.

## 7. What goes

These go from the setter side:
- the Plastic-style wall page with its climb cards (the owner's screenshot);
- the Map-tab card list;
- the hidden list board and its sheets (pool, Assign a stretch, Publish day);
- Reset and Fill-in grids, now inside Plan the day;
- Calendar, since planning ahead is in Plan the day;
- Contacts and automated email reports (they don't run);
- the read-only Wall/Setters/Tags panels;
- menus that only repeat a button (card ⋮, status sheet, climb page ⋮, past-day chip menu);
- duplicate date pickers;
- the second URL for the same board.

Tasks: **[Claude]** dropped. The owner never asked for them on the setter side.

The jobs the owner says must stay all have a home above:
- analytics and bell curves
- wall ages
- tags
- regrade
- fixing a climb that didn't reach Kaya
- planning ahead
- printing tags
- invite only
- publishing per zone
- undo and restore

## 8. Look and motion

- **Colour:** pink (`--setter-accent`) is the one accent. Hold colours appear only on the climbs themselves. DESIGN.md and `docs/plan/core-plan.md` still say indigo; update them when this lands.
- **Controls:** liquid-glass buttons along the bottom, using the approved press-hold-slide and nav lens. The top bar is minimal and matches the bottom navigation.
- **Pills:** one chip style, the grade pill. No overlapping marks anywhere.
- **Motion:** springs from the motion pass on every change. Placing, reflowing, swapping and selecting all animate, with nothing cut off.

## 9. How it gets built

- **Mock-ups first.** Clickable mock-ups with 2–4 switchable options for the Board (bank tray, placing, selection bar, Complete) and Plan the day, at phone width and computer width, before any app code. The owner picks; nothing visual merges without a pick.
- **New shell path:** the new shell lives at the setter route. The current screens move behind a hidden link until the new shell covers every job in section 7, then they are deleted.
- **Small steps.** Each piece is its own branch and pull request, in this order:
  1. Board read-only, with all zones in one view;
  2. placing and density;
  3. selection and batch actions;
  4. Complete;
  5. Plan the day;
  6. Print cards;
  7. List view;
  8. Stats and Settings;
  9. remove the old screens.
- **Checked like a user:** each step is checked at 390 px and on desktop, with screenshots.

## 10. Left to the builder

- How the bank and claims are stored. Extend the day API and claims; the old section claims can be retired.
- How density is calculated per wall line: minimum gap, end padding, and curved walls.
- Live-update details and conflict handling when two setters drop on the same gap.
- The undo stack's depth and how far back restore reaches.
- Printing tech (print stylesheet or generated PDF).
- Desktop keyboard shortcuts beyond Cmd-A, Delete (strip with confirm) and Cmd-Z.

## 11. Calls made after the builder check (all [Claude] unless the owner overrules)

1. **Bank scope and cap.**
   - Each zone gets its own grade share, filled from that wall's curve (`autoPlan` already splits per wall). This stops one zone ending up all V6.
   - The tray shows the share for the zone you're working in, plus the day's total.
   - The cap is soft: a grade with 0 left can still be placed and shows as "over plan". Nothing locks (owner 2026-12-12: "extremely adjustable").
2. **Which gyms.**
   - The new shell runs where VEKT runs the gym: Silver Street today, where Plastic is still fed through the Plastic send.
   - Memorial and Katy keep their current setter screens until VEKT runs them.
   - No new worker mode for Plastic-run gyms.
3. **The Board between setting days.**
   - Outside a setting day, the Board shows the whole gym's live climbs.
   - Any wall can be tapped to select its climbs, with the same selection bar: regrade, recolour, tag, strip one or many, print.
   - Finding a climb uses the List view.
   - "Reopen where you left off" always lands on the Board.
   - During a day, dimmed walls stay tappable for live-climb edits.
4. **Switching over.**
   - The new shell stays hidden (reachable by a link for testers) until it can run a whole real day (build step 5).
   - Old and new are never used on the same live day.
   - Section claims keep working in the old screens until the switch, and are retired after it.
5. **Density.**
   - Spacing follows what's placed so far, keeping order along the wall. Dropping an 11th between the 3rd and 4th makes the others slide (owner).
   - Checked-off boulders and kept live climbs slide too: map pins show order along the wall, not centimetres.
   - Before anything is placed, the planned count shows as faint open spots.
6. **Complete, auto-publish and the Plastic send.**
   - Complete publishes in VEKT. Anyone can press it.
   - The Plastic send stays owner-only. After a Complete, the owner sees "N climbs ready to send to Plastic" on the Board.
   - Auto-publish fires 2 hours after a zone's last check-off, and only when every boulder in that zone is checked off. It never publishes a half-done zone, so it can never delete someone's unfinished work.
   - "Fixing a climb that didn't reach Kaya" is today's fix list. It shows as a line on the Board when there's anything in it. It never edits an existing Plastic climb.
7. **A day after Start.**
   - Zones can be added to a running day through Plan the day, which opens on today.
   - Days planned for later dates are listed at the top of Plan the day.
   - A day never starts on its own: someone presses Start, which asks once.
8. **Jobs with no place yet.**
   - Push and notice settings go into Settings.
   - Climber feedback and engagement go into Stats.
   - Changing the live set, drawing new walls and wall lines go into Settings → Walls.
   - Climb name and notes go on the boulder panel under "More". Other fields the climber side reads (e.g. intensity, complexity) stay there too.
   - Fields nothing reads are dropped: risk, points, gem, benchmark.
   - Climb and set photos are dropped from the setter shell while media is off (R2 parked).
   - Neighbour and duplicate warnings are dropped (owner 2026-12-15: "people know").
   - Tasks are dropped.

## 12. Decided after the design (owner, 2026-12-18)

1. **Bank, not sections.** Today's whiteboard lists the day's boulders as a column, V1–V10, with duplicates. Setters write their initials next to the ones they take. The bank works the same way: one entry per boulder, and the taker's initials appear next to it for everyone. Section claims retire after the switch-over.
2. **Stretches, not only zones.** Crews often set part of a zone: a stretch from one point on a wall to another, sometimes crossing a zone line. In Plan the day, whole zones stay the default. You can also trace a stretch on the wall: it snaps to the wall line and has end handles. Step 2 asks how many setters are in today (default 8). It then suggests boulder counts and spacing from that number and the length selected, at about 4 boulders per setter (12-06 crew rhythm). You can edit the suggestion with a tap. A day's area is a set of wall stretches, and a whole zone is just a stretch covering that zone. This affects how a day is stored; the details are left to the builder.

## 13. Open, needs the owner

1. **Rope walls (Katy):** move to the new shell later. They keep their current screens, and the old rope screens are not deleted in step 9. Owner to confirm.
