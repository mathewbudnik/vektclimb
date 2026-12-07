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

Silver Street's rotation is 8 weeks, so the owner's 4 and 8 are half the rotation and the full rotation. VEKT uses those shares on every wall: orange from half of the wall's own rotation, red from all of it. A slow wall (26 weeks) stays uncoloured for 13 weeks. A wall with no rotation (0) or with nothing up shows no colour.

Code: `ageTone(ageDays, rotationWeeks)` in `packages/shared/src/setterAge.ts`. The orange share is one constant, `AGE_ORANGE_SHARE` (0.5).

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

## Where it shows

The age chip (`apps/web/src/setter/age/AgeChip.tsx`) appears in four places:

- each What's due row
- the wall screen's current-set header
- each wall heading on the board
- each due wall in the calendar's day panel

The chip always carries the age in words ("5 weeks up", or days under two weeks). Screen readers also hear "past its 8-week rotation" or "over half its 8-week rotation".

On What's due, the label beside the chip ("6 days left", "9 days over") now takes its weight from the same steps:

- muted while the set is fresh
- bold at orange
- red at red

"Nothing up" is now muted, because an empty wall has no age colour.

## Screenshots

These are in `docs/screenshots/setter-r3/age/`, from a local copy with set dates seeded at 2, 20, 27, 28, 40, 50, 55, 56, 65 to 74 and 200 days. The copy also has one wall with no rotation (300 days) and one 26-week wall (60 days).

- `due-390-dark-steps.jpg`: every step on one screen. 27 days shows nothing; 28 days shows orange "4 weeks up". The 26-week wall, the no-rotation wall and the empty wall show nothing.
- `due-390-dark-orange.jpg`, `due-390-light-red.jpg`, `due-390-light-orange.jpg`, `due-desktop-light.jpg`: What's due in both themes and at both widths.
- `wall-390-dark-red.jpg`: the wall screen header (56 days, red "8 weeks up").
- `board-390-dark.jpg`, `board-desktop-light.jpg`: board headings (orange on Arch 3, red on Wave Wall 4).
- `calendar-390-dark.jpg`: the calendar's due list for today, all red.

No Plastic screenshot was supplied, so none sits beside these.
