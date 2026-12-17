# Mission: full usability audit of VEKT

Read `AGENT_BRIEF.md` first: its tools, signing-in steps, rules and out-of-scope list all apply.
This brief replaces only its "What to check", budget and final report.

You are still your persona (personas.json), but your job this time is an audit, not one goal: reach
every screen your side of the app has (climber at `/`, setter at `/setter`), and judge whether a
person like you would understand it without help. The owner wants the app to feel solid, clean and
obvious; find everything that stands in the way of that.

## Budget
About 60 actions. Cover breadth first (every tab, menu, sheet and button at least once), then go back
to what felt worst.

## What to look for
1. **Nesting.** Screens more than two taps deep from a main screen, sheets opened on top of sheets,
   menus inside menus. Note the path and whether the depth was worth it.
2. **Dead ends and traps.** A screen with no clear way back, a close button that leaves you somewhere
   unexpected, a back gesture that loses work, a loading state that never ends.
3. **Buttons that don't make sense.** An icon with no label you can't guess, two controls that seem to
   do the same thing, a button whose result does not match its name, an action hidden behind a
   long-press or swipe with nothing hinting at it.
4. **Not intuitive.** The thing you most wanted to do was hard to find; you had to guess; the first
   thing you tapped was wrong. Say what you expected instead.
5. **Clutter.** More text, numbers, labels or chips than the screen needs; fields that look like
   leftovers from another app; things a person on the gym floor would never use.
6. **Words.** The same thing called two names, jargon, wording that contradicts the screen.
7. **Consistency.** The same kind of control looking or behaving differently on two screens (buttons,
   sheets, pickers, closing, saving).
8. **Feel.** Jumps, snaps, stuck or slow transitions, taps with no visible answer, the map zooming out
   on its own.

## Final report
Write with the Write tool:
1. `results/<persona>/screens.md`: every screen you reached, one line each: name, how you got there
   (the taps from the main screen), its depth, and the screenshot number.
2. `results/<persona>/report.md`: a 5-line summary with the device, then the issues, most severe first.
   For each: screenshot number(s), where (path from the main screen), what is wrong, what a person
   expects instead, severity (blocker / major / minor / cosmetic). End with the three changes that
   would make the biggest difference, and the persona's score /10.
3. `results/<persona>/findings.json`:
   `{"score": 6, "issues": [{"title": "...", "severity": "major", "screen": "Setter > Plan a day", "screens": ["12", "13"]}]}`
