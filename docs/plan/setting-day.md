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
different sections never refuse each other; two after the same section get one winner, and the other is told who has it.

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

**After publishing** a wrong grade or color can still be fixed: `set` and `swap` edits are allowed on an `up` job and correct
the live climb.

Old paths are left alone: the pending-set board, the gym page's strip, Reset plan.

## What changes for the rest of the app

- **Wall age:** a wall counts as reset when nothing older than today is left up on it. A part reset leaves the age alone.
- **Plastic:** nothing here sends to Plastic. Send to Plastic reads planned sets, so a day run this way can't be sent yet.
- **Chaos findings:** the new path avoids H1's double publish (a lease on the job, and a wall with a set up is joined) and
  M1. H2 (banking) is inherited only on a bare wall. H3, H4 and the rest are untouched.

## Screen

Ported from the mock-up: brackets along the wall, tags round corners, one smooth camera move, the scrolling V0 to V14 row,
the red "has this section" bar, undo for your last ten steps. It opens on today; other dates keep the old board, and
`?board=1` opens the old board today until the new one has run a real day.

Publish stays gray until every boulder has a grade and a color. Tapping it then says who is left, e.g. "Not finished: Kai has
2 left". Undo asks before it takes off others' work. Changes made
with no signal are kept on the phone, through a reload, for 12 hours.

Plans left from an earlier day are reset on this map: the link lights their walls, a tap leaves one out, one button resets
the rest (`board/ResetPlan.ts`, same server route as before).

## Where it stands (2026-12-19)

Built, and on the staging site with migration 0081. Before live: the owner's yes for the migration and the deploy, a day on a
real phone, and tag printing tested.
