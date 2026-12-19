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
always did. Publishing a cut-off publish again finishes it. Boulders with no grade or color stay off, and stay in the job.

**Take it back** hides the new boulders and keeps the rows, so sends logged meanwhile come back when it is published again.

**Put back after a take-back that had opened a new set** closes the empty new set, reopens the old one and takes back what
its end paid (`sets/putBack.ts`).

**A boulder's place** is a distance along the climbing face (0 to 1) and a point on the floor plan, both from the screen that
draws them. The climber map orders a wall by those points, so the point is put between the neighbors that stayed up.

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

## Order

1. Server with tests. 2. Map: camera, rows, Lime. 3. One wall start to finish in the app. 4. Several walls, spot fill, undo,
4 pm. 5. Two phones. 6. A full day at 390 px and on desktop. Merge, remote migration and deploy each wait for the owner.
