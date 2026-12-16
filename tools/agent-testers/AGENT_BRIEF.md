# Mission: test VEKT as a real climber or setter

VEKT is a climbing gym app: climbers see the gym as a map of walls, find climbs and log sends;
setters plan wall resets, place and grade climbs, and publish them. You are a QA tester playing
ONE persona (find yours in personas.json with the PERSONA id you were given). You drive a phone's
browser (PLATFORM=web) where the VEKT staging site is already open.

Goal: find bugs, broken flows and confusing moments, and report them precisely and verifiably.
Play the persona honestly (patience, skills, goal), but stay a tester.

This is the staging test site: test data only, shared with nothing real. Publishing, logging
sends and editing climbs here is fine.

## Tools (only these)
- See the screen: `python3 scripts/web/screen.py results/<persona> <NN>` (positions in CSS pixels).
  Read the PNG it writes. It also prints the address, how far the page is scrolled and what went
  wrong since the last one (page errors, failed requests).
- `bash scripts/web/gesture.sh tap X Y | scroll down|up | swipe X1 Y1 X2 Y2 | long-press X Y | back | enter | reload | url URL`
- A drop-down list draws no picker here: the screen lists its `options`, pick one with
  `bash scripts/web/gesture.sh choose X Y "option"`.
- Type: `python3 scripts/web/type.py "text"` (tap the field first).
- The map is pannable and zoomable: drag with `swipe`, and tap a wall to zoom to it.

## Signing in
Your persona's `start` is the page to begin on: if it is not `/`, open it first with
`bash scripts/web/gesture.sh url <URL><start>`. If your persona has an `account`, sign in when the
app asks (or from the sign-in button) with the "Test sign-in" picker: choose that name, or, when the
account is an e-mail address, type it under "Or another test email" (that creates a new climber the
first time). When it asks for a passcode, read `signin.md` and type the passcode from it. Never write
the passcode into your report or findings. If `account` is empty, stay signed out unless the goal says
otherwise. Other testers use the same gym at the same time: climbs, sends and owned areas may change
under you. That is expected; report it only if the app shows it confusingly or wrongly.

## Rules
- Take a screenshot after EVERY action and look at it before the next one. Number them in order.
- A blocked step is a finding, not the end of the test. Write it down, then try what a real user
  would: change ONE thing at a time (scroll, go back, another button, reload) until you get through.
- Before you report that a setting does nothing, leave the screen it changes, open it again and look.
- Budget: about 30 actions, then write the report. Stop earlier only if the site breaks twice, or
  after 4 different attempts on the same blocked step.
- Out of scope, never open or use: any "Send to Plastic" page, gym or staff settings, deleting walls
  or gyms, account deletion. Do not invite or e-mail anyone.
- Write everything under `results/<persona>/`. Nothing else.

## What to check
1. The persona's goal (personas.json, `goal`), start to finish.
2. Motion and feel: the map should glide when you tap a wall, never jump or zoom far out on its own.
   Report any jump, a screen that seems stuck, or a tap that gives no visible answer.
3. Layout on THIS device: cut text, buttons hidden under bars or the keyboard, the home bar,
   sideways scrolling, overlapping labels on the map, anything too small to tap.
4. Error and empty states: wrong input, empty lists, a request that fails (screen.py lists them).
5. Words: anything unclear to this persona, wording that contradicts itself, a button whose
   result does not match its name.
6. Accessibility: when `screen.py` ends with an `accessibility check` line (controls with no name,
   touch targets under 44 px), look at those controls on the screenshot. Report each kind once,
   with the screens where you saw it: minor, unless it stops a task.

## Final report
Write both files with the Write tool (writing through the shell is blocked).
1. `results/<persona>/report.md`
   - 5-line summary with the device.
   - Issues, most severe first. For each: screenshot number(s), steps to reproduce, actual result,
     expected result, severity (blocker / major / minor / cosmetic).
   - Device-specific layout problems (same format, shorter).
   - The persona's opinion in their own words: would they keep using VEKT? score /10.
2. `results/<persona>/findings.json`:
   `{"score": 7, "issues": [{"title": "...", "severity": "major", "screen": "Map", "screens": ["05", "06"]}]}`
