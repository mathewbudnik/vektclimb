# Scout & Lock: grade and style consensus, 2026-11-26

The owner decided this on 2026-11-26. The first few climbers to send a new boulder **scout** it: they vote its grade and its style. Scouts earn bonus XP and a scout badge. After enough scouts, the climb **locks**, and its consensus grade and styles are set in place.

This beats Kaya at its weak spot. Kaya voters see the setter's grade first and just agree with it. It also gives the mastery helix real style data: locked styles are what light the 30 nodes.

Claude made the number calls below, each with a reason, and the owner can veto any of them.

## Who can scout

- Only a **counting send** can scout. It must be verified at the gym, during open hours, and not held. This stops couch votes and rate-limit games.
- A climber scouts a climb once. A repeat send doesn't add another vote.
- The **scout window** is the first **5** counting senders of that climb. Why five: enough to median out one sandbagger or soft-grader, and few enough that a new set locks within its first day or two at a pilot gym.

## The vote (never a form first)

- Logging stays one tap. Scouting happens **after**, inside the tick moment: "Be one of the first 5 to scout V? Purple."
- It's two quick choices, and both can be skipped:
  - **Grade:** shown as softer / as set / harder relative to the setter's grade, which stays hidden until you vote. Internally it's −1 / 0 / +1 V-grade.
  - **Style:** pick up to 2 of the 30 mastery styles (`docs/superpowers/specs/2026-11-26-mastery-helix-design.md`). Show 6 likely ones first, based on the wall's terrain, plus "more".
- **Blind voting:** until you've voted, you can't see the setter's grade offset or other scouts' votes. Seeing them first is Kaya's anchoring problem.

## Lock

- **Grade:** when the 5th scout votes, the consensus grade is the setter grade plus the **median** offset. The climb then shows "Climbers say V4 (set V3)" when they differ, or "Confirmed V3" when they agree.
- **Style:** a style locks onto the climb if **3 or more** of the 5 scouts picked it. That gives 0–2 locked styles.
- If the window doesn't fill within **14 days** (or the set ends first), lock with however many scouts there are, as long as there are 3 or more. With fewer than 3, it stays "Unscouted".
- **Scoring stays on the setter's grade for now.** Changing territory and tier maths based on the consensus grade is a separate owner decision. See `docs/loop/decide.md`.

## Rewards

- **Scout XP:** **+15 XP** for each scout vote, on top of the send's normal XP. That's about one extra send's worth, enough to make scouting worth doing early.
- **Accurate scout:** **+10 XP more** when the climb locks, if your grade vote equalled the median. This rewards honest grading over trolling.
- **Scout badge:** your name is on the climb as one of its scouts, the same way FA names work today. On Profile, a "Scouted" count sits with banners and FAs.
- The **first scout** of a climb is its FA (first ascent), as today. FA already exists; scouting extends it to the first five.
- These are XP-ledger kinds `scout` and `scout_accurate`. They feed level and weekly veks like other XP.

## Where it shows

- **Wall sheet row:**
  - "Scout: 2 of 5" while open
  - "Confirmed V3", or "Climbers say V4 (set V3)", once locked
  - the locked style tags
- **Tick moment:** the scout step, then "+15 XP scout". At lock, it shows "+10 accurate scout".
- **Mastery helix:** a send lights the nodes of the climb's **locked styles**. Before lock, the sender's own style vote counts toward their own helix only.
- **New-set alert:** "New set on Arch: 6 climbs to scout". This is the new-set hook, with a game attached.

## Data

- New table `climb_scouts`, one row per scout vote. Columns:
  - `climb_id`, `user_id`, `ascent_id`
  - `grade_offset` (−1, 0, +1, or null for skipped)
  - `styles` (a JSON array of up to 2 style ids)
  - `at`
  - Unique on `(climb_id, user_id)`.
- New columns on `climbs`:
  - `consensus_grade` (null until locked)
  - `consensus_styles` (JSON array)
  - `scout_locked_at`
- **API:**
  - `POST /api/climbs/:id/scout` accepts a vote only from a user with a counting send on that climb inside the window.
  - Lock runs in the same transaction as the 5th vote. The 14-day timeout lock runs on the existing 10-minute cron.
  - Never send email or birth year. Scout names are display names.

## Done means

- Unit tests cover:
  - window rules (counting sends only, once per climber, cap of 5)
  - median lock
  - the 3-of-5 style lock
  - the timeout lock, including the fewer-than-3 case
  - XP grants, including accurate-scout
- e2e covers: log, scout in the tick moment, the wall sheet showing "Scout: n of 5", then "Confirmed".
- It's checked in the browser at 390 px and desktop, with screenshots.
