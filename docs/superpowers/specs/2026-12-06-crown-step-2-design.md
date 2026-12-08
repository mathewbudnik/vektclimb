# Crown the gym, step 2: the capture moment and the crown line (design)

2026-12-06. Builds on `2026-12-05-crown-the-gym-design.md` (step 1 is live: one holder per wall).

**The owner approved this on 2026-12-06** (390 px mocks in white and black: the capture screen and the crown line):
- Build both, as two PRs.
- **What counts as a take for the full screen:** a wall taken from a **real climber** only. A first send on an empty wall, a take from a labelled game character, and a send held for 24 hours do not get the full screen. They keep today's "Taken · from Lena" line on the after-log sheet.
- **How long a hold lasts:** until someone passes your points or the setters reset the wall, as the spec says. No decay.

## Why

Territory is the game and capturing a wall is the hook, but a take today is one line on the after-log sheet, predicted on the phone. DESIGN.md "Game feel" gives taking a wall one of its three full-screen moments. The crown, the spec's first finish line, isn't visible anywhere yet.

## What rivals see: already live (audited, not rebuilt)

- A push "Lena took Arch 2", sent right after the take (`pushSweepFor`), at most once an hour per wall, with grouping and quiet hours. It has its own switch in Settings (`push_wall_taken`).
- The inbox row with "1 more send takes it back" and a Take it back button (`inbox/takeBack.ts`). Raids in the feed (`feed/raids.ts`). Loss replays in Since your last visit.
- **One fix:** the inbox row's detail still names the old tier ("Hard") when the take-back note is empty. Since step 1 a wall has one holder, so the detail goes.

## PR 1: the capture moment (`claude/crown-capture-moment`)

**Server.**
- `POST /api/log` answers a new optional `takes` list: one entry per wall this log took from a real climber, read from the GymRoom diffs the route already gets back.
- Each entry is `{ wallId, from: { userId, name }, mine, theirs, heldSince }`:
  - `name` is the public name the map already shows.
  - `mine` and `theirs` are the live points after the take.
  - `heldSince` is when that climber took the wall (their last `held` layer event on it), or null.
- It is left out for a character holder, an empty wall, and held sends (they don't reach the diffs).
- It is optional, so older clients and replays still parse.

**Client.**
- When the answer carries a take, the tick moment shows the capture screen over itself.
- The capture screen is a full-screen layer: the gym name on top, the map clear in the middle (already framed on the wall, which has just changed ink in the map's own flip), and a panel at the bottom. The panel holds, in order:
  - the send line ("V4 flash · 7:42 pm")
  - **"You took Arch 2 from Lena"**, at 22/600, with "You" in the accent text and "Lena" in her readable ink
  - "Lena held it 9 days" (left out when `heldSince` is null or under a day: "Lena held it since today")
  - three stats: You (points, accent) / Lena (points) / Walls you hold, counted from the live layers
  - one row: "Lena needs 1 send to take it back." (`sendsToTake(mine, theirs, perSend)`)
  - a Continue pill, which reveals the tick sheet underneath
- Two takes in one log: the title names the first, and a row says "Also took Comp Wall 15".
- **Feel:** one haptic on arrival (`haptic('flip')` on the web, `nativeHaptic('success')` in the iOS app). No confetti, bounce or sound. The panel slides up in 220 ms, or fades in 120 ms with reduced motion.
- On desktop it is the tick moment's 440 px side panel at full height, with the map in view beside it.

## PR 2: the crown line (`claude/crown-line`)

- On the map, under the view switch, a pill row reads "Crown Sam · 9" on the left and "You 4 · 5 sends to it" on the right, for signed-in climbers.
- **The crown holder** is whoever holds the most walls in the gym's live layers. Characters never count.
  - The spec breaks ties by whoever got there first, but the client can't see take times. *(Claude's call: a tie names both, "Crown Sam and Lena · 9", which is true without guessing.)*
- **Sends to the crown:** the fewest sends that put you strictly above every other real climber.
  - Each wall costs `sendsToTake(holderLive, mineLive, perSend)`. Taking a wall adds one to you and takes one from its holder.
  - For each final count m above yours, take from every rival holding m or more the cheapest walls that bring them below m, then fill the rest of the m − mine walls from the cheapest takeable walls left. The minimum over m is exact. *(Claude's call, updated after review: the first version only counted walls taken from the crown holder and could ignore the runner-up. A brute-force check over random gyms covers it.)*
- **Other states:**
  - You wear the crown: "You wear the crown · Sam is 2 walls behind".
  - Nobody holds a wall yet: "Crown open · 1 send takes a wall".
  - You hold no wall: "Crown Sam · 9 · You: take your first wall".
  - Signed out: "Crown Sam · 9" alone.
- Tapping the row opens the existing Walls sheet. The domination preview is step 5, not this PR.
- It shows only in the Individual view (Crew view has its own legend).

## Non-goals

- Crown record, Regular titles, the domination preview, starter walls, the crown-change replay (spec steps 3 to 7).
- A crown row on the capture screen. That's a follow-up once both PRs are merged.
- Any `ios/` change. The haptics plugin is already installed.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** *(picked)* | The server says a take happened in the log answer; the client shows the screen. | Truthful (never claims a take the server didn't make). One small contract change. |
| B | Show the screen from the phone's prediction (`takeStatus`). | No worker change, but it can claim a take that a stale layer or a 24-hour hold makes false. Rejected. |
| C | Push the take over the live socket and react to the diff. | Works for takes from other devices too, but timing against the tick moment is fragile. Rejected for now. |
