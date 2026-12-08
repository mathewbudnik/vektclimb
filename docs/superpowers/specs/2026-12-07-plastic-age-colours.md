# Set age colours: what VEKT shows and where the values come from

2026-12-07, setter round 3, track T.

## Source: the owner's account

The owner described Plastic's colours from memory on 2026-12-07: *"no color for the first like 4 weeks, and then I think it turns into like an orange after that, kind of like an orange from like 4 to 8 weeks, and then 8 weeks plus it turns red."*

That account is what VEKT builds:

| Set age on an 8-week wall | VEKT shows |
|---|---|
| under 4 weeks (0 to 27 days) | nothing |
| 4 weeks up to 8 weeks (28 to 55 days) | orange chip, "4 weeks up" to "7 weeks up" |
| 8 weeks and over (56 days on) | red chip, "8 weeks up" and on |

## Scaled to each wall's rotation (the plan's call; the owner can change it)

Silver Street's rotation is 8 weeks, so the owner's 4 and 8 are half the rotation and the full rotation. VEKT uses those shares on every wall: orange from half of the wall's own rotation, red from all of it. A wall with its own 26-week rotation stays uncoloured for 13 weeks. A wall with nothing up shows no colour.

## Turnover: boulders, ropes and slow walls (owner, 2026-12-07, after this track started)

The owner said, "not a hard definition yet":

> "for all of the boulders across the board, I think it's a 8 week turnaround. So none of the boulders on any of the walls can exceed 8 weeks. And for ropes, ideally it's less than 12, but I think 16 weeks is like the upper limit... there's specific walls that have a much slower turnover. For those specific walls, we don't necessarily need to worry about them nearly as much."

So a wall has a **target** and a **limit**:

- **Boulders:** both are 8 weeks, so the steps above are unchanged.
- **Ropes:** the target is 12 weeks and the limit 16 weeks.
  - No colour under half the target (0 to 41 days).
  - Orange from 6 weeks up to the limit (42 to 111 days).
  - Red at 16 weeks and over (112 days on).
  - Between 12 and 16 weeks the chip's own words say so: "13 weeks up, past the 12-week aim".
- **Slow walls** are marked "no rotation" (0). They are never coloured.
  - The wall screen, board and calendar show their age in grey words ("42 weeks up").
  - On What's due, the row already says "No rotation" and "N days up".

Track R stores the two rope numbers. Until it lands, the reads carry only `rotationWeeks`, so every wall uses limit = target. `AgeChip` already takes an optional `limitWeeks` for R's hosts to pass, and the two-number case is unit-tested.

Code, in `packages/shared/src/setterAge.ts`:

- `ageTone(ageDays, targetWeeks, limitWeeks = targetWeeks)` gives the colour step.
- `ageStanding(...)` gives the words: "over half its 8-week rotation", "past the 12-week aim", "past the 16-week limit".
- `pastAim(...)` says when the standing belongs in the chip's visible words.

The orange share is one constant, `AGE_ORANGE_SHARE` (0.5).

## What Plastic's own code does (checked 2026-12-07, read only)

Read from Plastic's public web app (`set.plastick.rocks`, the `WallStaleAlert` module and the app stylesheet). Nothing was sent to Plastic beyond loading the public page and its scripts.

- **Threshold.** Each climb type has a `stale_climb_threshold` in weeks, set by the gym. It is not a fixed 4 and 8.
- **Age.** Counted in fractional weeks from the wall's *oldest climb date*, not the set date.
- **Steps.** Plastic shows no colour under 0.8 of the threshold, a warning at 0.8 of the threshold or more, and an alert at the threshold or more.
- **Colours.** The warning is amber, `#ffb400`. The alert is red, `#ff4d4d`. Both are weight 500.
- **Wording.** A clock icon followed by "N+ weeks old".

**How that compares with the owner's account.** Red matches: it starts at the threshold, which is 8 weeks at Silver Street. The orange start does not match. Plastic's warning starts at 0.8 of the threshold, which is 6.4 weeks (45 days) on an 8-week threshold, not 4 weeks. No single threshold gives both 4 and 8 at a 0.8 ratio.

**What VEKT kept.** VEKT keeps the owner's account (orange at half), as the plan says. To match Plastic exactly instead, set `AGE_ORANGE_SHARE` to 0.8. That is a one-line change, plus updating the boundary tests.

