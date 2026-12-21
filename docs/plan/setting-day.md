# Setting day: strip first

Owner, 2026-12-19: "The flow feels quite good", "this whole thing, this is really solid", "Start building". The approved
mock-up is the spec. A setter marks the first and last climb coming down, strips them, takes a section of four, sets each
boulder's grade then color, and publishes. Every step can be undone. Several pieces of work can be open at once.

## One rule

Nothing that can't be undone happens before Publish. Stripping only hides climbs; the wall's set stays open and nothing is
banked, so "Put climbs back" is exact, whoever presses it and however late.

## Server

A piece of work is a **job**: one row in `setter_jobs` (migration 0081) holding a small JSON document, saved with a version.
An edit is read, applied, and written only if the version hasn't moved, else tried again on the fresh copy. Two setters in
different sections never refuse each other; two after the same open section get one winner, and the other is told who has it.
A section is who sets it, not a lock: anyone on the crew can change the grade or color of any boulder, and the section stays
with whoever has it, in the reasons under Publish too (owner, 2026-12-20: "You shouldn't be blocked from changing someone
else's climbs").

| State | Means | Climber map |
|---|---|---|
| `open` | stripped, being set | its climbs hidden, the wall says "Being set" |
| `up` | published | the new boulders are up |
| `off` | put back | as before the strip |

`open` goes to `off` (put climbs back) and back again (undo); `open` goes to `up` (publish) and back again (take it back).

**Publish, wall by wall.** If anything else is still up on the wall, or another open job has climbs of that set down, the new
boulders join the set that is up. If the wall is bare, the old set ends and is banked and a new one opens, as a full reset
always did. Publishing a cut-off publish again finishes it.

**A set goes up whole** (owner, 2026-12-20: "We would never publish half a set."). The server refuses to publish while any
boulder in the job has no grade or color (error `not_finished`).

**Take it back** hides the new boulders and keeps the rows, so sends logged meanwhile come back when it is published again.

**Put back after a take-back that had opened a new set** closes the empty new set, reopens the old one and takes back what
its end paid (`sets/putBack.ts`).

**A boulder's place** is its wall, a point on the floor plan and an `order` on the scale the wall's climbs already use
(`spatial_index`): 4.5 stands between climbs 4 and 5. Nothing already up is renumbered.

**After publishing** a wrong grade or color can still be fixed: a `set` edit is allowed on an `up` job and corrects the live
climb. Any other climb that is up has its own route, `POST /gyms/:slug/climbs/:id/set`, by its climber-map id.

**A swap** (`POST /gyms/:slug/swap`) trades the places of two climbs that are both up, or two boulders of sets still going up
(an empty spot counts, so a boulder can move to one). A boulder is its id, so its grade, color, sends, comments and ratings
go with it, and so does its recorded setter, except between two boulders of today's sets, where the credit is the section's; the wall, the set, the place in the row and the point on the floor change hands. Its logged
sends take the new wall and set too, so territory points are on the wall the climb is on and bank once, with that set.
Sections stay with their setters. Each side names the place it was picked up from: a press sent twice changes nothing, and
a climb someone moved first is refused (`changed`). A climb that is up can't trade with a boulder that isn't (`not_up`): it
would have to leave the climbers' map until that set is published.

Gyms that follow Plastic refuse all of it (`not_run_by_vekt`), as they do every other change here.

Old paths are left alone: the pending-set board, the gym page's strip, Reset plan.

## What changes for the rest of the app

- **Wall age:** a wall counts as reset when nothing older than today is left up on it. A part reset leaves the age alone.
- **Plastic:** nothing here sends to Plastic. Send to Plastic reads planned sets, so a day run this way can't be sent yet.
- **Chaos findings:** the new path avoids H1's double publish (a lease on the job, and a wall with a set up is joined) and
  M1. H2 (banking) is inherited only on a bare wall. H3, H4 and the rest are untouched.

## Screen

Ported from the mock-up: brackets along the wall, tags round corners, one smooth camera move, the scrolling V0 to V14 row,
undo for your last ten steps. The red "has this section" bar is only for losing a race to an open section. It opens on today; other dates keep the old board, and
`?board=1` opens the old board today until the new one has run a real day.

**Tap any climb** and the slider opens on its grade, then its color. For a climb that is already up the change is live at
once. The same tap may be the start of a strip: a second climb on that feature marks everything between, the same climb again
marks just it. Once the climb was changed, the next tap opens another climb instead. Bare map puts it down.

**Hold any climb and drag it** onto another to swap the two. While one is held every wall shows its climbs, and the edge of
the screen slides the map. Moving before the hold pans; a second finger puts the climb back. There is no tap to swap.

Publish stays gray until every boulder has a grade and a color. Tapping it then says who is left, e.g. "Not finished: Kai has
2 left". Undo asks before it takes off others' work. Changes made
with no signal are kept on the phone, through a reload, for 12 hours.

Plans left from an earlier day are reset on this map: the link lights their walls, a tap leaves one out, one button resets
the rest (`board/ResetPlan.ts`, same server route as before).

## Where it stands (2026-12-19)

Built, and on the staging site with migration 0081. Before live: the owner's yes for the migration and the deploy, a day on a
real phone, and tag printing tested.
