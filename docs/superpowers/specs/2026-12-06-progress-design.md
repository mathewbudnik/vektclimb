# Progress on You (2026-12-06)

The owner asked on 2026-12-06 for the fitness-app basics VEKT lacks. This one answers "am I getting better": a **grade pyramid** and **personal bests** on You. Built to the Strava pass (`2026-12-06-strava-pass-design.md`): plain rows, label-over-number stats with no boxes, sentence-case headers, the accent only on your own data.

Mockup: `progress/progress.html` (390 px, add `#dark`), screenshots `progress/progress-light.png` and `progress-dark.png`. The numbers in the mockup are made up. The built section, checked in the local dev app against seeded test sends, is in `progress/checked/` (390 px and desktop, light and dark).

## References

- **Strava Best Efforts** (You → Progress): a plain list, one row per record, the value on the right and the date under the name; tapping opens the activity. Range chips 1M / 3M on the progress chart. ([Strava help](https://support.strava.com/en-us/articles/15401646-what-are-best-efforts-on-strava), [progress chart](https://support.strava.com/en-us/articles/15401618-progress-summary-chart))
- **KAYA ascent pyramid** on the profile tab, and logbooks such as Tickmarks that split sends and flashes per grade in horizontal bars.

## What a climber sees

A new block under Sessions and Trophies on You, in two sections split by the section band:

1. **Grade pyramid.** Underline tabs: 30 days / 3 months / All time (3 months is the default). Three stats, label over number: Climbs sent, Flashed, Hardest. Then one row per grade, hardest at the top down to V0 (gaps included, so the shape is honest): the grade, a horizontal bar split into Flash (solid) and Sent after tries (lighter), and the total at the bar's end. A two-swatch legend sits above. Each row's full numbers are in its `aria-label` ("V4: 10 sends, 3 flashed").
2. **Personal bests.** Plain rows, the value on the right:
   - Hardest send — `V6`, meta "First V6 · 12 Nov, Silver Street"
   - Hardest flash — `V4`, meta "First V4 flash · 3 Nov, Memorial"
   - Most sends in a session — `14`, meta "28 Nov, Silver Street"
   - Longest run of weeks climbing — `6 weeks`, meta "To 30 Nov" plus "this run: 3 weeks" when a run is live and shorter than the best
   A best that doesn't exist yet (no flash ever) is left out. With no sends at all the block says "No sends yet. Log a climb and your pyramid starts here."

## Rules (Claude's calls)

- **Which sends count.** Every first send of a graded climb (`ascents.is_repeat = 0`, `climbs.grade_numeric` not null), at every gym, whatever the territory rules said. A send that didn't score (outside hours, held, logged while the climb was ungraded) still happened; the pyramid is a logbook, not the scoreboard.
- **The grade** is `climbs.grade_numeric` read now: the setter's grade, or Plastic's climbers' grade when the setter left it ungraded (the same number the map's grade chips use). A climb that gains a grade later moves into the pyramid then.
- **Flash** is the first send's `is_flash`.
- **Why "Hardest send" can differ from the header's "Hardest V_":** the header badge is per gym and counts only scoring sends (the Kaya-style Climbing Level). The pyramid is your whole logbook. Both are true; the header isn't touched here.
- **Ranges are rolling:** 30 days and 90 days back from now, so the first of the month isn't an empty chart. (The brief said "this month"; rolling 30 days is the call.)
- **Sessions** are the same as the session cards: all ascents (repeats included) at one gym on one gym-local day. So "Most sends in a session" always matches a card's "N sends".
- **Weeks** are Monday-based in the default gym's timezone, as in the This week line. A run is consecutive weeks with at least one ascent.
- **Ties don't make a new best.** A best belongs to the first time it was reached.

## The tick-moment field

`GET /api/me/progress` returns each best with `ascentId` and `at`: the ascent that set it. The record is replayed in time order, so `ascentId` is the ascent at which the best first reached its current value (for a session or a run, the send that pushed it past the old best).

`bestsSetBy(progress, ascentIds)` in `@vekt/shared` returns plain lines ("Hardest flash: V4", "Most sends in a session: 15", "Longest run of weeks climbing: 7 weeks") for the bests the given ascents just set. Session and run bests only count when they beat an earlier best (so a first-ever log never says "Most sends in a session: 1"). Hardest send is left out because the tick moment already has its "New hardest" grade row (`TickMoment.tsx`).

The tick moment lives in `apps/web/src/log/*` (projects session), so the one-line hookup is a note in the PR, not done here.

## Chart colours

Validated with the dataviz validator, two slots each:
- Light (page `#FFFFFF`): flash `#5A00D1`, sent after tries `#B99AFF`. The light slot is under 3:1 on the page, so every row carries its total as text and the full numbers in its label.
- Dark (page `#121214`): flash `#9E7BEF`, sent after tries `#6B48CC`. All checks pass.

They live in `profile/progress/progress.css`, scoped to the section and switched on `html[data-theme]`, so the foundations session's `tokens.css` stays untouched. Text uses the existing `text-fg-muted`, `border-hair` classes, so the section re-skins when foundations lands.

## Not in this

- **Weekly volume over months:** You already has the 8-week sends line under This week. Not repeated.
- Rope grades: Katy's ropes aren't logged yet; the pyramid is V-scale only.
- Tapping a best to open its session.