**Colours.** VEKT uses its own orange and red, not Plastic's amber and red, as the plan asks. The owner decides whether to match Plastic's amber.

## The colours VEKT uses

New tokens in `apps/web/src/styles/tokens.css`. These are additions only; no existing token changed.

| Token | Light | Dark |
|---|---|---|
| `--age-orange-text` | `#A33A00` (VEKT's orange ink `#FF6C2F`, darkened to read on white) | `#FF8A57` |
| `--age-orange-tint` | `#FF6C2F` at 14 % over the page | `#FF6C2F` at 18 % |
| `--age-red-text` | `--ink-vermilion-text` (`#B0182E`) | `--ink-vermilion-text` (`#FF6B7B`) |
| `--age-red-tint` | `--red` (`#F15060`) at 14 % | at 18 % |
| `--age-orange-dot` | `#E8590C` (3.6:1 on white) | `#FF8A57` |
| `--age-red-dot` | `#D7263D` (5:1 on white) | `#FF6B7B` |

## Where it shows

The age chip (`apps/web/src/setter/age/AgeChip.tsx`) appears in four places:

- each What's due row
- the wall screen's current-set header
- each wall heading on the board (the planned and the live heading)
- each due wall in the calendar's day panel

The chip carries the age in words ("5 weeks up", or days under two weeks). Screen readers also hear "past its 8-week rotation" or "over half its 8-week rotation".

**What's due on a phone.** The row already holds the wall name, "N days up" in words, the due label and (for head setters) an Edit button. With the full chip as well, wall names were cut to "Humming…" at 390 px. Under 640 px the chip on that row is a 10 px dot in the same colour. The words stay in the row's "N days up", in the dot's title and in its screen-reader text. From 640 px up the row shows the full chip. The dots use brighter tokens than the chip text so orange and red stay apart at that size.

**The label beside the chip.** On What's due, the due label ("6 days left", "9 days over") now takes its weight from the same steps:

- muted while the set is fresh
- bold at orange
- red at red

"Nothing up" is now muted, because an empty wall has no age colour. The Plan screen uses the same label, so the same change shows there.

**Calendar wrapping.** In the calendar's comma-separated due list, a chip can start a new line rather than sit beside its wall's name. Gluing the chip to the name (a non-breaking space with an inline chip) moved the break into the wall name instead ("Wave Wall / 5"), which read worse, so it was left as is. A proper fix means wrapping each name and its chip in one no-wrap span in `CalendarScreen.tsx`, which this track does not own.

## Screenshots

These are in `docs/screenshots/setter-r3/age/`, from a local copy of the database with set dates seeded at 2, 20, 27, 28, 40, 50, 55, 56, 65 to 74 and 200 days. The copy also has one wall with no rotation (300 days) and one 26-week wall (60 days). Sam is a head setter there, so the Edit buttons show.

- `due-390-dark-steps.jpg`: every step on one screen. 27 days shows nothing; 28 days shows an orange dot. The 26-week wall, the no-rotation wall and the empty wall show nothing.
- What's due in both themes and at both widths:
  - `due-390-dark-red.jpg`
  - `due-390-light-red.jpg`
  - `due-390-light-orange.jpg` (the step from red to orange)
  - `due-desktop-dark-admin.jpg` (full chips)
  - `due-desktop-light.jpg`
- `plan-390-light.jpg`: the Plan screen's labels.
- The wall screen header:
  - `wall-390-dark-red.jpg`
  - `wall-390-light-orange.jpg`
  - `wall-desktop-dark.jpg`
  - `wall-390-light-slow.jpg` (a slow wall: grey "42 weeks up", no colour)
- Board headings:
  - `board-390-dark.jpg`
  - `board-desktop-light.jpg` (planned: orange on Arch 3, red on Wave Wall 4)
  - `board-live-390-light.jpg` (the live heading, 28 days, orange)
- The calendar's due list:
  - `calendar-390-dark.jpg`
  - `calendar-desktop-dark.jpg`

No Plastic screenshot was supplied, so none sits beside these.

No rope wall could be shown in the browser yet: the reads carry no limit until track R lands. The rope steps are covered by unit tests only.
