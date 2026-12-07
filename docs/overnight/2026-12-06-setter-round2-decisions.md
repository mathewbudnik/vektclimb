# Setter round 2: decisions made overnight (2026-12-06)

The owner went to bed and said to build on sensible assumptions. **Check** marks the calls worth a look.

## Scope and process

- **Check.** Nothing was pushed and no PR was opened. CLAUDE.md asks for the owner's yes before a push. Each stage is a local branch stacked on the one before, starting from `claude/setter-round1` (PR #31, still open): `claude/setter-r2-1-due`, then `-2-plan`, and so on.
- The design's calls made without the owner are listed at the end of `docs/superpowers/specs/2026-12-06-setter-round2-design.md` under "For the owner to correct".
- Plastic was not opened in Chrome. Nothing built so far needed anything from it that the audit doc didn't already have.

## Design calls

- **Check.** "Zone" in the app means a Plastic wall face. A setter's run of four boulders is called a **stretch**.
- **Check.** Wall order inside a structure follows Plastic's zone numbers (Comp Wall 13 → 18). The neighbour-colour check across two walls depends on it.
- **Check.** Default colour families by name: red, orange, yellow, pink are warm; green, blue, purple, teal are cool; everything else is neutral. One default hard-to-tell-apart pair: red/green.
- **Check.** No turnover-quota number is shown, because how Momentum measures it isn't known. The list shows how many walls are over their rotation.
- A wall can be marked "no rotation" (0 weeks): it never counts as over.
- The plan screen runs the checks in the browser from one read of the day; the design's separate "check" route was dropped as unnecessary.

## Per stage

### Stage 1, What's due
- The gym screen is now the what's-due list. Each wall can have its own rotation; an admin edits it from the row.

### Stage 2, checks and Plan the day
- **Check.** A duplicate is only reported when at least one of the climbs is planned. Duplicates already up on the wall (Silver Street has about 80 by this rule) aren't listed until a plan touches that structure.
- **Check.** A neighbouring pair gets one warning, the most specific: same colour, then hard-to-tell-apart, then same family.
- Unticking a planned wall, or clearing it to zero, removes its plan on Save; the screen says so before you save.
- A wall with a plan on another date pre-fills from that plan, and saving moves it to this day.

### Stage 3, the board
- **Check.** Dots on chips mean "where this sits is a problem" (neighbours and hands). Duplicates and style clusters sit in a folded "Across the set" group, because they come from the plan, not from where you put the climb.
- **Check.** Stripping a planned slot frees its place on the board but keeps the record of who had it.
- **Check.** Publishing a wall with unfinished climbs offers "Publish all" or "Publish the finished"; the second deletes the unfinished ones from the set.
- The board asks the server again every 4 seconds. No live socket yet.
- The reviewer found two race bugs in claims (a slot landing in a stretch that had just changed hands; a stretch release wiping the next holder's slots). Both fixed and tested.
- Wall names in the setter app are the climbers' names everywhere ("Geo 21").

### Stage 4, finishing a climb and tagging
- Done marks a climb Complete and saves its spot and style in one go; closing with unsaved taps asks first.
- Tagging many climbs skips ones someone else holds or changed meanwhile, and says how many.

### Stage 5, targets
- **Check.** Targets are weights per grade, not counts; the plan scales them to its size. A gap shows from 2 climbs short or over.

### Stage 6, calendar and tasks
- **Check.** Anyone on the crew can add, assign and tick off any task. Only the creator or an admin deletes one.
- A day off on a day you hold slots is allowed and shows as a conflict line.

### Stage 7, reports
- **Check.** "Sends" counts climbers the same way the game does (held and non-counting sends left out). "Stiffness" is the climbers' grade minus the grade the climb went up with.
- The Setters report counts climbs once they are up, not while planned.
- **Check.** Setter names only exist for climbs set in VEKT. Silver Street's current climbs came from Plastic, so the Setters tab is empty until a set is published from VEKT.
